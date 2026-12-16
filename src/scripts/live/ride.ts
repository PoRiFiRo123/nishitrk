/*
 * One ride for everything on the RTX Buttons page: the road outside and the map on the phone follow
 * the same made-up route, so when the map turns left, so does the road.
 */
import { clamp, mix } from '../dom';

/** bend: positive to the right, 1 / metres. */
type Point = { x: number; y: number; heading: number; bend: number };
const STEP = 4;

/** A closed loop of gentle bends, one point every STEP metres. */
const route: Point[] = (() => {
  const waves = [
    [1, 560, 0.2],
    [2, 210, 1.9],
    [3, 150, 4.1],
    [5, 66, 0.7],
    [8, 26, 2.6],
  ];
  const raw = Array.from({ length: 6000 }, (_, i) => {
    const t = (i / 6000) * Math.PI * 2;
    const r = waves.reduce((sum, [n, size, phase]) => sum + size * Math.cos(n * t + phase), 620);
    return [r * Math.cos(t), r * Math.sin(t) * 0.8];
  });
  const even: [number, number][] = [];
  let left = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x0, y0] = raw[i];
    const [x1, y1] = raw[(i + 1) % raw.length];
    const d = Math.hypot(x1 - x0, y1 - y0);
    while (left < d) {
      even.push([mix(x0, x1, left / d), mix(y0, y1, left / d)]);
      left += STEP;
    }
    left -= d;
  }
  const n = even.length;
  const headings = even.map(([x, y], i) => {
    const [nx, ny] = even[(i + 3) % n];
    return Math.atan2(ny - y, nx - x);
  });
  return even.map(([x, y], i) => {
    const turn = headings[(i + 6) % n] - headings[(i - 6 + n) % n];
    return { x, y, heading: headings[i], bend: Math.atan2(Math.sin(turn), Math.cos(turn)) / (12 * STEP) };
  });
})();
export const LENGTH = route.length * STEP;

/** The route at a distance from its start, going round and round. */
export function at(metres: number): Point {
  const f = (((metres / STEP) % route.length) + route.length) % route.length;
  const i = Math.floor(f);
  const a = route[i];
  const b = route[(i + 1) % route.length];
  const t = f - i;
  const swing = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    heading: a.heading + swing * t,
    bend: mix(a.bend, b.bend, t),
  };
}

/** Where the route turns enough to be told about it, with a made-up street for each. */
const STREETS = [
  'Lake Road',
  'Station Road',
  'Temple Street',
  'Ring Road',
  'Market Lane',
  'Garden Road',
  'Hill View',
];
export const turns = (() => {
  const found: { at: number; left: boolean; street: string }[] = [];
  for (let m = 0; m < LENGTH; m += STEP) {
    const here = Math.abs(at(m).bend);
    if (here < 0.0052 || here < Math.abs(at(m - 24).bend) || here < Math.abs(at(m + 24).bend)) continue;
    if (found.length && m - found[found.length - 1].at < 160) continue;
    found.push({ at: m, left: at(m).bend < 0, street: STREETS[found.length % STREETS.length] });
  }
  return found;
})();

export class Ride {
  metres = 120;
  /** Metres a second. */
  speed = 0;
  bend = 0;
  lean = 0;
  heading = 0;
  private turned = 0;

  go(seconds: number, time: number, moving = true) {
    const wanted = moving ? 14.6 + 1.5 * Math.sin(time * 0.31) + 0.7 * Math.sin(time * 0.83) : 0;
    this.speed += (wanted - this.speed) * (1 - Math.exp(-seconds * 0.9));
    this.metres += this.speed * seconds;
    const ease = 1 - Math.exp(-seconds * 2.2);
    const here = at(this.metres);
    this.bend += (clamp(at(this.metres + 34).bend, -0.011, 0.011) - this.bend) * ease;
    this.lean += (Math.atan((this.speed ** 2 * here.bend) / 9.8) - this.lean) * ease;
    this.turned += this.speed * seconds * here.bend;
    this.heading = this.turned;
  }

  /** Metres to the next turn, and what it is. */
  get next() {
    const m = this.metres % LENGTH;
    const turn = turns.find((t) => t.at > m + 6) ?? turns[0];
    return { ...turn, in: (turn.at - m + LENGTH) % LENGTH };
  }
}
