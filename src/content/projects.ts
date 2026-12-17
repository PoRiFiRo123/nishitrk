/*
 * One entry per project, in the order the panel lists them.
 *
 * `line` is one sentence in your own words. It is empty for now; as soon as you write it,
 * it shows under the project's name, on its card in the room and in search results. `story` and
 * `how` are the place for more: see "Write about a project" in README.md.
 */

import { called } from './screens';
import run from './terminal/pi-sideload-run.txt?raw';
import status from './terminal/pi-sideload-status.txt?raw';

/** What a screenshot was taken on, so it gets the right frame around it. A terminal is plain text. */
export type Picture = { on: 'phone' | 'android' | 'display' | 'browser'; src: string };
export type Screen = Picture | { on: 'terminal'; src: string; text: string };
/** One part of how something works: its name, and a sentence about it. */
export type Part = { name: string; text: string };

export type Project = {
  id: string;
  name: string;
  line: string;
  /** More about it, a paragraph per entry. Shows under its name. */
  story?: string[];
  /** How it works, one part after another, in the order things travel. Draws itself as a cable. */
  how?: Part[];
  /** The day its page last changed in a way a reader would notice, such as '2026-12-17'. */
  changed?: string;
  /** Public code and live site, if there are any. */
  code?: string;
  site?: string;
  /** The open-source project this one grew out of. */
  builtOn?: { name: string; href: string };
  /** The colour its wall is painted, dark to light. */
  paint: [string, string];
  /** A part at the top of its page that visitors can use: src/components/live. */
  live?: 'bike' | 'tv';
  /** How many screens share each row of its wall on a wide window. They add up to all of them. */
  rows: number[];
  screens: Screen[];
};

const phone = (...names: string[]): Picture[] => names.map((n) => ({ on: 'phone', src: `shots/${n}` }));
const android = (...names: string[]): Picture[] => names.map((n) => ({ on: 'android', src: `shots/${n}` }));
const display = (...names: string[]): Picture[] => names.map((n) => ({ on: 'display', src: n }));
const browser = (...names: string[]): Picture[] => names.map((n) => ({ on: 'browser', src: `shots/${n}` }));

const terminal = (texts: Record<string, string>): Screen[] =>
  Object.entries(texts).map(([src, text]) => ({ on: 'terminal', src, text }));

const github = (repo: string) => `https://github.com/PoRiFiRo123/${repo}`;
const carlink = { name: 'CarLink', href: 'https://github.com/F-e-n-y-x/CarLink' };

export const projects: Project[] = [
  {
    id: 'lg-tv-os',
    name: 'LG TV OS',
    line: '',
    builtOn: { name: 'Free My TV', href: 'https://github.com/simbasjungles/free-my-tv' },
    paint: ['#3a1638', '#b8476f'],
    live: 'tv',
    rows: [1, 2, 2],
    screens: display(
      'screens/tv-evening',
      'screens/tv-home-day',
      'screens/tv-day',
      'screens/tv-night',
      'screens/tv-settings',
    ),
  },
  {
    id: 'rtx-buttons',
    name: 'RTX Buttons',
    line: '',
    paint: ['#42130a', '#c4411f'],
    live: 'bike',
    rows: [1, 3],
    screens: [...display('shots/rtx-row', 'shots/rtx-page'), ...android('rtx-dark', 'rtx-light')],
  },
  {
    id: 'motoplay',
    name: 'MotoPlay',
    line: '',
    builtOn: carlink,
    paint: ['#0e2f3b', '#1f7d78'],
    rows: [1, 2, 1],
    screens: [
      ...display('shots/moto-connected', 'shots/moto-ready'),
      ...android('moto-portrait'),
      ...display('shots/moto-settings'),
    ],
  },
  {
    id: 'frame',
    name: 'Frame',
    line: '',
    paint: ['#1d120b', '#8a4a17'],
    rows: [1, 2, 3, 2],
    screens: [
      ...display('screens/frame-brief', 'screens/frame-glance', 'screens/frame-rain', 'screens/frame-note'),
      ...phone('frame-board', 'frame-settings'),
      ...display('screens/frame-cc', 'screens/frame-night'),
    ],
  },
  {
    id: 'trading-bot',
    name: 'Trading bot',
    line: '',
    builtOn: { name: 'day-trader-skill', href: 'https://github.com/Jakeschincariol/day-trader-skill' },
    paint: ['#0b2a22', '#1f8a5b'],
    rows: [1, 3, 2],
    screens: [
      ...browser('desk-today', 'desk-stock'),
      ...phone('desk-phone', 'desk-phone-setups'),
      ...browser('desk-setups', 'desk-light'),
    ],
  },
  {
    id: 'pi-sideload',
    name: 'Pi Sideload',
    line: '',
    code: github('pi-sideload'),
    paint: ['#43102a', '#b52f5c'],
    rows: [1, 1],
    screens: terminal({ 'pi-sideload-run': run, 'pi-sideload-status': status }),
  },
  {
    id: 'paisa-pulse',
    name: 'Paisa Pulse',
    line: '',
    code: github('paisa-pulse'),
    site: 'https://paisa-pulse-sigma.vercel.app',
    paint: ['#2a245c', '#6d5ff0'],
    rows: [4, 4],
    screens: [
      ...phone(
        'paisa-home-light',
        'paisa-add-dark',
        'paisa-home-dark',
        'paisa-activity-dark',
        'paisa-browse-dark',
      ),
      ...android('paisa-android-home-dark', 'paisa-android-add-dark'),
      ...phone('paisa-add-light'),
    ],
  },
  {
    id: 'room-lights',
    name: 'Room Lights',
    line: '',
    code: github('room-lights'),
    paint: ['#271838', '#8a3fd0'],
    rows: [2, 4],
    screens: phone(
      'lights-home-dark',
      'lights-scenes-dark',
      'lights-lights-dark',
      'lights-home',
      'lights-build',
      'lights-groups-dark',
    ),
  },
  {
    id: 'veldora',
    name: 'Veldora',
    line: '',
    paint: ['#113a70', '#2f86d8'],
    rows: [5, 4],
    screens: phone(
      'veldora-india',
      'veldora-card',
      'veldora-mumbai',
      'veldora-delhi',
      'veldora-japan',
      'veldora-egypt',
      'veldora-nepal',
      'veldora-world',
      'veldora-records',
    ),
  },
  {
    id: 'sticker-port',
    name: 'Sticker Port',
    line: '',
    code: github('sticker-port'),
    paint: ['#0c3820', '#1f9d48'],
    rows: [2, 4],
    screens: phone(
      'stickers-pack-dark',
      'stickers-importing-dark',
      'stickers-packs-dark',
      'stickers-welcome-dark',
      'stickers-importing',
      'stickers-pack',
    ),
  },
  {
    id: 'nutriio',
    name: 'Nutriio',
    line: '',
    site: 'https://nutriio.in',
    paint: ['#5a2606', '#df7a1c'],
    rows: [1, 3, 2, 2],
    screens: [
      ...browser('nutriio-shop', 'nutriio-home'),
      ...phone('nutriio-phone-shop', 'nutriio-phone-product'),
      ...browser('nutriio-product', 'nutriio-cart', 'nutriio-stock', 'nutriio-batches'),
    ],
  },
  {
    id: 'nexus',
    name: 'Nexus BNMIT',
    line: '',
    site: 'https://nexus-bnmit.vercel.app',
    paint: ['#1c1a5e', '#3f7fd6'],
    rows: [1, 3, 2, 2],
    screens: [
      ...browser('nexus-home', 'nexus-events'),
      ...phone('nexus-phone-card', 'nexus-phone-events'),
      ...browser('nexus-card', 'nexus-certificate', 'nexus-form', 'nexus-answers'),
    ],
  },
  {
    id: 'riflesim',
    name: 'RifleSim',
    line: '',
    code: github('rifle_simulator'),
    paint: ['#232a14', '#75762c'],
    rows: [1, 3],
    screens: [
      ...browser('rifle-dash', 'rifle-config'),
      ...phone('rifle-phone-session', 'rifle-phone-cadets'),
    ],
  },
  {
    id: 'gitread',
    name: 'GitRead',
    line: '',
    code: github('gitread'),
    paint: ['#222f74', '#5f78dd'],
    rows: [1, 1],
    screens: browser('gitread-editor', 'gitread-home'),
  },
  {
    id: 'prodoscore',
    name: 'Prodoscore',
    line: '',
    code: github('prodoscore'),
    paint: ['#4d3608', '#b5831f'],
    rows: [1, 1],
    screens: browser('prodo-home', 'prodo-auth'),
  },
];

/**
 * The stops in the room, in the order you walk past them. Two projects can share one device:
 * the card lists both and the device shows the one you pick.
 */
export type Stop = { id: string; also?: string };
export const tour: Stop[] = [
  { id: 'frame' },
  { id: 'boomi' },
  { id: 'trading-bot', also: 'pi-sideload' },
  { id: 'paisa-pulse' },
  { id: 'motoplay', also: 'rtx-buttons' },
  { id: 'room-lights' },
  { id: 'lg-tv-os', also: 'veldora' },
];

export const isTall = (s: Screen) => s.on === 'phone' || s.on === 'android';

/** The pictures on a project's tile in the overview: two phones, or one wide screen. */
export const onTile = (p: Project): Picture[] => {
  const drawn = p.screens.flatMap((s) => (s.on === 'terminal' ? [] : [s]));
  return drawn.length && isTall(drawn[0]) ? drawn.filter(isTall).slice(0, 2) : drawn.slice(0, 1);
};
/** Where the small copy of a picture is (src/pages/tiles makes them). */
export const small = (s: Picture) => `tiles/${s.src.split('/').pop()}.webp`;

/** What a screen is called, after the name of its project. */
export const nameOf = (p: Project, s: Screen) => {
  const file = s.src.split('/').pop()!;
  if (!called[file]) throw new Error(`Give "${file}" a name in src/content/screens.ts`);
  return `${p.name}, ${called[file]}`;
};

/** The picture files of a project, without the text of its terminals. */
export const pictures = (p: Project): string[] =>
  p.screens.flatMap((s) => (s.on === 'terminal' ? [] : `${s.src}.webp`));

export const project = (id: string): Project => {
  const found = projects.find((p) => p.id === id);
  if (!found) throw new Error(`No project called "${id}" in src/content/projects.ts`);
  return found;
};

/** The projects by where they run, in the order of the list above. */
const group = (name: string, ...ids: string[]) => ({ name, projects: ids.map(project) });
export const groups = [
  group('TV and bike', 'lg-tv-os', 'rtx-buttons', 'motoplay'),
  group('Raspberry Pi', 'frame', 'trading-bot', 'pi-sideload'),
  group('Phone', 'paisa-pulse', 'room-lights', 'veldora', 'sticker-port'),
  group('Web', 'nutriio', 'nexus', 'riflesim', 'gitread', 'prodoscore'),
];
