import { LIGHTS, lightPicture } from '../content/lights';
import { changed } from '../content/me';
import { pictures, projects } from '../content/projects';
import { address, changedOn } from '../lib/search';

/** Every page, with the day it last changed and its pictures, for search engines. */
export const GET = () => {
  const times = ['morning', 'day', 'gold', 'evening', 'night'];
  const pages = [
    { path: '/', day: changed.home, images: times.map((t) => `room/photo-wide-${t}.webp`) },
    { path: '/projects', day: changed.projects, images: [] },
    { path: '/how-it-works', day: changed.howItWorks, images: LIGHTS.map((l) => lightPicture(l.id)) },
    ...projects.map((p) => ({ path: `/projects/${p.id}`, day: changedOn(p), images: pictures(p) })),
  ];
  const body = pages
    .map(
      ({ path, day, images }) =>
        `  <url>\n    <loc>${address(path)}</loc>\n    <lastmod>${day}</lastmod>\n` +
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
