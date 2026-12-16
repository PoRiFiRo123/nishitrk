/** The room around the television at night. Everything in it is lit by what is on the screen. */
export const DEN = `
uniform sampler2D uSet, uSetLight, uHand, uHandLight;
uniform vec4 uSetBox, uHandBox;
uniform vec4 uSetK[2];    // strength of the room's lights: behind the screen left, middle, right; the screen itself; the bulb
uniform vec4 uHandK;      // the same for the remote: the screen left, middle, right; the bulb
uniform vec4 uTv[3];      // the colours on the screen, as light
uniform vec3 uBulb, uNight;
uniform vec4 uPress[2];   // keys going down: place on the remote, size, how far (below zero: a side of the ring)
uniform float uEnd, uTime;

void main() {
  vec2 p = (s - uSetBox.xy) / uSetBox.zw;
  vec3 light = uNight;
  for (int i = 0; i < 3; i++) {
    int f = i + 3;
    light += uTv[i].rgb * (cell(uSetLight, p, i) * uSetK[0][i] * uTv[i].a + cell(uSetLight, p, f) * uSetK[f / 4][f % 4]);
  }
  light += uBulb * cell(uSetLight, p, 6) * uSetK[1].z;
  vec3 c = texture(uSet, p).rgb * light;
  c *= clamp((1. - p.y) / uEnd, 0., 1.);

  // the remote, nearer to you
  vec2 h = (s - uHandBox.xy) / uHandBox.zw;
  vec2 e = abs(h - vec2(.5, .497)) * uHandBox.zw - vec2(.375, .458 / .3875) * uHandBox.z + uHandBox.z * .25;
  float off = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - uHandBox.z * .25;
  c *= 1. - .62 * exp(-max(off, 0.) / (uHandBox.z * .13));
  float shade = 1.;
  for (int i = 0; i < 2; i++) {
    vec4 k = uPress[i];
    float d = length((h - k.xy) * uHandBox.zw) / (k.z * uHandBox.z);
    if (k.w < 0.) shade *= 1. + k.w * .5 * exp(-d * d * .55);
    else {
      float on = smoothstep(1.06, .94, d) * k.w;
      h = mix(h, k.xy + (h - k.xy) * 1.05, on);
      shade *= 1. - on * .42;
    }
  }
  vec4 t = texture(uHand, h);
  t.a *= step(0., h.x) * step(h.x, 1.) * step(0., h.y) * step(h.y, 1.);
  vec3 r = t.rgb * uNight * 2.2 + uBulb * cell(uHandLight, h, 3) * uHandK.w * vec3(.72, .78, .9);
  for (int i = 0; i < 3; i++) r += uTv[i].rgb * cell(uHandLight, h, i) * uHandK[i];
  c = mix(c, r * shade, t.a);

  vec2 v = u - .5;
  c *= 1. - dot(v, v) * .5;
  c = encode(film(c * 1.5));
  o = vec4(c + (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 160., 1.);
}`;
