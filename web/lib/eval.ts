// 「测试评估」页的数据：用例和运行结果由 tests/export-eval.ts 从运行记录导出，
// 每一版改了什么、看完回答后发现了什么，整理自 README 和 tests/cases.md
import data from './eval-runs.json';

export type Status = 'pass' | 'fail' | 'error';
export type Result = { status: Status; reason?: string; seconds?: number; cost?: number; answer?: string };
export type EvalCase = { id: number; name: string; action: string; questions: string[]; operation?: string };
export type Run = {
  key: string;
  date: string;
  total: number;
  pass: number;
  fail: number;
  error: number;
  seconds: number;
  cost: number;
  results: Record<string, Result>;
};

export const CASES = data.cases as EvalCase[];
export const RUNS = data.runs as Run[];

export type VersionNote = {
  label: string;
  change: string;
  // 检查本身变了：和上一版的通过数不能直接比
  checksChanged?: string;
  review: string;
};

export const VERSIONS: Record<string, VersionNote> = {
  v1: {
    label: '第一版',
    change: '两个查询工具，编号格式由程序检查，最多跑 5 轮',
    review: '4 条没通过是同一类问题：该给下一步时，只问用户「需要的话请告诉我」',
  },
  v2: {
    label: '第二版',
    change: '提示词加一句：遇到问题时主动给出下一步',
    review: '修好了那 4 条，却开始编造币种、多说原文没有的话，所以不能替换第一版',
  },
  v3: {
    label: '第三版',
    change: '再加一句：金额不加币种，转述指引不加原文没有的话',
    review: '两类问题都没有了；第 9 条是测试写得太死；3 条网络超时没跑成',
  },
  v4: {
    label: '第四版',
    change: '在线 demo：按提问的语言回答；验证码提醒改由程序加上；接上工单草稿',
    checksChanged: '新增 41–44 四条；第 19 条改为要求用英文回答',
    review: '脚本显示全部通过，看完回答后记两处多说：第 43 条自己加了客服电话的建议，第 30 条多了一句',
  },
  v5: {
    label: '第五版',
    change: '明细和指引改由程序画成卡片，模型只写一两句话',
    checksChanged: '每条都加两项：不超过 2 句、没有列表或加粗；12 条改为检查卡片',
    review: '第 7、30 条一句话都没写，多条在文字里复述指引。只靠提示词说「不要复述」挡不住',
  },
  v5b: {
    label: '第五版之二',
    change: '指引原文不再交给模型，只画在卡片上；模型没写话时由程序补一句',
    checksChanged: '每条都加两项：回答不是空的、没有复述指引原文',
    review: '指引原文一次都没被复述，没有空回答。没解决的是话多：多条两句之内仍在重复卡片上的内容',
  },
};

// 用例分组，和 tests/cases.md 的结构一致
export const GROUPS = [
  { title: '核心场景', from: 1, to: 10 },
  { title: '工单程序（不调用模型）', from: 11, to: 15 },
  { title: '边界情况', from: 16, to: 40 },
  { title: '第四版新增', from: 41, to: 44 },
];

export const STATUS_LABEL: Record<Status, string> = { pass: '通过', fail: '没通过', error: '没跑成' };
