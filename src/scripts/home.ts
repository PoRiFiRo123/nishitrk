import { $, $$, root } from './dom';
import { hangDoor } from './door';
import { startNote } from './note';
import { closePanel, startPanel } from './panel';
import { follow, go, startRoom } from './room/room';
import { state } from './room/state';
import { startTitle } from './title';

const behind = [$('main'), $('.bar')];
startPanel({
  opened: () => {
    for (const e of behind) e.inert = true;
    follow();
  },
  closed: () => {
    for (const e of behind) e.inert = false;
    state.redraw = true;
    follow();
  },
});

// links to a section on this page
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
  if (!link || e.defaultPrevented) return;
  e.preventDefault();
  const id = link.getAttribute('href')!.slice(1);
  if (root.dataset.panelState) closePanel().then(() => go(id));
  else go(id);
  if (link.classList.contains('skip')) $(`#${id}`).focus?.();
});

hangDoor();
const pinned = $('[data-pinned]');
new IntersectionObserver(
  ([e], watcher) => {
    if (!e.isIntersecting) return;
    pinned.setAttribute('data-seen', '');
    watcher.disconnect();
  },
  { threshold: 0.35 },
).observe(pinned);
startNote();
startRoom();
startTitle();

// arriving from another page at a section, such as /#contact
if (/^#[a-z-]+$/.test(location.hash) && $$(location.hash).length)
  document.fonts.ready.then(() => go(location.hash.slice(1), true));
