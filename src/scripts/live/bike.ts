/*
 * RTX Buttons, live. The rules are the app's own (RtxKnobMode.kt): the bike sends a key after a
 * long press; Next and Previous move the highlight; Play/Pause counts quick presses, up to 0.7 s
 * apart: one selects, two go back, three go home, four stop. During a call the keys keep their
 * normal meaning, and switched to music they are ordinary media keys.
 */
import pictures from '../../content/live.json';
import { $, $$, buzz, calm, clamp, mix } from '../dom';
import { Pace } from '../room/pace';
import { Dash } from './dash';
import { layOn, middle, place, type Spot } from './fit';
import { Painter, type Box } from './painter';
import { Ride } from './ride';
import { COCKPIT, GAP, ROAD } from './road';

const LONG_PRESS = 240;
const SAME_PRESS = 700;
const KEYS = ['prev', 'play', 'next'] as const;
type Key = (typeof KEYS)[number];

/** How far ahead the lamp hangs in each of the eight rendered lights, in metres. */
const LAMPS = [15, 9.4, 5.8, 3.4, 1.5, -0.3, -2.6, -6.5];

/** How much of each rendered lamp light to mix for a lamp that far ahead. */
function lampMix(ahead: number, into: Float32Array) {
  if (ahead > 24 || ahead < -12) return;
  if (ahead >= LAMPS[0]) into[0] += clamp((24 - ahead) / 9, 0, 1);
  else if (ahead <= LAMPS[7]) into[7] += clamp((12 + ahead) / 5.5, 0, 1);
  else {
    const i = LAMPS.findIndex((z) => z <= ahead) - 1;
    const t = (LAMPS[i] - ahead) / (LAMPS[i] - LAMPS[i + 1]);
    into[i] += 1 - t;
    into[i + 1] += t;
  }
}

export function startBike(stage: HTMLElement) {
  const says = $('[data-says]', stage);
  const dash = new Dash($('.dash', stage), (words) => (says.textContent = words));
  const inside = $('.dash__in', stage);
  const ride = new Ride();
  const buttons = KEYS.map((k) => $<HTMLButtonElement>(`[data-key="${k}"]`, stage));
  const counts = $$('.presses li', stage);
  const presses = $('.presses', stage);
  const led = $('.led', stage);
  const down = [0, 0, 0];
  const held = [false, false, false];
  let gone = false;

  /* ---------- keys ---------- */

  let music = false;
  let count = 0;
  let counting = 0;
  const pending: (ReturnType<typeof setTimeout> | undefined)[] = [];

  const meaning = () => ['', 'select', 'back', 'home', 'stop'][Math.min(count, 4)];
  const showCount = () =>
    counts.forEach((li, i) => li.toggleAttribute('data-on', i === Math.min(count, 4) - 1));

  function finish() {
    const does = meaning();
    count = 0;
    presses.removeAttribute('data-counting');
    presses.setAttribute('data-done', '');
    setTimeout(() => {
      if (count) return;
      presses.removeAttribute('data-done');
      showCount();
    }, 260);
    if (does === 'select') dash.select();
    else if (does === 'back') dash.back();
    else if (does === 'home') dash.home();
    else if (does === 'stop') dash.stop();
  }

  /** The phone receives a key. */
  function receive(key: Key) {
    led.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' });
    buzz(8);
    if (dash.inCall) return key === 'play' ? dash.back() : undefined;
    if (music) {
      if (key === 'play') dash.play(!dash.playing);
      else dash.tune(key === 'next' ? 1 : -1);
      return;
    }
    if (key !== 'play') return dash.turn(key === 'next' ? 1 : -1);
    count++;
    showCount();
    presses.removeAttribute('data-done');
    presses.removeAttribute('data-counting');
    void presses.offsetWidth; // the timer starts over
    presses.setAttribute('data-counting', '');
    clearTimeout(counting);
    counting = window.setTimeout(finish, SAME_PRESS);
  }

  /** A press always lasts as long as the bike needs, even if you only tap. */
  function press(i: number) {
    if (pending[i]) {
      clearTimeout(pending[i]);
      receive(KEYS[i]);
    }
    held[i] = true;
    const b = buttons[i];
    b.removeAttribute('data-down');
    void b.offsetWidth;
    b.setAttribute('data-down', '');
    pending[i] = setTimeout(() => {
      pending[i] = undefined;
      receive(KEYS[i]);
      if (!b.matches('[data-held]')) lift(i);
    }, LONG_PRESS);
  }
  function lift(i: number) {
    buttons[i].removeAttribute('data-held');
    if (pending[i]) return; // it stays down until the key has been sent
    held[i] = false;
    buttons[i].removeAttribute('data-down');
  }
  buttons.forEach((b, i) => {
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      b.setPointerCapture(e.pointerId);
      b.setAttribute('data-held', '');
      press(i);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(end, () => lift(i));
    // Enter, Space and screen readers press without a pointer
    b.addEventListener('click', (e) => e.detail === 0 && press(i));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  for (const b of $$<HTMLButtonElement>('[data-keys]', stage))
    b.addEventListener('click', () => {
      music = b.dataset.keys === 'music';
      for (const o of $$('[data-keys]', stage)) o.setAttribute('aria-pressed', String(o === b));
      stage.toggleAttribute('data-music', music);
      if (music && !dash.stopped) dash.show('music');
    });

  /* ---------- where everything stands ---------- */

  let bar: Box = { x: 0, y: 0, w: 1, h: 1 };
  let phone: Box = bar;
  let vanish: Spot = [0, 0];
  let focal = 1;
  let tall = false;
  let set = pictures.bar;
  const keyAt = new Float32Array(12);
  let tilt = 0;

  function layout() {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (!W || !H) return;
    const style = getComputedStyle(stage);
    const top = parseFloat(style.paddingTop);
    const bottom = H - parseFloat(style.paddingBottom);
    tall = W / H < 0.95;
    set = tall ? pictures.barp : pictures.bar;
    const pod = middle(set.keys.play);
    const body = 0.163 / pictures.phone.width; // the phone's width on its picture
    const face = middle(pictures.phone.screen);
    if (tall) {
      const w = Math.min(W * 1.06, (bottom - top) * (W > 600 ? 0.78 : 0.68));
      const h = w / set.aspect;
      bar = { w, h, x: W / 2 - pod[0] * w, y: bottom - 84 - h * 0.27 - pod[1] * h };
      const podTop = bar.y + h * 0.3;
      const pw = Math.min(W * 0.93, (podTop - top) * 1.3) / body;
      const ph = pw / pictures.phone.aspect;
      const cy = mix(top + ph * 0.3, podTop - h * 0.13 - ph * 0.3, 0.6);
      phone = { w: pw, h: ph, x: W / 2 - face[0] * pw, y: cy - face[1] * ph };
      vanish = [W * 0.46, phone.y + ph * 0.04];
      focal = W * 1.15;
    } else {
      const w = Math.max(W * 1.26, H * 2);
      const h = w / set.aspect;
      bar = { w, h, x: W * 0.225 - pod[0] * w, y: bottom - h * 0.235 - pod[1] * h };
      const pw = Math.min(W * 0.5, (bottom - top) * 1.02) / body;
      const ph = pw / pictures.phone.aspect;
      const room = bar.y + h * 0.4;
      phone = { w: pw, h: ph, x: W * 0.625 - face[0] * pw, y: mix(top, room, 0.47) - face[1] * ph };
      vanish = [W * 0.235, mix(top, room, 0.4)];
      focal = W * 0.5;
    }

    // the phone's screen
    const quad = pictures.phone.screen.map((p) => place(p, phone));
    const sw = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]);
    const sh = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]);
    const glass = inside.parentElement!;
    glass.style.width = `${sw}px`;
    glass.style.height = `${sh}px`;
    glass.style.borderRadius = `${pictures.phone.radius * sw}px`;
    glass.style.transform = layOn(sw, sh, quad);
    dash.refit();

    // the keys
    KEYS.forEach((k, i) => {
      const q = set.keys[k].map((p) => place(p, bar));
      const [x, y] = middle(q);
      const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
      const h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
      tilt = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]);
      const s = buttons[i].style;
      s.width = `${w}px`;
      s.height = `${h}px`;
      s.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${tilt}rad)`;
      keyAt.set([(x - bar.x) / bar.w, (y - bar.y) / bar.h, w / 2 / bar.w, h / 2 / bar.h], i * 4);
    });
    // the strip of lights above them, on the pod
    const [a, , c] = set.keys.prev.map((p) => place(p, bar));
    const b = place(set.keys.next[1], bar);
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const key = Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.4;
    presses.style.fontSize = `${clamp(size / 13.4, 9, 17)}px`;
    presses.style.width = `${size}px`;
    presses.style.transform = `translate(${a[0]}px, ${a[1] - key * (tall ? 0.6 : 0.62)}px) rotate(${tilt}rad)`;
    led.style.transform = `translate(${b[0] + key * 0.12}px, ${b[1] - key * 0.28}px)`;
    stage.style.setProperty('--pod-end', `${a[1] + key * 1.9}px`);
    stage.toggleAttribute('data-tall', tall);
    // where there is no live picture, the parts are ordinary images in the same places
    for (const [name, b] of [
      ['bar', bar],
      ['phone', phone],
    ] as const)
      stage.style.setProperty(`--${name}`, `${b.x}px ${b.y}px / ${b.w}px ${b.h}px`);
  }
  const watcher = new ResizeObserver(layout);
  watcher.observe(stage);
  layout();

  /* ---------- drawing ---------- */

  const pace = new Pace();
  let painter: Painter | undefined;
  let paint: ((time: number) => void) | undefined;
  let loadedTall: boolean | undefined;

  async function prepare() {
    const p = new Painter($<HTMLCanvasElement>('.stage__canvas', stage));
    const road = p.program(ROAD);
    const cockpit = p.program(COCKPIT);
    const far = p.surface();
    const [phoneAt, phoneLight] = await Promise.all([
      p.texture('live/bike/phone.webp'),
      p.texture('live/bike/phone-light.webp', true),
    ]);
    let barAt: WebGLTexture;
    let barLight: WebGLTexture;
    const loadBar = async () => {
      const name = tall ? 'barp' : 'bar';
      loadedTall = tall;
      [barAt, barLight] = await Promise.all([
        p.texture(`live/bike/${name}.webp`),
        p.texture(`live/bike/${name}-light.webp`, true),
      ]);
    };
    await loadBar();
    if (gone) return;
    painter = p;
    const lamps = new Float32Array(8);
    const box = (b: Box) => [b.x, b.y, b.w, b.h];
    paint = (time) => {
      if (loadedTall !== tall) loadBar();
      p.size(stage.clientWidth, stage.clientHeight, pace.density(true));
      p.target(far, 0.72);
      p.draw(road, {
        uVanish: vanish,
        uFocal: focal,
        uDist: ride.metres,
        uRoll: ride.lean * 0.62,
        uBend: ride.bend,
        uHeading: ride.heading,
        uTime: time,
      });
      lamps.fill(0);
      const into = ride.metres % GAP;
      for (let z = GAP - into; z > -14; z -= GAP) lampMix(z, lamps);
      p.target(null);
      const g = 1.15;
      p.draw(cockpit, {
        uRoad: far.texture,
        uBar: barAt,
        uBarLight: barLight,
        uPhone: phoneAt,
        uPhoneLight: phoneLight,
        uBarBox: box(bar),
        uPhoneBox: box(phone),
        uLamps: lamps,
        uGlow: dash.light.map((v) => v * g),
        uKeys: keyAt,
        uDown: down,
        uTilt: tilt,
        uTime: time,
      });
      if (!stage.hasAttribute('data-drawn')) stage.setAttribute('data-drawn', '');
    };
  }
  prepare().catch((problem) => {
    console.warn('The live ride could not start, showing a picture instead.', problem);
    stage.setAttribute('data-still-only', '');
  });

  /* ---------- time ---------- */

  let last = 0;
  let raf = 0;
  let seen = true;
  const sight = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) wake();
  });
  sight.observe(stage);

  function frame(now: number) {
    raf = 0;
    if (gone || !seen || document.hidden) return ((last = 0), undefined);
    const ms = last ? now - last : 16;
    last = now;
    const seconds = Math.min(0.05, ms / 1000);
    const time = now / 1000;
    ride.go(seconds, time, !calm.matches);
    for (let i = 0; i < 3; i++)
      down[i] += ((held[i] ? 1 : 0) - down[i]) * (1 - Math.exp(-seconds * (held[i] ? 42 : 20)));
    dash.frame(seconds, ride);
    if (paint) {
      paint(time);
      pace.note(ms);
    }
    raf = requestAnimationFrame(frame);
  }
  const wake = () => {
    if (!raf && !gone) raf = requestAnimationFrame(frame);
  };
  stage.setAttribute('data-awake', '');
  document.addEventListener('visibilitychange', wake);
  wake();

  return {
    /** Arrow keys and the like, while this page is the one on show. */
    key(e: KeyboardEvent) {
      const i = { ArrowLeft: 0, ArrowRight: 2 }[e.key] ?? (e.key === ' ' || e.key === 'Enter' ? 1 : -1);
      if (i < 0) return false;
      if (!e.repeat) press(i);
      return true;
    },
    stop() {
      gone = true;
      cancelAnimationFrame(raf);
      clearTimeout(counting);
      pending.forEach(clearTimeout);
      watcher.disconnect();
      sight.disconnect();
      document.removeEventListener('visibilitychange', wake);
      painter?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
