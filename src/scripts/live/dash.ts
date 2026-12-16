/*
 * The phone on the bars. A car screen made for this page, with the app's own two MotoPlay screens
 * at its edges: one behind the MotoPlay icon, one for when the session has stopped.
 * The bike's keys only ever do four things here: move the highlight, select, go back, go home.
 */
import { $, $$, calm, clamp } from '../dom';
import { at, LENGTH, type Ride } from './ride';

type Place =
  'home' | 'maps' | 'music' | 'phone' | 'call' | 'messages' | 'reading' | 'weather' | 'motoplay' | 'ready';

/** The colour each screen throws on the bars, as light. */
const LIGHT: Record<Place, [number, number, number]> = {
  home: [0.34, 0.5, 0.62],
  maps: [0.2, 0.62, 0.56],
  music: [0.8, 0.3, 0.44],
  phone: [0.5, 0.52, 0.6],
  call: [0.2, 0.7, 0.34],
  messages: [0.3, 0.44, 0.9],
  reading: [0.3, 0.44, 0.9],
  weather: [0.36, 0.34, 0.86],
  motoplay: [0.24, 0.62, 0.5],
  ready: [0.2, 0.5, 0.68],
};

const SONGS = [
  { title: 'Night Bus', by: 'Lane Nine', length: 214, art: ['#f2567a', '#3a1c71'] },
  { title: 'Low Beams', by: 'The Ghats', length: 187, art: ['#ffb43c', '#b3261f'] },
  { title: 'Filter Coffee', by: 'Udupi Sound', length: 241, art: ['#38c6b4', '#1d3b8b'] },
];

const OUT = 'cubic-bezier(.23,1,.32,1)';
const clockNow = () => {
  const m = (Math.floor(Date.now() / 60000) + 330) % 1440;
  return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}`;
};

export class Dash {
  place: Place = 'home';
  /** Light for the bars, easing from one screen's colour to the next. */
  light: [number, number, number] = [...LIGHT.home];
  playing = true;

  private inside: HTMLElement;
  private ring: HTMLElement;
  private focus: Partial<Record<Place, number>> = {};
  private song = 0;
  private second = 41;
  private since = 0;
  private map: CanvasRenderingContext2D;
  private zoom = 1;
  private zoomTo = 1;
  private timer = 0;
  private shown = { speed: -1, clock: '', turn: '' };

  constructor(
    root: HTMLElement,
    private say: (words: string) => void,
  ) {
    this.inside = $('.dash__in', root);
    this.ring = $('.dash__focus', root);
    this.map = $<HTMLCanvasElement>('.dash__maps canvas', root).getContext('2d')!;
    root.addEventListener('click', (e) => {
      const hit = (e.target as Element).closest<HTMLElement>('[data-f]');
      if (!hit) return;
      this.focus[this.place] = this.stops().indexOf(hit);
      this.point();
      this.select();
    });
    this.tune(0);
    this.show('home', false);
  }

  private view = (place = this.place) => $(`[data-is="${place}"]`, this.inside);
  private stops = () => $$('[data-f]', this.view());
  private get here() {
    return this.stops()[this.focus[this.place] ?? 0];
  }
  get inCall() {
    return this.place === 'call';
  }
  get stopped() {
    return this.place === 'ready';
  }

  /* ---------- what the keys do ---------- */

  /** Moves the highlight one place on or back; it stops at the ends. */
  turn(by: number) {
    const stops = this.stops();
    if (!stops.length) return;
    const i = clamp((this.focus[this.place] ?? 0) + by, 0, stops.length - 1);
    const stuck = i === (this.focus[this.place] ?? 0);
    this.focus[this.place] = i;
    this.point();
    if (stuck && !calm.matches)
      this.ring.animate([{ translate: '0' }, { translate: `${by * 0.35}em` }, { translate: '0' }], {
        duration: 220,
        easing: 'ease-out',
      });
    this.say(stops[i].textContent!.trim() || stops[i].dataset.f!);
  }

  select() {
    const on = this.here;
    if (!on) return;
    if (!calm.matches)
      on.animate([{ scale: '1' }, { scale: '.94' }, { scale: '1' }], { duration: 240, easing: 'ease-out' });
    const what = on.dataset.f!;
    if (this.place === 'home') return this.open(what as Place, on);
    if (what === 'nearer') this.zoomTo = clamp(this.zoomTo * 1.45, 0.5, 2.6);
    else if (what === 'farther') this.zoomTo = clamp(this.zoomTo / 1.45, 0.5, 2.6);
    else if (what === 'end' || what === 'return') this.home();
    else if (what === 'back') this.tune(-1);
    else if (what === 'on') this.tune(1);
    else if (what === 'toggle') this.play(!this.playing);
    else if (what === 'call') {
      $('[data-name]', this.view('call')).textContent = on.dataset.name!;
      $('[data-initial]', this.view('call')).textContent = on.dataset.name![0];
      this.since = performance.now();
      this.open('call', on);
    } else if (what === 'read') {
      $('[data-name]', this.view('reading')).textContent = on.dataset.name!;
      $('[data-text]', this.view('reading')).textContent = on.dataset.text!;
      this.open('reading', on);
      this.timer = window.setTimeout(() => this.place === 'reading' && this.back(), 4200);
    } else if (what === 'disconnect') this.stop();
    else if (what === 'connect') this.home();
  }

  back() {
    if (this.place === 'home' || this.stopped) return;
    const to = this.place === 'call' ? 'phone' : this.place === 'reading' ? 'messages' : 'home';
    this.show(to);
  }
  home() {
    if (this.place !== 'home') this.show('home');
  }
  stop() {
    if (!this.stopped) this.show('ready');
  }

  play(on: boolean) {
    this.playing = on;
    this.inside.toggleAttribute('data-paused', !on);
  }
  /** Another song: by places on or back. */
  tune(by: number) {
    this.song = (this.song + by + SONGS.length) % SONGS.length;
    if (by) this.second = 0;
    const s = SONGS[this.song];
    $('[data-title]', this.inside).textContent = s.title;
    $('[data-by]', this.inside).textContent = s.by;
    $('[data-track]', this.inside).textContent = s.title;
    const art = $('.dash__art', this.inside);
    art.style.setProperty('--a', s.art[0]);
    art.style.setProperty('--b', s.art[1]);
    if (by && !calm.matches)
      art.animate(
        [
          { transform: `translateX(${by * 14}%)`, opacity: 0.2 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 260,
          easing: OUT,
        },
      );
    if (by) this.say(s.title);
  }

  /* ---------- moving between screens ---------- */

  /** Opens a screen out of the thing that was selected. */
  private open(place: Place, from: HTMLElement) {
    const box = this.inside.getBoundingClientRect();
    const r = from.getBoundingClientRect();
    const k = this.inside.offsetWidth / box.width;
    this.show(place, true, [
      (r.top - box.top) * k,
      (box.right - r.right) * k,
      (box.bottom - r.bottom) * k,
      (r.left - box.left) * k,
    ]);
  }

  show(place: Place, animate = true, from?: number[]) {
    clearTimeout(this.timer);
    const old = this.view();
    this.place = place;
    this.inside.dataset.view = place;
    const now = this.view();
    $$('.dash__view', this.inside).forEach((v) => v.toggleAttribute('data-on', v === now));
    if (animate && !calm.matches && old !== now) {
      const inset =
        from && `inset(${from.map((v) => `${Math.max(0, v).toFixed(1)}px`).join(' ')} round 1.2em)`;
      now.animate(
        inset
          ? [{ clipPath: inset }, { clipPath: 'inset(0 round 0)' }]
          : [
              { transform: 'scale(1.06)', opacity: 0 },
              { transform: 'none', opacity: 1 },
            ],
        { duration: 300, easing: OUT },
      );
      if (inset) {
        old.setAttribute('data-under', '');
        setTimeout(() => old.removeAttribute('data-under'), 300);
      }
    }
    this.point(false);
    this.say(place === 'ready' ? 'Stopped' : place);
  }

  /** Puts the highlight on the thing in focus. */
  private point(glide = true) {
    const on = this.here;
    this.ring.toggleAttribute('data-off', !on);
    if (!on) return;
    const box = this.inside.getBoundingClientRect();
    if (!box.width) return;
    const r = on.getBoundingClientRect();
    // offsets, not the box on screen: the phone may stand at an angle
    let x = 0;
    let y = 0;
    for (let e: HTMLElement | null = on; e && e !== this.inside; e = e.offsetParent as HTMLElement | null) {
      x += e.offsetLeft;
      y += e.offsetTop;
    }
    const ring = this.ring;
    if (!glide || !r.width) ring.style.transition = 'none';
    ring.style.width = `${on.offsetWidth}px`;
    ring.style.height = `${on.offsetHeight}px`;
    ring.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.borderRadius = getComputedStyle(on).borderRadius;
    if (!glide || !r.width) {
      void ring.offsetWidth;
      ring.style.transition = '';
    }
  }
  /** Call when the phone has changed size. */
  refit() {
    this.point(false);
  }

  /* ---------- every frame ---------- */

  frame(seconds: number, ride: Ride) {
    const ease = 1 - Math.exp(-seconds * 5);
    LIGHT[this.place].forEach((v, i) => (this.light[i] += (v - this.light[i]) * ease));

    const speed = Math.round(ride.speed * 3.6);
    if (speed !== this.shown.speed)
      $('[data-speed]', this.inside).textContent = String((this.shown.speed = speed));
    const clock = clockNow();
    if (clock !== this.shown.clock) $('[data-clock]', this.inside).textContent = this.shown.clock = clock;

    if (this.playing && !this.inCall) {
      this.second += seconds;
      if (this.second > SONGS[this.song].length) this.tune(1);
    }
    if (this.place === 'music')
      $('[data-progress]', this.inside).style.transform = `scaleX(${this.second / SONGS[this.song].length})`;
    if (this.inCall) {
      const t = Math.max(0, Math.floor((performance.now() - this.since) / 1000) - 2);
      const words = t ? `0:${String(t % 60).padStart(2, '0')}` : 'Calling';
      const time = $('[data-time]', this.view());
      if (time.textContent !== words) time.textContent = words;
    }
    if (this.place === 'maps') {
      const next = ride.next;
      const far = next.in > 95 ? Math.round(next.in / 50) * 50 : Math.max(10, Math.round(next.in / 10) * 10);
      const words = `${far} m ${next.street} ${next.left}`;
      if (words !== this.shown.turn) {
        this.shown.turn = words;
        $('[data-in]', this.inside).textContent = `${far} m`;
        $('[data-street]', this.inside).textContent = next.street;
        $('.dash__turn svg', this.inside).style.transform = next.left ? 'scaleX(-1)' : '';
      }
      this.zoom += (this.zoomTo - this.zoom) * ease;
      this.drawMap(ride);
    }
  }

  /* ---------- the map ---------- */

  private drawMap(ride: Ride) {
    const c = this.map;
    const { clientWidth: w, clientHeight: h } = c.canvas;
    const d = Math.min(devicePixelRatio || 1, 2);
    if (c.canvas.width !== Math.round(w * d)) {
      c.canvas.width = Math.round(w * d);
      c.canvas.height = Math.round(h * d);
    }
    const here = at(ride.metres);
    // tilted away from you, so more of the way ahead fits
    const k = (w / 430) * this.zoom;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = '#12201f';
    c.fillRect(0, 0, w, h);
    c.translate(w * 0.5, h * 0.8);
    c.scale(k, k);
    c.rotate(-here.heading - Math.PI / 2);
    c.translate(-here.x, -here.y);
    c.lineJoin = c.lineCap = 'round';
    for (const p of city.parks) {
      c.fillStyle = p.water ? '#16394a' : '#173a2b';
      c.beginPath();
      c.ellipse(p.x, p.y, p.rx, p.ry, p.turn, 0, Math.PI * 2);
      c.fill();
    }
    const reach = (Math.hypot(w, h) / k) * 0.95;
    const near = (l: number[][]) =>
      l.some(([x, y]) => Math.abs(x - here.x) < reach && Math.abs(y - here.y) < reach);
    const draw = (lines: number[][][], width: number, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      for (const l of lines) {
        if (!near(l)) continue;
        l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      }
      c.stroke();
    };
    draw(city.lanes, 5, '#22393a');
    draw(city.roads, 10, '#2d4b4b');
    draw([city.way], 14, '#2d4b4b');
    // the way ahead
    const ahead: number[][] = [];
    for (let m = 0; m < 620; m += 6) {
      const p = at(ride.metres + m);
      ahead.push([p.x, p.y]);
    }
    draw([ahead], 13, '#0f6fa8');
    draw([ahead], 8.5, '#4fc6ff');
  }
}

/** A made-up city around the route: ring roads, streets that cross them, parks and lakes. */
const city = (() => {
  let seed = 11;
  const any = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const way: number[][] = [];
  for (let m = 0; m <= LENGTH; m += 12) {
    const p = at(m);
    way.push([p.x, p.y]);
  }
  const ring = (s: number) => way.filter((_, i) => i % 3 === 0).map(([x, y]) => [x * s, y * s]);
  const roads = [0.7, 1.3].map(ring);
  const lanes = [0.8, 0.9, 1.1, 1.2].map(ring);
  for (let i = 0; i < 44; i++) {
    const p = at((LENGTH / 44) * (i + any() * 0.5));
    const out = Math.atan2(p.y, p.x) + (any() - 0.5) * 0.5;
    const line: number[][] = [];
    for (let r = -420; r <= 420; r += 70)
      line.push([p.x + Math.cos(out + r * 0.0004) * r, p.y + Math.sin(out + r * 0.0004) * r]);
    (i % 4 ? lanes : roads).push(line);
  }
  const parks = Array.from({ length: 26 }, (_, i) => {
    const p = at(LENGTH * any());
    const s = 1 + (any() > 0.5 ? 1 : -1) * (0.13 + any() * 0.14);
    return {
      x: p.x * s,
      y: p.y * s,
      rx: 26 + any() * 54,
      ry: 18 + any() * 34,
      turn: any() * 3,
      water: i % 3 === 0,
    };
  });
  return { way, roads, lanes, parks };
})();
