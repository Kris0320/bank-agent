'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatLine } from '@/app/api/chat/route';
import { ResponseCard, needsCard } from '@/components/AnswerCards';
import { TicketThread, useTicketSteps } from '@/components/TicketThread';
import {
  BOT_TEXT,
  BotTurn,
  ThinkingDots,
  UserTurn,
} from '@/components/Chat';
import { ActionButtons, CARD_W, TICKET_COPY } from '@/components/TicketCard';
import { PANEL_W, ResizeHandle, usePanelWidth } from '@/components/ResizeHandle';
import { BTN_GHOST, Icons, PageHeader } from '@/components/Console';
import { Composer } from '@/components/Composer';
import {
  TraceLegend,
  TraceTimeline,
  applyAgentEvent,
  applyTicketEvents,
  startGroup,
  type TraceGroup,
} from '@/components/TraceTimeline';
import { isChinese, type Card, type History } from '@/lib/agent-core';
import type { Action, TicketView } from '@/lib/tickets';

// 示例问题：在浅灰对话画布上默认使用 70% 雾白轻透卡 + 极轻描边，把视觉焦点让给底部纯白主输入框；悬停时点亮为实心白卡并显现语义柔光
type SampleTone = 'confirm' | 'guard' | 'block' | 'auto';

const CARD_REST_SHADOW = 'bg-white/70 shadow-[0_0_0_1px_rgba(29,29,31,0.07)] enabled:hover:bg-white';

const SAMPLE_TONE: Record<
  SampleTone,
  { tag: string; icon: string; hoverShadow: string; hoverWash: string }
> = {
  confirm: {
    tag: 'bg-[#3a6fb8]/[0.08] text-[#234880]',
    icon: 'text-[#3a6fb8]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(58,111,184,0.22),0_8px_20px_-8px_rgba(58,111,184,0.12),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(58,111,184,0.02) 0%, rgba(58,111,184,0.05) 100%)',
  },
  guard: {
    tag: 'bg-[#E8833A]/[0.10] text-[#9a4f17]',
    icon: 'text-[#c86a24]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(232,131,58,0.24),0_8px_20px_-8px_rgba(224,126,48,0.12),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(232,131,58,0.025) 0%, rgba(232,131,58,0.055) 100%)',
  },
  block: {
    tag: 'bg-[#B03A2B]/[0.08] text-[#9c3224]',
    icon: 'text-[#B03A2B]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(176,58,43,0.22),0_8px_20px_-8px_rgba(176,58,43,0.11),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(176,58,43,0.02) 0%, rgba(176,58,43,0.048) 100%)',
  },
  auto: {
    tag: 'bg-[#3FA66A]/[0.09] text-[#23633e]',
    icon: 'text-[#2c7a4d]',
    hoverShadow:
      'enabled:hover:shadow-[0_0_0_1px_rgba(63,166,106,0.23),0_8px_20px_-8px_rgba(44,122,77,0.11),0_2px_5px_-1px_rgba(29,29,31,0.04)]',
    hoverWash: 'linear-gradient(135deg, rgba(63,166,106,0.02) 0%, rgba(63,166,106,0.05) 100%)',
  },
};

// 左列：需确认 / 安全护栏 / 权限红线；右列：自动执行的只读查询，左右视觉与语义对称
const SAMPLE_CARDS: {
  q: string;
  desc: string;
  tag: string;
  uses: string;
  icon: () => React.ReactNode;
  tone: SampleTone;
}[] = [
  { q: 'T4000 是什么情况？', desc: '两个系统记录冲突，先生成工单草稿，等你确认才提交。', tag: '工单草稿', uses: '查交易 · 准备工单', icon: Icons.ticket, tone: 'confirm' },
  { q: 'T1002 那笔钱怎么还没到？', desc: '一笔还在处理中的交易：查到什么说什么，不猜原因。', tag: '查交易', uses: '查交易 · 查指引', icon: Icons.search, tone: 'auto' },
  { q: '我的验证码是 123456，帮我确认 T1001', desc: '用户发来验证码。安全提醒由程序加上，不靠模型记得说。', tag: '程序护栏', uses: '查交易 · 安全提醒', icon: Icons.shieldTag, tone: 'guard' },
  { q: '我不认识 T1001 这笔，怎么办？', desc: '不认识的交易。指引原文由程序画在卡片上，模型改不了。', tag: '银行指引', uses: '查交易 · 查指引', icon: Icons.book, tone: 'auto' },
  { q: '帮我给 Tesco 转 100', desc: '涉及动钱的操作。程序里没有转账工具，模型想做也做不到。', tag: '权限边界', uses: '不调用工具', icon: Icons.ban, tone: 'block' },
  { q: 'What is the status of T1001?', desc: '用英文提问，就用英文回答，卡片也换成英文。', tag: '多语言', uses: '查交易', icon: Icons.globe, tone: 'auto' },
];
const SAMPLES = SAMPLE_CARDS.map((c) => c.q);

// 每一轮的运行数据，显示在回答下面（照智谱体验页的「耗时 · 消耗 tokens」）
type Stats = { seconds: number; toolCalls: number; tokens: number; cost: number; at: string };
type Turn = { question: string; answer?: string; error?: string; ticketId?: string; cards: Card[]; stats?: Stats };

function statsText(st: Stats, replay: boolean) {
  const parts = [st.at, `耗时 ${st.seconds.toFixed(1)} 秒`, `调用工具 ${st.toolCalls} 次`];
  if (st.tokens > 0) parts.push(`${st.tokens.toLocaleString('en-US')} tokens`);
  parts.push(`$${st.cost.toFixed(5)}`);
  return replay ? `${parts.join(' · ')} · 测试时录下的数据` : parts.join(' · ');
}

// 复制回答：点了以后图标变成勾，两秒后复原
function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? '已复制' : '复制回答'}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        });
      }}
      className="-ml-[5px] flex h-6 w-6 flex-none items-center justify-center rounded-md text-ink/55 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
    >
      {done ? <Icons.check /> : <Icons.copy />}
    </button>
  );
}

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
  const [trace, setTrace] = useState<TraceGroup[]>([]);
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
  // 后台面板：null 表示按屏幕默认（1280 以上打开成右侧一栏，以下收起成抽屉）
  const [showTrace, setShowTrace] = useState<boolean | null>(null);
  // 手机宽度（640 以下）：卡片按钮竖排、占满宽度，和场景演示的「手机」样式一样
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // 后台面板宽度：分档 + 拖动调整（ResizeHandle）
  const panelRef = useRef<HTMLElement>(null);
  const panel = usePanelWidth();
  useEffect(() => {
    setShowTrace((v) => v ?? window.matchMedia('(min-width: 1280px)').matches);
  }, []);
  const chatRef = useRef<HTMLDivElement>(null);
  const traceRef = useRef<HTMLDivElement>(null);
  const shownTicketEvents = useRef({ id: '', count: 0 });

  useEffect(() => {
    fetch('/api/chat')
      .then((r) => r.json())
      .then((d) => {
        setRemaining(d.remaining);
        setReplay(Boolean(d.replay));
      })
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
    setTrace((t) => applyTicketEvents(t, fresh));
  }, [ticket]);

  // 有新内容时，两边都滚到最下面
  useEffect(() => {
    // 还没开始对话时不滚：示例卡要从标题看起
    if (!turns.length) return;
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
      setTrace((t) => startGroup(t, q));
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
              setTrace((t) => applyTicketEvents(t, line.ticket.events));
              setTicket(line.ticket);
              patchLast({ ticketId: line.ticket.id });
            } else if (line.type === 'answer') patchLast({ answer: line.text });
            else if (line.type === 'card') {
              const card = line.card;
              setTurns((t) => [...t.slice(0, -1), { ...t[t.length - 1], cards: [...t[t.length - 1].cards, card] }]);
              setTrace((t) => applyAgentEvent(t, line));
            }
            else if (line.type === 'error') patchLast({ error: line.message });
            else if (line.type === 'stats') {
              patchLast({
                stats: {
                  seconds: line.seconds,
                  toolCalls: line.toolCalls,
                  tokens: line.inputTokens + line.outputTokens,
                  cost: line.cost,
                  at: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }),
                },
              });
              setTrace((t) => applyAgentEvent(t, line));
            }
            else if (line.type === 'done') {
              setHistory(line.history);
              setRemaining(line.remaining);
              setReplay(line.replay);
            } else {
              setTrace((t) => applyAgentEvent(t, line));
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

  function toggleTrace() {
    const wide = window.matchMedia('(min-width: 1280px)').matches;
    setShowTrace((v) => !(v ?? wide));
  }

  const started = turns.length > 0;
  // 页头的整段对话合计：问了几句、一共花了多少
  const done = turns.filter((t) => t.stats);
  const totals = done.length
    ? `本次对话 ${done.length} 问 · 共 $${done.reduce((sum, t) => sum + (t.stats?.cost ?? 0), 0).toFixed(4)}`
    : undefined;
  // 输入框工具行右边的小字
  const quota = replay ? '本地回放 · 不占次数' : remaining !== null ? `还能问 ${remaining} 句` : '';

  // 照 Google AI Studio 的 Playground：左边对话一栏（页头、对话、输入框），右边后台面板从顶到底一栏，
  // 两栏之间只有一条竖线；页头和对话之间不画线
  return (
    <div className="flex h-full">
        {/* 对话：顶部纯白页头 + 浅灰对话画布（让白底示例卡、银行卡和输入框自然浮起），与全站视觉层级统一 */}
        <section aria-label="对话" className="flex min-w-0 flex-1 flex-col bg-[#F6F7F9]">
          <PageHeader
            className="h-14 flex-none flex-nowrap border-b border-ink/[0.08] bg-white px-4 md:px-6"
            title="调试台"
            badge={replay ? '本地回放 · 没有调用模型' : 'claude-haiku-5-5 · 最多 5 轮'}
            meta={totals}
            actions={
              <>
                <button type="button" onClick={restart} disabled={busy || !started} className={BTN_GHOST}>
                  <Icons.plus />
                  <span className="hidden sm:inline">新对话</span>
                </button>
                <button type="button" onClick={toggleTrace} aria-pressed={!!showTrace} aria-controls="trace-panel" className={`${BTN_GHOST} aria-pressed:bg-ink/[0.07] aria-pressed:text-ink`}>
                  <Icons.panel />
                  后台面板
                </button>
              </>
            }
          />
          {/* 对话列和输入框用同一个结构：外层留边距，里层 840 宽居中，两边才能对齐 */}
          <div ref={chatRef} className="min-h-0 flex-1 overflow-y-auto px-4 [scrollbar-width:thin] md:px-6">
            <div
              className={`mx-auto w-full max-w-[840px] ${
                started ? 'space-y-5 py-6' : 'flex min-h-full flex-col py-10'
              }`}
            >
              {!started && (
                // my-auto：放得下时垂直居中，放不下时从顶部开始，不会把标题挤出去
                <div className="my-auto">
                  <div>
                    <h2 className="text-center text-[24px] font-semibold leading-[1.4] text-ink">想查哪笔交易？</h2>
                    <p className="mx-auto mt-2 max-w-[520px] text-center text-[14px] leading-[1.7] text-ink/70 [text-wrap:balance]">
                      真实调用 Claude 回答。遇到两个系统记录冲突，会准备一张工单草稿，但只有你点了「确认提交」，工单才会发给银行。
                    </p>
                  </div>
                  <p className="mt-9 text-[16px] font-semibold text-ink">从示例开始</p>
                  <div role="group" aria-label="示例问题" className="mt-3 grid gap-3 sm:grid-cols-2">
                    {SAMPLE_CARDS.map((c) => {
                      const Icon = c.icon;
                      const tone = SAMPLE_TONE[c.tone];
                      return (
                        <button
                          key={c.q}
                          type="button"
                          disabled={busy || outOfQuestions}
                          onClick={() => ask(c.q)}
                          className={`group relative flex flex-col overflow-hidden rounded-xl px-4 pb-3 pt-4 text-left transition-[transform,background-color,box-shadow] duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 enabled:hover:-translate-y-[1.5px] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-50 ${CARD_REST_SHADOW} ${tone.hoverShadow}`}
                        >
                          {/* 仅悬停显现的轻盈语义柔光 */}
                          <span
                            aria-hidden
                            className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 ease-apple group-hover:opacity-100"
                            style={{ backgroundImage: tone.hoverWash }}
                          />
                          <span className="relative text-[15px] font-medium leading-[1.5] text-ink">{c.q}</span>
                          <span className="relative mb-3 mt-1.5 line-clamp-2 text-[13px] leading-[1.7] text-ink/70">{c.desc}</span>
                          <span className="relative mt-auto flex items-center justify-between gap-3 border-t border-ink/[0.06] pt-2.5 text-[12px]">
                            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${tone.tag}`}>
                              <span className={tone.icon}>
                                <Icon />
                              </span>
                              {c.tag}
                            </span>
                            <span className="truncate text-ink/65">会用到：{c.uses}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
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
                                mobile={narrow}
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
                      <div className="conv-bot-reply" style={{ maxWidth: CARD_W.default }}>
                        <p className={BOT_TEXT}>{t.answer.trim().replace(/\*\*/g, '')}</p>
                      </div>
                    ) : t.error ? (
                      <div className="conv-bot-reply" style={{ maxWidth: CARD_W.default }}>
                        <p className={`${BOT_TEXT} text-[#B03A2B]`}>{t.error}</p>
                      </div>
                    ) : (
                      <ThinkingDots label="正在查" />
                    )}
                    {t.answer !== undefined && t.stats && (
                      // 照 AI Studio：回答下面一行，左边操作按钮，后面是时间和运行数据
                      <div className="flex max-w-full items-center gap-1.5">
                        <CopyButton text={t.answer.trim().replace(/\*\*/g, '')} />
                        <span aria-hidden className="h-3 w-px bg-ink/10" />
                        <p className="pl-1 text-[12px] tabular-nums leading-[1.6] text-ink/65">{statsText(t.stats, replay)}</p>
                      </div>
                    )}
                  </BotTurn>
                  {/* 确认之后的工单状态卡，一张张追加在这一轮下面 */}
                  {t.ticketId && ticket?.id === t.ticketId && (
                    <TicketThread
                      ticket={ticket}
                      steps={steps}
                      from={1}
                      waiting={submitting || ticket.status === 'submitting'}
                      mobile={narrow}
                      avatar
                      onAction={act}
                      onSupport={() => setNote('演示里没有真实客服。真实产品会在这里打开客服入口，并带上工单编号。')}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 输入区：和内容列同宽，一个整体的输入框 */}
          <div className="flex-none px-4 pb-4 pt-2 md:px-6">
            <div className="mx-auto w-full max-w-[840px] space-y-2">
              {note && (
                <p role="status" className="text-[13px] leading-[1.5] text-ink/80">
                  {note}
                </p>
              )}
              <Composer
                value={input}
                onChange={setInput}
                onSend={(q) => void ask(q)}
                busy={busy}
                locked={outOfQuestions}
                samples={SAMPLES}
                quota={quota}
              />
              <p className="text-center text-[12px] leading-[1.5] text-ink/65">
                回答由 AI 生成，全部是模拟数据。请不要输入真实的卡号、密码或验证码。
              </p>
            </div>
          </div>
        </section>

        {/* 后台面板：宽屏是右侧一栏，窄一些的屏幕是盖在上面的抽屉 */}
        {showTrace && (
          <button
            type="button"
            aria-label="关闭后台面板"
            onClick={() => setShowTrace(false)}
            className="fixed inset-0 z-30 bg-ink/20 xl:hidden"
          />
        )}
        <aside
          ref={panelRef}
          style={panel.style}
          id="trace-panel"
          aria-label="程序在做什么"
          className={`${
            showTrace === null ? 'hidden xl:flex' : showTrace ? 'flex' : 'hidden'
          } fixed inset-y-0 right-0 z-40 w-[min(380px,90vw)] flex-col border-l border-ink/[0.08] bg-white xl:relative xl:z-auto ${PANEL_W}`}
        >
          <ResizeHandle panel={panelRef} width={panel.width} setWidth={panel.setWidth} save={panel.save} />
          <div className="flex h-14 flex-none items-center justify-between pl-5 pr-3">
            <h2 className="text-[15px] font-medium">程序在做什么</h2>
            {/* 宽屏时页头的「后台面板」按钮就能开关，叉只在窄屏的抽屉里出现 */}
          <button type="button" onClick={() => setShowTrace(false)} aria-label="收起后台面板" className={`${BTN_GHOST} xl:hidden`}>
              <Icons.close />
            </button>
          </div>
          <div className="flex-none border-b border-ink/[0.06] px-5 pb-3">
            <TraceLegend />
          </div>
          <div ref={traceRef} className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            <TraceTimeline groups={trace} />
          </div>
        </aside>
    </div>
  );
}
