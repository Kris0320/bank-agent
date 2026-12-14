import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';

const NAME = 'demo_session';

export async function readSession() {
  return (await cookies()).get(NAME)?.value ?? null;
}

// httpOnly：网页里的脚本读不到。sameSite=strict：别的网站不能借用它发请求
export async function ensureSession() {
  const existing = await readSession();
  if (existing) return existing;
  const id = randomUUID();
  (await cookies()).set(NAME, id, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
  return id;
}
