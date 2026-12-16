import type { APIRoute } from 'astro';
import { projects } from '../../../../content/projects';

/** The television's apps on the LG TV OS page: every other project here. */
export const GET: APIRoute = () => {
  const apps = projects
    .filter((p) => p.id !== 'lg-tv-os')
    .map((p) => ({
      id: `project:${p.id}`,
      title: p.name,
      icon: `../../../icons/${p.id}.webp`,
      color: p.paint[1],
    }));
  return new Response(`window.TV_APPS = ${JSON.stringify(apps)};\n`, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  });
};
