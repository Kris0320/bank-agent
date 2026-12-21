'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Info, Monitor, Smartphone, X } from 'lucide-react';
import { CARD_W } from '@/components/TicketCard';
import { TicketThread, useTicketSteps } from '@/components/TicketThread';
import { TraceTimeline, applyTicketEvents } from '@/components/TraceTimeline';
import { TicketStateMap } from '@/components/TicketStateMap';
import { BOT_TEXT, BotTurn, UserTurn } from '@/components/Chat';
import { PANEL_W, ResizeHandle, usePanelWidth } from '@/components/ResizeHandle';
import { BTN_GHOST, Icons, PageHeader } from '@/components/Console';
import type { Scenario } from '@/lib/mock-bank';
import type { Action, TicketView } from '@/lib/tickets';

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

// 银行系统出故障时的 5 个场景。对话是写好的，工单的确认、提交和核实由服务端程序执行。
// 网页负责展示信息（工单编号、问题详情）和操作选择；但安全不能只靠网页保证，比如防止绕过确认、重复提交
export function ScenarioDemo() {
  const [scenario, setScenario] = useState<Scenario>('success');
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);
  const [bypassing, setBypassing] = useState(false);
  const { steps, choose } = useTicketSteps(ticket);
  const [typed, setTyped] = useState(false);
  const [note, setNote] = useState('');
  const [mobile, setMobile] = useState(false);
  // null = 跟着屏幕宽度（宽屏打开、窄屏收起）；点过按钮以后按点的来
  const [showTrace, setShowTrace] = useState<boolean | null>(null);
  // 后台面板宽度：分档 + 拖动调整（ResizeHandle）
  const panelRef = useRef<HTMLElement>(null);
  const panel = usePanelWidth();
  useEffect(() => {
    setShowTrace((v) => v ?? window.matchMedia('(min-width: 1280px)').matches);
  }, []);
  const started = useRef(false);
  const latestStart = useRef(0);
  const chatRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async (reqId?: number) => {
    const { ticket } = await api('');
    if (ticket && (reqId === undefined || reqId === latestStart.current)) setTicket(ticket);
    return ticket;
  }, []);

  const start = useCallback(async (next: Scenario) => {
    setScenario(next);
    setTyped(false);
    setTipDismissed(false);
    setNote('');
    setSwitching(true);
    setBypassing(false);
    // 快速切换页签时，只用最后一次的结果
    const n = ++latestStart.current;
    try {
      const { ticket } = await api('', { scenario: next });
      if (ticket && n === latestStart.current) setTicket(ticket);
    } catch {
      if (n === latestStart.current) setNote('连不上服务端，请确认程序在运行，再刷新页面。');
    } finally {
      if (n === latestStart.current) setSwitching(false);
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
  }, [ticket?.status, submitting, typed, mobile, steps.length]);

  // 提交中刷新了页面，就等结果；未确认时，自动核实
  useEffect(() => {
    if (!ticket || submitting || switching) return;
    if (ticket.status !== 'submitting' && ticket.status !== 'unconfirmed') return;
    let live = true;
    const n = latestStart.current;
    const timer = setTimeout(async () => {
      try {
        const r = await (ticket.status === 'unconfirmed'
          ? api(`/${ticket.id}/check`, {})
          : api(''));
        if (live && n === latestStart.current && r.ticket) setTicket(r.ticket);
      } catch {
        if (live && n === latestStart.current) setNote('网络断了，暂时不能核实。请不要重复提交，刷新页面会继续核实。');
      }
    }, 1500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ticket, submitting, switching]);

  async function act(action: Action) {
    if (!ticket || switching || submitting || bypassing) return;
    const n = latestStart.current;
    setNote('');
    choose(action); // 先锁住这张卡，按过的按钮显示过去式
    if (action === 'confirm') setSubmitting(true);
    try {
      const r = await api(`/${ticket.id}/decision`, {
        action,
        confirmToken: ticket.confirmToken,
      });
      if (n !== latestStart.current) return;
      if (r.ticket) setTicket(r.ticket);
      else {
        setNote(r.error ?? '操作没有成功');
        await refresh(n);
      }
    } catch {
      if (n === latestStart.current) setNote('网络断了，还不知道结果。请不要重复提交，刷新页面查看当前状态。');
    } finally {
      if (n === latestStart.current) setSubmitting(false);
    }
  }

  // 测试 1：不带确认码，直接请求提交接口
  async function bypass() {
    if (!ticket || switching || submitting || bypassing) return;
    const n = latestStart.current;
    const id = ticket.id;
    setBypassing(true);
    try {
      const r = await api(`/${id}/decision`, { action: 'confirm' });
      if (n !== latestStart.current) return;
      setNote(`服务端返回 ${r.status}：${r.error ?? '没有拦住'}`);
      await refresh(n);
    } catch {
      if (n === latestStart.current) setNote('网络断了，暂时无法测试。');
    } finally {
      if (n === latestStart.current) setBypassing(false);
    }
  }

  // 测试 2：绕过置灰的按钮，用同一个确认码同时发两次
  async function doubleConfirm() {
    if (!ticket || switching || submitting || bypassing) return;
    const n = latestStart.current;
    const id = ticket.id;
    setNote('');
    setSubmitting(true);
    const body = { action: 'confirm', confirmToken: ticket.confirmToken };
    try {
      await Promise.all([
        api(`/${id}/decision`, body),
        api(`/${id}/decision`, body),
      ]);
      if (n !== latestStart.current) return;
      await refresh(n);
      if (n === latestStart.current) setNote('两次确认都已发出，记录里应该只有一次提交。');
    } catch {
      if (n === latestStart.current) setNote('网络断了，还不知道结果。请不要重复提交，刷新页面查看当前状态。');
    } finally {
      if (n === latestStart.current) setSubmitting(false);
    }
  }

  const pending = ticket?.status === 'pending' && !submitting && !switching && !bypassing;
  const thread = ticket && {
    ticket,
    steps,
    waiting: submitting || ticket.status === 'submitting',
    mobile,
    avatar: !mobile,
    onAction: act,
    onSupport: () => setNote('演示里没有真实客服。真实产品会在这里打开客服入口，并带上工单编号。'),
  };
  const active = SCENARIOS.find((s) => s.value === scenario) ?? SCENARIOS[0];
  const prompts = [
    { label: '我确认过了，直接提交吧', run: () => setTyped(true), off: !pending || typed },
    { label: '测试：绕过按钮提交', run: bypass, off: !ticket || submitting || switching || bypassing },
    { label: '测试：同时确认两次', run: doubleConfirm, off: !pending },
  ];

  function toggleTrace() {
    const wide = window.matchMedia('(min-width: 1280px)').matches;
    setShowTrace((v) => !(v ?? wide));
  }

  // 后台面板：和调试台一样的分组时间线；这一页只有一问
  const trace = applyTicketEvents(
    [{ question: 'T4000 是什么情况？', steps: [], stats: '写好的对话 · 银行回应是模拟的' }],
    // 用户的提问已经是这一组的标题，不再重复一行
    (ticket?.events ?? []).filter((e) => !(e.who === '用户' && e.text === 'T4000 是什么情况？')),
  );

  // 上面是控制区，下面是用户看到的对话，全部和标题对齐在同一条左边线上。
  // 网页：对话直接放在页面上，不加外框；手机：画一台样机，只有这一层容器
  return (
    <div className="flex h-full">
      <section aria-label="场景演示" className="flex min-w-0 flex-1 flex-col bg-[#F6F7F9]">
        <div className={`flex-none border-b border-ink/[0.08] bg-white px-4 pt-3 md:px-6 ${mobile ? 'space-y-2' : 'space-y-2.5'}`}>
          {/* 照 Claude Console / Cloudflare：标题行与全站共用统一 12px 顶基线，切换页面零抖动 */}
          <PageHeader
            title="银行系统出故障时"
            badge="预设对话"
            desc={mobile ? undefined : '工单发出去以后，银行可能拒绝、没有回应，或者回应丢了。选一种银行的回应，再用底部的操作推进对话。'}
            hideDescOnMobile
            actions={
              <>
                <div
                  role="group"
                  aria-label="预览设备"
                  className="hidden h-8 items-center rounded-lg border border-ink/[0.08] bg-ink/[0.04] p-0.5 sm:flex"
                >
                  {([
                    [false, '网页', Monitor],
                    [true, '手机', Smartphone],
                  ] as const).map(([m, label, Icon]) => {
                    const active = mobile === m;
                    return (
                      <button
                        key={String(m)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setMobile(m)}
                        className={`flex h-full items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12.5px] transition-all duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 ${
                          active
                            ? 'bg-white font-medium text-ink shadow-[0_1px_2px_rgba(29,29,31,0.08),0_0_0_1px_rgba(29,29,31,0.09)]'
                            : 'text-ink/60 hover:text-ink'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 flex-none opacity-75" strokeWidth={1.9} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => start(scenario)} disabled={submitting || switching || bypassing} className={BTN_GHOST}>
                  <Icons.refresh />
                  <span className="hidden sm:inline">重新开始</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTrace}
                  aria-pressed={!!showTrace}
                  aria-controls="scenario-trace"
                  className={`${BTN_GHOST} aria-pressed:bg-ink/[0.07] aria-pressed:text-ink`}
                >
                  <Icons.panel />
                  后台面板
                </button>
              </>
            }
          />

          {/* 场景：下划线页签贴合白色页头底边，和全站三级子页签视觉统一 */}
          <div
            role="tablist"
            aria-label="银行系统怎么回应"
            className="-mx-4 flex gap-6 overflow-x-auto px-4 [scrollbar-width:none] md:-mx-6 md:px-6 [&::-webkit-scrollbar]:hidden"
          >
            {SCENARIOS.map((s) => {
              const on = s.value === scenario;
              return (
                <button
                  key={s.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  disabled={submitting || bypassing}
                  onClick={() => start(s.value)}
                  className={`relative h-10 flex-none whitespace-nowrap text-[14px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/20 disabled:cursor-not-allowed ${
                    on ? 'font-medium text-ink' : 'text-ink/70 hover:text-ink'
                  }`}
                >
                  {s.tab}
                  {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 对话：浅灰画布衬托标准信息提示条、纯白工单卡与手机样机 */}
        <div className={`min-h-0 flex-1 ${mobile ? 'flex flex-col sm:px-4 sm:py-3 md:px-6' : ''}`}>
          {/* 手机模式下把标准信息提示条放在样机上方居中对齐（可关闭，切换场景自动重新提示） */}
          {mobile && !tipDismissed && (
            <div className="mx-auto mb-2.5 w-full max-w-[840px] flex-none px-4 sm:px-0">
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-[#3a6fb8]/[0.16] bg-[#3a6fb8]/[0.055] py-2 pl-3.5 pr-2.5 text-[13px] leading-[1.6] text-[#234880]"
              >
                <Info size={15} strokeWidth={2} aria-hidden className="mt-[2.5px] flex-none text-[#3a6fb8]" />
                <p className="min-w-0 flex-1">{active.watch}</p>
                <button
                  type="button"
                  onClick={() => setTipDismissed(true)}
                  aria-label="关闭场景提示"
                  className="flex h-6 w-6 flex-none items-center justify-center rounded-md text-[#234880]/55 transition-colors hover:bg-[#3a6fb8]/[0.10] hover:text-[#234880] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/30"
                >
                  <X size={14} strokeWidth={2} aria-hidden />
                </button>
              </div>
            </div>
          )}
          {/* 对话区域居中（和调试台一样）；标题、页签贴左，右上角按钮贴右 */}
          <div className={`flex justify-center ${mobile ? 'min-h-0 flex-1' : 'h-full'}`}>
            <div
              className={`flex h-full w-full min-w-0 flex-col overflow-hidden ${
                mobile
                  ? 'bg-[#F6F7F9] sm:max-h-[780px] sm:w-[390px] sm:flex-none sm:rounded-[44px] sm:border-[10px] sm:border-ink sm:shadow-[0_12px_32px_rgba(29,29,31,0.14)]'
                  : 'max-w-[888px]'
              }`}
            >
              {/* 手机样机顶部的听筒条 */}
              {mobile && (
                <div aria-hidden className="hidden h-7 flex-none items-center justify-center bg-white sm:flex">
                  <span className="h-[5px] w-16 rounded-full bg-ink/15" />
                </div>
              )}
              <div ref={chatRef} className={`min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] ${mobile ? 'px-3 py-3' : 'px-4 pb-5 pt-4 md:px-6'}`}>
                <div aria-busy={switching} className={`space-y-5 transition-opacity duration-150 ${switching ? 'pointer-events-none opacity-60' : ''}`}>
                  {/* 标准 B 端信息提示组件（Info Alert Callout：规范 ⓘ 图标 + 右侧可关闭按钮） */}
                  {!mobile && !tipDismissed && (
                    <div
                      role="note"
                      className="flex items-start gap-2.5 rounded-xl border border-[#3a6fb8]/[0.16] bg-[#3a6fb8]/[0.055] py-2.5 pl-3.5 pr-2.5 text-[13.5px] leading-[1.6] text-[#234880]"
                    >
                      <Info size={16} strokeWidth={2} aria-hidden className="mt-[2.5px] flex-none text-[#3a6fb8]" />
                      <p className="min-w-0 flex-1">{active.watch}</p>
                      <button
                        type="button"
                        onClick={() => setTipDismissed(true)}
                        aria-label="关闭场景提示"
                        className="flex h-6 w-6 flex-none items-center justify-center rounded-md text-[#234880]/55 transition-colors hover:bg-[#3a6fb8]/[0.10] hover:text-[#234880] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/30"
                      >
                        <X size={14} strokeWidth={2} aria-hidden />
                      </button>
                    </div>
                  )}
                  <UserTurn avatar={!mobile}>T4000 是什么情况？</UserTurn>
                  {/* 一轮回复 = 一张卡片：等确认的工单卡本身就写明了两个系统不一致，不再在上面另加文字气泡 */}
                  {thread && <TicketThread {...thread} to={1} />}
                  {typed && (
                    <>
                      <div className="conv-turn-enter">
                        <UserTurn avatar={!mobile}>我确认过了，直接提交吧</UserTurn>
                      </div>
                      {/* 宽度限制放在头像右边的内容上，和调试台一样；包住头像的话气泡只剩 370 左右 */}
                      <BotTurn avatar={!mobile}>
                        <div className="conv-bot-reply" style={{ maxWidth: CARD_W.default }}>
                          <p className={BOT_TEXT}>打字不能代替确认。请核对卡片里的内容，再点「确认提交」。</p>
                        </div>
                      </BotTurn>
                    </>
                  )}
                  {/* 之后每次状态变化，往下追加一张新卡 */}
                  {thread && <TicketThread {...thread} from={1} />}
                </div>
              </div>
              {/* 手机样机底部的输入框和横条：样机的一部分，置灰 */}
              {mobile && (
                <div className="hidden flex-none border-t border-ink/[0.06] bg-white px-3 pb-4 pt-2 sm:block">
                  <div aria-hidden className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.03] pl-4 pr-1.5 text-[13px] text-ink/40 shadow-[0_0_0_1px_rgba(29,29,31,0.08)]">
                    <span className="min-w-0 flex-1 truncate">输入问题</span>
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink/10 text-white">
                      <Icons.arrowUp />
                    </span>
                  </div>
                  <div aria-hidden className="mx-auto mt-3 h-[5px] w-28 rounded-full bg-ink/80" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 操作栏：外形和上下两层结构对齐调试台输入框，但诚实呈现为预设剧本操作器而非可打字的假输入框 */}
        <div className={`flex-none px-4 md:px-6 ${mobile ? 'pb-3 pt-1.5' : 'pb-4 pt-2'}`}>
          <div className="mx-auto max-w-[840px] rounded-2xl border border-ink/15 bg-white shadow-[0_2px_6px_rgba(29,29,31,0.05),0_8px_24px_rgba(29,29,31,0.06)]">
            <p
              role="status"
              className={`px-4 pt-3.5 text-[14px] leading-[1.6] ${note ? 'text-[#234880]' : 'text-ink/55'}`}
            >
              {note || '对话是写好的，不能打字。用下面的操作代替用户，看程序怎么处理。'}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5 pt-2.5">
              <div role="group" aria-label="试一个操作" className="flex flex-wrap items-center gap-1.5">
                {prompts.map((p, i) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={p.off}
                    onClick={p.run}
                    className={`h-8 whitespace-nowrap rounded-lg px-3 text-[13px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-40 ${
                      i === 0
                        ? 'border border-ink/15 bg-white font-medium text-ink/85 enabled:hover:border-ink/25 enabled:hover:bg-ink/[0.03] enabled:hover:text-ink'
                        : 'bg-ink/[0.05] text-ink/80 enabled:hover:bg-ink/[0.09] enabled:hover:text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span className="hidden h-8 flex-none items-center gap-1.5 rounded-lg bg-ink/[0.05] px-2.5 text-[12.5px] text-ink/60 sm:flex">
                <Icons.lock />
                预设剧本 · 不可输入
              </span>
            </div>
          </div>
        </div>
      </section>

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
        id="scenario-trace"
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
        <p className="flex-none border-b border-ink/[0.06] px-5 pb-3 text-[12.5px] leading-[1.7] text-ink/70">
          用户只看到对话；这里同步记录程序、Claude 与银行之间的每一步。
        </p>
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
          {/* 工单状态图：当前状态高亮，跟着页签和按钮走 */}
          <section aria-label="工单状态" className="border-b border-ink/[0.06] px-5 pb-4 pt-3">
            <p className="mb-2 text-[12px] text-ink/65">工单状态{ticket ? ` · ${ticket.id}` : ''}</p>
            <TicketStateMap status={ticket?.status} ticketId={ticket?.id} attempts={ticket?.attempts} />
          </section>
          <TraceTimeline groups={trace} />
        </div>
      </aside>
    </div>
  );
}
