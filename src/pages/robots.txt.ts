import { address } from '../lib/search';

export const GET = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${address('/sitemap.xml')}\n`, {
    headers: { 'Content-Type': 'text/plain' },
  });
