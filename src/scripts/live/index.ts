/* The parts of a project's page you can use. Their code and pictures load when such a page opens. */
import styles from '../../styles/live.css?url';
import { $, calm } from '../dom';

type Running = { key(e: KeyboardEvent): boolean; stop(): void };
const kinds: Record<string, () => Promise<(stage: HTMLElement) => Running>> = {
  bike: () => import('./bike').then((m) => m.startBike),
  tv: () => import('./tv').then((m) => m.startTv),
};

/** Their styles come with their own pages, and later everywhere else. Until then panel.css hides them. */
let dressed: Promise<unknown> | undefined;
export function dress() {
  if ($('[data-live-styles]')) return (dressed ??= Promise.resolve());
  return (dressed ??= new Promise((ready) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.onload = link.onerror = ready;
    link.href = styles;
    document.head.append(link);
  }));
}

/** Keys each stage presses by itself, once, so it shows what it does: how long to wait, and which. */
const hello: Record<string, [number, string][]> = {
  bike: [
    [1500, '[data-key="next"]'],
    [1000, '[data-key="next"]'],
  ],
  tv: [
    [1700, '[data-press="up"]'],
    [800, '[data-press="right"]'],
    [1500, '[data-press="right"]'],
  ],
};

export class Live {
  private running?: Running;
  private gone = false;
  private waiting = 0;

  constructor(readonly stage: HTMLElement) {
    const kind = stage.dataset.stage!;
    Promise.all([kinds[kind](), dress()]).then(([start]) => {
      if (this.gone) return;
      this.running = start(stage);
      if (!calm.matches) this.greet(hello[kind]);
    });
    for (const touch of ['pointerdown', 'keydown'])
      stage.addEventListener(touch, () => clearTimeout(this.waiting), { once: true, capture: true });
  }

  private greet([first, ...rest]: [number, string][]) {
    if (!first) return;
    this.waiting = window.setTimeout(() => {
      if (this.gone || document.hidden) return;
      $<HTMLButtonElement>(first[1], this.stage).click();
      this.greet(rest);
    }, first[0]);
  }

  /** True when the stage used the key. */
  key(e: KeyboardEvent) {
    const used = this.running?.key(e) ?? false;
    if (used) clearTimeout(this.waiting);
    return used;
  }

  stop() {
    this.gone = true;
    clearTimeout(this.waiting);
    this.running?.stop();
  }
}

/** Gets the code and pictures of the live pages ready, so they open at once. */
export const prepareLive = () => Promise.all([dress(), ...Object.values(kinds).map((load) => load())]);
