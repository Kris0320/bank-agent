import { ArrowUp, Ban, BookOpen, Check, CircleCheck, Coins, Copy, Cpu, FileText, History, MonitorPlay, Globe, LayoutDashboard, List, ListChecks, Lock, MessageCircle, PanelLeftClose, PanelLeftOpen, PanelRight, Plus, RotateCw, Search, ShieldCheck, Ticket, Split, Workflow, Layers, MessageSquareText, Repeat, Wrench, X, type LucideIcon } from 'lucide-react';
// Console 外壳共用的部件。
// 中文排版照智谱控制台：标题用黑体加粗（不用衬线，宋体放在工具界面里像文档），
// 正文 14px、行高 1.7，次要文字 13px 灰色。标题在左、操作在右；图标 16px 线性

export function PageHeader({
  title,
  desc,
  actions,
  badge,
  meta,
  className = '',
  hideDescOnMobile = false,
}: {
  title: string;
  desc?: React.ReactNode;
  actions?: React.ReactNode;
  // 标题旁的小标签，例如模型名（照 AI Studio 的「Rate Limit · Free tier」）
  badge?: string;
  // 标签后面的灰字，例如整段对话的合计（照 AI Studio 的「Temporary chat · 1,691 tokens」）
  meta?: string;
  className?: string;
  // 小屏上把说明收起来，把高度留给工作区（调试台用）
  hideDescOnMobile?: boolean;
}) {
  return (
    <div className={`flex flex-wrap justify-between gap-x-6 gap-y-3 ${desc ? 'items-start' : 'items-center'} ${className}`}>
      <div className="min-w-0 max-w-[80ch]">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="flex-none text-[22px] font-semibold leading-[1.35] text-ink">{title}</h1>
          {badge && (
            <span className="hidden truncate rounded-md bg-ink/[0.05] px-2 py-0.5 text-[12px] text-ink/65 sm:block">{badge}</span>
          )}
          {meta && <span className="hidden truncate text-[13px] tabular-nums text-ink/65 md:block">{meta}</span>}
        </div>
        {desc && (
          <p className={`mt-1.5 text-[14px] leading-[1.7] text-ink/70 ${hideDescOnMobile ? 'hidden md:block' : ''}`}>{desc}</p>
        )}
      </div>
      {actions && <div className="flex flex-none items-center gap-1">{actions}</div>}
    </div>
  );
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20';

export const BTN_GHOST = `flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[14px] text-ink/80 transition-colors duration-200 ease-apple hover:bg-ink/[0.05] hover:text-ink disabled:pointer-events-none disabled:opacity-40 ${FOCUS}`;
export const BTN_SOFT = `flex h-8 items-center gap-1.5 rounded-lg bg-ink/[0.05] px-3 text-[14px] text-ink transition-colors duration-200 ease-apple hover:bg-ink/[0.09] disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-ink/[0.09] ${FOCUS}`;

// 图标统一用 Lucide（lucide-react），不手画。默认 16px、1.75 描边；小号 14px
// 名字对照：照 Lucide 官方名，换图标时只改这里
const L = (C: LucideIcon, size = 16) => {
  const I = () => <C size={size} strokeWidth={1.75} aria-hidden className="flex-none" />;
  I.displayName = C.displayName;
  return I;
};

export const Icons = {
  plus: L(Plus),
  panel: L(PanelRight),
  sidebarClose: L(PanelLeftClose),
  sidebarOpen: L(PanelLeftOpen),
  close: L(X),
  arrowUp: L(ArrowUp),
  // 菜单：概览、调试台、场景演示、权限与护栏、测试评估
  info: L(LayoutDashboard),
  chat: L(MessageCircle),
  // 场景演示：屏幕加播放键，表示按剧本播放的演示
  demo: L(MonitorPlay),
  shield: L(ShieldCheck),
  checks: L(ListChecks),
  copy: L(Copy, 14),
  check: L(Check, 14),
  // 示例卡标签图标（13px，贴合 12px 标签文字）
  ticket: L(Ticket, 13),
  book: L(BookOpen, 13),
  search: L(Search, 13),
  globe: L(Globe, 13),
  ban: L(Ban, 13),
  shieldTag: L(ShieldCheck, 13),
  model: L(Cpu, 14),
  list: L(List, 14),
  lock: L(Lock, 14),
  doc: L(FileText),
  // 重新开始：刷新（不是新建）
  refresh: L(RotateCw),
  history: L(History),
  // 统计卡片右上角 36px 柔底徽章内使用的 18px 线性图标
  wrench: L(Wrench, 18),
  listChecks: L(ListChecks, 18),
  circleCheck: L(CircleCheck, 18),
  coins: L(Coins, 18),
  route: L(Split, 18),
  layers: L(Layers, 18),
  shield14: L(ShieldCheck, 18),
  message14: L(MessageSquareText, 18),
  repeat14: L(Repeat, 18),
  search14: L(Search, 18),
  // Dify 对比：几个方块用线连起来，表示流程
  workflow: L(Workflow),
  // GitHub 官方标志（实心），不用线性图标；颜色固定为墨黑
  github: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="flex-none text-ink" fill="currentColor">
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
    </svg>
  ),
};
