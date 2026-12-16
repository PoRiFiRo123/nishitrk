/*
 * Where the camera stands. The room is measured in metres: x runs along the wall, z is height.
 * Scrolling walks the camera from stop to stop.
 */
import room from '../../content/room.json';
import { heroView } from '../../lib/hero-view';
import { $, $$, clamp, mix, root, smooth } from '../dom';
import type { CloseUp, Rect } from './gl';

export type Place =
  'hero' | 'frame' | 'boomi' | 'paisa-pulse' | 'motoplay' | 'room-lights' | 'veldora' | 'contact' | 'foot';

const { hot } = room;
const centre = (r: number[]): [number, number] => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2];

/** The window, in pixels. `height` leaves out the address bar; `canvas` is the height without it. */
export const win = { width: 0, height: 0, canvas: 0, safeTop: 0, portrait: false };
/** How much of the width the cards take, and how far the first screen's picture moves down. */
const room4 = { card: 0.35, note: 0.62, desk: 0.64, lift: 0 };

const aspect = () => win.width / win.height;
const below = () => (win.safeTop / win.height) * 0.55;

/** A view that puts `point` at `at` on screen (0 to 1), showing `w` metres across or `h` metres high. */
function look(
  point: [number, number],
  at: [number, number],
  size: { w?: number; h?: number; maxH?: number },
): Rect {
  const a = aspect();
  let w = size.w ?? size.h! * a;
  let h = w / a;
  if (size.maxH && h > size.maxH) {
    h = size.maxH;
    w = h * a;
  }
  if (w > 3.56) {
    w = 3.56;
    h = w / a;
  }
  const x = clamp(point[0] - (at[0] - 0.5) * w, -1.79 + w / 2, 1.79 - w / 2);
  const low = 0.3;
  const high = a < 1 ? 2.57 : 2.34;
  const z = point[1] + (at[1] - 0.5) * h;
  return {
    x,
    z: h > high - low ? (high + low) / 2 : clamp(z, low + h / 2, high - h / 2),
    hw: w / 2,
    hh: h / 2,
  };
}
const beside = (x: number) => Math.max(x, (room4.card + 1) / 2);
const fit = (w: number, h: number, device: number, share: number, free: number) =>
  Math.max(Math.min(w, h * aspect()), device / (share * free));

const VIEWS: Record<Place, () => Rect> = {
  hero: () => heroView(win.width, win.height, win.portrait ? room4.lift : 0),
  frame: () =>
    win.portrait
      ? look(centre(hot.frame), [0.5, 0.31 + below()], { w: 0.45 })
      : look(centre(hot.frame), [beside(0.66), 0.47], { w: fit(0.92, 0.62, 0.37, 0.86, 1 - room4.card) }),
  boomi: () =>
    win.portrait ? look(centre(hot.monitor), [0.5, 0.3 + below()], { w: room4.desk }) : VIEWS.veldora(),
  'paisa-pulse': () =>
    win.portrait
      ? look(centre(hot.phone), [0.5, 0.33 + below()], { h: 0.5 + below() * 0.5 })
      : look(centre(hot.phone), [beside(0.68), 0.47], { h: 0.37 }),
  motoplay: () =>
    win.portrait
      ? look([-0.632, 0.755], [0.5, 0.34 + below()], { w: 0.33 })
      : look([-0.655, 0.765], [beside(0.67), 0.47], { w: fit(0.84, 0.56, 0.2, 0.7, 1 - room4.card) }),
  'room-lights': () =>
    win.portrait
      ? look([0.3, 1.98], [0.56, 0.24 + below()], { w: 0.82 })
      : look([0.4, 2], [beside(0.67), 0.24], { w: 1.9, maxH: 1.25 }),
  veldora: () =>
    win.portrait
      ? look(centre(hot.monitor), [0.5, 0.33 + below()], { w: 0.68 })
      : look(centre(hot.monitor), [beside(0.67), 0.46], { w: fit(1.36, 0.9, 0.84, 0.95, 1 - room4.card) }),
  contact: () =>
    win.portrait
      ? look(centre(hot.frame), [0.5, 0.2 + below()], { w: 0.44 })
      : look(centre(hot.frame), [Math.min(0.3, room4.note / 2), 0.47], {
          w: fit(0.9, 0.6, 0.37, 0.86, room4.note),
        }),
  foot: () => (win.portrait ? look([0, 1.52], [0.5, 0.5], { h: 2.08 }) : VIEWS.hero()),
};
export const viewOf = (place: Place) => VIEWS[place]();

/** Sharper pictures wanted at each place. */
export const CLOSE: Record<Place, CloseUp[]> = {
  hero: [],
  frame: ['frame'],
  boomi: ['monitor', 'frame'],
  'paisa-pulse': ['phone', 'bike'],
  motoplay: ['bike', 'phone'],
  'room-lights': ['bulb', 'frame'],
  veldora: ['monitor'],
  contact: ['frame'],
  foot: [],
};

/* ---------- scroll positions ---------- */

type Key = { y: number; place: Place };
export const marks = {
  stops: [] as Key[],
  /** Top and bottom of the wall that slides over the room. */
  wall: [1e9, 1e9] as [number, number],
  contact: 0,
  foot: 0,
  tabs: [] as { key: string; y: number }[],
};

/** Where the note card sits best, measured from the top of its section. */
export const noteRest = (section: HTMLElement) =>
  Math.max(0, section.offsetHeight - win.height) * (win.portrait ? 1 : 0.5);

/** Reads the layout. Returns false when nothing that matters has changed. */
export function measure(force = false) {
  const height = $('#probe').offsetHeight || innerHeight;
  const canvas = $('.photo').clientHeight || innerHeight;
  const width = $('.photo').clientWidth || innerWidth;
  if (!force && win.width === width && win.height === height && win.canvas === canvas) return false;
  win.width = width;
  win.height = height;
  win.canvas = canvas;
  win.portrait = aspect() < 0.9;
  win.safeTop = parseFloat(getComputedStyle(root).getPropertyValue('--safe-top')) || 0;

  const top = (e: Element) => e.getBoundingClientRect().top + scrollY;
  const gut = parseFloat(getComputedStyle($('.bar')).paddingLeft);
  const card = $('.card').offsetWidth;
  if (card) {
    room4.card = (gut + card) / win.width;
    room4.note = 1 - (gut + $('.note').offsetWidth) / win.width;
    // the ultrawide stays clear of the card below it
    const pin = $('.stop--boomi .stop__pin');
    const taken = $('.card', pin).offsetHeight + parseFloat(getComputedStyle(pin).paddingBottom) - 6;
    room4.desk = clamp(((0.486 * win.height) / taken) * aspect(), 0.5, 0.95);
  }
  room4.lift = 0;
  if (win.portrait) {
    const copy = $('.hero__copy');
    room4.lift = clamp(((top(copy) + copy.offsetHeight + 12) / win.height - 0.372) * 2.08, 0, 0.13);
  }
  root.style.setProperty('--drop', `${((room4.lift / 2.08) * win.height).toFixed(1)}px`);

  marks.stops = [{ y: 0, place: 'hero' }];
  for (const stop of $$('.stop'))
    marks.stops.push({
      y: top(stop) + (stop.offsetHeight - win.height) / 2,
      place: stop.dataset.stop as Place,
    });
  const sheet = $('.sheet');
  const contact = $('#contact');
  marks.wall = [top(sheet), top(sheet) + sheet.offsetHeight];
  marks.contact = top(contact) + noteRest(contact);
  marks.foot = Math.min(top($('.foot')), root.scrollHeight - win.height);
  marks.tabs = [
    { key: 'projects', y: top($('#tour')) - win.height * 0.3 },
    { key: 'experience', y: top($('#experience')) },
    { key: 'skills', y: top($('#skills')) },
    { key: 'contact', y: top(contact) },
  ];
  return true;
}

/** The view halfway between two places, pulling back a little on the way. */
export function between(from: Rect, to: Rect, t: number): Rect {
  const far = Math.hypot(from.x - to.x, from.z - to.z);
  const pull = t > 0 && t < 1 ? Math.sin(Math.PI * t) * Math.min(0.42, far * 0.36) : 0;
  const hw = Math.min(1.78, Math.exp(mix(Math.log(from.hw), Math.log(to.hw), t) + pull));
  const a = aspect();
  const c = { x: mix(from.x, to.x, t), z: mix(from.z, to.z, t), hw, hh: hw / a };
  c.x = clamp(c.x, -1.8 + hw, 1.8 - hw);
  const low = 0.29;
  const high = a < 1 ? 2.58 : 2.34;
  if (c.hh * 2 < high - low) c.z = clamp(c.z, low + c.hh, high - c.hh);
  return c;
}

/** Where the scroll position puts the camera, the place it is at, and the next one. */
export function whereabouts(): { view: Rect; at: Place; next: Place } {
  const y = scrollY;
  let a: Place = 'contact';
  let b: Place = 'foot';
  let t = 0;
  if (y > (marks.wall[0] + marks.wall[1]) / 2) {
    if (marks.foot > marks.contact) t = clamp((y - marks.contact) / (marks.foot - marks.contact), 0, 1);
  } else {
    let i = 0;
    while (i < marks.stops.length - 1 && y >= marks.stops[i + 1].y) i++;
    const from = marks.stops[i];
    const to = marks.stops[Math.min(i + 1, marks.stops.length - 1)];
    [a, b] = [from.place, to.place];
    t = from === to ? 0 : (y - from.y) / (to.y - from.y);
  }
  t = smooth(0.16, 0.84, t);
  const at = t < 0.5 ? a : b;
  return { view: between(VIEWS[a](), VIEWS[b](), t), at, next: at === a ? b : a };
}
