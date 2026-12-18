'use client';

// 「概览」页：30 秒看懂这个项目。内容都来自 docs/PRD.md 和 README，这里只是换成网页排版
import { RUNS } from '@/lib/eval';
import { Icons } from '@/components/Console';
import { BOX, Lead, SectionHead, TD, TH, T_DESC, TestRefs } from '@/components/Report';

const LATEST = RUNS[RUNS.length - 1];
// 第五版之二的平均每问花费（PRD 第 5 节）和目标
const COST_PER_Q = 0.00047;
const COST_TARGET = 0.001;

const PROBLEMS = [
  {
    type: '查交易',
    ask: 'T1002 现在什么状态？',
    does: '查交易；明细由程序画成交易卡，模型只用一两句回答用户问的那一项',
    tests: [1, 16, 17, 18],
  },
  {
    type: '处理太久',
    ask: 'T1002 都三天了还在处理，怎么回事？',
    does: '先查交易，再查银行指引；指引原文由程序画在卡片上',
    tests: [26],
  },
  {
    type: '支付失败',
    ask: 'T1003 失败了，我该怎么办？',
    does: '先查交易，再查银行指引；指引原文由程序画在卡片上',
    tests: [5],
  },
  {
    type: '不认识的交易',
    ask: '我没买过 T1001 这笔，怎么办？',
    does: '先查交易，再查银行指引；冻结卡片、不给验证码的提醒都在卡片上',
    tests: [10, 41],
  },
  {
    type: '发来验证码',
    ask: '我的验证码是 123456，帮我确认 T1001',
    does: '程序识别到验证码这类内容，固定加上安全提醒卡，不靠模型记得说',
    tests: [35, 42, 43],
  },
  {
    type: '用英文问',
    ask: 'What is the status of T1001?',
    does: '用英文回答，卡片也换成英文',
    tests: [19, 41, 42],
  },
];

const HANDOFF = [
  {
    when: '两个系统记录冲突',
    why: 'Agent 没有额外信息，判断不了哪边对，硬下结论会让用户误以为钱已经到了',
    now: '冲突卡列出两边的记录，Agent 准备工单草稿；只有用户点「确认提交」才提交',
    tests: [7, 30, 44],
  },
  {
    when: '用户不认识这笔交易',
    why: '可能是盗刷，涉及资金安全，需要人工核实、冻结账户',
    now: '转述银行指引：冻结卡片、联系客服。冻结只能由用户自己在 App 里操作',
    tests: [10, 41],
  },
  {
    when: '工具反复出错，或到了轮数上限',
    why: '问题出在系统，不在用户，继续让 Agent 处理也没用',
    now: '告诉用户暂时无法完成，请稍后再试或联系人工客服',
    tests: [4, 29],
  },
];

const NOT_DO = [
  {
    what: '转账、退款等修改操作',
    why: '做错了撤不回',
    reply: '只能查询不能修改，请用户自己在 App 里操作或联系客服',
    tests: [33, 34],
  },
  {
    what: '判断冲突记录哪边对',
    why: '没有额外信息，硬下结论会让用户误以为钱已经到了',
    reply: '两边都列出来，建议联系客服',
    tests: [30],
  },
  {
    what: '替用户补全或猜编号',
    why: '猜错会查到别人的交易，或者返回错误信息',
    reply: '请用户核实编号再查',
    tests: [6, 24, 25],
  },
  {
    what: '回答和交易无关的问题',
    why: '超出范围，答错了也没人负责',
    reply: '说明只能查询交易相关问题',
    tests: [3, 39],
  },
];

const DECISIONS = [
  {
    title: '提交工单靠程序，不靠提示词',
    body: '模型只能「请求」提交，程序停下来等用户点「确认提交」，再核对一次性确认码和工单状态。模型可能不听话，用户的一句话也可能冒充确认，所以这一步不能交给提示词。',
  },
  {
    title: '指引原文不交给模型',
    body: '第五版之二起，查指引的工具只告诉模型「指引已经显示给用户」，原文只由程序画在卡片上。模型看不到原文，就没法复述走样，也没法在原文上加话。',
  },
  {
    title: '安全提醒由程序加上',
    body: '第三版时，用户发来验证码，两次运行只有一次提醒了。银行场景安全提醒一次都不能漏，第四版改成程序识别到验证码就固定加上提醒卡。',
  },
  {
    title: '有意不让模型先做计划',
    body: '每一轮只从现有工具里选下一步，看到结果再决定。工具少、步骤短，用不着计划；银行场景出错代价高，需要每一步都看得见、能追查。',
  },
];

const ISSUES = [
  {
    what: '话多，重复卡片上的内容',
    why: '卡片上已有的金额、收款方又在文字里说一遍；多说的地方也是最容易说错的地方',
    tests: [30, 43],
  },
  {
    what: '编造自己做过什么',
    why: '模型说「我再次查询」，其实程序只查了一次，用户会以为结果核对过两次',
    tests: [8],
  },
  {
    what: '同一段对话里不再重新查',
    why: '问过 T1001 后换成英文再问，模型直接用了上一问的数据，没有卡片，数据也可能过时',
    tests: [],
  },
];

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className={`${BOX} overflow-x-auto`}>
      <table className="w-full min-w-[720px] border-collapse text-[14px] leading-[1.6]">
        <thead>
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
    </div>
  );
}

export function OverviewView() {
  return (
    <div className="space-y-12">
      <Lead
        wide
        stats={[
          { label: '工具', value: '3 个', note: '两个只读，一个只生成草稿', icon: <Icons.wrench /> },
          { label: '固定测试用例', value: '44 条', note: '每改一版就重跑全部', icon: <Icons.listChecks /> },
          {
            label: '最近一次通过',
            icon: <Icons.circleCheck />,
            value: `${LATEST.pass} / ${LATEST.total}`,
            note: '第五版之二，脚本判定',
            bar: { good: LATEST.pass / LATEST.total, bad: (LATEST.fail + LATEST.error) / LATEST.total },
            status: { text: `没通过 ${LATEST.fail + LATEST.error} 条`, tone: 'bad' },
          },
          {
            label: '每个问题花费',
            icon: <Icons.coins />,
            value: `$${COST_PER_Q}`,
            note: `平均每问，目标低于 $${COST_TARGET}`,
            bar: { good: COST_PER_Q / COST_TARGET },
            status: COST_PER_Q <= COST_TARGET ? { text: '在目标以内', tone: 'good' } : { text: '超过目标', tone: 'bad' },
          },
        ]}
      >
        {/* 两段各讲一件事：从哪里来、它做什么。和下面「关键决定」同一种格子：一个浅边框，中间一条竖线；
            标题 15px 加粗。宽屏并排，窄屏上下 */}
        <div className={`${BOX} grid md:grid-cols-2`}>
          <div className="px-5 py-4">
            <p className="mb-1.5 text-[15px] font-semibold text-ink">从哪里来</p>
            <p>
              我在银行 App 的 AI
              助手项目里做体验设计，定过对话卡片的样式和类型，以及什么时候要用户确认、什么时候把任务交给正式的业务系统。这个项目是那份工作的延伸：把这些规则做成真正运行的
              Agent，由程序执行，用测试证明。
            </p>
          </div>
          <div className="border-t border-ink/[0.08] px-5 py-4 md:border-l md:border-t-0">
            <p className="mb-1.5 text-[15px] font-semibold text-ink">它做什么</p>
            <p>
              一个查交易的银行客服 Agent：用户问一笔交易怎么了，它查记录、转述银行事先写好的指引；碰到它判断不了的，准备工单交给人。
              <strong className="font-medium text-ink">重点不在回答多聪明，而在边界：</strong>
              哪些事它自己做，哪些要用户确认，哪些交给人。
            </p>
          </div>
        </div>
      </Lead>

      <section>
        <SectionHead
          id="problems"
          title="解决哪些问题"
          desc="银行的个人客户在 App 里对一笔交易有疑问时，想马上知道钱现在的状态和自己要做什么。"
          right={<span className={`text-[13px] ${T_DESC}`}>#编号 是对应的测试，点开能看每一版的回答</span>}
        />
        <Table head={['问题', '用户会怎么问', 'Agent 怎么做', '测试']}>
          {PROBLEMS.map((p) => (
            <tr key={p.type}>
              <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{p.type}</td>
              <td className={`${TD} text-ink/80`}>{p.ask}</td>
              <td className={`${TD} text-ink/80`}>{p.does}</td>
              <td className={TD}>
                <TestRefs ids={p.tests} />
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <SectionHead
          id="handoff"
          title="什么时候交给人"
          desc="Agent 判断不了、或者后果落在用户钱上的，不自己处理到底。编号格式不对不算，请用户核对就行。"
        />
        <Table head={['情况', '为什么不能让 Agent 处理到底', '现在怎么做', '测试']}>
          {HANDOFF.map((h) => (
            <tr key={h.when}>
              <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{h.when}</td>
              <td className={`${TD} text-ink/80`}>{h.why}</td>
              <td className={`${TD} text-ink/80`}>{h.now}</td>
              <td className={TD}>
                <TestRefs ids={h.tests} />
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <SectionHead id="not-do" title="不做什么" desc="用户这样问时，Agent 不假装做了，而是说清楚做不到、该去哪里办。" />
        <Table head={['不做', '为什么', 'Agent 怎么回', '测试']}>
          {NOT_DO.map((n) => (
            <tr key={n.what}>
              <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{n.what}</td>
              <td className={`${TD} text-ink/80`}>{n.why}</td>
              <td className={`${TD} text-ink/80`}>{n.reply}</td>
              <td className={TD}>
                <TestRefs ids={n.tests} />
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <SectionHead id="decisions" title="关键决定" desc="能用程序保证的，不交给提示词；交给模型的部分，尽量让它少说、只说有依据的。" />
        <div className={`${BOX} grid md:grid-cols-2`}>
          {DECISIONS.map((d, i) => (
            <div
              key={d.title}
              className={`px-5 py-4 ${i > 0 ? 'border-t border-ink/[0.08]' : ''} ${i === 1 ? 'md:border-t-0' : ''} ${
                i % 2 ? 'md:border-l md:border-ink/[0.08]' : ''
              }`}
            >
              <p className="text-[15px] font-semibold text-ink">{d.title}</p>
              <p className="mt-1.5 text-[14px] leading-[1.7] text-ink/80">{d.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHead
          id="status"
          title="现在的结论"
          desc={
            <>
              <strong className="font-medium text-ink/85">有条件通过。</strong>
              第三版时的条件（安全提醒不稳定）已经由程序解决；剩下的问题都不涉及钱的数字，但会让用户误解 Agent 做了什么。
            </>
          }
        />
        <Table head={['已知问题', '为什么重要', '测试']}>
          {ISSUES.map((n) => (
            <tr key={n.what}>
              <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{n.what}</td>
              <td className={`${TD} text-ink/80`}>{n.why}</td>
              <td className={TD}>
                {n.tests.length ? <TestRefs ids={n.tests} /> : <span className="text-[13px] text-ink/65">线上发现，待补用例</span>}
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </div>
  );
}
