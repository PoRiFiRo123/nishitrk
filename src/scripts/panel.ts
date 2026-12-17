/*
 * The projects panel. The same code runs it over the room and on its own pages: an overview of all
 * projects, and a page for each one. A tile grows into its project and the project shrinks back
 * into its tile, with no page load in between.
 */
import { $, $$, calm, clamp, file, root } from './dom';
import { dress, Live, prepareLive } from './live';
import { roomTitle } from './title';
import { addressOf, currentRoute, type Route } from './routes';
import { startViewer } from './viewer';

const panel = $('.panel');
const box = $('.panel__box');
const stage = $('.panel__view');
const all = $('.all');
let tiles = $$<HTMLAnchorElement>('.tile', all);
let films = $$<HTMLVideoElement>('[data-loop]', all);
const apps = $('.apps');
const rail = $('ul', apps);
const links = $$<HTMLAnchorElement>('[data-project]', apps);
const ids = links.map((a) => a.dataset.project!);
const nameOf = (id: string) => links[ids.indexOf(id)].textContent!.trim();
const tileOf = (id: string) => tiles[ids.indexOf(id)];

/** True on /projects and /projects/<name>, where the panel is the page. */
const ownPage = panel.hasAttribute('data-own-page');
/** Tall screens list the projects on a strip under your thumb, wide ones down the side. */
const tall = matchMedia('(max-aspect-ratio: 9/10), (max-width: 760px)');

const OUT = 'cubic-bezier(.23,1,.32,1)';
const GROW = 'cubic-bezier(.32,.72,0,1)';
let route: Route = { at: 'closed' };
/** How many steps back in the history lead to the room. */
let steps = 0;
let opener: HTMLElement | null = null;
/** True while the visitor is getting around with the keyboard. */
let byKeys = false;
addEventListener('keydown', () => (byKeys = true), true);
addEventListener('pointerdown', () => (byKeys = false), true);
const owner = $<HTMLMetaElement>('meta[name=author]').content;

type Hooks = { opened?: () => void; closed?: () => void };
let hooks: Hooks = {};

/* ---------- one project's page ---------- */

/** Every page as it was built. What is on show is a copy, so a live part always starts afresh. */
const pages = new Map<string, HTMLElement>();
const first = $('.view', stage);
if (first) pages.set(first.dataset.view!, first.cloneNode(true) as HTMLElement);

/** The overview, until someone opens it. */
let overview: DocumentFragment | undefined;
let loading: Promise<void> | undefined;
/** Fetches the overview and the other projects' pages, once. A page comes with only its own. */
function fetchRest() {
  return (loading ??= fetch(file('parts/projects') + (root.dataset.ending ?? ''))
    .then((answer) => (answer.ok ? answer.text() : Promise.reject(new Error(String(answer.status)))))
    .then((html) => {
      const rest = document.createElement('template');
      rest.innerHTML = html;
      for (const page of $$('.view', rest.content)) {
        if (pages.has(page.dataset.view!)) continue;
        // where the panel is the page, a project's name is its main heading
        if (ownPage)
          for (const was of $$('h2, h3, h4', page)) {
            const up = document.createElement(`h${Number(was.tagName[1]) - 1}`);
            up.className = was.className;
            up.append(...was.childNodes);
            was.replaceWith(up);
          }
        pages.set(page.dataset.view!, page);
      }
      if (!tiles.length) {
        overview = document.createDocumentFragment();
        overview.append(...$('[data-part="all"]', rest.content).childNodes);
        tiles = $$('.tile', overview);
        films = $$('[data-loop]', overview);
      }
    })
    .catch((problem) => {
      loading = undefined; // the next tap tries again
      throw problem;
    }));
}
const isHere = (to: Route) =>
  to.at === 'one' ? pages.has(to.id) && tiles.length > 0 : to.at === 'closed' || tiles.length > 0;

let view: HTMLElement | null = first;
let live: Live | undefined;
let waking: ReturnType<typeof setTimeout> | undefined;
let unhang: (() => void) | undefined;

/** Starts what is live on the page, once it has arrived. */
function wake(after: number) {
  clearTimeout(waking);
  const here = view;
  const part = here && $('.stage', here);
  const parts = here && $('[data-parts]', here);
  if (!part && !parts) return;
  waking = setTimeout(() => {
    if (part) live = new Live(part);
    if (parts)
      import('./parts').then(({ startParts }) => {
        if (view === here && !unhang) unhang = startParts(parts);
      });
  }, after);
}
function sleep() {
  clearTimeout(waking);
  live?.stop();
  live = undefined;
  unhang?.();
  unhang = undefined;
}

/** Puts a project's page on show. Returns the page it takes over from. */
function present(id: string) {
  const old = view;
  if (old?.dataset.view === id) return null;
  sleep();
  view = pages.get(id)!.cloneNode(true) as HTMLElement;
  if ($('.stage', view)) dress();
  stage.append(view);
  if (old) old.inert = true;
  return old;
}

/* ---------- the list, beside the project or under it ---------- */

function pick(id: string, smooth = true) {
  for (const a of links) {
    if (a.dataset.project === id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const a = links[ids.indexOf(id)];
  if (!a) return;
  if (tall.matches) return bring(id, smooth);
  const pill = $('.apps__on');
  const to = a.getBoundingClientRect();
  const from = apps.getBoundingClientRect();
  pill.style.height = `${a.offsetHeight}px`;
  pill.style.transform = `translateY(${to.top - from.top + apps.scrollTop}px)`;
  requestAnimationFrame(() => apps.toggleAttribute('data-ready', true));
  a.scrollIntoView({ block: 'nearest' });
}

/* ---------- the strip on tall screens: its middle is the project on show ---------- */

/** Set while the strip moves by itself, so it doesn't pick what it passes. */
let heading = '';
let picking: ReturnType<typeof setTimeout> | undefined;

const onStrip = () => route.at === 'one' && tall.matches;
const middleOf = (i: number) => {
  const li = links[i].parentElement!;
  return li.offsetLeft + li.offsetWidth / 2 - rail.offsetLeft - rail.clientWidth / 2;
};

/** Icons grow towards the middle. */
function swell() {
  if (!onStrip()) return;
  const step = links[0].parentElement!.offsetWidth;
  const start = middleOf(0);
  links.forEach((a, i) => {
    const d = (start + i * step - rail.scrollLeft) / step;
    $('img', a).style.setProperty('--near', (1 + 0.3 * Math.exp(-d * d * 1.1)).toFixed(3));
  });
}

/** Brings a project to the middle. */
function bring(id: string, smooth: boolean) {
  if (!onStrip()) return;
  const left = middleOf(ids.indexOf(id));
  if (Math.abs(rail.scrollLeft - left) < 2) return swell();
  heading = id;
  rail.scrollTo({ left, behavior: smooth && !calm.matches ? 'smooth' : 'instant' });
  swell();
}

function leafThrough() {
  const nearest = () => {
    const step = links[0].parentElement!.offsetWidth;
    return ids[clamp(Math.round((rail.scrollLeft - middleOf(0)) / step), 0, ids.length - 1)];
  };
  rail.addEventListener(
    'scroll',
    () => {
      if (!onStrip()) return;
      swell();
      const id = nearest();
      if (heading) {
        if (Math.abs(rail.scrollLeft - middleOf(ids.indexOf(heading))) < 2) heading = '';
        return;
      }
      clearTimeout(picking);
      if (route.at !== 'one' || id === route.id) return;
      // a quick flick passes many projects: wait until it slows down
      picking = setTimeout(() => onStrip() && !heading && openPanel({ at: 'one', id }), 60);
    },
    { passive: true },
  );
  // a finger on the strip takes over from any movement of its own
  for (const touch of ['pointerdown', 'touchstart', 'wheel'] as const)
    rail.addEventListener(touch, () => (heading = ''), { passive: true });
  rail.addEventListener('dragstart', (e) => e.preventDefault());
}

/* ---------- the overview ---------- */

/** Plays the moving tiles while they can be seen. They come after everything else on the page. */
function roll(play: boolean) {
  for (const f of films) f.poster ||= file(`${f.dataset.loop}.webp`);
  if (play && document.readyState !== 'complete')
    return addEventListener('load', () => setTimeout(() => roll(route.at === 'all'), 700), { once: true });
  for (const f of films) {
    if (!play || calm.matches) f.pause();
    else {
      f.src ||= file(`${f.dataset.loop}.mp4`);
      f.muted = true;
      f.play().catch(() => {}); // a phone saving power keeps the picture
    }
  }
}

/** A tile's place, as a clip on the area a project's page covers. */
function clipTo(tile: HTMLElement) {
  tile.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  const t = tile.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const edges = [t.top - s.top, s.right - t.right, s.bottom - t.bottom, t.left - s.left];
  const inset = edges.map((v) => `${v.toFixed(1)}px`).join(' ');
  return `inset(${inset} round ${getComputedStyle(tile).borderTopLeftRadius})`;
}
const open = 'inset(0px 0px 0px 0px round 0px)';

/* ---------- opening, switching, closing ---------- */

function title() {
  document.title =
    route.at === 'one'
      ? `${nameOf(route.id)}, a project by ${owner}`
      : route.at === 'all'
        ? `Projects by ${owner}`
        : roomTitle();
}

/** Which movement is still running; a newer one takes over from it. */
let turn = 0;

function apply(next: Route, animate = true, retitle = true) {
  const was = route;
  if (next.at === 'one' && !ids.includes(next.id)) next = { at: 'all' };
  route = next;
  if (next.at === 'closed') return shut(animate);

  if (next.at === 'all' && overview) {
    all.append(overview);
    overview = undefined;
  }
  const mine = ++turn;
  const moves = animate && !calm.matches;
  const opening = was.at === 'closed';
  panel.hidden = false;
  root.dataset.panelState = next.at;
  root.toggleAttribute('data-panel-open', true);
  // caught halfway, it goes on from there
  const halfway = getComputedStyle(stage).clipPath;
  stage.getAnimations().forEach((a) => a.cancel());
  panel.removeAttribute('data-growing');
  if (retitle) title();

  if (next.at === 'one') {
    panel.dataset.panel = 'one';
    const old = present(next.id);
    pick(next.id, was.at === 'one');
    const clear = () => $$('.view', stage).forEach((v) => v !== view && v.remove());
    if (was.at === 'all' && moves) {
      // the tile grows into the page
      panel.setAttribute('data-growing', '');
      clear();
      stage
        .animate(
          [
            { clipPath: halfway === 'none' ? clipTo(tileOf(next.id)) : halfway, opacity: 0.2 },
            { opacity: 1, offset: 0.26 },
            { clipPath: open, opacity: 1 },
          ],
          { duration: 460, easing: GROW },
        )
        .finished.then(
          () => mine === turn && panel.removeAttribute('data-growing'),
          () => {},
        );
      apps.animate([{ transform: tall.matches ? 'translateY(96px)' : 'translateX(-40px)', opacity: 0 }, {}], {
        duration: 380,
        delay: 80,
        easing: OUT,
        fill: 'backwards',
      });
    } else if (old && moves && !opening) {
      const forward = ids.indexOf(next.id) >= ids.indexOf(old.dataset.view!);
      view!
        .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' })
        .finished.then(clear, clear);
      const side = tall.matches;
      for (const part of view!.children)
        if (!part.classList.contains('stage'))
          part.animate(
            [{ transform: `translate${side ? 'X' : 'Y'}(${forward ? 34 : -34}px)` }, { transform: 'none' }],
            { duration: 360, easing: OUT },
          );
    } else clear();
    roll(false);
    // on the strip you may only be passing by
    wake(opening || was.at === 'all' ? 420 : 260);
  } else {
    roll(true);
    for (const a of links) a.removeAttribute('aria-current');
    sleep();
    if (was.at === 'one' && moves && view) {
      // and the page shrinks back into its tile
      const leaving = view;
      panel.setAttribute('data-growing', '');
      stage
        .animate(
          [
            { clipPath: halfway === 'none' ? open : halfway, opacity: 1 },
            { opacity: 1, offset: 0.6 },
            { clipPath: clipTo(tileOf(was.id)), opacity: 0 },
          ],
          { duration: 380, easing: GROW },
        )
        .finished.then(
          () => {
            if (mine !== turn) return;
            panel.dataset.panel = 'all';
            panel.removeAttribute('data-growing');
            leaving.remove();
            if (view === leaving) view = null;
          },
          () => {},
        );
      apps.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(
        (a) => setTimeout(() => a.cancel(), 260),
        () => {},
      );
    } else {
      panel.dataset.panel = 'all';
      panel.removeAttribute('data-growing');
      view?.remove();
      view = null;
    }
  }

  if (opening) {
    hooks.opened?.();
    if (moves) {
      box.animate(
        [
          { transform: tall.matches ? 'translateY(44px)' : 'translateY(18px) scale(.985)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 280, easing: OUT },
      );
      $('.panel__shade').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
    const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 900));
    later(() => prepareLive());
  }
  // the keyboard works on what is on show; no ring jumps in for a mouse or a finger
  const focus = next.at === 'one' ? view! : byKeys ? tileOf(was.at === 'one' ? was.id : ids[0]) : box;
  if (opening || was.at !== next.at || !apps.contains(document.activeElement))
    focus.focus({ preventScroll: true });
}

function shut(animate: boolean) {
  turn++;
  const done = () => {
    if (route.at !== 'closed') return;
    panel.hidden = true;
    panel.dataset.panel = 'closed';
    panel.removeAttribute('data-growing');
    view?.remove();
    view = null;
  };
  sleep();
  roll(false);
  delete root.dataset.panelState;
  root.removeAttribute('data-panel-open');
  title();
  hooks.closed?.();
  opener?.focus({ preventScroll: true });
  if (!animate || calm.matches) return done();
  $('.panel__shade').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' });
  box
    .animate([{ opacity: 1 }, { transform: 'translateY(16px)', opacity: 0 }], {
      duration: 170,
      easing: 'ease-out',
    })
    .finished.then(() => {
      $('.panel__shade')
        .getAnimations()
        .forEach((a) => a.cancel());
      done();
    }, done);
}

/** Browsers refuse a flood of address changes, such as a finger racing along the icons; skip those. */
function setAddress(how: 'push' | 'replace', to: Route) {
  try {
    if (how === 'replace') return history.replaceState(history.state, '', addressOf(to));
    history.pushState({ steps: steps + 1 }, '', addressOf(to));
    steps++;
  } catch {
    // the panel itself has already moved on
  }
}

/** The last place someone asked for while its page was still on its way. */
let wanted: Route | undefined;

/** Opens the overview, or one project. */
export function openPanel(next: Route, by?: HTMLElement) {
  wanted = next;
  if (!isHere(next)) {
    // every project has a page of its own: on a bad connection, go there the ordinary way
    const leave = () => wanted === next && location.assign(addressOf(next));
    const late = setTimeout(leave, 3000);
    fetchRest()
      .then(
        () => wanted === next && openPanel(next, by),
        () => leave(),
      )
      .finally(() => clearTimeout(late));
    return;
  }
  const was = route.at;
  opener = was === 'closed' ? (by ?? null) : opener;
  apply(next);
  // switching between projects doesn't pile up history: Back always leads out of them
  setAddress(was === 'one' && next.at === 'one' ? 'replace' : 'push', next);
}

/** Resolves once the address has changed back, so the page can be scrolled after it. */
export function closePanel(): Promise<void> {
  wanted = undefined;
  if (route.at === 'closed') return Promise.resolve();
  apply({ at: 'closed' });
  if (!steps) {
    setAddress('replace', { at: 'closed' });
    return Promise.resolve();
  }
  const back = -steps;
  steps = 0;
  return new Promise((resolve) => {
    addEventListener('popstate', () => setTimeout(resolve), { once: true });
    setTimeout(resolve, 400);
    history.go(back);
  });
}

/* ---------- keys ---------- */

/** The tile next to one, wherever the rows put it. */
function beside(tile: HTMLElement, [x, y]: [number, number]) {
  const from = tile.getBoundingClientRect();
  const centre = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2];
  const [cx, cy] = centre(from);
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const t of tiles) {
    const [tx, ty] = centre(t.getBoundingClientRect());
    const along = (tx - cx) * x + (ty - cy) * y;
    const aside = Math.abs((tx - cx) * y) + Math.abs((ty - cy) * x);
    // left and right stay in the row
    if (t === tile || along < 8 || (x && aside > from.height / 2)) continue;
    const far = along + aside * 2.2;
    if (far < least) [best, least] = [t, far];
  }
  return best;
}

const ways: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function onKey(e: KeyboardEvent) {
  if (route.at === 'closed' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') return ownPage ? location.assign(file('')) : closePanel();
  const on = document.activeElement as HTMLElement;
  const way = ways[e.key];

  if (route.at === 'all') {
    if (!way) return;
    const to = tiles.includes(on as HTMLAnchorElement) ? beside(on, way) : tiles[0];
    e.preventDefault();
    to?.focus();
    return to?.scrollIntoView({ block: 'nearest' });
  }

  // down the list
  const i = links.indexOf(on as HTMLAnchorElement);
  if (i >= 0) {
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? ids.length - 1
          : way
            ? clamp(i + way[0] + way[1], 0, ids.length - 1)
            : -1;
    if (to < 0) return;
    e.preventDefault();
    links[to].focus();
    if (to !== i) openPanel({ at: 'one', id: ids[to] });
    return;
  }
  // a button or link keeps its own keys
  if (on !== view && on !== box && on !== document.body && !way) return;
  // the live part, while it fills the window
  if (live && view!.scrollTop < live.stage.offsetHeight * 0.4) {
    if (live.key(e)) e.preventDefault();
    return;
  }
  if (way?.[0]) {
    e.preventDefault();
    openPanel({ at: 'one', id: ids[(ids.indexOf(route.id) + way[0] + ids.length) % ids.length] });
  }
}

/* ---------- start ---------- */

export function startPanel(h: Hooks = {}) {
  hooks = h;
  const viewer = startViewer(panel);

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest?.<HTMLElement>(
      '[data-project], [data-open-projects], [data-close]',
    );
    if (!link) return;
    if (link.dataset.project) {
      e.preventDefault();
      if (route.at === 'one' && route.id === link.dataset.project) return;
      openPanel({ at: 'one', id: link.dataset.project }, link);
    } else if (link.hasAttribute('data-open-projects')) {
      e.preventDefault();
      if (route.at !== 'all') openPanel({ at: 'all' }, link);
      else if (!ownPage) closePanel();
    } else if (!ownPage) {
      e.preventDefault();
      closePanel();
    }
  });
  document.addEventListener('keydown', (e) => !viewer.open && !e.defaultPrevented && onKey(e));

  // keeps Tab inside the panel while it covers the room
  if (!ownPage)
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const stops = $$<HTMLElement>('a[href], button:not(:disabled)', box).filter(
        (s) => s.tabIndex >= 0 && s.offsetParent && getComputedStyle(s).visibility !== 'hidden',
      );
      const on = document.activeElement;
      const start = on === box || on === view;
      if (on !== (e.shiftKey ? stops[0] : stops[stops.length - 1]) && !(e.shiftKey && start)) return;
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    });

  addEventListener('popstate', () => {
    steps = history.state?.steps ?? 0;
    const next = currentRoute();
    if (ownPage && next.at === 'closed') return;
    if (next.at === route.at && !(next.at === 'one' && route.at === 'one' && next.id !== route.id)) return;
    wanted = next;
    if (isHere(next)) return apply(next);
    fetchRest().then(
      () => wanted === next && apply(next),
      () => location.reload(),
    );
  });
  const reshape = () => route.at === 'one' && pick(route.id, false);
  addEventListener('resize', reshape);
  document.fonts.ready.then(reshape);
  leafThrough();

  // the other projects come once the page has settled, or as soon as someone reaches for one
  const reach = (e: Event) =>
    (e.target as Element).closest?.('[data-project], [data-open-projects]') &&
    void fetchRest().catch(() => {});
  for (const sign of ['pointerover', 'touchstart', 'focusin'] as const)
    document.addEventListener(sign, reach, { passive: true });
  const settled = () => setTimeout(() => fetchRest().catch(() => {}), 1200);
  if (document.readyState === 'complete') settled();
  else addEventListener('load', settled, { once: true });

  const here = currentRoute();
  if (here.at === 'closed') return;
  // on its own page the right project is already there: only wire it up
  const start = () => {
    apply(here, !ownPage, !ownPage);
    if (ownPage) (document.activeElement as HTMLElement)?.blur();
  };
  if (here.at === 'one' ? pages.has(here.id) : tiles.length) start();
  else fetchRest().then(start);
}
