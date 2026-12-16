/*
 * Films the two live projects for their tiles in the overview: public/live/<kind>/loop.mp4, and its
 * first frame as loop.webp. Needs Google Chrome and ffmpeg on this computer.
 *
 *   npm run pictures loops
 *
 * The page's clock stands still between frames, so it films just as well on a slow computer.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

const SIZE = { width: 900, height: 480 };
const RATE = 24;
const BLEND = 12;

/** Before filming, and then at so many milliseconds into it: which keys to press. */
const films = {
  bike: {
    page: 'rtx-buttons',
    length: 6600,
    before: [],
    keys: [
      [500, 'ArrowRight'],
      [1300, ' '],
      [3600, ' '],
      [3850, ' '],
      [5500, 'ArrowLeft'],
    ],
  },
  tv: {
    page: 'lg-tv-os',
    length: 8000,
    before: ['ArrowUp'],
    keys: [
      [900, 'ArrowRight'],
      [2500, 'ArrowRight'],
      [4100, 'ArrowRight'],
      [5700, 'ArrowLeft'],
      [5950, 'ArrowLeft'],
      [6200, 'ArrowLeft'],
    ],
  },
};

const bare = `
  .panel__box, .panel__view { inset: 0 !important; max-width: none !important; border-radius: 0 !important }
  .apps, .all, .view__head, .panel__close, .dock, .bar, .stage__controls { display: none !important }
  .view > .stage { height: 100cqh !important; padding-top: 0 !important }`;

/** Moves everything that CSS moves, in the page and in the frame on the television. */
const step = (ms) => {
  const inner = [...document.querySelectorAll('iframe')].flatMap((f) => f.contentDocument ?? []);
  for (const d of [document, ...inner])
    for (const a of d.getAnimations()) {
      if (a.playState === 'finished') continue;
      const at = (a.currentTime ?? 0) + ms;
      if (at >= a.effect.getComputedTiming().endTime) a.finish();
      else {
        a.pause();
        a.currentTime = at;
      }
    }
};

export async function loops(browser, address) {
  for (const [kind, film] of Object.entries(films)) {
    const frames = `${tmpdir()}/loop-${kind}`;
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames);
    const context = await browser.newContext({ viewport: SIZE, reducedMotion: 'no-preference' });
    await context.clock.install();
    const page = await context.newPage();
    await page.goto(`${address}/projects/${film.page}?live`);
    await page.addStyleTag({ content: bare });
    await page.waitForFunction(() => document.querySelector('.stage[data-drawn][data-awake]'), null, {
      timeout: 120_000,
    });
    await page.evaluate(() => {
      document.querySelector('.view').focus();
      // once touched, it stops showing what it does by itself
      document.querySelector('.stage').dispatchEvent(new PointerEvent('pointerdown'));
    });
    const press = (key) => page.keyboard.press(key);
    for (const key of film.before) await press(key);
    await page.waitForTimeout(3000);
    await context.clock.pauseAt(new Date(Date.now() + 60_000));

    const count = Math.round((film.length / 1000) * RATE);
    const keys = [...film.keys];
    for (let i = 0; i < count + BLEND; i++) {
      while (keys.length && keys[0][0] <= (i * 1000) / RATE) await press(keys.shift()[1]);
      await context.clock.runFor(1000 / RATE);
      await page.evaluate(step, 1000 / RATE);
      const name = `${frames}/${String(i).padStart(4, '0')}.jpg`;
      writeFileSync(name, await page.screenshot({ type: 'jpeg', quality: 96 }));
      if (i % 24 === 0) console.log(kind, i, 'of', count + BLEND);
    }
    await context.close();

    // the end fades into the beginning, so the loop has no seam
    const out = `public/live/${kind}/loop`;
    const join = [
      `[0:v]split[a][b]`,
      `[a]trim=start_frame=${BLEND}:end_frame=${count},setpts=PTS-STARTPTS[rest]`,
      `[1:v]trim=end_frame=${BLEND},setpts=PTS-STARTPTS[tail]`,
      `[b]trim=end_frame=${BLEND},setpts=PTS-STARTPTS[head]`,
      `[tail][head]blend=all_expr='A+(B-A)*N/${BLEND}'[seam]`,
      `[seam][rest]concat=n=2:v=1,format=yuv420p[v]`,
    ].join(';');
    const input = (from) => ['-framerate', RATE, '-start_number', from, '-i', `${frames}/%04d.jpg`];
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', ...input(0), ...input(count), '-filter_complex', join, '-map', '[v]']
        .concat([
          '-c:v',
          'libx264',
          '-preset',
          'veryslow',
          '-crf',
          29,
          '-movflags',
          '+faststart',
          `${out}.mp4`,
        ])
        .map(String),
      { stdio: 'inherit' },
    );
    await sharp(`${frames}/${String(count).padStart(4, '0')}.jpg`)
      .webp({ quality: 80 })
      .toFile(`${out}.webp`);
  }
}
