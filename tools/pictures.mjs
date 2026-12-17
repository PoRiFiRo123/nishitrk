/*
 * Takes the pictures the site needs of itself. Needs Google Chrome on this computer.
 *
 *   npm run pictures          all of them
 *   npm run pictures share    the cards that show when someone shares a link (public/og)
 *   npm run pictures room     the photos of the room that show while it loads (public/room/photo-*)
 *   npm run pictures stops    the photo of every stop, for browsers that can't draw the live room
 *                             (public/room/still-*)
 *   npm run pictures loops    the moving tiles of the live projects (public/live/<kind>/loop)
 *   npm run pictures lights   the room in one light at a time, for /how-it-works (public/works)
 *
 * Run it after you add a project, change your name or job, or change what the room looks like.
 */
import { mkdirSync } from 'node:fs';
import { build, preview } from 'astro';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { loops } from './loops.mjs';

const what = process.argv[2] ?? 'all';
if (!['all', 'share', 'room', 'stops', 'loops', 'lights'].includes(what))
  throw new Error('Use: npm run pictures [share|room|stops|loops|lights]');

await build({ logLevel: 'error' });
const server = await preview({ logLevel: 'error', server: { port: 4399 } });
const address = 'http://localhost:4399';
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);

/** Opens the page with the live room, even on a computer without a graphics chip. */
async function openRoom(size) {
  const page = await browser.newPage(size);
  await page.goto(`${address}/?live`);
  await page.waitForFunction(() => document.documentElement.dataset.room === 'live', null, {
    timeout: 120_000,
  });
  return page;
}

/* ---------- share cards, 1200 x 630 ---------- */

async function shareCards() {
  mkdirSync('public/og', { recursive: true });
  const size = { viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 };
  const save = async (page, name) => {
    const shot = await page.screenshot();
    await sharp(shot).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toFile(`public/og/${name}.jpg`);
    console.log(`public/og/${name}.jpg`);
    await page.close();
  };

  const room = await openRoom(size);
  await room.addStyleTag({
    content: `html { scrollbar-gutter: auto !important }
      .dock, .bar, .lights, .spots, .hero .actions, .hero__more { display: none !important }
      .hero__copy { top: 40px !important; bottom: auto !important; width: 640px !important }
      .hero h1 { font-size: 80px !important; max-width: 6.4em; margin-bottom: 14px !important }
      .hero h1 span { font-size: 34px !important }
      .hero__copy > p { font-size: 24px !important; max-width: none !important; white-space: nowrap }`,
  });
  await room.evaluate(() => {
    window.room.state.pick = 'morning';
    window.room.arrive('hero');
    dispatchEvent(new Event('resize'));
    window.room.skip();
  });
  await room.waitForTimeout(6000);
  await room.evaluate(() => {
    Object.assign(window.room.state, { swing: 0, swingSpeed: 0 });
    window.room.skip();
  });
  await room.waitForTimeout(2000);
  await save(room, 'home');

  const apart = await browser.newPage(size);
  await apart.goto(`${address}/how-it-works?live`);
  await apart.addStyleTag({
    content: `html { scrollbar-gutter: auto !important }
      .dock, .opening__hint { display: none !important }
      .bar p { display: none }
      .bar { padding: 40px 60px !important; font-size: 30px !important }
      .opening__pin { padding: 60px 60px 0 !important }
      .opening__copy { width: 500px !important }
      .opening h1 { font-size: 96px !important }
      .opening p { display: none }`,
  });
  await apart.waitForTimeout(4000);
  await save(apart, 'how-it-works');

  const list = await browser.newPage(size);
  await list.goto(`${address}/projects`);
  const ids = await list.$$eval('.apps [data-project]', (links) => links.map((a) => a.dataset.project));
  const owner = await list.getAttribute('meta[name=author]', 'content');
  await list.evaluate(
    ([ids, owner]) => {
      document.body.innerHTML = `<style>
        html { scrollbar-gutter: auto !important }
        body { width: 1200px; height: 630px; overflow: hidden; position: relative;
          background: linear-gradient(#f0eee8 0 64%, #ffc13b 64% 66.2%, #1c6a70 66.2%) }
        .t { position: absolute; left: 64px; top: 150px; color: #0e1d1c }
        .t h1 { font-size: 128px }
        .t p { font-size: 36px; font-weight: 600; margin-top: 18px }
        .g { position: absolute; right: 52px; top: 50%; translate: 0 -50%; display: grid; gap: 20px;
          grid-template-columns: repeat(4, 108px); padding: 30px; border-radius: 50px;
          background: rgba(255, 255, 255, 0.72); box-shadow: 0 40px 80px -30px rgba(0, 0, 0, 0.5) }
        .g img { width: 108px; height: 108px; border-radius: 25px }
      </style>
      <div class="t"><h1>Projects</h1><p>by ${owner}</p></div>
      <div class="g">${ids
        .slice(0, 16)
        .map((id) => `<img src="/icons/${id}.webp">`)
        .join('')}</div>`;
    },
    [ids, owner],
  );
  await list.waitForTimeout(800);
  await save(list, 'projects');

  for (const id of ids) {
    const page = await browser.newPage(size);
    await page.goto(`${address}/projects/${id}?live`);
    await page.addStyleTag({
      content: `html { scrollbar-gutter: auto !important }
        .apps, .all, .panel__close, .dock, .bar, .panel__shade, .view__links, .view__line, .stage__controls { display: none !important }
        .panel__box, .panel__view { inset: 0 !important; max-width: none !important; border-radius: 0 !important }
        .view__head { align-items: baseline !important; gap: 24px !important; min-height: 0 !important;
          padding: 34px 60px 26px !important }
        .view__name { margin: 0 !important; font-size: 76px !important }
        .view__head::after { content: 'by ${owner}'; font-size: 34px; font-weight: 600 }
        .view__wall { padding: 0 60px !important }
        .row { max-width: none !important }
        .view > .stage { height: 100cqh !important }`,
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
      const pictures = [...document.querySelectorAll('.view__wall img')].slice(0, 5);
      await Promise.all(pictures.map((i) => ((i.loading = 'eager'), i.decode().catch(() => {}))));
    });
    if (await page.$('.stage'))
      await page.waitForSelector('.stage[data-drawn][data-awake]', { timeout: 120_000 });
    await page.waitForTimeout(2600);
    await save(page, id);
  }
}

/* ---------- the room in every light, as photos ---------- */

async function roomPhotos() {
  // the part of the wall each photo covers, in metres, and the first screen it stands in for
  const sides = [
    {
      name: 'wide',
      width: 2000,
      height: 1067,
      window: [1600, 900],
      x: [-1.8, 1.8],
      z: [0.42, 2.34],
      first: [0.085, 1.315, 1.36, 0.85],
    },
    {
      name: 'tall',
      width: 1200,
      height: 1453,
      window: [420, 880],
      x: [-0.93, 0.97],
      z: [0.28, 2.58],
      first: [0, 1.5, 0.55, 1.04],
    },
  ];
  const toLinear = Float32Array.from({ length: 256 }, (_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const toScreen = (c) =>
    Math.round(255 * Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));

  for (const side of sides) {
    const { width, height, x, z } = side;
    const page = await openRoom({ viewport: { width: side.window[0], height: side.window[1] } });
    await page.waitForTimeout(9000);
    for (const light of ['morning', 'day', 'gold', 'evening', 'night']) {
      const png = await page.evaluate(
        ([light, width, height, x, z]) => {
          const { state, arrive, skip } = window.room;
          const draw = state.renderer;
          Object.assign(state, { pick: light, scene: null, bulbOn: null });
          arrive('hero');
          skip();
          // the display is off in the photos: it wakes up when the room goes live
          const off = document.createElement('canvas');
          off.width = 1280;
          off.height = 750;
          const ink = off.getContext('2d');
          ink.fillStyle = '#060607';
          ink.fillRect(0, 0, 1280, 750);
          draw.paint('frame', 0, off);
          draw.ready = false;
          draw.resize(width, height, 1);
          draw.draw(
            {
              ...state,
              swing: 0,
              parallax: [0, 0],
              closeUps: [],
              light: { ...state.light, shade: 0 },
              camera: {
                x: (x[0] + x[1]) / 2,
                z: (z[0] + z[1]) / 2,
                hw: (x[1] - x[0]) / 2,
                hh: (z[1] - z[0]) / 2,
              },
              portrait: false,
            },
            0,
          );
          const shot = document.querySelector('#room').toDataURL('image/png');
          draw.ready = true;
          return shot;
        },
        [light, width, height, x, z],
      );
      // swap the soft dark corners of this picture for the ones the first screen has
      const { data, info } = await sharp(Buffer.from(png.split(',')[1], 'base64'))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const [fx, fz, hw, hh] = side.first;
      for (let row = 0, i = 0; row < height; row++) {
        const v = 1 - (2 * row) / (height - 1);
        for (let col = 0; col < width; col++) {
          const u = (2 * col) / (width - 1) - 1;
          const own = (u * 0.9) ** 2 + (v * 0.8) ** 2;
          const wx = x[0] + ((u + 1) / 2) * (x[1] - x[0]);
          const wz = z[0] + ((v + 1) / 2) * (z[1] - z[0]);
          const seen = (((wx - fx) / hw) * 0.9) ** 2 + (((wz - fz) / hh) * 0.8) ** 2;
          const gain = Math.min(1, Math.max(0.45, 1 - 0.16 * seen * seen)) / (1 - 0.16 * own * own);
          for (let c = 0; c < 3; c++, i++) data[i] = toScreen(toLinear[data[i]] * gain);
        }
      }
      const file = `public/room/photo-${side.name}-${light}.webp`;
      await sharp(data, { raw: info }).webp({ quality: 70, effort: 6 }).toFile(file);
      console.log(file);
    }
    await page.close();
  }
}

/* ---------- every stop, as a photo ---------- */

async function stopPhotos() {
  const sides = [
    { name: 'l', viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
    { name: 'p', viewport: { width: 400, height: 833 }, deviceScaleFactor: 1.8 },
  ];
  for (const { name, ...size } of sides) {
    const page = await openRoom(size);
    await page.waitForTimeout(16000);
    // nothing but the room, and the cable that hangs in it
    await page.addStyleTag({
      content: `html { scrollbar-width: none }
        body > :not(#room, .cable) { visibility: hidden !important }
        body > :not(#room, .cable) * { visibility: hidden !important }
        .cable :is(.pulse, span) { display: none }`,
    });
    const stops = await page.$$eval('.stop', (all) =>
      all.flatMap((stop) => {
        const shared = [...stop.querySelectorAll('.duo [data-pick]')].map((b) => b.dataset.pick);
        return (shared.length ? shared : ['']).map((pick) => ({ id: stop.id, pick }));
      }),
    );
    for (const { id, pick } of [...stops, { id: 'contact', pick: '' }]) {
      await page.evaluate((id) => window.room.go(id, true), id);
      await page.waitForTimeout(1200);
      if (pick) await page.evaluate((p) => document.querySelector(`.duo [data-pick="${p}"]`).click(), pick);
      await page.waitForTimeout(9000);
      await page.evaluate(() => window.room.skip());
      await page.waitForTimeout(1500);
      const file = `public/room/still-${name}-${pick || id.replace('stop-', '')}.webp`;
      await sharp(await page.screenshot())
        .webp({ quality: 72, effort: 6 })
        .toFile(file);
      console.log(file);
    }
    await page.close();
  }
}

/* ---------- the room in one light at a time ---------- */

async function lightPictures() {
  mkdirSync('public/works', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.goto(`${address}/how-it-works?live`);
  await page.waitForSelector('[data-live]', { timeout: 120_000 });
  const lights = await page.$$eval('.box [data-light]', (all) =>
    all.map((f) => ({ id: f.dataset.light, file: f.querySelector('img').getAttribute('src') })),
  );
  for (const { id, file } of lights) {
    const png = await page.evaluate((id) => {
      const { stage, mixOf, none } = window.works;
      return stage.picture(mixOf({ ...none, [id]: 1 }), id === 'screens' ? 1 : 0, 1400, 747);
    }, id);
    await sharp(Buffer.from(png.split(',')[1], 'base64'))
      .webp({ quality: 74, effort: 6 })
      .toFile(`public${file}`);
    console.log(`public${file}`);
  }
  await page.close();
}

if (what === 'all' || what === 'lights') await lightPictures();
if (what === 'all' || what === 'share') await shareCards();
if (what === 'all' || what === 'room') await roomPhotos();
if (what === 'all' || what === 'stops') await stopPhotos();
if (what === 'all' || what === 'loops') await loops(browser, address);
await browser.close();
await server.stop();
process.exit(0);
