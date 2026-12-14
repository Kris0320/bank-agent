// 模拟的银行系统。真实项目里，这里会换成银行的接口。

export const SCENARIOS = [
  'success',
  'failed',
  'timeout_received',
  'timeout_not_received',
  'unknown',
] as const;
export type Scenario = (typeof SCENARIOS)[number];

export function isScenario(value: unknown): value is Scenario {
  return SCENARIOS.includes(value as Scenario);
}

// 测试时会把时间改短
export const timing = { bankDelayMs: 900, timeoutMs: 3000 };

// 开发模式下每个接口可能各自加载一份模块，放在 globalThis 上才能共用同一份数据
const store = globalThis as unknown as {
  bankInbox?: Set<string>;
  bankDeliveries?: Map<string, number>;
};
const inbox = (store.bankInbox ??= new Set<string>());
const deliveries = (store.bankDeliveries ??= new Map<string, number>());

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const noResponse = () => new Promise<never>(() => {});

// 银行收到工单。attempt 是第几次提交
export async function receive(
  ticketId: string,
  scenario: Scenario,
  attempt: number,
): Promise<'accepted' | 'rejected'> {
  deliveries.set(ticketId, (deliveries.get(ticketId) ?? 0) + 1);
  await wait(timing.bankDelayMs);

  switch (scenario) {
    case 'success':
      inbox.add(ticketId);
      return 'accepted';
    case 'failed':
      if (attempt === 1) return 'rejected';
      inbox.add(ticketId);
      return 'accepted';
    case 'timeout_received':
      inbox.add(ticketId); // 其实收到了，只是回应丢了
      return noResponse();
    case 'timeout_not_received':
      if (attempt === 1) return noResponse();
      inbox.add(ticketId);
      return 'accepted';
    case 'unknown':
      return noResponse();
  }
}

// 用工单编号查询：银行收到没有？
export async function lookup(
  ticketId: string,
  scenario: Scenario,
): Promise<'received' | 'not_received' | 'no_answer'> {
  await wait(timing.bankDelayMs);
  if (scenario === 'unknown') return 'no_answer';
  return inbox.has(ticketId) ? 'received' : 'not_received';
}

// 给测试用：银行一共收到几次请求、收件箱里有没有这张工单
export const deliveryCount = (ticketId: string) => deliveries.get(ticketId) ?? 0;
export const isInInbox = (ticketId: string) => inbox.has(ticketId);
