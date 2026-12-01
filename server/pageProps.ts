import type { GetServerSidePropsContext } from 'next';
import { loadItem, loadNews } from './hn';
import { responseError } from './errors';
import { applyRateLimit } from './rateLimit';
import { canonicalRequestPath, itemParams, newsParams } from './query';

export function pageProps(kind: 'news' | 'from' | 'item') {
  return async ({
    query,
    req,
    res,
    resolvedUrl,
  }: GetServerSidePropsContext) => {
    // HTML includes the user's display preferences; only the public API is cached.
    res.setHeader('Cache-Control', 'private, no-store');
    if (!applyRateLimit(req, res, 'page')) {
      res.statusCode = 429;
      return {
        props: {
          errorStatus: 429,
          errorMessage: 'Too many requests. Please try again.',
        },
      };
    }
    try {
      const params =
        kind === 'item'
          ? itemParams(query)
          : newsParams(query, kind === 'from');
      const canonical = canonicalRequestPath(resolvedUrl, params);
      if (canonical) {
        return {
          redirect: { destination: canonical, permanent: true },
        };
      }
      const data =
        kind === 'item'
          ? await loadItem(query)
          : await loadNews(query, kind === 'from');
      const cookies = Object.fromEntries(
        ['show_comments', 'show_byline', 'show_score'].map((name) => [
          name,
          req.cookies[name] === 'true',
        ]),
      );
      return { props: { data, cookies } };
    } catch (error) {
      const failure = responseError(error);
      res.statusCode = failure.status;
      return {
        props: { errorStatus: failure.status, errorMessage: failure.message },
      };
    }
  };
}
