import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { isTall, onTile, projects, small, type Picture } from '../../content/projects';

/** Small copies of the pictures on the tiles of the projects overview. */
export const getStaticPaths = () =>
  projects.flatMap(onTile).map((picture) => ({
    params: { name: small(picture).replace(/^tiles\/|\.webp$/g, '') },
    props: { picture },
  }));

export const GET: APIRoute<{ picture: Picture }> = async ({ props: { picture } }) => {
  const file = await sharp(`public/${picture.src}.webp`)
    .resize({ width: isTall(picture) ? 320 : 720 })
    .webp({ quality: 80 })
    .toBuffer();
  return new Response(new Uint8Array(file), { headers: { 'Content-Type': 'image/webp' } });
};
