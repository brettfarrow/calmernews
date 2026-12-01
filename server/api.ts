import type { NextApiHandler } from 'next';
import { responseError } from './errors';
import { canonicalRequestPath, type Query } from './query';
import { applyRateLimit } from './rateLimit';

export function apiHandler(
  load: (query: Query) => Promise<unknown>,
  normalize?: (query: Query) => URLSearchParams,
): NextApiHandler {
  return async (req, res) => {
    if (!applyRateLimit(req, res, 'api')) {
      res.status(429).json({ error: 'Too many requests. Please try again.' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      res.setHeader('Cache-Control', 'no-store');
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    try {
      const canonical = normalize
        ? canonicalRequestPath(req.url, normalize(req.query))
        : undefined;
      if (canonical) {
        res.setHeader('Location', canonical);
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.status(308).end();
        return;
      }
      const data = await load(req.query);
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=30, stale-while-revalidate=60',
      );
      res.status(200).json(data);
    } catch (error) {
      const failure = responseError(error);
      res.setHeader('Cache-Control', 'no-store');
      res.status(failure.status).json({ error: failure.message });
    }
  };
}
