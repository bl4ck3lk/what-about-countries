import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { startAnalytics } from './atlas/analytics';
import { prepare } from './atlas/page';
import { followLinks, parseRoute, tidyAddress, useRoute } from './atlas/route';

const Atlas = () => <App route={useRoute()} />;

tidyAddress();
startAnalytics();
window.addEventListener('hashchange', tidyAddress);
// The server sends each page with its text. It stays on the screen until the app can draw the same page.
void prepare(parseRoute(location.pathname)).then(() => {
  const top = document.getElementById('content')?.scrollTop ?? 0;
  flushSync(() => createRoot(document.getElementById('root')!).render(<StrictMode><Atlas /></StrictMode>));
  document.getElementById('content')?.scrollTo(0, top);
  followLinks();
});
