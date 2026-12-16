import { root } from './dom';

/** What the panel shows: closed, the list of all projects, or one project. */
export type Route = { at: 'closed' } | { at: 'all' } | { at: 'one'; id: string };

/*
 * The website gives every project its own address. A page that can't have more than one address,
 * such as a preview, sets data-routes="hash" and keeps the same routes after a #.
 */
const hash = root.dataset.routes === 'hash';

export const addressOf = (route: Route) => {
  if (route.at === 'one') return hash ? `#project-${route.id}` : `/projects/${route.id}`;
  if (route.at === 'all') return hash ? '#projects' : '/projects';
  return hash ? '#top' : '/';
};

export const currentRoute = (): Route => {
  if (hash) {
    const here = location.hash.slice(1);
    if (here === 'projects') return { at: 'all' };
    return here.startsWith('project-') ? { at: 'one', id: here.slice(8) } : { at: 'closed' };
  }
  const [first, id] = location.pathname
    .replace(/\.html$/, '')
    .split('/')
    .filter(Boolean);
  if (first !== 'projects') return { at: 'closed' };
  return id ? { at: 'one', id } : { at: 'all' };
};
