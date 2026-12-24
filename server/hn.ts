import { attr, find, html, nextElement, parse, remove, text } from './dom';
import endpoints from './endpoints';
import { hnText } from '../utils/hnFetch';
import { cleanContent, safeLink } from './content';
import { HttpError } from './errors';
import { itemParams, newsParams, type Query } from './query';
import type { Comment, NewsData, ItemData } from '../types/postTypes';

export async function loadItem(query: Query): Promise<ItemData> {
  const params = itemParams(query);
  const id = params.get('id')!;
  const data = await hnText(`${endpoints.COMMENTS}?${params}`);
  const doc = parse(data);
  const $ = (query: string) => find(query, doc);
  const title = text($('.title span.titleline'));
  const link = safeLink(attr($('.title span.titleline a'), 'href'));
  if (!$('table.fatitem').length) throw new HttpError(404, 'Item not found.');
  const host = text($('span.sitestr'));
  const score = Number(
    text($('.subtext span.subline span.score')).replace(/[^0-9]+/g, ''),
  );
  const byline =
    text($('.subtext a.hnuser')) ||
    text($('table.fatitem span.comhead a.hnuser'));
  const age =
    text($('.subtext span.age a')) ||
    text($('table.fatitem span.comhead span.age'));

  // first option is for Ask HN / similar posts, second is for comment chains
  const postBody =
    cleanContent(html($('div.toptext'))) ||
    // htmlparser2 adds no implied tbody, unlike the HTML5 parser cheerio used.
    cleanContent(html($('table.fatitem tr.athing .commtext')));

  const comments: Comment[] = [];
  $('tr.comtr').forEach((comment, i) => {
    const commentId = comment.attribs.id || '';
    const username = text(find('.comhead > a.hnuser', comment));
    const age = text(find('.comhead > span.age', comment));
    remove(find('div.reply', comment)); // remove comment reply link
    const rawComment =
      html(find('.comment > .commtext', comment)) || '[flagged]';
    const body = cleanContent(rawComment);
    const level = Math.min(
      100,
      Math.max(0, Number(attr(find('td.ind', comment), 'indent')) || 0),
    );

    comments.push({
      position: i,
      id: commentId,
      username,
      age,
      body,
      level,
    });
  });

  return {
    id,
    title,
    host,
    link,
    score,
    byline,
    age,
    postBody,
    commentCount: comments.length,
    comments,
  };
}

export async function loadNews(
  query: Query,
  requireSite = false,
): Promise<NewsData> {
  const params = newsParams(query, requireSite);
  const from = requireSite;
  const endpoint = from ? endpoints.FROM : endpoints.NEWS;
  const data = await hnText(`${endpoint}?${params}`);
  const doc = parse(data);
  const $ = (query: string) => find(query, doc);
  if (!$('#hnmain').length)
    throw new HttpError(502, 'Invalid response from Hacker News.');

  const items = $('tr.athing').flatMap((row) => {
    const link = find('span.titleline a', row).slice(0, 1);
    const id = Number(row.attribs.id);
    if (!link.length || !Number.isSafeInteger(id) || id <= 0) return [];
    // Metadata belongs to the next row, even when a job has no score or author.
    const next = nextElement(row);
    const info = next ? find('td.subtext', next) : [];
    const lastLink = text(find('a[href^="item"]', info).slice(-1));
    return [
      {
        id,
        href: safeLink(attr(link, 'href')),
        host: text(find('span.sitestr', row)) || endpoints.HOME,
        text: text(link),
        age: text(find('span.age', info)),
        score: Number(text(find('span.score', info)).replace(/[^0-9]+/g, '')),
        comments: /comments?|discuss/.test(lastLink)
          ? Number(lastLink.replace(/[^0-9]+/g, ''))
          : 0,
        user: text(find('a.hnuser', info)),
      },
    ];
  });

  let more: string | false = false;
  const moreLink = attr($('a.morelink'), 'href');
  if (moreLink) {
    const url = new URL(moreLink, endpoint);
    if (
      url.origin === endpoints.HOME &&
      url.pathname === (from ? '/from' : '/news')
    ) {
      try {
        const nextQuery: Query = {};
        for (const [name, value] of url.searchParams) {
          const previousValue = nextQuery[name];
          nextQuery[name] = previousValue
            ? Array.isArray(previousValue)
              ? [...previousValue, value]
              : [previousValue, value]
            : value;
        }
        const nextParams = newsParams(nextQuery, from);
        more = `${url.pathname}${nextParams.size ? `?${nextParams}` : ''}`;
      } catch {
        more = false;
      }
    }
  }
  // Domain feeds paginate with a forward-only cursor, not a page number.
  const page = from ? 1 : Number(params.get('p') || 1);
  // A next cursor cannot be used to navigate backwards. Rebuild from the page
  // number and domain so the last page works without relying on a more link.
  const previousParams = new URLSearchParams();
  if (from) previousParams.set('site', params.get('site')!);
  if (page > 2) previousParams.set('p', String(page - 1));
  const previous = from
    ? `/from?${previousParams}`
    : page > 2
      ? `/news?${previousParams}`
      : '/';
  return { items, more, previous, page, start: (page - 1) * 30 + 1, from };
}
