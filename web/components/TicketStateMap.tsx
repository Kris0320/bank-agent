'use client';

// 工单状态图：7 种状态和它们之间怎么走。
// 照 AWS Step Functions 的运行图、GitHub Actions 的流程图：当前节点高亮，走过的连线和节点留下深色痕迹。
// 状态变化时，一个小圆点沿连线从上一个节点走到下一个（每段约 0.6 秒），到了以后节点再亮起。
// 服务端一次做完「提交 + 等回应」，页面可能直接从「待批准」收到「已提交」：中间的步骤按下面的连线补出来，排队一段一段走。
// 状态和走法都照 lib/tickets.ts：decide()、submitSupportTicket()、checkTicket()、giveUp()
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Status } from '@/lib/tickets';

const W = 80; // 节点宽
const H = 28; // 节点高
// 面板变宽时图最多放大到 380 宽（原始 320），字不会变得太大
const STEP_MS = 650; // 圆点走一段的时间
const PAUSE_MS = 180; // 到了以后停一下再走下一段

const NODES: Record<Status, { x: number; y: number; label: string; tone?: 'good' | 'bad' }> = {
  pending: { x: 120, y: 6, label: '待批准' },
  rejected: { x: 236, y: 6, label: '已拒绝' },
  submitting: { x: 120, y: 96, label: '正在提交' },
  submitted: { x: 4, y: 186, label: '已提交', tone: 'good' },
  failed: { x: 120, y: 186, label: '错误', tone: 'bad' },
  unconfirmed: { x: 236, y: 186, label: '未确认' },
  needs_support: { x: 236, y: 276, label: '需要转人工', tone: 'bad' },
};

type Edge = { id: string; from: Status; to: Status; d: string; label: string; lx: number; ly: number; anchor?: 'start' | 'middle' | 'end' };

const EDGES: Edge[] = [
  { id: 'confirm', from: 'pending', to: 'submitting', d: 'M160 34 V94', label: '用户确认', lx: 153, ly: 68, anchor: 'end' },
  { id: 'reject', from: 'pending', to: 'rejected', d: 'M200 15 H234', label: '不提交', lx: 218, ly: 9 },
  { id: 'reopen', from: 'rejected', to: 'pending', d: 'M236 27 H202', label: '重新查看', lx: 219, ly: 47 },
  { id: 'received', from: 'submitting', to: 'submitted', d: 'M138 124 L52 184', label: '收到', lx: 88, ly: 148, anchor: 'end' },
  { id: 'refused', from: 'submitting', to: 'failed', d: 'M152 124 V184', label: '拒绝', lx: 146, ly: 160, anchor: 'end' },
  { id: 'resubmit', from: 'failed', to: 'submitting', d: 'M168 186 V126', label: '重新提交', lx: 174, ly: 160, anchor: 'start' },
  { id: 'noreply', from: 'submitting', to: 'unconfirmed', d: 'M184 124 L270 184', label: '没回应', lx: 234, ly: 148, anchor: 'start' },
  { id: 'retry', from: 'unconfirmed', to: 'submitting', d: 'M306 186 V110 H202', label: '没收到，重提', lx: 254, ly: 104 },
  { id: 'checked', from: 'unconfirmed', to: 'submitted', d: 'M258 214 V238 H44 V216', label: '核实收到', lx: 150, ly: 252 },
  { id: 'giveup', from: 'unconfirmed', to: 'needs_support', d: 'M294 214 V274', label: '查不到', lx: 288, ly: 258, anchor: 'end' },
];

const FILL = { good: '#2c7a4d', bad: '#B03A2B', none: '#1D1D1F' };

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
  const target = useRef<Status | undefined>(status); // 排队走完以后会停在哪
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
    // 换了一张工单（重新开始、换页签）：清空痕迹，直接停在新状态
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
    // 又提交了一次（不是第一次从待批准确认）：必须先回到「正在提交」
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
    <svg
      viewBox="0 0 320 310"
      className="mx-auto block h-auto w-full max-w-[380px]"
      role="img"
      aria-label={`工单状态图${current ? `，现在是「${NODES[current].label}」` : ''}`}
    >
      <defs>
        {[
          ['tsm-arrow', 'rgba(29,29,31,0.35)'],
          ['tsm-arrow-done', 'rgba(29,29,31,0.8)'],
        ].map(([id, c]) => (
          <marker key={id} id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M1 1 7 4 1 7" fill="none" stroke={c} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        ))}
      </defs>

      {EDGES.map((e) => {
        const done = doneEdges.has(e.id);
        return (
          <g key={e.id}>
            <path
              d={e.d}
              fill="none"
              stroke={done ? 'rgba(29,29,31,0.8)' : 'rgba(29,29,31,0.22)'}
              strokeWidth={done ? 1.6 : 1.2}
              markerEnd={`url(#${done ? 'tsm-arrow-done' : 'tsm-arrow'})`}
            />
            <text
              x={e.lx}
              y={e.ly}
              textAnchor={e.anchor ?? 'middle'}
              fontSize="10.5"
              fontWeight={done ? 500 : 400}
              fill={done ? 'rgba(29,29,31,0.9)' : 'rgba(29,29,31,0.65)'}
            >
              {e.label}
            </text>
          </g>
        );
      })}

      {(Object.keys(NODES) as Status[]).map((k) => {
        const n = NODES[k];
        const on = k === current;
        const done = doneNodes.has(k);
        const fill = on ? FILL[n.tone ?? 'none'] : '#fff';
        return (
          <g key={k} className="transition-opacity duration-300">
            <rect
              x={n.x}
              y={n.y}
              width={W}
              height={H}
              rx="7"
              fill={fill}
              stroke={on ? fill : done ? 'rgba(29,29,31,0.7)' : 'rgba(29,29,31,0.18)'}
              strokeWidth={done && !on ? 1.4 : 1}
            />
            <text
              x={n.x + W / 2}
              y={n.y + H / 2 + 4.5}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight={on || done ? 600 : 400}
              fill={on ? '#fff' : done ? '#1D1D1F' : 'rgba(29,29,31,0.7)'}
            >
              {n.label}
            </text>
          </g>
        );
      })}

      {/* 沿连线走的小圆点：位移动画（SMIL animateMotion），插入时手动开始 */}
      {moving && (
        <circle key={moving.n} r="4.5" fill="#1D1D1F" stroke="#fff" strokeWidth="1.5">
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
      )}
    </svg>
  );
}
