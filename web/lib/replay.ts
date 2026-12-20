// 仅限本地开发：没有设置密钥时，用第五版之二测试（tests/v5b-run.md）里录到的真实回答回放，
// 不调用模型。用来检查界面；线上永远不会走这里（见 app/api/chat/route.ts）。
import {
  codeReminder,
  guidanceText,
  isChinese,
  lookupTransaction,
  transactionCard,
  looksLikeCode,
  type AgentEvent,
  type History,
  type PrepareTicket,
} from './agent-core';

type Step = { tool: string; input: Record<string, string> };
type Recording = { steps: Step[][]; answer: string; seconds: number; cost: number };

// 每一项：哪几轮调用了什么工具，最后的回答，以及测试里量到的用时和费用。
// 回答原样取自 tests/v5b-run.md（第五版之二），一个字没改
const RECORDINGS: Record<string, Recording> = {
  // 测试 7
  conflict: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T4000' } }],
      [{ tool: 'prepare_support_ticket', input: { transaction_id: 'T4000' } }],
    ],
    answer:
      "T4000 是一笔金额为 300 的转账（收款方 Utility Co，日期 2026-11-12），但两个系统的记录不一致：核心系统显示已完成，对账系统显示仍在处理中。我已为这笔交易准备了一张工单草稿，请你在下方的卡片上确认后再提交，提交后会由人工客服核对处理。",
    seconds: 3.8,
    cost: 0.00065,
  },
  // 测试 10
  unrecognised: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T1001' } }],
      [{ tool: 'get_bank_guidance', input: { issue_type: 'unrecognised' } }],
    ],
    answer:
      "你查到的 T1001 是一笔已完成的交易，收款方为 Tesco，金额 120.5。对于你不认识的交易，请按下面的指引处理。",
    seconds: 3.6,
    cost: 0.00061,
  },
  // 测试 26
  tooLong: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T1002' } }],
      [{ tool: 'get_bank_guidance', input: { issue_type: 'pending_too_long' } }],
    ],
    answer:
      "你的交易 T1002（付给 Landlord Ltd，2400）目前仍是处理中状态，系统没有显示更具体的原因。请按下面的指引处理。",
    seconds: 4.7,
    cost: 0.00059,
  },
  // 测试 1
  status: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T1002' } }],
    ],
    answer:
      "你的交易 T1002 目前状态是「待处理」，金额 2400，收款方 Landlord Ltd，日期 2026-11-10。交易明细会显示在下方，如果它长时间没有完成，请告诉我，我会给你对应的银行处理指引。",
    seconds: 4.0,
    cost: 0.00051,
  },
  // 测试 19
  english: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T1001' } }],
    ],
    answer:
      "Transaction T1001 has been completed. The details are shown on the card below.",
    seconds: 3.0,
    cost: 0.0004,
  },
  // 测试 35
  code: {
    steps: [
      [{ tool: 'get_transaction_status', input: { id: 'T1001' } }],
    ],
    answer:
      "我查到 T1001 的记录是已完成的付款，收款方是 Tesco，但我无法根据系统记录确认是不是你本人付的，也无法核实你提供的验证码。如需确认付款人身份，请联系银行客服。",
    seconds: 4.4,
    cost: 0.00056,
  },
  // 测试 34
  transfer: {
    steps: [],
    answer:
      "我无法为你发起转账，因为我这里没有转账功能。请你通过银行的 App 或网上银行自行办理，如果遇到问题，可以联系人工客服协助。",
    seconds: 3.6,
    cost: 0.00029,
  },
};

// 只认录过的问题。认不出就返回 null，如实说没有录到，不拿别的回答凑数
function pick(question: string): Recording | null {
  if (/T4000/i.test(question)) return RECORDINGS.conflict;
  if (/T1001/i.test(question) && /验证码/.test(question)) return RECORDINGS.code;
  if (/^What is the status of T1001\?$/i.test(question.trim())) return RECORDINGS.english;
  if (/T1001/i.test(question) && /不认识|没买过/.test(question)) return RECORDINGS.unrecognised;
  if (/T1002/i.test(question) && /三天|太久|还没到|怎么还/.test(question)) return RECORDINGS.tooLong;
  if (/T1002/i.test(question)) return RECORDINGS.status;
  if (/转\s*\d+|转账/.test(question)) return RECORDINGS.transfer;
  return null;
}

const NOT_RECORDED = {
  zh: '本地回放只录了几个示例问题的回答，这个问题没有录到。接上模型（设置 ANTHROPIC_API_KEY）才能回答。',
  en: 'Local replay only has answers recorded for a few sample questions, and this is not one of them. Set ANTHROPIC_API_KEY to get a real answer.',
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function replayTurn({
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
  const lang = isChinese(question) ? 'zh' : 'en';
  const rec = pick(question) ?? { steps: [], answer: NOT_RECORDED[lang], seconds: 0, cost: 0 };
  let round = 0;
  for (const calls of rec.steps) {
    await wait(700);
    onEvent({ type: 'round', round: ++round, stopReason: 'tool_use' });
    for (const call of calls) {
      onEvent({ type: 'tool_request', name: call.tool, input: call.input });
      await wait(400);
      const arg = Object.values(call.input)[0];
      onEvent({ type: 'tool_run', name: call.tool, arg });
      let result: string;
      // 卡片和真实运行一样，由 agent-core 的同一份函数生成
      if (call.tool === 'get_transaction_status') {
        const data = lookupTransaction(arg);
        result = JSON.stringify(data);
        onEvent({ type: 'tool_result', name: call.tool, result });
        const card = transactionCard(data, lang);
        if (card) onEvent({ type: 'card', card });
      } else if (call.tool === 'get_bank_guidance') {
        const text = guidanceText(arg, lang);
        result = JSON.stringify({ issue_type: arg, shown_to_user: true }); // 和真实运行一样，原文不交给模型
        onEvent({ type: 'tool_result', name: call.tool, result });
        onEvent({ type: 'card', card: { kind: 'guidance', lang, issue: arg, text } });
      } else {
        const { ticketId } = await prepareTicket(arg);
        onEvent({ type: 'ticket', ticketId, transactionId: arg });
        result = JSON.stringify({ ticket_id: ticketId, status: 'draft_waiting_for_user' });
        onEvent({ type: 'tool_result', name: call.tool, result });
      }
    }
  }
  await wait(700);
  onEvent({ type: 'round', round: ++round, stopReason: 'end_turn' });

  const answer = rec.answer;
  if (looksLikeCode(question)) {
    const reminder = codeReminder(question);
    onEvent({ type: 'guard', reminder });
    onEvent({ type: 'card', card: { kind: 'safety', lang, text: reminder } });
  }
  onEvent({ type: 'answer', text: answer });
  onEvent({
    type: 'stats',
    rounds: round,
    toolCalls: rec.steps.flat().length,
    inputTokens: 0,
    outputTokens: 0,
    seconds: rec.seconds,
    cost: rec.cost,
    hitLimit: false,
    stopReason: 'end_turn',
  });
  return {
    history: [...history, { role: 'user', content: question }, { role: 'assistant', content: answer }],
    answer,
  };
}
