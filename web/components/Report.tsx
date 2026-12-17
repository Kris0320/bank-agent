// 报表类页面（概览、权限与护栏、测试评估）共用的部件：统计条、小节标题、表格样式、测试结果的颜色
import { RUNS, STATUS_LABEL, type Status } from '@/lib/eval';

export const DOT: Record<Status, string> = {
  pass: 'bg-[#3FA66A]',
  fail: 'bg-[#B03A2B]',
  error: 'bg-ink/25',
};

export const TEXT: Record<Status, string> = {
  pass: 'text-[#2c7a4d]',
  fail: 'text-[#B03A2B]',
  error: 'text-ink/55',
};

// 照 Google AI Studio 的 Rate Limit 页：数据放在浅边框的圆角容器里，表头灰字、行间细线
export const BOX = 'rounded-xl border border-ink/10 bg-white';
export const TH = 'px-5 py-3 text-left text-[13px] font-normal text-ink/50';
export const TD = 'px-5 py-3.5 align-top';

export const money = (n: number) => `$${n.toFixed(4)}`;

// 统计数字排在一个容器里，用竖线隔开，不再一格一张卡
export function Stats({ items }: { items: { label: string; value: string; note: string }[] }) {
  return (
    <div className={`${BOX} grid grid-cols-2 md:grid-cols-4`}>
      {items.map((it, i) => (
        <div
          key={it.label}
          className={`px-5 py-4 ${i % 2 ? 'border-l border-ink/[0.08]' : ''} ${i > 1 ? 'border-t border-ink/[0.08] md:border-t-0' : ''} ${
            i === 2 ? 'md:border-l' : ''
          }`}
        >
          <p className="text-[13px] text-ink/55">{it.label}</p>
          <p className="mt-1 text-[24px] font-semibold leading-tight tabular-nums">{it.value}</p>
          <p className="mt-1 text-[12px] text-ink/45">{it.note}</p>
        </div>
      ))}
    </div>
  );
}

// 小节标题：标题 + 一行灰字说明，右边可以放操作（照 AI Studio 的「Rate limits by model」）
export function SectionHead({ id, title, desc, right }: { id: string; title: string; desc: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-[76ch]">
        <h2 id={id} className="text-[17px] font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-[14px] leading-[1.7] text-ink/55">{desc}</p>
      </div>
      {right}
    </div>
  );
}


// 测试编号的小标签：带最近一次运行的结果颜色，点了跳到「测试评估」里这一条

export function latestResult(id: number) {
  for (let i = RUNS.length - 1; i >= 0; i--) {
    const r = RUNS[i].results[id];
    if (r) return r.status;
  }
  return undefined;
}

export function TestRefs({ ids }: { ids: number[] }) {
  if (!ids.length) return <span className="text-[13px] text-ink/35">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {ids.map((id) => {
        const st = latestResult(id);
        return (
          <a
            key={id}
            href={`#eval:${id}`}
            aria-label={`第 ${id} 条测试${st ? `，最近一次${STATUS_LABEL[st]}` : ''}`}
            title={`第 ${id} 条 · ${st ? `最近一次${STATUS_LABEL[st]}` : '还没有运行记录'}`}
            className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-[12px] tabular-nums text-ink/70 shadow-[0_0_0_1px_rgba(29,29,31,0.1)] transition-colors duration-200 ease-apple hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
          >
            {st && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[st]}`} />}#{id}
          </a>
        );
      })}
    </span>
  );
}
