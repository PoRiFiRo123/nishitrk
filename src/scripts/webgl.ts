/* The few WebGL 2 steps the room and the live project pages share. */
import { file, forced } from './dom';

/**
 * Opens WebGL, or throws where drawing would be slow: computers without a graphics chip get still
 * pictures instead. Adding ?live to the address overrides that.
 */
export function openWebGL(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !forced,
  });
  if (!gl) throw new Error('WebGL 2 is not available here');
  const chip = gl.getExtension('WEBGL_debug_renderer_info');
  const name = chip ? String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL)) : '';
  if (!forced && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name))
    throw new Error(`No graphics chip: ${name}`);
  return gl;
}

export type Program = { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> };

/** Compiles a program and looks up all its uniforms. */
export function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) || 'program');
  const at: Program['at'] = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i)!;
    at[name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, name);
  }
  return { program, at };
}

/** Loads a picture exactly as it is stored: no colour conversion, transparency left alone. */
export async function picture(path: string): Promise<ImageBitmap | HTMLImageElement> {
  const response = await fetch(file(path));
  if (!response.ok) throw new Error(`${path} did not load (${response.status})`);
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

/** The room's colour science: a film-like curve and the screen's own encoding. */
export const COLOUR = `
vec3 film(vec3 x) {
  x = max(x, 0.) * .62;
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}
vec3 encode(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
}`;
