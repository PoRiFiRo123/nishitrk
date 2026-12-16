/* What the devices in the room show when it isn't a screenshot: drawn here, live. */
import { clamp } from '../dom';
import { minuteInBengaluru } from '../../lib/light';
import { ICONS, NAMES, type Node } from './nodes';

type Pen = CanvasRenderingContext2D;

const sheet = (width: number, height: number): [HTMLCanvasElement, Pen] => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
};

export const clockFace = (minute: number) =>
  `${((Math.floor(minute / 60) + 11) % 12) + 1}:${String(minute % 60).padStart(2, '0')}`;
export const halfDay = (minute: number) => (minute >= 720 ? 'pm' : 'am');

/** Sunrise and sunset in Bengaluru today, in minutes since midnight. */
const sun = (() => {
  const now = new Date();
  const day = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5,
  );
  const g = ((2 * Math.PI) / 365) * (day - 1);
  const drift =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const tilt =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g);
  const latitude = (12.97 * Math.PI) / 180;
  const angle =
    (Math.acos(
      Math.cos((90.833 * Math.PI) / 180) / (Math.cos(latitude) * Math.cos(tilt)) -
        Math.tan(latitude) * Math.tan(tilt),
    ) *
      180) /
    Math.PI;
  const noon = 720 - 4 * 77.59 - drift + 330;
  return { rise: Math.round(noon - 4 * angle), set: Math.round(noon + 4 * angle) };
})();

const CREAM = '#f4efe7';
const GREY = '#a8a39b';
const AMBER = '#ffb45e';
const serif = (size: number) => `400 ${size}px "Instrument Serif", Georgia, serif`;
const sans = (size: number, weight = 400) => `${weight} ${size}px "Inter display", Arial, sans-serif`;
const mono = (size: number) => `400 ${size}px "DM Mono", monospace`;

type Style = { font: string; fill: string; spacing?: number; align?: CanvasTextAlign };
const write = (pen: Pen, text: string, x: number, y: number, s: Style) => {
  pen.font = s.font;
  pen.fillStyle = s.fill;
  pen.letterSpacing = `${s.spacing ?? 0}px`;
  pen.textAlign = s.align ?? 'left';
  pen.fillText(text, x, y);
  const { width } = pen.measureText(text);
  pen.letterSpacing = '0px';
  pen.textAlign = 'left';
  return width;
};
const box = (pen: Pen, x: number, y: number, w: number, h: number, r: number) => {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
};

/* ---------- the wall display ---------- */

const [display, ink] = sheet(1280, 750);
export const note = { name: '', text: '' };

const backdrop = (pen: Pen, warm: string, at: [number, number], size: number) => {
  pen.fillStyle = '#060607';
  pen.fillRect(0, 0, 1024, 600);
  const glow = pen.createRadialGradient(at[0], at[1], 20, at[0], at[1], size);
  glow.addColorStop(0, warm);
  glow.addColorStop(1, warm.replace(/[\d.]+\)$/, '0)'));
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 1024, 600);
};

/** The clock face; with `withNote`, the visitor's note below it. */
export function drawDisplay(withNote: boolean) {
  const pen = ink;
  const minute = minuteInBengaluru();
  pen.save();
  pen.scale(1.25, 1.25);
  pen.textBaseline = 'alphabetic';
  backdrop(pen, 'rgba(196,112,48,.20)', [760, 640], 520);

  const today = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(new Date());
  write(pen, today.replace(/,? (\d)/, ' · $1').toUpperCase(), 56, 55, {
    font: mono(13),
    fill: GREY,
    spacing: 1.8,
  });
  const time = write(pen, clockFace(minute), 52, withNote ? 212 : 254, {
    font: serif(withNote ? 172 : 232),
    fill: CREAM,
    spacing: -4,
  });
  write(pen, halfDay(minute).toUpperCase(), 64 + time, withNote ? 116 : 122, { font: mono(20), fill: GREY });
  write(pen, 'Bengaluru', 968, 132, { font: sans(30), fill: CREAM, align: 'right' });
  const up = minute >= sun.rise && minute < sun.set;
  write(pen, up ? 'Sun is up' : 'After dark', 968, 166, { font: sans(22), fill: GREY, align: 'right' });

  if (withNote) drawNote(pen, minute);
  else drawVisit(pen, minute);
  pen.restore();
  return display;
}

function drawVisit(pen: Pen, minute: number) {
  pen.fillStyle = 'rgba(255,255,255,.09)';
  pen.fillRect(56, 372, 912, 1);
  pen.strokeStyle = AMBER;
  pen.lineWidth = 2.6;
  pen.lineJoin = 'round';
  pen.beginPath();
  pen.roundRect(60, 436, 34, 32, 6);
  pen.moveTo(60, 447);
  pen.lineTo(94, 447);
  pen.moveTo(69, 430);
  pen.lineTo(69, 440);
  pen.moveTo(85, 430);
  pen.lineTo(85, 440);
  pen.stroke();
  write(pen, 'You’re visiting', 116, 476, { font: sans(66, 500), fill: CREAM, spacing: -1.6 });
  write(pen, 'now', 968, 474, { font: sans(42), fill: AMBER, align: 'right' });

  const day = clamp((minute - sun.rise) / (sun.set - sun.rise), 0, 1);
  const small = { font: mono(12), fill: GREY, spacing: 1.4 };
  write(pen, `SUNRISE ${clockFace(sun.rise)}`, 56, 561, small);
  write(pen, `SUNSET ${clockFace(sun.set)}`, 970, 561, { ...small, align: 'right' });
  pen.fillStyle = 'rgba(255,255,255,.14)';
  pen.fillRect(182, 556, 664, 2);
  pen.fillStyle = '#c98a48';
  pen.fillRect(182, 556, 664 * day, 2);
  pen.beginPath();
  pen.arc(182 + 664 * day, 557, 7, 0, 7);
  pen.fillStyle = AMBER;
  pen.fill();
}

/** Breaks text into lines that fit, at the largest size that fits the card. */
function setText(pen: Pen, text: string, width: number, height: number) {
  for (let size = 56; ; size -= 3) {
    pen.font = sans(size, 500);
    const wide = (s: string) => pen.measureText(s).width > width;
    const lines: string[] = [];
    let line = '';
    for (let word of text.split(' ')) {
      while (wide(word)) {
        let cut = word.length;
        while (wide(word.slice(0, cut))) cut--;
        if (line) lines.push(line);
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
        line = '';
      }
      const longer = line ? `${line} ${word}` : word;
      if (wide(longer)) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    if (line) lines.push(line);
    if (lines.length * size * 1.1 < height || size <= 26) return { size, lines };
  }
}

function drawNote(pen: Pen, minute: number) {
  box(pen, 40, 250, 944, 318, 26);
  pen.fillStyle = '#1b1a22';
  pen.fill();
  pen.strokeStyle = '#33313c';
  pen.lineWidth = 1;
  pen.stroke();

  pen.beginPath();
  pen.arc(104, 410, 36, 0, 7);
  pen.fillStyle = '#3a2d22';
  pen.fill();
  pen.strokeStyle = AMBER;
  pen.lineWidth = 2.4;
  pen.lineJoin = 'round';
  pen.stroke(new Path2D('M91 397H117V414L108 423H91ZM97 405H111M97 412H106'));

  box(pen, 838, 378, 118, 64, 32);
  pen.strokeStyle = '#8a6136';
  pen.lineWidth = 1.4;
  pen.stroke();
  write(pen, 'Got it', 897, 418, { font: sans(22), fill: AMBER, align: 'center' });

  const { size, lines } = setText(
    pen,
    (note.text || 'Your note goes here').replace(/\s+/g, ' ').trim(),
    640,
    210,
  );
  let y = 409 - (lines.length * size * 1.1 + 34) / 2 + size * 0.82;
  for (const line of lines) {
    write(pen, line, 166, y, { font: sans(size, 500), fill: note.text ? CREAM : '#8d8891' });
    y += size * 1.1;
  }
  write(
    pen,
    `Note from ${note.name || 'you'} · ${clockFace(minute)} ${halfDay(minute).toUpperCase()}`,
    166,
    y - size * 0.82 + 24,
    { font: sans(22), fill: GREY },
  );
}

/** What the wall display shows when the wires reach it. */
export function drawReceived(from: string) {
  const pen = ink;
  const minute = minuteInBengaluru();
  pen.save();
  pen.scale(1.25, 1.25);
  pen.textBaseline = 'alphabetic';
  backdrop(pen, 'rgba(255,124,102,.34)', [512, 660], 620);
  pen.fillStyle = '#ff7c66';
  pen.beginPath();
  pen.arc(108, 150, 50, 0, 7);
  pen.fill();
  pen.strokeStyle = '#fff';
  pen.lineWidth = 9;
  pen.lineCap = pen.lineJoin = 'round';
  pen.stroke(new Path2D('M86 151L102 168L132 133'));
  write(pen, 'Message', 50, 372, { font: serif(172), fill: CREAM, spacing: -4 });
  write(pen, 'received', 50, 506, { font: serif(172), fill: CREAM, spacing: -4 });
  write(pen, `from ${from}`, 184, 162, { font: sans(34), fill: '#c9c3ba' });
  write(pen, `${clockFace(minute)} ${halfDay(minute).toUpperCase()}`, 968, 162, {
    font: sans(34),
    fill: '#c9c3ba',
    align: 'right',
  });
  pen.restore();
  return display;
}

/* ---------- the ultrawide: the room as a flow ---------- */

const [desk, deskPen] = sheet(2048, 864);
const CORAL = '#ff7c66';
const NAVY = '#082b55';
const NODES: [Node, number, number, string?][] = [
  ['start', 322, 440, 'Start'],
  ['pi', 592, 440, 'Pi'],
  ['bulb', 862, 440, 'Bulb'],
  ['frame', 1132, 440, 'Display'],
  ['phone', 1452, 165],
  ['sheet', 1452, 440],
  ['bike', 1452, 715],
];
const LINKS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [3, 6],
  [3, 5],
];
const anek = (size: number, weight: number) => `${weight} ${size}px Anek, Arial, sans-serif`;

/** `done` counts the nodes reached so far; tall screens see a little less of the monitor. */
export function drawFlow(done: number, running: boolean, tall: boolean) {
  const pen = deskPen;
  const radius = 78;
  const reached = (i: number) => i <= done && done > 0;
  pen.save();
  const paint = pen.createLinearGradient(0, 0, 2048, 864);
  paint.addColorStop(0, '#0b3a6e');
  paint.addColorStop(1, '#061f41');
  pen.fillStyle = paint;
  pen.fillRect(0, 0, 2048, 864);
  pen.fillStyle = 'rgba(255,255,255,.085)';
  for (let x = 32; x < 2048; x += 48)
    for (let y = 32; y < 864; y += 48) {
      pen.beginPath();
      pen.arc(x, y, 2.6, 0, 7);
      pen.fill();
    }
  if (tall) {
    pen.translate(1024, 432);
    pen.scale(0.9, 0.9);
    pen.translate(-1042, -432);
  }

  pen.textBaseline = 'alphabetic';
  write(pen, 'The room', 244, 146, { font: anek(80, 700), fill: '#fff', spacing: -1.5 });
  const all = done >= 6;
  const status = all ? 'All connected' : running ? 'Running' : 'Ready';
  pen.font = anek(50, 600);
  box(pen, 244, 190, pen.measureText(status).width + 108, 78, 39);
  pen.fillStyle = all ? CORAL : 'rgba(255,255,255,.15)';
  pen.fill();
  pen.fillStyle = all ? NAVY : '#fff';
  pen.beginPath();
  pen.arc(284, 229, 11, 0, 7);
  pen.fill();
  write(pen, status, 314, 248, { font: anek(50, 600), fill: all ? NAVY : '#fff' });

  for (const [a, b] of LINKS) {
    const [, x1, y1] = NODES[a];
    const [, x2, y2] = NODES[b];
    const live = reached(b);
    pen.strokeStyle = live ? CORAL : 'rgba(255,255,255,.55)';
    pen.lineWidth = 9;
    pen.lineCap = 'round';
    pen.setLineDash(live ? [] : [2, 22]);
    pen.beginPath();
    pen.moveTo(x1 + radius + 18, y1);
    if (y1 !== y2) {
      pen.arcTo(1292, y1, 1292, y2, 46);
      pen.arcTo(1292, y2, x2, y2, 46);
    }
    pen.lineTo(x2 - radius - 18, y2);
    pen.stroke();
    pen.setLineDash([]);
  }

  NODES.forEach(([node, x, y, label], i) => {
    if (i) box(pen, x - radius, y - radius, radius * 2, radius * 2, 44);
    else {
      pen.beginPath();
      pen.arc(x, y, radius, 0, 7);
    }
    pen.fillStyle = i ? '#fff' : CORAL;
    pen.fill();
    pen.save();
    pen.translate(x - 50, y - 50);
    pen.scale(4.17, 4.17);
    const icon = new Path2D(ICONS[node]);
    pen.strokeStyle = pen.fillStyle = NAVY;
    pen.lineWidth = 1.75;
    pen.lineJoin = 'round';
    if (i) pen.stroke(icon);
    else pen.fill(icon);
    pen.restore();
    if (i && reached(i)) {
      pen.beginPath();
      pen.arc(x + 66, y - 66, 30, 0, 7);
      pen.fillStyle = CORAL;
      pen.fill();
      pen.strokeStyle = NAVY;
      pen.lineWidth = 6;
      pen.stroke();
      pen.lineWidth = 7;
      pen.stroke(new Path2D(`M${x + 53} ${y - 65}l10 10l17 -21`));
    }
    if (label) write(pen, label, x, y + 148, { font: anek(56, 600), fill: '#fff', align: 'center' });
    else write(pen, NAMES[node], x + 110, y + 19, { font: anek(56, 600), fill: '#fff' });
  });
  pen.restore();
  return desk;
}

/* ---------- the ultrawide: a terminal ---------- */

const [terminal, terminalPen] = sheet(2048, 864);

/** Draws the last lines that fit; tall screens get larger letters. The last line can be half typed. */
export function drawTerminal(lines: string[], tall: boolean) {
  const pen = terminalPen;
  const size = tall ? 54 : 36;
  const step = tall ? 76 : 53;
  const edge = tall ? 64 : 60;
  const wide = Math.floor((2048 - 2 * edge) / (size * 0.6));
  const rows: { text: string; first: boolean; of: string }[] = [];
  for (const line of lines)
    for (let at = 0; at === 0 || at < line.length; at += wide)
      rows.push({ text: line.slice(at, at + wide), first: at === 0, of: line });
  const room = Math.floor((864 - 1.4 * edge) / step);
  pen.fillStyle = '#0c1211';
  pen.fillRect(0, 0, 2048, 864);
  pen.textBaseline = 'alphabetic';
  let y = edge + size * 0.62;
  for (const { text, first, of } of rows.slice(-room)) {
    const typed = of.startsWith('$');
    const stamp = first ? (text.match(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/)?.[0] ?? '') : '';
    let x = edge;
    if (first && typed) x += write(pen, '$', x, y, { font: mono(size), fill: '#58e0a4' });
    if (stamp) x += write(pen, stamp, x, y, { font: mono(size), fill: '#7d918d' });
    write(pen, text.slice(first && typed ? 1 : stamp.length), x, y, {
      font: mono(size),
      fill: /^\s+\d+%/.test(of) ? '#58e0a4' : typed ? '#ffffff' : '#d3ddda',
    });
    y += step;
  }
  return terminal;
}
