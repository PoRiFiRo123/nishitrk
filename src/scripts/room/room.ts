/*
 * The live room: keeps the picture in step with where you are on the page, the light you picked
 * and whatever you touch. Draws only when something changes.
 */
import room from '../../content/room.json';
import { lightAt, minuteInBengaluru, type Light } from '../../lib/light';
import { $, $$, calm, clamp, file, mark, root } from '../dom';
import { placeCable, sendPulse } from './cable';
import { between, CLOSE, marks, measure, noteRest, viewOf, whereabouts, win, type Place } from './camera';
import { RoomRenderer, type CloseUp, type Device, type Rect } from './gl';
import { colour, DAY, hsl, MOVING, SCENES, type Mix, type RGB } from './lights';
import { Pace } from './pace';
import { clockFace, drawDisplay, halfDay } from './screens';
import { show, state } from './state';
import { fillTerminal, playTerminal, printing, TERMINAL } from './terminal';
import { connect, drawWires, linking, paintDesk, refreshDesk, setUpWires, stopLinking } from './wires';

const canvas = $<HTMLCanvasElement>('#room');
const pace = new Pace();

/* ---------- light ---------- */

/** Every stop has its own time of day. */
const HOUR: Partial<Record<Place, keyof typeof DAY>> = {
  frame: 'morning',
  boomi: 'work',
  'trading-bot': 'market',
  'paisa-pulse': 'day',
  motoplay: 'gold',
  'room-lights': 'evening',
  'lg-tv-os': 'night',
  contact: 'evening',
};
/** Places where the bulb is in view. */
const BULB_IN_VIEW: Place[] = ['hero', 'room-lights', 'contact', 'foot'];
const LAMP = '#ff9c46';

const picked = (): Light => (state.pick === 'now' ? lightAt(minuteInBengaluru()) : state.pick);
const scale = (c: RGB, k: number) => c.map((x) => x * k) as RGB;
const black: RGB = [0, 0, 0];

function lightNow(): Mix {
  if (linking.on) {
    const play = SCENES.Boomi;
    const bulb = linking.bulbLit ? scale(play.at(0), play.strength) : black;
    return { ...DAY.evening, sky: play.sky!, bulb, glow: 1.1 };
  }
  const { at } = state;
  let light: Mix;
  if (at === 'foot') {
    light =
      state.bulbOn === false
        ? { ...DAY.night, bulb: black, glow: 1.2, sky: scale(DAY.night.sky, 0.55) }
        : { ...DAY.evening };
  } else light = { ...DAY[HOUR[at] ?? picked()] };

  // the low sun misses the bike's corner on a tall screen
  if (at === 'motoplay' && win.portrait) light = { ...light, sky: scale(light.sky, 2.1), exposure: 1.12 };

  if (BULB_IN_VIEW.includes(at)) {
    if (state.scene && (at !== 'hero' || state.bulbOn)) {
      const play = SCENES[state.scene];
      const shade = play ? play.at(calm.matches ? 1 : state.now) : colour(hsl(state.hue, 1, 0.56));
      light = {
        ...DAY.evening,
        sky: play?.sky ?? DAY.evening.sky,
        bulb: scale(shade, play?.strength ?? 2),
        glow: 1,
      };
    }
    if (state.bulbOn === false) {
      if (light.bulb[0] > 1) light.sky = scale(light.sky, 1.7);
      light.bulb = black;
    } else if (state.bulbOn && !state.scene && light.bulb[0] < 0.2) light.bulb = colour(LAMP, 1.2);
  } else if (state.bulbHere) {
    light.bulb = colour(LAMP, 1.3);
    light.contrast = Math.max(light.contrast, 0.2);
  }
  return light;
}

/** Puts the buttons, the page's colours and the light in step. */
export function sync() {
  const { scene } = state;
  for (const b of $$('[data-light].chip'))
    b.setAttribute('aria-pressed', String(!scene && state.pick === b.dataset.light));
  for (const b of $$('[data-scene]'))
    b.setAttribute('aria-pressed', String(scene === b.dataset.scene && state.bulbOn !== false));
  const lit = !!state.renderer && Math.max(...lightNow().bulb) > 0.15;
  $('.bulb').setAttribute('aria-pressed', String(lit));
  $('.rocker').setAttribute('aria-checked', String(state.bulbOn !== false));

  const playing = !!scene && state.bulbOn !== false;
  const dark = playing || ['gold', 'evening', 'night'].includes(picked());
  mark('data-tone', dark ? 'dark' : 'light');
  const button = linking.on
    ? SCENES.Boomi.button
    : scene === 'hue'
      ? hsl(state.hue, 1, 0.6)
      : (SCENES[scene ?? '']?.button ?? '#ffb45e');
  root.style.setProperty('--lamp', button);
  if (!MOVING.includes(scene ?? '')) $('.bulb').style.removeProperty('--lamp');
  state.redraw = true;
}

const setInk = (ink: 'dark' | 'light') => {
  if (root.dataset.ink === ink) return;
  root.dataset.ink = ink;
  $<HTMLMetaElement>('meta[name=theme-color]').content = ink === 'dark' ? '#d9d6d0' : '#3c272b';
};

export function flipBulb() {
  if (!BULB_IN_VIEW.includes(state.at)) state.bulbHere = !state.bulbHere;
  else {
    state.bulbOn = !(Math.max(...lightNow().bulb) > 0.15);
    if (!state.bulbOn && state.at === 'hero') state.scene = null;
    $('.spot__tip')?.remove();
  }
  sync();
}

/* ---------- arriving somewhere ---------- */

const darkPhone = () => {
  const hour = state.at === 'foot' ? 'night' : (HOUR[state.at] ?? picked());
  return ['gold', 'evening', 'night'].includes(hour) || (!!state.scene && state.bulbOn !== false);
};

export function arrive(place: Place, keepScreens = false) {
  state.at = place;
  const byDay = ['morning', 'day'].includes(picked()) && !(state.scene && state.bulbOn !== false);
  const deskWork = place === 'boomi' || (place === 'hero' && (byDay || state.scene === 'Boomi'));
  if (place === 'hero') {
    // by day the big screen shows work, after dark it shows the game
    const spot = $('.spot[data-at=monitor]');
    spot.dataset.stop = byDay ? 'boomi' : 'lg-tv-os';
    spot.dataset.pick = byDay ? '' : 'veldora';
    $('span', spot).textContent = byDay ? 'Boomi' : 'Veldora';
  }
  show('phone', darkPhone() && place !== 'paisa-pulse' ? 3 : 0);
  if (keepScreens) return;

  show('monitor', deskWork ? 1 : 0);
  show('bike', 0);
  show(
    'frame',
    ({ frame: 1, 'room-lights': 3, 'lg-tv-os': 4, contact: 5 } as Partial<Record<Place, number>>)[place] ?? 0,
  );
  // every switch starts at its first choice, unless you came for the other project on that device
  for (const s of $$('.switch, .duo')) {
    const here = s.closest<HTMLElement>('.stop')!.dataset.stop === place;
    const wanted = here && state.wanted && $$(`[data-pick="${state.wanted}"]`, s)[0];
    const b = wanted || $('button', s);
    choose(s, b);
    if (here && s.classList.contains('duo')) present(s, b);
  }
  state.wanted = '';
  if (state.renderer) {
    CLOSE[place].forEach((name) => state.renderer!.closeUp(name));
    state.renderer.trim([...CLOSE[place], ...state.closeUps]);
  }
  mark('data-clock', HOUR[place] && place !== 'contact' ? 'tour' : 'live');
  sync();
}

/* ---------- the clock in the top line ---------- */

const clock = $('#clock');
let clockAt: number | null = null;
function tickClock(dt: number) {
  if (linking.on) {
    const text = `${linking.reached} of ${linking.count} connected`;
    if (clock.textContent !== text) clock.textContent = text;
    clockAt = null;
    return true;
  }
  const hour = state.at !== 'contact' ? HOUR[state.at] : undefined;
  const goal = hour ? DAY[hour].minute : minuteInBengaluru();
  if (clockAt === null || calm.matches) clockAt = goal;
  const left = goal - clockAt;
  clockAt = Math.abs(left) < 1 ? goal : clockAt + left * (1 - Math.exp(-dt * 5));
  const minute = Math.round(clockAt);
  const text = `${clockFace(minute)} ${halfDay(minute)}`;
  if (clock.textContent !== text) clock.textContent = text;
  return Math.abs(left) >= 1;
}

/* ---------- moving ---------- */

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function moveCamera(goal: Rect, dt: number): boolean {
  if (!state.camera) {
    state.camera = { ...goal };
    return true;
  }
  const { flight, camera } = state;
  if (flight) {
    const t = (state.now - flight.start) / flight.time;
    if (t < 1) {
      Object.assign(camera, between(flight.from, goal, ease(t)));
      if (t > 0.62) mark('data-flying', null);
      return true;
    }
    state.flight = null;
    mark('data-flying', null);
  }
  const k = calm.matches ? 1 : 1 - Math.exp(-dt * 9);
  let moving = false;
  for (const part of ['x', 'z', 'hw', 'hh'] as const) {
    const left = goal[part] - camera[part];
    if (Math.abs(left) > 2e-4) moving = true;
    camera[part] += left * k;
  }
  return moving;
}

/** The pendant: a damped pendulum, 0.82 m long, pushed by the pointer. */
function swing(dt: number) {
  if (state.held) return true;
  if (Math.abs(state.swing) < 4e-4 && Math.abs(state.swingSpeed) < 4e-3) {
    state.swing = state.swingSpeed = 0;
    return false;
  }
  // small swings die down sooner, so the room can rest
  const reach = Math.hypot(state.swing, state.swingSpeed / 3.45);
  const drag = 0.42 + 1.4 * Math.exp(-reach / 0.02);
  for (let i = 0; i < 4; i++) {
    state.swingSpeed += ((-11.9 * Math.sin(state.swing) - drag * state.swingSpeed) * dt) / 4;
    state.swing += (state.swingSpeed * dt) / 4;
  }
  return BULB_IN_VIEW.includes(state.at);
}

const GLOW: Record<Device, { tint: RGB; strength: number }> = {
  monitor: { tint: colour('#4f9bff'), strength: 2.4 },
  frame: { tint: colour('#ffb97a'), strength: 0.22 },
  phone: { tint: colour('#8f86ff'), strength: 0.36 },
  bike: { tint: colour('#9fdcd6'), strength: 0.16 },
};
let glow = 0.3;
const setGlow = (value: number) => {
  glow = value;
  for (const [device, g] of Object.entries(GLOW))
    state.glow[device as Device] = scale(g.tint, g.strength * glow);
};

function fadeLight(goal: Mix, dt: number): boolean {
  const { light } = state;
  const slow = 1 - Math.exp(-dt * (calm.matches ? 60 : 3.6));
  const quick = 1 - Math.exp(-dt * 14);
  let moving = false;
  for (const name of ['sky', 'sun', 'gold', 'bulb'] as const)
    for (let i = 0; i < 3; i++) {
      const left = goal[name][i] - light[name][i];
      if (Math.abs(left) > 1.5e-3) moving = true;
      light[name][i] += left * (name === 'bulb' && state.scene ? quick : slow);
      if (light[name][i] < 1e-4) light[name][i] = 0;
    }
  const shade = state.at === 'hero' || state.at === 'foot' ? goal.shade : 0;
  for (const [name, to] of [
    ['exposure', goal.exposure],
    ['shade', shade],
    ['contrast', goal.contrast],
  ] as const) {
    const left = to - light[name];
    if (Math.abs(left) > 2e-3) moving = true;
    light[name] += left * slow;
  }
  setGlow(glow + (goal.glow - glow) * slow);
  return moving;
}

function fadeScreens(dt: number) {
  let moving = false;
  for (const s of Object.values(state.screens)) {
    if (!s.fade) continue;
    s.fade = Math.min(1, s.fade + dt * (calm.matches ? 60 : 3.2));
    if (s.fade === 1) {
      s.a = s.b;
      s.fade = 0;
    }
    moving = true;
  }
  return moving;
}

/* ---------- every frame ---------- */

/** Puts everything where it is heading, at once. Used while nobody can see the room. */
function settle(view: Rect) {
  if (!state.flight) state.camera = { ...view };
  state.light = structuredClone(lightNow());
  if (state.at !== 'hero' && state.at !== 'foot') state.light.shade = 0;
  setGlow(state.light.glow);
  for (const s of Object.values(state.screens)) {
    s.a = s.b = s.to;
    s.fade = 0;
  }
}

let last = 0;
let wasMoving = false;
let lampTime = 0;
let odd = false;

function loop(ms: number) {
  requestAnimationFrame(loop);
  const gap = ms - last;
  last = ms;
  const dt = Math.min(0.05, gap / 1000 || 0.016);
  state.now = ms / 1000;
  const { renderer } = state;
  // the projects panel covers the room: hold still behind it
  if (document.hidden || (root.dataset.panelState && !state.redraw)) return;
  let moving = tickClock(dt);
  if (!renderer?.ready) return;

  const { view, at, next } = whereabouts();
  if (at !== state.at) {
    state.bulbHere = false;
    arrive(at);
  }
  state.closeUps =
    linking.on && linking.wide ? [] : ([...new Set([...CLOSE[at], ...CLOSE[next]])] as CloseUp[]);

  // nothing to draw while the wall covers the whole window
  if (scrollY > marks.wall[0] + 4 && scrollY + innerHeight < marks.wall[1] - 4) {
    settle(view);
    wasMoving = false;
    return;
  }

  moving = moveCamera(linking.on && linking.wide ? viewOf('hero') : view, dt) || moving;
  for (const i of [0, 1] as const) {
    const left = state.parallaxTo[i] - state.parallax[i];
    if (Math.abs(left) > 2e-5) moving = true;
    state.parallax[i] += left * (1 - Math.exp(-dt * 6));
  }
  moving = swing(dt) || moving;
  const goal = lightNow();
  setInk(linking.on ? 'light' : goal.ink);
  moving = fadeLight(goal, dt) || moving;
  moving = fadeScreens(dt) || moving;
  printing();
  moving = renderer.isFadingIn(state.closeUps) || linking.on || moving;

  // a colour scene on its own drifts slowly: half the frames are plenty
  const drifting = MOVING.includes(state.scene ?? '') && state.bulbOn !== false && BULB_IN_VIEW.includes(at);
  if (drifting && !calm.matches) {
    if (state.now - lampTime > 0.12) {
      lampTime = state.now;
      tintBulbButton();
    }
    odd = !odd;
    if (!moving && odd) state.redraw = true;
  }

  const settled = wasMoving && !moving; // draw the last frame sharp
  if (moving || settled || state.redraw) {
    state.redraw = false;
    // the canvas reaches below the visible part of the window, where the address bar folds away
    const c = state.camera!;
    const hh = (c.hh * win.canvas) / win.height;
    renderer.resize(win.width, win.canvas, pace.density(moving));
    renderer.draw(
      {
        ...state,
        camera: { x: c.x, z: c.z + c.hh - hh, hw: c.hw, hh },
        portrait: win.portrait,
      },
      state.now,
    );
    placeSpots();
    placeCable(state.at === 'trading-bot' && !linking.on && !state.flight, project);
    if (linking.on) drawWires();
    if (moving && wasMoving) pace.note(gap);
    if (pace.hopeless) return photos();
  }
  if (!moving) pace.rest();
  wasMoving = moving;
}

function tintBulbButton() {
  const { bulb } = state.light;
  const top = Math.max(...bulb, 1e-3);
  const hex = bulb.map((x) =>
    Math.round(255 * clamp((x / top) * 0.82 + 0.18, 0, 1) ** (1 / 2.2))
      .toString(16)
      .padStart(2, '0'),
  );
  $('.bulb').style.setProperty('--lamp', `#${hex.join('')}`);
}

/* ---------- things you can touch in the picture ---------- */

/** From metres on the wall to pixels in the window. `lift` is how much parallax moves the thing. */
const project = ([x, z]: [number, number], lift = 0): [number, number] => {
  const c = state.camera!;
  return [
    ((x - lift * state.parallax[0] - c.x + c.hw) / (2 * c.hw)) * win.width,
    ((c.z + c.hh - z + lift * state.parallax[1]) / (2 * c.hh)) * win.height,
  ];
};

const spots = $$('.spot').map((element) => {
  const name = element.dataset.at as keyof typeof room.hot;
  const r = room.hot[name];
  const centre: [number, number] =
    name === 'bulb' ? (room.bulb as [number, number]) : [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2];
  return { element, centre, width: r[1] - r[0], height: r[3] - r[2], bulb: name === 'bulb' };
});
const spotLayer = $('.spots');

function placeSpots() {
  const on = state.at === 'hero' && scrollY < win.height * 0.5;
  spotLayer.toggleAttribute('data-off', !on);
  if (!on) return;
  const c = state.camera!;
  for (const s of spots) {
    let { centre } = s;
    if (s.bulb) {
      const [px, pz] = room.pivot;
      const length = pz - centre[1];
      centre = [px + Math.sin(state.swing) * length, pz - Math.cos(state.swing) * length];
    }
    const [x, y] = project(centre, s.bulb ? 0.4 : 0.15);
    const w = Math.max(44, (s.width / (2 * c.hw)) * win.width);
    const h = Math.max(44, (s.height / (2 * c.hh)) * win.height);
    s.element.hidden = x < 6 || x > win.width - 6;
    s.element.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2 + scrollY).toFixed(1)}px)`;
    s.element.style.width = `${w.toFixed(1)}px`;
    s.element.style.height = `${h.toFixed(1)}px`;
  }
}

/** Drag the bulb and let go: it keeps the speed of your hand. A tap switches it. */
function bulbToHold() {
  const bulb = $('.spot[data-at=bulb]');
  let offset = 0;
  let moved = 0;
  let trail: [number, number][] = [];
  const angle = (e: PointerEvent) => {
    const [x, y] = project(room.pivot as [number, number]);
    return clamp(Math.atan2(e.clientX - x, Math.max(60, e.clientY - y)), -0.34, 0.34);
  };
  bulb.addEventListener('pointerdown', (e) => {
    if (!state.renderer?.ready) return;
    bulb.setPointerCapture(e.pointerId);
    state.held = true;
    state.swingSpeed = 0;
    offset = angle(e) - state.swing;
    trail = [[e.timeStamp, state.swing]];
    moved = 0;
  });
  bulb.addEventListener('pointermove', (e) => {
    if (!state.held) return;
    const a = clamp(angle(e) - offset, -0.34, 0.34);
    moved = Math.max(moved, Math.abs(a - trail[0][1]));
    state.swing = a;
    trail.push([e.timeStamp, a]);
    if (trail.length > 6) trail.splice(1, 1);
    $('.spot__tip')?.remove();
  });
  const release = () => {
    if (!state.held) return;
    state.held = false;
    const end = trail[trail.length - 1];
    const before = trail[Math.max(1, trail.length - 4)] ?? trail[0];
    const time = (end[0] - before[0]) / 1000;
    state.swingSpeed = time > 0.004 ? clamp((end[1] - before[1]) / time, -2.4, 2.4) : 0;
    bulb.toggleAttribute('data-dragged', moved > 0.012);
  };
  bulb.addEventListener('pointerup', release);
  bulb.addEventListener('pointercancel', release);
  bulb.addEventListener('click', () => {
    if (bulb.hasAttribute('data-dragged')) return bulb.removeAttribute('data-dragged');
    flipBulb();
    if (!calm.matches) state.swingSpeed += 0.5;
  });
}

/* ---------- going places ---------- */

/** Takes the visitor to a section. Near ones scroll; for far ones the camera flies there directly. */
export function go(id: string, instant = false) {
  const target = document.getElementById(id === 'tour' ? 'stop-frame' : id);
  if (!target) return;
  const top = target.getBoundingClientRect().top + scrollY;
  const y =
    id === 'top'
      ? 0
      : target.classList.contains('stop')
        ? top + (target.offsetHeight - win.height) / 2
        : id === 'contact'
          ? top + noteRest(target)
          : top;
  if (instant || calm.matches) return scrollTo({ top: y, behavior: 'instant' });

  const onWall = (v: number) => v > marks.wall[0] - 40 && v < marks.wall[1] - win.height * 0.5;
  const near = Math.abs(y - scrollY) < win.height * 1.2;
  if (near || (onWall(y) && onWall(scrollY))) return scrollTo({ top: y, behavior: 'smooth' });

  const { camera } = state;
  const fromWall = onWall(scrollY);
  scrollTo({ top: y, behavior: 'instant' });
  if (onWall(y)) {
    $('.sheet').animate(
      [
        { transform: 'translateY(38vh)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 440, easing: 'cubic-bezier(.23,1,.32,1)' },
    );
  } else if (camera) {
    state.flight = { from: { ...camera }, start: state.now, time: 0.85 };
    mark('data-flying', '');
    if (fromWall) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
}

/* ---------- the top line and the dock follow along ---------- */

const tabs = $$('.dock a');
const pill = $('.dock__on');
let current = '';
export function highlight(key: string) {
  if (key === current) return;
  current = key;
  for (const a of tabs) {
    const on = a.dataset.tab === key;
    if (on) {
      a.setAttribute('aria-current', 'true');
      pill.style.width = `${a.offsetWidth}px`;
      pill.style.transform = `translateX(${a.offsetLeft}px)`;
    } else a.removeAttribute('aria-current');
  }
  pill.style.opacity = key ? '1' : '0';
}
export function follow() {
  const y = scrollY;
  mark('data-at-top', y < win.height * 0.45 ? '' : null);
  const behind = (line: number) => line > marks.wall[0] && line < marks.wall[1];
  mark('data-dock', behind(y + innerHeight - 50) ? 'wall' : 'room');
  mark('data-top', behind(y + 30) ? 'wall' : 'room');
  for (const { card, gone } of marks.cards) card.toggleAttribute('data-gone', y > gone);
  let key = '';
  for (const t of marks.tabs) if (y + win.height * 0.45 >= t.y) key = t.key;
  highlight(root.dataset.panelState ? 'projects' : key);
}

/* ---------- switches for what a device shows ---------- */

function slide(group: HTMLElement, to: HTMLElement) {
  for (const b of $$('button', group)) b.setAttribute('aria-pressed', String(b === to));
  if (!to.offsetWidth) return;
  const thumb = $('i', group);
  thumb.style.width = `${to.offsetWidth}px`;
  thumb.style.height = `${to.offsetHeight}px`;
  thumb.style.transform = `translate(${to.offsetLeft}px, ${to.offsetTop}px)`;
}

/** Presses a button of a switch. Where two projects share a device, the card follows along. */
function choose(group: HTMLElement, to: HTMLElement) {
  slide(group, to);
  const id = to.dataset.pick;
  if (!id) return;
  for (const part of $$('[data-for]', group.closest<HTMLElement>('.card')!))
    part.hidden = part.dataset.for !== id;
}

/** Puts what a button stands for on its device. */
function present(group: HTMLElement, button: HTMLElement) {
  const layer = Number(button.dataset.layer);
  show(group.dataset.device as Device, layer);
  if (group.dataset.device === 'monitor' && layer === TERMINAL) playTerminal();
}

/* ---------- browsers without WebGL, and very slow ones: the same room as photographs ---------- */

function photos() {
  state.renderer = null;
  root.dataset.room = 'photos';
  const frame = $('.photo');
  let shown = '';
  const turn = () => {
    const { at } = whereabouts();
    if (at !== state.at) arrive(at);
    const side = win.width / win.height < 0.95 ? 'p' : 'l';
    setInk(at === 'foot' ? 'light' : DAY[HOUR[at] ?? picked()].ink);
    if (at === 'hero' || at === 'foot') root.dataset.light = at === 'foot' ? 'evening' : picked();
    const shared = $$(`.stop[data-stop="${at}"] [data-pick][aria-pressed=true]`)[0]?.dataset.pick;
    const address = at === 'hero' || at === 'foot' ? '' : file(`room/still-${side}-${shared ?? at}.webp`);
    if (address === shown) return;
    shown = address;
    if (!address) {
      (window as unknown as { framePhoto: () => void }).framePhoto();
      $$('div', frame).forEach((d) => d.remove());
      return;
    }
    const image = new Image();
    image.src = address;
    image.decode().then(
      () => {
        if (shown !== address) return;
        const layer = document.createElement('div');
        layer.style.backgroundImage = `url(${address})`;
        frame.append(layer);
        layer
          .animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm.matches ? 1 : 420, easing: 'ease-out' })
          .finished.then(() => $$('div', frame).forEach((d) => d !== layer && d.remove()));
      },
      () => {},
    );
  };
  addEventListener('scroll', turn, { passive: true });
  addEventListener('resize', turn);
  for (const b of $$('.chip[data-light], .duo button')) b.addEventListener('click', turn);
  turn();
  refreshNote();
}

/* ---------- start ---------- */

/** Redraws the note on the wall display. */
export function refreshNote() {
  const picture = drawDisplay(true);
  if (state.renderer) state.renderer.paint('frame', 5, picture);
  else $<HTMLCanvasElement>('.note__mini').getContext('2d')!.drawImage(picture, 0, 0, 640, 375);
  state.redraw = true;
}

let minute = -1;
function refreshDisplay() {
  const now = minuteInBengaluru();
  if (now === minute || !state.renderer) return;
  minute = now;
  state.renderer.paint('frame', 0, drawDisplay(false));
  state.renderer.paint('frame', 5, drawDisplay(true));
  state.redraw = true;
}

function listen() {
  addEventListener(
    'scroll',
    () => {
      follow();
      state.redraw = true;
      if (linking.on && Math.abs(scrollY - linking.scrollY) > 50) stopLinking();
    },
    { passive: true },
  );
  const relayout = () => {
    if (!measure()) return;
    refreshDesk();
    follow();
    current = '';
    follow();
    for (const s of $$('.switch, .duo')) slide(s, $('[aria-pressed=true]', s) ?? $('button', s));
    state.redraw = true;
  };
  addEventListener('resize', relayout);

  for (const b of $$('.chip[data-light]'))
    b.addEventListener('click', () => {
      state.pick = b.dataset.light as Light | 'now';
      state.scene = null;
      state.bulbOn = null;
      arrive(state.at);
    });
  for (const b of $$('[data-scene]'))
    b.addEventListener('click', () => {
      if (linking.on) stopLinking();
      state.scene = b.dataset.scene!;
      state.bulbOn = true;
      arrive(state.at, true);
      sync();
      if (state.scene === 'Boomi') connect(state.at);
    });
  $<HTMLInputElement>('.hue input').addEventListener('input', (e) => {
    state.scene = 'hue';
    state.hue = Number((e.target as HTMLInputElement).value);
    state.bulbOn = true;
    sync();
  });
  $('.bulb').addEventListener('click', flipBulb);
  $('.spot[data-at=switch]').addEventListener('click', flipBulb);
  $('.rocker').addEventListener('click', () => {
    state.bulbOn = state.bulbOn === false;
    sync();
  });
  for (const s of $$('.switch, .duo'))
    s.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      choose(s, b);
      present(s, b);
      measure(true); // the card may have grown
      if (state.at === 'trading-bot') sendPulse();
    });
  for (const s of $$('.spot[data-stop]'))
    s.addEventListener('click', () => {
      state.wanted = s.dataset.pick ?? '';
      go(`stop-${s.dataset.stop}`);
    });
  for (const b of $$('[data-connect]')) b.addEventListener('click', () => connect(state.at));
  bulbToHold();

  if (matchMedia('(hover: hover) and (pointer: fine)').matches)
    addEventListener(
      'pointermove',
      (e) => {
        if (calm.matches) return;
        state.parallaxTo = linking.on
          ? [0, 0]
          : [(e.clientX / innerWidth - 0.5) * -0.075, (e.clientY / innerHeight - 0.5) * 0.04];
      },
      { passive: true },
    );

  setInterval(refreshDisplay, 5000);
  setInterval(() => (state.redraw = true), 15000);
}

const phoneScreens = ['home-light', 'add-light', 'activity-light', 'home-dark', 'add-dark', 'activity-dark'];

export async function startRoom() {
  measure(true);
  follow();
  for (const s of $$('.switch, .duo')) slide(s, $('button', s));
  setUpWires({
    project,
    sync,
    resume: () => {
      arrive(whereabouts().at);
      state.redraw = true;
    },
  });
  listen();
  requestAnimationFrame(loop);

  try {
    const renderer = new RoomRenderer(canvas);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      photos();
    });
    const small = Math.min(innerWidth, innerHeight) < 700;
    renderer.keep = small ? 3 : 6;
    const fonts = [
      '400 40px "Instrument Serif"',
      '500 40px "Inter display"',
      '400 20px "DM Mono"',
      '700 40px Anek',
    ];
    await Promise.all([
      ...fonts.map((f) => document.fonts.load(f, 'A1:₹').catch(() => {})),
      win.portrait ? renderer.loadTall() : renderer.loadWide(small),
      renderer.loadPendant(),
      renderer.loadScreen(
        'frame',
        [null, ...['brief', 'rain', 'cc', 'night'].map((n) => `screens/frame-${n}.webp`), null, null],
        [1280, 750],
      ),
      renderer.loadScreen(
        'phone',
        phoneScreens.map((n) => `shots/paisa-${n}.webp`),
        [603, 1311],
      ),
      renderer.loadScreen('bike', ['shots/moto-ready.webp', 'shots/moto-connected.webp', null], [1080, 607]),
      renderer.loadScreen(
        'monitor',
        ['screens/monitor.webp', null, null, null, null],
        small ? [1536, 648] : [2048, 864],
      ),
    ]);
    state.renderer = renderer;
    refreshDisplay();
    paintDesk(0);
    fillTerminal();
    measure(true);
    follow();
    const here = whereabouts();
    state.closeUps = CLOSE[here.at];
    await Promise.all(CLOSE[here.at].map((name) => renderer.closeUp(name).ready));
    arrive(here.at);
    // start in the light the photo shows, so the live room takes over without a blink
    settle(here.view);
    renderer.ready = true;
    placeSpots();
    root.dataset.room = 'live';
    sync();
    if (!calm.matches && state.at === 'hero') state.swingSpeed = 0.42;

    // then, quietly: the rest of the room, and the close-ups of the first stops
    await (win.portrait ? renderer.loadWide(true) : renderer.loadTall());
    state.redraw = true;
    const late: [Device, number, string][] = [
      ['monitor', 3, 'screens/desk'],
      ['bike', 2, 'shots/rtx-row'],
      ['monitor', 2, 'screens/tv-night'],
    ];
    const first: CloseUp[] = small ? ['frame'] : ['frame', 'monitor', 'pi'];
    for (const name of first) await renderer.closeUp(name).ready;
    for (const [device, layer, name] of late) {
      await renderer.addScreen(device, layer, `${name}.webp`);
      state.redraw = true;
    }
    const then: CloseUp[] = small ? ['phone'] : ['phone', 'bike', 'bulb'];
    for (const name of then) await renderer.closeUp(name).ready;
  } catch (problem) {
    console.warn('The live room could not start, showing photographs instead.', problem);
    photos();
  }
}

/** For checks from the console. */
const skip = () => {
  const { view, at } = whereabouts();
  if (at !== state.at) arrive(at);
  state.flight = null;
  mark('data-flying', null);
  settle(view);
  state.redraw = true;
};
Object.assign(window, { room: { state, win, marks, linking, pace, go, connect, arrive, sync, skip } });
