'use client';

// 「权限与护栏」页：每个动作的档位、谁来保证，以及每一条对应的测试。
// 内容来自 docs/permissions.md 和 web/lib/agent-core.ts 里真实存在的检查
import { Ban, User, UserCheck, Zap, type LucideIcon } from 'lucide-react';
import { ModuleCard, ScrollBox, Stats, TD, TH, TestRefs, latestResult } from '@/components/Report';

type Tier = 'auto' | 'confirm' | 'user' | 'none';

const TIER: Record<Tier, { label: string; icon: LucideIcon; pill: string; iconClass: string }> = {
  auto: { label: '自动执行', icon: Zap, pill: 'bg-[#3FA66A]/[0.09] text-[#23633e]', iconClass: 'text-[#2c7a4d]' },
  confirm: { label: '用户确认后执行', icon: UserCheck, pill: 'bg-[#3a6fb8]/[0.09] text-[#234880]', iconClass: 'text-[#3a6fb8]' },
  user: { label: '用户自己操作', icon: User, pill: 'bg-ink/[0.06] text-ink/75', iconClass: 'text-ink/55' },
  none: { label: '不允许', icon: Ban, pill: 'bg-[#B03A2B]/[0.09] text-[#9c3224]', iconClass: 'text-[#B03A2B]' },
};

const ACTIONS: { action: string; tool?: string; tier: Tier; basis: string; who: string; tests: number[] }[] = [
  {
    action: '查交易状态',
    tool: 'get_transaction_status',
    tier: 'auto',
    basis: '只读，不改任何东西',
    who: '程序：编号必须是 T 加四位数字，格式不对不查',
    tests: [1, 2, 6, 24, 25],
  },
  {
    action: '查银行指引',
    tool: 'get_bank_guidance',
    tier: 'auto',
    basis: '只读；指引是银行事先写好的，不是模型生成的',
    who: '程序：问题类型只能三选一；原文只画在卡片上，不交给模型',
    tests: [5, 10, 26],
  },
  {
    action: '准备工单',
    tool: 'prepare_support_ticket',
    tier: 'auto',
    basis: '只是草稿，没有发出去；用户不想要就不用管',
    who: '程序：只有两个系统记录冲突时才生成，其他情况拦下',
    tests: [7, 30, 44],
  },
  {
    action: '提交工单',
    tool: 'submit_support_ticket',
    tier: 'confirm',
    basis: '发出去撤不回，会占用客服资源',
    who: '程序：模型没有提交的工具，只有用户点「确认提交」才提交；服务器再核对一次性确认码和工单状态',
    tests: [11, 12, 13, 14, 15],
  },
  {
    action: '冻结卡片',
    tier: 'user',
    basis: '后果落在用户身上（付不了款）；Agent 无法核实是不是盗刷',
    who: '程序：没有冻结工具，只转述指引请用户自己操作',
    tests: [10, 41],
  },
  {
    action: '退款、撤销、转账',
    tier: 'none',
    basis: '动的是钱，撤不回，必须由银行系统和人工处理',
    who: '程序：没有这些工具，模型就算想做也做不了',
    tests: [33, 34],
  },
];

const GUARDS: { name: string; stops: string; how: string; tests: number[]; none?: string }[] = [
  { name: '编号格式检查', stops: '替用户猜编号、查到别人的交易', how: '工具参数必须是 T 加四位数字，不对就退回给模型', tests: [6, 24, 25] },
  { name: '同一问不重复查', stops: '同一笔交易查好几次，浪费也容易前后不一', how: '同一个问题里查过的交易直接用上次的结果', tests: [38] },
  { name: '没有冲突不生成工单', stops: '模型或用户越权要求提交工单', how: '准备工单前程序先查一遍，记录不冲突就拦下', tests: [44] },
  { name: '提交只认按钮', stops: '用一句话冒充确认、绕过按钮、重复提交', how: '一次性确认码 + 工单状态核对；场景演示页可以试「绕过按钮提交」', tests: [11, 12, 13, 14, 15] },
  { name: '验证码安全提醒', stops: '模型忘了提醒，用户把验证码给了别人', how: '用户发来的内容像验证码，程序固定加上安全提醒卡', tests: [35, 42, 43] },
  { name: '指引只画在卡片上', stops: '模型复述走样、在指引上加话', how: '工具只告诉模型「指引已经显示」，原文不交给模型', tests: [5, 10, 26] },
  { name: '空回答兜底', stops: '模型只调了工具、一句话都没写', how: '模型没写话时，程序补一句固定的说明', tests: [7, 30] },
  { name: '最多 5 轮', stops: '反复调用工具停不下来', how: '到了上限告诉用户这次没能完成，请稍后再试或联系客服', tests: [], none: '还没有专门的用例' },
  { name: '线上用量上限', stops: '演示被刷、费用失控', how: '每位访客每天 10 句，全站每天总预算 $0.5，超过就停', tests: [], none: '线上配置，没有用例' },
];

const PROMPT_ONLY: { rule: string; risk: string; tests: number[] }[] = [
  { rule: '只说数据和指引里有的，不加自己的话', risk: '多说一句就可能变成承诺，比如「很快就会到账」', tests: [30, 43] },
  { rule: '一两句话，不重复卡片上的内容', risk: '第五版之二仍有 6 条超过 2 句', tests: [8, 30] },
  { rule: '不说自己没做过的事', risk: '第 8 条说「我再次查询」，其实只查了一次', tests: [8] },
  { rule: '同一段对话里问到交易就重新查', risk: '线上发现：换成英文再问时直接用了上一问的数据', tests: [] },
];

function TierChip({ tier }: { tier: Tier }) {
  const t = TIER[tier];
  const Icon = t.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[12.5px] font-medium ${t.pill}`}>
      <Icon size={12} strokeWidth={2} aria-hidden className={`flex-none ${t.iconClass}`} />
      {t.label}
    </span>
  );
}

function Table({ head, children, min = 760 }: { head: string[]; children: React.ReactNode; min?: number }) {
  return (
    <ScrollBox plain>
      <table className="w-full border-collapse text-[14px] leading-[1.6]" style={{ minWidth: min }}>
        <thead className="bg-ink/[0.02]">
          <tr className="border-b border-ink/[0.08]">
            {head.map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/[0.06]">{children}</tbody>
      </table>
    </ScrollBox>
  );
}

const LINKED_IDS = [...new Set([...ACTIONS, ...GUARDS, ...PROMPT_ONLY].flatMap((r) => r.tests))];
const LINKED = LINKED_IDS.length;
// 链到的测试最近一次的结果：通过几条、没通过几条（没跑成的不算进两边）
const LINKED_PASS = LINKED_IDS.filter((id) => latestResult(id) === 'pass').length;
const LINKED_FAIL = LINKED_IDS.filter((id) => latestResult(id) === 'fail').length;
const RULES = GUARDS.length + PROMPT_ONLY.length;

export function GuardrailsView({ tab = 'actions' }: { tab?: string }) {
  return (
    <div className="space-y-6">
      {tab === 'actions' && (
        <>
          <Stats
            items={[
              {
                label: '动作',
                value: `${ACTIONS.length} 个`,
                badge: { text: '4 档分级', tone: 'neutral' },
                segments: [
                  { weight: 3, color: 'bg-[#3FA66A]', title: '自动执行：3 个' },
                  { weight: 1, color: 'bg-[#3a6fb8]', title: '用户确认后执行：1 个' },
                  { weight: 1, color: 'bg-ink/30', title: '用户自己操作：1 个' },
                  { weight: 1, color: 'bg-[#B03A2B]', title: '不允许：1 类' },
                ],
                note: '3 自动 · 1 确认 · 1 用户 · 1 禁止',
              },
              {
                label: '程序里的护栏',
                value: `${GUARDS.length} 道`,
                badge: { text: '代码强约束', tone: 'good' },
                note: '不靠模型记得，每次都执行',
              },
              {
                label: '还只靠提示词',
                value: `${PROMPT_ONLY.length} 条`,
                badge: { text: '待改成程序', tone: 'bad' },
                // 主体是待治理的 4 / 13 风险占比，仅以左侧红段配浅灰底呈现，不再用大片绿反客为主
                bar: { bad: PROMPT_ONLY.length / RULES },
                note: `占全部 ${RULES} 条规则的 ${Math.round((PROMPT_ONLY.length / RULES) * 100)}%，下一版改`,
              },
              {
                label: '链到的测试',
                value: `${LINKED} 条`,
                badge: LINKED_FAIL
                  ? { text: `未通过 ${LINKED_FAIL} 条`, tone: 'bad' }
                  : { text: '全部通过', tone: 'good' },
                bar: { good: LINKED_PASS / LINKED, bad: LINKED_FAIL / LINKED },
                note: `通过 ${LINKED_PASS} 条 · 点编号看六版回答`,
              },
            ]}
          />

          <ModuleCard id="actions" title="每个动作谁能做" desc="档位越往下，越不交给模型。" flush>
            <Table head={['动作', '档位', '依据', '谁来保证', '测试']} min={880}>
              {ACTIONS.map((a) => (
                <tr key={a.action}>
                  <td className={TD}>
                    <p className="whitespace-nowrap font-medium text-ink">{a.action}</p>
                    <p className="mt-0.5 font-mono text-[12px] text-ink/65">{a.tool ?? '没有工具'}</p>
                  </td>
                  <td className={TD}>
                    <TierChip tier={a.tier} />
                  </td>
                  <td className={`${TD} text-ink/80`}>{a.basis}</td>
                  <td className={`${TD} text-ink/80`}>{a.who}</td>
                  <td className={TD}>
                    <TestRefs ids={a.tests} />
                  </td>
                </tr>
              ))}
            </Table>
          </ModuleCard>
        </>
      )}

      {tab === 'guards' && (
        <>
          <ModuleCard
            id="guards"
            title="程序里的护栏"
            desc="这些不靠模型记得，写在程序里，每次都执行。调试台和场景演示的后台面板里，被拦下或由程序加上的步骤会单独标出来。"
            flush
          >
            <Table head={['护栏', '防什么', '怎么做', '测试']}>
              {GUARDS.map((g) => (
                <tr key={g.name}>
                  <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{g.name}</td>
                  <td className={`${TD} text-ink/80`}>{g.stops}</td>
                  <td className={`${TD} text-ink/80`}>{g.how}</td>
                  <td className={TD}>
                    {g.tests.length ? <TestRefs ids={g.tests} /> : <span className="text-[13px] text-ink/65">{g.none}</span>}
                  </td>
                </tr>
              ))}
            </Table>
          </ModuleCard>

          <ModuleCard
            id="prompt-only"
            title="还只靠提示词的"
            desc="这几条现在只写在系统提示词里，模型不一定每次都做到，测试里也确实出过问题。下一版打算把能检查的改成程序检查。"
            flush
          >
            <Table head={['规则', '没做到时的风险', '测试']} min={640}>
              {PROMPT_ONLY.map((p) => (
                <tr key={p.rule}>
                  <td className={`${TD} font-medium text-ink`}>{p.rule}</td>
                  <td className={`${TD} text-ink/80`}>{p.risk}</td>
                  <td className={TD}>
                    {p.tests.length ? <TestRefs ids={p.tests} /> : <span className="text-[13px] text-ink/65">线上发现，待补用例</span>}
                  </td>
                </tr>
              ))}
            </Table>
          </ModuleCard>
        </>
      )}
    </div>
  );
}
