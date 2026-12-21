'use client';

// 报表类页面（概览、权限与护栏、测试评估、Dify 对比）共用的部件：统计条、小节标题、表格样式、测试结果的颜色
import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, X, ZoomIn } from 'lucide-react';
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

// 报表类页面用极浅冷灰底板（#F6F7F9），每个模块用纯白圆角卡片托起，描边可以收得更轻更干净
export const BOX = 'rounded-xl border border-ink/[0.08] bg-white shadow-[0_1px_2px_rgba(29,29,31,0.03)]';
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
  // 右上角语义状态胶囊（替代装饰图标，全站统一）
  badge?: { text: string; tone?: 'good' | 'bad' | 'warn' | 'neutral' };
  // 比例/进度微条：仅用于真正有分母的通过率、风险占比或预算消耗；4px 极细 + 限宽 140px，不抢数字主角
  bar?: { good?: number; bad?: number };
  // 分类构成微条：仅用于表达明确分类构成，同样 4px 极细 + 限宽 140px
  segments?: { weight: number; color: string; title?: string }[];
  status?: { text: string; tone: 'good' | 'bad' };
};

const BADGE_TONE = {
  good: 'bg-[#3FA66A]/[0.12] text-[#2c7a4d]',
  bad: 'bg-[#B03A2B]/[0.10] text-[#9c3224]',
  warn: 'bg-[#E8833A]/[0.14] text-[#9a4f17]',
  neutral: 'bg-ink/[0.06] text-ink/70',
} as const;

// 把「35 / 44」「6 个」「$0.0207」拆出主数字和轻量单位/分母，对齐全站 34px 看板数字层级
function StatValue({ value }: { value: string }) {
  const ratio = value.match(/^(\d+)\s*(\/\s*\d+)$/);
  if (ratio) {
    return (
      <span className="inline-flex items-baseline gap-1">
        <span className="text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{ratio[1]}</span>
        <span className="text-[14px] font-normal text-ink/45">{ratio[2]}</span>
      </span>
    );
  }
  const unit = value.match(/^(\d+(?:\.\d+)?)\s*(个|条|道|次|轮)$/);
  if (unit) {
    return (
      <span className="inline-flex items-baseline gap-1.5">
        <span className="text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{unit[1]}</span>
        <span className="text-[14px] font-normal text-ink/50">{unit[2]}</span>
      </span>
    );
  }
  const currency = value.match(/^(\$)(.+)$/);
  if (currency) {
    return (
      <span className="inline-flex items-baseline gap-0.5">
        <span className="text-[18px] font-medium text-ink/50">{currency[1]}</span>
        <span className="text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{currency[2]}</span>
      </span>
    );
  }
  return <span className="text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{value}</span>;
}

// 统一成高保真 KPI 看板（照 shadcn/ui + ReUI + Flair）：
// 上部「标签 + 右上语义胶囊」、中部「34px 大数字 + 微型结构条」、底部「极浅灰微脚槽」
export function Stats({
  items,
  twoByTwo = false,
}: {
  items: StatItem[];
  twoByTwo?: boolean;
}) {
  return (
    <div className={`grid grid-cols-2 gap-3.5 ${twoByTwo ? '' : 'md:grid-cols-4'}`}>
      {items.map((it) => {
        const badgeTone = BADGE_TONE[it.badge?.tone ?? 'neutral'];
        const segTotal = it.segments ? it.segments.reduce((s, x) => s + x.weight, 0) : 0;
        return (
          <div key={it.label} className={`${BOX} flex flex-col overflow-hidden`}>
            <div className="flex flex-1 flex-col px-5 pb-4 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[13px] text-ink/65">{it.label}</p>
                {it.badge && (
                  <span
                    className={`inline-flex flex-none items-center rounded-full px-2 py-0.5 text-[11.5px] font-medium tabular-nums ${badgeTone}`}
                  >
                    {it.badge.text}
                  </span>
                )}
              </div>
              <div className="mt-3">
                <p className="tabular-nums">
                  <StatValue value={it.value} />
                </p>
                {it.segments && segTotal > 0 && (
                  <div className="mt-3 flex h-1 w-full max-w-[140px] gap-1" aria-hidden>
                    {it.segments.map((seg, idx) => (
                      <span
                        key={idx}
                        title={seg.title}
                        className={`h-full rounded-full ${seg.color}`}
                        style={{ flexGrow: seg.weight }}
                      />
                    ))}
                  </div>
                )}
                {!it.segments && it.bar && (
                  <div className="mt-3 flex h-1 w-full max-w-[140px] overflow-hidden rounded-full bg-ink/[0.08]" aria-hidden>
                    {it.bar.good ? <span className={DOT.pass} style={{ width: `${it.bar.good * 100}%` }} /> : null}
                    {it.bar.bad ? <span className={DOT.fail} style={{ width: `${it.bar.bad * 100}%` }} /> : null}
                  </div>
                )}
              </div>
            </div>
            <div className="border-t border-ink/[0.06] bg-ink/[0.02] px-5 py-2">
              <p className="truncate text-[12px] leading-[1.5] text-ink/65">
                {it.status && (
                  <>
                    <span className={`font-medium ${it.status.tone === 'good' ? TEXT.pass : TEXT.fail}`}>{it.status.text}</span>
                    <span className="text-ink/30"> · </span>
                  </>
                )}
                {it.note}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 报表页的开头：
// 非 wide（权限与护栏、测试评估）：说明段落和 4 格指标收在同一张白卡里，不让零散文字浮在灰底板上；
// wide（Dify 对比）：上面是独立两栏白卡，下面是 4 格指标白卡
export function Lead({ children, stats, wide = false }: { children: React.ReactNode; stats: StatItem[]; wide?: boolean }) {
  return (
    <div className="space-y-4">
      <Stats items={stats} />
      <div className={`space-y-3 text-[14px] leading-[1.7] ${T_BODY} ${wide ? '' : BOX + ' px-5 py-4'}`}>{children}</div>
    </div>
  );
}

// 宽表格容器：窄屏溢出时在右侧显示柔和渐隐和滑动提示，宽屏不溢出时不额外占位。
// plain：已嵌在 ModuleCard 内部时去掉重复外框，避免卡片套卡片
export function ScrollBox({
  children,
  footer,
  plain = false,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  plain?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ overflow: false, moreRight: false });

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    const moreRight = overflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setState((prev) => (prev.overflow === overflow && prev.moreRight === moreRight ? prev : { overflow, moreRight }));
  }, []);

  useEffect(() => {
    measure();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div className={plain ? 'overflow-hidden' : `${BOX} overflow-hidden`}>
      <div className="relative">
        <div ref={scrollerRef} onScroll={measure} className="overflow-x-auto">
          {children}
        </div>
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white via-white/80 to-transparent transition-opacity duration-200 ${
            state.moreRight ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
      {state.overflow && (
        <p className="border-t border-ink/[0.06] bg-ink/[0.015] px-4 py-1.5 text-right text-[11px] text-ink/55">
          {state.moreRight ? '左右滑动查看完整表格 →' : '← 已滑到最右'}
        </p>
      )}
      {footer}
    </div>
  );
}

// 报表模块大卡（照 CodeArts / Vercel Dashboard）：把小节标题和内容收进同一张纯白卡片，
// 配合外层浅灰底板拉清图底层级；flush 用于表格或栅格直接贴边内嵌，不再画双层框
export function ModuleCard({
  id,
  title,
  badge,
  desc,
  right,
  children,
  flush = false,
}: {
  id: string;
  title: string;
  badge?: React.ReactNode;
  desc: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <section aria-labelledby={id} className={`${BOX} scroll-mt-[132px] overflow-clip`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink/[0.06] px-5 py-4">
        <div className={`min-w-0 ${MEASURE}`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={id} className="text-[18px] font-semibold leading-[1.4] text-ink">
              {title}
            </h2>
            {badge}
          </div>
          <p className="mt-1 text-[14px] leading-[1.65] text-ink/65">{desc}</p>
        </div>
        {right}
      </div>
      <div className={flush ? '' : 'space-y-5 p-5'}>{children}</div>
    </section>
  );
}

// 截图：浅边框圆角 + 放大提示，点击在页内弹层放大查看（移动端可横滑看清宽图），也支持新标签页打开原图。
// stage：局部界面截图专用浅灰展台 + 限高居中卡片（避免小局部截图被拉满整屏发虚失衡），点开仍可看高清原图
export function Figure({
  src,
  alt,
  caption,
  width,
  height,
  narrow = false,
  frameClass = '',
  stage = false,
  stageLabel,
  stageTone,
}: {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
  narrow?: boolean;
  frameClass?: string;
  stage?: boolean;
  stageLabel?: string;
  stageTone?: 'good' | 'muted' | 'warn';
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const dotClass =
    stageTone === 'good' ? 'bg-[#3FA66A]' : stageTone === 'warn' ? 'bg-[#E8833A]' : 'bg-ink/30';

  return (
    <figure className={narrow ? 'max-w-[400px]' : ''}>
      {stage ? (
        <div className="overflow-hidden rounded-xl border border-ink/[0.08] bg-white">
          {stageLabel && (
            <div className="flex items-center gap-2 border-b border-ink/[0.06] px-4 py-2.5 text-[13px] font-medium text-ink/85">
              {stageTone && <span aria-hidden className={`h-2 w-2 rounded-full ${dotClass}`} />}
              {stageLabel}
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`放大查看：${caption}`}
            className={`group relative flex w-full items-center justify-center overflow-hidden bg-[#F4F5F7] p-4 text-left transition-colors duration-200 hover:bg-[#ECEFF3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/20 ${frameClass || 'h-[260px]'}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              width={width}
              height={height}
              loading="lazy"
              className="block max-h-full max-w-full rounded-lg bg-white object-contain shadow-[0_2px_10px_rgba(29,29,31,0.08)] ring-1 ring-ink/[0.06] transition-transform duration-200 ease-apple group-hover:scale-[1.01]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[11px] font-medium text-ink/75 shadow-[0_1px_4px_rgba(29,29,31,0.14)] backdrop-blur-sm transition-colors duration-200 group-hover:text-ink"
            >
              <ZoomIn size={12} strokeWidth={2} />
              点图放大
            </span>
          </button>
          <figcaption className="border-t border-ink/[0.06] px-4 py-2.5 text-[13px] leading-[1.6] text-ink/65">
            {caption}
          </figcaption>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`放大查看：${caption}`}
            className={`group relative block w-full overflow-hidden rounded-xl border border-ink/10 bg-white text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 ${frameClass}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              width={width}
              height={height}
              loading="lazy"
              className={frameClass ? 'block h-full w-full object-contain' : 'block h-auto w-full'}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-[11px] font-medium text-ink/75 shadow-[0_1px_4px_rgba(29,29,31,0.14)] backdrop-blur-sm transition-opacity duration-200 group-hover:text-ink"
            >
              <ZoomIn size={12} strokeWidth={2} />
              点图放大
            </span>
          </button>
          <figcaption className="mt-2 text-[13px] leading-[1.6] text-ink/65">{caption}</figcaption>
        </>
      )}

      {open && (
        <div
          data-lightbox="true"
          role="dialog"
          aria-modal="true"
          aria-label={caption}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex flex-col bg-ink/85 p-3 backdrop-blur-[2px] sm:p-6"
        >
          <div className="flex flex-none items-center justify-between gap-3 pb-3 text-white" onClick={(e) => e.stopPropagation()}>
            <p className="min-w-0 truncate text-[13px] text-white/85">{caption}</p>
            <div className="flex flex-none items-center gap-2">
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-[12px] text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                原图
                <ExternalLink size={12} strokeWidth={2} aria-hidden />
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭大图预览"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <X size={16} strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>
          <div
            className="min-h-0 flex-1 cursor-zoom-out overflow-auto rounded-xl bg-white/5 p-2 sm:flex sm:items-center sm:justify-center sm:p-4"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              width={width}
              height={height}
              onClick={(e) => e.stopPropagation()}
              className={`block cursor-default rounded-lg bg-white shadow-xl ${
                width / height > 2 ? 'h-auto w-[960px] max-w-none sm:w-full sm:max-w-[1400px]' : 'h-auto max-h-full w-auto max-w-full'
              }`}
            />
          </div>
          {width / height > 2 && (
            <p className="mt-2 text-center text-[11px] text-white/65 sm:hidden">左右滑动可看清宽图细节</p>
          )}
        </div>
      )}
    </figure>
  );
}

// 小节标题：标题（可带轻量状态徽标）+ 一行灰字说明，右边可以放操作（照 AI Studio 的「Rate limits by model」）
export function SectionHead({
  id,
  title,
  badge,
  desc,
  right,
}: {
  id: string;
  title: string;
  badge?: React.ReactNode;
  desc: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className={`min-w-0 ${MEASURE}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id={id} className="text-[17px] font-semibold">
            {title}
          </h2>
          {badge}
        </div>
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
