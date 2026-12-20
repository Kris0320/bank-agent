'use client';

// 工单状态图：7 种状态和它们之间怎么走。
// 照 React Flow / Vercel Workflow / Temporal 的高保真状态机画布：
// 浅灰微点阵画布 + 圆角平滑正交连线 + 带状态点与轻投影的节点卡片 + 边标签微胶囊 + 流光进度圆点。
// 状态和走法都照 lib/tickets.ts：decide()、submitSupportTicket()、checkTicket()、giveUp()
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Status } from '@/lib/tickets';

const W = 86; // 节点卡片宽
const H = 30; // 节点卡片高
const STEP_MS = 650; // 流光圆点走一段的时间
const PAUSE_MS = 180; // 到达节点后短暂停顿再走下一段

type Tone = 'neutral' | 'info' | 'good' | 'warn' | 'bad';

const NODES: Record<Status, { x: number; y: number; label: string; tone: Tone }> = {
  pending: { x: 129, y: 18, label: '待批准', tone: 'info' },
  rejected: { x: 246, y: 18, label: '已拒绝', tone: 'neutral' },
  submitting: { x: 129, y: 106, label: '正在提交', tone: 'info' },
  submitted: { x: 12, y: 196, label: '已提交', tone: 'good' },
  failed: { x: 129, y: 196, label: '错误', tone: 'bad' },
  unconfirmed: { x: 246, y: 196, label: '未确认', tone: 'warn' },
  needs_support: { x: 246, y: 288, label: '需要转人工', tone: 'bad' },
};

type Edge = {
  id: string;
  from: Status;
  to: Status;
  d: string;
  label: string;
  lx: number;
  ly: number;
  lw: number; // 标签微胶囊宽度
};

// 全部采用 8px 圆角正交连线（Smoothstep），避免生硬折角和斜线原型感
const EDGES: Edge[] = [
  { id: 'confirm', from: 'pending', to: 'submitting', d: 'M 172 48 V 104', label: '用户确认', lx: 172, ly: 76, lw: 48 },
  { id: 'reject', from: 'pending', to: 'rejected', d: 'M 215 27 H 244', label: '不提交', lx: 230, ly: 10, lw: 38 },
  { id: 'reopen', from: 'rejected', to: 'pending', d: 'M 246 39 H 217', label: '重新查看', lx: 230, ly: 56, lw: 48 },
  {
    id: 'received',
    from: 'submitting',
    to: 'submitted',
    d: 'M 144 136 V 150 Q 144 158 136 158 H 63 Q 55 158 55 166 V 194',
    label: '收到',
    lx: 94,
    ly: 158,
    lw: 30,
  },
  { id: 'refused', from: 'submitting', to: 'failed', d: 'M 162 136 V 194', label: '拒绝', lx: 141, ly: 174, lw: 30 },
  { id: 'resubmit', from: 'failed', to: 'submitting', d: 'M 182 196 V 138', label: '重新提交', lx: 207, ly: 174, lw: 48 },
  {
    id: 'noreply',
    from: 'submitting',
    to: 'unconfirmed',
    d: 'M 200 136 V 150 Q 200 158 208 158 H 281 Q 289 158 289 166 V 194',
    label: '没回应',
    lx: 248,
    ly: 158,
    lw: 38,
  },
  {
    id: 'retry',
    from: 'unconfirmed',
    to: 'submitting',
    d: 'M 312 196 V 129 Q 312 121 304 121 H 217',
    label: '没收到，重提',
    lx: 268,
    ly: 121,
    lw: 68,
  },
  {
    id: 'checked',
    from: 'unconfirmed',
    to: 'submitted',
    d: 'M 262 226 V 244 Q 262 252 254 252 H 63 Q 55 252 55 244 V 228',
    label: '核实收到',
    lx: 160,
    ly: 252,
    lw: 48,
  },
  { id: 'giveup', from: 'unconfirmed', to: 'needs_support', d: 'M 306 226 V 286', label: '查不到', lx: 306, ly: 256, lw: 40 },
];

const TONE_STYLE: Record<
  Tone,
  { activeFill: string; activeHalo: string; dot: string; doneStroke: string }
> = {
  neutral: {
    activeFill: '#1D1D1F',
    activeHalo: 'rgba(29,29,31,0.16)',
    dot: 'rgba(29,29,31,0.45)',
    doneStroke: 'rgba(29,29,31,0.55)',
  },
  info: {
    activeFill: '#234880',
    activeHalo: 'rgba(58,111,184,0.22)',
    dot: '#3a6fb8',
    doneStroke: 'rgba(58,111,184,0.55)',
  },
  good: {
    activeFill: '#2c7a4d',
    activeHalo: 'rgba(63,166,106,0.24)',
    dot: '#3FA66A',
    doneStroke: 'rgba(44,122,77,0.6)',
  },
  warn: {
    activeFill: '#b85d19',
    activeHalo: 'rgba(232,131,58,0.24)',
    dot: '#E8833A',
    doneStroke: 'rgba(184,93,25,0.55)',
  },
  bad: {
    activeFill: '#B03A2B',
    activeHalo: 'rgba(176,58,43,0.22)',
    dot: '#B03A2B',
    doneStroke: 'rgba(176,58,43,0.55)',
  },
};

// 两个状态之间最短的走法（广度优先），用来补出服务端跳过的中间步骤
function findPath(from: Status, to: Status): Edge[] | null {
  const prev = new Map<Status, Edge>();
  const seen = new Set<Status>([from]);
  const q: Status[] = [from];
  while (q.length) {
    const s = q.shift()!;
    if (s === to) break;
    for (const e of EDGES)
      if (e.from === s && !seen.has(e.to)) {
        seen.add(e.to);
        prev.set(e.to, e);
        q.push(e.to);
      }
  }
  if (!seen.has(to)) return null;
  const path: Edge[] = [];
  for (let s = to; s !== from; s = prev.get(s)!.from) path.unshift(prev.get(s)!);
  return path;
}

// attempts = 提交给银行的次数。只看最终状态会补错路：「没回应，没收到」重提后成功，
// 最短路是「未确认 → 核实收到 → 已提交」，实际走的是「未确认 → 重提 → 正在提交 → 已提交」
export function TicketStateMap({ status, ticketId, attempts = 0 }: { status?: Status; ticketId?: string; attempts?: number }) {
  const [current, setCurrent] = useState<Status | undefined>(status);
  const [doneNodes, setDoneNodes] = useState<Set<Status>>(() => new Set(status ? [status] : []));
  const [doneEdges, setDoneEdges] = useState<Set<string>>(() => new Set());
  const [moving, setMoving] = useState<{ edge: Edge; n: number } | null>(null);

  const queue = useRef<Edge[]>([]);
  const target = useRef<Status | undefined>(status);
  const idRef = useRef(ticketId);
  const attemptsRef = useRef(attempts);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const count = useRef(0);

  const step = useCallback(() => {
    const e = queue.current.shift();
    if (!e) {
      running.current = false;
      setMoving(null);
      return;
    }
    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setMoving(reduce ? null : { edge: e, n: ++count.current });
    timer.current = setTimeout(
      () => {
        setCurrent(e.to);
        setDoneNodes((s) => new Set(s).add(e.to));
        setDoneEdges((s) => new Set(s).add(e.id));
        setMoving(null);
        timer.current = setTimeout(step, reduce ? 0 : PAUSE_MS);
      },
      reduce ? 0 : STEP_MS,
    );
  }, []);

  useEffect(() => {
    if (ticketId !== idRef.current) {
      idRef.current = ticketId;
      attemptsRef.current = attempts;
      clearTimeout(timer.current);
      queue.current = [];
      running.current = false;
      target.current = status;
      setCurrent(status);
      setDoneNodes(new Set(status ? [status] : []));
      setDoneEdges(new Set());
      setMoving(null);
      return;
    }
    if (!status || status === target.current) return;
    const from = target.current;
    target.current = status;
    const resent = attempts > attemptsRef.current && from !== 'pending' && from !== 'submitting';
    attemptsRef.current = attempts;
    const via = resent && from ? findPath(from, 'submitting') : null;
    const rest = via ? findPath('submitting', status) : null;
    const path = via && rest ? [...via, ...rest] : from ? findPath(from, status) : null;
    if (!path) {
      setCurrent(status);
      setDoneNodes((s) => new Set(s).add(status));
      return;
    }
    queue.current.push(...path);
    if (!running.current) {
      running.current = true;
      step();
    }
  }, [status, ticketId, attempts, step]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="overflow-hidden rounded-xl border border-ink/[0.08] bg-[#F7F8FA] p-2">
      <svg
        viewBox="0 0 344 334"
        className="mx-auto block h-auto w-full max-w-[380px]"
        role="img"
        aria-label={`工单状态图${current ? `，现在是「${NODES[current].label}」` : ''}`}
      >
        <defs>
          {/* 细腻点阵画布背景（照 React Flow / Dify 画布质感） */}
          <pattern id="tsm-dots" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.85" fill="rgba(29,29,31,0.10)" />
          </pattern>
          {/* 节点卡片柔和投影 */}
          <filter id="tsm-shadow" x="-12%" y="-18%" width="124%" height="148%">
            <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#1D1D1F" floodOpacity="0.07" />
          </filter>
          {[
            ['tsm-arrow', 'rgba(29,29,31,0.28)'],
            ['tsm-arrow-done', '#234880'],
          ].map(([id, c]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M1.2 1.2 6.8 4 1.2 6.8" fill="none" stroke={c} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          ))}
        </defs>

        <rect width="344" height="334" rx="8" fill="url(#tsm-dots)" />

        {/* 先画所有平滑正交连线（未走过的浅灰，走过的深蓝加粗） */}
        {EDGES.map((e) => {
          const done = doneEdges.has(e.id);
          const activeMoving = moving?.edge.id === e.id;
          return (
            <path
              key={e.id}
              d={e.d}
              fill="none"
              stroke={done || activeMoving ? '#234880' : 'rgba(29,29,31,0.20)'}
              strokeWidth={done || activeMoving ? 1.75 : 1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              markerEnd={`url(#${done || activeMoving ? 'tsm-arrow-done' : 'tsm-arrow'})`}
            />
          );
        })}

        {/* 再画边上的轻量文字胶囊，避免线条穿过文字产生线框感 */}
        {EDGES.map((e) => {
          const done = doneEdges.has(e.id);
          const activeMoving = moving?.edge.id === e.id;
          return (
            <g key={`${e.id}-label`}>
              <rect
                x={e.lx - e.lw / 2}
                y={e.ly - 8}
                width={e.lw}
                height={16}
                rx="4"
                fill={done || activeMoving ? '#EEF3FA' : '#F7F8FA'}
                stroke={done || activeMoving ? 'rgba(58,111,184,0.25)' : 'rgba(29,29,31,0.08)'}
                strokeWidth="0.75"
              />
              <text
                x={e.lx}
                y={e.ly + 3.2}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={done || activeMoving ? 600 : 400}
                fill={done || activeMoving ? '#234880' : 'rgba(29,29,31,0.58)'}
              >
                {e.label}
              </text>
            </g>
          );
        })}

        {/* 7 个高保真节点卡片：左侧带语义状态点，当前节点配柔光环 */}
        {(Object.keys(NODES) as Status[]).map((k) => {
          const n = NODES[k];
          const on = k === current;
          const done = doneNodes.has(k);
          const st = TONE_STYLE[n.tone];
          return (
            <g key={k} filter={on ? undefined : 'url(#tsm-shadow)'}>
              {on && (
                <rect
                  x={n.x - 3}
                  y={n.y - 3}
                  width={W + 6}
                  height={H + 6}
                  rx="10.5"
                  fill="none"
                  stroke={st.activeHalo}
                  strokeWidth="3"
                />
              )}
              <rect
                x={n.x}
                y={n.y}
                width={W}
                height={H}
                rx="8"
                fill={on ? st.activeFill : '#FFFFFF'}
                stroke={on ? st.activeFill : done ? st.doneStroke : 'rgba(29,29,31,0.12)'}
                strokeWidth={done && !on ? 1.35 : 1}
              />
              <circle
                cx={n.x + 12}
                cy={n.y + H / 2}
                r="3"
                fill={on ? 'rgba(255,255,255,0.9)' : done ? st.dot : 'rgba(29,29,31,0.22)'}
              />
              <text
                x={n.x + 21}
                y={n.y + H / 2 + 4}
                textAnchor="start"
                fontSize="11.5"
                fontWeight={on ? 600 : done ? 500 : 400}
                fill={on ? '#FFFFFF' : done ? '#1D1D1F' : 'rgba(29,29,31,0.72)'}
              >
                {n.label}
              </text>
            </g>
          );
        })}

        {/* 沿圆角平滑曲线滑行的流光圆点 */}
        {moving && (
          <g key={moving.n}>
            <circle r="7" fill="rgba(58,111,184,0.22)">
              <animateMotion
                ref={(el) => {
                  (el as unknown as { beginElement?: () => void } | null)?.beginElement?.();
                }}
                begin="indefinite"
                dur={`${STEP_MS}ms`}
                fill="freeze"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.4 0 0.2 1"
                path={moving.edge.d}
              />
            </circle>
            <circle r="3.8" fill="#234880" stroke="#fff" strokeWidth="1.5">
              <animateMotion
                ref={(el) => {
                  (el as unknown as { beginElement?: () => void } | null)?.beginElement?.();
                }}
                begin="indefinite"
                dur={`${STEP_MS}ms`}
                fill="freeze"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.4 0 0.2 1"
                path={moving.edge.d}
              />
            </circle>
          </g>
        )}
      </svg>
    </div>
  );
}
