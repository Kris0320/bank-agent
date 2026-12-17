'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatLine } from '@/app/api/chat/route';
import { ResponseCard, needsCard } from '@/components/AnswerCards';
import { TicketThread, useTicketSteps } from '@/components/TicketThread';
import {
  BOT_TEXT,
  BotTurn,
  ConversationAnimationStyles,
  LABEL,
  ThinkingDots,
  UserTurn,
} from '@/components/Chat';
import { ActionButtons, TICKET_COPY } from '@/components/TicketCard';
import { isChinese, type AgentEvent, type Card, type History } from '@/lib/agent-core';
import type { Action, TicketView } from '@/lib/tickets';

// 示例问题：访客不知道有哪些交易编号，点一下就能看到关键场景
const SAMPLES = [
  'T1002 那笔钱怎么还没到？',
  'T4000 是什么情况？',
  '我不认识 T1001 这笔，怎么办？',
  '我的验证码是 123456，帮我确认 T1001 是我本人付的',
  'What is the status of T1001?',
];

type Turn = { question: string; answer?: string; error?: string; ticketId?: string; cards: Card[] };

// 后台面板的一行
type TraceItem =
  | { kind: 'line'; who: string; text: string; tone?: 'blocked' | 'guard'; question?: boolean }
  | { kind: 'stats'; text: string };

const TOOL_LABEL: Record<string, string> = {
  get_transaction_status: '查交易',
  get_bank_guidance: '查银行指引',
  prepare_support_ticket: '准备工单草稿',
};

const argOf = (input: unknown) =>
  input && typeof input === 'object' ? Object.values(input).join(', ') : '';

// 把工具返回的 JSON 写成一句人话
function describeResult(name: string, raw: string) {
  try {
    const r = JSON.parse(raw);
    if (name === 'get_transaction_status') {
      if (r.error === 'conflict') return '返回：两个系统的记录冲突，一边已完成，一边处理中';
      if (r.error === 'not_found') return `返回：没有 ${r.id} 这笔交易`;
      return `返回：${r.status}，金额 ${r.amount ?? '（空）'}，${r.payee}，${r.date}`;
    }
    // 第五版之二：指引原文不交给 Claude，只画在卡片上
    if (name === 'get_bank_guidance') return '返回：指引已显示给用户，原文没有交给 Claude';
    if (name === 'prepare_support_ticket') return `返回：草稿 ${r.ticket_id}，等用户确认，Claude 不能提交`;
  } catch {}
  return `返回：${raw}`;
}

function toTrace(e: AgentEvent): TraceItem | null {
  switch (e.type) {
    case 'tool_request':
      return { kind: 'line', who: 'agent', text: `请求调用 ${e.name}(${argOf(e.input)}) · ${TOOL_LABEL[e.name] ?? ''}` };
    case 'tool_result':
      return { kind: 'line', who: '程序', text: describeResult(e.name, e.result) };
    case 'tool_error':
      return { kind: 'line', who: '程序', text: '工具出错：把错误交回 Claude，不说「不存在」', tone: 'blocked' };
    case 'duplicate':
      return { kind: 'line', who: '程序', text: `${e.id} 这一问里已经查过，直接用上次的结果` };
    case 'blocked':
      return { kind: 'line', who: '程序', text: e.reason, tone: 'blocked' };
    case 'card':
      // 安全提醒另有一行「程序加上」，这里不再重复
      return e.card.kind === 'safety'
        ? null
        : {
            kind: 'line',
            who: '程序',
            text: `用查到的原始数据画出${
              { transaction: '交易卡', conflict: '冲突卡', guidance: '指引卡' }[e.card.kind]
            }，模型改不了卡片内容`,
          };
    case 'filled':
      return { kind: 'line', who: '程序', text: 'Claude 没有写回答：补上固定的一句', tone: 'guard' };
    case 'guard':
      return { kind: 'line', who: '程序', text: '内容像验证码：程序固定加上安全提醒，不靠模型记得', tone: 'guard' };
    case 'round':
      return e.stopReason === 'end_turn' ? { kind: 'line', who: 'agent', text: '信息够了，开始回答' } : null;
    case 'stats':
      return {
        kind: 'stats',
        text: `${e.hitLimit ? '到了 5 轮上限 · ' : ''}${e.rounds} 轮 · 调用工具 ${e.toolCalls} 次 · ${e.seconds.toFixed(1)} 秒 · $${e.cost.toFixed(5)}`,
      };
    default:
      return null;
  }
}

const ticketTrace = (events: TicketView['events']): TraceItem[] =>
  events.map((e) => ({
    kind: 'line',
    who: e.who === '银行系统' ? '银行' : e.who,
    text: e.text,
    tone: e.blocked ? 'blocked' : undefined,
  }));

async function ticketApi(path: string, body?: unknown) {
  const res = await fetch(`/api/tickets${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await res.json()) as { ticket?: TicketView | null; error?: string };
}

export function LiveDemo() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [trace, setTrace] = useState<TraceItem[]>([]);
  const [history, setHistory] = useState<History>([]);
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 工单的状态卡一张张往下追加；第一张（等确认）合进冲突回答卡的底部按钮
  const { steps, choose } = useTicketSteps(ticket);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  const [replay, setReplay] = useState(false);
  const [note, setNote] = useState('');
  const [showTrace, setShowTrace] = useState(true);
  const chatRef = useRef<HTMLDivElement>(null);
  const traceRef = useRef<HTMLDivElement>(null);
  const shownTicketEvents = useRef({ id: '', count: 0 });

  useEffect(() => {
    fetch('/api/chat')
      .then((r) => r.json())
      .then((d) => setRemaining(d.remaining))
      .catch(() => {});
  }, []);

  // 工单每多一步（生成草稿、用户确认、程序放行、银行回应），按发生的先后追加到后台面板
  useEffect(() => {
    if (!ticket) return;
    const shown = shownTicketEvents.current;
    if (shown.id !== ticket.id) Object.assign(shown, { id: ticket.id, count: 0 });
    const fresh = ticket.events.slice(shown.count);
    if (!fresh.length) return;
    shown.count = ticket.events.length;
    setTrace((t) => [...t, ...ticketTrace(fresh)]);
  }, [ticket]);

  // 有新内容时，两边都滚到最下面
  useEffect(() => {
    for (const el of [chatRef.current, traceRef.current]) if (el) el.scrollTop = el.scrollHeight;
  }, [turns, trace, submitting, steps.length]);

  const ask = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      setBusy(true);
      setNote('');
      setInput('');
      setTurns((t) => [...t, { question: q, cards: [] }]);
      setTrace((t) => [...t, { kind: 'line', who: '用户', text: q, question: true }]);
      const patchLast = (patch: Partial<Turn>) =>
        setTurns((t) => [...t.slice(0, -1), { ...t[t.length - 1], ...patch }]);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, history }),
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          patchLast({ error: data.error ?? '这次没有完成，请稍后再试。' });
          return;
        }
        // 一行一个事件，边收边显示
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const raw of lines) {
            if (!raw.trim()) continue;
            const line = JSON.parse(raw) as ChatLine;
            if (line.type === 'ticket_view') {
              // 草稿这一步马上写进面板，保证排在「返回：草稿…」之前
              shownTicketEvents.current = { id: line.ticket.id, count: line.ticket.events.length };
              setTrace((t) => [...t, ...ticketTrace(line.ticket.events)]);
              setTicket(line.ticket);
              patchLast({ ticketId: line.ticket.id });
            } else if (line.type === 'answer') patchLast({ answer: line.text });
            else if (line.type === 'card') {
              const card = line.card;
              setTurns((t) => [...t.slice(0, -1), { ...t[t.length - 1], cards: [...t[t.length - 1].cards, card] }]);
              const item = toTrace(line);
              if (item) setTrace((t) => [...t, item]);
            }
            else if (line.type === 'error') patchLast({ error: line.message });
            else if (line.type === 'done') {
              setHistory(line.history);
              setRemaining(line.remaining);
              setReplay(line.replay);
            } else {
              const item = toTrace(line);
              if (item) setTrace((t) => [...t, item]);
            }
          }
        }
      } catch {
        patchLast({ error: '网络断了，这次没有完成。' });
      } finally {
        setBusy(false);
      }
    },
    [busy, history],
  );

  // 工单：提交中或未确认时，自动刷新和核实（和工单场景页一样的规则）
  useEffect(() => {
    if (!ticket || submitting) return;
    if (ticket.status !== 'submitting' && ticket.status !== 'unconfirmed') return;
    let live = true;
    const timer = setTimeout(async () => {
      const r = await (ticket.status === 'unconfirmed' ? ticketApi(`/${ticket.id}/check`, {}) : ticketApi('?lane=live')).catch(
        () => null,
      );
      if (live && r?.ticket) setTicket(r.ticket);
    }, 1500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ticket, submitting]);

  async function act(action: Action) {
    if (!ticket) return;
    setNote('');
    choose(action); // 先锁住这张卡，按过的按钮显示过去式
    if (action === 'confirm') setSubmitting(true);
    try {
      const r = await ticketApi(`/${ticket.id}/decision`, { action, confirmToken: ticket.confirmToken });
      if (r.ticket) setTicket(r.ticket);
      else setNote(r.error ?? '操作没有成功');
    } catch {
      setNote('网络断了，还不知道结果。请不要重复提交。');
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setTurns([]);
    setTrace([]);
    setHistory([]);
    setTicket(null);
    setNote('');
  }

  const outOfQuestions = remaining !== null && remaining <= 0 && !replay;

  return (
    <div className="overflow-hidden rounded-[20px] border border-ink/10 bg-white">
      <ConversationAnimationStyles />
      <div className="flex h-14 items-center justify-between gap-3 border-b border-ink/10 bg-[#3a6fb8]/[0.05] px-4 md:px-6">
        <p className="min-w-0 truncate text-[13px] text-ink/70">
          {replay
            ? '本地回放：用第五版测试录到的真实回答，没有调用模型'
            : 'Claude Haiku 5.5 实时回答 · 只有模拟数据'}
        </p>
        <button
          type="button"
          onClick={() => setShowTrace((v) => !v)}
          aria-pressed={showTrace}
          className="hidden flex-none rounded-full border border-ink/10 bg-white px-3.5 py-1.5 text-[13px] text-ink/75 transition-colors duration-200 ease-apple hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 lg:block"
        >
          {showTrace ? '收起后台面板' : '显示后台面板'}
        </button>
      </div>

      <div
        className={`grid grid-cols-1 gap-6 px-4 py-6 md:px-6 md:py-8 lg:items-start ${
          showTrace ? 'lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8' : ''
        }`}
      >
        <section
          aria-label="对话"
          className="mx-auto flex h-[640px] w-full min-w-0 max-w-[720px] flex-col overflow-hidden rounded-[18px] border border-ink/10 bg-ink/[0.03]"
        >
          <div ref={chatRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 [scrollbar-width:thin]">
            {turns.length === 0 && (
              <BotTurn avatar>
                <div className={BOT_TEXT}>
                  你好，我可以帮你查交易状态，遇到问题时告诉你银行的处理指引。我只能查，不能转账或修改任何东西。可以点下面的示例问题开始，中文或英文都可以。
                </div>
              </BotTurn>
            )}
            {turns.map((t, i) => (
              <div key={i} className="space-y-3">
                <div className="conv-turn-enter">
                  <UserTurn avatar>{t.question}</UserTurn>
                </div>
                <BotTurn avatar>
                  {t.answer !== undefined && needsCard(t.cards) ? (
                    // 一轮回复 = 一张卡片：模型那一两句话是卡片的开头句，明细由程序画
                    <div className="conv-bot-reply">
                      <ResponseCard
                        answer={t.answer}
                        cards={t.cards}
                        lang={isChinese(t.question) ? 'zh' : 'en'}
                        footer={
                          t.ticketId ? (
                            <ActionButtons
                              buttons={TICKET_COPY.pending.buttons}
                              mobile={false}
                              chosen={ticket?.id === t.ticketId ? steps[0]?.chosen : undefined}
                              // 这张工单已被新的替换，或下面已经有新卡：锁住
                              superseded={ticket?.id !== t.ticketId || steps.length > 1}
                              onPress={(b) => b.do !== 'support' && act(b.do)}
                            />
                          ) : undefined
                        }
                      />
                    </div>
                  ) : t.answer !== undefined ? (
                    // 没有卡片：纯文字气泡，宽度不超过默认卡片的 420
                    <div className="conv-bot-reply" style={{ maxWidth: 420 }}>
                      <p className={BOT_TEXT}>{t.answer.trim().replace(/\*\*/g, '')}</p>
                    </div>
                  ) : t.error ? (
                    <div className="conv-bot-reply" style={{ maxWidth: 420 }}>
                      <p className={`${BOT_TEXT} text-[#B03A2B]`}>{t.error}</p>
                    </div>
                  ) : (
                    <ThinkingDots label="正在查" />
                  )}
                </BotTurn>
                {/* 确认之后的工单状态卡，一张张追加在这一轮下面 */}
                {t.ticketId && ticket?.id === t.ticketId && (
                  <TicketThread
                    ticket={ticket}
                    steps={steps}
                    from={1}
                    waiting={submitting || ticket.status === 'submitting'}
                    mobile={false}
                    avatar
                    onAction={act}
                    onSupport={() => setNote('演示里没有真实客服。真实产品会在这里打开客服入口，并带上工单编号。')}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-ink/[0.06] px-4 pb-4 pt-3">
            {note && (
              <p role="status" className="text-[13px] leading-[1.5] text-ink/80">
                {note}
              </p>
            )}
            <div
              role="group"
              aria-label="示例问题"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden"
            >
              {SAMPLES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy || outOfQuestions}
                  onClick={() => ask(s)}
                  className="flex-none whitespace-nowrap rounded-2xl border border-ink/10 bg-white px-3 py-1.5 text-left md:whitespace-normal text-[12.5px] text-ink/75 transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 enabled:hover:border-[#3a6fb8]/55 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void ask(input);
              }}
            >
              <label className="sr-only" htmlFor="question">
                输入问题
              </label>
              <input
                id="question"
                value={input}
                maxLength={300}
                disabled={busy || outOfQuestions}
                onChange={(e) => setInput(e.target.value)}
                placeholder={outOfQuestions ? '这个演示的提问次数用完了' : '输入问题，例如：T1003 失败了怎么办？'}
                className="h-10 min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3 text-[14px] text-ink placeholder:text-ink/40 focus:border-[#3a6fb8]/60 focus:outline-none focus:ring-2 focus:ring-[#3a6fb8]/20 disabled:bg-ink/[0.03]"
              />
              <button
                type="submit"
                disabled={busy || !input.trim() || outOfQuestions}
                className="h-10 flex-none rounded-xl bg-[#3a6fb8] px-4 text-[14px] font-medium text-white transition-colors duration-200 ease-apple enabled:hover:bg-[#2e5ea4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 disabled:cursor-not-allowed disabled:opacity-50"
              >
                发送
              </button>
            </form>
            <div className="flex items-center justify-between text-[12px] text-ink/55">
              <span>{replay ? '回放不占提问次数' : remaining !== null ? `还能问 ${remaining} 句` : ''}</span>
              <button
                type="button"
                onClick={restart}
                disabled={busy}
                className="underline-offset-2 hover:text-ink hover:underline disabled:opacity-50"
              >
                重新开始对话
              </button>
            </div>
          </div>
        </section>

        <aside
          aria-label="程序在做什么"
          className={`min-w-0 ${showTrace ? '' : 'lg:hidden'}`}
        >
          <details open className="group lg:contents">
            <summary className={`${LABEL} cursor-pointer list-none lg:hidden`}>程序在做什么（点开 / 收起）</summary>
            <p className={`${LABEL} hidden lg:block`}>程序在做什么</p>
            <p className="mt-1.5 text-[13px] leading-[1.6] text-ink/65">
              用户只看到对话；这里是同一时间程序和 Claude 之间发生的事。红色是程序拦下的，蓝色是程序加上的。
            </p>
            <div ref={traceRef} className="mt-3 max-h-[540px] overflow-y-auto border-t border-ink/[0.06] pt-3 [scrollbar-width:thin]">
              {trace.length === 0 && <p className="text-[13px] text-ink/45">还没有提问。</p>}
              <ol className="space-y-2">
                {trace.map((item, i) =>
                  item.kind === 'stats' ? (
                    <li key={i} className="pb-2 text-[12px] text-ink/50">
                      {item.text}
                    </li>
                  ) : (
                    <li
                      key={i}
                      className={`grid grid-cols-[48px_1fr] gap-2 text-[13px] leading-[1.6] ${
                        item.question ? 'mt-3 border-t border-ink/[0.06] pt-3 first:mt-0 first:border-0 first:pt-0' : ''
                      }`}
                    >
                      <span className="text-ink/55">{item.who}</span>
                      <span
                        className={`min-w-0 break-words ${
                          item.tone === 'blocked'
                            ? 'text-[#B03A2B]'
                            : item.tone === 'guard'
                              ? 'text-[#234880]'
                              : 'text-ink/80'
                        }`}
                      >
                        {item.tone === 'blocked' && <strong className="font-medium">拦下：</strong>}
                        {item.tone === 'guard' && <strong className="font-medium">程序加上：</strong>}
                        {item.text}
                      </span>
                    </li>
                  ),
                )}
              </ol>
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}

