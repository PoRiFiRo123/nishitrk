import { mix } from '../dom';
import type { LightId } from '../../content/lights';
import type { Light } from '../../lib/light';

export type RGB = [number, number, number];
/** One setting of every light in the room. */
export type Mix = {
  sky: RGB;
  sun: RGB;
  gold: RGB;
  bulb: RGB;
  exposure: number;
  /** Shade behind the words on the first and last screen. */
  shade: number;
  contrast: number;
  /** How strongly the devices' screens light the wall. */
  glow: number;
  ink: 'dark' | 'light';
  /** Time on the clock, in minutes. */
  minute: number;
};

export const colour = (hex: string, strength = 1): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * strength;
  }) as RGB;
};
export const hsl = (h: number, s: number, l: number) => {
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return (
    '#' +
    [part(0), part(8), part(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};

/** The colour each screen throws on the wall, and how strongly. */
export const GLOW: Record<'monitor' | 'frame' | 'phone' | 'bike', { tint: RGB; strength: number }> = {
  monitor: { tint: colour('#4f9bff'), strength: 2.4 },
  frame: { tint: colour('#ffb97a'), strength: 0.22 },
  phone: { tint: colour('#8f86ff'), strength: 0.36 },
  bike: { tint: colour('#9fdcd6'), strength: 0.16 },
};

const off: RGB = [0, 0, 0];
const setting = (m: Partial<Mix> & Pick<Mix, 'ink' | 'minute'>): Mix => ({
  sky: off,
  sun: off,
  gold: off,
  bulb: off,
  exposure: 1,
  shade: 0,
  contrast: 0,
  glow: 0.1,
  ...m,
});

/** The room through the day, plus `work`, mid-morning at the desk, and `market`, while it is open. */
export const DAY: Record<Light | 'work' | 'market', Mix> = {
  morning: setting({
    sky: colour('#e8f0ff', 0.92),
    sun: colour('#ffe9cb', 2.2),
    ink: 'dark',
    contrast: 0.1,
    minute: 450,
  }),
  work: setting({
    sky: colour('#eaf1ff', 1.12),
    sun: colour('#fff1dc', 1.9),
    exposure: 1.02,
    ink: 'dark',
    glow: 0.5,
    contrast: 0.08,
    minute: 600,
  }),
  market: setting({
    sky: colour('#e9f1ff', 1.04),
    sun: colour('#fff0d8', 2.1),
    exposure: 1.02,
    ink: 'dark',
    glow: 0.5,
    contrast: 0.12,
    minute: 678,
  }),
  day: setting({
    sky: colour('#eef4ff', 1.2),
    sun: colour('#fff3e0', 1.9),
    exposure: 1.02,
    ink: 'dark',
    glow: 0.08,
    contrast: 0.06,
    minute: 790,
  }),
  gold: setting({
    sky: colour('#a08ad2', 0.24),
    gold: colour('#ff9440', 2.2),
    ink: 'light',
    glow: 0.6,
    shade: 0.56,
    contrast: 0.3,
    minute: 1060,
  }),
  evening: setting({
    sky: colour('#3f62bd', 0.07),
    bulb: colour('#ff9c46', 2.1),
    ink: 'light',
    glow: 1.2,
    shade: 0.3,
    contrast: 0.42,
    minute: 1185,
  }),
  night: setting({
    sky: colour('#2f52ac', 0.1),
    bulb: colour('#ff9440', 0.1),
    exposure: 1.1,
    ink: 'light',
    glow: 2.3,
    shade: 0.1,
    contrast: 0.2,
    minute: 1400,
  }),
};

/** Drifts between two colours. */
const drift = (a: string, b: string, speed: number) => {
  const [from, to] = [colour(a), colour(b)];
  return (t: number) => from.map((x, i) => mix(x, to[i], 0.5 + 0.5 * Math.sin(t * speed))) as RGB;
};
type Play = { at: (time: number) => RGB; strength: number; sky?: RGB; button: string };
/** Scenes the bulb can play, the way a smart bulb does. `button` colours the bulb button. */
export const SCENES: Record<string, Play> = {
  Boomi: { at: () => colour('#ff7a63'), strength: 2.2, sky: colour('#1769c4', 0.2), button: '#ff7c66' },
  Warm: { at: () => colour('#ff9c46'), strength: 2.1, button: '#ffb45e' },
  Ocean: { at: drift('#0b7bff', '#13d6c3', 0.8), strength: 2.1, button: '#25a8ff' },
  Sunset: { at: drift('#ff5a2a', '#ff2f86', 0.6), strength: 2, button: '#ff5f5a' },
  Party: { at: (t) => colour(hsl((t * 46) % 360, 1, 0.56)), strength: 2.2, button: '#d65cff' },
  Forest: { at: drift('#2fd05a', '#b9e04a', 0.5), strength: 1.7, button: '#6fd650' },
  Fireplace: {
    at: (t) =>
      colour('#ff7426').map(
        (x) => x * (0.8 + 0.2 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1) + 0.1 * Math.sin(t * 13.7)),
      ) as RGB,
    strength: 1.7,
    button: '#ff8a3c',
  },
};
/** Scenes that keep moving, so the room has to keep drawing. */
export const MOVING = ['Ocean', 'Sunset', 'Party', 'Forest', 'Fireplace'];

/* ---------- the same lights as faders, for the page that takes the room apart ---------- */

export type Levels = Record<LightId, number>;
/** Every light with its fader all the way up. */
const FULL = {
  sky: colour('#e6efff', 1.3),
  sun: colour('#ffedd2', 2.3),
  gold: colour('#ff9440', 2.3),
  bulb: 2.1,
  screens: 2.4,
};
export const WARM = '#ff9c46';

/** The room with each light at a level from 0 to 1. */
export function mixOf(levels: Levels, bulb = WARM): Mix {
  const at = (c: RGB, k: number) => c.map((x) => x * k) as RGB;
  return setting({
    sky: at(FULL.sky, levels.sky),
    sun: at(FULL.sun, levels.sun),
    gold: at(FULL.gold, levels.gold),
    bulb: colour(bulb, FULL.bulb * levels.bulb),
    glow: FULL.screens * levels.screens,
    contrast: 0.2,
    ink: 'light',
    minute: 0,
  });
}

/** Where the faders stand in a light of the day. */
export function levelsOf(m: Mix): Levels {
  const share = (c: RGB, full: RGB) => Math.min(1, Math.max(...c) / Math.max(...full));
  return {
    sky: share(m.sky, FULL.sky),
    sun: share(m.sun, FULL.sun),
    gold: share(m.gold, FULL.gold),
    bulb: Math.min(1, Math.max(...m.bulb) / FULL.bulb),
    screens: Math.min(1, m.glow / FULL.screens),
  };
}
