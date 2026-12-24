// 在线 demo 的用量限制。真正兜底的是 Anthropic Console 里给这个密钥设的每月消费上限；
// 这里的限制是第一道闸：每位访客每天 10 句，全站每天有总预算。
// 计数放在共用存储里（线上是 Redis），不同服务器算的是同一个数。

import { DAY, store } from './store';

export const QUESTIONS_PER_VISITOR = 10;
export const MAX_QUESTION_CHARS = 300;
// 环境变量填错或空着（Number('') 是 0，会把所有提问都挡掉），就用默认的 0.5
const parsedBudget = Number(process.env.DAILY_BUDGET_USD);
export const DAILY_BUDGET_USD = parsedBudget > 0 ? parsedBudget : 0.5;

const today = () => new Date().toISOString().slice(0, 10);
const K = {
  // 日期放进键里，第二天自然是新的计数
  visitor: (id: string) => `limit:visitor:${today()}:${id}`,
  spend: () => `limit:spend:${today()}`,
};

export type LimitCheck = { ok: true; remaining: number } | { ok: false; reason: 'visitor' | 'daily' };

// 问之前检查；已经用完的直接拦下，不再计数。
// 通过了就先占一个名额（原子加一），避免同时发很多句绕过限制
export async function takeQuestion(sessionId: string): Promise<LimitCheck> {
  const spent = (await store.get<number>(K.spend())) ?? 0;
  if (Number(spent) >= DAILY_BUDGET_USD) return { ok: false, reason: 'daily' };
  const before = Number((await store.get<number>(K.visitor(sessionId))) ?? 0);
  if (before >= QUESTIONS_PER_VISITOR) return { ok: false, reason: 'visitor' };
  const used = await store.incr(K.visitor(sessionId), 2 * DAY);
  if (used > QUESTIONS_PER_VISITOR) return { ok: false, reason: 'visitor' };
  return { ok: true, remaining: QUESTIONS_PER_VISITOR - used };
}

export async function remainingQuestions(sessionId: string | null) {
  const used = sessionId ? ((await store.get<number>(K.visitor(sessionId))) ?? 0) : 0;
  return Math.max(0, QUESTIONS_PER_VISITOR - Number(used));
}

export async function recordSpend(usd: number) {
  await store.incrFloat(K.spend(), usd, 2 * DAY);
}
