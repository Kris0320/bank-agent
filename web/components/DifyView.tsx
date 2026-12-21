'use client';

// 「Dify 对比」页：同一类问题用 Dify 搭成流程，和代码版 Agent 比较。
// 内容都来自 docs/dify/README.md，这里只是换成网页排版；截图从 docs/dify/ 复制到 public/dify/
import { Icons } from '@/components/Console';
import { Figure, ModuleCard, ScrollBox, Stats, TD, TH, T_DESC } from '@/components/Report';

const REPO = 'https://github.com/Kris0320/bank-agent/blob/main/docs/dify';

function Table({ head, children, min = 720, plain = false }: { head: string[]; children: React.ReactNode; min?: number; plain?: boolean }) {
  return (
    <ScrollBox plain={plain}>
      <table className="w-full border-collapse text-[14px] leading-[1.6]" style={{ minWidth: min }}>
        <thead className="bg-ink/[0.02]">
          <tr className="border-b border-ink/[0.08]">
            {head.map((h, i) => (
              <th key={i} className={TH}>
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

const COMPARE = [
  { what: '谁决定走哪条路', flow: '分类节点按事先写好的说明分路', agent: 'Claude 自己判断调用哪个工具' },
  { what: '一句话问两件事', flow: '只能走一条路，另一件没人答', agent: '可以先查交易，再查规则，两件都答' },
  { what: '「盗刷一定要转人工」', flow: '画死在流程里，打开流程图就能看到，也能逐条测试', agent: '靠提示词约束，大多数时候照做，但不能保证一定' },
];

const ROUTES = [
  { name: '查交易', when: '用户想知道自己某一笔交易的情况', does: '固定回复（代码版里是查交易工具）' },
  { name: '查知识库', when: '问银行的一般规则和常识，比如到账时间、手续费', does: '检索知识库，再交给模型回答' },
  { name: '转人工', when: 'Agent 处理不了的事，比如盗刷、不认识的交易', does: '固定回复' },
  { name: '其他', when: '和交易、银行都无关', does: '固定回复' },
];

const RAG_FIXES = [
  { issue: '资料被切成 3 段，标题和正文分开了', where: '分段', fix: '分隔符改掉，一篇一段' },
  { issue: '「美元汇率是多少」走了「其他」，用户拿不到下一步', where: '分类', fix: '界线写清楚：和银行有关就走知识库，资料里有没有交给后面判断' },
  { issue: '只问汇率，却把手续费、到账时间全列了出来', where: '检索 + 提示词', fix: '检索只取第一名；提示词加上只回答用户问的' },
  { issue: '把「虚构的模拟资料」这句备注说给了用户', where: '资料本身', fix: '备注移出资料：进入知识库的每一句话都可能被转述给用户' },
];

const SEARCH = [
  { q: '跨行转账要多久？', first: '到账 0.68', second: '手续费 0.57' },
  { q: '钱汇出去三天了对方还没收到', first: '到账 0.49', second: '逾期 0.45' },
  { q: '境外取现', first: '手续费 0.35', second: '到账 0.28' },
];

const FINDINGS = [
  { lead: '向量检索三句都找对了，但每次都会凑满设定的篇数', rest: '，再不相关也会返回。所以模型每次都看到全部资料，回答就说多了。' },
  {
    lead: '没有一个分数门槛适合所有句子',
    rest: '：设成 0.4，第三句的正确答案（0.35）也会被过滤掉。所以改成只取第一名（Top K = 1）。代价是一句话问两件事时，只能找到一篇。',
  },
  { lead: '全文检索连数字「10」都搜不到', rest: '，原因没有查明，所以只用向量检索。混合检索要依赖全文检索，也没有用。' },
  { lead: '结果突然全变空时，先查设置变了没有', rest: '：一次切换检索方式后，重排序模型被自动打开，结果就全空了，关掉后恢复。' },
];

export function DifyView({ tab = 'overview' }: { tab?: string }) {
  return (
    <div className="space-y-6">
      {tab === 'overview' && (
        <>
          <Stats
            items={[
              {
                label: '分路',
                value: '4 条',
                badge: { text: '分类路由', tone: 'neutral' },
                segments: [
                  { weight: 1, color: 'bg-[#3a6fb8]', title: '查交易' },
                  { weight: 1, color: 'bg-[#3a6fb8]/70', title: '查知识库' },
                  { weight: 1, color: 'bg-[#E8833A]/80', title: '转人工' },
                  { weight: 1, color: 'bg-ink/25', title: '其他' },
                ],
                note: '查交易 · 知识库 · 转人工 · 其他',
              },
              {
                label: '分类测试',
                value: '7 / 7',
                badge: { text: '100% 命中', tone: 'good' },
                bar: { good: 1 },
                note: '偶发一次空返回，重试恢复',
              },
              {
                label: 'RAG 修掉的问题',
                value: '4 个',
                badge: { text: '逐环排查', tone: 'neutral' },
                segments: [
                  { weight: 1, color: 'bg-[#3FA66A]', title: '分段' },
                  { weight: 1, color: 'bg-[#3FA66A]/80', title: '分类' },
                  { weight: 1, color: 'bg-[#3FA66A]/60', title: '检索 + 提示词' },
                  { weight: 1, color: 'bg-[#3FA66A]/40', title: '资料本身' },
                ],
                note: '分段 · 分类 · 检索 · 资料本身',
              },
              {
                label: '检索设置',
                value: 'Top K 1',
                badge: { text: '纯向量', tone: 'good' },
                bar: { good: 1 },
                note: '只取第一名 · 不开分数门槛',
              },
            ]}
          />

          <ModuleCard id="dify-conclusion" title="结论：什么时候用流程，什么时候用 Agent" desc="同一类问题，两种做法各自的长处和短处。" flush>
            <Table head={['', 'Dify 流程', '代码版 Agent']} plain>
              {COMPARE.map((c) => (
                <tr key={c.what}>
                  <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{c.what}</td>
                  <td className={`${TD} text-ink/80`}>{c.flow}</td>
                  <td className={`${TD} text-ink/80`}>{c.agent}</td>
                </tr>
              ))}
            </Table>
            <p className="border-t border-ink/[0.06] bg-ink/[0.015] px-5 py-4 text-[14px] leading-[1.8] text-ink/85">
              <strong className="font-semibold text-ink">步骤固定、要能审查的，用流程；问题多变、需要自己判断的，用 Agent。</strong>
              复杂但必须可审查的事，比如风控，反而更适合流程。bank-agent
              后来的几版也朝这个方向走：安全提醒、指引原文、工单提交这些不能出错的地方，都从「靠提示词」改成了「由程序决定」，模型只负责判断查什么、怎么说。
            </p>
          </ModuleCard>

          <ModuleCard id="dify-routes" title="流程怎么分路" desc="分类节点的每一类写一段说明，模型照说明分路。">
            <Figure
              src="/dify/01-workflow.webp"
              alt="Dify 流程画布：用户输入 → 问题分类（查交易 / 查知识库 / 转人工 / 其他）→ 查知识库那一路接知识库检索和 LLM；右边是预览对话"
              caption="流程画布。这张是修到一半时的状态：「美元汇率是多少？」还走了「其他」，后来改了分类说明。"
              width={1600}
              height={1023}
            />
            <Table head={['路', '什么问题走这条', '怎么处理']}>
              {ROUTES.map((r) => (
                <tr key={r.name}>
                  <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{r.name}</td>
                  <td className={`${TD} text-ink/80`}>{r.when}</td>
                  <td className={`${TD} text-ink/80`}>{r.does}</td>
                </tr>
              ))}
            </Table>
          </ModuleCard>

          <ModuleCard id="dify-scope" title="实验范围" desc="这次对比聚焦在分路和知识库检索，没有重复搭建真实交易工具。" flush>
            <div className="grid text-[14px] leading-[1.7] text-ink/80 md:grid-cols-2">
              <div className="px-5 py-4">
                <p className="mb-1.5 text-[15px] font-semibold text-ink">做了什么</p>
                <p>
                  bank-agent 是用代码写的 Agent：Claude 自己判断调用哪个工具。这里用 Dify
                  搭了一个对话流程（Chatflow）来处理同一类问题：先把问题分到四条路，规则类问题从 3
                  篇自己写的模拟银行说明里检索后回答，再比较向量检索和全文检索。
                </p>
              </div>
              <div className="border-t border-ink/[0.08] px-5 py-4 md:border-l md:border-t-0">
                <p className="mb-1.5 text-[15px] font-semibold text-ink">没做什么</p>
                <p>
                  查交易和转人工两条路只放了固定回复，没有接真实工具；这次练的是分路和检索。分类和回答用的是 Dify 自带额度里的 gpt-5-nano，向量模型是
                  text-embedding-3-small。
                </p>
              </div>
            </div>
          </ModuleCard>
        </>
      )}

      {tab === 'rag' && (
        <>
          <ModuleCard
            id="dify-routing-test"
            title="分类测试：7 句全对"
            desc="按分类节点的说明跑了一轮 7 句测试，全部命中预期路径；也顺带暴露了模型偶发空返回的问题。"
          >
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_340px] md:items-stretch">
              <ul className="grid grid-rows-2 divide-y divide-ink/[0.06] rounded-xl border border-ink/[0.08] bg-surface/50">
                <li className="flex flex-col justify-center px-5 py-4 text-[14px] leading-[1.7] text-ink/80">
                  <p className="font-semibold text-ink">隐含具体交易的问法也能分对</p>
                  <p className="mt-1">
                    连「我的钱怎么还没到」这种没写交易编号的句子，也正确分到了「查交易」——因为用户心里指的仍是某一笔具体转账。
                  </p>
                </li>
                <li className="flex flex-col justify-center px-5 py-4 text-[14px] leading-[1.7] text-ink/80">
                  <p className="font-semibold text-ink">空返回必须预设兜底</p>
                  <p className="mt-1">
                    右图第三句测试时分类节点返回了空结果，重试一次后恢复正常。和代码版 Agent 的网络超时一样，上线前必须明确失败后的重试或降级路径。
                  </p>
                </li>
              </ul>
              <Figure
                stage
                stageLabel="预览对话记录"
                stageTone="warn"
                frameClass="h-[236px]"
                src="/dify/02-routing-preview.webp"
                alt="预览：「T1002 现在什么状态？」走查交易，「转账一般多久到账？」走查知识库，第三句分类节点返回了空结果"
                caption="第三句分类节点偶发返回空结果，重试一次后恢复。"
                width={808}
                height={1142}
              />
            </div>
          </ModuleCard>

          <ModuleCard id="dify-rag" title="RAG：每修好一个问题，就冒出下一个" desc="每次都先问是哪一环出的错，再改那一环。" flush>
            <Table head={['发现的问题', '出在哪一环', '怎么修']} plain>
              {RAG_FIXES.map((r) => (
                <tr key={r.issue}>
                  <td className={`${TD} text-ink/85`}>{r.issue}</td>
                  <td className={`${TD} whitespace-nowrap font-medium text-ink`}>{r.where}</td>
                  <td className={`${TD} text-ink/80`}>{r.fix}</td>
                </tr>
              ))}
            </Table>
          </ModuleCard>

          <ModuleCard id="dify-search" title="检索方式：向量还是全文" desc="用知识库自带的检索测试比较，同样的问题各跑一次。">
            <Table head={['用户说', '向量检索第一名', '第二名', '全文检索']} min={640}>
              {SEARCH.map((s) => (
                <tr key={s.q}>
                  <td className={`${TD} text-ink/85`}>{s.q}</td>
                  <td className={`${TD} tabular-nums font-medium text-ink`}>{s.first}</td>
                  <td className={`${TD} tabular-nums text-ink/80`}>{s.second}</td>
                  <td className={`${TD} text-ink/65`}>没有结果</td>
                </tr>
              ))}
            </Table>
            {/* 同一句话的对照证据：改为双列限高浅灰展台并排对比，点击任意一张查看高清原图 */}
            <div className="grid gap-4 md:grid-cols-2">
              <Figure
                stage
                stageLabel="向量检索 · 返回 3 条"
                stageTone="good"
                frameClass="h-[196px]"
                src="/dify/04-vector-search.webp"
                alt="向量检索：「钱汇出去三天了对方还没收到」，第一名是到账时间（0.49），但逾期和手续费也被返回了"
                caption="第一名命中到账时间（0.49），但其余两篇无关资料也被一并返回。"
                width={1600}
                height={473}
              />
              <Figure
                stage
                stageLabel="全文检索 · 0 条结果"
                stageTone="muted"
                frameClass="h-[196px]"
                src="/dify/05-full-text-search.webp"
                alt="全文检索：同一句话，一条都没找到"
                caption="同一句提问，全文检索一条资料都没有命中。"
                width={1600}
                height={473}
              />
            </div>
            <ul className="divide-y divide-ink/[0.06] rounded-xl border border-ink/[0.08] bg-surface/50">
              {FINDINGS.map((f) => (
                <li key={f.lead} className="px-5 py-3.5 text-[14px] leading-[1.7] text-ink/80">
                  <strong className="font-semibold text-ink">{f.lead}</strong>
                  {f.rest}
                </li>
              ))}
            </ul>
          </ModuleCard>
        </>
      )}

      {tab === 'reproduce' && (
        <>
          {/* 两张局部竖图放入等高 300px 浅灰展台，避免 670px 超高局部截图霸屏，点开看高清原图 */}
          <ModuleCard id="dify-shots" title="过程截图" desc="RAG 修复之前的回答与最终检索设置；局部截图均已收进紧凑展台，点图可放大查看细节。">
            <div className="grid gap-5 md:grid-cols-2">
              <Figure
                stage
                stageLabel="修复前 · 带出内部备注"
                stageTone="warn"
                frameClass="h-[300px]"
                src="/dify/03-before-fix.webp"
                alt="修之前：问美元汇率，回答把资料是虚构的这句备注说给了用户，还列出了全部手续费和到账时间"
                caption="修第 3、4 个问题之前的回答。现在备注移出到 knowledge/README.md，不进入知识库。"
                width={741}
                height={1140}
              />
              <Figure
                stage
                stageLabel="最终配置 · 纯向量 Top K = 1"
                stageTone="good"
                frameClass="h-[300px]"
                src="/dify/06-retrieval-setting.webp"
                alt="检索设置：只用语义（向量），Top K 设成 1，不开分数门槛"
                caption="最终检索设置：只用语义（向量）检索，Top K 设成 1，关闭分数门槛与重排序。"
                width={970}
                height={1386}
              />
            </div>
          </ModuleCard>

          <ModuleCard id="dify-reproduce" title="自己复现" desc="流程已经导出，有两种格式，内容相同。导出的是修完以后的版本。" flush>
            <div className="grid md:grid-cols-2">
              {[
                { file: 'bank-assistant-routing.ifpkg', body: 'Dify 导出的应用包，在 Dify 里选「导入」就能用。' },
                { file: 'bank-assistant-routing.yaml', body: '包里的流程定义，直接在 GitHub 上就能看到分类说明、检索设置和提示词。' },
              ].map((d, i) => (
                <a
                  key={d.file}
                  href={`${REPO}/${d.file}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`group block px-5 py-4 transition-colors duration-200 ease-apple hover:bg-ink/[0.02] focus-visible:bg-ink/[0.03] focus-visible:outline-none ${
                    i ? 'border-t border-ink/[0.08] md:border-l md:border-t-0' : ''
                  }`}
                >
                  <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
                    <span className="text-ink/55">
                      <Icons.doc />
                    </span>
                    <span className="font-mono text-[14px]">{d.file}</span>
                    <span aria-hidden className="text-ink/40">
                      ↗
                    </span>
                  </p>
                  <p className="mt-1.5 text-[14px] leading-[1.7] text-ink/80">{d.body}</p>
                </a>
              ))}
            </div>
            <ol className={`list-decimal space-y-1.5 border-t border-ink/[0.06] bg-ink/[0.015] py-4 pl-10 pr-5 text-[14px] leading-[1.7] ${T_DESC}`}>
              <li>新建一个知识库，上传 knowledge/ 里的 3 篇资料（不要传 README.md，那是备注）。分段时一篇一段，检索方式选向量检索。</li>
              <li>在流程的「知识库检索」节点里，重新选上这个知识库。导出文件里的知识库编号只在原来的工作区有效。</li>
            </ol>
          </ModuleCard>
        </>
      )}
    </div>
  );
}
