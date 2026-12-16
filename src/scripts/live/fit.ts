import type { Box } from './painter';

export type Spot = number[];

/** A point on a picture (0 to 1), in CSS pixels on the stage. */
export const place = ([u, v]: Spot, box: Box): Spot => [box.x + u * box.w, box.y + v * box.h];

export const middle = (quad: Spot[]): Spot => [
  quad.reduce((s, p) => s + p[0], 0) / quad.length,
  quad.reduce((s, p) => s + p[1], 0) / quad.length,
];

/** The CSS transform that lays a w by h element on four corners: top left, top right, bottom right, bottom left. */
export function layOn(w: number, h: number, [a, b, c, d]: Spot[]) {
  const dx1 = b[0] - c[0];
  const dy1 = b[1] - c[1];
  const dx2 = d[0] - c[0];
  const dy2 = d[1] - c[1];
  const sx = a[0] - b[0] + c[0] - d[0];
  const sy = a[1] - b[1] + c[1] - d[1];
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const k = (dx1 * sy - sx * dy1) / den;
  const m = [
    (b[0] - a[0] + g * b[0]) / w,
    (b[1] - a[1] + g * b[1]) / w,
    0,
    g / w,
    (d[0] - a[0] + k * d[0]) / h,
    (d[1] - a[1] + k * d[1]) / h,
    0,
    k / h,
    0,
    0,
    1,
    0,
    a[0],
    a[1],
    0,
    1,
  ];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join(',')})`;
}
