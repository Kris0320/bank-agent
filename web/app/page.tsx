'use client';

import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { LiveDemo } from '@/components/LiveDemo';
import { ScenarioDemo } from '@/components/ScenarioDemo';
import { EvalView } from '@/components/EvalView';
import { OverviewView, ProjectBackgroundModal } from '@/components/OverviewView';
import { GuardrailsView } from '@/components/GuardrailsView';
import { DifyView } from '@/components/DifyView';
import { ChangelogModal, RELEASES } from '@/components/ChangelogModal';
import { BTN_GHOST, Icons, PageHeader } from '@/components/Console';
import { Logo } from '@/components/Logo';

const VIEWS = [
  {
    key: 'overview',
    group: '项目',
    nav: '概览',
    icon: Icons.info,
    title: '项目概览',
    badge: '独立项目 · 模拟数据',
    doc: { label: 'PRD 文档', href: 'https://github.com/Kris0320/bank-agent/blob/main/docs/PRD.md' },
    intro: '这个项目练的是模型外面那一层（harness）：工具、上下文、权限和测试。',
    tabs: [
      { id: 'summary', label: '总览' },
      { id: 'scope', label: '能力边界' },
    ],
  },
  {
    key: 'live',
    group: '演示',
    nav: '调试台',
    icon: Icons.chat,
    title: '和 Agent 对话',
    intro: (
      <>
        真实调用 Claude 回答。它能查交易、转述银行事先写好的指引；遇到两个系统记录冲突，会准备一张工单草稿，
        <strong className="font-medium text-ink/85">但只有你点了「确认提交」，工单才会发给银行。</strong>
        后台面板显示每一步程序做了什么、拦下了什么。
      </>
    ),
  },
  {
    key: 'scenarios',
    group: '演示',
    nav: '场景演示',
    icon: Icons.demo,
    title: '银行系统出故障时',
    intro: (
      <>
        工单发出去以后，银行可能拒绝、没有回应，或者回应丢了。这些情况在真实对话里很难碰到，所以这里用写好的对话，
        <strong className="font-medium text-ink/85">只模拟银行的回应</strong>
        ；工单的确认、提交和核实仍由服务端程序执行。选一种回应，再操作卡片。
      </>
    ),
  },
  {
    key: 'guardrails',
    group: '设计',
    nav: '权限与护栏',
    icon: Icons.shield,
    title: '权限与护栏',
    badge: '6 个动作 · 9 道护栏',
    doc: { label: '权限矩阵', href: 'https://github.com/Kris0320/bank-agent/blob/main/docs/permissions.md' },
    intro: '能用程序保证的，不交给提示词；每个动作按能否撤回、后果归谁和判断可靠度分级，并链到测试。',
    tabs: [
      { id: 'actions', label: '动作权限' },
      { id: 'guards', label: '护栏与风险' },
    ],
  },
  {
    key: 'eval',
    group: '评估',
    nav: '测试评估',
    icon: Icons.checks,
    title: '测试评估',
    badge: '44 条用例 · 6 次运行',
    doc: { label: '测试用例', href: 'https://github.com/Kris0320/bank-agent/blob/main/tests/cases.md' },
    intro: '44 条固定用例覆盖查询、追问、转人工、故障与越权；每改一版重跑全部并逐条人工复核回答。',
    tabs: [
      { id: 'summary', label: '评估总览' },
      { id: 'cases', label: '逐条用例' },
    ],
  },
  {
    key: 'dify',
    group: '评估',
    nav: 'Dify 对比',
    icon: Icons.workflow,
    title: 'Dify 对比',
    badge: 'Dify 对话流程 · 2026-12-15',
    doc: { label: '流程说明', href: 'https://github.com/Kris0320/bank-agent/blob/main/docs/dify/README.md' },
    intro: '同一类问题，用 Dify 搭成流程，和代码版 Agent 比较。',
    tabs: [
      { id: 'overview', label: '结论与分路' },
      { id: 'rag', label: '分类与 RAG 调优' },
      { id: 'reproduce', label: '过程截图与复现' },
    ],
  },
] as const;

type ViewKey = (typeof VIEWS)[number]['key'];
const GROUP_NAMES = ['项目', '演示', '设计', '评估'] as const;
// 报表类页面：放在居中的版心里
const REPORTS: ViewKey[] = ['overview', 'guardrails', 'eval', 'dify'];
const isView = (k: string): k is ViewKey => VIEWS.some((v) => v.key === k);

const REPO = 'https://github.com/Kris0320/bank-agent';
const SIDEBAR_KEY = 'bank-agent:sidebar-collapsed';

export default function Page() {
  const [view, setView] = useState<ViewKey>('overview');
  // 调试台、场景演示首次进入时才挂载，避免打开概览就发接口；挂载后保持在 DOM 里，切走不丢状态
  const [mounted, setMounted] = useState<{ live: boolean; scenarios: boolean }>({ live: false, scenarios: false });
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);
  // 桌面端左侧栏支持收起为纯图标窄栏（64px），记住用户偏好
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_KEY) === '1') setCollapsed(true);
    } catch {
      // 忽略隐私模式存储限制
    }
  }, []);
  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }
  // 每个报表页独立记住当前三级子页签（默认选中第一个）
  const [subTab, setSubTab] = useState<Record<string, string>>({
    overview: 'summary',
    guardrails: 'actions',
    eval: 'summary',
    dify: 'overview',
  });
  const active = VIEWS.find((v) => v.key === view)!;
  const activeTabs = 'tabs' in active ? active.tabs : null;
  const currentTab = activeTabs ? (subTab[view] ?? activeTabs[0].id) : '';
  const mainRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLDivElement>(null);

  function switchTab(id: string) {
    setSubTab((prev) => ({ ...prev, [view]: id }));
    mainRef.current?.scrollTo({ top: 0 });
  }

  useEffect(() => {
    if (view === 'live' && !mounted.live) setMounted((m) => ({ ...m, live: true }));
    if (view === 'scenarios' && !mounted.scenarios) setMounted((m) => ({ ...m, scenarios: true }));
  }, [view, mounted.live, mounted.scenarios]);

  // 移动端切换页面时把当前导航项滚进视野
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [view]);

  // 地址栏 #eval 这样的锚点可以直接打开某一页，方便分享
  useEffect(() => {
    const fromHash = () => {
      // #eval:12 这样带编号的地址，前半段是页面；空 hash 回到概览（例如点浏览器后退）
      const parts = window.location.hash.slice(1).split(':');
      const k = parts[0];
      if (!k) {
        setView('overview');
        mainRef.current?.scrollTo({ top: 0 });
      } else if (isView(k)) {
        setView(k);
        // #eval:12 直接切到「测试评估」的「逐条用例」子页签
        if (k === 'eval' && parts[1]) {
          setSubTab((prev) => ({ ...prev, eval: 'cases' }));
        }
        mainRef.current?.scrollTo({ top: 0 });
      }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);

  function go(k: ViewKey) {
    setView(k);
    history.replaceState(null, '', k === 'overview' ? window.location.pathname : `#${k}`);
    mainRef.current?.scrollTo({ top: 0 });
  }

  // 混合双底板（照 Vercel / Supabase / CodeArts）：
  // 左侧菜单纯白 + 细竖线；4 个高密度报表页用极浅冷灰底板托起白色模块卡；2 个对话工作台保持纯白无框画布
  const isReport = REPORTS.includes(view);
  return (
    <div className="flex h-dvh flex-col bg-white lg:flex-row">
      <aside
        className={`relative z-30 flex-none border-b border-ink/[0.08] bg-white lg:flex lg:flex-col lg:border-b-0 lg:border-r lg:transition-[width] lg:duration-200 lg:ease-apple ${
          collapsed ? 'lg:w-[64px]' : 'lg:w-[232px]'
        }`}
      >
        {/* 锁定图标与 Logo 水平坐标：Logo 始终在 left=19px（26px 宽，中心 x=32px）；
            导航与底部图标始终在容器 12px + 按钮 12px = left=24px（16px 宽，中心 x=32px）。
            收起到 64px 时所有图标原地不动，0px 横向/纵向跳动 */}
        <div className="flex h-12 items-center justify-between gap-3 px-4 lg:h-16 lg:px-[19px]">
          <p
            title={collapsed ? 'Bank Agent 控制台' : undefined}
            className="flex min-w-0 items-center gap-2.5 text-[16px] font-semibold text-ink"
          >
            <Logo />
            <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>Bank Agent 控制台</span>
          </p>
          <div className="flex flex-none items-center gap-1 lg:hidden">
            <button
              type="button"
              onClick={() => setChangelogOpen(true)}
              aria-label="界面改版历史"
              className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-ink/60 hover:bg-ink/[0.05] hover:text-ink"
            >
              <Icons.history />
            </button>
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub 仓库"
              className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-ink/60 hover:bg-ink/[0.05] hover:text-ink"
            >
              <Icons.github />
            </a>
          </div>
        </div>
        <nav aria-label="页面" className="relative px-3 pb-2 lg:flex-1">
          <div
            ref={navRef}
            className="flex gap-1 overflow-x-auto pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:block lg:space-y-2.5 lg:overflow-visible lg:pr-0"
          >
            {GROUP_NAMES.map((g, gi) => (
              <div key={g} className="contents lg:block">
                <div className="hidden h-5 items-center lg:flex">
                  {collapsed ? (
                    gi > 0 && <span aria-hidden className="mx-auto h-px w-7 bg-ink/[0.16]" />
                  ) : (
                    <p className="px-3 text-[12px] text-ink/65">{g}</p>
                  )}
                </div>
                <ul className="contents lg:block lg:space-y-0.5">
                  {VIEWS.filter((v) => v.group === g).map((v) => {
                    const on = v.key === view;
                    const Icon = v.icon;
                    return (
                      <li key={v.key} className="relative flex-none">
                        <button
                          type="button"
                          aria-current={on ? 'page' : undefined}
                          aria-label={collapsed ? v.nav : undefined}
                          onClick={() => go(v.key)}
                          className={`group relative flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-[14px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 lg:h-10 lg:py-0 ${
                            on ? 'bg-ink/[0.07] font-medium text-ink' : 'text-ink/70 hover:bg-ink/[0.04] hover:text-ink'
                          }`}
                        >
                          <span className={on ? 'text-ink' : 'text-ink/55'}>
                            <Icon />
                          </span>
                          <span className={collapsed ? 'lg:hidden' : ''}>{v.nav}</span>
                          {collapsed && (
                            <span
                              role="tooltip"
                              className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 lg:block"
                            >
                              {v.nav}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {/* 移动端右侧渐变遮罩，提示导航条可左右滑动 */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white via-white/85 to-transparent lg:hidden"
          />
        </nav>
        {/* 菜单底部：恒定 h-10 + px-3 + space-y-0.5，收起/展开时图标原地不动 */}
        <div className="hidden space-y-0.5 border-t border-ink/[0.06] px-3 py-3 lg:block">
          <button
            type="button"
            onClick={() => setChangelogOpen(true)}
            aria-label={collapsed ? `改版历史（${RELEASES.length} 版）` : undefined}
            className="group relative flex h-10 w-full items-center justify-between rounded-lg px-3 text-[13px] text-ink/65 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
          >
            <span className="flex items-center gap-2.5">
              <Icons.history />
              <span className={collapsed ? 'hidden' : ''}>改版历史</span>
            </span>
            {!collapsed && (
              <span className="rounded bg-ink/[0.06] px-1.5 py-px text-[11px] tabular-nums text-ink/60">
                {RELEASES.length} 版
              </span>
            )}
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                改版历史 · {RELEASES.length} 版
              </span>
            )}
          </button>
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            aria-label={collapsed ? 'GitHub 仓库' : undefined}
            className="group relative flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-[13px] text-ink/65 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
          >
            <Icons.github />
            <span className={collapsed ? 'hidden' : ''}>GitHub 仓库</span>
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                GitHub 仓库
              </span>
            )}
          </a>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
            className="group relative flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-[13px] text-ink/55 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
          >
            {collapsed ? <Icons.sidebarOpen /> : <Icons.sidebarClose />}
            <span className={collapsed ? 'hidden' : ''}>收起侧栏</span>
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                展开侧栏
              </span>
            )}
          </button>
        </div>
      </aside>

        <main
          ref={mainRef}
          className={`min-h-0 min-w-0 flex-1 overflow-y-auto ${isReport ? 'bg-[#F6F7F9]' : 'bg-white'}`}
        >
          {/* 调试台自己占满工作区；首次进入后再挂载，切走时保留在页面上不丢对话 */}
          {mounted.live && (
            <div hidden={view !== 'live'} className="h-full">
              <LiveDemo />
            </div>
          )}
          {/* 场景演示同样懒挂载、切走再回来不丢状态 */}
          {mounted.scenarios && (
            <div hidden={view !== 'scenarios'} className="h-full">
              <ScenarioDemo />
            </div>
          )}

          {/* 报表与评估页（照 CodeArts 布局架构）：
              顶部纯白通栏贴左放页头与三级页内导航（吸顶），下方铺极浅冷灰底板，模块卡片自适应铺满工作区宽度 */}
          <div hidden={!isReport}>
            <header className="sticky top-0 z-20 border-b border-ink/[0.08] bg-white px-4 pt-3 md:px-6">
              <PageHeader
                title={active.title}
                badge={'badge' in active ? active.badge : undefined}
                desc={active.intro}
                actions={
                  'doc' in active ? (
                    <>
                      {view === 'overview' && (
                        <button type="button" onClick={() => setBgOpen(true)} className={BTN_GHOST}>
                          <Info size={14} strokeWidth={1.75} aria-hidden />
                          项目背景
                        </button>
                      )}
                      <a href={active.doc.href} target="_blank" rel="noreferrer" className={BTN_GHOST}>
                        <Icons.doc />
                        {active.doc.label}
                        <span aria-hidden className="text-ink/40">
                          ↗
                        </span>
                      </a>
                    </>
                  ) : undefined
                }
              />
              {activeTabs && (
                <div
                  role="tablist"
                  aria-label="二级子视图"
                  className="-mx-4 mt-3 flex gap-6 overflow-x-auto px-4 [scrollbar-width:none] md:-mx-6 md:px-6 [&::-webkit-scrollbar]:hidden"
                >
                  {activeTabs.map((t) => {
                    const on = currentTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => switchTab(t.id)}
                        className={`relative h-10 flex-none whitespace-nowrap text-[14px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/20 ${
                          on ? 'font-medium text-ink' : 'text-ink/65 hover:text-ink'
                        }`}
                      >
                        {t.label}
                        {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </header>
            <div className="px-4 py-5 pb-12 md:px-6">
              {view === 'overview' && <OverviewView tab={currentTab} />}
              {view === 'guardrails' && <GuardrailsView tab={currentTab} />}
              {view === 'eval' && <EvalView tab={currentTab} />}
              {view === 'dify' && <DifyView tab={currentTab} />}
            </div>
          </div>
        </main>
      <ProjectBackgroundModal
        open={bgOpen}
        onClose={() => setBgOpen(false)}
        onOpenChangelog={() => {
          setBgOpen(false);
          setChangelogOpen(true);
        }}
      />
      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />
    </div>
  );
}
