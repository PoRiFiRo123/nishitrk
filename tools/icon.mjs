/*
 * Draws the site's icon: an N on the wall, lit from above, in each of the room's five lights.
 *   npm run icon
 * Writes public/tab/<light>.svg for the browser tab (Page.astro picks one by the time of day), and
 * the still ones for everything else, in the evening light. After a change, raise ICON in
 * src/layouts/Page.astro and the numbers in public/site.webmanifest, or browsers keep the old one.
 *
 * The letter is the N of Literata (SIL Open Font License 1.1), as outlines: a little bolder the
 * smaller the icon is shown.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const N = {
  big: 'M117.5 398V374.8L135.3 372Q142.2 370.9 144.6 367Q146.9 363.2 146.9 352.5V173.9Q146.9 164 144.6 160.4Q142.2 156.7 134.5 155.7L117.5 153.2V130H210.2L328.3 328.3L328.9 326.6V173.9Q328.9 164.3 326.4 160.7Q324 157.1 316.3 156L299.5 153.2V130H394.5V153.2L377 155.7Q369.9 156.8 367.6 160.6Q365.2 164.5 365.2 175.2V398H307.6L184 195.4L183.4 197.1V354.1Q183.4 364.1 185.9 367.4Q188.4 370.7 195.7 372L212.8 374.8V398Z',
  tab: 'M103.2 409V380.3L121.5 377.2Q129 375.8 131.5 371.7Q134.1 367.7 134.1 356.1V170.4Q134.1 159.5 131.5 155.6Q129 151.6 120.7 150.4L103.2 147.7V119H208L332.1 326.6L332.8 324.8V170.3Q332.8 159.9 330.1 156Q327.5 152.2 319.2 150.8L302.1 147.7V119H408.8V147.7L390.9 150.4Q383.2 151.6 380.7 155.8Q378.1 159.9 378.1 171.6V409H308.8L180.3 199.8L179.6 201.5V357.7Q179.6 368.7 182.3 372.1Q184.9 375.6 192.8 377.2L210.3 380.3V409Z',
  tiny: 'M88.8 414V378.5L106.5 376.1Q114.5 374.9 117.3 370.7Q120.1 366.6 120.1 354.3V172.3Q120.1 161 117.5 156.7Q114.9 152.4 105.7 151.4L88.8 149.5V114H207.2L334 312.8L335.4 312.1V172Q335.4 161.3 332.5 157.2Q329.7 153.1 320.8 151.9L304.5 149.5V114H423.2V149.5L406.1 151.3Q398 152.3 395.1 156.7Q392.3 161.2 392.3 173.2V414H306.7L178.4 220.6L177 221.3V356Q177 367.1 179.7 370.9Q182.4 374.6 191.2 376.1L208 378.5V414Z',
};

/** The wall from the light outwards, the letter from top to bottom, its lower edge and its shadow. */
const LIGHTS = {
  morning: {
    wall: ['#fff6df', '#fde3bd', '#f3c9a8', '#dcae9f', '#b88f92'],
    letter: ['#1f7a7e', '#0f4a50'],
    edge: '#0a353b',
    shadow: ['#8a5a52', 0.38],
  },
  day: {
    wall: ['#ffffff', '#f7f6f0', '#e9ebe6', '#cfd8d6', '#a9bab9'],
    letter: ['#1d7478', '#0f4a50'],
    edge: '#0a353b',
    shadow: ['#55706f', 0.4],
  },
  gold: {
    wall: ['#ffe9a8', '#ffbf62', '#f58d4b', '#c95c50', '#79345a'],
    letter: ['#ffffff', '#fff0d8'],
    edge: '#e0a072',
    shadow: ['#571c30', 0.5],
  },
  evening: {
    wall: ['#ffe7ac', '#f6c264', '#cf8a55', '#8f5057', '#3f2439'],
    letter: ['#ffffff', '#ffeccb'],
    edge: '#d79a66',
    shadow: ['#2d121c', 0.55],
  },
  night: {
    wall: ['#a99bc4', '#7d6c9c', '#544873', '#332a4e', '#191430'],
    letter: ['#ffffff', '#e6ddff'],
    edge: '#9a8cc0',
    shadow: ['#0c0820', 0.6],
  },
};
const REACH = [0, 0.2, 0.45, 0.72, 1];

function draw(light, { letter = N.tab, round = 112, scale = 1 } = {}) {
  const l = LIGHTS[light];
  const wall = l.wall.map((c, i) => `<stop offset="${REACH[i]}" stop-color="${c}"/>`).join('');
  const size =
    scale === 1 ? '' : ` transform="translate(${256 - 256 * scale} ${256 - 256 * scale}) scale(${scale})"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>` +
    `<radialGradient id="w" gradientUnits="userSpaceOnUse" cx="256" cy="-10" r="560">${wall}</radialGradient>` +
    `<linearGradient id="n" gradientUnits="userSpaceOnUse" x1="0" y1="120" x2="0" y2="416">` +
    `<stop stop-color="${l.letter[0]}"/><stop offset="1" stop-color="${l.letter[1]}"/></linearGradient>` +
    `<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="13"/></filter></defs>` +
    `<rect width="512" height="512" rx="${round}" fill="url(#w)"/><g${size}>` +
    `<path d="${letter}" fill="${l.shadow[0]}" opacity="${l.shadow[1]}" filter="url(#s)" transform="translate(256 -10) scale(1.07) translate(-256 10)"/>` +
    `<path d="${letter}" fill="${l.edge}" transform="translate(0 9)"/><path d="${letter}" fill="url(#n)"/></g></svg>\n`
  );
}

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: (72 * size) / 512 < 72 ? 72 : 144 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();

/** An .ico is a short table of contents followed by the pictures. */
function ico(pictures) {
  const head = Buffer.alloc(6 + pictures.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let at = head.length;
  pictures.forEach(({ size, data }, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(size, o);
    head.writeUInt8(size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(data.length, o + 8);
    head.writeUInt32LE(at, o + 12);
    at += data.length;
  });
  return Buffer.concat([head, ...pictures.map((p) => p.data)]);
}

const out = (name, data) => writeFileSync(`public/${name}`, data);
mkdirSync('public/tab', { recursive: true });
for (const light of Object.keys(LIGHTS)) out(`tab/${light}.svg`, draw(light));

const still = draw('evening', { letter: N.big });
out('favicon.svg', draw('evening'));
out('favicon.png', await png(draw('evening'), 96));
out(
  'favicon.ico',
  ico(
    await Promise.all(
      [16, 32, 48].map(async (size) => ({
        size,
        data: await png(draw('evening', { letter: size === 16 ? N.tiny : N.tab }), size),
      })),
    ),
  ),
);
out('icon-192.png', await png(still, 192));
out('icon-512.png', await png(still, 512));
// phones cut the corners themselves, and Android may cut a circle
out('apple-touch-icon.png', await png(draw('evening', { letter: N.big, round: 0 }), 180));
out('icon-mask.png', await png(draw('evening', { letter: N.big, round: 0, scale: 0.86 }), 512));
console.log('The icon, in', Object.keys(LIGHTS).join(', '));
