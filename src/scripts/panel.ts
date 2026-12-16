/*
 * The projects panel. The same code runs it over the room and on its own pages: pick a project
 * and it shows up, no page load in between.
 */
import { $, $$, calm, clamp, file, root } from './dom';
import { addressOf, currentRoute, type Route } from './routes';

const panel = $('.panel');
const box = $('.panel__box');
const stage = $('.panel__view');
const apps = $('.apps');
const rail = $('ul', apps);
const links = $$<HTMLAnchorElement>('[data-project]', apps);
const arrows = $$<HTMLButtonElement>('.panel__arrows button');
const ids = links.map((a) => a.dataset.project!);
const nameOf = (id: string) => links[ids.indexOf(id)].textContent!.trim();

/** True on /projects and /projects/<name>, where the panel is the page. */
const ownPage = panel.hasAttribute('data-own-page');
/** Tall screens show the list as a sheet of icons, then as a strip under the project. */
const tall = matchMedia('(max-aspect-ratio: 9/10), (max-width: 760px)');

const OUT = 'cubic-bezier(.23,1,.32,1)';
const views = new Map<string, HTMLElement>();
let route: Route = { at: 'closed' };
let shown = '';
/** How many steps back in the history lead to the room. */
let steps = 0;
let opener: HTMLElement | null = null;
/** True while the visitor is getting around with the keyboard. */
let byKeys = false;
addEventListener('keydown', () => (byKeys = true), true);
addEventListener('pointerdown', () => (byKeys = false), true);
const roomTitle = document.title;
const owner = $<HTMLMetaElement>('meta[name=author]').content;

type Hooks = { opened?: () => void; closed?: () => void };
let hooks: Hooks = {};

const first = $('.view', stage);
if (first) {
  shown = first.dataset.view!;
  views.set(shown, first);
}

/* ---------- one project's view ---------- */

const viewOf = (id: string) => {
  let view = views.get(id);
  if (!view) {
    const template = $<HTMLTemplateElement>(`template[data-template="${id}"]`, panel);
    view = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    views.set(id, view);
  }
  return view;
};

function present(id: string, animate: boolean) {
  if (id === shown && stage.firstElementChild) return;
  const forward = ids.indexOf(id) >= ids.indexOf(shown);
  const old = $$('.view', stage);
  const view = viewOf(id);
  shown = id;
  stage.append(view);
  const strip = $('.screens', view);
  strip.scrollLeft = 0;
  watch(strip);
  const clear = () => old.forEach((o) => o !== view && o.remove());
  view.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  if (!animate || calm.matches || !old.length) return clear();
  old.forEach((o) => (o.inert = true));
  view.inert = false;
  view
    .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' })
    .finished.then(clear, () => {});
  strip.animate([{ transform: `translateX(${forward ? 34 : -34}px)` }, { transform: 'none' }], {
    duration: 360,
    easing: OUT,
  });
}

/* ---------- arrows along the screens ---------- */

let strip: HTMLElement | null = null;
const refreshArrows = () => {
  if (!strip) return;
  const end = strip.scrollWidth - strip.clientWidth;
  arrows[0].disabled = strip.scrollLeft < 8;
  arrows[1].disabled = strip.scrollLeft > end - 8;
};
function watch(next: HTMLElement) {
  strip?.removeEventListener('scroll', refreshArrows);
  strip = next;
  strip.addEventListener('scroll', refreshArrows, { passive: true });
  requestAnimationFrame(refreshArrows);
}
for (const b of arrows)
  b.addEventListener('click', () =>
    strip?.scrollBy({
      left: Number(b.dataset.by) * strip.clientWidth * 0.72,
      behavior: calm.matches ? 'instant' : 'smooth',
    }),
  );

/* ---------- the list ---------- */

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
  pill.style.width = `${a.offsetWidth}px`;
  pill.style.height = `${a.offsetHeight}px`;
  pill.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top + apps.scrollTop}px)`;
  apps.setAttribute('data-ready', '');
  a.scrollIntoView({ block: 'nearest' });
}

/* ---------- the strip of icons on tall screens: its middle is the project on show ---------- */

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
  const first = middleOf(0);
  links.forEach((a, i) => {
    const d = (first + i * step - rail.scrollLeft) / step;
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

/* ---------- opening, switching, closing ---------- */

const onWide = (r: Route): Route => (r.at === 'all' && !tall.matches ? { at: 'one', id: ids[0] } : r);

function title() {
  document.title =
    route.at === 'one'
      ? `${nameOf(route.id)}, a project by ${owner}`
      : route.at === 'all'
        ? `Projects by ${owner}`
        : roomTitle;
}

function apply(next: Route, animate = true, retitle = true) {
  const was = route;
  route = onWide(next);
  if (route.at === 'closed') return shut(animate);

  const opening = was.at === 'closed';
  const id = route.at === 'one' ? route.id : '';
  if (id && !ids.includes(id)) return apply({ at: 'all' }, animate);
  const from = was.at === 'all' && id ? $('img', links[ids.indexOf(id)]).getBoundingClientRect() : null;

  const change = () => {
    panel.hidden = false;
    panel.dataset.panel = route.at;
    root.dataset.panelState = route.at;
    root.toggleAttribute('data-panel-open', true);
  };
  change();

  if (id) {
    present(id, animate && was.at === 'one');
    pick(id, was.at === 'one');
  } else for (const a of links) a.removeAttribute('aria-current');
  panel.setAttribute('data-live', '');
  if (retitle) title();

  if (opening) {
    hooks.opened?.();
    preload();
    if (animate && !calm.matches) {
      const rise = tall.matches && route.at === 'all' ? 'translateY(44px)' : 'translateY(18px) scale(.985)';
      box.animate(
        [
          { transform: rise, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 280, easing: OUT },
      );
      $('.panel__shade').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
    // with a mouse or a finger the window itself takes the focus, so no ring jumps in
    (byKeys ? (id ? links[ids.indexOf(id)] : links[0]) : box).focus({ preventScroll: true });
  } else if (from && animate && !calm.matches) {
    // the picked project grows out of its icon
    const inset = `${from.top}px ${innerWidth - from.right}px ${innerHeight - from.bottom}px ${from.left}px`;
    stage.animate(
      [
        { clipPath: `inset(${inset} round ${from.width * 0.23}px)` },
        { clipPath: 'inset(0 0 0 0 round 0px)' },
      ],
      { duration: 400, easing: OUT },
    );
    apps.animate(
      [
        { transform: 'translateY(96px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      {
        duration: 380,
        delay: 70,
        easing: OUT,
        fill: 'backwards',
      },
    );
  } else if (was.at === 'one' && route.at === 'all' && animate && tall.matches && !calm.matches) {
    box.animate(
      [
        { transform: 'translateY(44px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      {
        duration: 280,
        easing: OUT,
      },
    );
  }
}

function shut(animate: boolean) {
  const done = () => {
    if (route.at !== 'closed') return;
    panel.hidden = true;
    panel.dataset.panel = 'closed';
  };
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

/** Opens the list, or one project. */
export function openPanel(next: Route, by?: HTMLElement) {
  const was = route.at;
  opener = was === 'closed' ? (by ?? null) : opener;
  const target = onWide(next);
  apply(target);
  // switching between projects doesn't pile up history: Back always leads out of the panel
  setAddress(was === 'one' && target.at === 'one' ? 'replace' : 'push', target);
}

/** Resolves once the address has changed back, so the page can be scrolled after it. */
export function closePanel(): Promise<void> {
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

/** Gets the first screens ready once things are quiet, so every project opens at once. */
let loaded = false;
function preload() {
  if (loaded) return;
  loaded = true;
  const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 600));
  later(() => {
    for (const id of ids) {
      if (id === shown) continue;
      const [image] = $$<HTMLImageElement>('img', viewOf(id));
      if (image) new Image().src = image.getAttribute('src')!;
    }
  });
}

/* ---------- start ---------- */

export function startPanel(h: Hooks = {}) {
  hooks = h;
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
      if (ownPage && route.at === 'one' && !tall.matches) return e.preventDefault();
      e.preventDefault();
      if (route.at === 'closed' || (tall.matches && route.at === 'one')) openPanel({ at: 'all' }, link);
      else if (!ownPage) closePanel();
    } else if (!ownPage) {
      e.preventDefault();
      closePanel();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (route.at === 'closed') return;
    if (e.key === 'Escape') return ownPage ? location.assign(file('')) : closePanel();
    const on = document.activeElement;
    let i = links.indexOf(on as HTMLAnchorElement);
    // nothing in particular has the focus: start from the project on show
    if (i < 0 && on !== box && on !== document.body) return;
    if (i < 0 && route.at === 'one') i = ids.indexOf(route.id);
    // up and down go a row at a time, wherever the icons stand in a grid
    const { offsetTop } = links[0];
    const row = links.filter((a) => a.offsetTop === offsetTop).length;
    const across = row < links.length ? row : 1;
    const by = { ArrowDown: across, ArrowUp: -across, ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? ids.length - 1
          : by
            ? i < 0
              ? 0
              : clamp(i + by, 0, ids.length - 1)
            : -1;
    if (to < 0) return;
    e.preventDefault();
    links[to].focus();
    if (route.at === 'one' && to !== i) openPanel({ at: 'one', id: ids[to] });
  });

  // keeps Tab inside the panel while it covers the room
  if (!ownPage)
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const stops = $$<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]', box).filter(
        (s) => s.offsetParent && s.tabIndex >= 0,
      );
      const on = document.activeElement;
      if (on !== (e.shiftKey ? stops[0] : stops[stops.length - 1]) && !(e.shiftKey && on === box)) return;
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    });

  addEventListener('popstate', () => {
    steps = history.state?.steps ?? 0;
    const next = currentRoute();
    if (ownPage && next.at === 'closed') return;
    if (next.at !== route.at || (next.at === 'one' && route.at === 'one' && next.id !== route.id))
      apply(next);
  });
  const reshape = () => {
    if (route.at === 'closed') return;
    if (route.at === 'all' && !tall.matches) apply({ at: 'one', id: ids[0] }, false);
    if (route.at === 'one') pick(route.id, false);
    refreshArrows();
  };
  addEventListener('resize', reshape);
  document.fonts.ready.then(reshape);
  leafThrough();

  const here = currentRoute();
  if (here.at !== 'closed') {
    if (first) watch($('.screens', first));
    // on its own page the right project is already there: only wire it up
    apply(here, !ownPage, !ownPage);
    if (ownPage) (document.activeElement as HTMLElement)?.blur();
  }
}
