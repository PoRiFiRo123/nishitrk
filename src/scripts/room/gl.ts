/*
 * Draws the room. Every light in the 3D scene was rendered to its own picture; the shader adds
 * them up, so any light can change colour or go out while you watch.
 */
import room from '../../content/room.json';
import { file, nextFrame } from '../dom';
import type { Mix, RGB } from './lights';

export type Rect = { x: number; z: number; hw: number; hh: number };
export type Device = 'frame' | 'phone' | 'bike' | 'monitor';
export type CloseUp = Device | 'bulb' | 'pi';
/** What a screen shows: layer `a`, or a fade from `a` to `b`. */
export type ScreenState = { a: number; b: number; fade: number; to: number };

export type Scene = {
  camera: Rect;
  parallax: [number, number];
  swing: number;
  light: Mix;
  glow: Record<Device, RGB>;
  screens: Record<Device, ScreenState>;
  closeUps: CloseUp[];
  portrait: boolean;
};

const VERTEX = `#version 300 es
in vec2 p; out vec2 v;
void main() { v = p; gl_Position = vec4(p, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 v;
out vec4 o;

uniform vec4 uView;                 // camera: centre x, z, half width, half height, in metres
uniform vec2 uParallax;
uniform float uTime;
uniform sampler2DArray uWide, uTall, uCloseA, uCloseB, uPendant, uFrame, uPhone, uBike, uMonitor;
uniform sampler2D uDepth;
uniform vec4 uTallRect, uCloseARect, uCloseBRect, uPendantRect;
uniform float uWideOn, uTallOn, uCloseAOn, uCloseBOn;
uniform vec3 uSky, uSun, uGold, uBulb;
uniform vec3 uGlowMonitor, uGlowFrame, uGlowPhone, uGlowBike;
uniform vec4 uSwing;                // weight of each swung lamp picture
uniform float uSwingRest;
uniform mat3 uQuad0, uQuad1, uQuad2, uQuad3;
uniform vec4 uScreen0, uScreen1, uScreen2, uScreen3;
uniform vec2 uCorner0, uCorner1, uCorner2, uCorner3;
uniform vec3 uPivot;                // hook of the pendant, and its angle
uniform vec2 uBulbAt;
uniform vec3 uTone;                 // exposure, shade behind the words, contrast
uniform float uPortrait;

const vec4 WIDE = vec4(-1.8, 1.8, .42, 2.34), DEPTH = vec4(-1.8, 1.8, .28, 2.58);
const vec3 LUMA = vec3(.2126, .7152, .0722);

vec2 within(vec2 p, vec4 r) { return vec2((p.x - r.x) / (r.y - r.x), 1. - (p.y - r.z) / (r.w - r.z)); }
float feather(vec2 u, float f) {
  vec2 a = smoothstep(vec2(0.), vec2(f), u) * smoothstep(vec2(0.), vec2(f), 1. - u);
  return a.x * a.y;
}
// four small grey pictures packed into one layer
vec4 packed(sampler2DArray t, vec2 u, float layer) {
  u = clamp(u, .004, .996) * .5;
  return vec4(
    texture(t, vec3(u, layer)).g,
    texture(t, vec3(u + vec2(.5, 0.), layer)).g,
    texture(t, vec3(u + vec2(0., .5), layer)).g,
    texture(t, vec3(u + .5, layer)).g
  );
}
float noise(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 film(vec3 x) {
  x = max(x, 0.) * .62;
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}
vec3 encode(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
}

void screen(inout vec3 c, sampler2DArray t, mat3 quad, vec4 s, vec2 corner, vec2 p) {
  vec3 h = quad * vec3(p, 1.);
  vec2 u = h.xy / h.z, fw = fwidth(u);
  if (u.x < -.01 || u.x > 1.01 || u.y < -.01 || u.y > 1.01 || h.z <= 0.) return;
  vec2 q = abs(u - .5) * vec2(1., corner.y) - vec2(.5, .5 * corner.y) + corner.x;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner.x;
  float m = 1. - smoothstep(-fw.x, fw.x * .6, d);
  if (m <= 0.) return;
  vec2 k = clamp(u, 0., 1.);
  vec3 a = texture(t, vec3(k, s.x), -.7).rgb;
  if (s.z > 0.) a = mix(a, texture(t, vec3(k, s.y), -.7).rgb, s.z);
  c = mix(c, a * s.w + c * .5, m);
}

void main() {
  vec2 eye = uView.xy + v * uView.zw, p = eye;
  p += uParallax * texture(uDepth, within(p, DEPTH)).r * .66;

  // a light that is off costs nothing
  bool sunOn = uSun.r > 0., goldOn = uGold.r > 0., bulbOn = uBulb.r + uBulb.g + uBulb.b > .001;

  vec3 sky = vec3(0.), sun = sky, gold = sky, bulb = sky;
  vec4 swung = vec4(0.), glow = swung;
  if (uWideOn > 0.) {
    vec2 u = within(p, WIDE);
    sky = texture(uWide, vec3(u, 0.), -.5).rgb;
    if (sunOn) sun = texture(uWide, vec3(u, 1.), -.5).rgb;
    if (goldOn) gold = texture(uWide, vec3(u, 2.), -.5).rgb;
    if (bulbOn) { bulb = texture(uWide, vec3(u, 3.), -.5).rgb; swung = packed(uWide, u, 4.); }
    glow = packed(uWide, u, 5.);
  }
  if (uTallOn > 0.) {
    vec2 u = within(p, uTallRect);
    float m = uWideOn > 0. ? feather(u, .04) * uTallOn : 1.;
    if (m > 0.) {
      sky = mix(sky, texture(uTall, vec3(u, 0.), -.5).rgb, m);
      if (sunOn) sun = mix(sun, texture(uTall, vec3(u, 1.), -.5).rgb, m);
      if (goldOn) gold = mix(gold, texture(uTall, vec3(u, 2.), -.5).rgb, m);
      if (bulbOn) {
        bulb = mix(bulb, texture(uTall, vec3(u, 3.), -.5).rgb, m);
        swung = mix(swung, packed(uTall, u, 4.), m);
      }
      glow = mix(glow, packed(uTall, u, 5.), m);
    }
  }
  float lamp = dot(bulb, LUMA) + .002;
  float ratio = clamp((dot(uSwing, swung) + uSwingRest * lamp) / lamp, 0., 2.5);

  // sharper pictures where the camera gets close
  if (uCloseAOn > 0.) {
    vec2 u = within(p, uCloseARect);
    float m = feather(u, .11) * uCloseAOn;
    if (m > 0.) {
      sky = mix(sky, texture(uCloseA, vec3(u, 0.), -.5).rgb, m);
      if (sunOn) sun = mix(sun, texture(uCloseA, vec3(u, 1.), -.5).rgb, m);
      if (bulbOn) bulb = mix(bulb, texture(uCloseA, vec3(u, 2.), -.5).rgb, m);
    }
  }
  if (uCloseBOn > 0.) {
    vec2 u = within(p, uCloseBRect);
    float m = feather(u, .11) * uCloseBOn;
    if (m > 0.) {
      sky = mix(sky, texture(uCloseB, vec3(u, 0.), -.5).rgb, m);
      if (sunOn) sun = mix(sun, texture(uCloseB, vec3(u, 1.), -.5).rgb, m);
      if (bulbOn) bulb = mix(bulb, texture(uCloseB, vec3(u, 2.), -.5).rgb, m);
    }
  }

  vec3 surface = sky / (dot(sky, LUMA) + .03);
  vec3 c = sky * uSky + sun * uSun + gold * uGold + bulb * ratio * uBulb
    + surface * (glow.x * uGlowMonitor + glow.y * uGlowFrame + glow.z * uGlowPhone + glow.w * uGlowBike);
  vec3 shown = film(c * uTone.x);
  shown = mix(shown, shown * shown * (3. - 2. * shown), uTone.z);

  // a little shade where the words sit
  vec2 w = vec2(v.x + 1., 1. - v.y) * .5;
  float shade = uPortrait > .5
    ? 1. - smoothstep(.16, .47, w.y)
    : (1. - smoothstep(.20, .58, w.x)) * (1. - smoothstep(.50, .86, w.y));
  shown *= 1. - uTone.y * shade;

  screen(shown, uFrame, uQuad0, uScreen0, uCorner0, p);
  screen(shown, uPhone, uQuad1, uScreen1, uCorner1, p);
  screen(shown, uBike, uQuad2, uScreen2, uCorner2, p);
  screen(shown, uMonitor, uQuad3, uScreen3, uCorner3, p);

  // the pendant: a picture with transparency that swings from its hook
  vec2 q = eye + uParallax * .40 - uPivot.xy;
  float cs = cos(uPivot.z), sn = sin(uPivot.z);
  q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y) + uPivot.xy;
  float bright = max(max(uBulb.r, uBulb.g), uBulb.b);
  vec3 hue = uBulb / max(bright, 1e-4);
  float on = clamp(bright * .6, 0., 1.);
  vec2 u = within(q, uPendantRect);
  if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) {
    vec4 a = texture(uPendant, vec3(u, 0.));
    if (a.a > 0.) {
      vec3 e = texture(uPendant, vec3(u, 3.)).rgb;
      vec3 lit = a.rgb * (uSky * 1.1 + uBulb * .10)
        + texture(uPendant, vec3(u, 1.)).rgb * uSun
        + texture(uPendant, vec3(u, 2.)).rgb * uGold;
      lit = film(lit * uTone.x);
      lit = mix(lit, mix(hue, vec3(1.), .78), smoothstep(.45, .9, dot(e, LUMA)) * on);
      shown = mix(shown, lit, a.a);
    }
  } else if (u.y <= 0.) { // its cord
    float d = abs(q.x - uBulbAt.x);
    shown = mix(shown, vec3(.012) + .02 * uSky, 1. - smoothstep(.0030, .0030 + fwidth(d) * 1.2, d));
  }
  float r = length(q - uBulbAt);
  shown += hue * on * (.34 * exp(-r * 9.) + .85 * exp(-r * 34.)) * (1. - shown * .5);

  vec2 edge = v * vec2(.9, .8);
  shown *= 1. - .16 * dot(edge, edge) * dot(edge, edge);
  o = vec4(encode(shown) + (noise(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .018, 1.);
}`;

const DEVICES: Device[] = ['frame', 'phone', 'bike', 'monitor'];
const UNITS = {
  uWide: 0,
  uTall: 1,
  uCloseA: 2,
  uCloseB: 3,
  uPendant: 4,
  uFrame: 5,
  uPhone: 6,
  uBike: 7,
  uMonitor: 8,
  uDepth: 9,
} as const;
type Slot = keyof typeof UNITS;
const SLOT: Record<Device, Slot> = { frame: 'uFrame', phone: 'uPhone', bike: 'uBike', monitor: 'uMonitor' };
const SPARE = 15; // texture unit used only for uploads

type Stack = { texture: WebGLTexture; w: number; h: number; levels: number };
type Loading = { ready: Promise<void>; stack?: Stack; shown: number };

/** From a point on the wall to a point on a screen, worked out from the screen's four corners. */
function quadToScreen(corners: number[][]) {
  const [a, b, c, d] = corners;
  const dx1 = b[0] - c[0];
  const dx2 = d[0] - c[0];
  const dx3 = a[0] - b[0] + c[0] - d[0];
  const dy1 = b[1] - c[1];
  const dy2 = d[1] - c[1];
  const dy3 = a[1] - b[1] + c[1] - d[1];
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  const [A, B, C, D, E, F, G, H, I] = [
    b[0] - a[0] + g * b[0],
    d[0] - a[0] + h * d[0],
    a[0],
    b[1] - a[1] + g * b[1],
    d[1] - a[1] + h * d[1],
    a[1],
    g,
    h,
    1,
  ];
  const inverse = [
    E * I - F * H,
    C * H - B * I,
    B * F - C * E,
    F * G - D * I,
    A * I - C * G,
    C * D - A * F,
    D * H - E * G,
    B * G - A * H,
    A * E - B * D,
  ];
  const s = 1 / (inverse[6] * a[0] + inverse[7] * a[1] + inverse[8]);
  const k = inverse.map((x) => x * s);
  return new Float32Array([k[0], k[3], k[6], k[1], k[4], k[7], k[2], k[5], k[8]]);
}

async function picture(path: string): Promise<ImageBitmap | HTMLImageElement> {
  const response = await fetch(file(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const blob = await response.blob();
  try {
    return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch {
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    await image.decode();
    return image;
  }
}

export class RoomRenderer {
  /** Set once everything needed for the first frame is in place. */
  ready = false;
  /** How many close-up pictures to keep in memory. */
  keep = 5;

  private gl: WebGL2RenderingContext;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private screens: Partial<Record<Device, Stack>> = {};
  private closeUps: Partial<Record<CloseUp, Loading>> = {};
  private small = document.createElement('canvas');
  private hasWide = false;
  private hasTall = false;
  private line: Promise<void> = Promise.resolve();
  private sliceEnd = 0;

  constructor(private canvas: HTMLCanvasElement) {
    // computers that would draw the room without a graphics chip get photographs instead; ?live overrides that
    const anyway = new URLSearchParams(location.search).has('live');
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: !anyway,
    });
    if (!gl) throw new Error('WebGL 2 is not available here');
    const chip = gl.getExtension('WEBGL_debug_renderer_info');
    const name = chip ? String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL)) : '';
    if (!anyway && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name))
      throw new Error(`No graphics chip: ${name}`);
    this.gl = gl;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) || 'shader');
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) || 'program');
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      this.at[name] = gl.getUniformLocation(program, name);
    }
    for (const [name, unit] of Object.entries(UNITS)) gl.uniform1i(this.at[name], unit);
    const empty = this.stack(1, 1, 6);
    for (let unit = 0; unit < 9; unit++) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, empty.texture);
    }

    const shapes: Record<Device, [number, number]> = {
      frame: [0.004, 750 / 1280],
      phone: [0.138, 1311 / 603],
      bike: [0.05, 607 / 1080],
      monitor: [0.002, 864 / 2048],
    };
    DEVICES.forEach((d, i) => {
      gl.uniformMatrix3fv(this.at[`uQuad${i}`], false, quadToScreen(room.quads[d]));
      gl.uniform2f(this.at[`uCorner${i}`], ...shapes[d]);
    });
    gl.uniform4fv(this.at.uPendantRect, room.views.pendant);
    gl.uniform4fv(this.at.uTallRect, room.views.tall);
    gl.uniform2fv(this.at.uBulbAt, room.bulb);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  /* ---------- pictures ---------- */

  private stack(w: number, h: number, layers: number): Stack {
    const { gl } = this;
    const texture = gl.createTexture()!;
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    gl.activeTexture(gl.TEXTURE0 + SPARE);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, w, h, layers);
    gl.texParameteri(
      gl.TEXTURE_2D_ARRAY,
      gl.TEXTURE_MIN_FILTER,
      levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, w, h, levels };
  }

  private put(stack: Stack, layer: number, source: TexImageSource, level = 0, w = stack.w, h = stack.h) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + SPARE);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  private bind(slot: Slot, stack: Stack) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + UNITS[slot]);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack.texture);
  }

  /** Uploads take turns, a few milliseconds per frame, so scrolling never waits for them. */
  private turn() {
    this.line = this.line.then(async () => {
      if (performance.now() < this.sliceEnd) return;
      await nextFrame();
      this.sliceEnd = performance.now() + 5;
    });
    return this.line;
  }

  /** Loads pictures into one stack. */
  private async load(paths: (string | null)[], [w, h]: number[], optional = false): Promise<Stack> {
    const get = (p: string) =>
      optional
        ? picture(p).catch((problem) => {
            console.warn('This screen stays dark.', problem);
            return null;
          })
        : picture(p);
    const pictures = await Promise.all(paths.map((p) => (p ? get(p) : null)));
    const stack = this.stack(w, h, paths.length);
    for (const [layer, p] of pictures.entries()) {
      if (!p) continue;
      await this.turn();
      this.put(stack, layer, this.fitted(p, w, h));
      if ('close' in p) p.close();
    }
    await this.turn();
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + SPARE);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack.texture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    return stack;
  }

  private lights = (name: string) =>
    ['sky', 'sun', 'gold', 'bulb', 'swing', 'glow'].map((light) => `room/${name}-${light}.webp`);

  async loadWide(small: boolean) {
    const name = small ? 'widem' : 'wide';
    this.bind('uWide', await this.load(this.lights(name), room.sizes[name]));
    this.hasWide = true;
  }

  async loadTall() {
    this.bind('uTall', await this.load(this.lights('tall'), room.sizes.tall));
    this.hasTall = true;
  }

  async loadPendant() {
    const [stack, depth] = await Promise.all([
      this.load(
        ['sky', 'sun', 'gold', 'bulb'].map((light) => `room/pend-${light}.webp`),
        room.sizes.pend,
      ),
      picture('room/depth.webp'),
    ]);
    this.bind('uPendant', stack);
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + UNITS.uDepth);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, depth);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Pictures a device can show. Empty layers are drawn later with `paint`. */
  async loadScreen(device: Device, paths: (string | null)[], size: [number, number]) {
    // a missing screenshot leaves that screen dark; the room opens all the same
    const stack = await this.load(paths, size, true);
    this.screens[device] = stack;
    this.bind(SLOT[device], stack);
  }

  /** The picture itself when it has the right size, otherwise a copy that does. */
  private fitted(p: ImageBitmap | HTMLImageElement | HTMLCanvasElement, w: number, h: number) {
    if (p.width === w && p.height === h) return p;
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const pen = copy.getContext('2d')!;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(p, 0, 0, w, h);
    return copy;
  }

  /** Adds a picture to a screen that is already on, once there is time for it. */
  async addScreen(device: Device, layer: number, path: string) {
    const p = await picture(path).catch(() => null);
    if (!p) return;
    await this.turn();
    const { w, h } = this.screens[device]!;
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const pen = copy.getContext('2d')!;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(p, 0, 0, w, h);
    if ('close' in p) p.close();
    await this.turn();
    this.paint(device, layer, copy);
  }

  /** Puts a drawing on a device, with its smaller copies, without touching its other layers. */
  paint(device: Device, layer: number, picture: HTMLCanvasElement) {
    const stack = this.screens[device];
    if (!stack) return;
    const drawing = this.fitted(picture, stack.w, stack.h);
    this.put(stack, layer, drawing);
    const pen = this.small.getContext('2d')!;
    for (let level = 1; level < stack.levels; level++) {
      const w = Math.max(1, stack.w >> level);
      const h = Math.max(1, stack.h >> level);
      this.small.width = w;
      this.small.height = h;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(drawing, 0, 0, w, h);
      this.put(stack, layer, this.small, level, w, h);
    }
  }

  closeUp(name: CloseUp): Loading {
    return (this.closeUps[name] ??= this.loadCloseUp(name));
  }

  private loadCloseUp(name: CloseUp): Loading {
    const loading: Loading = { ready: Promise.resolve(), shown: 0 };
    loading.ready = this.load(
      ['sky', 'sun', 'bulb'].map((light) => `room/${name}-${light}.webp`),
      room.sizes.crop,
    )
      .then((stack) => {
        loading.stack = stack;
      })
      .catch(() => {});
    return loading;
  }

  /** Drops close-ups that are far from where the visitor is. */
  trim(needed: CloseUp[]) {
    const loaded = (Object.keys(this.closeUps) as CloseUp[]).filter((k) => this.closeUps[k]!.stack);
    let extra = loaded.length - this.keep;
    for (const name of loaded) {
      if (extra <= 0) return;
      if (needed.includes(name)) continue;
      this.gl.deleteTexture(this.closeUps[name]!.stack!.texture);
      delete this.closeUps[name];
      extra--;
    }
  }

  /** The close-ups on show: the first two that have loaded. */
  private near = (names: CloseUp[]) => names.filter((n) => this.closeUps[n]?.stack).slice(0, 2);
  isFadingIn = (names: CloseUp[]) => this.near(names).some((n) => this.closeUps[n]!.shown < 1);

  /* ---------- drawing ---------- */

  resize(width: number, height: number, density: number) {
    const w = Math.round(width * density);
    const h = Math.round(height * density);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  draw(s: Scene, time: number) {
    const { gl, at } = this;
    const rgb = (name: string, v: RGB) => gl.uniform3f(at[name], v[0], v[1], v[2]);
    const c = s.camera;
    gl.uniform4f(at.uView, c.x, c.z, c.hw, c.hh);
    gl.uniform2f(at.uParallax, s.parallax[0], s.parallax[1]);
    gl.uniform1f(at.uTime, time % 64);
    rgb('uSky', s.light.sky);
    rgb('uSun', s.light.sun);
    rgb('uGold', s.light.gold);
    rgb('uBulb', s.light.bulb);
    rgb('uGlowMonitor', s.glow.monitor);
    rgb('uGlowFrame', s.glow.frame);
    rgb('uGlowPhone', s.glow.phone);
    rgb('uGlowBike', s.glow.bike);
    gl.uniform3f(at.uTone, s.light.exposure, s.light.shade, s.light.contrast);
    gl.uniform1f(at.uPortrait, s.portrait ? 1 : 0);

    // when the whole view lies inside the tall pictures, the wide ones are not needed at all
    const t = room.views.tall;
    const pad = 0.05;
    const inTall =
      this.hasTall &&
      c.x - c.hw > t[0] + (t[1] - t[0]) * pad &&
      c.x + c.hw < t[1] - (t[1] - t[0]) * pad &&
      c.z - c.hh > t[2] + (t[3] - t[2]) * pad &&
      c.z + c.hh < t[3] - (t[3] - t[2]) * pad;
    gl.uniform1f(at.uWideOn, this.hasWide && !inTall ? 1 : 0);
    gl.uniform1f(at.uTallOn, this.hasTall ? 1 : 0);

    // the lamp was rendered at five angles, 5.5 degrees apart: blend the two nearest
    const angle = Math.max(-2, Math.min(2, (s.swing * 57.2958) / 5.5));
    const low = Math.floor(angle);
    const weights = [0, 0, 0, 0, 0];
    weights[low + 2] += 1 - (angle - low);
    if (angle > low) weights[low + 3] += angle - low;
    gl.uniform4f(at.uSwing, weights[0], weights[1], weights[3], weights[4]);
    gl.uniform1f(at.uSwingRest, weights[2]);
    gl.uniform3f(at.uPivot, room.pivot[0], room.pivot[1], s.swing);

    DEVICES.forEach((d, i) => {
      const q = s.screens[d];
      gl.uniform4f(at[`uScreen${i}`], q.a, q.b, q.fade, 0.92);
    });

    const near = this.near(s.closeUps);
    (['A', 'B'] as const).forEach((side, i) => {
      const name = near[i];
      if (!name) return gl.uniform1f(at[`uClose${side}On`], 0);
      const close = this.closeUps[name]!;
      close.shown = Math.min(1, close.shown + 0.06);
      this.bind(`uClose${side}`, close.stack!);
      gl.uniform4fv(at[`uClose${side}Rect`], room.views[name]);
      gl.uniform1f(at[`uClose${side}On`], close.shown);
    });

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
