/*
 * "Connect the room": wires run along the wall from device to device, the way an integration
 * links one system to the next. Positions are in metres: x across the wall, z up.
 */
import { $, calm, root, smooth } from '../dom';
import { win, type Place } from './camera';
import { ICONS, NAMES, type Node } from './nodes';
import { drawFlow, drawReceived } from './screens';
import { show, state } from './state';

type Wire = { points: [number, number][]; start: number; time: number; to?: Node };
type Route = { count: number; from: string; wires: Wire[]; tags: Partial<Record<Node, [number, number]>> };

/** Tall screens see less of the room, so they get a shorter route. */
const ROUTES: Record<'wide' | 'tall', Route> = {
  wide: {
    count: 6,
    from: 'the big screen',
    wires: [
      {
        points: [
          [0.965, 1.145],
          [0.965, 1.572],
        ],
        start: 0.8,
        time: 0.4,
        to: 'pi',
      },
      {
        points: [
          [0.965, 1.64],
          [0.965, 2],
          [0.432, 2],
        ],
        start: 1.25,
        time: 0.7,
        to: 'bulb',
      },
      {
        points: [
          [0.379, 1.95],
          [0.379, 1.546],
          [0.237, 1.546],
        ],
        start: 2.1,
        time: 0.5,
        to: 'frame',
      },
      {
        points: [
          [0.0525, 1.426],
          [0.0525, 1.04],
        ],
        start: 2.75,
        time: 0.32,
      },
      {
        points: [
          [0.0525, 1.04],
          [-0.274, 1.04],
          [-0.274, 0.874],
        ],
        start: 3.07,
        time: 0.42,
        to: 'phone',
      },
      {
        points: [
          [0.0525, 1.04],
          [0.119, 1.04],
          [0.119, 0.952],
        ],
        start: 3.07,
        time: 0.5,
        to: 'sheet',
      },
      {
        points: [
          [-0.24, 1.04],
          [-0.62, 1.04],
          [-0.62, 0.848],
        ],
        start: 3.3,
        time: 0.5,
        to: 'bike',
      },
    ],
    tags: {
      start: [1.08, 1.22],
      pi: [1.135, 1.9],
      bulb: [0.225, 2],
      frame: [0.0525, 1.725],
      phone: [-0.4, 0.94],
      sheet: [0.315, 0.9],
      bike: [-0.745, 0.965],
    },
  },
  tall: {
    count: 4,
    from: 'the switch',
    wires: [
      {
        points: [
          [-0.336, 1.37],
          [-0.336, 1.546],
          [-0.132, 1.546],
        ],
        start: 0.8,
        time: 0.5,
        to: 'frame',
      },
      {
        points: [
          [0.237, 1.546],
          [0.379, 1.546],
          [0.379, 1.95],
        ],
        start: 1.5,
        time: 0.6,
        to: 'bulb',
      },
      {
        points: [
          [0.0525, 1.426],
          [0.0525, 1.04],
        ],
        start: 2.4,
        time: 0.36,
      },
      {
        points: [
          [0.0525, 1.04],
          [-0.274, 1.04],
          [-0.274, 0.874],
        ],
        start: 2.76,
        time: 0.45,
        to: 'phone',
      },
      {
        points: [
          [0.0525, 1.04],
          [0.119, 1.04],
          [0.119, 0.952],
        ],
        start: 2.76,
        time: 0.55,
        to: 'sheet',
      },
    ],
    tags: {
      start: [-0.3, 1.235],
      frame: [0.0525, 1.725],
      bulb: [0.235, 2],
      phone: [-0.12, 0.93],
      sheet: [0.33, 0.88],
    },
  },
};

type Drawn = Wire & {
  glow: SVGPathElement;
  line: SVGPathElement;
  first: SVGCircleElement;
  last: SVGCircleElement;
  dot: SVGCircleElement;
  arrived: boolean;
};

/** The flow while it plays. */
export const linking = {
  on: false,
  /** True when the camera steps back to show the whole room. */
  wide: false,
  reached: 0,
  count: 0,
  bulbLit: false,
  scrollY: 0,
};
let route: Route;
let wires: Drawn[] = [];
let tags: Partial<Record<Node, HTMLElement>> = {};
let started = 0;
let ending = 0;
/** What the ultrawide was last painted with. */
const desk = { done: 0, tall: null as boolean | null };

type Hooks = {
  /** From metres on the wall to pixels on screen. */
  project: (point: [number, number]) => [number, number];
  sync: () => void;
  /** Called when it is over, so the room goes back to where the visitor was. */
  resume: () => void;
};
let hooks: Hooks;
export const setUpWires = (h: Hooks) => (hooks = h);

/** Paints the flow on the ultrawide. */
export function paintDesk(done = desk.done, running = false) {
  desk.done = done;
  desk.tall = win.portrait;
  state.renderer?.paint('monitor', 1, drawFlow(done, running, win.portrait));
  state.redraw = true;
}
/** Turning the phone changes how much of the monitor is in view. */
export const refreshDesk = () => {
  if (!linking.on && desk.tall !== null && desk.tall !== win.portrait) paintDesk();
};

const NS = 'http://www.w3.org/2000/svg';
const shape = <K extends 'path' | 'circle'>(name: K, attributes: Record<string, string | number>) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
  return e;
};

/** A square-cornered route with the corners rounded off. */
function path(points: [number, number][]) {
  const q = points.map(hooks.project);
  const n = (v: number) => v.toFixed(1);
  let d = `M${n(q[0][0])} ${n(q[0][1])}`;
  for (let i = 1; i < q.length; i++) {
    const [a, b, c] = [q[i - 1], q[i], q[i + 1]];
    if (!c) return `${d}L${n(b[0])} ${n(b[1])}`;
    const before = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const after = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(20, before / 2, after / 2);
    const enter = [b[0] + ((a[0] - b[0]) * r) / before, b[1] + ((a[1] - b[1]) * r) / before];
    const leave = [b[0] + ((c[0] - b[0]) * r) / after, b[1] + ((c[1] - b[1]) * r) / after];
    d += `L${n(enter[0])} ${n(enter[1])}Q${n(b[0])} ${n(b[1])} ${n(leave[0])} ${n(leave[1])}`;
  }
  return d;
}

const say = (text: string) => ($('.stop__said').textContent = text);

export function connect(from: Place) {
  if (linking.on) return;
  if (!state.renderer || calm.matches) {
    paintDesk(6);
    say('All connected.');
    return;
  }
  route = win.portrait ? ROUTES.tall : ROUTES.wide;
  const svg = $<SVGSVGElement>('.wires');
  const labels = $('.wires__tags');
  svg.replaceChildren();
  labels.replaceChildren();
  wires = route.wires.map((w) => {
    const drawn = {
      ...w,
      glow: shape('path', { class: 'glow', pathLength: 1 }),
      line: shape('path', { class: 'wire', pathLength: 1 }),
      first: shape('circle', { class: 'port', r: 5 }),
      last: shape('circle', { class: 'port', r: 5 }),
      dot: shape('circle', { class: 'dot', r: 6 }),
      arrived: false,
    };
    svg.append(drawn.glow, drawn.line, drawn.first, drawn.last, drawn.dot);
    return drawn;
  });
  tags = {};
  for (const node of Object.keys(route.tags) as Node[]) {
    const tag = document.createElement('span');
    const fill = node === 'start' ? 'currentColor' : 'none';
    tag.innerHTML = `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[node]}"/></svg>${NAMES[node]}`;
    labels.append(tag);
    tags[node] = tag;
  }
  started = state.now;
  ending = 0;
  Object.assign(linking, {
    on: true,
    wide: from !== 'hero',
    reached: 0,
    count: route.count,
    bulbLit: false,
    scrollY,
  });
  root.dataset.linking = from === 'hero' ? 'hero' : 'stop';
  $('.spot__tip')?.remove();
  state.renderer.paint('frame', 6, drawReceived(route.from));
  paintDesk(0, true);
  show('phone', 3);
  show('bike', 0);
  show('frame', 0);
  hooks.sync();
}

function arrive(node: Node) {
  linking.reached++;
  tags[node]!.classList.add('lit');
  paintDesk(Math.round((linking.reached / route.count) * 6), true);
  if (node === 'bulb') {
    linking.bulbLit = true;
    state.swingSpeed += 0.22;
    hooks.sync();
  }
  if (node === 'frame') show('frame', 6);
  if (node === 'phone') show('phone', 5);
  if (node === 'bike') show('bike', 1);
}

/** One frame of the flow. */
export function drawWires() {
  if (ending && state.now > ending + 0.3) return finish();
  const t = state.now - started;
  if (t > 0.7) tags.start!.classList.add('lit');
  const place = (c: SVGCircleElement, [x, y]: [number, number], visible: boolean) => {
    c.setAttribute('cx', x.toFixed(1));
    c.setAttribute('cy', y.toFixed(1));
    c.style.opacity = visible ? '1' : '0';
  };
  for (const w of wires) {
    const drawn = smooth(0, 1, (t - w.start) / w.time);
    const d = path(w.points);
    for (const p of [w.glow, w.line]) {
      p.setAttribute('d', d);
      p.setAttribute('stroke-dashoffset', (1 - drawn).toFixed(4));
      p.style.opacity = drawn > 0 ? '1' : '0';
    }
    place(w.first, hooks.project(w.points[0]), drawn > 0);
    place(w.last, hooks.project(w.points[w.points.length - 1]), drawn >= 1);
    // a message runs ahead of the wire, then keeps travelling along it
    const along = drawn < 1 ? drawn : ((t - w.start - w.time) / (w.time * 2.6)) % 1;
    const spot = w.line.getPointAtLength(w.line.getTotalLength() * along);
    place(w.dot, [spot.x, spot.y], drawn > 0);
    if (drawn >= 1 && !w.arrived) {
      w.arrived = true;
      if (w.to) arrive(w.to);
    }
  }
  for (const [node, tag] of Object.entries(tags)) {
    const [x, y] = hooks.project(route.tags[node as Node]!);
    tag.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 50%)`;
  }
  const last = Math.max(...wires.map((w) => w.start + w.time));
  if (!ending && linking.reached === route.count && t > last + 2.3) stopLinking();
}

export function stopLinking() {
  if (!linking.on || ending) return;
  ending = state.now;
  delete root.dataset.linking;
}

function finish() {
  const all = linking.reached === route.count;
  linking.on = false;
  $('.wires').replaceChildren();
  $('.wires__tags').replaceChildren();
  paintDesk(all ? 6 : 0);
  if (all) say('All connected.');
  hooks.resume();
}
