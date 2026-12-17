// 在线 demo 的用量限制。真正兜底的是 Anthropic Console 里给这个密钥设的每月消费上限；
// 这里的限制是第一道闸，让单个访客和单日花费都有上限。
// 现在存在内存里；部署到 Vercel 后换成 Redis（见 README），否则不同服务器各算各的。

export const QUESTIONS_PER_VISITOR = 10;
export const MAX_QUESTION_CHARS = 300;
export const DAILY_BUDGET_USD = Number(process.env.DAILY_BUDGET_USD ?? 0.5);

const store = globalThis as unknown as {
  questionCounts?: Map<string, number>;
  dailySpend?: { day: string; usd: number };
};
const counts = (store.questionCounts ??= new Map<string, number>());

const today = () => new Date().toISOString().slice(0, 10);

function spendToday() {
  const day = today();
  if (store.dailySpend?.day !== day) store.dailySpend = { day, usd: 0 };
  return store.dailySpend;
}

export type LimitCheck = { ok: true; remaining: number } | { ok: false; reason: 'visitor' | 'daily' };

// 问之前检查；通过了就先占一个名额，避免同时发很多句绕过限制
export async function takeQuestion(sessionId: string): Promise<LimitCheck> {
  if (spendToday().usd >= DAILY_BUDGET_USD) return { ok: false, reason: 'daily' };
  const used = counts.get(sessionId) ?? 0;
  if (used >= QUESTIONS_PER_VISITOR) return { ok: false, reason: 'visitor' };
  counts.set(sessionId, used + 1);
  return { ok: true, remaining: QUESTIONS_PER_VISITOR - used - 1 };
}

export async function remainingQuestions(sessionId: string | null) {
  return QUESTIONS_PER_VISITOR - (sessionId ? (counts.get(sessionId) ?? 0) : 0);
}

export async function recordSpend(usd: number) {
  spendToday().usd += usd;
}
