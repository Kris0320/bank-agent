import { isScenario } from '@/lib/mock-bank';
import { ensureSession, readSession } from '@/lib/session';
import { getCurrentTicket, prepareSupportTicket } from '@/lib/tickets';

// 刷新页面后，取回当前工单
export async function GET(request: Request) {
  const session = await readSession();
  const lane = new URL(request.url).searchParams.get('lane') === 'live' ? 'live' : 'scenario';
  return Response.json({ ticket: session ? await getCurrentTicket(session, lane) : null });
}

// 准备工单草稿
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isScenario(body?.scenario))
    return Response.json({ error: '不认识的演示设置' }, { status: 400 });
  const session = await ensureSession();
  return Response.json({ ticket: await prepareSupportTicket(session, body.scenario) });
}
