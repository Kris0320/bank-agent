// 两个演示共用的对话气泡。样式和动画沿用 AI 小招的对话组件：
// 文字气泡 13px、行高 1.5、按内容宽度；用户气泡浅蓝，AI 气泡白底；
// 等待时三个跳动的点，新内容淡入（只动透明度和位移）。

export type SurfaceMode = 'ambient' | 'clean';

export const LABEL = 'text-[12px] tracking-[0.12em] text-ink/65';
// 简洁版纯白文字气泡（场景演示与调试台「简洁」模式共用）
export const BOT_TEXT =
  'inline-block max-w-full rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-[14px] leading-[1.6] text-ink/85 shadow-[0_0_0_1px_rgba(29,29,31,0.10),0_2px_6px_rgba(29,29,31,0.04)]';
// 光影版毛玻璃文字气泡（70% 透白 + 强模糊 + 亮白玻璃高光边）
export const BOT_TEXT_AMBIENT =
  'inline-block max-w-full rounded-2xl rounded-tl-md border-t border-l border-t-white/95 border-l-white/90 border-r border-b border-r-white/45 border-b-white/40 bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(255,255,255,0.58)_55%,rgba(255,255,255,0.68)_100%)] px-4 py-2.5 text-[14px] leading-[1.6] text-ink/85 backdrop-blur-2xl backdrop-saturate-[140%] shadow-[4px_10px_24px_rgba(30,41,59,0.08),inset_1px_1px_1px_rgba(255,255,255,0.96)]';

export function ThinkingDots({ label, surface = 'clean' }: { label: string; surface?: SurfaceMode }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={
        surface === 'ambient'
          ? 'flex w-fit items-center gap-1.5 rounded-2xl rounded-tl-md border-t border-l border-t-white/95 border-l-white/90 border-r border-b border-r-white/45 border-b-white/40 bg-white/[0.68] px-4 py-3 backdrop-blur-2xl backdrop-saturate-[140%] shadow-[3px_8px_20px_rgba(30,41,59,0.08),inset_1px_1px_1px_rgba(255,255,255,0.95)]'
          : 'flex w-fit items-center gap-1.5 rounded-2xl rounded-tl-md bg-white px-4 py-3 shadow-[0_0_0_1px_rgba(29,29,31,0.08),0_2px_6px_rgba(29,29,31,0.04)]'
      }
    >
      <span className="conv-dot" />
      <span className="conv-dot" />
      <span className="conv-dot" />
    </div>
  );
}

// 头像：光影版带微立体亮白描边与轻落影，简洁版保持清爽扁平
function UserAvatar({ surface }: { surface: SurfaceMode }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/avatar-user.png"
      alt=""
      aria-hidden
      width={32}
      height={32}
      className={`hidden h-8 w-8 flex-none rounded-full sm:block ${
        surface === 'ambient' ? 'ring-1 ring-white/90 shadow-[2px_3px_8px_rgba(15,23,42,0.12)]' : ''
      }`}
    />
  );
}

function AiAvatar({ surface }: { surface: SurfaceMode }) {
  if (surface === 'ambient') {
    return (
      <span aria-hidden className="relative hidden h-[34px] w-[34px] flex-none sm:inline-flex">
        {/* 符合左上→右下物理光路的单向玻璃焦散柔光：左上边缘保持清脆干净，仅向右下方投出一抹轻柔呼吸的浅蓝焦散光影 */}
        <span
          className="ai-orb-caustic pointer-events-none absolute left-[3px] top-[4px] h-[32px] w-[32px] rounded-full blur-[5px]"
          style={{
            background:
              'radial-gradient(circle at 65% 65%, rgba(59,130,246,0.42) 0%, rgba(56,189,248,0.24) 48%, rgba(56,189,248,0) 78%)',
          }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/avatar-ai-orb.png"
          alt=""
          width={34}
          height={34}
          className="relative z-10 h-[34px] w-[34px] rounded-full"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="hidden h-8 w-8 flex-none items-center justify-center rounded-full bg-ink text-[11px] font-semibold tracking-[0.02em] text-white sm:flex"
    >
      AI
    </span>
  );
}

export function UserTurn({
  avatar,
  surface = 'clean',
  children,
}: {
  avatar: boolean;
  surface?: SurfaceMode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-end gap-2">
      <p
        className={
          surface === 'ambient'
            ? 'max-w-[78%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-[linear-gradient(150deg,#2C313B_0%,#181B21_100%)] px-4 py-2.5 text-[14px] leading-[1.6] text-white shadow-[2px_5px_14px_rgba(15,23,42,0.22),1px_2px_3px_rgba(15,23,42,0.12),inset_1px_1px_1px_rgba(255,255,255,0.20)]'
            : 'max-w-[78%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-[#3a6fb8]/[0.12] px-4 py-2.5 text-[14px] leading-[1.6] text-ink/85'
        }
      >
        {children}
      </p>
      {avatar && <UserAvatar surface={surface} />}
    </div>
  );
}

export function BotTurn({
  avatar,
  surface = 'clean',
  children,
}: {
  avatar: boolean;
  surface?: SurfaceMode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      {avatar && <AiAvatar surface={surface} />}
      {/* 有头像时右边留出和用户头像一样的 40px（32 头像 + 8 间距），AI 内容的右边才和用户气泡的右边对齐。
          手机上不留，宽度优先给卡片 */}
      <div className={`min-w-0 flex-1 space-y-2 ${avatar ? 'sm:pr-10' : ''}`}>{children}</div>
    </div>
  );
}

// 回答按纯文字显示。提示词要求不用列表和加粗；万一模型还是写了，去掉加粗符号，
// 列表原样按行显示（测试里「没有列表或加粗」那一项会把它记下来）
export function PlainText({ text }: { text: string }) {
  return <span className="whitespace-pre-wrap break-words">{text.trim().replace(/\*\*/g, '')}</span>;
}
