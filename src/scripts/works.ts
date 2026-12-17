/*
 * /how-it-works. The room stays in view while the cards go by; each card takes over a different
 * part of it: one light, the faders, the clock, the lamp, the depth picture.
 */
import type { LightId } from '../content/lights';
import { LIGHTS } from '../content/lights';
import { lightAt, minuteInBengaluru } from '../lib/light';
import { $, $$, buzz, calm, clamp, file, mark } from './dom';
import { startParts } from './parts';
import { DAY, levelsOf, mixOf, WARM, type Levels } from './room/lights';
import { Dial } from './works/dial';
import { Fader } from './works/fader';
import { Stage } from './works/stage';

type Step = 'opening' | 'alone' | 'faders' | 'clock' | 'lamp' | 'depth';

const box = $('[data-box]');
const opening = $('.opening');
const steps = $$('[data-step]');
const after = $('.after');
const sheets = Object.fromEntries($$('[data-light]', box).map((e) => [e.dataset.light!, e])) as Record<
  LightId,
  HTMLElement
>;
const depth = $<HTMLImageElement>('.box__depth');
const tall = matchMedia('(max-aspect-ratio: 9/10), (max-width: 760px)');

const shape = () => box.toggleAttribute('data-tall', tall.matches);
shape();
const stage = new Stage(box, $('.box__live'), sheets, depth);
tall.addEventListener('change', () => {
  shape();
  stage.hang(joined);
});

const none: Levels = { sky: 0, sun: 0, gold: 0, bulb: 0, screens: 0 };
/** A mix that shows off most of them. */
const TOGETHER: Levels = { sky: 0.2, sun: 0, gold: 0.75, bulb: 0.55, screens: 0.7 };
let at: Step = 'opening';
/** How far the sheets have come together, from 0 to 1. */
let joined = 0;

/* ---------- one light at a time ---------- */

let only: LightId = 'sky';
const alone = $$<HTMLButtonElement>('[data-alone]');
function see(id: LightId) {
  only = id;
  for (const b of alone) b.setAttribute('aria-pressed', String(b.dataset.alone === id));
  stage.goal = mixOf({ ...none, [id]: 1 });
  stage.power = id === 'screens' ? 1 : 0;
  stage.wake();
}
for (const b of alone) b.addEventListener('click', () => see(b.dataset.alone as LightId));

/* ---------- the faders ---------- */

const levels: Levels = { ...none };
let tint = WARM;
const faders = Object.fromEntries(
  $$('[data-fader]').map((slot) => {
    const id = slot.dataset.fader as LightId;
    return [
      id,
      new Fader(slot, (level) => {
        showing = 0;
        levels[id] = level;
        mixFaders();
      }),
    ];
  }),
) as Record<LightId, Fader>;

function mixFaders() {
  stage.goal = mixOf(levels, tint);
  stage.power = Math.min(1, levels.screens * 1.6);
  stage.wake();
}

let showing = 0;
let shown = false;
/** Brings the faders up one after another, once, so it's plain what they do. */
function riseFaders() {
  Object.assign(levels, none);
  for (const { id } of LIGHTS) faders[id].show(0);
  const goal = TOGETHER;
  const order: LightId[] = ['screens', 'bulb', 'gold', 'sky'];
  const put = (t: number) => {
    order.forEach((id, i) => {
      const own = clamp((t - i * 0.42) / 0.75, 0, 1);
      levels[id] = goal[id] * (1 - (1 - own) ** 3);
      faders[id].show(levels[id]);
    });
    mixFaders();
  };
  if (calm.matches || shown) return put(9);
  shown = true;
  const mine = ++turnOfShow;
  showing = mine;
  const start = performance.now() + 250;
  const frame = (now: number) => {
    if (showing !== mine || at !== 'faders') return;
    put((now - start) / 1000);
    if (now - start < 2300) requestAnimationFrame(frame);
    else showing = 0;
  };
  requestAnimationFrame(frame);
}
let turnOfShow = 0;

for (const b of $$<HTMLButtonElement>('[data-tint]'))
  b.addEventListener('click', () => {
    tint = b.dataset.tint!;
    for (const other of $$('[data-tint]')) other.setAttribute('aria-pressed', String(other === b));
    const slot = $('[data-fader="bulb"]').parentElement!;
    slot.style.setProperty('--tint', tint);
    if (levels.bulb < 0.35) {
      levels.bulb = 0.8;
      faders.bulb.show(0.8);
    }
    showing = 0;
    mixFaders();
  });

/* ---------- the clock ---------- */

const meters = $$('[data-level]');
const dial = new Dial($('[data-dial]'), (minute) => {
  turning = false;
  timeIs(minute);
});
function timeIs(minute: number) {
  const mix = DAY[lightAt(minute)];
  stage.goal = mix;
  stage.power = 1;
  const to = levelsOf(mix);
  for (const m of meters) m.style.setProperty('--level', to[m.dataset.level as LightId].toFixed(3));
  stage.wake();
}
const toNow = () => {
  turning = false;
  dial.show(minuteInBengaluru());
  timeIs(dial.minute);
};
$('[data-now]').addEventListener('click', toNow);

let turning = false;
let turned = false;
/** The first time, a whole day goes by in a few seconds and stops at now. */
function passDay() {
  const now = minuteInBengaluru();
  dial.show(now);
  timeIs(now);
  if (calm.matches || turned) return;
  turned = turning = true;
  const start = performance.now() + 500;
  const frame = (ms: number) => {
    if (!turning || at !== 'clock') return void (turning = false);
    const t = clamp((ms - start) / 9000, 0, 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    dial.show((now + eased * 1440) % 1440);
    timeIs(dial.minute);
    if (t < 1) requestAnimationFrame(frame);
    else toNow();
  };
  requestAnimationFrame(frame);
}

/* ---------- the lamp ---------- */

const lamps = $$('.lamps i');
const bulb = $<HTMLButtonElement>('.box__bulb');
const push = () => {
  stage.swingSpeed += stage.swing >= 0 && stage.swingSpeed >= 0 ? 1.05 : -1.05;
  stage.wake();
};
$('[data-push]').addEventListener('click', push);

function holdBulb() {
  let offset = 0;
  let far = 0;
  let trail: [number, number][] = [];
  const angle = (e: PointerEvent) => {
    const r = box.getBoundingClientRect();
    const [x, y] = stage.hook();
    return clamp(Math.atan2(e.clientX - r.left - x, Math.max(50, e.clientY - r.top - y)), -0.34, 0.34);
  };
  bulb.addEventListener('pointerdown', (e) => {
    bulb.setPointerCapture(e.pointerId);
    stage.held = true;
    stage.swingSpeed = 0;
    offset = angle(e) - stage.swing;
    trail = [[e.timeStamp, stage.swing]];
    far = 0;
    bulb.setAttribute('data-used', '');
    stage.wake();
  });
  bulb.addEventListener('pointermove', (e) => {
    if (!stage.held) return;
    stage.swing = clamp(angle(e) - offset, -0.34, 0.34);
    far = Math.max(far, Math.abs(stage.swing - trail[0][1]));
    trail.push([e.timeStamp, stage.swing]);
    if (trail.length > 6) trail.splice(1, 1);
  });
  const release = () => {
    if (!stage.held) return;
    stage.held = false;
    const end = trail[trail.length - 1];
    const before = trail[Math.max(1, trail.length - 4)] ?? trail[0];
    const time = (end[0] - before[0]) / 1000;
    stage.swingSpeed = time > 0.004 ? clamp((end[1] - before[1]) / time, -2.4, 2.4) : 0;
    if (far < 0.012) push();
    buzz(6);
    stage.wake();
  };
  bulb.addEventListener('pointerup', release);
  bulb.addEventListener('pointercancel', release);
  // the keyboard presses it
  bulb.addEventListener('click', (e) => !e.detail && push());
}
holdBulb();

/* ---------- depth ---------- */

const deep = $<HTMLInputElement>('[data-depth]');
deep.addEventListener('change', () => {
  depth.src ||= file(depth.dataset.src!);
  box.toggleAttribute('data-depth-on', deep.checked);
});
/** Nobody has moved the room yet, so it sways a little by itself. */
let untouched = true;
const lookAround = (e: PointerEvent) => {
  if (calm.matches || at !== 'depth') return;
  untouched = false;
  const r = box.getBoundingClientRect();
  stage.parallaxTo = [
    clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * -0.11,
    clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5) * 0.06,
  ];
  stage.wake();
};
if (matchMedia('(hover: hover) and (pointer: fine)').matches)
  addEventListener('pointermove', lookAround, { passive: true });
else {
  box.addEventListener('pointerdown', lookAround, { passive: true });
  box.addEventListener('pointermove', lookAround, { passive: true });
}

/* ---------- where you are ---------- */

const enter: Record<Step, () => void> = {
  opening: () => {
    stage.goal = mixOf(TOGETHER);
    stage.power = 1;
  },
  alone: () => see(only),
  faders: riseFaders,
  clock: passDay,
  lamp: () => {
    stage.goal = { ...DAY.evening, shade: 0 };
    stage.power = 1;
    if (!calm.matches && !stage.swing) stage.swingSpeed = 1.1;
  },
  depth: () => {
    stage.goal = { ...DAY.day, shade: 0 };
    stage.power = 1;
  },
};

stage.tick = (now) => {
  // the top line reads dark on a bright wall
  const l = stage.levels();
  mark('data-wall', at !== 'opening' && l.sky + l.sun * 0.5 > 0.62 ? 'bright' : null);
  if (at === 'lamp') {
    const weights = stage.lamps();
    lamps.forEach((l, i) => l.style.setProperty('--share', weights[i].toFixed(3)));
    const [x, y] = stage.bulb();
    bulb.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  if (at !== 'depth') stage.parallaxTo = [0, 0];
  else if (untouched && !calm.matches) {
    stage.parallaxTo = [Math.sin(now * 0.9) * 0.05, Math.cos(now * 0.6) * 0.012];
    return true;
  }
};

function follow() {
  const h = innerHeight;
  // the sheets come together while the first screen scrolls away
  const o = opening.getBoundingClientRect();
  const scrolled = clamp(-o.top / Math.max(1, o.height - h), 0, 1);
  const t = calm.matches ? Math.round(scrolled) : scrolled;
  if (t !== joined) {
    joined = t;
    stage.hang(t);
    stage.wake();
  }
  // on a wide window they fly over the words; on a phone the words have their own place
  opening.toggleAttribute('data-leaving', t > 0.1 && !tall.matches);

  // a card takes over once it is well under the room, so the one before can be used to its last button
  const under = box.offsetHeight;
  const line = tall.matches ? under + (h - under) * 0.45 : h * 0.62;
  let here: Step = 'opening';
  for (const s of steps) if (s.getBoundingClientRect().top < line) here = s.dataset.step as Step;
  if (here !== at) {
    at = here;
    box.dataset.at = at;
    enter[at]();
    stage.wake();
  }
  // nothing to draw once the wall covers it, and the top line makes room for its words
  const wall = after.getBoundingClientRect().top;
  box.toggleAttribute('data-covered', wall < 4);
  mark('data-top', wall < 60 ? 'wall' : 'room');
}
addEventListener('scroll', follow, { passive: true });
addEventListener('resize', follow);
box.dataset.at = at;
enter.opening();
dial.show(minuteInBengaluru());
follow();

for (const link of $$<HTMLAnchorElement>('a[href^="#"]'))
  link.addEventListener('click', () => setTimeout(follow, 50));

/* ---------- the route from a file to a screen ---------- */

const pocket = $('.pocket');
let loadingAgain = 0;
startParts($('[data-parts]'), {
  element: pocket,
  stay: 4600,
  arrive: () => {
    clearTimeout(loadingAgain);
    if (calm.matches) return;
    const steps = [0, 1, 2, 3];
    const next = () => {
      const step = steps.shift()!;
      pocket.dataset.pocket = String(step);
      if (steps.length) loadingAgain = window.setTimeout(next, step ? 1150 : 260);
    };
    next();
  },
});

new IntersectionObserver(
  (seen) => {
    for (const s of seen) if (s.isIntersecting) s.target.setAttribute('data-seen', '');
  },
  { threshold: 0.3 },
).observe($('.weight ul'));

/* ---------- start ---------- */

stage.start().catch((problem) => {
  console.warn('The live room could not start, showing pictures instead.', problem);
  box.setAttribute('data-still-only', '');
});
Object.assign(window, { works: { stage, mixOf, none, go: (s: Step) => enter[s]() } });
