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
          <h1 className="flex-none text-[20px] font-semibold leading-[1.4] text-ink">{title}</h1>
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

// 线性图标，16px、1.75 描边
function Icon({ children, size = 16 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none">
      {children}
    </svg>
  );
}

export const Icons = {
  plus: () => (
    <Icon>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  ),
  panel: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </Icon>
  ),
  close: () => (
    <Icon>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  ),
  arrowUp: () => (
    <Icon>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Icon>
  ),
  // 调试台：对话气泡
  chat: () => (
    <Icon>
      <path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.6A8 8 0 1 1 21 12z" />
    </Icon>
  ),
  // 场景演示：分支
  branch: () => (
    <Icon>
      <circle cx="6" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="8" r="2" />
      <path d="M6 8v8M18 10c0 4-6 3-11 6" />
    </Icon>
  ),
  // 测试评估：勾选清单
  checks: () => (
    <Icon>
      <path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8" />
    </Icon>
  ),
  info: () => (
    <Icon size={14}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </Icon>
  ),
  copy: () => (
    <Icon size={14}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </Icon>
  ),
  check: () => (
    <Icon size={14}>
      <path d="M5 12l5 5L20 7" />
    </Icon>
  ),
  // 示例卡的图标
  ticket: () => (
    <Icon>
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M10 9h4M10 13h4" />
    </Icon>
  ),
  book: () => (
    <Icon>
      <path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 21V5M8 7h6" />
    </Icon>
  ),
  shield: () => (
    <Icon>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </Icon>
  ),
  search: () => (
    <Icon>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </Icon>
  ),
  globe: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9z" />
    </Icon>
  ),
  model: () => (
    <Icon size={14}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9 9h6v6H9z" />
    </Icon>
  ),
  list: () => (
    <Icon size={14}>
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </Icon>
  ),
  lock: () => (
    <Icon size={14}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Icon>
  ),
  doc: () => (
    <Icon>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </Icon>
  ),
  // 重新开始：刷新（不是新建）
  refresh: () => (
    <Icon>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </Icon>
  ),
  // GitHub 官方标志（实心），不用线性图标；颜色固定为墨黑
  github: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="flex-none text-ink" fill="currentColor">
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
    </svg>
  ),
};
