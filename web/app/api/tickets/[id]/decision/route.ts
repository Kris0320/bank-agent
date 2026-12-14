import { readSession } from '@/lib/session';
import { decide, type Action } from '@/lib/tickets';

const ACTIONS: Action[] = ['confirm', 'reject', 'reopen'];

// 接口要自己检查一遍，因为别人可能跳过网页直接向接口发请求，所以要核对工单编号、确认码和工单状态
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!ACTIONS.includes(body?.action))
    return Response.json({ error: '不认识的操作' }, { status: 400 });

  const result = await decide(
    id,
    (await readSession()) ?? '',
    body.action,
    body.confirmToken,
  );
  return result.ok
    ? Response.json({ ticket: result.ticket })
    : Response.json({ error: result.error }, { status: result.code });
}
