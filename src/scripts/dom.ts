export const $ = <T extends Element = HTMLElement>(selector: string, within: ParentNode = document) =>
  within.querySelector<T>(selector)!;
export const $$ = <T extends Element = HTMLElement>(selector: string, within: ParentNode = document) => [
  ...within.querySelectorAll<T>(selector),
];

export const root = document.documentElement;
/** True when the visitor asked their device for less motion. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 to 1 between two values, easing at both ends. */
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Address of a file in public/. */
export const file = (path: string) => (root.dataset.base || '/') + path;

/** Sets an attribute only when it changes, so the browser has nothing to recalculate otherwise. */
export const mark = (name: string, value: string | null) => {
  if (root.getAttribute(name) === value) return;
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
};

export const nextFrame = () => new Promise<number>(requestAnimationFrame);
