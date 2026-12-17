/*
 * Tells search engines that take part in IndexNow (Bing, Yandex, Seznam and others; not Google)
 * which pages changed. It runs after every build and does nothing unless Vercel is putting the site
 * online. A page counts as changed when its date in the sitemap or its words differ from the ones
 * that are online.
 */
import { existsSync, readFileSync } from 'node:fs';

const KEY = 'daf72ea1cffaff7ee6369f7e12b0e34a'; // public by design: the file public/<key>.txt proves the site is ours
const SITE = 'https://nishitrk.tech';

if (process.env.VERCEL_ENV !== 'production') process.exit(0);

const pages = (xml) =>
  new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));

/** What a search engine reads on a page: its title, its description and its words. */
const words = (html) =>
  [
    html.match(/<title>([^<]*)/)?.[1],
    html.match(/<meta name="description" content="([^"]*)/)?.[1],
    html
      .replace(/^[\s\S]*?<body[^>]*>/, '')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]+>/g, ' '),
  ]
    .join(' ')
    .replace(/\s+/g, ' ');

/** The same page in this build. */
function built(url) {
  const path = new URL(url).pathname.replace(/\/$/, '');
  const file = [`dist${path}.html`, `dist${path}/index.html`].find((f) => existsSync(f));
  return file ? readFileSync(file, 'utf8') : '';
}

async function differs(url) {
  try {
    const online = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return !online.ok || words(await online.text()) !== words(built(url));
  } catch {
    return false; // no answer is no reason to call it changed
  }
}

try {
  const now = pages(readFileSync('dist/sitemap.xml', 'utf8'));
  const online = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(5000) });
  const before = online.ok ? pages(await online.text()) : new Map();
  const news = await Promise.all(
    [...now].map(async ([url, day]) => before.get(url) !== day || (await differs(url))),
  );
  const changed = [...now.keys()].filter((_, i) => news[i]);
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
