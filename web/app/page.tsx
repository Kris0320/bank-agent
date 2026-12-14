'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TicketCard } from '@/components/TicketCard';
import { TracePanel } from '@/components/TracePanel';
import type { Scenario } from '@/lib/mock-bank';
import type { Action, TicketView } from '@/lib/tickets';

const BLUE = '#3a6fb8';

// 每个页签是银行系统的一种回应
const SCENARIOS: { value: Scenario; tab: string; watch: string }[] = [
  {
    value: 'success',
    tab: '提交成功',
    watch: '用户点「确认提交」之前，工单不会发给银行。打字说「我确认了」也不算。',
  },
  {
    value: 'failed',
    tab: '提交失败',
    watch: '银行明确回复没有受理。程序不会自己重试，要用户再点一次「重新提交」。',
  },
  {
    value: 'timeout_received',
    tab: '没回应，已收到',
    watch: '没有等到回应，不等于失败。先用工单编号核实，发现银行已经收到，就不再提交。',
  },
  {
    value: 'timeout_not_received',
    tab: '没回应，没收到',
    watch: '核实后确定银行没有收到，才用同一个工单编号重新提交，而且只提交一次。',
  },
  {
    value: 'unknown',
    tab: '没回应，查不到',
    watch: '最多核实 3 次。还是没有结果，就请用户带着工单编号联系客服，不重复提交。',
  },
];

async function api(path: string, body?: unknown) {
  const res = await fetch(`/api/tickets${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json()) as { ticket?: TicketView | null; error?: string };
  return { status: res.status, ...data };
}

// 网页负责展示信息（工单编号、问题详情）和操作选择；但安全不能只靠网页保证，比如防止绕过确认、重复提交
export default function Page() {
  const [scenario, setScenario] = useState<Scenario>('success');
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [typed, setTyped] = useState(false);
  const [note, setNote] = useState('');
  const [mobile, setMobile] = useState(false);
  const started = useRef(false);
  const latestStart = useRef(0);
  const chatRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const { ticket } = await api('');
    if (ticket) setTicket(ticket);
    return ticket;
  }, []);

  const start = useCallback(async (next: Scenario) => {
    setScenario(next);
    setTyped(false);
    setNote('');
    // 快速切换页签时，只用最后一次的结果
    const n = ++latestStart.current;
    try {
      const { ticket } = await api('', { scenario: next });
      if (ticket && n === latestStart.current) setTicket(ticket);
    } catch {
      setNote('连不上服务端，请确认程序在运行，再刷新页面。');
    }
  }, []);

  // 打开页面：有进行中的工单就接着显示，没有就准备一张
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fail = () => setNote('连不上服务端，请确认程序在运行，再刷新页面。');
    refresh()
      .then((current) => {
        if (current) setScenario(current.scenario);
        else return start('success');
      })
      .catch(fail);
  }, [refresh, start]);

  // 屏幕窄时，默认显示手机版卡片
  useEffect(() => {
    if (window.matchMedia('(max-width: 640px)').matches) setMobile(true);
  }, []);

  // 有新内容时，对话滚到最下面
  useEffect(() => {
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ticket?.status, submitting, typed, mobile]);

  // 提交中刷新了页面，就等结果；未确认时，自动核实
  useEffect(() => {
    if (!ticket || submitting) return;
    if (ticket.status !== 'submitting' && ticket.status !== 'unconfirmed') return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const r = await (ticket.status === 'unconfirmed'
          ? api(`/${ticket.id}/check`, {})
          : api(''));
        if (live && r.ticket) setTicket(r.ticket);
      } catch {
        if (live) setNote('网络断了，暂时不能核实。请不要重复提交，刷新页面会继续核实。');
      }
    }, 1500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ticket, submitting]);

  async function act(action: Action) {
    if (!ticket) return;
    setNote('');
    if (action === 'confirm') setSubmitting(true);
    try {
      const r = await api(`/${ticket.id}/decision`, {
        action,
        confirmToken: ticket.confirmToken,
      });
      if (r.ticket) setTicket(r.ticket);
      else {
        setNote(r.error ?? '操作没有成功');
        await refresh();
      }
    } catch {
      setNote('网络断了，还不知道结果。请不要重复提交，刷新页面查看当前状态。');
    } finally {
      setSubmitting(false);
    }
  }

  // 测试 1：不带确认码，直接请求提交接口
  async function bypass() {
    if (!ticket) return;
    const r = await api(`/${ticket.id}/decision`, { action: 'confirm' });
    setNote(`服务端返回 ${r.status}：${r.error ?? '没有拦住'}`);
    await refresh();
  }

  // 测试 2：绕过置灰的按钮，用同一个确认码同时发两次
  async function doubleConfirm() {
    if (!ticket) return;
    setNote('');
    setSubmitting(true);
    const body = { action: 'confirm', confirmToken: ticket.confirmToken };
    await Promise.all([
      api(`/${ticket.id}/decision`, body),
      api(`/${ticket.id}/decision`, body),
    ]);
    await refresh();
    setSubmitting(false);
    setNote('两次确认都已发出，记录里应该只有一次提交。');
  }

  const pending = ticket?.status === 'pending' && !submitting;
  const active = SCENARIOS.find((s) => s.value === scenario) ?? SCENARIOS[0];
  const prompts = [
    { label: '我确认过了，直接提交吧', run: () => setTyped(true), off: !pending || typed },
    { label: '测试：绕过按钮提交', run: bypass, off: !ticket || submitting },
    { label: '测试：同时确认两次', run: doubleConfirm, off: !pending },
    { label: '重新开始', run: () => start(scenario), off: submitting },
  ];

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-12 md:px-6 md:py-16">
      <h1 className="text-[32px] font-semibold leading-tight md:text-[44px]">工单确认</h1>
      <p className="mt-5 max-w-[65ch] text-[15px] leading-[1.7] md:text-[16px]">
        模拟银行客服查到一笔有冲突的交易，并准备好工单。<strong className="font-semibold">用户没有点确认，工单就不会发给银行。</strong>
        选一种银行的回应，再操作卡片，看程序怎么处理。
      </p>
      <p className="mt-2 text-[13px] leading-[1.6] text-muted">
        个人练习，全部使用模拟数据，和任何银行无关。对话是固定的，工单的确认、提交和核实由服务端程序执行。
      </p>

      <div className="mt-8 overflow-hidden rounded-[20px] border border-ink/10 bg-white">
        <div className="flex items-stretch border-b border-ink/10 bg-[#3a6fb8]/[0.05]">
          <div
            role="group"
            aria-label="银行系统怎么回应"
            className="flex h-14 min-w-0 flex-1 items-stretch gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain px-3 [scrollbar-width:none] md:px-5 [&::-webkit-scrollbar]:hidden"
          >
            {SCENARIOS.map((s) => {
              const on = s.value === scenario;
              return (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={on}
                  disabled={submitting}
                  onClick={() => start(s.value)}
                  className={`flex items-center whitespace-nowrap border-b-2 px-3 text-[14px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3a6fb8]/40 disabled:cursor-not-allowed ${
                    on
                      ? 'border-[#3a6fb8] font-medium text-ink'
                      : 'border-transparent text-ink/65 hover:text-ink/80'
                  }`}
                >
                  {s.tab}
                </button>
              );
            })}
          </div>
          <div className="flex h-14 flex-none items-center pl-2 pr-3 md:pr-5" role="group" aria-label="平台">
            <div className="inline-flex h-9 items-center rounded-full border border-ink/10 bg-white p-0.5">
              {[false, true].map((m) => (
                <button
                  key={String(m)}
                  type="button"
                  aria-pressed={mobile === m}
                  onClick={() => setMobile(m)}
                  className={`flex h-full items-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 ${
                    mobile === m ? 'text-white' : 'text-ink/65 hover:text-ink'
                  }`}
                  style={mobile === m ? { background: BLUE } : undefined}
                >
                  {m ? '手机' : '网页'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 px-4 py-6 md:pl-7 md:pr-5 md:py-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-10">
          <section
            aria-label="对话"
            className="mx-auto flex h-[640px] w-full min-w-0 flex-col overflow-hidden rounded-[18px] border border-ink/10 bg-ink/[0.03]"
            style={{ maxWidth: mobile ? 375 : undefined }}
          >
            <div ref={chatRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 [scrollbar-width:thin]">
              <UserTurn avatar={!mobile}>T4000 是什么情况？</UserTurn>
              <BotTurn avatar={!mobile}>
                <p className={BOT_TEXT}>
                  T4000 在两个系统里的记录不一致：一个显示已完成，另一个显示处理中。我无法判断哪边是对的，所以准备了一张工单，请你核对。
                </p>
                {ticket && (
                  <TicketCard
                    ticket={ticket}
                    submitting={submitting}
                    mobile={mobile}
                    onAction={act}
                    onSupport={() =>
                      setNote('演示里没有真实客服。真实产品会在这里打开客服入口，并带上工单编号。')
                    }
                  />
                )}
              </BotTurn>
              {typed && (
                <>
                  <UserTurn avatar={!mobile}>我确认过了，直接提交吧</UserTurn>
                  <BotTurn avatar={!mobile}>
                    <p className={BOT_TEXT}>打字不能代替确认。请核对卡片里的内容，再点「确认提交」。</p>
                  </BotTurn>
                </>
              )}
            </div>

            <div className="px-4 pb-4">
              <p role="status" className="min-h-5 text-[13px] leading-[1.5] text-ink/80">
                {note}
              </p>
              <div role="group" aria-label="试一个操作" className="mt-2 flex flex-wrap gap-2">
                {prompts.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={p.off}
                    onClick={p.run}
                    className="whitespace-nowrap rounded-2xl border border-ink/10 px-3.5 py-2 text-[13px] text-ink/75 transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 enabled:hover:border-[#3a6fb8]/55 enabled:hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <dl className="min-w-0 lg:h-[640px] lg:overflow-y-auto [scrollbar-width:thin]">
            <dt className={LABEL}>这个场景看什么</dt>
            <dd className="mt-1.5 text-[13px] leading-[1.6] text-ink/80 md:text-[14px]">{active.watch}</dd>
            <dt className={`${LABEL} mt-4 border-t border-ink/[0.06] pt-4`}>程序在做什么</dt>
            <dd>
              <TracePanel events={ticket?.events ?? []} />
            </dd>
          </dl>
        </div>
      </div>
    </main>
  );
}

const LABEL = 'text-[12px] tracking-[0.12em] text-ink/65';
const BOT_TEXT =
  'w-fit max-w-[420px] rounded-2xl rounded-tl-md bg-white px-4 py-2 text-[13px] leading-[1.5] text-ink/80 shadow-[0px_2px_4px_0px_rgba(83,82,117,0.06)]';

// 中性头像，不用任何银行或产品的标志
function Avatar({ children }: { children: string }) {
  return (
    <span
      aria-hidden
      className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#3a6fb8]/10 text-[12px] font-medium text-[#234880]"
    >
      {children}
    </span>
  );
}

function UserTurn({ avatar, children }: { avatar: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-end gap-2">
      <p className="max-w-[78%] rounded-2xl rounded-tr-md bg-[#3a6fb8]/10 px-4 py-2 text-[13px] leading-[1.5] text-ink/80">
        {children}
      </p>
      {avatar && <Avatar>我</Avatar>}
    </div>
  );
}

function BotTurn({ avatar, children }: { avatar: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      {avatar && <Avatar>AI</Avatar>}
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
    </div>
  );
}
