/* The night ride: a wet city road, out of focus, and the bike's parts in front of it. */

/** Metres between two street lamps. */
export const GAP = 26;

export const ROAD = `
uniform vec2 uVanish;     // CSS pixels: where the road meets the sky
uniform float uFocal;     // CSS pixels per unit of slope
uniform float uDist;      // metres ridden
uniform float uRoll;      // how far the world leans, in radians
uniform float uBend;      // how sharply the road turns ahead, 1 / metres
uniform float uHeading;
uniform float uTime;
const float EYE = 1.35, GAP = ${GAP}.;
const vec3 AMBER = vec3(1., .60, .27), COOL = vec3(.78, .88, 1.);

vec2 q;
// a light out of focus: a soft disc, a little brighter at its rim
float disc(vec2 at, float r) {
  float d = length(q - at);
  return smoothstep(r + 1.6, r - 1.6, d) * (.72 + .28 * smoothstep(r * .35, r * .95, d));
}
vec2 seen(float x, float up, float z) {
  return vec2(x + .5 * uBend * z * z, EYE - up) / z * uFocal;
}
float stripe(float x, float w, float soft) {
  return smoothstep(w + soft, w - soft, abs(x)) * min(1., w / soft);
}

void main() {
  q = s - uVanish;
  float cs = cos(uRoll), sn = sin(uRoll);
  q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  float x = q.x / uFocal, y = q.y / uFocal, up = -y;

  // dusk, with the city's glow on the horizon
  vec3 c = mix(vec3(.300, .128, .075), vec3(.092, .055, .100), smoothstep(0., .10, up));
  c = mix(c, vec3(.021, .030, .074), smoothstep(.05, .42, up));
  c = mix(c, vec3(.007, .011, .034), smoothstep(.35, 1.1, up));

  // the skyline: dark blocks, and their windows as soft dots
  float a = x + uHeading;
  float id = floor(a * 13.), tall = .020 + .075 * hash(vec2(id, 3.)) * hash(vec2(id, 9.));
  c = mix(c, vec3(.013, .012, .022), smoothstep(tall + .006, tall - .006, up) * .86);
  if (up > -.01 && up < .16) {
    vec2 g = vec2(a * uFocal / 19., up * uFocal / 13.);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 n = floor(g) + vec2(i, j);
      float h = hash(n + 31.);
      if (n.y < 0. || n.y > 5. || h < .52) continue;
      vec2 at = n + .5 + (vec2(hash(n + 5.), hash(n + 17.)) - .5) * .8;
      float d = length((g - at) * vec2(19., 13.)), r = 3.2 + 4. * hash(n + 2.);
      vec3 hue = mix(mix(AMBER, vec3(1., .30, .16), step(.86, hash(n + 8.))), COOL, step(.62, hash(n + 11.)));
      c += hue * smoothstep(r + 1.5, r - 1.5, d) * pow(hash(n + 23.), 2.6) * .55 * exp(-n.y * .5);
    }
  }

  if (y > 0.) {
    float z = EYE / max(y, .0006), px = z / uFocal;
    float X = x * z - .5 * uBend * z * z, Z = z + uDist;
    vec3 ground = vec3(.0085, .0095, .0150) * (1. + .5 * (hash(vec2(floor(X * 26.), 1.)) - .5) * smoothstep(16., 3., z));
    float low = exp(-pow((X - .15) / (1. + z * .11), 2.)) * smoothstep(1.2, 5., z) * exp(-z / 21.);
    float near = mod(Z + GAP * .5, GAP) - GAP * .5;
    float pool = exp(-near * near / 70. - (X + 1.) * (X + 1.) / 26.) * exp(-z / 90.);
    vec3 light = vec3(1., .93, .80) * low * 2.6 + AMBER * pool * .95;
    ground += light * .030;
    // markings: a solid edge on the left, dashes on the right, the far edge beyond them
    float soft = max(.035, px * 1.4), run = max(.8, z * px * 1.6);
    float m = mod(Z, 9.), dash = smoothstep(0., run, m) * smoothstep(3.2 + run, 3.2, m) / max(1., run * .55);
    float paint = stripe(X + 1.85, .06, soft) + stripe(X - 1.75, .065, soft) * dash + stripe(X - 5.4, .06, soft) * .6;
    ground += paint * (light * .42 + .010);
    c = mix(c * .55, ground, exp(-z / 95.));
  }

  // street lamps: amber on our side, cooler across the road; the wet road smears them downwards
  for (int i = 0; i < 9; i++) {
    float z = float(i + 1) * GAP - mod(uDist, GAP);
    if (z < 1.6) continue;
    float far = 1. / (1. + z * z / 5200.), r = 8.5 + 26. / z;
    float close = smoothstep(3., 14., z);
    c += AMBER * disc(seen(-3.6, 7.3, z), r) * (.78 * far + .05) * close;
    c += COOL * disc(seen(9.6, 7.6, z + 9.), r * .92) * (.30 * far + .03) * smoothstep(8., 26., z + 9.);
    vec2 w = seen(-3.2, -7.3 + 2. * EYE, z);
    if (q.y > 0.) {
      vec2 d = (q - w) / vec2(r * .9, r * 4.2);
      c += AMBER * exp(-dot(d, d)) * .13 * far;
    }
  }
  // someone ahead, and traffic the other way
  float ahead = 27. + 7. * sin(uTime * .23), lane = .15 + .3 * sin(uTime * .17);
  float brake = .55 + .9 * smoothstep(.75, 1., sin(uTime * .31));
  for (int k = -1; k <= 1; k += 2) {
    c += vec3(1., .045, .018) * disc(seen(lane + float(k) * .68, .82, ahead), 7.) * brake;
    vec2 d = (q - seen(lane + float(k) * .68, -.82 + 2. * EYE - 1.35, ahead)) / vec2(7., 26.);
    if (q.y > 0.) c += vec3(1., .05, .02) * exp(-dot(d, d)) * .10 * brake;
  }
  for (int k = 0; k < 3; k++) {
    float z = mod(float(k) * 61. + 30. - uDist * 1.8, 183.) + 2.5;
    float r = 7. + 22. / z, b = .95 * smoothstep(183., 120., z) / (1. + z / 60.);
    c += vec3(1., .92, .78) * (disc(seen(4.9, .72, z), r) + disc(seen(6.1, .72, z), r)) * b;
  }
  o = vec4(c, 1.);
}`;

export const COCKPIT = `
uniform sampler2D uRoad, uBar, uBarLight, uPhone, uPhoneLight;
uniform vec4 uBarBox, uPhoneBox;
uniform vec4 uLamps[2];   // how much each of the eight lamp places is lit
uniform vec3 uGlow;       // the light of the phone's own picture
uniform vec4 uKeys[3];    // middle and half size of each key, on the bar's picture
uniform vec3 uDown;       // how far each key is pressed
uniform float uTilt, uTime;
const vec3 AMBER = vec3(1., .66, .36), SKY = vec3(.80, .88, 1.15);

vec4 part(sampler2D colour, sampler2D light, vec2 p, float shade) {
  vec4 t = texture(colour, p);
  t.a *= step(0., p.x) * step(p.x, 1.) * step(0., p.y);
  float lamp = 0.;
  for (int i = 0; i < 8; i++) {
    float w = uLamps[i / 4][i % 4];
    if (w > .002) lamp += w * cell(light, p, i);
  }
  // painted parts keep their colour under any light
  float top = max(max(t.r, t.g), max(t.b, 1e-4)), low = min(min(t.r, t.g), t.b);
  vec3 paint = mix(vec3(1.), t.rgb / top, smoothstep(.62, .86, 1. - low / top));
  vec3 c = t.rgb * SKY * .46 + paint * (lamp * AMBER * 1.05 + cell(light, p, 8) * uGlow);
  return vec4(c * shade * t.a, t.a);
}

void main() {
  vec3 c = texture(uRoad, u).rgb;
  float line = uBarBox.y + uBarBox.w * .56;
  // under the bars it is dark: the tank, the rider
  c *= 1. - .955 * smoothstep(line - uBarBox.w * .16, line + uBarBox.w * .22, s.y);

  // the phone's arm goes on down, and ends behind the bar
  vec2 a = (s - uPhoneBox.xy) / uPhoneBox.zw;
  vec4 p = part(uPhone, uPhoneLight, vec2(a.x, min(a.y, .985)), 1.) * step(s.y, line);
  c = c * (1. - p.a) + p.rgb;

  // a pressed key sinks into the pod: it shrinks a little and falls into shade
  vec2 b = (s - uBarBox.xy) / uBarBox.zw;
  float shade = 1.;
  float cs = cos(uTilt), sn = sin(uTilt);
  for (int i = 0; i < 3; i++) {
    vec4 k = uKeys[i];
    vec2 d = (b - k.xy) * uBarBox.zw, h = k.zw * uBarBox.zw;
    d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    float r = h.x * .46;
    vec2 e = abs(d) - h + r;
    float far = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - r;
    float on = smoothstep(1.2, -1.2, far) * uDown[i];
    b = mix(b, k.xy + (b - k.xy) * 1.06, on);
    shade *= 1. - on * mix(.56, .22, smoothstep(-h.y, h.y * .6, d.y));
  }
  // in a tall window its picture may end before the window does: the bar goes on
  vec4 bar = part(uBar, uBarLight, vec2(clamp(b.x, .002, .998), b.y), shade) * step(b.y, 1.);
  c = c * (1. - bar.a) + bar.rgb;

  vec2 v = u - .5;
  c *= 1. - dot(v, v) * .55;
  c = encode(film(c * 1.5));
  o = vec4(c + (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 160., 1.);
}`;
