/*
 * The title in the browser tab goes along on the walk through the room: "Experience | Nishit R
 * Kirani" at the experience, the project's name at its stop. In another tab it says the room is
 * still open. The name is always in it, so the tab can be found again, and the title the page came
 * with, which search engines read, is back at the top.
 */
import { $, $$, root } from './dom';

const first = document.title;
const owner = $<HTMLMetaElement>('meta[name=author]').content;
let place = '';

/** What to call each section. A stop of the tour is called what its card says. */
const NAMES: Record<string, string> = {
  more: 'More projects',
  experience: 'Experience',
  career: 'How I got here',
  college: 'College',
  skills: 'Skills',
  about: 'About me',
  contact: 'Contact',
};
const nameOf = (section: HTMLElement) => {
  if (!section.dataset.stop) return NAMES[section.id] ?? '';
  const heading = $('h2', section);
  return ($$('[aria-pressed=true]', heading)[0] ?? heading).textContent!.trim();
};

/** The title of the room, for wherever the visitor is in it. */
export const roomTitle = () =>
  document.hidden ? `${owner}, the room’s still open` : place ? `${place} | ${owner}` : first;

export function startTitle() {
  const sections = $$('#top, .stop, main section[id], #end').filter((s) => s.id !== 'tour');
  const show = () => {
    const line = innerHeight * 0.5;
    const here = sections.filter((s) => s.getBoundingClientRect().top <= line).pop();
    place = here ? nameOf(here) : '';
    // the projects panel has titles of its own
    if (!root.dataset.panelState && document.title !== roomTitle()) document.title = roomTitle();
  };
  let timer = 0;
  const soon = () => {
    clearTimeout(timer);
    timer = window.setTimeout(show, 160);
  };
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  for (const b of $$('.duo button')) b.addEventListener('click', soon);
  document.addEventListener('visibilitychange', show);
  show();
}
