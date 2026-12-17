'use client';

import { useState } from 'react';
import type { AgentEvent } from '@/lib/agent-core';
import type { TicketView } from '@/lib/tickets';

// 后台面板：照 OpenAI / LangSmith 这类开发者控制台的运行记录，按提问分组的时间线。
// 每一问一组（标题是原话 + 本问合计），组里一步一行：左边竖线串起图标，
// 「请求调用」和「返回」合成一步，颜色只用在图标和小标签上，正文一律黑色。
// 工具调用可以展开原始数据：Claude 发出的参数和程序返回给 Claude 的原文

type Actor = 'Claude' | '程序' | '银行' | '用户';
type Kind = 'tool' | 'card' | 'blocked' | 'guard' | 'answer' | 'reuse' | 'user' | 'bank' | 'program';

export type TraceStep = {
  kind: Kind;
  actor: Actor;
  title: string;
  arg?: string;
  detail?: string;
  failed?: boolean;
  raw?: { input?: string; output?: string };
  // 还在等返回的工具名：返回到了就合进这一步
  pending?: string;
};

export type TraceGroup = { question: string; steps: TraceStep[]; stats?: string };

const TOOL_LABEL: Record<string, string> = {
  get_transaction_status: '查交易',
  get_bank_guidance: '查银行指引',
  prepare_support_ticket: '准备工单草稿',
};

const CARD_LABEL = { transaction: '交易卡', conflict: '冲突卡', guidance: '指引卡' } as const;

const argOf = (input: unknown) => (input && typeof input === 'object' ? Object.values(input).join(', ') : '');

const pretty = (raw: string) => {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

// 把工具返回的 JSON 写成一句人话
function describeResult(name: string, raw: string) {
  try {
    const r = JSON.parse(raw);
    if (name === 'get_transaction_status') {
      if (r.error === 'conflict') return '两个系统的记录冲突，一边已完成，一边处理中';
      if (r.error === 'not_found') return `没有 ${r.id} 这笔交易`;
      return `${r.status}，金额 ${r.amount ?? '（空）'}，${r.payee}，${r.date}`;
    }
    // 第五版之二：指引原文不交给 Claude，只画在卡片上
    if (name === 'get_bank_guidance') return '指引已显示给用户，原文没有交给 Claude';
    if (name === 'prepare_support_ticket') return `草稿 ${r.ticket_id}，等用户确认，Claude 不能提交`;
  } catch {}
  return raw;
}

// 往最后一组里加一步，或改最后一组
function onLast(groups: TraceGroup[], change: (g: TraceGroup) => TraceGroup) {
  if (!groups.length) return groups;
  return [...groups.slice(0, -1), change(groups[groups.length - 1])];
}
const push = (groups: TraceGroup[], step: TraceStep) => onLast(groups, (g) => ({ ...g, steps: [...g.steps, step] }));

// 把工具的返回合进还在等它的那一步
function settle(groups: TraceGroup[], name: string, patch: Partial<TraceStep>, raw: string) {
  return onLast(groups, (g) => {
    const i = g.steps.findLastIndex((s) => s.pending === name);
    if (i < 0) return g;
    const s = g.steps[i];
    const steps = [...g.steps];
    steps[i] = { ...s, ...patch, pending: undefined, raw: { ...s.raw, output: pretty(raw) } };
    return { ...g, steps };
  });
}

export const startGroup = (groups: TraceGroup[], question: string) => [...groups, { question, steps: [] }];

export function applyAgentEvent(groups: TraceGroup[], e: AgentEvent): TraceGroup[] {
  switch (e.type) {
    case 'tool_request':
      return push(groups, {
        kind: 'tool',
        actor: 'Claude',
        title: `调用 ${TOOL_LABEL[e.name] ?? e.name}`,
        arg: argOf(e.input),
        raw: { input: JSON.stringify({ tool: e.name, input: e.input }, null, 2) },
        pending: e.name,
      });
    case 'tool_result':
      return settle(groups, e.name, { detail: describeResult(e.name, e.result) }, e.result);
    case 'tool_error':
      return settle(groups, e.name, { detail: '工具出错：把错误交回 Claude，不说「不存在」', failed: true }, e.message);
    case 'duplicate':
      return push(groups, { kind: 'reuse', actor: '程序', title: `${e.id} 这一问里已经查过`, detail: '直接用上次的结果，不再调用工具' });
    case 'blocked':
      return push(groups, { kind: 'blocked', actor: '程序', title: e.reason });
    case 'card':
      // 安全提醒另有一步「程序加上」，这里不重复
      return e.card.kind === 'safety'
        ? groups
        : push(groups, {
            kind: 'card',
            actor: '程序',
            title: `画出${CARD_LABEL[e.card.kind]}`,
            detail: '用查到的原始数据画，模型改不了卡片内容',
          });
    case 'filled':
      return push(groups, { kind: 'guard', actor: '程序', title: 'Claude 没有写回答，补上固定的一句' });
    case 'guard':
      return push(groups, { kind: 'guard', actor: '程序', title: '内容像验证码，加上安全提醒', detail: '固定加上，不靠模型记得说' });
    case 'round':
      return e.stopReason === 'end_turn' ? push(groups, { kind: 'answer', actor: 'Claude', title: '信息够了，开始回答' }) : groups;
    case 'stats':
      return onLast(groups, (g) => ({
        ...g,
        stats: `${e.hitLimit ? '到了 5 轮上限 · ' : ''}${e.rounds} 轮 · 工具 ${e.toolCalls} 次 · ${e.seconds.toFixed(1)} 秒 · $${e.cost.toFixed(5)}`,
      }));
    default:
      return groups;
  }
}

// 工单的每一步（生成草稿、用户确认、程序放行、银行回应）
export function applyTicketEvents(groups: TraceGroup[], events: TicketView['events']): TraceGroup[] {
  return events.reduce<TraceGroup[]>((g, e) => {
    if (e.who === '用户') return push(g, { kind: 'user', actor: '用户', title: e.text });
    if (e.who === '银行系统') return push(g, { kind: 'bank', actor: '银行', title: e.text });
    // 写好的对话里，Claude 的工具调用记成「请求调用 名字(参数)」，程序的返回记成「返回：…」：照调试台合成一步
    if (e.who.toLowerCase() === 'agent') {
      const m = e.text.match(/^请求调用 (\w+)\((.*)\)$/);
      return m
        ? push(g, { kind: 'tool', actor: 'Claude', title: `调用 ${TOOL_LABEL[m[1]] ?? m[1]}`, arg: m[2], pending: m[1] })
        : push(g, { kind: 'tool', actor: 'Claude', title: e.text });
    }
    // 写好的对话里，Claude 调用工具之后程序的下一句就是这次调用的结果
    if (e.who === '程序' && !e.blocked) {
      const last = g[g.length - 1]?.steps.findLast((st) => st.pending);
      if (last?.pending)
        return onLast(g, (grp) => ({
          ...grp,
          steps: grp.steps.map((st) => (st === last ? { ...st, pending: undefined, detail: e.text.replace(/^返回：/, '') } : st)),
        }));
    }
    if (e.blocked) return push(g, { kind: 'blocked', actor: '程序', title: e.text });
    return push(g, { kind: 'program', actor: '程序', title: e.text });
  }, groups);
}

// ---------- 显示 ----------

const RED = '#B03A2B';
const BLUE = '#234880';

function Glyph({ kind }: { kind: Kind }) {
  const paths: Record<Kind, React.ReactNode> = {
    tool: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
    card: (
      <>
        <rect x="4" y="5" width="16" height="14" rx="2" />
        <path d="M4 10h16" />
      </>
    ),
    blocked: (
      <>
        <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
        <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
      </>
    ),
    guard: (
      <>
        <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
        <path d="M12 9v6M9 12h6" />
      </>
    ),
    answer: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
    reuse: <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />,
    user: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>
    ),
    bank: <path d="M4 10l8-5 8 5M6 10v8M10 10v8M14 10v8M18 10v8M4 20h16" />,
    program: (
      <>
        <rect x="6" y="6" width="12" height="12" rx="2" />
        <path d="M10 10h4v4h-4zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
      </>
    ),
  };
  const tone =
    kind === 'blocked'
      ? { color: RED, background: 'rgba(176,58,43,0.1)' }
      : kind === 'guard'
        ? { color: BLUE, background: 'rgba(35,72,128,0.1)' }
        : undefined;
  return (
    <span
      style={tone}
      className={`relative z-[1] flex h-5 w-5 items-center justify-center rounded-full ${
        tone ? '' : 'bg-white text-ink/55 shadow-[0_0_0_1px_rgba(29,29,31,0.12)]'
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {paths[kind]}
      </svg>
    </span>
  );
}

function Tag({ tone, children }: { tone: 'red' | 'blue'; children: React.ReactNode }) {
  const c = tone === 'red' ? RED : BLUE;
  return (
    <span
      style={{ color: c, background: tone === 'red' ? 'rgba(176,58,43,0.08)' : 'rgba(35,72,128,0.08)' }}
      className="mr-1.5 inline-block rounded px-1.5 align-[1px] text-[11px] font-medium leading-[18px]"
    >
      {children}
    </span>
  );
}

function Step({ step }: { step: TraceStep }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="relative grid grid-cols-[20px_1fr] gap-3 pb-4 last:pb-0">
      <Glyph kind={step.kind} />
      <div className="min-w-0 pt-px">
        {/* 标签和正文排在同一段里，正文长了接着往下折，不把标签单独留在第一行 */}
        <p className="break-words text-[13px] leading-[1.6] text-ink/85">
          {/* 「程序加上」标签本身已经说了是程序，不再重复执行者 */}
          {step.kind !== 'guard' && (
            <span className="mr-1.5 inline-block rounded bg-ink/[0.05] px-1.5 align-[1px] text-[11px] leading-[18px] text-ink/55">
              {step.actor}
            </span>
          )}
          {step.kind === 'blocked' && <Tag tone="red">拦下</Tag>}
          {step.kind === 'guard' && <Tag tone="blue">程序加上</Tag>}
          {step.title}
          {step.arg && (
            <code className="ml-1.5 inline-block rounded bg-ink/[0.05] px-1 align-[1px] font-mono text-[12px] leading-[18px] text-ink/75">
              {step.arg}
            </code>
          )}
        </p>
        {(step.detail || step.pending) && (
          <p className="mt-0.5 break-words text-[12.5px] leading-[1.6]" style={{ color: step.failed ? RED : undefined }}>
            <span className={step.failed ? '' : 'text-ink/50'}>{step.pending ? '等待返回…' : step.kind === 'tool' ? `返回：${step.detail}` : step.detail}</span>
          </p>
        )}
        {step.raw && (
          <>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="mt-1 flex items-center gap-1 rounded text-[12px] text-ink/45 hover:text-ink/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-200 ease-apple ${open ? 'rotate-90' : ''}`}>
                <path d="M9 6l6 6-6 6" />
              </svg>
              原始数据
            </button>
            {open && (
              <div className="mt-1.5 space-y-2 rounded-lg bg-surface p-2.5">
                {step.raw.input && <RawBlock label="Claude 发出的请求" text={step.raw.input} />}
                {step.raw.output && <RawBlock label="程序返回给 Claude" text={step.raw.output} />}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function RawBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="text-[11px] text-ink/45">{label}</p>
      <pre className="mt-0.5 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-[1.55] text-ink/75">{text}</pre>
    </div>
  );
}

function Group({ group, index, open, onToggle }: { group: TraceGroup; index: number; open: boolean; onToggle: () => void }) {
  return (
    <section className="border-b border-ink/[0.06] last:border-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-start gap-2 px-5 py-3 text-left hover:bg-ink/[0.02] focus-visible:bg-ink/[0.03] focus-visible:outline-none"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-[5px] flex-none text-ink/40 transition-transform duration-200 ease-apple ${open ? 'rotate-90' : ''}`}>
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] text-ink/45">第 {index + 1} 问</span>
          <span className="block truncate text-[13.5px] font-medium leading-[1.6] text-ink">{group.question}</span>
          <span className="block text-[12px] tabular-nums text-ink/45">{group.stats ?? '进行中…'}</span>
        </span>
      </button>
      {open && (
        <ol className="relative px-5 pb-4 pt-1 before:absolute before:bottom-6 before:left-[29.5px] before:top-3 before:w-px before:bg-ink/10">
          {group.steps.map((s, i) => (
            <Step key={i} step={s} />
          ))}
        </ol>
      )}
    </section>
  );
}

export function TraceTimeline({ groups }: { groups: TraceGroup[] }) {
  // 默认只展开最新一问；手动点过的按点的来
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  if (!groups.length)
    return (
      <div className="flex h-full flex-col items-center justify-center px-5 text-center">
        {/* 照 Claude Console 的空状态：线条图标 + 一句标题 + 一句说明 */}
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden className="mb-3 text-ink/35">
          <circle cx="10" cy="9" r="3" />
          <circle cx="10" cy="20" r="3" />
          <circle cx="10" cy="31" r="3" />
          <path d="M10 12v5M10 23v5M17 9h15M17 20h11M17 31h13" />
        </svg>
        <p className="text-[14px] font-medium text-ink/80">还没有提问</p>
        <p className="mt-1 max-w-[30ch] text-[13px] leading-[1.6] text-ink/50">
          问一句以后，这里会按步骤列出 Claude 调用了什么工具、程序返回了什么、拦下或加上了什么。
        </p>
      </div>
    );
  return (
    <div>
      {groups.map((g, i) => {
        const open = toggled[i] ?? i === groups.length - 1;
        return <Group key={i} group={g} index={i} open={open} onToggle={() => setToggled((t) => ({ ...t, [i]: !open }))} />;
      })}
    </div>
  );
}

export function TraceLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-[1.7] text-ink/55">
      用户只看到对话；这里是同一时间程序和 Claude 之间发生的事。
      <span className="flex items-center gap-1.5">
        <Tag tone="red">拦下</Tag>
        <Tag tone="blue">程序加上</Tag>
        是程序做的，不靠模型。
      </span>
    </p>
  );
}
