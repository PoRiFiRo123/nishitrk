import { clamp } from '../dom';

const STEPS: Record<string, number> = {
  ArrowUp: 0.05,
  ArrowRight: 0.05,
  ArrowDown: -0.05,
  ArrowLeft: -0.05,
  PageUp: 0.2,
  PageDown: -0.2,
};

/** A fader: drag it, tap the slot, or use the arrow keys. `level` runs from 0 to 1. */
export class Fader {
  level = 0;
  private output: HTMLElement;

  constructor(
    readonly slot: HTMLElement,
    private moved: (level: number) => void,
  ) {
    this.output = slot.parentElement!.querySelector('output')!;
    let grab = 0;
    const read = (e: PointerEvent) => {
      const r = slot.getBoundingClientRect();
      return 1 - (e.clientY - r.top) / r.height;
    };
    slot.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      slot.setPointerCapture(e.pointerId);
      const at = read(e);
      // taking hold of the cap keeps it where it is; a tap elsewhere brings it there
      grab = Math.abs(at - this.level) < 0.13 ? at - this.level : 0;
      this.take(at - grab);
    });
    slot.addEventListener('pointermove', (e) => {
      if (slot.hasPointerCapture(e.pointerId)) this.take(read(e) - grab);
    });
    slot.addEventListener('keydown', (e) => {
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : this.level + (STEPS[e.key] ?? NaN);
      if (Number.isNaN(to)) return;
      e.preventDefault();
      this.take(to);
    });
  }

  private take(level: number) {
    this.show(level);
    this.moved(this.level);
  }

  /** Puts the cap at a level without telling anyone. */
  show(level: number) {
    this.level = clamp(level, 0, 1);
    const n = Math.round(this.level * 100);
    this.slot.style.setProperty('--level', this.level.toFixed(3));
    this.slot.setAttribute('aria-valuenow', String(n));
    const text = String(n);
    if (this.output.textContent !== text) this.output.textContent = text;
  }
}
