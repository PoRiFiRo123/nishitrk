/*
 * The room on /how-it-works: the same renderer the home page uses, with a hand on every fader. Until
 * it is ready, and on computers without a graphics chip, five pictures laid over each other stand in.
 */
import { LIGHTS, type LightId } from '../../content/lights';
import { heroView } from '../../lib/hero-view';
import { calm, clamp, file, mix } from '../dom';
import { lampWeights, RoomRenderer, type Device, type Rect } from '../room/gl';
import { DAY, GLOW, levelsOf, type Levels, type Mix, type RGB } from '../room/lights';
import { Pace } from '../room/pace';
import room from '../../content/room.json';

/** The part of the wall the pictures cover, and the part the depth picture covers, in metres. */
const WIDE = [-1.8, 1.8, 0.42, 2.34];
const DEEP = [-1.8, 1.8, 0.28, 2.58];

const still = (layer: number) => ({ a: layer, b: layer, fade: 0, to: layer });
const DEVICES: Device[] = ['frame', 'phone', 'bike', 'monitor'];

export class Stage {
  /** Where the light is heading. */
  goal: Mix = DAY.evening;
  /** How bright the screens themselves are. */
  power = 1;
  swing = 0;
  swingSpeed = 0;
  held = false;
  parallaxTo: [number, number] = [0, 0];
  /** Called on every frame that draws, with the time in seconds. */
  tick?: (now: number) => boolean | void;

  live = false;
  private light: Mix = structuredClone(DAY.night);
  private powerNow = 0;
  private parallax: [number, number] = [0, 0];
  private renderer?: RoomRenderer;
  private pace = new Pace();
  private view: Rect = { x: 0, z: 1.3, hw: 1, hh: 1 };
  private W = 1;
  private H = 1;
  private raf = 0;
  private last = 0;
  private moved = false;
  /** 0 while the five sheets hang apart, 1 once they lie on top of each other. */
  private joined = 0;

  constructor(
    readonly box: HTMLElement,
    private canvas: HTMLCanvasElement,
    private sheets: Record<LightId, HTMLElement>,
    private depth: HTMLElement,
  ) {
    new ResizeObserver(() => this.layout()).observe(box);
    document.addEventListener('visibilitychange', () => this.wake());
    this.layout();
  }

  /* ---------- where everything is ---------- */

  private layout() {
    this.W = this.box.clientWidth;
    this.H = this.box.clientHeight;
    if (!this.W || !this.H) return;
    this.view = heroView(this.W, this.H, 0);
    for (const s of Object.values(this.sheets)) this.lay(s, WIDE);
    this.lay(this.depth, DEEP);
    this.depth.style.transform = this.depth.dataset.home!;
    this.hang(this.joined);
    this.moved = true;
    this.wake();
  }

  /** Gives a picture the size it has in the room, and remembers where it belongs. */
  private lay(element: HTMLElement, [x0, x1, z0, z1]: number[]) {
    const { x, z, hw, hh } = this.view;
    const k = this.W / (2 * hw);
    element.style.width = `${(x1 - x0) * k}px`;
    element.style.height = `${(z1 - z0) * k}px`;
    element.dataset.home = `matrix(1, 0, 0, 1, ${(x0 - x + hw) * k}, ${(z + hh - z1) * k})`;
  }

  /** From metres on the wall to pixels in the box. `lift` is how far in front of the wall it hangs. */
  at([x, z]: [number, number], lift = 0): [number, number] {
    const v = this.view;
    return [
      ((x - lift * this.parallax[0] - v.x + v.hw) / (2 * v.hw)) * this.W,
      ((v.z + v.hh - z + lift * this.parallax[1]) / (2 * v.hh)) * this.H,
    ];
  }

  /** The middle of the bulb, as it hangs now. */
  bulb(): [number, number] {
    const [px, pz] = room.pivot;
    const length = pz - room.bulb[1];
    return this.at([px + Math.sin(this.swing) * length, pz - Math.cos(this.swing) * length], 0.4);
  }
  hook = () => this.at(room.pivot as [number, number], 0.4);
  lamps = () => lampWeights(this.swing);

  /**
   * Hangs the five sheets one behind the other, turned a little to the side, or brings them together.
   * `t` runs from 0 to 1.
   */
  hang(t: number) {
    this.joined = t;
    const { W, H } = this;
    const tall = this.box.hasAttribute('data-tall');
    const n = LIGHTS.length;
    LIGHTS.forEach(({ id }, i) => {
      const sheet = this.sheets[id];
      const w = parseFloat(sheet.style.width);
      const [, , , , hx, hy] = sheet.dataset.home!.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
      // how big and where it hangs while it is on its own
      const wide = tall ? Math.min(W * 0.58, H * 0.8) : Math.min(W * 0.36, H * 0.66);
      const s = wide / w;
      const reach = tall ? [W * 0.05, W * 0.95 - wide] : [W * 0.46, W * 0.97 - wide];
      const drop = tall ? [H * 0.17, H - wide * 0.66 - 12] : [H * 0.1, H * 0.5];
      const from = {
        a: s * 0.94,
        b: s * 0.13,
        c: 0,
        d: s * 0.98,
        e: mix(reach[1], reach[0], i / (n - 1)),
        f: mix(drop[0], drop[1], i / (n - 1)),
      };
      const own = clamp((t - i * 0.07) / 0.6, 0, 1);
      const p = own * own * (3 - 2 * own);
      const m = [
        mix(from.a, 1, p),
        mix(from.b, 0, p),
        mix(from.c, 0, p),
        mix(from.d, 1, p),
        mix(from.e, hx, p),
        mix(from.f, hy, p),
      ];
      sheet.style.transform = `matrix(${m.map((v) => v.toFixed(4)).join(',')})`;
      sheet.style.setProperty('--apart', (1 - p).toFixed(3));
      sheet.style.setProperty('--grow', (1 / mix(s, 1, p)).toFixed(3));
    });
    this.box.style.setProperty('--dark', String(1 - clamp((t - 0.9) / 0.1, 0, 1)));
    this.paintSheets();
  }

  /**
   * On its own a sheet shows its light in full; the closer they come, the nearer each gets to its
   * share of the sum. Then the live room takes over, or without one the sheets go on doing its job.
   */
  private paintSheets() {
    const levels = levelsOf(this.light);
    const over = this.live ? clamp((this.joined - 0.9) / 0.1, 0, 1) : 0;
    for (const { id } of LIGHTS) {
      const { style } = this.sheets[id];
      const share = clamp(levels[id] * 1.1, 0, 1) ** 0.6;
      style.opacity = (mix(share, 1, Number(style.getPropertyValue('--apart'))) * (1 - over)).toFixed(3);
    }
  }

  levels = (): Levels => levelsOf(this.light);

  /* ---------- every frame ---------- */

  wake() {
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private frame(ms: number) {
    this.raf = 0;
    if (document.hidden) return void (this.last = 0);
    const gap = this.last ? ms - this.last : 16;
    this.last = ms;
    const dt = Math.min(0.05, gap / 1000);
    let moving = this.tick?.(ms / 1000) || false;
    moving = this.fade(dt) || moving;
    moving = this.sway(dt) || moving;
    for (const i of [0, 1] as const) {
      const left = this.parallaxTo[i] - this.parallax[i];
      if (Math.abs(left) > 2e-5) moving = true;
      this.parallax[i] += left * (1 - Math.exp(-dt * 6));
    }
    this.paintSheets();
    if (this.live) {
      this.renderer!.resize(this.W, this.H, this.pace.density(moving));
      this.renderer!.draw(
        {
          camera: this.view,
          parallax: this.parallax,
          swing: this.swing,
          light: this.light,
          glow: Object.fromEntries(
            DEVICES.map((d) => [d, GLOW[d].tint.map((c) => c * GLOW[d].strength * this.light.glow) as RGB]),
          ) as Record<Device, RGB>,
          screens: { frame: still(0), phone: still(0), bike: still(0), monitor: still(0) },
          closeUps: [],
          portrait: false,
          power: this.powerNow,
        },
        ms / 1000,
      );
      if (moving && this.moved) this.pace.note(gap);
    }
    if (moving) this.wake();
    else {
      this.last = 0;
      this.pace.rest();
      // one more, sharp, now that everything rests
      if (this.moved) {
        this.moved = false;
        this.wake();
        return;
      }
    }
    this.moved = moving;
  }

  private fade(dt: number) {
    const { light, goal } = this;
    const step = 1 - Math.exp(-dt * (calm.matches ? 60 : 5));
    let moving = false;
    const near = (from: number, to: number) => {
      const left = to - from;
      if (Math.abs(left) > 1.5e-3) moving = true;
      else return to;
      return from + left * step;
    };
    for (const name of ['sky', 'sun', 'gold', 'bulb'] as const)
      for (let i = 0; i < 3; i++) light[name][i] = near(light[name][i], goal[name][i]);
    light.exposure = near(light.exposure, goal.exposure);
    light.contrast = near(light.contrast, goal.contrast);
    light.glow = near(light.glow, goal.glow);
    light.shade = 0;
    this.powerNow = near(this.powerNow, this.power);
    return moving;
  }

  /** The pendant: a damped pendulum, 0.82 m long. */
  private sway(dt: number) {
    if (this.held) return true;
    if (Math.abs(this.swing) < 4e-4 && Math.abs(this.swingSpeed) < 4e-3) {
      this.swing = this.swingSpeed = 0;
      return false;
    }
    const reach = Math.hypot(this.swing, this.swingSpeed / 3.45);
    const drag = 0.3 + 1.4 * Math.exp(-reach / 0.02);
    for (let i = 0; i < 4; i++) {
      this.swingSpeed += ((-11.9 * Math.sin(this.swing) - drag * this.swingSpeed) * dt) / 4;
      this.swing += (this.swingSpeed * dt) / 4;
    }
    return true;
  }

  /* ---------- start ---------- */

  async start() {
    const renderer = new RoomRenderer(this.canvas);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.live = false;
      this.box.removeAttribute('data-live');
      this.wake();
    });
    const small = this.W < 900;
    await Promise.all([
      renderer.loadWide(small),
      renderer.loadPendant(),
      renderer.loadScreen('frame', ['screens/frame-brief.webp'], [1280, 750]),
      renderer.loadScreen('phone', ['shots/paisa-home-dark.webp'], [603, 1311]),
      renderer.loadScreen('bike', ['shots/moto-connected.webp'], [1080, 607]),
      renderer.loadScreen('monitor', ['screens/monitor.webp'], small ? [1536, 648] : [2048, 864]),
    ]);
    this.renderer = renderer;
    this.live = true;
    this.box.setAttribute('data-live', '');
    this.moved = true;
    this.wake();
  }

  /** The room in one light, as a picture. tools/pictures.mjs asks for these. */
  picture(light: Mix, power: number, width: number, height: number) {
    const [x0, x1, z0, z1] = WIDE;
    const r = this.renderer!;
    r.resize(width, height, 1);
    r.draw(
      {
        camera: { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hh: (z1 - z0) / 2 },
        parallax: [0, 0],
        swing: 0,
        light,
        glow: Object.fromEntries(
          DEVICES.map((d) => [d, GLOW[d].tint.map((c) => c * GLOW[d].strength * light.glow) as RGB]),
        ) as Record<Device, RGB>,
        screens: { frame: still(0), phone: still(0), bike: still(0), monitor: still(0) },
        closeUps: [],
        portrait: false,
        power,
      },
      0,
    );
    return this.canvas.toDataURL('image/png');
  }
}

export const pictureOf = (id: LightId) => file(`works/${LIGHTS.find((l) => l.id === id)!.file}.webp`);
