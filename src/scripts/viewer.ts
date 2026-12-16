/*
 * A project's screens, one at a time and as large as they fit. It grows out of the screen you
 * picked; swipe or use the arrows for the next one, tap to look closer, drag it away to close.
 */
import { $, $$, calm, clamp } from './dom';

const GAP = 28;
const CLOSER = 2.4;
const OUT = 'cubic-bezier(.32,.72,0,1)';

type Slide = { thumb: HTMLElement; image: HTMLImageElement; w: number; h: number };
type Point = { x: number; y: number };

/** Where a flick comes to rest, as scrolling would. */
const thrown = (speed: number) => (speed * 0.99) / (1 - 0.99) / 1000;
/** Past an end things follow the finger less and less. */
const rubber = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));

export function startViewer(panel: HTMLElement) {
  const viewer = $('.viewer', panel);
  const shade = $('.viewer__shade', viewer);
  const track = $('.viewer__track', viewer);
  const count = $('.viewer__count', viewer);
  const back = $<HTMLButtonElement>('.viewer__back', viewer);
  const on = $<HTMLButtonElement>('.viewer__on', viewer);

  let slides: Slide[] = [];
  let at = 0;
  let W = 1;
  let H = 1;
  /** The row of screens, the picture being dragged away, and how close you look. */
  const pose = { x: 0, drag: { x: 0, y: 0 }, zoom: 1, pan: { x: 0, y: 0 } };
  let opened = false;
  let closing = false;

  const place = (s: Slide, i: number) => {
    const own = i === at;
    const x = (i - at) * (W + GAP) + pose.x + (own ? pose.drag.x + pose.pan.x : 0);
    const y = own ? pose.drag.y + pose.pan.y : 0;
    const size = own ? pose.zoom * (1 - Math.min(0.28, Math.abs(pose.drag.y) / H / 2)) : 1;
    s.image.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0) scale(${size})`;
  };
  function draw() {
    slides.forEach(place);
    shade.style.opacity = String(1 - Math.min(0.85, (Math.abs(pose.drag.y) / H) * 2.2));
  }

  function measure() {
    W = viewer.clientWidth;
    H = viewer.clientHeight;
    const edge = W > 760 ? 84 : 12;
    for (const s of slides) {
      const { width, height } = s.image;
      const fit = Math.min((W - edge * 2) / width, (H - (W > 760 ? 112 : 150)) / height, 1.6);
      s.w = width * fit;
      s.h = height * fit;
      s.image.style.width = `${s.w}px`;
      s.image.style.height = `${s.h}px`;
    }
  }

  /* ---------- springs: they start where things are, at the speed they move ---------- */

  let raf = 0;
  /** Moves values to their goals; any touch stops it, right where it is. */
  function settle(goals: [() => number, (v: number) => void, number, number][], done?: () => void) {
    cancelAnimationFrame(raf);
    if (calm.matches) {
      for (const [, set, goal] of goals) set(goal);
      draw();
      return done?.();
    }
    const speeds = goals.map(([, , , speed]) => speed);
    let last = performance.now();
    const step = (now: number) => {
      const t = Math.min(0.032, (now - last) / 1000);
      last = now;
      let moving = false;
      goals.forEach(([get, set, goal], i) => {
        const pull = 17;
        for (let k = 0; k < 2; k++) {
          speeds[i] += ((goal - get()) * pull * pull - 2 * 0.94 * pull * speeds[i]) * (t / 2);
          set(get() + speeds[i] * (t / 2));
        }
        if (Math.abs(goal - get()) > 0.3 / (Math.abs(goal) < 5 ? 100 : 1) || Math.abs(speeds[i]) > 4)
          moving = true;
        else set(goal);
      });
      draw();
      if (moving) raf = requestAnimationFrame(step);
      else done?.();
    };
    raf = requestAnimationFrame(step);
  }

  /* ---------- moving along ---------- */

  function show(i: number) {
    at = i;
    const { thumb } = slides[i];
    // the pictures on both sides are ready before you get to them
    for (const s of slides.slice(Math.max(0, i - 1), i + 2)) s.image.loading = 'eager';
    thumb.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    count.textContent = `${i + 1} of ${slides.length}`;
    back.disabled = i === 0;
    on.disabled = i === slides.length - 1;
  }

  function go(by: number, speed = 0) {
    const to = clamp(at + by, 0, slides.length - 1);
    const moved = to - at;
    pose.x += moved * (W + GAP);
    pose.zoom = 1;
    pose.pan = { x: 0, y: 0 };
    if (moved) show(to);
    draw();
    settle([[() => pose.x, (v) => (pose.x = v), 0, speed]]);
  }

  /* ---------- opening and closing ---------- */

  /** The place of a screen on the wall, as a change from where it stands in the viewer. */
  function fromWall(s: Slide) {
    const box = $('img', s.thumb).getBoundingClientRect();
    const x = box.left + box.width / 2 - W / 2;
    const y = box.top + box.height / 2 - H / 2;
    return {
      transform: `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0) scale(${box.width / s.w})`,
      seen: box.bottom > 0 && box.top < H && box.width > 0,
    };
  }

  function open(thumb: HTMLElement) {
    const thumbs = $$('[data-view-screen]', thumb.closest('.view')!);
    track.replaceChildren();
    slides = thumbs.map((t) => {
      const from = $<HTMLImageElement>('img', t);
      const image = from.cloneNode() as HTMLImageElement;
      image.className = `viewer__${t.classList.contains('device--phone') || t.classList.contains('device--android') ? 'tall' : 'flat'}`;
      image.width = Number(from.getAttribute('width'));
      image.height = Number(from.getAttribute('height'));
      image.loading = 'lazy';
      track.append(image);
      return { thumb: t, image, w: 0, h: 0 };
    });
    // sizes come from the files, before any style shrinks them
    slides.forEach((s) => {
      s.image.removeAttribute('style');
    });
    Object.assign(pose, { x: 0, drag: { x: 0, y: 0 }, zoom: 1, pan: { x: 0, y: 0 } });
    viewer.hidden = false;
    opened = true;
    closing = false;
    measure();
    show(thumbs.indexOf(thumb));
    draw();
    const { image } = slides[at];
    const { transform } = fromWall(slides[at]);
    thumb.style.visibility = 'hidden';
    const time = calm.matches ? 0 : 380;
    shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm.matches ? 120 : 240 });
    image.animate([{ transform }, { transform: image.style.transform }], { duration: time, easing: OUT });
    viewer.focus({ preventScroll: true });
    // the phone's own Back leads out of here first
    history.pushState({ ...history.state, viewer: true }, '');
  }

  /** What stays hidden on the wall is the screen you look at. */
  const reveal = () =>
    slides.forEach((s, i) => (s.thumb.style.visibility = opened && i === at ? 'hidden' : ''));

  function shut() {
    if (!opened || closing) return;
    closing = true;
    cancelAnimationFrame(raf);
    const s = slides[at];
    s.thumb.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    reveal();
    const { transform, seen } = fromWall(s);
    const done = () => {
      opened = false;
      closing = false;
      reveal();
      viewer.hidden = true;
      track.replaceChildren();
      shade.style.opacity = '';
      s.thumb.focus({ preventScroll: true });
    };
    const shown = Number(shade.style.opacity || 1);
    shade.animate([{ opacity: shown }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
    const way = seen && !calm.matches ? { transform } : { opacity: 0 };
    s.image
      .animate([{ transform: s.image.style.transform, opacity: 1 }, way], {
        duration: calm.matches ? 120 : 320,
        easing: OUT,
      })
      .finished.then(done, done)
      .then(() => shade.getAnimations().forEach((a) => a.cancel()));
  }

  /** Closes by going back one step, so the history stays as it was. */
  const close = () => (history.state?.viewer ? history.back() : shut());
  addEventListener('popstate', () => opened && !history.state?.viewer && shut());

  /* ---------- fingers and mouse ---------- */

  const fingers = new Map<number, Point>();
  let start = { x: 0, y: 0, time: 0, pose: structuredClone(pose), spread: 0 };
  let way: 'along' | 'away' | 'pan' | 'pinch' | '' = '';
  let trail: { x: number; y: number; time: number }[] = [];
  /** False as long as it may still be a tap. */
  let moved = false;

  const middle = () => {
    const all = [...fingers.values()];
    return {
      x: all.reduce((s, f) => s + f.x, 0) / all.length,
      y: all.reduce((s, f) => s + f.y, 0) / all.length,
    };
  };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  function begin(e: PointerEvent) {
    const m = middle();
    start = { ...m, time: e.timeStamp, pose: structuredClone(pose), spread: spread() };
    trail = [{ ...m, time: e.timeStamp }];
  }
  /** How far the picture may move while you look closer. */
  const limits = () => {
    const s = slides[at];
    return { x: Math.max(0, (s.w * pose.zoom - W) / 2 + 16), y: Math.max(0, (s.h * pose.zoom - H) / 2 + 16) };
  };
  const within = (v: number, most: number) =>
    Math.abs(v) <= most ? v : Math.sign(v) * (most + rubber(Math.abs(v) - most, 300));

  track.addEventListener('pointerdown', (e) => {
    if (e.button || closing) return;
    cancelAnimationFrame(raf);
    track.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    way = fingers.size > 1 ? 'pinch' : pose.zoom > 1.01 ? 'pan' : '';
    moved = fingers.size > 1;
    begin(e);
  });

  track.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = middle();
    const dx = m.x - start.x;
    const dy = m.y - start.y;
    trail = [...trail.filter((t) => e.timeStamp - t.time < 90), { ...m, time: e.timeStamp }];
    if (!moved && Math.hypot(dx, dy) < 8) return;
    moved = true;
    way ||= Math.abs(dx) > Math.abs(dy) ? 'along' : 'away';
    if (way === 'along') {
      const end = (at === 0 && dx > 0) || (at === slides.length - 1 && dx < 0);
      pose.x = start.pose.x + (end ? rubber(dx, W) : dx);
    }
    if (way === 'away') pose.drag = { x: start.pose.drag.x + dx * 0.6, y: start.pose.drag.y + dy };
    if (way === 'pinch' && start.spread) {
      const wanted = (start.pose.zoom * spread()) / start.spread;
      pose.zoom = wanted < 1 ? 1 - rubber(1 - wanted, 1) * 0.6 : Math.min(wanted, 5);
      const grow = pose.zoom / start.pose.zoom;
      const c = { x: start.x - W / 2, y: start.y - H / 2 };
      pose.pan = {
        x: c.x - (c.x - start.pose.pan.x) * grow + dx,
        y: c.y - (c.y - start.pose.pan.y) * grow + dy,
      };
    }
    if (way === 'pan') {
      const most = limits();
      pose.pan = { x: within(start.pose.pan.x + dx, most.x), y: within(start.pose.pan.y + dy, most.y) };
    }
    draw();
  });

  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) {
      way = pose.zoom > 1.01 ? 'pan' : '';
      return begin(e);
    }
    const first = trail[0];
    const end = trail[trail.length - 1];
    const time = Math.max(1, end.time - first.time) / 1000;
    const speed = { x: (end.x - first.x) / time, y: (end.y - first.y) / time };
    if (e.type === 'pointercancel') speed.x = speed.y = 0;

    if (way === 'along') {
      const lands = pose.x + thrown(speed.x);
      return go(lands > W * 0.4 ? -1 : lands < -W * 0.4 ? 1 : 0, speed.x);
    }
    if (way === 'away') {
      if (Math.abs(pose.drag.y + thrown(speed.y)) > H * 0.22) return close();
      return settle([
        [() => pose.drag.x, (v) => (pose.drag.x = v), 0, speed.x * 0.6],
        [() => pose.drag.y, (v) => (pose.drag.y = v), 0, speed.y],
      ]);
    }
    if (moved) return rest(speed);
    // a tap on the picture looks closer at that spot, and back; a tap beside it closes
    if (e.timeStamp - start.time > 400 || e.type === 'pointercancel') return;
    const s = slides[at];
    const c = { x: e.clientX - W / 2, y: e.clientY - H / 2 };
    const inside =
      Math.abs(c.x - pose.pan.x) < (s.w * pose.zoom) / 2 &&
      Math.abs(c.y - pose.pan.y) < (s.h * pose.zoom) / 2;
    if (!inside) return close();
    const to = pose.zoom > 1.01 ? 1 : CLOSER;
    const grow = to / pose.zoom;
    const pan =
      to === 1 ? { x: 0, y: 0 } : { x: c.x - (c.x - pose.pan.x) * grow, y: c.y - (c.y - pose.pan.y) * grow };
    zoomTo(to, pan);
  };
  track.addEventListener('pointerup', lift);
  track.addEventListener('pointercancel', lift);

  function zoomTo(zoom: number, pan: Point, speed = { x: 0, y: 0 }) {
    const was = pose.zoom;
    pose.zoom = zoom;
    const most = limits();
    pose.zoom = was;
    viewer.toggleAttribute('data-close-up', zoom > 1);
    settle([
      [() => pose.zoom, (v) => (pose.zoom = v), zoom, 0],
      [
        () => pose.pan.x,
        (v) => (pose.pan.x = v),
        clamp(pan.x, -most.x, most.x) * (zoom > 1 ? 1 : 0),
        speed.x,
      ],
      [
        () => pose.pan.y,
        (v) => (pose.pan.y = v),
        clamp(pan.y, -most.y, most.y) * (zoom > 1 ? 1 : 0),
        speed.y,
      ],
    ]);
  }
  /** After a pinch or while looking around: glide on, but not past the picture's edge. */
  const rest = (speed: Point) =>
    zoomTo(
      clamp(pose.zoom, 1, 4) < 1.15 ? 1 : clamp(pose.zoom, 1, 4),
      way === 'pan'
        ? { x: pose.pan.x + thrown(speed.x) * 0.5, y: pose.pan.y + thrown(speed.y) * 0.5 }
        : pose.pan,
      way === 'pan' ? speed : undefined,
    );

  /* ---------- buttons and keys ---------- */

  back.addEventListener('click', () => go(-1));
  on.addEventListener('click', () => go(1));
  $('.viewer__close', viewer).addEventListener('click', close);
  viewer.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Tab') {
      const stops = [$('.viewer__close', viewer), back, on].filter(
        (b) => !(b as HTMLButtonElement).disabled && b.offsetParent,
      );
      const i = stops.indexOf(document.activeElement as HTMLElement);
      stops[(i + (e.shiftKey ? stops.length - 1 : 1)) % stops.length]?.focus();
    } else return;
    e.preventDefault();
  });
  addEventListener('resize', () => {
    if (!opened || closing) return;
    measure();
    go(0);
  });
  panel.addEventListener('click', (e) => {
    const thumb = (e.target as Element).closest<HTMLElement>('[data-view-screen]');
    if (thumb) open(thumb);
  });

  return {
    get open() {
      return opened;
    },
  };
}
