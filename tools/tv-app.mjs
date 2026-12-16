/**
 * Puts Free My TV's home screen, as it runs on an LG TV, on this website.
 *
 *   node tools/tv-app.mjs [folder]     the built LG package, "../lg-tv-os/out/webos" unless given
 *
 * The app's own files are used as they are (MIT licence, "Free My TV contributors"), joined into one,
 * with tools/tv-demo.js between its data and its screen. It runs in a frame on the LG TV OS page, keeps
 * its settings in memory and has no network.
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { transform } from 'lightningcss';
import { minify } from 'rolldown/experimental';

const from = process.argv[2] ?? '../lg-tv-os/out/webos';
const to = 'public/live/tv/home';
const read = (name) => readFile(`${from}/${name}`, 'utf8');
const LANGUAGES = ['hi', 'de', 'es', 'fr', 'ja', 'pt'];
const SYMBOLS =
  'apps check chevron_right settings sunrise sunset sunny clear_night partly_cloudy_day partly_cloudy_night cloud foggy snowflake thunderstorm rainy live_tv hdmi tv_settings tv';

/** Replaces exactly one place, so a change in the app is noticed here. */
function once(text, before, after) {
  if (text.split(before).length !== 2) throw new Error(`Not found once in the app: ${before}`);
  return text.replace(before, after);
}

await mkdir(`${to}/symbols`, { recursive: true });

const catalogues = await read('i18n.js');
const all = JSON.parse(catalogues.slice(catalogues.indexOf('{'), catalogues.lastIndexOf('}') + 1));
const some = Object.fromEntries(LANGUAGES.filter((l) => all[l]).map((l) => [l, all[l]]));

const home = once(
  await read('home.js'),
  'window.FreeMyTV = {state: st,',
  'window.FreeMyTV = {state: st, checkNight: checkNight,',
);
const config = JSON.parse((await read('config.js')).match(/\{.*\}/s)[0]);
Object.assign(config, {
  tmdbKey: '',
  city: 'Bengaluru',
  language: 'auto',
  showCrypto: false,
  hideApps: [],
  shelfApps: [],
});

const script = [
  // what it would keep on the TV stays in memory, and nothing goes out
  'var kept = {}, localStorage = {getItem: function (k) { return k in kept ? kept[k] : null; }, setItem: function (k, v) { kept[k] = String(v); }, removeItem: function (k) { delete kept[k]; }};',
  'function XMLHttpRequest() {} XMLHttpRequest.prototype = {open: function () {}, setRequestHeader: function () {}, abort: function () {}, send: function () { var x = this; setTimeout(function () { if (x.onerror) x.onerror(); }, 0); }};',
  `window.CONFIG = ${JSON.stringify(config)}; var CONFIG = window.CONFIG;`,
  `window.I18N_CATALOGUES = ${JSON.stringify(some)};`,
  await read('strings.js'),
  await read('tv.js'),
  await read('data.js'),
  await readFile('tools/tv-demo.js', 'utf8'),
  home,
].join('\n');
const { code, errors } = await minify('home.js', `(function () {\n${script}\n})();`, {
  compress: true,
  mangle: true,
});
if (errors?.length) throw new Error(JSON.stringify(errors));
const notice =
  '/* Free My TV, (c) Free My TV contributors, MIT licence: see LICENSE.txt. Built by tools/tv-app.mjs. */\n';
await writeFile(`${to}/home.js`, notice + code);

const css = (await read('home.css'))
  .replace("url('fonts/InterVariable.ttf') format('truetype')", "url('inter.woff2') format('woff2')")
  .replace('font-weight: 100 900', 'font-weight: 300 700; font-display: swap')
  // these apps have icons, not the wide logos of a TV's
  .concat(
    '\n.tile img, .tile img.logo { width: auto; height: 76%; max-width: none; max-height: none; border-radius: 23%; }\n',
  );
await writeFile(
  `${to}/home.css`,
  notice + transform({ filename: 'home.css', code: Buffer.from(css), minify: true }).code,
);

const page = (await read('index.html'))
  .replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n<meta name="viewport"')
  .replace('width=1920, height=1080', 'width=device-width, initial-scale=1')
  .replace(/<script>[\s\S]*?<\/script>\n/, '<script src="apps.js"></script>\n')
  .replace('<html', '<html style="background:#0b0b0d"')
  .replace('<body>', '<body class="night" style="background:#0b0b0d">')
  .replace(/(<script src="[a-z0-9]+\.js"><\/script>\n){3,}/, '<script src="home.js"></script>\n');
// not index.html: Vercel drops the slash at the end of a folder's address, and then the files beside it can't be found
await writeFile(`${to}/tv.html`, page);

for (const name of SYMBOLS.split(' '))
  await copyFile(`${from}/symbols/${name}.png`, `${to}/symbols/${name}.png`);
await copyFile(`${from}/symbols/LICENSE-material-symbols.txt`, `${to}/symbols/LICENSE.txt`);
await copyFile(`${from}/../../LICENSE`, `${to}/LICENSE.txt`);
console.log(`${to}: ${Math.round(code.length / 1024)} KB of script`);
