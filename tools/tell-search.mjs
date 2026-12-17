/*
 * Tells search engines that take part in IndexNow (Bing, Yandex, Seznam and others; not Google)
 * which pages changed. It runs after every build and does nothing unless Vercel is putting the site
 * online. A page counts as changed when its date in the sitemap moved on from the one that is online.
 */
import { readFileSync } from 'node:fs';

const KEY = 'daf72ea1cffaff7ee6369f7e12b0e34a'; // public by design: the file public/<key>.txt proves the site is ours
const SITE = 'https://nishitrk.tech';

if (process.env.VERCEL_ENV !== 'production') process.exit(0);

const pages = (xml) =>
  new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));

try {
  const now = pages(readFileSync('dist/sitemap.xml', 'utf8'));
  const online = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(5000) });
  const before = online.ok ? pages(await online.text()) : new Map();
  const changed = [...now].filter(([url, day]) => before.get(url) !== day).map(([url]) => url);
  if (!changed.length) console.log('Search engines: nothing new to tell.');
  else {
    const answer = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: new URL(SITE).host,
        key: KEY,
        keyLocation: `${SITE}/${KEY}.txt`,
        urlList: changed,
      }),
      signal: AbortSignal.timeout(8000),
    });
    console.log(`Search engines: told them about ${changed.length} pages (${answer.status}).`);
  }
} catch (problem) {
  // never a reason to keep the site from going online
  console.warn('Search engines could not be told this time:', problem.message);
}
