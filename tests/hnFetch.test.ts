import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetch } from 'undici';
import hnFetch, { hnText, MAX_HN_RESPONSE_BYTES } from '../utils/hnFetch';

vi.mock('undici', () => ({ Agent: class {}, fetch: vi.fn() }));
beforeEach(() => vi.resetAllMocks());

describe('HN transport', () => {
  it('sets a deadline, identifies the app, and refuses redirects', async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true } as Awaited<
      ReturnType<typeof fetch>
    >);
    await hnFetch('https://news.ycombinator.com/news');
    expect(fetch).toHaveBeenCalledWith(
      'https://news.ycombinator.com/news',
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        redirect: 'error',
        headers: { 'User-Agent': expect.stringContaining('calmernews/') },
      }),
    );
  });

  it('cancels upstream error bodies and rejects non-success responses', async () => {
    const cancel = vi.fn();
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 429,
      body: { cancel },
    } as unknown as Awaited<ReturnType<typeof fetch>>);
    await expect(
      hnFetch('https://news.ycombinator.com/news'),
    ).rejects.toMatchObject({ status: 502 });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('maps a transport timeout to a controlled upstream error', async () => {
    vi.mocked(fetch).mockRejectedValue(
      new DOMException('timed out', 'TimeoutError'),
    );
    await expect(
      hnFetch('https://news.ycombinator.com/news'),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('rejects an oversized response before buffering its body', async () => {
    const cancel = vi.fn();
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      headers: new Headers({
        'content-length': String(MAX_HN_RESPONSE_BYTES + 1),
      }),
      body: { cancel },
    } as unknown as Awaited<ReturnType<typeof fetch>>);
    await expect(
      hnText('https://news.ycombinator.com/news?oversized=1'),
    ).rejects.toMatchObject({ status: 502 });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('coalesces concurrent requests for the same upstream URL', async () => {
    const body = new Response('<html></html>');
    vi.mocked(fetch).mockResolvedValue(
      body as unknown as Awaited<ReturnType<typeof fetch>>,
    );
    const url = 'https://news.ycombinator.com/news?coalesce=1';
    const [first, second] = await Promise.all([hnText(url), hnText(url)]);
    expect(first).toBe('<html></html>');
    expect(second).toBe(first);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('refuses requests outside the fixed Hacker News origin', async () => {
    await expect(hnFetch('https://example.com/news')).rejects.toMatchObject({
      status: 502,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
