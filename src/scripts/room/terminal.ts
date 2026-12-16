/*
 * Pi Sideload on the ultrawide: the run that its page shows as text, printed line by line.
 */
import { $, $$, calm } from '../dom';
import { win } from './camera';
import { drawTerminal } from './screens';
import { state } from './state';

export const TERMINAL = 4;

/** The text comes from the project's own page, so the two always match. */
const page = $<HTMLTemplateElement>('template[data-template="pi-sideload"]').content;
const lines = $$('pre span', page.querySelector('li')!).map((line) => line.textContent!);

/** Seconds after the start at which each line appears. */
const times = (() => {
  let t = 0;
  return lines.map((line, i) => {
    const at = t;
    t += i === 0 ? 0.55 : /%$/.test(line) ? 0.2 : /^\d{4}-/.test(line) ? 0.3 : 0.22;
    return at;
  });
})();

let started = -1;
let shown = -1;

const paint = (count: number) => {
  shown = count;
  state.renderer?.paint('monitor', TERMINAL, drawTerminal(lines.slice(0, count), win.portrait));
  state.redraw = true;
};

/** The finished run, for when nobody is watching it print. */
export const fillTerminal = () => paint(lines.length);

export function playTerminal() {
  if (calm.matches) return fillTerminal();
  started = state.now;
  paint(1);
}

/** Returns true while it is printing. */
export function printing(): boolean {
  if (started < 0) return false;
  const t = state.now - started;
  const count = times.filter((at) => at <= t).length;
  if (count !== shown) paint(count);
  if (count === lines.length) started = -1;
  return started >= 0;
}
