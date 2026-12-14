import type { Action, Status, TicketView } from '@/lib/tickets';

const BLUE = '#3a6fb8';
const BLUE_INK = '#234880';

type Icon = 'ask' | 'minus' | 'cross' | 'clock' | 'check';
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

const DISC: Record<Icon, { color: string; path: React.ReactNode }> = {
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
};

export function TicketCard({
  ticket,
  submitting,
  mobile,
  onAction,
  onSupport,
}: {
  ticket: TicketView;
  submitting: boolean;
  mobile: boolean;
  onAction: (action: Action) => void;
  onSupport: () => void;
}) {
  // 点下确认后马上换成「正在提交」，不等服务端返回，按钮也就不能再点
  const status = submitting ? 'submitting' : ticket.status;
  const copy = COPY[status];
  const disc = DISC[copy.icon];
  // 手机上竖排，主按钮在最上；网页上横排靠右，主按钮在最右
  const buttons = mobile ? copy.buttons : [...copy.buttons].reverse();

  return (
    <section
      aria-label={copy.title}
      style={{ width: mobile ? 344 : 420, maxWidth: '100%' }}
      className="rounded-2xl rounded-tl-md bg-white p-4 shadow-[0px_2px_4px_0px_rgba(83,82,117,0.06)]"
    >
      <div className="flex gap-3" role="status">
        <svg
          aria-hidden
          viewBox="0 0 20 20"
          className="mt-0.5 h-5 w-5 flex-none rounded-full"
          style={{ background: disc.color }}
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {disc.path}
        </svg>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold text-ink">{copy.title}</h3>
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

      {buttons.length > 0 && (
        <div className={`mt-4 flex gap-2 ${mobile ? 'flex-col' : 'flex-wrap justify-end'}`}>
          {buttons.map((b) => {
            const action = b.do;
            return (
              <button
                key={b.label}
                type="button"
                disabled={status === 'submitting'}
                onClick={() => (action === 'support' ? onSupport() : onAction(action))}
                className={`inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-4 text-[13px] font-medium transition-colors duration-200 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a6fb8]/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                  mobile ? 'w-full' : 'flex-none'
                } ${
                  b.primary
                    ? 'bg-[#3a6fb8] text-white enabled:hover:bg-[#2e5ea4] enabled:active:bg-[#264d87]'
                    : 'border bg-white enabled:hover:bg-[#3a6fb8]/[0.04]'
                }`}
                style={b.primary ? undefined : { borderColor: `${BLUE}59`, color: BLUE_INK }}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
