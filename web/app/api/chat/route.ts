import { runTurn, type AgentEvent, type History } from '@/lib/agent-core';
import {
  MAX_QUESTION_CHARS,
  recordSpend,
  remainingQuestions,
  takeQuestion,
} from '@/lib/limits';
import { ensureSession, readSession } from '@/lib/session';
import { prepareSupportTicket, type TicketView } from '@/lib/tickets';
import { replayTurn } from '@/lib/replay';

// 一个问题最多 5 轮，一般 3–8 秒；留足余量
export const maxDuration = 60;

// 发给网页的每一行：agent 的每一步，加上工单卡片和结束信号
export type ChatLine =
  | AgentEvent
  | { type: 'ticket_view'; ticket: TicketView }
  | { type: 'done'; history: History; remaining: number; replay: boolean }
  | { type: 'error'; message: string };

const MAX_HISTORY_MESSAGES = 40;
const MAX_HISTORY_BYTES = 80_000;

// 打开页面时，告诉网页还能问几次
export async function GET() {
  // replay 让页面一打开就知道是不是本地回放，提示文字不会先写成「真实调用」
  const replay = !process.env.ANTHROPIC_API_KEY && process.env.NODE_ENV !== 'production';
  return Response.json({ remaining: await remainingQuestions(await readSession()), replay });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question) return Response.json({ error: '请输入问题' }, { status: 400 });
  if (question.length > MAX_QUESTION_CHARS)
    return Response.json({ error: `问题太长了，请控制在 ${MAX_QUESTION_CHARS} 字以内` }, { status: 400 });

  // 对话记录由网页保管、每次带上来。只接受合理的大小和格式
  const history: History = Array.isArray(body?.history) ? body.history : [];
  if (
    history.length > MAX_HISTORY_MESSAGES ||
    JSON.stringify(history).length > MAX_HISTORY_BYTES ||
    !history.every((m) => m && (m.role === 'user' || m.role === 'assistant'))
  )
    return Response.json({ error: '对话太长了，请点「重新开始」' }, { status: 400 });

  const session = await ensureSession();
  // 本地没有密钥时，用第五版测试里录到的真实回答回放，不调用模型，也不占次数
  const replay = !process.env.ANTHROPIC_API_KEY && process.env.NODE_ENV !== 'production';
  let remaining = await remainingQuestions(session);
  if (!replay) {
    const limit = await takeQuestion(session);
    if (!limit.ok)
      return Response.json(
        {
          error:
            limit.reason === 'visitor'
              ? '这个演示每位访客最多问 10 句，已经用完了。可以看 GitHub 上的测试记录。'
              : '今天的演示额度已经用完，明天再来试试。可以先看 GitHub 上的测试记录。',
        },
        { status: 429 },
      );
    remaining = limit.remaining;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (line: ChatLine) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      const prepareTicket = async () => {
        const ticket = await prepareSupportTicket(session, 'success', { live: true });
        send({ type: 'ticket_view', ticket });
        return { ticketId: ticket.id };
      };
      // 线上的函数回应结束后可能马上被停掉，所以费用记下来，回答完再一起写进存储（await）
      let cost = 0;
      const onEvent = (event: AgentEvent) => {
        send(event);
        if (event.type === 'stats') cost += event.cost;
      };
      try {
        const result = replay
          ? await replayTurn({ history, question, prepareTicket, onEvent })
          : await runTurn({ history, question, prepareTicket, onEvent });
        send({ type: 'done', history: result.history, remaining, replay });
      } catch (error) {
        console.error(error);
        send({ type: 'error', message: '这次没有完成，可能是网络或模型服务暂时有问题，请稍后再试。' });
      } finally {
        if (!replay && cost > 0) await recordSpend(cost).catch(console.error); // 回放不花钱，不计
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
