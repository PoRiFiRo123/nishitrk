import { projects } from '../content/projects';
import { address } from '../lib/search';

/** Every page, with its pictures, for search engines. */
export const GET = () => {
  const today = new Date().toISOString().slice(0, 10);
  const pages = [
    { path: '/', images: ['og/home.jpg'] },
    { path: '/projects', images: [] },
    ...projects.map((p) => ({ path: `/projects/${p.id}`, images: p.screens.map((s) => `${s.src}.webp`) })),
  ];
  const body = pages
    .map(
      ({ path, images }) =>
        `  <url>\n    <loc>${address(path)}</loc>\n    <lastmod>${today}</lastmod>\n` +
        images
          .map((i) => `    <image:image><image:loc>${address(`/${i}`)}</image:loc></image:image>\n`)
          .join('') +
        `  </url>`,
    )
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
