/*
 * One entry per project, in the order the panel lists them.
 *
 * `line` is one sentence in your own words. It is empty for now; as soon as you write it,
 * it shows under the project's name, on its card in the room and in search results.
 */

/** What a screenshot was taken on, so it gets the right frame around it. */
export type Screen = { on: 'phone' | 'android' | 'display' | 'browser'; src: string };

export type Project = {
  id: string;
  name: string;
  line: string;
  /** Public code and live site, if there are any. */
  code?: string;
  site?: string;
  /** The colour its wall is painted, dark to light. */
  paint: [string, string];
  screens: Screen[];
};

const phone = (...names: string[]): Screen[] => names.map((n) => ({ on: 'phone', src: `shots/${n}` }));
const android = (...names: string[]): Screen[] => names.map((n) => ({ on: 'android', src: `shots/${n}` }));
const display = (...names: string[]): Screen[] => names.map((n) => ({ on: 'display', src: n }));
const browser = (...names: string[]): Screen[] => names.map((n) => ({ on: 'browser', src: `shots/${n}` }));

const github = (repo: string) => `https://github.com/PoRiFiRo123/${repo}`;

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
    id: 'prodoscore',
    name: 'Prodoscore',
    line: '',
    code: github('prodoscore'),
    paint: ['#4d3608', '#b5831f'],
    screens: browser('prodo-home', 'prodo-auth'),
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
    id: 'riflesim',
    name: 'RifleSim',
    line: '',
    code: github('rifle_simulator'),
    paint: ['#232a14', '#75762c'],
    screens: browser('rifle-dash', 'rifle-home'),
  },
];

/** The projects that stand in the room, in the order you walk past them. */
export const tour = ['frame', 'boomi', 'paisa-pulse', 'motoplay', 'room-lights', 'veldora'] as const;

export const project = (id: string): Project => {
  const found = projects.find((p) => p.id === id);
  if (!found) throw new Error(`No project called "${id}" in src/content/projects.ts`);
  return found;
};
