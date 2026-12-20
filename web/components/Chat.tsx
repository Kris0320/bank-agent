// 两个演示共用的对话气泡。样式和动画沿用 AI 小招的对话组件：
// 文字气泡 13px、行高 1.5、按内容宽度；用户气泡浅蓝，AI 气泡白底；
// 等待时三个跳动的点，新内容淡入（只动透明度和位移）。

export const LABEL = 'text-[12px] tracking-[0.12em] text-ink/65';
export const BOT_TEXT =
  'inline-block max-w-full rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-[14px] leading-[1.6] text-ink/85 shadow-[0_0_0_1px_rgba(29,29,31,0.10),0_2px_6px_rgba(29,29,31,0.04)]';

export function ThinkingDots({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex w-fit items-center gap-1.5 rounded-2xl rounded-tl-md bg-white px-4 py-3 shadow-[0_0_0_1px_rgba(29,29,31,0.08),0_2px_6px_rgba(29,29,31,0.04)]"
    >
      <span className="conv-dot" />
      <span className="conv-dot" />
      <span className="conv-dot" />
    </div>
  );
}

// 头像：用户用 AI 小招里的默认头像（卡通人像，没有任何银行标志）；
// AI 用黑底 + 白色「AI」。原来两边都是浅蓝底加字，和用户气泡同一个颜色，分不清。
// 手机宽度（640 以下）不显示头像，宽度全部留给气泡和卡片；场景演示的「手机」样式也不带头像
function UserAvatar() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/avatar-user.png" alt="" aria-hidden width={32} height={32} className="hidden h-8 w-8 flex-none rounded-full sm:block" />
  );
}

function AiAvatar() {
  return (
    <span
      aria-hidden
      className="hidden h-8 w-8 flex-none items-center justify-center rounded-full bg-ink sm:flex text-[11px] font-semibold tracking-[0.02em] text-white"
    >
      AI
    </span>
  );
}

export function UserTurn({ avatar, children }: { avatar: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-end gap-2">
      <p className="max-w-[78%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-[#3a6fb8]/[0.12] px-4 py-2.5 text-[14px] leading-[1.6] text-ink/85">
        {children}
      </p>
      {avatar && <UserAvatar />}
    </div>
  );
}

export function BotTurn({ avatar, children }: { avatar: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      {avatar && <AiAvatar />}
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
