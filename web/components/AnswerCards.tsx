// 第五版：一轮回复 = 一张卡片（AI 小招规则：纯文字气泡只用于一句话；状态、列表、带按钮的回复用卡片）。
// 卡片结构沿用小招的 Card anatomy：
//   标题区：标题（程序写）+ 开头句（模型写的那一两句，13px 灰）
//     图标只给警告（冲突卡）：小招规则里标题前的图标只用于状态、警告、产品标识。
//     这张卡有灰底内容块，所以图标只放在标题行里，描述不缩进，和内容块共用左边缘。
//     查交易是查询结果，「处理中」只是数据里的一个字段，不放图标，文字全部顶格。
//     单个字段异常（金额空、状态看不懂）只把那一格标出来，不把整张卡升级成警告
//   内容区：灰底区块，明细、对照表、指引编号列表、安全提醒（全部来自工具返回的数据，模型改不了）
//   小字：12px，规则或处理说明
//   底部按钮：只有冲突卡有（不提交 / 确认提交）
// 宽度按卡片类型：状态卡 420；冲突对照表算表格，用 736。
import type { Card, Lang } from '@/lib/agent-core';
import type { SurfaceMode } from '@/components/Chat';
import { CARD_W, Disc, type Icon } from '@/components/TicketCard';

const BLUE = '#3a6fb8';

const T = {
  zh: {
    status: { completed: '已完成', pending: '处理中', failed: '失败' } as Record<string, string>,
    unknown: (code: string) => `状态看不懂（${code}）`,
    payee: '收款方',
    amount: '金额',
    date: '日期',
    noAmount: '没有记录',
    conflictTitle: '两个系统的记录不一致',
    found: (n: number) => `查到 ${n} 笔交易`,
    draftHint: '工单草稿还没有提交。只有你点「确认提交」，才会发给银行客服。',
    sameExcept: (fields: string[]) =>
      fields.length ? `只有${fields.join('、')}不同，以哪边为准要由客服核实。` : '以哪边为准要由客服核实。',
    core: '核心系统',
    recon: '对账系统',
    system: '系统',
    statusLabel: '状态',
    guidance: '银行指引',
    issue: {
      pending_too_long: '处理太久',
      payment_failed: '交易失败',
      unrecognised: '不认识的交易',
    } as Record<string, string>,
    guidanceNote: '指引原文由银行事先审核，AI 只负责查出来，不改写。',
    safety: '安全提醒',
  },
  en: {
    status: { completed: 'Completed', pending: 'Pending', failed: 'Failed' } as Record<string, string>,
    unknown: (code: string) => `Unknown status (${code})`,
    payee: 'Payee',
    amount: 'Amount',
    date: 'Date',
    noAmount: 'Not recorded',
    conflictTitle: "The two systems don't match",
    found: (n: number) => `Found ${n} transactions`,
    draftHint: 'The ticket is only a draft. It goes to customer service only after you click Confirm.',
    sameExcept: (fields: string[]) =>
      fields.length
        ? `Only the ${fields.join(', ')} differ${fields.length === 1 ? 's' : ''}. Customer service decides which is right.`
        : 'Customer service decides which is right.',
    core: 'Core system',
    recon: 'Reconciliation',
    system: 'System',
    statusLabel: 'Status',
    guidance: 'Bank guidance',
    issue: {
      pending_too_long: 'Pending too long',
      payment_failed: 'Failed payment',
      unrecognised: "Transaction you don't recognise",
    } as Record<string, string>,
    guidanceNote: 'The wording is approved by the bank in advance. The AI only looks it up and never rewrites it.',
    safety: 'Security reminder',
  },
};

const KNOWN_STATUS = ['completed', 'pending', 'failed'];

// 单个字段的异常：橙色浅底标出来（和安全提醒同一个橙色），文字保持深色，小字也看得清
function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded px-1 py-px" style={{ background: 'rgba(232,131,58,0.14)' }}>
      {children}
    </span>
  );
}

function StatusText({ status, lang }: { status: string; lang: Lang }) {
  const text = statusText(status, lang);
  return KNOWN_STATUS.includes(status) ? <>{text}</> : <Flag>{text}</Flag>;
}

const statusText = (status: string, lang: Lang) => T[lang].status[status] ?? T[lang].unknown(status);

// 指引原文按句子拆成编号列表（中文按分号，英文按句号）
const splitGuidance = (text: string, lang: Lang) =>
  (lang === 'zh' ? text.split(/[；;]/) : text.split(/(?<=\.)\s+/))
    .map((s) => s.trim().replace(/[。；]$/, ''))
    .filter(Boolean);

type Tx = Extract<Card, { kind: 'transaction' }>;
type Conflict = Extract<Card, { kind: 'conflict' }>;
type Guidance = Extract<Card, { kind: 'guidance' }>;
type Safety = Extract<Card, { kind: 'safety' }>;

// 有任何一张程序卡片，这一轮就用卡片回复；否则用纯文字气泡
export const needsCard = (cards: Card[]) => cards.length > 0;

const INNER_WELL = {
  clean: 'rounded-xl bg-surface',
  // 100% 实色极浅中性灰（#F2F3F6，不带透明度避免被底图吃色，Figma 吸色严格一致）+ 轻柔左上微凹内影
  ambient:
    'rounded-xl bg-[#F2F3F6] ring-1 ring-ink/[0.05] shadow-[inset_1px_1.5px_3px_rgba(29,29,31,0.07),inset_-1px_-1px_1.5px_rgba(255,255,255,0.95)]',
} as const;

function TxBlock({ tx, showId, surface }: { tx: Tx; showId: boolean; surface: SurfaceMode }) {
  const t = T[tx.lang];
  return (
    <div className={`${INNER_WELL[surface]} px-4 py-3 text-[13px] leading-[1.5]`}>
      {showId && (
        <p className="mb-1.5 font-medium text-ink/85">
          {tx.id} · <StatusText status={tx.status} lang={tx.lang} />
        </p>
      )}
      <dl className="grid grid-cols-3 gap-x-3">
        {[
          [t.payee, tx.payee],
          [t.amount, tx.amount ?? <Flag>{t.noAmount}</Flag>],
          [t.date, tx.date],
        ].map(([label, value]) => (
          <div key={String(label)} className="min-w-0">
            <dt className="text-ink/65">{label}</dt>
            <dd className="break-words font-medium text-ink/85">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function conflictRows(c: Conflict) {
  const t = T[c.lang];
  return [
    { key: 'status', label: t.statusLabel, a: statusText(c.core.status, c.lang), b: statusText(c.recon.status, c.lang) },
    { key: 'amount', label: t.amount, a: String(c.core.amount ?? t.noAmount), b: String(c.recon.amount ?? t.noAmount) },
    { key: 'payee', label: t.payee, a: c.core.payee, b: c.recon.payee },
    { key: 'date', label: t.date, a: c.core.date, b: c.recon.date },
  ];
}

function ConflictTable({ c, surface }: { c: Conflict; surface: SurfaceMode }) {
  const t = T[c.lang];
  const rows = conflictRows(c);
  const systems = [
    { name: t.core, pick: (r: (typeof rows)[number]) => r.a },
    { name: t.recon, pick: (r: (typeof rows)[number]) => r.b },
  ];
  return (
    <div className={`${INNER_WELL[surface]} px-4 py-3`}>
      {/* 桌面/平板宽屏：2 行 × 5 列标准银行对账横表（省约 40% 高度，上下紧贴一眼对比差异） */}
      <table className="hidden w-full border-collapse text-left text-[13px] leading-[1.5] sm:table">
        <thead>
          <tr className="border-b border-ink/[0.06] text-ink/60">
            <th className="pb-2 pr-4 font-normal">{t.system}</th>
            {rows.map((r) => (
              <th key={r.key} className="pb-2 pr-4 font-normal last:pr-0">
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/[0.05]">
          {systems.map((sys) => (
            <tr key={sys.name}>
              <th className="whitespace-nowrap py-2 pr-4 font-medium text-ink/70">{sys.name}</th>
              {rows.map((r) => {
                const diff = r.a !== r.b;
                return (
                  <td
                    key={r.key}
                    className={`py-2 pr-4 font-medium last:pr-0 ${
                      r.key === 'date' || r.key === 'amount' ? 'whitespace-nowrap tabular-nums' : '[overflow-wrap:anywhere]'
                    } ${diff ? '' : 'text-ink/85'}`}
                    style={diff ? { color: BLUE } : undefined}
                  >
                    {sys.pick(r)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* 手机窄屏：自动回落为 2 列竖向对照表，避免 5 列挤压变形 */}
      <table className="w-full text-left text-[13px] leading-[1.5] sm:hidden">
        <thead>
          <tr className="text-ink/65">
            <th className="w-[28%] pb-1 font-normal" />
            <th className="pb-1 font-normal">{t.core}</th>
            <th className="pb-1 font-normal">{t.recon}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const diff = r.a !== r.b;
            return (
              <tr key={r.key}>
                <th className="py-0.5 font-normal text-ink/65">{r.label}</th>
                {[r.a, r.b].map((v, i) => (
                  <td
                    key={i}
                    className={`py-0.5 font-medium [overflow-wrap:anywhere] ${r.key === 'date' ? 'whitespace-nowrap' : ''} ${diff ? '' : 'text-ink/85'}`}
                    style={diff ? { color: BLUE } : undefined}
                  >
                    {v}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GuidanceBlock({ g, surface }: { g: Guidance; surface: SurfaceMode }) {
  const t = T[g.lang];
  return (
    <div>
      <p className="text-[13.5px] font-medium text-ink/85">
        {t.guidance} · {t.issue[g.issue] ?? g.issue}
      </p>
      <ol className={`mt-1.5 space-y-1.5 px-4 py-3 text-[14px] leading-[1.6] text-ink/80 ${INNER_WELL[surface]}`}>
        {splitGuidance(g.text, g.lang).map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="flex-none text-ink/65">{i + 1}.</span>
            <span>
              {item}
              {g.lang === 'zh' ? '。' : ''}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SafetyBlock({ s }: { s: Safety }) {
  const t = T[s.lang];
  const body = s.text.replace(/^(安全提醒：|Security reminder:\s*)/, '');
  return (
    <div className="flex gap-2 rounded-xl px-4 py-3 text-[14px] leading-[1.6]" style={{ background: 'rgba(232,131,58,0.08)' }}>
      <span aria-hidden className="mt-[4px] flex h-3.5 w-3.5 flex-none items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: '#E8833A' }}>
        !
      </span>
      <p className="text-ink/80">
        <span className="font-medium text-ink/90">{t.safety}：</span>
        {body}
      </p>
    </div>
  );
}

export function ResponseCard({
  answer,
  cards,
  lang,
  footer,
  surface = 'clean',
}: {
  answer: string;
  cards: Card[];
  lang: Lang;
  footer?: React.ReactNode;
  surface?: SurfaceMode;
}) {
  const t = T[lang];
  const txs = cards.filter((c): c is Tx => c.kind === 'transaction');
  const conflict = cards.find((c): c is Conflict => c.kind === 'conflict');
  const guidance = cards.filter((c): c is Guidance => c.kind === 'guidance');
  const safety = cards.find((c): c is Safety => c.kind === 'safety');

  // 标题区：谁是这张卡的主角
  // 只有冲突卡带图标：它是警告，程序没法自己判断，要用户决定交不交工单
  const icon: Icon | undefined = conflict ? 'warn' : undefined;
  let title: React.ReactNode;
  let label: string;
  if (conflict) {
    title = label = `${conflict.id} · ${t.conflictTitle}`;
  } else if (txs.length === 1) {
    label = `${txs[0].id} · ${statusText(txs[0].status, lang)}`;
    title = (
      <>
        {txs[0].id} · <StatusText status={txs[0].status} lang={lang} />
      </>
    );
  } else if (txs.length > 1) {
    title = label = t.found(txs.length);
  } else if (guidance.length) {
    title = label = `${t.guidance} · ${t.issue[guidance[0].issue] ?? guidance[0].issue}`;
  } else {
    title = label = t.safety;
  }
  // 只有指引、没有交易时，指引就是标题，内容区不再重复小标题
  const guidanceIsTitle = !conflict && txs.length === 0 && guidance.length > 0;

  return (
    <section
      aria-label={label}
      // 宽度按卡片类型：冲突对照表 736，其余状态卡 420；光影模式用 72% 透白毛玻璃 + 半透内槽，简洁模式用实心纯白卡
      style={{ width: conflict ? CARD_W.wide : CARD_W.default, maxWidth: '100%' }}
      className={
        surface === 'ambient'
          ? 'rounded-2xl rounded-tl-md border-t border-l border-t-white/95 border-l-white/90 border-r border-b border-r-white/45 border-b-white/40 bg-[linear-gradient(145deg,rgba(255,255,255,0.62)_0%,rgba(255,255,255,0.40)_54%,rgba(255,255,255,0.52)_100%)] p-4 backdrop-blur-2xl backdrop-saturate-[145%] shadow-[4px_10px_28px_rgba(30,41,59,0.085),1px_2px_4px_rgba(15,23,42,0.045),inset_1px_1px_1px_rgba(255,255,255,0.96)]'
          : 'rounded-2xl rounded-tl-md bg-white p-4 shadow-[0_0_0_1px_rgba(29,29,31,0.10),0_2px_6px_rgba(29,29,31,0.04)]'
      }
    >
      {/* 有灰底内容块的卡：图标只跟标题放在一行，描述和下面所有内容共用卡片左边缘。
          （短状态卡才让描述缩进对齐标题，见 TicketCard） */}
      {/* 标题在手机上折成两行时，图标对齐第一行，不跑到两行中间 */}
      <div className="flex items-start gap-2">
        {icon && <Disc icon={icon} inline />}
        <h3 className="min-w-0 flex-1 text-[16px] font-semibold leading-[1.3] text-ink">{title}</h3>
      </div>
      {answer.trim() && (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-[1.6] text-ink/80">
          {answer.trim().replace(/\*\*/g, '')}
        </p>
      )}

      <div className="mt-3 space-y-3">
        {conflict && <ConflictTable c={conflict} surface={surface} />}
        {txs.map((tx) => (
          <TxBlock key={tx.id} tx={tx} showId={txs.length > 1} surface={surface} />
        ))}
        {guidance.map((g) =>
          guidanceIsTitle ? (
            <ol
              key={g.issue}
              className={`space-y-1.5 px-4 py-3 text-[14px] leading-[1.6] text-ink/80 ${INNER_WELL[surface]}`}
            >
              {splitGuidance(g.text, g.lang).map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="flex-none text-ink/65">{i + 1}.</span>
                  <span>
                    {item}
                    {g.lang === 'zh' ? '。' : ''}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <GuidanceBlock key={g.issue} g={g} surface={surface} />
          ),
        )}
        {safety && <SafetyBlock s={safety} />}
      </div>

      {/* 小字：冲突卡有工单按钮时说明草稿还没提交；有指引时说明指引原文的来源 */}
      {((conflict && footer) || guidance.length > 0) && (
        <p className="mt-3 text-[12px] leading-[1.5] text-ink/65">
          {conflict && footer ? t.draftHint : t.guidanceNote}
        </p>
      )}

      {footer}
    </section>
  );
}
