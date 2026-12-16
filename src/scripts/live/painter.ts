/*
 * Draws the live project pages. Like the room, every light in the 3D scene is its own picture and
 * the shader adds them up, so a street lamp can pass by and a screen can colour its surroundings.
 */
import { COLOUR, compile, openWebGL, picture, type Program } from '../webgl';

/** A place on the stage, in CSS pixels from its top left corner. */
export type Box = { x: number; y: number; w: number; h: number };
export type Values = Record<string, number | number[] | Float32Array | WebGLTexture>;

const VERTEX = `#version 300 es
in vec2 p;
uniform vec4 uBox;
uniform vec2 uStage;
uniform float uFlip;
out vec2 u;   // 0 to 1 across the box, from its top left
out vec2 s;   // CSS pixels on the stage
void main() {
  u = p;
  s = uBox.xy + p * uBox.zw;
  vec2 c = s / uStage * 2. - 1.;
  gl_Position = vec4(c.x, uFlip * c.y, 0., 1.);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 u, s;
out vec4 o;
uniform vec2 uStage;
${COLOUR}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// one of nine grey pictures on a sheet; stored as square roots
float cell(sampler2D t, vec2 u, int i) {
  vec2 c = (vec2(i % 3, i / 3) + clamp(u, .003, .997)) / 3.;
  float v = texture(t, c).r;
  return v * v;
}
`;

export class Painter {
  readonly gl: WebGL2RenderingContext;
  width = 1;
  height = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = openWebGL(canvas);
    this.gl = gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
  }

  program(fragment: string) {
    // every program reads the corner from the same slot
    return compile(this.gl, VERTEX.replace('in vec2 p', 'layout(location = 0) in vec2 p'), HEAD + fragment);
  }

  /** Puts a picture on the graphics chip. Grey ones take a quarter of the memory. */
  async texture(path: string, grey = false) {
    const { gl } = this;
    const image = await picture(path);
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (grey) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.edges();
    if ('close' in image) image.close();
    return texture;
  }

  /** A picture to draw into, for anything soft enough to draw small. */
  surface(): { texture: WebGLTexture; frame: WebGLFramebuffer } {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.edges();
    return { texture, frame: gl.createFramebuffer()! };
  }

  private edges() {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Fits the canvas to the stage. density: canvas pixels per CSS pixel. */
  size(width: number, height: number, density: number) {
    this.width = width;
    this.height = height;
    const w = Math.round(width * density);
    const h = Math.round(height * density);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  /** Sends what follows to a surface, at that density, or back to the screen. */
  target(to: { texture: WebGLTexture; frame: WebGLFramebuffer; w?: number; h?: number } | null, density = 1) {
    const { gl } = this;
    if (!to) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.flip = -1;
      return;
    }
    const w = Math.max(2, Math.round(this.width * density));
    const h = Math.max(2, Math.round(this.height * density));
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    if (to.w !== w || to.h !== h) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, to.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to.texture, 0);
      to.w = w;
      to.h = h;
    }
    gl.viewport(0, 0, w, h);
    this.flip = 1; // a surface is read from its top left as well
  }
  private flip = -1;

  draw({ program, at }: Program, values: Values, box?: Box) {
    const { gl } = this;
    gl.useProgram(program);
    const b = box ?? { x: 0, y: 0, w: this.width, h: this.height };
    gl.uniform4f(at.uBox, b.x, b.y, b.w, b.h);
    gl.uniform2f(at.uStage, this.width, this.height);
    gl.uniform1f(at.uFlip, this.flip);
    let unit = 0;
    for (const [name, v] of Object.entries(values)) {
      const where = at[name];
      if (!where) continue;
      if (typeof v === 'number') gl.uniform1f(where, v);
      else if (v instanceof WebGLTexture) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v);
        gl.uniform1i(where, unit++);
      } else if (v instanceof Float32Array) gl.uniform4fv(where, v);
      else if (Array.isArray(v))
        [null, null, gl.uniform2fv, gl.uniform3fv, gl.uniform4fv][v.length]?.call(gl, where, v);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
