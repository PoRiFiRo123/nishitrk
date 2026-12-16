/**
 * What the camera sees on the first screen, in metres: centre (x, z), half width, half height.
 *
 * Kept free of imports on purpose: the page prints this function into its first inline script, so
 * the photo that shows while the live room loads sits exactly where the live room will be.
 */
export function heroView(width: number, height: number, lift: number) {
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const aspect = width / height;
  let k = clamp((aspect - 0.6) / 0.9, 0, 1);
  k = k * k * (3 - 2 * k);
  let h = mix(2.08, 1.7, k);
  let w = h * aspect;
  if (w > 3.56) {
    w = 3.56;
    h = w / aspect;
  }
  const top = aspect < 1 ? 2.57 : 2.34;
  return {
    x: clamp(mix(0, 0.085, k), -1.79 + w / 2, 1.79 - w / 2),
    z: clamp(mix(1.4, 1.315, k) + lift, 0.3 + h / 2, top - h / 2),
    hw: w / 2,
    hh: h / 2,
  };
}
