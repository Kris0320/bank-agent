import { isScenario } from '@/lib/mock-bank';
import { ensureSession, readSession } from '@/lib/session';
import { getCurrentTicket, prepareSupportTicket } from '@/lib/tickets';

// 刷新页面后，取回当前工单
export async function GET() {
  const session = await readSession();
  return Response.json({ ticket: session ? getCurrentTicket(session) : null });
}

// 准备工单草稿
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isScenario(body?.scenario))
    return Response.json({ error: '不认识的演示设置' }, { status: 400 });
  const session = await ensureSession();
  return Response.json({ ticket: prepareSupportTicket(session, body.scenario) });
}
