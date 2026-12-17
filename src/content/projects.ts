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
/** A few paragraphs under a heading of their own, with a list after them if it needs one. */
export type Words = { text: string[]; list?: string[]; after?: string[] };

export type Project = {
  id: string;
  name: string;
  line: string;
  /** More about it, a paragraph per entry. Shows under its name. */
  story?: string[];
  /** What it can do, a short line per entry. Shows as a list under the story. */
  does?: string[];
  /** Why you made it. Shows under "Why I made it". */
  why?: string[];
  /** How it works, one part after another, in the order things travel. Draws itself as a cable. */
  how?: Part[];
  /** What was hardest to get working. Shows under "The hardest part", after how it works. */
  hard?: Words;
  /** Whether it is finished, and what is left. Shows under "Where it stands". */
  now?: Words;
  /**
   * When its page last changed in a way a reader would notice: a day such as '2026-12-17', or with
   * the time when it changed twice in one day, such as '2026-12-17T09:14+05:30'.
   */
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
    line: 'A 7" touchscreen on the wall, run by a Raspberry Pi 4, that works like a Google Nest Hub.',
    story: [
      "Most of the time it shows the time, the weather and the next thing coming up, in letters big enough to read from across the room. When it's idle it plays photos from my Google Photos albums. It has a morning briefing, a dim night screen, and controls for my room lights.",
      "A companion app on the web, Android and iPhone lets me control it, send photos to it and check the Pi's health. My household and I use it every day.",
    ],
    why: [
      'I wanted a Nest Hub that I owned completely: no ads, no YouTube, no app store, just photos and the information I actually look at. Running Linux instead of Android also turned it into an always-on little server. It hosts my scripts and dashboards, and I can reach it from my phone anywhere.',
    ],
    how: [
      {
        name: 'The wall page',
        text: 'What you see on the screen. It switches between the home screen, the morning briefing, the photos and the night screen, and handles touch gestures like swipe and hold.',
      },
      {
        name: 'The Pi server',
        text: 'A small Python program with no extra libraries. It fetches the weather, calendar and albums, serves the wall page and the app, and runs updates.',
      },
      {
        name: 'Cloudflare tunnel and Access',
        text: 'Lets the app reach the Pi from outside home. Only my email can sign in.',
      },
      {
        name: 'The Frame app (web, Android, iPhone)',
        text: "A live remote for the wall, a library of all the photos, the Pi's health, settings and software updates. All three versions have the same features.",
      },
      {
        name: 'Automated builds on GitHub',
        text: 'Test the server, build the Android and iPhone apps, and publish each new version.',
      },
      {
        name: 'The case',
        text: 'A 3D-printed box holding the screen, the Pi and a fan. A modular, Lego-style version is designed but not printed yet.',
      },
    ],
    hard: {
      text: ['Three problems took the longest:'],
      list: [
        "Albums only showed about 300 photos. The Pi had 2,444 of my 15,995. Part of the cause was that my internet provider's DNS quietly blocked Google's album links. I fixed it with encrypted DNS and by reading the album in pages.",
        'Updates from the phone failed with a bare "502" error. Cloudflare was replacing the real error message, and underneath it the Pi was asking for a password the app couldn\'t type.',
        "Keeping three apps identical without a Mac. The iPhone app can only be built on GitHub's machines, so every change had to work the first time there.",
      ],
    },
    now: {
      text: ["It runs every day and is complete enough to use, but I'm still working on it. What's left:"],
      list: [
        'Print the modular case.',
        'Add a motion sensor so it switches between the big and the detailed view as you walk up to it.',
        'A few smaller items on the roadmap.',
      ],
    },
    changed: '2026-12-17T09:14+05:30',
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
    line: 'A free money tracker for India, with a native iPhone app and a native Android app.',
    story: [
      "It adds spending from bank SMS, payment screenshots, your voice or bank statements. It tells you where each budget will land by the end of the month, and it splits bills with friends over UPI. Your records stay on your phone: no ads, and you don't need an account.",
      'So far the users are me and the friends I split bills with. Anyone can download it from its website: Android directly, iPhone by sideloading.',
    ],
    why: [
      'I wanted a tracker built for how money works in India: UPI, bank SMS, lakh and crore. It had to be free and keep my data on my phone, with no sign-up, ads or loan offers. I also wanted it to feel like a proper native app on both phones, be very customisable, and handle splitting bills in the same place.',
    ],
    how: [
      {
        name: 'iPhone app (SwiftUI)',
        text: 'The screens, widgets, Control Center and Action Button shortcuts, Siri, and a share option that reads payment screenshots.',
      },
      {
        name: 'Android app (Kotlin, Jetpack Compose)',
        text: 'The same screens and features. It also reads bank SMS and notifications to add transactions by itself.',
      },
      {
        name: 'The rules',
        text: 'Written in both Swift and Kotlin and checked by the same tests: money in whole paise, budget forecasts, reading statements and SMS, splits, and questions in English or Hinglish.',
      },
      {
        name: 'Supabase',
        text: 'Only if you choose to use it: it holds just what you share with other people (splits, groups, trips). Your own records never leave the phone.',
      },
      {
        name: 'GitHub Actions',
        text: 'Every change builds both apps, runs the tests and takes screenshots. Each new version is published as a release that the apps offer as an update.',
      },
      {
        name: 'Pi Sideload',
        text: 'My Raspberry Pi signs new iPhone builds and installs them over Wi-Fi.',
      },
      {
        name: 'Website and pay page',
        text: 'A download site, and a page friends open to pay their share by UPI ID or QR code.',
      },
    ],
    hard: {
      text: [
        'Keeping two native apps identical without a Mac. Every feature ships on both, so each rule is written twice and both versions must pass the same tests. I build it with Claude Code, and the Swift code only compiles on GitHub Actions. So every iPhone change gets checked through build logs and screenshots from GitHub Actions.',
        'A free Apple ID adds more limits. Builds expire after 7 days, which is why the Pi re-signs them. Only three apps are allowed, and the app, its widget and the screenshot-sharing extension use all three.',
        'A close second: reading Indian bank statements. The tables have to be rebuilt from where the text sits in each PDF, and every bank writes dates, amounts and UPI details differently.',
      ],
    },
    now: {
      text: ["It works and is released (build 139, 6 Dec 2026), but it isn't finished. Still to do:"],
      list: [
        'App Store and Play Store releases, which need paid developer accounts',
        'the Pro version, a waitlist for now',
        'more reliable screenshot reading',
      ],
    },
    changed: '2026-12-17T09:14+05:30',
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
    line: "My own smart-lighting system: one app I control, in place of the bulb makers' apps.",
    story: [
      'A Raspberry Pi 4 at home ("Frame", which is also my wall photo frame) runs a small server that talks to the bulbs, and I control everything from my own app on iPhone, Android and the web. I use it every day for the lights in my room, and it\'s built so anyone at home can use it from their phone. What it can do:',
    ],
    does: [
      'Turn lights on and off, change brightness, colour and white temperature',
      'Draw my house as a floor plan and place each bulb in its room',
      'Groups, rooms and "All lights" control',
      '24 built-in scenes (Ocean, Fireplace, Party...), each shown as an animated card: waves for Ocean, flames for Fireplace, beams for Party',
      "Music sync: the light reacts to music using the phone's microphone",
      'Schedules (for example, lights on at 7 pm on weekdays) and an Away mode that turns lights on and off at random so the house looks lived-in',
      'Voice control with Siri ("Hey Siri, Ocean in Lights") and Apple Home, through Home Assistant',
      'Works away from home through a secure Cloudflare tunnel',
    ],
    why: [
      "Every bulb brand wants its own app, account and cloud. I wanted one fast, private app for all my lights that works on both iPhone and Android, with features the vendor apps don't have: a house plan, schedules, music sync from my phone, and Siri.",
      'It was also a way to learn full-stack and IoT work end to end: network protocols, a home server, three native apps, CI/CD and voice-assistant integration.',
    ],
    how: [
      {
        name: 'Bridge server (Python, aiohttp)',
        text: 'The brain, on the Raspberry Pi. It talks to the bulbs, keeps their state, runs schedules and Away mode, and serves the API and web app.',
      },
      {
        name: 'Bulb drivers',
        text: 'Philips WiZ bulbs are controlled over UDP on the home network, including the signed (HMAC-SHA256) commands newer WiZ firmware needs, and found by sweeping the subnet. Google bulbs, for lights only Google Home can reach, get sentences like "set Crompton bulb to 40 percent" through Home Assistant. Mock bulbs make a demo house for testing and screenshots.',
      },
      {
        name: 'Web app (plain JavaScript PWA, three.js)',
        text: 'The reference design the other two apps match, with a 3D view of the house.',
      },
      {
        name: 'iPhone app (SwiftUI)',
        text: 'Liquid Glass design, Siri and Shortcuts support (App Intents), direct control over home Wi-Fi, and phone-mic music sync.',
      },
      {
        name: 'Android app (Kotlin, Jetpack Compose)',
        text: 'The same features and look, plus home-screen shortcuts for scenes.',
      },
      {
        name: 'Home Assistant and MQTT',
        text: 'The bridge publishes every bulb to Home Assistant, which passes it to Apple Home and Siri through the HomeKit Bridge.',
      },
      {
        name: 'CI/CD (GitHub Actions)',
        text: 'Every push builds and tests the server, the Android APK and the iPhone IPA, takes screenshots, and publishes a release. The Pi then installs the new iPhone app automatically.',
      },
      {
        name: 'Shared tests',
        text: 'The house-geometry and WiZ-signing code are checked to give identical results in Python, JavaScript, Kotlin and Swift.',
      },
    ],
    hard: {
      text: ['A few things fought back:'],
      list: [
        'Keeping three apps (web, iPhone, Android) exactly in sync, without a Mac or Android SDK of my own: every Swift and Kotlin change was compiled, tested and screenshotted in GitHub Actions.',
        "WiZ's newer firmware only accepts signed commands, so I implemented the HMAC signing in Python, Swift and Kotlin and locked all three to the same test vector.",
        "Real-world networking: my router drops broadcast packets, so bulbs are found by sweeping the subnet, and the phone falls back from direct Wi-Fi control to the Pi when it's away from home.",
        'A tricky bug where a light switched off by the phone would flip back "on" in the app a few seconds later, because the phone had talked to the bulb directly and the server still had the old state.',
        'My Crompton bulb turned out to be Bluetooth-only and locked to its own app (it shows "offline" even in Google Home), so I couldn\'t control it without a hub. I designed the "Google bulb" path so it can join as soon as it\'s reachable online.',
      ],
    },
    now: {
      text: [
        'Still in progress, but in daily use. Control, scenes, schedules, music sync and Siri all work with my Philips WiZ bulb. Next steps:',
      ],
      list: [
        'Add a Bluetooth gateway or a second WiZ bulb so the Crompton light can join',
        'Finish Home Assistant setup for Apple Home tiles',
        'Sunrise and sunset schedule times, and more device testing on Android',
      ],
    },
    changed: '2026-12-17T09:14+05:30',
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
    line: 'A temporary iPhone app with a small Raspberry Pi tool that moves a WhatsApp sticker collection from Android to iPhone.',
    story: [
      'I built it for myself, to move about 4,000 stickers. Anyone switching from Android who kept a zip of their stickers could use it.',
    ],
    why: [
      "When I switched from Android to iPhone, my stickers didn't come with me. I still had them in a zip on Google Drive, but there was no tool to get them back into WhatsApp. I also wanted them in the iPhone's own sticker drawer, so I could use them in iMessage too.",
    ],
    how: [
      {
        name: 'The iPhone app (SwiftUI)',
        text: 'You give it the zip, and it does the rest: it removes duplicates, fixes each sticker to WhatsApp\'s size and file limits, groups them into packs of 30, and sends the packs to WhatsApp, one at a time or with "Add all".',
      },
      {
        name: 'The sticker viewer',
        text: "Shows each sticker full screen, with a white cut-out border so iOS lifts it as one piece. Then touching and holding it gives iOS's Add Sticker option.",
      },
      {
        name: 'The Pi tool (Python)',
        text: "A second Raspberry Pi plugged into the iPhone by USB. It runs Appium's WebDriverAgent to do the tapping: open a sticker, touch and hold, tap Add Sticker, repeat for all 4,000. Another Pi signs and installs the apps over Wi-Fi with my free Apple ID.",
      },
      {
        name: 'GitHub Actions',
        text: "Builds the iPhone app and the Pi tools automatically, because I don't have a Mac.",
      },
    ],
    hard: {
      text: [
        'Getting WebDriverAgent to start on iOS 27 from Linux. It kept failing with a vague "error 103", and the tool\'s hint blamed an untrusted certificate, which was wrong. To find the real cause, I made the Pi read the iPhone\'s own system log while it started. There were two causes:',
      ],
      list: [
        'the build was missing a library that the test code links to;',
        'the test code was signed with its own provisioning profile, which iOS never installs, so it refused to load it ("No matching profile found").',
      ],
      after: [
        "Once I signed it with the main app's profile instead, it started. A smaller surprise: stickers that are mostly words get treated as text in Quick Look, so I made the Pi try a second viewer for those.",
      ],
    },
    now: {
      text: [
        'Partly finished. The zip import and the WhatsApp packs work: all the packs are in WhatsApp, which I added by hand in the app. The Pi tool now controls the iPhone. Still to do:',
      ],
      list: [
        'check which viewer reliably shows Add Sticker',
        'run the full 4,000-sticker iMessage run (about 5 to 6 hours)',
        'find a way in for the stickers that are only text',
      ],
    },
    changed: '2026-12-17T09:14+05:30',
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
