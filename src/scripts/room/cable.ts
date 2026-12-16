/*
 * At the Raspberry Pi: a cable runs down the wall to the ultrawide, because what that screen shows
 * is running on the Pi. CSS moves the pulse along it, so the room itself can rest.
 */
import { $, $$, calm } from '../dom';

type Point = [number, number];
/** Metres on the wall: under the shelf, and the top edge of the ultrawide. */
const FROM: Point = [0.952, 1.571];
const TO: Point = [0.965, 1.137];
/** Where it bends, so it hangs like a cable. */
const BENDS: [Point, Point] = [
  [0.946, 1.4],
  [0.984, 1.28],
];
/** The top of the Pi; its label sits just above. */
const LABEL: Point = [0.966, 1.638];

const box = $('.cable');
const svg = $<SVGSVGElement & HTMLElement>('svg', box);
const paths = $$<SVGPathElement & HTMLElement>('path', box);
const ports = $$<SVGCircleElement & HTMLElement>('circle', box);
const label = $('span', box);
let on = false;

/** Keeps the cable on the wall while the camera moves. */
export function placeCable(show: boolean, project: (p: Point) => Point) {
  if (show !== on) {
    on = show;
    box.toggleAttribute('data-on', show);
  }
  if (!show) return;
  const [a, b, c, p1, p2] = [FROM, TO, LABEL, ...BENDS].map(project);
  const n = (v: number) => v.toFixed(1);
  const at = ([x, y]: Point) => `${n(x)} ${n(y)}`;
  for (const p of paths) p.setAttribute('d', `M${at(a)}C${at(p1)} ${at(p2)} ${at(b)}`);
  [a, b].forEach(([x, y], i) => {
    ports[i].setAttribute('cx', n(x));
    ports[i].setAttribute('cy', n(y));
  });
  label.style.translate = `calc(${n(c[0])}px - 50%) calc(${n(c[1] - 8)}px - 100%)`;
}

/** One bright pulse, for when the screen changes to the Pi's other program. */
export function sendPulse() {
  if (calm.matches || !on) return;
  svg.animate([{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 500, easing: 'ease-out' });
  paths[2].getAnimations().forEach((a) => (a.currentTime = 0));
}
