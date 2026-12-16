/*
 * One entry per project, in the order the panel lists them.
 *
 * `line` is one sentence in your own words. It is empty for now; as soon as you write it,
 * it shows under the project's name, on its card in the room and in search results.
 */

import run from './terminal/pi-sideload-run.txt?raw';
import status from './terminal/pi-sideload-status.txt?raw';

/** What a screenshot was taken on, so it gets the right frame around it. A terminal is plain text. */
export type Picture = { on: 'phone' | 'android' | 'display' | 'browser'; src: string };
export type Screen = Picture | { on: 'terminal'; text: string };

export type Project = {
  id: string;
  name: string;
  line: string;
  /** Public code and live site, if there are any. */
  code?: string;
  site?: string;
  /** The open-source project this one grew out of. */
  builtOn?: { name: string; href: string };
  /** The colour its wall is painted, dark to light. */
  paint: [string, string];
  screens: Screen[];
};

const phone = (...names: string[]): Picture[] => names.map((n) => ({ on: 'phone', src: `shots/${n}` }));
const android = (...names: string[]): Picture[] => names.map((n) => ({ on: 'android', src: `shots/${n}` }));
const display = (...names: string[]): Picture[] => names.map((n) => ({ on: 'display', src: n }));
const browser = (...names: string[]): Picture[] => names.map((n) => ({ on: 'browser', src: `shots/${n}` }));

const terminal = (...texts: string[]): Screen[] => texts.map((text) => ({ on: 'terminal', text }));

const github = (repo: string) => `https://github.com/PoRiFiRo123/${repo}`;
const carlink = { name: 'CarLink', href: 'https://github.com/F-e-n-y-x/CarLink' };

export const projects: Project[] = [
  {
    id: 'frame',
    name: 'Frame',
    line: '',
    paint: ['#1d120b', '#8a4a17'],
    screens: [
      ...display('screens/frame-brief', 'screens/frame-glance', 'screens/frame-rain', 'screens/frame-note'),
      ...phone('frame-board', 'frame-settings'),
      ...display('screens/frame-cc', 'screens/frame-night'),
    ],
  },
  {
    id: 'paisa-pulse',
    name: 'Paisa Pulse',
    line: '',
    code: github('paisa-pulse'),
    site: 'https://paisa-pulse-sigma.vercel.app',
    paint: ['#2a245c', '#6d5ff0'],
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
    id: 'motoplay',
    name: 'MotoPlay',
    line: '',
    builtOn: carlink,
    paint: ['#0e2f3b', '#1f7d78'],
    screens: [
      ...display('shots/moto-connected', 'shots/moto-ready'),
      ...android('moto-portrait'),
      ...display('shots/moto-settings'),
    ],
  },
  {
    id: 'room-lights',
    name: 'Room Lights',
    line: '',
    code: github('room-lights'),
    paint: ['#271838', '#8a3fd0'],
    screens: [
      ...phone('lights-home-dark', 'lights-scenes-dark', 'lights-lights-dark', 'lights-home', 'lights-build'),
      ...phone('lights-groups-dark'),
      ...android('lights-android-home', 'lights-android-scenes'),
    ],
  },
  {
    id: 'veldora',
    name: 'Veldora',
    line: '',
    paint: ['#113a70', '#2f86d8'],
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
    id: 'lg-tv-os',
    name: 'LG TV OS',
    line: '',
    builtOn: { name: 'Free My TV', href: 'https://github.com/simbasjungles/free-my-tv' },
    paint: ['#3a1638', '#b8476f'],
    screens: display(
      'screens/tv-evening',
      'screens/tv-home-day',
      'screens/tv-day',
      'screens/tv-night',
      'screens/tv-settings',
    ),
  },
  {
    id: 'trading-bot',
    name: 'Trading bot',
    line: '',
    builtOn: { name: 'day-trader-skill', href: 'https://github.com/Jakeschincariol/day-trader-skill' },
    paint: ['#0b2a22', '#1f8a5b'],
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
    screens: terminal(run, status),
  },
  {
    id: 'rtx-buttons',
    name: 'RTX Buttons',
    line: '',
    paint: ['#42130a', '#c4411f'],
    screens: [...display('shots/rtx-row', 'shots/rtx-page'), ...android('rtx-dark', 'rtx-light')],
  },
  {
    id: 'sticker-port',
    name: 'Sticker Port',
    line: '',
    code: github('sticker-port'),
    paint: ['#0c3820', '#1f9d48'],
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
    id: 'nexus',
    name: 'Nexus BNMIT',
    line: '',
    site: 'https://nexus-bnmit.vercel.app',
    paint: ['#1c1a5e', '#3f7fd6'],
    screens: [
      ...browser('nexus-home', 'nexus-events'),
      ...phone('nexus-phone-card', 'nexus-phone-events'),
      ...browser('nexus-card', 'nexus-certificate', 'nexus-form', 'nexus-answers'),
    ],
  },
  {
    id: 'nutriio',
    name: 'Nutriio',
    line: '',
    site: 'https://nutriio.in',
    paint: ['#5a2606', '#df7a1c'],
    screens: [
      ...browser('nutriio-shop', 'nutriio-home'),
      ...phone('nutriio-phone-shop', 'nutriio-phone-product'),
      ...browser('nutriio-product', 'nutriio-cart', 'nutriio-stock', 'nutriio-batches'),
    ],
  },
  {
    id: 'riflesim',
    name: 'RifleSim',
    line: '',
    code: github('rifle_simulator'),
    paint: ['#232a14', '#75762c'],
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
    screens: browser('gitread-editor', 'gitread-home'),
  },
  {
    id: 'prodoscore',
    name: 'Prodoscore',
    line: '',
    code: github('prodoscore'),
    paint: ['#4d3608', '#b5831f'],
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

/** The picture files of a project, without the text of its terminals. */
export const pictures = (p: Project): string[] =>
  p.screens.flatMap((s) => (s.on === 'terminal' ? [] : `${s.src}.webp`));

export const project = (id: string): Project => {
  const found = projects.find((p) => p.id === id);
  if (!found) throw new Error(`No project called "${id}" in src/content/projects.ts`);
  return found;
};
