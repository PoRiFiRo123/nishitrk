import { mark, root } from '../dom';

/**
 * Keeps motion smooth. While things move it lowers the resolution, step by step, until frames
 * arrive on time; as soon as they rest it draws one sharp frame.
 */
export class Pace {
  readonly sharp = Math.min(devicePixelRatio || 1, 2);
  private moving = this.sharp;
  private times: number[] = [];
  private struggling = 0;

  /** Pixels per CSS pixel to draw with. */
  density = (inMotion: boolean) => (inMotion ? this.moving : this.sharp);

  /** Call after each frame drawn in motion, with the time since the one before. */
  note(ms: number) {
    if (ms > 250) return; // the tab was in the background
    this.times.push(ms);
    if (this.times.length < 14) return;
    const typical = this.times.sort((a, b) => a - b)[7];
    this.times = [];
    const floor = Math.min(1, this.sharp);
    if (typical > 21 && this.moving > floor) {
      this.moving = Math.max(floor, this.moving - (typical > 34 ? 0.5 : 0.25));
      if (this.moving <= 1.25) mark('data-pace', 'easy');
    }
    this.struggling = typical > 90 && this.moving <= floor ? this.struggling + 1 : 0;
  }

  rest() {
    this.times = [];
  }

  /** True when even the lowest resolution is far too slow for this device. */
  get hopeless() {
    return this.struggling > 3 && !navigator.webdriver;
  }
}

export const isEasy = () => root.dataset.pace === 'easy';
