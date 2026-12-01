import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('browser security policy', () => {
  it('sets the core security headers on every route', async () => {
    const rules = await nextConfig.headers!();
    const headers = Object.fromEntries(
      rules[0].headers.map(({ key, value }) => [key, value]),
    );
    expect(headers['Content-Security-Policy']).toContain("object-src 'none'");
    expect(headers['Content-Security-Policy']).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(headers['Permissions-Policy']).toContain('camera=()');
  });

  it('keeps navigations out of the service-worker cache', () => {
    const source = readFileSync(
      new URL('../public/sw.js', import.meta.url),
      'utf8',
    );
    expect(source).toContain('url.origin !== self.location.origin');
    expect(source).toContain("CACHE_NAME = 'calmer-news-v2'");
    expect(source).toMatch(/private\|no-store/);
    expect(source).not.toContain("includes('text/html')");
  });
});
