import type posthog from 'posthog-js';

let clientPromise: Promise<typeof posthog | null> | undefined;

export function initializeAnalytics(): Promise<typeof posthog | null> {
  if (typeof window === 'undefined' || !process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    return Promise.resolve(null);
  }
  if (!clientPromise) {
    clientPromise = import('posthog-js').then(({ default: client }) => {
      client.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
        api_host: 'https://app.posthog.com',
        capture_pageview: false,
      });
      return client;
    });
  }
  return clientPromise;
}

export function capturePageview(): void {
  void initializeAnalytics().then((client) => client?.capture('$pageview'));
}
