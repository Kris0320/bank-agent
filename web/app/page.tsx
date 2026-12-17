'use client';

import { useState } from 'react';
import { LiveDemo } from '@/components/LiveDemo';
import { ScenarioDemo } from '@/components/ScenarioDemo';

const VIEWS = [
  {
    key: 'live',
    tab: '和 agent 对话',
    intro: (
      <>
        真实调用 Claude 回答。它能查交易、转述银行事先写好的指引；遇到两个系统记录冲突，会准备一张工单草稿，
        <strong className="font-semibold">但只有你点了「确认提交」，工单才会发给银行。</strong>
        后台面板显示每一步程序做了什么、拦下了什么。
      </>
    ),
  },
  {
    key: 'scenarios',
    tab: '银行系统出故障时',
    intro: (
      <>
        工单发出去以后，银行可能拒绝、没有回应，或者回应丢了。这些情况在真实对话里很难碰到，所以这里用写好的对话，
        <strong className="font-semibold">只模拟银行的回应</strong>
        ；工单的确认、提交和核实仍由服务端程序执行。选一种回应，再操作卡片。
      </>
    ),
  },
] as const;

export default function Page() {
  const [view, setView] = useState<(typeof VIEWS)[number]['key']>('live');
  const active = VIEWS.find((v) => v.key === view)!;

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-12 md:px-6 md:py-16">
      <h1 className="text-[32px] font-semibold leading-tight md:text-[44px]">模拟银行客服 agent</h1>
      <p className="mt-2 text-[13px] leading-[1.6] text-muted">
        个人练习项目，全部使用模拟数据，和任何银行无关。请不要输入真实的卡号、密码或验证码。 ·{' '}
        <a
          href="https://github.com/Kris0320/bank-agent"
          className="underline underline-offset-2 hover:text-ink"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
      </p>

      <div role="tablist" aria-label="演示" className="mt-8 flex gap-1 border-b border-ink/10">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => setView(v.key)}
            className={`-mb-px border-b-2 px-3 pb-3 text-[15px] transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 ${
              view === v.key ? 'border-[#3a6fb8] font-medium text-ink' : 'border-transparent text-ink/60 hover:text-ink/80'
            }`}
          >
            {v.tab}
          </button>
        ))}
      </div>

      <p className="mt-5 max-w-[72ch] text-[15px] leading-[1.7] md:text-[16px]">{active.intro}</p>

      <div className="mt-6">
        {/* 两个视图都保留在页面上，切换时不丢掉对话 */}
        <div hidden={view !== 'live'}>
          <LiveDemo />
        </div>
        <div hidden={view !== 'scenarios'}>
          <ScenarioDemo />
        </div>
      </div>
    </main>
  );
}
