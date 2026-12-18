// 报表类页面（概览、权限与护栏、测试评估、Dify 对比）共用的部件：统计条、小节标题、表格样式、测试结果的颜色
import { RUNS, STATUS_LABEL, type Status } from '@/lib/eval';

export const DOT: Record<Status, string> = {
  pass: 'bg-[#3FA66A]',
  fail: 'bg-[#B03A2B]',
  error: 'bg-ink/25',
};

export const TEXT: Record<Status, string> = {
  pass: 'text-[#2c7a4d]',
  fail: 'text-[#B03A2B]',
  error: 'text-ink/65',
};

// 文字颜色三级（白底上的对比度），所有页面都按这三级（调试台、场景演示也一样），不另写别的透明度：
// 正文 ink/85（10.5:1）：要读的段落和表格内容；说明 ink/70（6.2:1）：标题、小节下的说明；
// 标注 ink/65（5.3:1）：表头、日期、小字备注，最浅只到这里。
// 例外：图标 ink/55（图形要求 3:1）；输入框占位字、禁用按钮、装饰性的样机可以更浅
export const T_BODY = 'text-ink/85';
export const T_DESC = 'text-ink/70';
export const T_META = 'text-ink/65';

// 正文一栏的宽度（每行约 50 个汉字）。开头段落和小节说明都用它，右边缘对齐
export const MEASURE = 'max-w-[776px]';

// 照 Google AI Studio 的 Rate Limit 页：数据放在浅边框的圆角容器里，表头灰字、行间细线
export const BOX = 'rounded-xl border border-ink/10 bg-white';
export const TH = 'px-5 py-3 text-left text-[13px] font-normal text-ink/65';
export const TD = 'px-5 py-3.5 align-top';

export const money = (n: number) => `$${n.toFixed(4)}`;

// 统计数字排在一个容器里，用竖线隔开，不再一格一张卡。
// 颜色只用来表示状态（照 Vercel、Stripe 的看板）：有好坏之分的数字才带一条比例条和一句彩色状态，
// 绿红和测试评估页的含义一样；没有状态的数字保持中性。图标只帮助扫读，用中性灰
export type StatItem = {
  label: string;
  value: string;
  note: string;
  icon?: React.ReactNode;
  // 比例条：parts 依次画绿、红；合计不到 1 的部分是灰色底
  bar?: { good: number; bad?: number };
  status?: { text: string; tone: 'good' | 'bad' };
};

export function Stats({ items, twoByTwo = false }: { items: StatItem[]; twoByTwo?: boolean }) {
  return (
    <div className={`${BOX} grid grid-cols-2 ${twoByTwo ? '' : 'md:grid-cols-4'}`}>
      {items.map((it, i) => (
        <div
          key={it.label}
          className={`px-5 py-4 ${i % 2 ? 'border-l border-ink/[0.08]' : ''} ${i > 1 ? `border-t border-ink/[0.08] ${twoByTwo ? '' : 'md:border-t-0'}` : ''} ${
            i === 2 && !twoByTwo ? 'md:border-l' : ''
          }`}
        >
          <p className="flex items-center gap-1.5 text-[13px] text-ink/65">
            {it.icon && <span className="text-ink/55">{it.icon}</span>}
            {it.label}
          </p>
          <p className="mt-1 text-[24px] font-semibold leading-tight tabular-nums">{it.value}</p>
          {it.bar && (
            <div className="mt-2 flex h-1.5 max-w-[200px] overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
              <span className={DOT.pass} style={{ width: `${it.bar.good * 100}%` }} />
              {it.bar.bad ? <span className={DOT.fail} style={{ width: `${it.bar.bad * 100}%` }} /> : null}
            </div>
          )}
          <p className="mt-1.5 text-[12px] text-ink/65">
            {it.status && (
              <>
                <span className={`font-medium ${it.status.tone === 'good' ? TEXT.pass : TEXT.fail}`}>{it.status.text}</span>
                <span className="text-ink/30"> · </span>
              </>
            )}
            {it.note}
          </p>
        </div>
      ))}
    </div>
  );
}

// 报表页的开头：先是说明段落（正文色，一栏宽），下面统计数字单独占一整行、四格并排。
// 照 Console / AI Studio 的看板：统计卡片不和文字左右并排。
// wide：说明分成两栏（各讲一件事）时占满版心，每栏仍在 40 字左右一行
export function Lead({ children, stats, wide = false }: { children: React.ReactNode; stats: StatItem[]; wide?: boolean }) {
  return (
    <div className="space-y-6">
      <div className={`${wide ? '' : MEASURE} space-y-3 text-[15px] leading-[1.8] ${T_BODY}`}>{children}</div>
      <Stats items={stats} />
    </div>
  );
}

// 截图：照 Vercel、Anthropic 文档的做法，浅边框圆角，下面一行灰字说明；点击在新标签页打开原图。
// narrow：竖长的截图限制宽度，不然一张图会占好几屏
export function Figure({ src, alt, caption, width, height, narrow = false }: { src: string; alt: string; caption: string; width: number; height: number; narrow?: boolean }) {
  return (
    <figure className={narrow ? 'max-w-[400px]' : ''}>
      <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-ink/10 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20" title="在新标签页打开原图">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={width} height={height} loading="lazy" className="block h-auto w-full" />
      </a>
      <figcaption className="mt-2 text-[13px] leading-[1.6] text-ink/65">{caption}</figcaption>
    </figure>
  );
}

// 小节标题：标题 + 一行灰字说明，右边可以放操作（照 AI Studio 的「Rate limits by model」）
export function SectionHead({ id, title, desc, right }: { id: string; title: string; desc: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className={`min-w-0 ${MEASURE}`}>
        <h2 id={id} className="text-[17px] font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-[14px] leading-[1.7] text-ink/70">{desc}</p>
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
            className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-[12px] tabular-nums text-ink/75 shadow-[0_0_0_1px_rgba(29,29,31,0.1)] transition-colors duration-200 ease-apple hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
          >
            {st && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[st]}`} />}#{id}
          </a>
        );
      })}
    </span>
  );
}
