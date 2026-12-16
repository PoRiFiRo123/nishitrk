/* The door frame: hangs each entry at its date, like heights marked on a door as you grow up. */
import { $, $$ } from './dom';

const month = (s: string) => {
  const [y, m] = s.split('-').map(Number);
  return y + (m - 1) / 12;
};

export function hangDoor() {
  const door = $('.door');
  const frame = $('.door__frame', door);
  const lines = $<SVGSVGElement>('svg', door);
  const entries = $$('li', door);
  const now = new Date().getFullYear() + new Date().getMonth() / 12;
  const first = Math.floor(Math.min(...entries.map((e) => month(e.dataset.from!))));
  const last = now + 0.12;

  const draw = () => {
    const narrow = innerWidth <= 760;
    const year = narrow ? 150 : 162;
    const width = narrow ? 46 : 74;
    const left = narrow ? 92 : 176;
    const y = (t: number) => (last - t) * year;
    const height = y(first);
    door.setAttribute('data-drawn', '');

    let below = -Infinity;
    let spans = '';
    let links = '';
    const edges: number[] = [];
    for (const entry of entries) {
      entry.style.left = `${left}px`;
      const from = month(entry.dataset.from!);
      const to = entry.dataset.to ? month(entry.dataset.to) + 1 / 12 : last - 0.06;
      // the line hangs from the day it started
      const anchor = y(from) - 4;
      const top = Math.max(anchor - 14, below + 26);
      entry.style.top = `${top}px`;
      below = top + entry.offsetHeight;

      // spans that overlap stand side by side
      let lane = edges.findIndex((edge) => edge <= y(to) + 2);
      if (lane < 0) lane = edges.length;
      edges[lane] = y(from) + 8;
      const x = width + 7 + lane * 9;
      const tint = ['var(--marigold)', '#2a8c93', 'var(--coral)'][lane % 3];
      spans += `<rect x="${x}" y="${y(to).toFixed(1)}" width="5" height="${Math.max(8, y(from) - y(to)).toFixed(1)}" rx="2.5" style="--span:${tint}"/>`;
      const start = x + 7;
      const bend = start + (left - start) * 0.5;
      links += `<path d="M${start} ${anchor.toFixed(1)}C${bend} ${anchor.toFixed(1)} ${bend} ${(top + 14).toFixed(1)} ${left - 10} ${(top + 14).toFixed(1)}"/>`;
    }
    const full = Math.max(height + 10, below + 10);
    door.style.height = `${full}px`;
    frame.style.height = `${height}px`;
    lines.setAttribute('height', String(full));
    lines.innerHTML = spans + links;

    let ticks = '';
    for (let t = first; t < last; t += 1 / 12) {
      const k = Math.round((t - first) * 12);
      ticks += k % 12 || y(t) < 26 ? '' : `<b style="top:${y(t)}px">${Math.round(t)}</b>`;
      ticks += `<i${k % 6 ? '' : ' class="half"'} style="top:${y(t)}px"></i>`;
    }
    frame.innerHTML = ticks;
  };

  draw();
  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === width) return;
    width = innerWidth;
    draw();
  });
  document.fonts.ready.then(draw);
}
