'use client';

import { useEffect, useRef, useState } from 'react';
import { LiveDemo } from '@/components/LiveDemo';
import { ScenarioDemo } from '@/components/ScenarioDemo';
import { EvalView } from '@/components/EvalView';
import { OverviewView } from '@/components/OverviewView';
import { GuardrailsView } from '@/components/GuardrailsView';
import { BTN_GHOST, Icons, PageHeader } from '@/components/Console';

const VIEWS = [
  {
    key: 'overview',
    group: '项目',
    nav: '概览',
    icon: Icons.info,
    title: '项目概览',
    badge: '独立项目 · 模拟数据',
    intro: (
      <>
        我在银行 App 的 AI 助手项目里做体验设计，定过对话卡片的样式和类型，以及什么时候要用户确认、什么时候把任务交给正式的业务系统。这个项目是那份工作的延伸：把这些规则做成真正运行的 Agent，由程序执行，用测试证明。
        <strong className="font-medium text-ink/85">这个项目练的是模型外面那一层（harness）：工具、上下文、权限和测试。</strong>
        一个查交易的银行客服 Agent：用户问一笔交易怎么了，它查记录、转述银行事先写好的指引；碰到它判断不了的，准备工单交给人。
        <strong className="font-medium text-ink/85">重点不在回答多聪明，而在边界：</strong>
        哪些事它自己做，哪些要用户确认，哪些交给人。表格里的 #编号 是对应的测试，点开能看每一版的回答。
      </>
    ),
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
    icon: Icons.branch,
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
    intro: (
      <>
        每个动作该由谁来做、靠什么保证。原则是
        <strong className="font-medium text-ink/85">能用程序保证的，不交给提示词</strong>
        ：模型可能不听话，用户的一句话也可能冒充确认。每一条都链到证明它的测试。
      </>
    ),
  },
  {
    key: 'eval',
    group: '评估',
    nav: '测试评估',
    icon: Icons.checks,
    title: '测试评估',
    badge: '44 条用例 · 6 次运行',
    doc: { label: '测试用例', href: 'https://github.com/Kris0320/bank-agent/blob/main/tests/cases.md' },
    intro: (
      <>
        44 条固定用例，覆盖正常查询、追问、转人工、工具出错、数据冲突和越权。每改一版就重跑全部，
        <strong className="font-medium text-ink/85">再逐条看回答</strong>
        ，因为脚本通过不等于回答没问题。下面是六次完整运行的真实结果。
      </>
    ),
  },
] as const;

type ViewKey = (typeof VIEWS)[number]['key'];
const GROUP_NAMES = ['项目', '演示', '设计', '评估'] as const;
// 报表类页面：放在居中的版心里
const REPORTS: ViewKey[] = ['overview', 'guardrails', 'eval'];
const isView = (k: string): k is ViewKey => VIEWS.some((v) => v.key === k);

const NOTICE = '独立项目，全部使用模拟数据，和任何银行无关。请不要输入真实的卡号、密码或验证码。';
const REPO = 'https://github.com/Kris0320/bank-agent';

export default function Page() {
  const [view, setView] = useState<ViewKey>('overview');
  const active = VIEWS.find((v) => v.key === view)!;
  const mainRef = useRef<HTMLElement>(null);

  // 地址栏 #eval 这样的锚点可以直接打开某一页，方便分享
  useEffect(() => {
    const fromHash = () => {
      // #eval:12 这样带编号的地址，前半段是页面
      const k = window.location.hash.slice(1).split(':')[0];
      if (isView(k)) setView(k);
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

  // 照 Google AI Studio：没有顶栏。左侧菜单（灰底）放产品名、页面和 GitHub；右边整块白底就是工作区。
  // 只分两块，不再套面板；只有工作区滚动。小屏时菜单变成顶部一行
  return (
    <div className="flex h-dvh flex-col bg-white lg:flex-row">
      <aside className="flex-none bg-canvas lg:flex lg:w-[232px] lg:flex-col">
        <div className="flex h-12 items-center justify-between gap-3 px-4 lg:h-16 lg:px-5">
          <p className="truncate text-[16px] font-semibold text-ink">模拟银行客服 Agent</p>
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub 仓库"
            className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-ink/60 hover:bg-ink/[0.05] hover:text-ink lg:hidden"
          >
            <Icons.github />
          </a>
        </div>
        <nav aria-label="页面" className="px-3 pb-2 lg:flex-1">
          <div className="flex gap-1 overflow-x-auto lg:block lg:space-y-5">
            {GROUP_NAMES.map((g) => (
              <div key={g} className="contents lg:block">
                <p className="hidden px-3 pb-1 text-[12px] text-ink/45 lg:block">{g}</p>
                <ul className="contents lg:block lg:space-y-0.5">
                  {VIEWS.filter((v) => v.group === g).map((v) => {
                    const on = v.key === view;
                    const Icon = v.icon;
                    return (
                      <li key={v.key} className="flex-none">
                        <button
                          type="button"
                          aria-current={on ? 'page' : undefined}
                          onClick={() => go(v.key)}
                          className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-[14px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 lg:h-10 lg:py-0 ${
                            on ? 'bg-ink/[0.07] font-medium text-ink' : 'text-ink/70 hover:bg-ink/[0.04] hover:text-ink'
                          }`}
                        >
                          <span className={on ? 'text-ink' : 'text-ink/55'}>
                            <Icon />
                          </span>
                          {v.nav}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        {/* 菜单底部：说明 + GitHub（照 AI Studio 把账号、设置这类放在左下角） */}
        <div className="hidden space-y-3 px-5 pb-5 lg:block">
          <p className="text-[12px] leading-[1.7] text-ink/45">{NOTICE}</p>
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="-mx-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink/65 hover:bg-ink/[0.05] hover:text-ink"
          >
            <Icons.github />
            GitHub 仓库
          </a>
        </div>
      </aside>

        <main
          ref={mainRef}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto"
        >
          {/* 调试台自己占满工作区；切走时保留在页面上，不丢掉对话 */}
          <div hidden={view !== 'live'} className="h-full">
            <LiveDemo />
          </div>
          {/* 场景演示同样占满工作区，切走再回来不丢状态 */}
          <div hidden={view !== 'scenarios'} className="h-full">
            <ScenarioDemo />
          </div>

          {/* 页面分两类：
              工作台（调试台、场景演示）占满工作区，标题贴左；
              报表和设置类（测试评估）用居中的版心，最宽 1200，标题在版心左边（照 Claude Console 的 Capabilities） */}
          <div hidden={!REPORTS.includes(view)} className="px-4 pb-12 pt-4 md:px-6 lg:pt-8">
            <div className="mx-auto max-w-[1200px]">
              <PageHeader
                title={active.title}
                badge={'badge' in active ? active.badge : undefined}
                desc={active.intro}
                actions={
                  'doc' in active ? (
                    <a href={active.doc.href} target="_blank" rel="noreferrer" className={BTN_GHOST}>
                      <Icons.doc />
                      {active.doc.label}
                      <span aria-hidden className="text-ink/40">
                        ↗
                      </span>
                    </a>
                  ) : undefined
                }
              />
              <p className="mt-2 text-[12px] leading-[1.6] text-ink/50 lg:hidden">{NOTICE}</p>
              <div className="mt-8">
                {view === 'overview' && <OverviewView />}
                {view === 'guardrails' && <GuardrailsView />}
                {view === 'eval' && <EvalView />}
              </div>
            </div>
          </div>
        </main>
    </div>
  );
}
