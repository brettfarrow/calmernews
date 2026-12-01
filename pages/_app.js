import { useEffect } from 'react';
import '../styles/globals.css';
import Head from 'next/head';
import PWABoilerplate from '../components/PWABoilerplate';
import { initializeAnalytics } from '../utils/analytics';

function App({ Component, pageProps }) {
  useEffect(() => {
    initializeAnalytics();
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js');
    }
  }, []);

  return (
    <>
      <Head>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <meta
          name="description"
          content="A modified UI for Hacker News, starting with dark mode and no comments (by default). Not affiliated with Y Combinator or Hacker News in any way."
        />
      </Head>
      <PWABoilerplate />
      <Component {...pageProps} />
    </>
  );
}

export default App;
