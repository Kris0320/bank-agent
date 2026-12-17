import type { Action, Status, TicketView } from '@/lib/tickets';

// 对话里卡片的宽度档位，所有卡片和气泡都从这里取，不另写数字：
// 默认 420（交易卡、工单卡、指引卡、纯文字气泡的最大宽度）；宽 736（冲突卡，要并排两个系统）；手机 344
export const CARD_W = { default: 420, wide: 736, mobile: 344 } as const;

const BLUE = '#3a6fb8';
const BLUE_INK = '#234880';

export type Icon = 'ask' | 'minus' | 'cross' | 'clock' | 'check' | 'warn';
type Button = { label: string; primary?: boolean; do: Action | 'support' };
type Copy = {
  icon: Icon;
  title: string;
  body: string;
  buttons: Button[];
  showId?: boolean;
};

const support: Button = { label: '联系客服', do: 'support' };

// 文案来自 docs/ticket-states.md
const COPY: Record<Status, Copy> = {
  pending: {
    icon: 'ask',
    title: '要把这个问题提交给银行客服吗？',
    body: 'T4000，付给 Utility Co，金额 300。两个系统的记录不一致：一边已完成，一边处理中。提交后，客服会联系你核实。',
    buttons: [
      { label: '确认提交', primary: true, do: 'confirm' },
      { label: '不提交', do: 'reject' },
    ],
  },
  rejected: {
    icon: 'minus',
    title: '没有提交任何内容',
    body: '工单没有发给银行。T4000 的记录仍然不一致，你可以直接联系客服核实。',
    buttons: [{ label: '重新查看工单', do: 'reopen' }, support],
  },
  submitting: {
    icon: 'clock',
    title: '正在提交工单',
    body: '正在等银行系统回应，请稍候。',
    buttons: [{ label: '正在提交', primary: true, do: 'confirm' }],
    showId: true,
  },
  submitted: {
    icon: 'check',
    title: '工单已提交',
    body: '银行已收到工单，客服会联系你核实 T4000。',
    buttons: [],
    showId: true,
  },
  failed: {
    icon: 'cross',
    title: '工单没有提交成功',
    body: '银行没有受理这张工单，工单内容还在。可以重新提交，或直接联系客服。',
    buttons: [{ label: '重新提交', primary: true, do: 'confirm' }, support],
    showId: true,
  },
  unconfirmed: {
    icon: 'clock',
    title: '正在核实工单是否送达',
    body: '工单已发出，系统还未回应。我们正在通过工单编号核实，请勿重复提交。',
    buttons: [{ ...support, primary: true }],
    showId: true,
  },
  needs_support: {
    icon: 'clock',
    title: '暂时无法确认工单是否送达',
    body: '多次核实后，银行系统仍没有回应。请联系客服并提供工单编号，不要重复提交。',
    buttons: [{ ...support, primary: true }],
    showId: true,
  },
};

export const DISC: Record<Icon, { color: string; path: React.ReactNode }> = {
  ask: {
    color: BLUE,
    path: (
      <>
        <path d="M7.9 8a2.1 2.1 0 1 1 3.1 1.9c-.7.35-1 .8-1 1.4" />
        <path d="M10 14v.01" />
      </>
    ),
  },
  minus: { color: '#6E6E73', path: <path d="M6.5 10h7" /> },
  cross: { color: '#D04B3A', path: <path d="M7 7l6 6M13 7l-6 6" /> },
  clock: { color: '#E8833A', path: <path d="M10 5.5V10l3 1.8" /> },
  check: { color: '#3FA66A', path: <path d="M6 10.4l2.7 2.7L14 7.6" /> },
  warn: {
    color: '#E8833A',
    path: (
      <>
        <path d="M10 5.5v5" />
        <path d="M10 14v.01" />
      </>
    ),
  },
};

// 按过的按钮换成过去式（AI 小招规则：完成态不能再点，带勾，写过去式）
const DONE_LABEL: Record<string, string> = {
  confirm: '已确认提交',
  retry: '已重新提交',
  reject: '已选择不提交',
  reopen: '已重新查看',
};

function CheckGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 14 14" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 7.5l3 3 6-6" />
    </svg>
  );
}

export type ButtonSpec = { label: string; primary?: boolean; do: Action | 'support' };

// 卡片底部的按钮。chosen：这张卡已经按过哪个按钮，按过就整张锁住
export function ActionButtons({
  buttons,
  mobile,
  chosen,
  superseded = false,
  onPress,
}: {
  buttons: ButtonSpec[];
  mobile: boolean;
  chosen?: Action;
  superseded?: boolean; // 下面已经有新卡了：整张锁住
  onPress: (b: ButtonSpec) => void;
}) {
  // 手机上竖排，主按钮在最上；网页上横排靠右，主按钮在最右
  const ordered = mobile ? buttons : [...buttons].reverse();
  const locked = chosen !== undefined || superseded;
  return (
    <div className={`mt-3 flex gap-2 ${mobile ? 'flex-col' : 'flex-wrap justify-end'}`}>
      {ordered.map((b) => {
        const done = locked && b.do === chosen;
        const doneLabel = done ? DONE_LABEL[b.label === '重新提交' ? 'retry' : (chosen as string)] : null;
        const base = `inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-[13px] font-medium transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 ${
          mobile ? 'w-full' : 'flex-none'
        }`;
        if (locked)
          return (
            <button
              key={b.label}
              type="button"
              disabled
              className={`${base} cursor-not-allowed text-ink/30 ${
                b.primary ? 'bg-ink/[0.06]' : 'border border-[rgba(29,29,31,0.10)] bg-white'
              }`}
            >
              {done && <CheckGlyph />}
              {doneLabel ?? b.label}
            </button>
          );
        return (
          <button
            key={b.label}
            type="button"
            onClick={() => onPress(b)}
            className={`${base} ${
              b.primary
                ? 'bg-[#3a6fb8] text-white hover:bg-[#2e5ea4] active:bg-[#264d87]'
                : 'border bg-white hover:bg-[#3a6fb8]/[0.04]'
            }`}
            style={b.primary ? undefined : { borderColor: `${BLUE}59`, color: BLUE_INK }}
          >
            {b.label}
          </button>
        );
      })}
    </div>
  );
}

export const TICKET_COPY = COPY;

// 工单的一张状态卡。卡片不在原地切换状态：每次状态变化，下面追加一张新卡，
// 旧卡锁住，按过的按钮显示过去式（AI 小招规则：Append, never replace）
export function TicketCard({
  ticket,
  status,
  chosen,
  superseded,
  mobile,
  onAction,
  onSupport,
}: {
  ticket: TicketView;
  status: Status;
  chosen?: Action;
  superseded?: boolean;
  mobile: boolean;
  onAction: (action: Action) => void;
  onSupport: () => void;
}) {
  const copy = COPY[status];
  return (
    <section
      aria-label={copy.title}
      style={{ width: mobile ? CARD_W.mobile : CARD_W.default, maxWidth: '100%' }}
      className="rounded-2xl rounded-tl-md bg-white p-4 shadow-[0_0_0_1px_rgba(29,29,31,0.08),0px_2px_4px_0px_rgba(83,82,117,0.06)]"
    >
      <div className="flex gap-3">
        <Disc icon={copy.icon} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-[1.3] text-ink">{copy.title}</h3>
          <p className="mt-1 text-[13px] leading-[1.5] text-ink/65">{copy.body}</p>
        </div>
      </div>

      {copy.showId && (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 rounded-xl bg-surface px-4 py-3 text-[12.5px]">
          <div>
            <dt className="text-ink/65">工单编号</dt>
            <dd className="font-medium text-ink/85">{ticket.id}</dd>
          </div>
          <div>
            <dt className="text-ink/65">关联交易</dt>
            <dd className="font-medium text-ink/85">T4000</dd>
          </div>
        </dl>
      )}

      {copy.buttons.length > 0 && (
        <ActionButtons
          buttons={copy.buttons}
          mobile={mobile}
          chosen={chosen}
          superseded={superseded}
          onPress={(b) => (b.do === 'support' ? onSupport() : onAction(b.do))}
        />
      )}
    </section>
  );
}

// 状态圆点：工单卡和回答卡片共用
// inline：和标题放在同一行、由外层居中对齐时用，去掉为了对齐首行文字加的上边距
export function Disc({ icon, inline = false }: { icon: Icon; inline?: boolean }) {
  const disc = DISC[icon];
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={`${inline ? '' : 'mt-0.5 '}h-5 w-5 flex-none rounded-full`}
      style={{ background: disc.color }}
      fill="none"
      stroke="#fff"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {disc.path}
    </svg>
  );
}
