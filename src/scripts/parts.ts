/*
 * Hangs a cable between parts and sends a light along it, again and again, while it can be seen.
 * Resting on a part keeps the light there.
 */
import { $, $$, calm } from './dom';

const SVG = 'http://www.w3.org/2000/svg';
type Point = [number, number];

export function startParts(
  box: HTMLElement,
  /** Where the cable ends, if it goes on after the last part, and what happens when the light gets there. */
  end?: { element: HTMLElement; arrive: () => void; stay: number },
) {
  const items = $$('li', box);
  const lamps = items.map((li) => $('i', li));
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  box.prepend(svg);
  const cable = () => svg.appendChild(document.createElementNS(SVG, 'path'));
  const count = items.length - 1 + (end ? 1 : 0);
  const wires = Array.from({ length: count }, () => cable());
  const spark = cable();
  spark.setAttribute('pathLength', '1');
  spark.classList.add('spark');

  /**
   * The cable from one point to the next: it sags between them, runs round the end of a row to the
   * start of the next one, and falls straight on a phone.
   */
  let runs: string[] = [];
  function hang() {
    const frame = box.getBoundingClientRect();
    if (!frame.width) return;
    const middle = (e: Element): Point => {
      const r = e.getBoundingClientRect();
      return [r.left - frame.left + r.width / 2, r.top - frame.top + r.height / 2];
    };
    const points = lamps.map(middle);
    const r = lamps[0].offsetWidth / 2;
    const upright = points.length > 1 && Math.abs(points[1][0] - points[0][0]) < 4;
    if (end) {
      const e = end.element.getBoundingClientRect();
      points.push(
        upright
          ? [points[0][0], e.top - frame.top + 40]
          : [e.left - frame.left, Math.min(points[0][1], e.bottom - frame.top - 60)],
      );
    }
    runs = wires.map((wire, i) => {
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      const last = !!end && i === wires.length - 1;
      let d: string;
      if (!upright && y2 - y1 > r * 2) {
        const side = frame.width + 20;
        const between = y2 - r - 34;
        d =
          `M${x1 + r} ${y1}L${side - 22} ${y1}Q${side} ${y1} ${side} ${y1 + 22}` +
          `L${side} ${between - 22}Q${side} ${between} ${side - 22} ${between}` +
          `L${x2 + 22} ${between}Q${x2} ${between} ${x2} ${between + 22}L${x2} ${y2 - r}`;
      } else if (!upright) {
        const sag = Math.min(34, (x2 - x1) * 0.16);
        const reach = (x2 - x1) * 0.32;
        d = `M${x1 + r} ${y1}C${x1 + r + reach} ${y1 + sag} ${x2 - (last ? 0 : r) - reach} ${y2 + sag} ${x2 - (last ? 0 : r)} ${y2}`;
      } else if (last) {
        // round the corner into whatever it ends at
        const side = end!.element.getBoundingClientRect().left - frame.left;
        d = `M${x1} ${y1 + r}L${x1} ${y2 - 22}Q${x1} ${y2} ${x1 + 22} ${y2}L${side} ${y2}`;
      } else d = `M${x1} ${y1 + r}L${x2} ${y2 - r}`;
      wire.setAttribute('d', d);
      return d;
    });
    box.setAttribute('data-drawn', '');
  }

  const light = (at: number) => items.forEach((li, i) => li.toggleAttribute('data-lit', i === at));

  let seen = false;
  let held = -1;
  let turn = 0;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function run() {
    const mine = ++turn;
    const going = () => mine === turn && seen && box.isConnected;
    if (calm.matches) {
      items.forEach((li) => li.setAttribute('data-lit', ''));
      end?.arrive();
      return;
    }
    while (going()) {
      for (let i = 0; i < items.length && going(); i++) {
        light(i);
        await wait(1500);
        while (held >= 0 && going()) await wait(120);
        if (!going() || !runs[i]) continue;
        spark.setAttribute('d', runs[i]);
        // the light keeps its size on a long cable, and takes a little longer to get to the end
        const long = Math.max(1, spark.getTotalLength() / 260);
        const size = 0.16 / long;
        spark.style.strokeDasharray = `${size} 2`;
        await spark
          .animate([{ strokeDashoffset: size + 0.01 }, { strokeDashoffset: -1.02 }], {
            duration: 620 * Math.min(2.4, Math.sqrt(long)),
            easing: 'cubic-bezier(.45,.05,.4,1)',
          })
          .finished.catch(() => {});
      }
      if (!going()) return;
      if (end) {
        light(-1);
        end.arrive();
        await wait(end.stay);
      }
    }
  }

  items.forEach((li, i) => {
    li.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || calm.matches) return;
      held = i;
      light(i);
    });
    li.addEventListener('pointerleave', () => (held = -1));
  });

  const size = new ResizeObserver(hang);
  size.observe(box);
  document.fonts.ready.then(hang);
  hang();
  const sight = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting;
      if (seen) run();
    },
    { threshold: 0.25 },
  );
  sight.observe(box);
  return () => {
    turn++;
    size.disconnect();
    sight.disconnect();
  };
}
