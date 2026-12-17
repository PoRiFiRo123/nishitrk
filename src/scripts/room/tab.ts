/*
 * The bulb in the browser tab follows the one in the room: dark when it is switched off, and in the
 * colour of the scene it plays. Safari keeps the icon it started with.
 */

type Bulb = 'lit' | 'off' | (string & {});

let shown: Bulb = 'lit';
let drawing: Promise<string> | undefined;
let timer = 0;

/** A colour part of the way to another, both as #rrggbb. */
const toward = (from: string, to: string, t: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const [a, b] = [from, to].map((c) => parseInt(c.slice(i, i + 2), 16));
      return Math.round(a + (b - a) * t)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

/** What the drawing's colours turn into. Its own are the keys: see public/favicon.svg. */
const repaint = (bulb: Bulb): Record<string, string> =>
  bulb === 'off'
    ? {
        '#fff6cf': '#8fa9a8', // the bulb, from its middle out
        '#ffd45c': '#708f8f',
        '#ffb71f': '#557577',
        '#ffe9a6': '#1b6a70', // its light on the wall
        '#8fd6bd': '#1b6a70',
        '#ffe7a8': '#dfe5df', // and on the cord
        '#1f7f86': '#175e64',
        '#0c3d45': '#082b31',
      }
    : {
        '#fff6cf': toward(bulb, '#ffffff', 0.8),
        '#ffd45c': toward(bulb, '#ffffff', 0.3),
        '#ffb71f': bulb,
        '#ffe9a6': toward(bulb, '#ffffff', 0.4),
        '#8fd6bd': bulb,
        '#ffe7a8': toward(bulb, '#ffffff', 0.55),
      };

export function showInTab(bulb: Bulb) {
  if (bulb === shown) return;
  shown = bulb;
  clearTimeout(timer);
  // sliding through the colours shouldn't draw an icon for each of them
  timer = window.setTimeout(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=icon][type="image/svg+xml"]');
    if (!link) return;
    const home = (link.dataset.home ??= link.href);
    if (bulb === 'lit') return void (link.href = home);
    try {
      drawing ??= fetch(home).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
      const paint = repaint(bulb);
      const svg = (await drawing).replace(/#[0-9a-f]{6}/g, (c) => paint[c] ?? c);
      if (bulb === shown) link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    } catch {
      drawing = undefined; // the tab keeps the icon it has
    }
  }, 180);
}
