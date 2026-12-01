import type { IncomingMessage, ServerResponse } from 'node:http';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;
const MAX_BUCKETS = 10_000;

function firstHeader(value: string | string[] | undefined): string | undefined {
  const header = Array.isArray(value) ? value[0] : value;
  return header?.split(',')[0].trim();
}

function clientAddress(req: IncomingMessage): string {
  const headers = req.headers || {};
  return (
    firstHeader(headers['x-vercel-forwarded-for']) ||
    firstHeader(headers['x-real-ip']) ||
    firstHeader(headers['x-forwarded-for']) ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function applyRateLimit(
  req: IncomingMessage,
  res: ServerResponse,
  scope: 'api' | 'page',
): boolean {
  const limit = scope === 'api' ? 60 : 120;
  const now = Date.now();
  if (buckets.size >= MAX_BUCKETS) prune(now);

  const key = `${scope}:${clientAddress(req)}`;
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  res.setHeader('RateLimit-Policy', `${limit};w=60`);
  res.setHeader(
    'RateLimit',
    `limit=${limit}, remaining=${Math.max(0, limit - bucket.count)}, reset=${retryAfter}`,
  );
  if (bucket.count <= limit) return true;

  res.setHeader('Retry-After', String(retryAfter));
  res.setHeader('Cache-Control', 'private, no-store');
  return false;
}
