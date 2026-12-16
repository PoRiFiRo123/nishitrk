/*
 * LG TV OS, live: the home screen runs in a frame on the monitor, and the remote works it. The wall
 * and the desk are lit by whatever is on the screen. The television's apps are the other projects.
 */
import pictures from '../../content/live.json';
import { $, $$, buzz, calm, clamp, file, mix } from '../dom';
import { Pace } from '../room/pace';
import { addressOf } from '../routes';
import { picture } from '../webgl';
import { DEN } from './den';
import { layOn, type Spot } from './fit';
import { Painter, type Box } from './painter';

type Press = 'power' | 'light' | 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'home';
type Rgb = number[];
type App = {
  id: string;
  name: string;
  paint: [string, string];
  screens: { on: string; src: string; ratio: number }[];
};

const WAY: Partial<Record<Press, Spot>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEY: Record<string, Press> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'ok',
  ' ': 'ok',
  Backspace: 'back',
  h: 'home',
  l: 'light',
  p: 'power',
};
const BLACK: Rgb[] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const BARS: Rgb[] = [
  [0.75, 0.72, 0.3],
  [0.12, 0.7, 0.42],
  [0.6, 0.05, 0.4],
];

const linear = (v: number) => Math.pow(v, 2.2);

/** A colour such as #b8476f, as light. */
const asLight = (hex: string): Rgb => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

/** The light a picture gives: its colours at the left, in the middle and at the right. */
async function lightOf(path: string): Promise<Rgb[]> {
  const image = await picture(path);
  const canvas = document.createElement('canvas');
  canvas.width = 30;
  canvas.height = 12;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0, 30, 12);
  const { data } = pen.getImageData(0, 0, 30, 12);
  return BLACK.map((_, third) =>
    BLACK[0].map((_, c) => {
      let sum = 0;
      for (let y = 0; y < 12; y++)
        for (let x = third * 10; x < third * 10 + 10; x++) sum += linear(data[(y * 30 + x) * 4 + c] / 255);
      return sum / 120;
    }),
  );
}

/** Moves to a place without a jolt, however often the place changes. */
class Spring {
  private speed = 0;
  to: number;
  constructor(public at: number) {
    this.to = at;
  }
  step(seconds: number) {
    if (calm.matches) return void (this.at = this.to);
    const pull = 11;
    this.speed += (pull * pull * (this.to - this.at) - 2 * pull * this.speed) * seconds;
    this.at += this.speed * seconds;
  }
  get resting() {
    return Math.abs(this.to - this.at) < 2e-4 && Math.abs(this.speed) < 2e-3;
  }
}

export function startTv(stage: HTMLElement) {
  const telly = $('.telly', stage);
  const glass = $('.telly__glass', stage);
  const home = $<HTMLIFrameElement>('.telly__home', stage);
  const curtain = $('.telly__off', stage);
  const says = $('[data-says]', stage);
  const remote = $('.remote', stage);
  const buttons = $$<HTMLButtonElement>('[data-press]', remote);
  const apps: App[] = JSON.parse($('[data-apps]', stage).textContent!);
  const ended = new AbortController();
  const { signal } = ended;
  let gone = false;
  let last = 0;
  let raf = 0;
  let seen = true;

  /* ---------- what is on ---------- */

  let on = true;
  let bright = false;
  let ready = false;
  /** What the home screen reports: its colours, its look, and where its highlight is. */
  let screen = { light: BLACK, night: true, focus: [0.3, 0.5] };
  let show: { what: string; light: Rgb[]; element: HTMLElement; moves: boolean } | null = null;

  const ask = (tv: object) => home.contentWindow?.postMessage({ tv }, '*');

  addEventListener(
    'message',
    (e) => {
      if (e.source !== home.contentWindow) return;
      const said = e.data?.tv;
      if (!said) return;
      if (said.light?.length) {
        screen = said;
        if (!ready) {
          clearTimeout(given);
          ready = true;
          stage.setAttribute('data-awake', '');
          if (bright) ask({ look: 'light' });
        }
        follow();
      }
      // from here on the keys are this page's again
      if (said.open || said.escape) stage.closest<HTMLElement>('.view')?.focus({ preventScroll: true });
      if (said.open) open(said.open);
      if (said.escape) {
        stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
      wake();
    },
    { signal },
  );
  home.src = file('live/tv/home/tv') + (home.dataset.ending ?? '');

  // where frames are blocked, the television shows a picture of its home screen
  const given = setTimeout(async () => {
    const still = 'screens/tv-evening.webp';
    const image = make('telly__home', undefined, 'img') as HTMLImageElement;
    image.src = file(still);
    image.alt = '';
    home.replaceWith(image);
    screen = { ...screen, light: await lightOf(still) };
    ready = true;
    stage.setAttribute('data-awake', '');
    wake();
  }, 8000);
  signal.addEventListener('abort', () => clearTimeout(given));

  const make = (className: string, parent?: HTMLElement, tag = 'div') => {
    const e = document.createElement(tag);
    e.className = className;
    parent?.append(e);
    return e;
  };

  /** Puts something over the home screen: a film, an input, or a project. */
  function present(what: string, element: HTMLElement, light: Rgb[], moves = false) {
    const old = show?.element;
    show = { what, light, element, moves };
    glass.insertBefore(element, curtain);
    const arrive = calm.matches
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: 'scale(.94)' },
          { opacity: 1, transform: 'none' },
        ];
    element.animate(arrive, { duration: old ? 160 : 260, easing: 'cubic-bezier(.23,1,.32,1)' }).finished.then(
      () => old?.remove(),
      () => {},
    );
    follow();
    wake();
  }

  function close() {
    if (!show) return;
    const { element } = show;
    show = null;
    element
      .animate([{ opacity: 1 }, { opacity: 0, transform: calm.matches ? 'none' : 'scale(.96)' }], {
        duration: 170,
        easing: 'ease-out',
        fill: 'forwards',
      })
      .finished.then(
        () => element.remove(),
        () => {},
      );
    follow();
    wake();
  }

  function open(what: string) {
    const [kind, id] = what.split(':');
    if (kind === 'project') openProject(apps.findIndex((a) => a.id === id));
    if (kind === 'film') openFilm(id);
    if (kind === 'input') openInput(id);
  }

  function openProject(i: number) {
    const app = apps[i];
    if (!app) return;
    const view = make('show show--project');
    view.style.setProperty('--deep', app.paint[0]);
    view.style.setProperty('--light', app.paint[1]);
    const who = make('show__who', view);
    const icon = make('', who, 'img') as HTMLImageElement;
    icon.src = file(`icons/${app.id}.webp`);
    icon.alt = '';
    make('', who, 'b').textContent = app.name;
    const go = make('show__go', who, 'a') as HTMLAnchorElement;
    go.textContent = 'Open project';
    go.href = addressOf({ at: 'one', id: app.id });
    go.dataset.project = app.id;
    go.tabIndex = -1;
    const row = make('show__screens', view);
    for (const s of app.screens) {
      const image = make(`show__${s.on}`, row, 'img') as HTMLImageElement;
      image.style.setProperty('--ratio', String(s.ratio));
      image.src = file(s.src);
      image.alt = '';
    }
    const [deep, light] = app.paint.map(asLight);
    const blend = (t: number) => deep.map((v, c) => mix(v, light[c], t) * 0.9);
    present(what(i), view, [blend(0.7), blend(1), blend(0.8)]);
    says.textContent = app.name;
  }
  const what = (i: number) => `project:${apps[i].id}`;

  function openFilm(id: string) {
    const view = make('show show--film');
    const image = make('', view, 'img') as HTMLImageElement;
    image.src = file(`live/tv/films/${id}.webp`);
    image.alt = '';
    const foot = make('show__foot', view);
    const name = id.replace(/(^|-)(\w)/g, (_, dash, letter) => (dash && ' ') + letter.toUpperCase());
    make('', foot, 'b').textContent = name;
    make('', make('show__time', foot), 'i');
    present(`film:${id}`, view, screen.light, true);
    says.textContent = name;
    lightOf(`live/tv/films/${id}-glow.webp`).then((light) => {
      if (show?.element === view) show.light = light;
      wake();
    });
  }

  function openInput(id: string) {
    const live = id === 'live';
    const view = make(`show ${live ? 'show--bars' : 'show--blank'}`);
    const label = make('show__label', view);
    make('', label, 'b').textContent = live ? 'Live TV' : id.replace(/hdmi/, 'HDMI ');
    if (!live) make('', label, 'span').textContent = 'No signal';
    present(`input:${id}`, view, live ? BARS : BLACK);
    says.textContent = label.textContent;
  }

  /* ---------- the remote ---------- */

  function press(key: Press) {
    buzz(6);
    wake();
    if (key === 'light') {
      bright = !bright;
      stage.toggleAttribute('data-bright', bright);
      ask({ look: bright ? 'light' : 'dark' });
      says.textContent = bright ? 'Light on' : 'Light off';
      return;
    }
    if (key === 'power' || !on) {
      on = !on;
      stage.toggleAttribute('data-off', !on);
      says.textContent = on ? 'TV on' : 'TV off';
      follow();
      return;
    }
    if (show) {
      const [kind, id] = show.what.split(':');
      if (key === 'home') ask({ press: 'home' });
      if (key === 'home' || key === 'back') return close();
      if (kind === 'project') {
        const i = apps.findIndex((a) => a.id === id);
        if (key === 'ok') return $<HTMLAnchorElement>('.show__go', show.element).click();
        const by = WAY[key]![0];
        if (by) openProject((i + by + apps.length) % apps.length);
      }
      if (kind === 'film') {
        if (key === 'ok') show.element.toggleAttribute('data-paused');
        show.element.removeAttribute('data-foot');
        void show.element.offsetWidth; // the title comes up again
        show.element.setAttribute('data-foot', '');
      }
      return;
    }
    const way = WAY[key];
    ask(way ? { move: way } : { press: key });
  }

  /** The keys on their way down or up. */
  const pushed = new Map<Press, { amount: number; held: boolean }>();
  function push(key: Press) {
    pushed.set(key, { amount: pushed.get(key)?.amount ?? 0, held: true });
    if (pushed.size > 2)
      pushed.delete([...pushed.keys()].find((k) => k !== key && !pushed.get(k)!.held) ?? key);
    press(key);
  }
  const release = (key: Press) => {
    const p = pushed.get(key);
    if (p) p.held = false;
    wake();
  };

  for (const b of buttons) {
    const key = b.dataset.press as Press;
    let again = 0;
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      b.setPointerCapture(e.pointerId);
      push(key);
      if (!WAY[key]) return;
      const repeat = () => {
        press(key);
        again = window.setTimeout(repeat, 130);
      };
      again = window.setTimeout(repeat, 420);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(end, () => {
        clearTimeout(again);
        release(key);
      });
    b.addEventListener('click', (e) => {
      if (e.detail) return;
      push(key);
      setTimeout(() => release(key), 140);
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // the glass itself: a tap wakes the television, or pauses a film
  glass.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) return;
    if (!on) press('power');
    else if (show) press('ok');
  });

  /* ---------- where everything stands ---------- */

  let tall = false;
  let set = pictures['tv-wide'];
  /** Size of the room's picture when you stand close. */
  let near = { w: 1, h: 1 };
  let place = { x: 0, y: 0, middle: 0, far: 1 };
  let W = 1;
  let H = 1;
  const hand: Box = { x: 0, y: 0, w: 1, h: 1 };
  /** Where the highlight is across the screen, and 1 when standing back. */
  const look = new Spring(0.3);
  const back = new Spring(0);

  function layout() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    if (!W || !H) return;
    const style = getComputedStyle(stage);
    const top = parseFloat(style.paddingTop);
    const bottom = H - parseFloat(style.paddingBottom);
    tall = W / H < 0.95;
    set = pictures[tall ? 'tv-tall' : 'tv-wide'];
    const [a, b, , d] = set.screen;
    const wide = b[0] - a[0];
    const high = d[1] - a[1];
    const shape = (wide * set.aspect) / high;
    const hr = pictures.remote.aspect;
    if (tall) {
      const room = bottom - top;
      const h = clamp(room * 0.4, W / shape, (W * 1.62) / shape);
      const w = (h * shape) / wide;
      near = { w, h: w / set.aspect };
      place = { x: 0, y: top - a[1] * near.h, middle: top + h / 2, far: (W - 28) / (h * shape) };
      const keys = bottom - top - h - 14;
      hand.h = Math.min(keys / 0.64, (W * 0.66) / hr);
      hand.w = hand.h * hr;
      hand.x = (W - hand.w) / 2;
      hand.y = top + h + 14 + (keys - hand.h * 0.64) / 2 - hand.h * 0.055;
    } else {
      const w = Math.max(W, H * set.aspect);
      near = { w, h: w / set.aspect };
      const middle = ((a[1] + d[1]) / 2) * near.h;
      // a squarer window moves the television to the left, so the remote keeps its room
      const x = clamp(W * 0.73 - (b[0] + 0.012) * w, 16 - a[0] * w, 0);
      place = { x, y: clamp(mix(top, bottom, 0.46) - middle, H - near.h, 0), middle: 0, far: 1 };
      const edge = x + (b[0] + 0.012) * w;
      hand.w = Math.min((W - edge) * 0.8, H * 0.94 * hr);
      hand.h = hand.w / hr;
      hand.x = mix(edge, W, 0.49) - hand.w / 2;
      hand.y = Math.max(bottom - hand.h * 0.74, top + 4);
    }
    const quad = set.screen.map(([u, v]) => [u * near.w, v * near.h]);
    const sw = Math.round(quad[1][0] - quad[0][0]);
    const sh = Math.round(quad[3][1] - quad[0][1]);
    glass.style.width = `${sw}px`;
    glass.style.height = `${sh}px`;
    glass.style.transform = layOn(sw, sh, quad);
    remote.style.width = `${hand.w}px`;
    remote.style.height = `${hand.h}px`;
    remote.style.transform = `translate(${hand.x}px, ${hand.y}px)`;
    stage.toggleAttribute('data-tall', tall);
    follow();
    wake();
  }

  /** On a phone you stand close and look along with the highlight, and step back to watch something. */
  function follow() {
    look.to = screen.focus[0];
    back.to = tall && (show || !on) ? 1 : 0;
  }

  const box: Box = { x: 0, y: 0, w: 1, h: 1 };
  function move() {
    const size = mix(1, place.far, back.at);
    box.w = near.w * size;
    box.h = near.h * size;
    if (tall) {
      const [a, b, , d] = set.screen;
      const edge = 14;
      const close = clamp(
        W / 2 - mix(a[0], b[0], look.at) * box.w,
        W - edge - b[0] * box.w,
        edge - a[0] * box.w,
      );
      box.x = close;
      box.y = place.middle - ((a[1] + d[1]) / 2) * box.h;
    } else {
      box.x = place.x;
      box.y = place.y;
    }
    telly.style.transform = `translate(${box.x}px, ${box.y}px) scale(${size})`;
    stage.style.setProperty('--set', `${box.x}px ${box.y}px / ${box.w}px ${box.h}px`);
  }

  const watcher = new ResizeObserver(layout);
  watcher.observe(stage);
  layout();
  look.at = look.to;

  /* ---------- light ---------- */

  const lit = BLACK.map((c) => [...c]);
  let bulb = 0;

  /** The light the screen gives now, and whether it is still changing. */
  function shine(seconds: number, time: number) {
    const step = 1 - Math.exp(-seconds * 8);
    let restless = 0;
    for (let i = 0; i < 3; i++) {
      for (let c = 0; c < 3; c++) {
        let goal = 0;
        if (on && ready) {
          if (show) goal = show.light[i][c];
          else {
            const tint = screen.light[i]?.[c] ?? 0;
            goal = screen.night ? 0.015 + tint * 0.85 : 0.42 + tint * 0.5;
          }
          if (show?.moves && !show.element.hasAttribute('data-paused') && !calm.matches)
            goal *=
              1 +
              0.16 * Math.sin(time * 1.7 + i * 2.1) * Math.sin(time * 0.63 + i) +
              0.05 * Math.sin(time * 7.3 + i);
        }
        const by = (goal - lit[i][c]) * step;
        lit[i][c] += by;
        restless = Math.max(restless, Math.abs(by) / (0.02 + lit[i][c]));
      }
    }
    const by = ((bright ? 1 : 0) - bulb) * (1 - Math.exp(-seconds * 6));
    bulb += by;
    return restless > 0.002 || Math.abs(by) > 0.001;
  }

  /* ---------- drawing ---------- */

  const pace = new Pace();
  let painter: Painter | undefined;
  let paint: ((time: number, moving: boolean) => void) | undefined;

  async function prepare() {
    const p = new Painter($<HTMLCanvasElement>('.stage__canvas', stage));
    const den = p.program(DEN);
    const load = (name: string) =>
      Promise.all([p.texture(`live/tv/${name}.webp`), p.texture(`live/tv/${name}-light.webp`, true)]);
    const [handAt, handLight] = await load('remote');
    const rooms: Record<string, WebGLTexture[]> = {};
    const roomFor = async (name: string) => (rooms[name] ??= await load(name));
    let showing = tall ? 'tall' : 'wide';
    await roomFor(showing);
    if (gone) return;
    painter = p;

    const strengths = (cells: number[]) => {
      const all = new Float32Array(8);
      cells.forEach((k, i) => (all[i] = k ? 1 / k : 0));
      return all;
    };
    const handK = strengths(pictures.remote.cells).slice(0, 4);
    const tv = new Float32Array(12);
    const presses = new Float32Array(8);
    const keys = pictures.remote.keys as unknown as Record<Press, number[]>;

    paint = (time, moving) => {
      const want = tall ? 'tall' : 'wide';
      if (want !== showing) {
        if (!rooms[want]) return void roomFor(want).then(wake);
        showing = want;
      }
      p.size(W, H, pace.density(moving));
      p.target(null);
      for (let i = 0; i < 3; i++) tv.set([...lit[i].map((v) => v * 8), 1.7], i * 4);
      presses.fill(0);
      [...pushed].slice(-2).forEach(([key, { amount }], i) => {
        const [x, y, r] = keys[key];
        presses.set([x, y, r, WAY[key] ? -amount : amount], i * 4);
      });
      const warm = bulb * bulb * (3 - 2 * bulb);
      p.draw(den, {
        uSet: rooms[showing][0],
        uSetLight: rooms[showing][1],
        uHand: handAt,
        uHandLight: handLight,
        uSetBox: [box.x, box.y, box.w, box.h],
        uHandBox: [hand.x, hand.y, hand.w, hand.h],
        uSetK: strengths(set.cells),
        uHandK: handK,
        uTv: tv,
        uBulb: [1.9 * warm, 1.5 * warm, 1.05 * warm],
        uNight: [0.02, 0.027, 0.045],
        uPress: presses,
        uEnd: tall ? 0.2 : 1e-4,
        uTime: time,
      });
      if (!stage.hasAttribute('data-drawn')) stage.setAttribute('data-drawn', '');
    };
    wake();
  }
  prepare().catch((problem) => {
    console.warn('The room could not be drawn, showing a picture instead.', problem);
    stage.setAttribute('data-still-only', '');
  });

  /* ---------- time: it only runs while something moves ---------- */

  const sight = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) wake();
  });
  sight.observe(stage);

  function frame(now: number) {
    raf = 0;
    if (gone || !seen || document.hidden) return void (last = 0);
    const ms = last ? now - last : 16;
    last = now;
    const seconds = Math.min(0.05, ms / 1000);
    look.step(seconds);
    back.step(seconds);
    const changing = shine(seconds, now / 1000);
    for (const [key, p] of pushed) {
      p.amount += ((p.held ? 1 : 0) - p.amount) * (1 - Math.exp(-seconds * (p.held ? 46 : 22)));
      if (!p.held && p.amount < 0.02) pushed.delete(key);
    }
    move();
    const moving = changing || pushed.size > 0 || !look.resting || !back.resting;
    paint?.(now / 1000, moving);
    if (moving) pace.note(ms);
    if (moving || (show?.moves && !calm.matches)) raf = requestAnimationFrame(frame);
    else {
      last = 0;
      pace.rest();
    }
  }
  function wake() {
    if (!raf && !gone) raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', wake, { signal });
  wake();

  return {
    key(e: KeyboardEvent) {
      const key = KEY[e.key];
      if (!key) return false;
      if (e.repeat && !WAY[key]) return true;
      push(key);
      setTimeout(() => release(key), 110);
      return true;
    },
    stop() {
      gone = true;
      ended.abort();
      cancelAnimationFrame(raf);
      watcher.disconnect();
      sight.disconnect();
      painter?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
