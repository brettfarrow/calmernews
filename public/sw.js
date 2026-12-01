const CACHE_NAME = 'calmer-news-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache only same-origin immutable/static assets. Navigations deliberately
  // honor their private, no-store response policy and remain network-only.
  if (
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.match(/\.(png|jpg|jpeg|svg|gif|ico|woff2?)$/)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const cacheControl = response.headers.get('cache-control') || '';
            const cacheable =
              response.ok &&
              !/(?:private|no-store)/i.test(cacheControl) &&
              !response.headers.has('set-cookie');
            if (cacheable) {
              const clone = response.clone();
              return caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, clone))
                .then(() => response);
            }
            return response;
          }),
      ),
    );
  }
});
