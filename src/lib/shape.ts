import sharp from 'sharp';
import type { Screen } from '../content/projects';

/** How much wider its bezel makes a device, and how tall a window's title bar is, both for a width of 1. */
const frame = {
  phone: [0.06, 0],
  android: [0.06, 0],
  display: [0.028, 0],
  browser: [0, 0.031],
  terminal: [0, 0.034],
} as const;

/** The real size of a picture, and the width of its whole device for its height, so a row of them lines up. */
export async function shapeOf(screen: Screen) {
  const { width, height } =
    screen.on === 'terminal'
      ? { width: 16, height: 10 }
      : await sharp(`public/${screen.src}.webp`).metadata();
  const [bezel, bar] = frame[screen.on];
  const ratio = width / height;
  return { width, height, ratio, shape: (1 + bezel) / (1 / ratio + bezel + bar) };
}
