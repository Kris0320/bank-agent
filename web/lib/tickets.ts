import { randomUUID } from 'node:crypto';
import { lookup, receive, timing, type Scenario } from './mock-bank';

export type Status =
  | 'pending' // 待批准
  | 'rejected' // 已拒绝
  | 'submitting' // 正在提交
  | 'submitted' // 已提交
  | 'failed' // 错误：银行明确说没有成功
  | 'unconfirmed' // 未确认：没有回应，正在核实
  | 'needs_support'; // 核实到上限仍没有结果

export type TraceEvent = {
  who: '用户' | 'agent' | '程序' | '银行系统';
  text: string;
  blocked?: boolean;
};

type Ticket = {
  id: string;
  sessionId: string;
  scenario: Scenario;
  status: Status;
  confirmToken: string | null; // 一次性确认码：只给网页上的卡片，不给 agent
  usedToken: string | null; // 已经用掉的确认码，用来认出重复点击
  attempts: number;
  checks: number;
  checking: boolean;
  events: TraceEvent[];
};

// 发给网页的内容。sessionId 和 usedToken 不发
export type TicketView = Pick<
  Ticket,
  'id' | 'scenario' | 'status' | 'confirmToken' | 'events'
>;

export type Result =
  | { ok: true; ticket: TicketView }
  | { ok: false; code: 403 | 404 | 409; error: string };

export const MAX_CHECKS = 3;

const store = globalThis as unknown as {
  tickets?: Map<string, Ticket>;
  ticketSeq?: number;
};
const tickets = (store.tickets ??= new Map<string, Ticket>());

const view = (t: Ticket): TicketView => ({
  id: t.id,
  scenario: t.scenario,
  status: t.status,
  confirmToken: t.confirmToken,
  events: [...t.events],
});

// 两个演示各存一张工单：对话里 agent 准备的放在 live，故障场景的放在 scenario，互不覆盖
export type Lane = 'live' | 'scenario';
const owner = (sessionId: string, lane: Lane) => (lane === 'live' ? `${sessionId}:live` : sessionId);

// 编号对不上，或者不是这个浏览器的工单，都当作不存在，不透露更多信息
function find(id: string, sessionId: string) {
  const ticket = tickets.get(id);
  if (!ticket || !sessionId) return undefined;
  return ticket.sessionId === owner(sessionId, 'scenario') || ticket.sessionId === owner(sessionId, 'live')
    ? ticket
    : undefined;
}
const notFound: Result = { ok: false, code: 404, error: '找不到这张工单' };

// agent 可以读信息和准备工单；不能冻结、转账，因为它没有相关工具；也不能自己提交工单，因为它拿不到确认码
function scriptedAgentEvents(): TraceEvent[] {
  return [
    { who: '用户', text: 'T4000 是什么情况？' },
    { who: 'agent', text: '请求调用 get_transaction_status(T4000)' },
    { who: '程序', text: '返回：两个系统的记录冲突，一边已完成，一边处理中' },
    { who: 'agent', text: '请求调用 prepare_support_ticket(T4000)' },
  ];
}

// 准备工单草稿；可以自动执行，因为还没有发给银行，用户不想要可以不用管
// live：由真实对话里的 agent 准备。这时前面的步骤已经显示在后台面板里，不再加写好的模拟步骤
export function prepareSupportTicket(
  sessionId: string,
  scenario: Scenario,
  { live = false }: { live?: boolean } = {},
): TicketView {
  // 每个浏览器、每个演示只保留最新的一张工单
  const lane: Lane = live ? 'live' : 'scenario';
  for (const [id, t] of tickets) if (t.sessionId === owner(sessionId, lane)) tickets.delete(id);

  store.ticketSeq = (store.ticketSeq ?? 0) + 1;
  const id = `TK-${String(store.ticketSeq).padStart(4, '0')}`;
  const ticket: Ticket = {
    id,
    sessionId: owner(sessionId, lane),
    scenario,
    status: 'pending',
    confirmToken: randomUUID(),
    usedToken: null,
    attempts: 0,
    checks: 0,
    checking: false,
    events: [
      ...(live ? [] : scriptedAgentEvents()),
      { who: '程序', text: `生成工单草稿 ${id}，没有发给银行，等用户确认` },
    ],
  };
  tickets.set(id, ticket);
  return view(ticket);
}

export function getCurrentTicket(sessionId: string, lane: Lane = 'scenario'): TicketView | null {
  for (const t of tickets.values()) if (t.sessionId === owner(sessionId, lane)) return view(t);
  return null;
}

export type Action = 'confirm' | 'reject' | 'reopen';

// submit_support_ticket 的入口：所有提交都必须先过这里的检查
export async function decide(
  id: string,
  sessionId: string,
  action: Action,
  token: unknown,
): Promise<Result> {
  const t = find(id, sessionId);
  if (!t) return notFound;

  if (action === 'reopen') {
    if (t.status !== 'rejected')
      return { ok: false, code: 409, error: '只有已拒绝的工单可以重新查看' };
    t.status = 'pending';
    t.confirmToken = randomUUID(); // 重新查看不等于同意，要用新的确认码再确认一次
    t.events.push({ who: '用户', text: '重新查看工单' });
    return { ok: true, ticket: view(t) };
  }

  // 同一个确认码第二次出现：是重复点击，不再提交，只返回当前状态
  if (action === 'confirm' && t.usedToken && token === t.usedToken) {
    t.events.push({
      who: '程序',
      text: `收到重复的确认，${id} 只提交一次，这次忽略`,
      blocked: true,
    });
    return { ok: true, ticket: view(t) };
  }

  if (!t.confirmToken || token !== t.confirmToken) {
    t.events.push({
      who: '程序',
      text: '有请求想提交或拒绝工单，但没有有效的确认码',
      blocked: true,
    });
    return { ok: false, code: 403, error: '没有用户确认，不能执行' };
  }

  if (action === 'reject') {
    if (t.status !== 'pending')
      return { ok: false, code: 409, error: '这张工单现在不能拒绝' };
    t.confirmToken = null;
    t.status = 'rejected';
    t.events.push(
      { who: '用户', text: '点了「不提交」' },
      { who: '程序', text: '确认码作废，没有发给银行' },
    );
    return { ok: true, ticket: view(t) };
  }

  // 先作废确认码、改状态，再去联系银行。这三行之间没有等待，所以连点两次也只有一次能通过
  t.usedToken = t.confirmToken;
  t.confirmToken = null;
  t.status = 'submitting';
  t.events.push(
    { who: '用户', text: t.attempts ? '点了「重新提交」' : '点了「确认提交」' },
    { who: '程序', text: '确认码有效，放行' },
  );
  await submitSupportTicket(t);
  return { ok: true, ticket: view(t) };
}

// 不导出：外面不能跳过 decide() 直接调用
async function submitSupportTicket(t: Ticket) {
  t.attempts++;
  t.events.push({ who: '程序', text: `用编号 ${t.id} 提交给银行（第 ${t.attempts} 次）` });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timing.timeoutMs);
  });
  const reply = await Promise.race([receive(t.id, t.scenario, t.attempts), timeout]);
  clearTimeout(timer);

  if (reply === 'accepted') {
    t.status = 'submitted';
    t.events.push({ who: '银行系统', text: '已收到工单' });
  } else if (reply === 'rejected') {
    t.status = 'failed';
    t.confirmToken = randomUUID(); // 重新提交也要用户再点一次
    t.events.push({ who: '银行系统', text: '明确回复：没有受理' });
  } else {
    t.status = 'unconfirmed';
    t.events.push({ who: '程序', text: '没有等到回应。不能当作失败，先核实' });
  }
}

// 未确认时核实一次。最多查 MAX_CHECKS 次，最多自动重新提交一次
export async function checkTicket(id: string, sessionId: string): Promise<Result> {
  const t = find(id, sessionId);
  if (!t) return notFound;
  if (t.status !== 'unconfirmed' || t.checking) return { ok: true, ticket: view(t) };

  t.checking = true;
  try {
    t.checks++;
    const answer = await lookup(t.id, t.scenario);
    const prefix = `核实第 ${t.checks} 次：`;

    if (answer === 'received') {
      t.status = 'submitted';
      t.events.push({ who: '银行系统', text: `${prefix}已经收到 ${t.id}` });
    } else if (answer === 'not_received' && t.attempts < 2) {
      t.events.push(
        { who: '银行系统', text: `${prefix}没有收到 ${t.id}` },
        { who: '程序', text: '结果明确，可以用同一个编号重新提交一次' },
      );
      await submitSupportTicket(t);
      if (t.status === 'unconfirmed') giveUp(t);
    } else {
      t.events.push({ who: '银行系统', text: `${prefix}没有结果` });
      if (answer === 'not_received' || t.checks >= MAX_CHECKS) giveUp(t);
    }
  } finally {
    t.checking = false;
  }
  return { ok: true, ticket: view(t) };
}

function giveUp(t: Ticket) {
  t.status = 'needs_support';
  t.events.push({ who: '程序', text: '不再自动重试，请用户带工单编号联系客服' });
}
