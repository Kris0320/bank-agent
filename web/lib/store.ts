// 存储：线上用 Upstash Redis，本地和测试用内存。
// 为什么线上要 Redis：Vercel 上每个请求可能落在不同的服务器，内存里的工单、银行收件箱、
// 提问次数在服务器之间不共享。设置了 Upstash 的环境变量就自动用 Redis。
import { Redis } from '@upstash/redis';

export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  // 只在 key 不存在时写入；成功返回 true。用来做「只有一个请求能通过」的原子检查
  claim(key: string, ttlSeconds: number): Promise<boolean>;
  incr(key: string, ttlSeconds: number): Promise<number>;
  incrFloat(key: string, by: number, ttlSeconds: number): Promise<number>;
  // 一次追加多条，按给定的顺序（一条命令，保证线上 Redis 里的顺序）
  push(key: string, values: unknown[], ttlSeconds: number): Promise<void>;
  list<T>(key: string): Promise<T[]>;
}

// ---------- 内存版：本地开发和测试 ----------

type Entry = { value: unknown; expires: number };
const g = globalThis as unknown as { memoryStore?: Map<string, Entry> };
const mem = (g.memoryStore ??= new Map<string, Entry>());

function read(key: string) {
  const e = mem.get(key);
  if (!e) return undefined;
  if (e.expires < Date.now()) {
    mem.delete(key);
    return undefined;
  }
  return e.value;
}
const write = (key: string, value: unknown, ttl: number) =>
  mem.set(key, { value, expires: Date.now() + ttl * 1000 });

// 内存版的每个操作中间没有 await，本身就是原子的
const memoryStore: Store = {
  async get<T>(key: string) {
    const v = read(key);
    return v === undefined ? null : (structuredClone(v) as T);
  },
  async set(key, value, ttl) {
    write(key, structuredClone(value), ttl);
  },
  async del(key) {
    mem.delete(key);
  },
  async claim(key, ttl) {
    if (read(key) !== undefined) return false;
    write(key, 1, ttl);
    return true;
  },
  async incr(key, ttl) {
    const n = ((read(key) as number | undefined) ?? 0) + 1;
    write(key, n, ttl);
    return n;
  },
  async incrFloat(key, by, ttl) {
    const n = ((read(key) as number | undefined) ?? 0) + by;
    write(key, n, ttl);
    return n;
  },
  async push(key, values, ttl) {
    const items = ((read(key) as unknown[] | undefined) ?? []).concat(structuredClone(values));
    write(key, items, ttl);
  },
  async list<T>(key: string) {
    return structuredClone((read(key) as T[] | undefined) ?? []);
  },
};

// ---------- Redis 版：线上 ----------

function redisStore(redis: Redis): Store {
  return {
    async get<T>(key: string) {
      return (await redis.get<T>(key)) ?? null;
    },
    async set(key, value, ttl) {
      await redis.set(key, value, { ex: ttl });
    },
    async del(key) {
      await redis.del(key);
    },
    async claim(key, ttl) {
      return (await redis.set(key, 1, { nx: true, ex: ttl })) === 'OK';
    },
    async incr(key, ttl) {
      const [n] = await redis.multi().incr(key).expire(key, ttl).exec<[number, number]>();
      return n;
    },
    async incrFloat(key, by, ttl) {
      const [n] = await redis.multi().incrbyfloat(key, by).expire(key, ttl).exec<[number, number]>();
      return Number(n);
    },
    async push(key, values, ttl) {
      if (!values.length) return;
      await redis.multi().rpush(key, ...values).expire(key, ttl).exec();
    },
    async list<T>(key: string) {
      return redis.lrange<T>(key, 0, -1);
    },
  };
}

// 连接信息的变量名取决于在 Vercel 里连数据库时选的前缀（KV_、STORAGE_、UPSTASH_REDIS_ 等），
// 先认两个常见的名字，再找任何 ..._REST_URL / ..._REST_API_URL 和配对的 token（做法同 signal-app）
function redisEnv(): [string, string] | [undefined, undefined] {
  const env = process.env;
  for (const [u, t] of [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ])
    if (env[u] && env[t]) return [env[u]!, env[t]!];
  for (const name of Object.keys(env)) {
    const m = name.match(/^(.*)_REST_(API_)?URL$/);
    const token = m ? env[`${m[1]}_REST_${m[2] ?? ''}TOKEN`] : undefined;
    if (m && token && /^https:\/\//.test(env[name] ?? '')) return [env[name]!, token];
  }
  return [undefined, undefined];
}
const [url, token] = redisEnv();

export const usingRedis = Boolean(url && token);
export const store: Store = usingRedis ? redisStore(new Redis({ url: url!, token: token! })) : memoryStore;

export const DAY = 24 * 60 * 60;
