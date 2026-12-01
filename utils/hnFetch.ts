import { Agent, fetch } from 'undici';
import { HttpError } from '../server/errors';

const HN_ORIGIN = 'https://news.ycombinator.com';
export const MAX_HN_RESPONSE_BYTES = 5 * 1024 * 1024;

// HN accepts HTTP/2 with a project-identifying User-Agent more reliably
// than Node's default fetch client, particularly for domain feeds.
const agent = new Agent({ allowH2: true, connections: 8 });

export default async function hnFetch(url: string) {
  try {
    if (new URL(url).origin !== HN_ORIGIN) {
      throw new HttpError(502, 'Invalid Hacker News endpoint.');
    }
    const response = await fetch(url, {
      dispatcher: agent,
      headers: { 'User-Agent': 'calmernews/5.3.0 (https://calmernews.com)' },
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(
        502,
        'Hacker News is temporarily unavailable. Please try again.',
      );
    }
    return response;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, 'Unable to reach Hacker News. Please try again.');
  }
}

const inFlight = new Map<string, Promise<string>>();

async function limitedText(
  response: Awaited<ReturnType<typeof hnFetch>>,
): Promise<string> {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_HN_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw new HttpError(502, 'Invalid response from Hacker News.');
  }
  if (!response.body) return '';

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_HN_RESPONSE_BYTES) {
      await reader.cancel();
      throw new HttpError(502, 'Invalid response from Hacker News.');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export function hnText(url: string): Promise<string> {
  const current = inFlight.get(url);
  if (current) return current;

  const request = (async () => limitedText(await hnFetch(url)))();
  inFlight.set(url, request);
  void request.then(
    () => {
      if (inFlight.get(url) === request) inFlight.delete(url);
    },
    () => {
      if (inFlight.get(url) === request) inFlight.delete(url);
    },
  );
  return request;
}
