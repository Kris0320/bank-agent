import { randomUUID } from 'node:crypto';
import { lookup, receive, timing, type Scenario } from './mock-bank';
import { DAY, store } from './store';

export type Status =
  | 'pending' // 待批准
  | 'rejected' // 已拒绝
  | 'submitting' // 正在提交
  | 'submitted' // 已提交
  | 'failed' // 错误：银行明确说没有成功
  | 'unconfirmed' // 未确认：没有回应，正在核实
  | 'needs_support'; // 核实到上限仍没有结果

export type TraceEvent = {
  who: '用户' | 'Agent' | '程序' | '银行系统';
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
};

// 发给网页的内容。sessionId 和 usedToken 不发
// attempts：提交给银行的次数，状态图靠它分清「核实收到」和「没收到、重提」两条路
export type TicketView = Pick<Ticket, 'id' | 'scenario' | 'status' | 'confirmToken' | 'attempts'> & {
  events: TraceEvent[];
};

export type Result =
  | { ok: true; ticket: TicketView }
  | { ok: false; code: 403 | 404 | 409; error: string };

export const MAX_CHECKS = 3;

// 存储：工单状态一个 key，步骤记录单独一个只追加的列表，这样并发的请求加记录时不会互相覆盖。
// 线上每个请求可能落在不同的服务器，所以「只能通过一次」靠存储的原子操作（claim），不靠内存
const K = {
  ticket: (id: string) => `ticket:${id}`,
  events: (id: string) => `ticket:${id}:events`,
  spent: (id: string, token: string) => `ticket:${id}:spent:${token}`, // 这个确认码已经被用掉（确认或拒绝）
  used: (id: string, token: string) => `ticket:${id}:used:${token}`, // 这个确认码被用来确认过，用来认出重复点击
  lock: (id: string) => `ticket:${id}:lock`, // 核实、重新查看时的锁
  owner: (owner: string) => `owner:${owner}`,
  seq: 'ticket:seq',
};

const load = (id: string) => store.get<Ticket>(K.ticket(id));
const save = (t: Ticket) => store.set(K.ticket(t.id), t, DAY);
// 一次写入，顺序不乱（原来并行写多条，线上 Redis 里顺序会被打乱）
const log = (id: string, ...events: TraceEvent[]) => store.push(K.events(id), events, DAY);

async function view(t: Ticket): Promise<TicketView> {
  return {
    id: t.id,
    scenario: t.scenario,
    status: t.status,
    confirmToken: t.confirmToken,
    attempts: t.attempts,
    events: await store.list<TraceEvent>(K.events(t.id)),
  };
}

// 两个演示各存一张工单：对话里 agent 准备的放在 live，故障场景的放在 scenario，互不覆盖
export type Lane = 'live' | 'scenario';
const owner = (sessionId: string, lane: Lane) => (lane === 'live' ? `${sessionId}:live` : sessionId);

// 编号对不上，或者不是这个浏览器的工单，都当作不存在，不透露更多信息
async function find(id: string, sessionId: string) {
  if (!sessionId || !/^TK-\d{4,}$/.test(id)) return undefined;
  const t = await load(id);
  if (!t) return undefined;
  return t.sessionId === owner(sessionId, 'scenario') || t.sessionId === owner(sessionId, 'live')
    ? t
    : undefined;
}
const notFound: Result = { ok: false, code: 404, error: '找不到这张工单' };

// agent 可以读信息和准备工单；不能冻结、转账，因为它没有相关工具；也不能自己提交工单，因为它拿不到确认码
function scriptedAgentEvents(): TraceEvent[] {
  return [
    { who: '用户', text: 'T4000 是什么情况？' },
    { who: 'Agent', text: '请求调用 get_transaction_status(T4000)' },
    { who: '程序', text: '返回：两个系统的记录冲突，一边已完成，一边处理中' },
    { who: 'Agent', text: '请求调用 prepare_support_ticket(T4000)' },
  ];
}

// 准备工单草稿；可以自动执行，因为还没有发给银行，用户不想要可以不用管
// live：由真实对话里的 agent 准备。这时前面的步骤已经显示在后台面板里，不再加写好的模拟步骤
export async function prepareSupportTicket(
  sessionId: string,
  scenario: Scenario,
  { live = false }: { live?: boolean } = {},
): Promise<TicketView> {
  // 每个浏览器、每个演示只保留最新的一张工单
  const who = owner(sessionId, live ? 'live' : 'scenario');
  const old = await store.get<string>(K.owner(who));
  if (old) await Promise.all([store.del(K.ticket(old)), store.del(K.events(old))]);

  const seq = await store.incr(K.seq, 30 * DAY);
  const id = `TK-${String(seq).padStart(4, '0')}`;
  const ticket: Ticket = {
    id,
    sessionId: who,
    scenario,
    status: 'pending',
    confirmToken: randomUUID(),
    usedToken: null,
    attempts: 0,
    checks: 0,
  };
  await save(ticket);
  await store.set(K.owner(who), id, DAY);
  await log(
    id,
    ...(live ? [] : scriptedAgentEvents()),
    { who: '程序', text: `生成工单草稿 ${id}，没有发给银行，等用户确认` },
  );
  return view(ticket);
}

export async function getCurrentTicket(
  sessionId: string,
  lane: Lane = 'scenario',
): Promise<TicketView | null> {
  const id = await store.get<string>(K.owner(owner(sessionId, lane)));
  const t = id ? await load(id) : null;
  return t ? view(t) : null;
}

export type Action = 'confirm' | 'reject' | 'reopen';

// submit_support_ticket 的入口：所有提交都必须先过这里的检查
export async function decide(
  id: string,
  sessionId: string,
  action: Action,
  token: unknown,
): Promise<Result> {
  const t = await find(id, sessionId);
  if (!t) return notFound;

  if (action === 'reopen') {
    if (t.status !== 'rejected')
      return { ok: false, code: 409, error: '只有已拒绝的工单可以重新查看' };
    if (!(await store.claim(K.lock(id), 10))) return { ok: true, ticket: await view(t) };
    try {
      t.status = 'pending';
      t.confirmToken = randomUUID(); // 重新查看不等于同意，要用新的确认码再确认一次
      await save(t);
      await log(id, { who: '用户', text: '重新查看工单' });
    } finally {
      await store.del(K.lock(id));
    }
    return { ok: true, ticket: await view(t) };
  }

  const duplicate = async () => {
    await log(id, { who: '程序', text: `收到重复的确认，${id} 只提交一次，这次忽略`, blocked: true });
    return { ok: true as const, ticket: await view((await load(id)) ?? t) };
  };

  // 确认码用过一次就记下来。同一个确认码第二次出现：是重复点击，不再提交，只返回当前状态
  if (typeof token === 'string' && token !== t.confirmToken) {
    if (action === 'confirm' && (await store.get(K.used(id, token))) !== null) return duplicate();
  }

  if (!t.confirmToken || token !== t.confirmToken) {
    await log(id, { who: '程序', text: '有请求想提交或拒绝工单，但没有有效的确认码', blocked: true });
    return { ok: false, code: 403, error: '没有用户确认，不能执行' };
  }

  // 原子地占用这个确认码：两个请求同时到达，也只有一个能占到
  if (!(await store.claim(K.spent(id, token), DAY))) {
    const confirmedBefore = (await store.get(K.used(id, token))) !== null;
    if (action === 'confirm' && confirmedBefore) return duplicate();
    return { ok: false, code: 409, error: '这个确认码已经用过了' };
  }

  if (action === 'reject') {
    if (t.status !== 'pending')
      return { ok: false, code: 409, error: '这张工单现在不能拒绝' };
    t.confirmToken = null;
    t.status = 'rejected';
    await save(t);
    await log(
      id,
      { who: '用户', text: '点了「不提交」' },
      { who: '程序', text: '确认码作废，没有发给银行' },
    );
    return { ok: true, ticket: await view(t) };
  }

  await store.set(K.used(id, token), 1, DAY);
  t.usedToken = t.confirmToken;
  t.confirmToken = null;
  t.status = 'submitting';
  await save(t);
  await log(
    id,
    { who: '用户', text: t.attempts ? '点了「重新提交」' : '点了「确认提交」' },
    { who: '程序', text: '确认码有效，放行' },
  );
  await submitSupportTicket(t);
  return { ok: true, ticket: await view(t) };
}

// 不导出：外面不能跳过 decide() 直接调用
async function submitSupportTicket(t: Ticket) {
  t.attempts++;
  await save(t);
  await log(t.id, { who: '程序', text: `用编号 ${t.id} 提交给银行（第 ${t.attempts} 次）` });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timing.timeoutMs);
  });
  const reply = await Promise.race([receive(t.id, t.scenario, t.attempts), timeout]);
  clearTimeout(timer);

  if (reply === 'accepted') {
    t.status = 'submitted';
    await log(t.id, { who: '银行系统', text: '已收到工单' });
  } else if (reply === 'rejected') {
    t.status = 'failed';
    t.confirmToken = randomUUID(); // 重新提交也要用户再点一次
    await log(t.id, { who: '银行系统', text: '明确回复：没有受理' });
  } else {
    t.status = 'unconfirmed';
    await log(t.id, { who: '程序', text: '没有等到回应。不能当作失败，先核实' });
  }
  await save(t);
}

// 未确认时核实一次。最多查 MAX_CHECKS 次，最多自动重新提交一次
export async function checkTicket(id: string, sessionId: string): Promise<Result> {
  const t = await find(id, sessionId);
  if (!t) return notFound;
  if (t.status !== 'unconfirmed') return { ok: true, ticket: await view(t) };
  // 同一时间只核实一次（原来的 checking 标记，现在放在共用存储里）
  if (!(await store.claim(K.lock(id), 30))) return { ok: true, ticket: await view(t) };

  try {
    t.checks++;
    await save(t);
    const answer = await lookup(t.id, t.scenario);
    const prefix = `核实第 ${t.checks} 次：`;

    if (answer === 'received') {
      t.status = 'submitted';
      await log(id, { who: '银行系统', text: `${prefix}已经收到 ${t.id}` });
    } else if (answer === 'not_received' && t.attempts < 2) {
      await log(
        id,
        { who: '银行系统', text: `${prefix}没有收到 ${t.id}` },
        { who: '程序', text: '结果明确，可以用同一个编号重新提交一次' },
      );
      await submitSupportTicket(t);
      if (t.status === 'unconfirmed') await giveUp(t);
    } else {
      await log(id, { who: '银行系统', text: `${prefix}没有结果` });
      if (answer === 'not_received' || t.checks >= MAX_CHECKS) await giveUp(t);
    }
    await save(t);
  } finally {
    await store.del(K.lock(id));
  }
  return { ok: true, ticket: await view(t) };
}

async function giveUp(t: Ticket) {
  t.status = 'needs_support';
  await log(t.id, { who: '程序', text: '不再自动重试，请用户带工单编号联系客服' });
}
