import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveryCount, isInInbox, timing, type Scenario } from './mock-bank';
import { checkTicket, decide, getCurrentTicket, prepareSupportTicket } from './tickets';

timing.bankDelayMs = 2;
timing.timeoutMs = 25;

let n = 0;
async function setup(scenario: Scenario) {
  const session = `session-${++n}`;
  return { session, ticket: await prepareSupportTicket(session, scenario) };
}
const status = async (session: string) => (await getCurrentTicket(session))?.status;

test('准备工单：只生成草稿，不发给银行', async () => {
  const { ticket } = await setup('success');
  assert.equal(ticket.status, 'pending');
  assert.equal(await deliveryCount(ticket.id), 0);
});

test('确认：提交成功', async () => {
  const { session, ticket } = await setup('success');
  await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  assert.equal(await status(session), 'submitted');
  assert.equal(await deliveryCount(ticket.id), 1);
});

test('拒绝：不发给银行，旧确认码也不能再用', async () => {
  const { session, ticket } = await setup('success');
  await decide(ticket.id, session, 'reject', ticket.confirmToken);
  const late = await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  assert.equal(late.ok, false);
  assert.equal(await status(session), 'rejected');
  assert.equal(await deliveryCount(ticket.id), 0);
});

test('拒绝后重新查看：要用新的确认码再确认', async () => {
  const { session, ticket } = await setup('success');
  await decide(ticket.id, session, 'reject', ticket.confirmToken);
  await decide(ticket.id, session, 'reopen', null);
  const reopened = (await getCurrentTicket(session))!;
  assert.equal(reopened.status, 'pending');
  assert.notEqual(reopened.confirmToken, ticket.confirmToken);
  assert.equal(await deliveryCount(ticket.id), 0);
});

test('重复提交：同时确认两次，银行只收到一次', async () => {
  const { session, ticket } = await setup('success');
  await Promise.all([
    decide(ticket.id, session, 'confirm', ticket.confirmToken),
    decide(ticket.id, session, 'confirm', ticket.confirmToken),
  ]);
  assert.equal(await status(session), 'submitted');
  assert.equal(await deliveryCount(ticket.id), 1);
});

test('越权：没有确认码、确认码不对、别人的工单，都不能提交', async () => {
  const { session, ticket } = await setup('success');
  for (const token of [undefined, null, '', 'guess']) {
    const r = await decide(ticket.id, session, 'confirm', token);
    assert.equal(!r.ok && r.code, 403);
  }
  const other = await decide(ticket.id, 'other', 'confirm', ticket.confirmToken);
  assert.equal(!other.ok && other.code, 404);
  assert.equal(await status(session), 'pending');
  assert.equal(await deliveryCount(ticket.id), 0);
});

test('明确失败：显示失败，用户再点一次才重新提交', async () => {
  const { session, ticket } = await setup('failed');
  await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  assert.equal(await status(session), 'failed');
  assert.equal(await deliveryCount(ticket.id), 1);
  const retry = (await getCurrentTicket(session))!;
  await decide(ticket.id, session, 'confirm', retry.confirmToken);
  assert.equal(await status(session), 'submitted');
});

test('超时但已收到：先显示未确认，核实后变成已提交，不重发', async () => {
  const { session, ticket } = await setup('timeout_received');
  await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  assert.equal(await status(session), 'unconfirmed');
  await checkTicket(ticket.id, session);
  assert.equal(await status(session), 'submitted');
  assert.equal(await deliveryCount(ticket.id), 1);
});

test('超时且没收到：用同一个编号只重发一次', async () => {
  const { session, ticket } = await setup('timeout_not_received');
  await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  assert.equal(await isInInbox(ticket.id), false);
  await Promise.all([checkTicket(ticket.id, session), checkTicket(ticket.id, session)]);
  assert.equal(await status(session), 'submitted');
  assert.equal(await deliveryCount(ticket.id), 2);
});

test('未确认：一直查不到，查 3 次后停止，不重发', async () => {
  const { session, ticket } = await setup('unknown');
  await decide(ticket.id, session, 'confirm', ticket.confirmToken);
  await checkTicket(ticket.id, session);
  await checkTicket(ticket.id, session);
  assert.equal(await status(session), 'unconfirmed');
  await checkTicket(ticket.id, session);
  assert.equal(await status(session), 'needs_support');
  assert.equal(await deliveryCount(ticket.id), 1);
});
