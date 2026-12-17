import { lightAt, type Light } from '../../lib/light';
import { $, clamp } from '../dom';

const DAY = 1440;
const STEPS: Record<string, number> = {
  ArrowUp: 15,
  ArrowRight: 15,
  ArrowDown: -15,
  ArrowLeft: -15,
  PageUp: 60,
  PageDown: -60,
};
export const CALLED: Record<Light, string> = {
  night: 'Night',
  morning: 'Morning',
  day: 'Day',
  gold: 'Golden hour',
  evening: 'Evening',
};
const PAINT: Record<Light, string> = {
  night: '#33458f',
  morning: '#ffdca4',
  day: '#a9d4ff',
  gold: '#ff9440',
  evening: '#c55f7c',
};

export const spoken = (minute: number) =>
  `${((Math.floor(minute / 60) + 11) % 12) + 1}:${String(minute % 60).padStart(2, '0')} ${minute >= 720 ? 'pm' : 'am'}`;

/** A day as a ring: midnight at the bottom, noon at the top. */
export class Dial {
  minute = 0;
  private hand: HTMLElement;

  constructor(
    readonly ring: HTMLElement,
    private turned: (minute: number) => void,
  ) {
    this.hand = $('.dial__hand', ring);
    this.paint();
    const read = (e: PointerEvent) => {
      const r = ring.getBoundingClientRect();
      const angle = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY);
      return ((angle / (2 * Math.PI)) * DAY + DAY * 1.5) % DAY;
    };
    ring.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      ring.setPointerCapture(e.pointerId);
      this.take(read(e));
    });
    ring.addEventListener('pointermove', (e) => {
      if (ring.hasPointerCapture(e.pointerId)) this.take(read(e));
    });
    this.hand.addEventListener('keydown', (e) => {
      const by = STEPS[e.key];
      if (!by) return;
      e.preventDefault();
      this.take((this.minute + by + DAY) % DAY);
    });
  }

  /** The ring, in the colour of the light at each time of day. */
  private paint() {
    const point = (minute: number, r: number) => {
      const a = ((minute - DAY / 2) / DAY) * 2 * Math.PI;
      return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
    };
    const starts = [0];
    for (let m = 1; m < DAY; m++) if (lightAt(m) !== lightAt(m - 1)) starts.push(m);
    $('svg', this.ring).innerHTML = starts
      .map((from, i) => {
        const to = starts[i + 1] ?? DAY;
        const gap = 9;
        // the night runs through midnight, so its two ends meet there
        const a = from === 0 ? 0 : from + gap;
        const b = to === DAY ? DAY : to - gap;
        const far = b - a > DAY / 2 ? 1 : 0;
        return `<path d="M${point(a, 86)}A86 86 0 ${far} 1 ${point(b, 86)}" stroke="${PAINT[lightAt(from)]}"/>`;
      })
      .join('');
  }

  private take(minute: number) {
    this.show(minute);
    this.turned(this.minute);
  }

  show(minute: number) {
    this.minute = clamp(Math.round(minute), 0, DAY - 1);
    const light = lightAt(this.minute);
    this.hand.style.transform = `rotate(${(this.minute / DAY) * 360 + 180}deg)`;
    this.ring.style.setProperty('--now', PAINT[light]);
    this.ring.toggleAttribute('data-night', light === 'night' || light === 'evening');
    const time = spoken(this.minute);
    this.hand.setAttribute('aria-valuenow', String(this.minute));
    this.hand.setAttribute('aria-valuetext', `${time}, ${CALLED[light]}`);
    $('.dial__says b', this.ring).textContent = time;
    $('.dial__says span', this.ring).textContent = CALLED[light];
  }
}
