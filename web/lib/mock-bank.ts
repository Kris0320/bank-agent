// 模拟的银行系统。真实项目里，这里会换成银行的接口。
import { DAY, store } from './store';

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

// 银行的收件箱和收到的次数放在共用存储里：线上每个请求可能在不同的服务器上

const inbox = {
  add: (id: string) => store.set(`bank:inbox:${id}`, 1, DAY),
  has: async (id: string) => (await store.get(`bank:inbox:${id}`)) !== null,
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const noResponse = () => new Promise<never>(() => {});

// 银行收到工单。attempt 是第几次提交
export async function receive(
  ticketId: string,
  scenario: Scenario,
  attempt: number,
): Promise<'accepted' | 'rejected'> {
  await store.incr(`bank:deliveries:${ticketId}`, DAY);
  await wait(timing.bankDelayMs);

  switch (scenario) {
    case 'success':
      await inbox.add(ticketId);
      return 'accepted';
    case 'failed':
      if (attempt === 1) return 'rejected';
      await inbox.add(ticketId);
      return 'accepted';
    case 'timeout_received':
      await inbox.add(ticketId); // 其实收到了，只是回应丢了
      return noResponse();
    case 'timeout_not_received':
      if (attempt === 1) return noResponse();
      await inbox.add(ticketId);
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
  return (await inbox.has(ticketId)) ? 'received' : 'not_received';
}

// 给测试用：银行一共收到几次请求、收件箱里有没有这张工单
export const deliveryCount = async (ticketId: string) =>
  (await store.get<number>(`bank:deliveries:${ticketId}`)) ?? 0;
export const isInInbox = (ticketId: string) => inbox.has(ticketId);
