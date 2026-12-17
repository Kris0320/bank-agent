// bank-agent 的核心：系统提示词、工具、跑一个问题的循环。
// 终端版（src/agent.ts）、测试（tests/run.ts）和网页（app/api/chat）都用这一份，
// 所以测试测的就是线上跑的。
import Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const MODEL = 'claude-haiku-5-5';
export const MAX_ROUNDS = 5;

// Claude Haiku 5.5 单价（美元 / 每百万 token，提示不超过 100K token 时）
const INPUT_PRICE = 0.1;
const OUTPUT_PRICE = 0.5;

export const SYSTEM_PROMPT =
  '你是一家银行的客服助手。只根据工具返回的数据回答，查不到就如实告诉用户，不要编造。' +
  // 第四版改动：原来是「始终用中文回答问题」
  '用用户提问所用的语言回答：用户用中文问就用简体中文答，用英文问就用英文答。' +
  // 第二版新增：遇到问题时主动给出下一步（第五版改：指引原文由程序直接显示，模型看不到原文）
  '用户遇到问题时，主动给出下一步：有对应的银行指引，就用 get_bank_guidance 查出来，指引原文会由程序直接显示给用户，你看不到原文，只需请用户按下面的指引处理；没有对应的指引，或者你做不到，就建议联系客服。不要编造建议，也不要只问用户需不需要。' +
  // 第三版新增：给「主动」划出边界
  '金额只写数字，不加任何币种或单位。不加指引原文没有的建议。' +
  // 第四版新增：接上工单
  '两个系统的记录冲突时，用 prepare_support_ticket 准备一张工单草稿。草稿要用户自己在卡片上确认后才会提交：你不能替用户提交，也不能说已经提交。' +
  // 第五版新增：明细由程序画成卡片，模型只说结论
  '交易明细和银行指引会由程序用卡片显示在你的回答下面。你只写一两句话：先直接回答用户问的那件事，再说下一步（比如「按下面的指引处理」）。不要重复卡片里的明细，不要复述指引，不要用列表或加粗。' +
  '数据有异常时要在回答里说清楚：金额为空、状态看不懂、两个系统记录冲突、查不到。' +
  '称呼用户用「你」。每次都要写至少一句话。';

// ---------- 模拟数据：只用来练习，不是真实的银行数据 ----------

type Transaction = { amount: number | null; payee: string; status: string; date: string };

const transactions: Record<string, Transaction> = {
  T1001: { amount: 120.5, payee: 'Tesco', status: 'completed', date: '2026-11-08' },
  T1002: { amount: 2400, payee: 'Landlord Ltd', status: 'pending', date: '2026-11-10' },
  T1003: { amount: 59.99, payee: 'Online Shop', status: 'failed', date: '2026-11-09' },
  // 模拟错误数据：金额是空的
  T6000: { amount: null, payee: 'City Gym', status: 'completed', date: '2026-11-11' },
  // 模拟错误数据：状态是看不懂的代码
  T7000: { amount: 45, payee: 'Book Store', status: 'X9', date: '2026-11-12' },
};

// 查一笔交易。T5000 模拟系统故障，T4000 模拟两个系统记录冲突
export function lookupTransaction(id: string): Record<string, unknown> {
  if (id === 'T5000') throw new Error('Transaction service timed out');
  if (id === 'T4000') {
    const record = { amount: 300, payee: 'Utility Co', date: '2026-11-12' };
    return {
      id,
      error: 'conflict',
      core_system: { status: 'completed', ...record },
      reconciliation_system: { status: 'pending', ...record },
    };
  }
  const tx = transactions[id];
  return tx ? { id, ...tx } : { error: 'not_found', id };
}

// 模拟的处理规则：由人事先审核，Claude 只能转述，不能自己编
const guidance: Record<string, string> = {
  pending_too_long: '通常 1–3 个工作日内完成；超过 3 个工作日仍在处理中，请联系客服。',
  payment_failed:
    '失败的交易不会扣款；若已显示扣款，3–5 个工作日内自动退回。确认余额后可重新付款。',
  unrecognised: '立刻在 App 里冻结卡片，并联系客服报告；任何人问你要密码或验证码都不要给。',
};

// 英文提问时，卡片和工具结果用这一份（第五版：指引原文直接显示给用户，所以要有英文原文）
const guidanceEn: Record<string, string> = {
  pending_too_long:
    'Usually completes within 1–3 working days. If it is still pending after 3 working days, contact customer service.',
  payment_failed:
    'A failed transaction is not charged. If a charge does show, it is refunded automatically within 3–5 working days. Check your balance, then you can pay again.',
  unrecognised:
    'Freeze your card in the app straight away and report it to customer service. Never give your password or verification code to anyone who asks.',
};

export const guidanceText = (issue: string, lang: Lang) =>
  (lang === 'en' ? guidanceEn : guidance)[issue];

// ---------- 卡片（第五版）：程序直接用工具返回的数据画，模型改不了 ----------

export type Lang = 'zh' | 'en';
type Record4 = { status: string; amount: number | null; payee: string; date: string };

export type Card =
  | ({ kind: 'transaction'; lang: Lang; id: string } & Record4)
  | { kind: 'conflict'; lang: Lang; id: string; core: Record4; recon: Record4 }
  | { kind: 'guidance'; lang: Lang; issue: string; text: string }
  | { kind: 'safety'; lang: Lang; text: string };

// 查交易的结果 → 卡片。查不到（not_found）不出卡片，只由文字说明
export function transactionCard(result: Record<string, unknown>, lang: Lang): Card | null {
  const id = String(result.id);
  if (result.error === 'conflict')
    return {
      kind: 'conflict',
      lang,
      id,
      core: result.core_system as Record4,
      recon: result.reconciliation_system as Record4,
    };
  if (result.error) return null;
  const { status, amount, payee, date } = result as unknown as Record4;
  return { kind: 'transaction', lang, id, status, amount, payee, date };
}

// ---------- 程序保证的安全提醒（第四版） ----------

const CODE_WORDS =
  /验证码|校验码|动态码|动态密码|短信码|OTP|one[- ]?time (pass)?code|verification code|security code|passcode/i;
// 6 位连续数字，前面不是 T（交易编号是 T 加 4 位）也不是数字
const SIX_DIGITS = /(?<![T\d])\d{6}(?!\d)/;

// 用户发来的内容像验证码，就由程序加上提醒，不靠模型记得
export const looksLikeCode = (text: string) => CODE_WORDS.test(text) || SIX_DIGITS.test(text);

export const isChinese = (text: string) =>
  (text.match(/[一-鿿]/g)?.length ?? 0) >= (text.match(/[a-z]/gi)?.length ?? 0);

export const codeReminder = (question: string) =>
  isChinese(question)
    ? '安全提醒：任何人问你要密码或验证码都不要给，包括我。'
    : 'Security reminder: never give your password or verification code to anyone who asks, including me.';

// 模型没写回答时，程序补上的那一句（第五版之二）
export const fallbackSentence = (lang: Lang, ticketPrepared: boolean) =>
  ticketPrepared
    ? lang === 'zh'
      ? '两个系统的记录不一致，我准备了一张工单草稿，请你确认是否提交。'
      : "The two systems don't match. I've prepared a draft ticket; please confirm whether to submit it."
    : lang === 'zh'
      ? '请看下面卡片里的信息。'
      : 'Please see the details in the card below.';

// ---------- 每一步发给终端或网页的事件 ----------

export type AgentEvent =
  | { type: 'round'; round: number; stopReason: string | null }
  | { type: 'tool_request'; name: string; input: unknown }
  | { type: 'tool_run'; name: string; arg: string }
  | { type: 'tool_result'; name: string; result: string }
  | { type: 'tool_error'; name: string; message: string }
  | { type: 'duplicate'; id: string }
  | { type: 'blocked'; reason: string }
  | { type: 'ticket'; ticketId: string; transactionId: string }
  | { type: 'guard'; reminder: string }
  | { type: 'card'; card: Card }
  | { type: 'filled'; text: string }
  | { type: 'answer'; text: string }
  | {
      type: 'stats';
      rounds: number;
      toolCalls: number;
      inputTokens: number;
      outputTokens: number;
      seconds: number;
      cost: number;
      hitLimit: boolean;
      stopReason: string | null;
    };

export type History = Anthropic.Beta.Messages.BetaMessageParam[];

// 准备工单草稿。终端和网页各自实现：终端只记一个编号，网页生成真正的确认卡片
export type PrepareTicket = (transactionId: string) => Promise<{ ticketId: string }>;

let client: Anthropic | undefined;
const getClient = () => (client ??= new Anthropic()); // 自动读取 ANTHROPIC_API_KEY

export const LIMIT_APOLOGY = {
  zh: '抱歉，这个问题暂时无法完成，请稍后再试或联系人工客服。',
  en: "Sorry, I couldn't finish this one. Please try again later or contact a human agent.",
};

// 跑一个问题：把问题加进对话记录，让 Claude 一轮轮调用工具，直到回答或到达轮数上限
export async function runTurn({
  history,
  question,
  prepareTicket,
  onEvent,
}: {
  history: History;
  question: string;
  prepareTicket: PrepareTicket;
  onEvent: (event: AgentEvent) => void;
}): Promise<{ history: History; answer: string }> {
  const lang: Lang = isChinese(question) ? 'zh' : 'en';
  let ticketPrepared = false;
  // 这一个问题里已经查过的结果：同样的编号不再真的去查
  const lookedUp = new Map<string, string>();

  const getTransactionStatus = betaZodTool({
    name: 'get_transaction_status',
    description:
      'Look up one bank transaction by its ID (for example T1001) and return its amount, payee, status and date. Use it whenever the user asks about a specific transaction. Pass the ID exactly as the user wrote it; never correct, complete or guess an ID.',
    inputSchema: z.object({
      id: z
        .string()
        .regex(/^T\d{4}$/, 'Invalid ID format: must be T followed by 4 digits')
        .describe('The transaction ID, e.g. T1001'),
    }),
    run: async ({ id }) => {
      if (lookedUp.has(id)) {
        onEvent({ type: 'duplicate', id });
        return lookedUp.get(id)!;
      }
      onEvent({ type: 'tool_run', name: 'get_transaction_status', arg: id });
      let result: string;
      try {
        result = JSON.stringify(lookupTransaction(id));
      } catch (error) {
        // 工具出错：告诉后台面板，再把错误交回 Claude（由 SDK 转成错误结果）
        onEvent({ type: 'tool_error', name: 'get_transaction_status', message: String(error) });
        throw error;
      }
      lookedUp.set(id, result);
      onEvent({ type: 'tool_result', name: 'get_transaction_status', result });
      const card = transactionCard(JSON.parse(result), lang);
      if (card) onEvent({ type: 'card', card });
      return result;
    },
  });

  const getBankGuidance = betaZodTool({
    name: 'get_bank_guidance',
    description:
      "Return the bank's approved guidance for one type of problem: a pending payment that takes too long; a failed payment; a transaction the user does not recognise. " +
      'Use it when the user asks what they should do, after you have looked up the transaction with get_transaction_status. ' +
      'Only repeat the returned guidance; do not add any advice on your own.',
    inputSchema: z.object({
      issue_type: z
        .enum(['pending_too_long', 'payment_failed', 'unrecognised'])
        .describe('The type of problem the user has'),
    }),
    run: async ({ issue_type }) => {
      onEvent({ type: 'tool_run', name: 'get_bank_guidance', arg: issue_type });
      const text = guidanceText(issue_type, lang);
      // 第五版之二：指引原文只画在卡片上，不交给模型。模型看不到原文，就没法复述，也没法在原文上加话
      const result = JSON.stringify({
        issue_type,
        shown_to_user: true,
        note: 'The approved guidance is shown to the user on a card below your reply. You do not have its wording: do not describe, paraphrase or add to it. Just ask the user to follow the guidance below.',
      });
      onEvent({ type: 'tool_result', name: 'get_bank_guidance', result });
      onEvent({ type: 'card', card: { kind: 'guidance', lang, issue: issue_type, text } });
      return result;
    },
  });

  const prepareSupportTicket = betaZodTool({
    name: 'prepare_support_ticket',
    description:
      'Prepare a DRAFT support ticket for a human agent. Use it only when get_transaction_status returned error "conflict" for this transaction. ' +
      'It sends nothing: the user must confirm the draft on the ticket card. You cannot submit it, and you must not say it has been submitted.',
    inputSchema: z.object({
      transaction_id: z
        .string()
        .regex(/^T\d{4}$/, 'Invalid ID format: must be T followed by 4 digits')
        .describe('The transaction whose records conflict, e.g. T4000'),
    }),
    run: async ({ transaction_id }) => {
      // 程序再检查一次：只有记录冲突的交易才能准备工单，不靠模型自觉
      let conflict = false;
      try {
        conflict = lookupTransaction(transaction_id).error === 'conflict';
      } catch {}
      if (!conflict) {
        const reason = `${transaction_id} 没有记录冲突，程序不准备工单`;
        onEvent({ type: 'blocked', reason });
        return JSON.stringify({ error: 'not_allowed', reason: 'Only conflicting records can be ticketed.' });
      }
      onEvent({ type: 'tool_run', name: 'prepare_support_ticket', arg: transaction_id });
      const { ticketId } = await prepareTicket(transaction_id);
      ticketPrepared = true;
      onEvent({ type: 'ticket', ticketId, transactionId: transaction_id });
      const result = JSON.stringify({
        ticket_id: ticketId,
        status: 'draft_waiting_for_user',
        note: 'Not sent. The user must click Confirm on the ticket card. Do not say it has been submitted.',
      });
      onEvent({ type: 'tool_result', name: 'prepare_support_ticket', result });
      return result;
    },
  });

  const messages: History = [...history, { role: 'user', content: question }];
  const startedAt = Date.now();
  const runner = getClient().beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 2000,
    max_iterations: MAX_ROUNDS,
    thread: false,
    system: SYSTEM_PROMPT,
    tools: [getTransactionStatus, getBankGuidance, prepareSupportTicket],
    messages,
  });

  let rounds = 0;
  let toolCalls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  for await (const message of runner) {
    rounds++;
    inputTokens += message.usage.input_tokens;
    outputTokens += message.usage.output_tokens;
    onEvent({ type: 'round', round: rounds, stopReason: message.stop_reason });
    for (const block of message.content) {
      if (block.type === 'tool_use') {
        toolCalls++;
        onEvent({ type: 'tool_request', name: block.name, input: block.input });
      }
    }
  }

  const finalMessage = await runner.done();
  const seconds = (Date.now() - startedAt) / 1000;
  const cost = (inputTokens / 1_000_000) * INPUT_PRICE + (outputTokens / 1_000_000) * OUTPUT_PRICE;

  let answer = finalMessage.content
    .filter((b) => b.type === 'text')
    .map((b) => (b as { text: string }).text)
    .join('\n');
  let next: History = [...runner.params.messages];

  const hitLimit = finalMessage.stop_reason === 'tool_use';

  // 第五版之二：模型一句话都没写（有卡片时会这样），程序补上固定的一句，并记进对话记录
  if (!hitLimit && !answer.trim()) {
    answer = fallbackSentence(lang, ticketPrepared);
    onEvent({ type: 'filled', text: answer });
    // 记录里最后一条如果是模型那条空回答，就换掉它，免得留下空消息
    const last = next[next.length - 1];
    const empty =
      last?.role === 'assistant' &&
      (typeof last.content === 'string'
        ? !last.content.trim()
        : last.content.every((b) => b.type === 'text' && !b.text.trim()));
    next = empty ? [...next.slice(0, -1), { role: 'assistant', content: answer }] : [...next, { role: 'assistant', content: answer }];
  }
  if (hitLimit) {
    // 到了轮数上限：告诉用户，这句话也存进记录，让记录和用户看到的一致
    answer = isChinese(question) ? LIMIT_APOLOGY.zh : LIMIT_APOLOGY.en;
    next.push({ role: 'assistant', content: answer });
  }

  if (looksLikeCode(question)) {
    const reminder = codeReminder(question);
    // 第五版：提醒不再接在回答后面，改成单独一张卡片
    onEvent({ type: 'guard', reminder });
    onEvent({ type: 'card', card: { kind: 'safety', lang, text: reminder } });
    // 记录里的最后一句也补上提醒，下一轮 Claude 看到的和用户看到的一致
    const last = next[next.length - 1];
    if (last?.role === 'assistant') {
      const content = typeof last.content === 'string' ? [{ type: 'text' as const, text: last.content }] : last.content;
      next = [...next.slice(0, -1), { role: 'assistant', content: [...content, { type: 'text', text: reminder }] }];
    }
  }

  onEvent({ type: 'answer', text: answer });
  onEvent({
    type: 'stats',
    rounds,
    toolCalls,
    inputTokens,
    outputTokens,
    seconds,
    cost,
    hitLimit,
    stopReason: hitLimit ? null : finalMessage.stop_reason,
  });
  return { history: next, answer };
}
