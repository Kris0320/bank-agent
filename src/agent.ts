// 终端版：在终端里和 agent 对话。核心逻辑在 web/lib/agent-core.ts，和网页共用一份
import { ProxyAgent, setGlobalDispatcher } from "undici";
import * as readline from "node:readline/promises";
import { runTurn, type AgentEvent, type History } from "../web/lib/agent-core";

const proxyUrl = process.env.PROXY_URL;
if (proxyUrl) {
  setGlobalDispatcher(new ProxyAgent(proxyUrl));
}

// 终端里没有确认卡片，所以只生成一个草稿编号；真正的确认流程在网页里
let ticketSeq = 0;
const prepareTicket = async () => ({
  ticketId: `TK-C${String(++ticketSeq).padStart(3, "0")}`,
});

// 把每一步打印出来。格式不要随便改：tests/run.ts 靠这些文字判断结果
function print(event: AgentEvent) {
  switch (event.type) {
    case "round":
      console.log(`[第 ${event.round} 轮] stop_reason = ${event.stopReason}`);
      break;
    case "tool_request":
      console.log(`  → Claude 请求调用 ${event.name}(${JSON.stringify(event.input)})`);
      break;
    case "tool_run":
      console.log(`  [工具] ${event.name}(${event.arg})`);
      break;
    case "duplicate":
      console.log(`  [重复] ${event.id} 这一轮已经查过，直接返回上次的结果`);
      break;
    case "blocked":
      console.log(`  [拦下] ${event.reason}`);
      break;
    case "ticket":
      console.log(`  [工单] 草稿 ${event.ticketId}（${event.transactionId}），没有发出，等用户确认`);
      break;
    case "guard":
      console.log(`  [安全提醒] 用户发来的内容像验证码，程序加上固定提醒`);
      break;
    case "card": {
      // 第五版：程序画的卡片，测试靠这一行判断卡片有没有出现
      const c = event.card;
      if (c.kind === "transaction")
        console.log(`  [卡片] 交易 ${c.id}：${c.status}，金额 ${c.amount ?? "空"}，${c.payee}，${c.date}`);
      else if (c.kind === "conflict")
        console.log(`  [卡片] 冲突 ${c.id}：核心系统 ${c.core.status} / 对账系统 ${c.recon.status}`);
      else if (c.kind === "guidance") console.log(`  [卡片] 指引 ${c.issue}：${c.text}`);
      else console.log(`  [卡片] 安全提醒：${c.text}`);
      break;
    }
    case "filled":
      console.log(`  [补上] 模型没有写回答，程序补上固定的一句`);
      break;
    case "answer":
      console.log(`助手：${event.text}`);
      break;
    case "stats":
      console.log(`停止原因：${event.hitLimit ? "达到最多轮数上限" : event.stopReason}`);
      console.log(
        `共 ${event.rounds} 轮请求，调用工具 ${event.toolCalls} 次，输入 ${event.inputTokens} token，输出 ${event.outputTokens} token，用时 ${event.seconds.toFixed(1)} 秒，费用 $${event.cost.toFixed(5)}`,
      );
      break;
  }
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let history: History = []; // 程序替 Claude 保管的对话记录

while (true) {
  const question = await rl.question("\n你：");
  if (question === "exit") break;
  const result = await runTurn({ history, question, prepareTicket, onEvent: print });
  history = result.history;
  console.log(`[记忆] history 里现在有 ${history.length} 条消息`);
  for (const m of history) {
    const parts = Array.isArray(m.content) ? m.content.map((b) => b.type).join(" + ") : "text";
    console.log(`  ${m.role}: ${parts}`);
  }
}

rl.close();
