import { HttpError } from './errors';

export type Query = Record<string, string | string[] | undefined>;

export function assertQueryKeys(query: Query, allowed: string[]): void {
  const allowedNames = new Set(allowed);
  const unknown = Object.keys(query).find((name) => !allowedNames.has(name));
  if (unknown) throw new HttpError(400, `Invalid ${unknown} parameter.`);
}

export function scalar(query: Query, name: string): string | undefined {
  const value = query[name];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value || value.length > 253) {
    throw new HttpError(400, `Invalid ${name} parameter.`);
  }
  return value;
}

export function positiveInteger(
  query: Query,
  name: string,
): string | undefined {
  const value = scalar(query, name);
  if (
    value !== undefined &&
    (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
  ) {
    throw new HttpError(400, `Invalid ${name} parameter.`);
  }
  return value;
}

export function itemParams(query: Query): URLSearchParams {
  assertQueryKeys(query, ['id']);
  const id = positiveInteger(query, 'id');
  if (!id) throw new HttpError(400, 'Missing id parameter.');
  return new URLSearchParams({ id });
}

export function newsParams(query: Query, requireSite = false) {
  assertQueryKeys(
    query,
    requireSite ? ['p', 'n', 'next', 'site', 'kind'] : ['p', 'n', 'next'],
  );
  const params = new URLSearchParams();
  for (const name of ['p', 'n', 'next']) {
    const value = positiveInteger(query, name);
    if (value) params.set(name, value);
  }
  const site = requireSite ? scalar(query, 'site') : undefined;
  if (requireSite && !site) throw new HttpError(400, 'Missing site parameter.');
  if (site) {
    if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(site)) {
      throw new HttpError(400, 'Invalid site parameter.');
    }
    params.set('site', site.toLowerCase());
  }
  // HN's domain feed "More" link carries kind=story alongside its cursor.
  const kind = requireSite ? scalar(query, 'kind') : undefined;
  if (kind !== undefined) {
    if (kind !== 'story') throw new HttpError(400, 'Invalid kind parameter.');
    params.set('kind', kind);
  }
  return params;
}

export function canonicalRequestPath(
  requestUrl: string | undefined,
  params: URLSearchParams,
): string | undefined {
  if (!requestUrl) return undefined;
  const url = new URL(requestUrl, 'http://localhost');
  const search = params.size ? `?${params}` : '';
  const canonical = `${url.pathname}${search}`;
  return canonical === `${url.pathname}${url.search}` ? undefined : canonical;
}
