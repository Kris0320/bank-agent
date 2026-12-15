import { ProxyAgent, setGlobalDispatcher } from "undici";

const proxyUrl = process.env.PROXY_URL;
if (proxyUrl) {
  setGlobalDispatcher(new ProxyAgent(proxyUrl));
}

import Anthropic from "@anthropic-ai/sdk";

import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import * as readline from "node:readline/promises";

// Claude Haiku 5.5 单价（美元 / 每百万 token，提示不超过 100K token 时）
const INPUT_PRICE = 0.10;
const OUTPUT_PRICE = 0.50;

const client = new Anthropic(); // 自动读取 ANTHROPIC_API_KEY

// 模拟数据：只用来练习，不是真实的银行数据
const transactions: Record<
  string,
  { amount: number | null; payee: string; status: string; date: string }
> = {
  T1001: {
    amount: 120.5,
    payee: "Tesco",
    status: "completed",
    date: "2026-11-08",
  },
  T1002: {
    amount: 2400,
    payee: "Landlord Ltd",
    status: "pending",
    date: "2026-11-10",
  },
  T1003: {
    amount: 59.99,
    payee: "Online Shop",
    status: "failed",
    date: "2026-11-09",
  },
  // 模拟错误数据：金额是空的
  T6000: {
    amount: null,
    payee: "City Gym",
    status: "completed",
    date: "2026-11-11",
  },
  // 模拟错误数据：状态是看不懂的代码
  T7000: {
    amount: 45,
    payee: "Book Store",
    status: "X9",
    date: "2026-11-12",
  },
};
// 这一个问题里已经查过的结果：同样的编号不再真的去查
const lookedUp = new Map<string, string>();
// 第一个工具：按交易编号查状态
const getTransactionStatus = betaZodTool({
  name: "get_transaction_status",
  description:
    "Look up one bank transaction by its ID (for example T1001) and return its amount, payee, status and date. Use it whenever the user asks about a specific transaction. Pass the ID exactly as the user wrote it; never correct, complete or guess an ID.",
  inputSchema: z.object({
    id: z
      .string()
      .regex(/^T\d{4}$/, "Invalid ID format: must be T followed by 4 digits")
      .describe("The transaction ID, e.g. T1001"),
  }),
  run: async ({ id }) => {
    if (lookedUp.has(id)) {
      console.log(`  [重复] ${id} 这一轮已经查过，直接返回上次的结果`);
      return lookedUp.get(id)!;
    }
    console.log(`  [工具] get_transaction_status(${id})`); // 让你看到工具真的被调用了

    if (id === "T5000") throw new Error("Transaction service timed out"); // 模拟系统故障
    if (id === "T4000") {
      // 模拟数据冲突：两个系统的记录不一致
      const result = JSON.stringify({
        id,
        error: "conflict",
        core_system: {
          status: "completed",
          amount: 300,
          payee: "Utility Co",
          date: "2026-11-12",
        },
        reconciliation_system: {
          status: "pending",
          amount: 300,
          payee: "Utility Co",
          date: "2026-11-12",
        },
      });
      lookedUp.set(id, result);
      return result;
    }
    const tx = transactions[id];
    const result = tx
      ? JSON.stringify({ id, ...tx })
      : JSON.stringify({ error: "not_found", id });
    lookedUp.set(id, result);
    return result;
  },
});

// 模拟的处理规则：由人事先审核，Claude 只能转述，不能自己编
const guidance: Record<string, string> = {
  pending_too_long:
    "通常 1–3 个工作日内完成；超过 3 个工作日仍在处理中，请联系客服。",
  payment_failed:
    "失败的交易不会扣款；若已显示扣款，3–5 个工作日内自动退回。确认余额后可重新付款。",
  unrecognised:
    "立刻在 App 里冻结卡片，并联系客服报告；任何人问你要密码或验证码都不要给。",
};

const getBankGuidance = betaZodTool({
  name: "get_bank_guidance",
  description:
    "Return the bank's approved guidance for one type of problem: a pending payment that takes too long; a failed payment; a transaction the user does not recognise. " +
    "Use it when the user asks what they should do, after you have looked up the transaction with get_transaction_status. " +
    "Only repeat the returned guidance; do not add any advice on your own.",
  inputSchema: z.object({
    issue_type: z
      .enum(["pending_too_long", "payment_failed", "unrecognised"])
      .describe("The type of problem the user has"),
  }),
  run: async ({ issue_type }) => {
    console.log(`  [工具] get_bank_guidance(${issue_type})`);
    return JSON.stringify({ issue_type, guidance: guidance[issue_type] });
  },
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
let history: Anthropic.Beta.Messages.BetaMessageParam[] = []; // 程序替 Claude 保管的对话记录

while (true) {
  const question = await rl.question("\n你：");
  if (question === "exit") break;
  history.push({ role: "user", content: question });
  lookedUp.clear();

  // 记下开始时间，算这个问题一共用了多久
  const startedAt = Date.now();
  const runner = client.beta.messages.toolRunner({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    max_iterations: 5,
    thread: false,
    system:
      "你是一家银行的客服助手。只根据工具返回的数据回答，查不到就如实告诉用户，不要编造。始终用中文回答问题。" +
      // 第二版新增：遇到问题时主动给出下一步
      "用户遇到问题时，主动给出下一步：有对应的银行指引，就参照指引客观转述；没有对应的指引，或者你做不到，就建议联系客服。不要编造建议，也不要只问用户需不需要。" +
      // 第三版新增：给「主动」划出边界
      "金额只写数字，不加任何币种或单位。转述指引时，不加原文没有的话。",
    tools: [getTransactionStatus, getBankGuidance],
    messages: history,
  });

  let round = 0;
  let toolCalls = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  for await (const message of runner) {
    round++;
    inputTokens += message.usage.input_tokens;
    outputTokens += message.usage.output_tokens;
    console.log(`[第 ${round} 轮] stop_reason = ${message.stop_reason}`);
    for (const block of message.content) {
      if (block.type === "tool_use") {
        toolCalls++;
        console.log(
          `  → Claude 请求调用 ${block.name}(${JSON.stringify(block.input)})`,
        );
      }
    }
  }

  const finalMessage = await runner.done();
  // 用时和费用：每一轮的 token 已经在上面累加好了
  const seconds = (Date.now() - startedAt) / 1000;
  const cost =
    (inputTokens / 1_000_000) * INPUT_PRICE + (outputTokens / 1_000_000) * OUTPUT_PRICE;

  for (const block of finalMessage.content) {
    if (block.type === "text") console.log(`助手：${block.text}`);
  }

  const hitLimit = finalMessage.stop_reason === "tool_use";
  history = [...runner.params.messages];
  if (hitLimit) {
    const apology = "抱歉，这个问题暂时无法完成，请稍后再试或联系人工客服。";
    history.push({ role: "assistant", content: apology });
    console.log(`助手：${apology}`);
  }
  console.log(
    `停止原因：${hitLimit ? "达到最多轮数上限" : finalMessage.stop_reason}`,
  );
  console.log(
    `共 ${round} 轮请求，调用工具 ${toolCalls} 次，输入 ${inputTokens} token，输出 ${outputTokens} token，用时 ${seconds.toFixed(1)} 秒，费用 $${cost.toFixed(5)}`,
  );
  console.log(`[记忆] history 里现在有 ${history.length} 条消息`);
  for (const m of history) {
    const parts = Array.isArray(m.content)
      ? m.content.map((b) => b.type).join(" + ")
      : "text";
    console.log(`  ${m.role}: ${parts}`);
  }
}

rl.close();
