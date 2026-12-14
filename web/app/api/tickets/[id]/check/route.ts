import { readSession } from '@/lib/session';
import { checkTicket } from '@/lib/tickets';

// 核实一次：银行到底收到没有
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const result = await checkTicket(id, (await readSession()) ?? '');
  return result.ok
    ? Response.json({ ticket: result.ticket })
    : Response.json({ error: result.error }, { status: result.code });
}
