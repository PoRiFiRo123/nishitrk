/* What search engines and share cards are told about each page. */
import { about, changed, college, me, skills } from '../content/me';
import { pictures, projects, type Project } from '../content/projects';

export const site = 'https://nishitrk.tech';
export const address = (path = '/') => (path === '/' ? `${site}/` : site + path);

const personId = `${site}/#nishit`;
const siteId = `${site}/#website`;
const [givenName, ...rest] = me.name.split(' ');

/** You, as every page names you. The home page adds the rest. */
const person = {
  '@type': 'Person',
  '@id': personId,
  name: me.name,
  givenName,
  familyName: rest.at(-1),
  alternateName: me.alsoKnownAs,
  url: address(),
  jobTitle: me.role,
  worksFor: { '@type': 'Organization', name: me.employer, url: 'https://boomi.com' },
  sameAs: [me.linkedin, me.github],
};

const { paper } = college;
const published = {
  '@type': 'ScholarlyArticle',
  '@id': `${site}/#paper`,
  headline: paper.title,
  name: paper.title,
  url: paper.href,
  datePublished: paper.date,
  author: paper.authors.map((name) => (name === me.name ? { '@id': personId } : { '@type': 'Person', name })),
  isPartOf: { '@type': 'Periodical', name: paper.journal },
};

const wholePerson = {
  ...person,
  description: me.bio,
  image: ['evening', 'morning'].map((light) => address(`/room/photo-wide-${light}.webp`)),
  alumniOf: {
    '@type': 'CollegeOrUniversity',
    name: 'BNM Institute of Technology',
    url: 'https://www.bnmit.org/',
  },
  address: {
    '@type': 'PostalAddress',
    addressLocality: me.city,
    addressRegion: 'Karnataka',
    addressCountry: 'IN',
  },
  knowsAbout: skills.flatMap((s) => s.items),
};

const website = {
  '@type': 'WebSite',
  '@id': siteId,
  url: address(),
  name: me.name,
  alternateName: [...me.alsoKnownAs, 'nishitrk.tech'],
  description: about[0],
  inLanguage: 'en',
  publisher: { '@id': personId },
};

const trail = (...steps: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: steps.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: address(path),
  })),
});

const graph = (...nodes: object[]) => JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes });

/**
 * A date the way Google wants it in structured data: with the time and the time zone. A day on its
 * own, such as '2026-12-17', is the start of that day in Bengaluru.
 */
export function moment(date: string) {
  const [day, time = '00:00+05:30'] = date.split('T');
  const full = `${day}T${time.replace(/^(\d\d:\d\d)(?!:)/, '$1:00')}`;
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(full) || Number.isNaN(Date.parse(full)))
    throw new Error(`"${date}" is not a date: use 2026-12-17 or 2026-12-17T09:14+05:30`);
  return full;
}

/** The first day the site was up. */
const since = '2026-12-16';

export const homeData = (title: string) =>
  graph(website, wholePerson, published, {
    '@type': 'ProfilePage',
    '@id': `${site}/#page`,
    url: address(),
    name: title,
    isPartOf: { '@id': siteId },
    mainEntity: { '@id': personId },
    dateCreated: moment(since),
    dateModified: moment(changed.home),
  });

export const projectsData = (title: string) =>
  graph(
    person,
    {
      '@type': 'CollectionPage',
      url: address('/projects'),
      name: title,
      isPartOf: { '@id': siteId },
      author: { '@id': personId },
      dateModified: moment(changed.projects),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: projects.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: p.name,
          url: address(`/projects/${p.id}`),
        })),
      },
    },
    trail([me.name, '/'], ['Projects', '/projects']),
  );

/** The day a project's page last changed. */
export const changedOn = (p: Project) => p.changed ?? changed.projects;

export const projectData = (p: Project, title: string) =>
  graph(
    person,
    {
      '@type': 'WebPage',
      url: address(`/projects/${p.id}`),
      name: title,
      isPartOf: { '@id': siteId },
      dateModified: moment(changedOn(p)),
      primaryImageOfPage: address(`/og/${p.id}.jpg`),
      mainEntity: {
        '@type': p.code ? 'SoftwareSourceCode' : 'CreativeWork',
        name: p.name,
        url: address(`/projects/${p.id}`),
        ...((p.line || p.story) && { description: [p.line, ...(p.story ?? [])].filter(Boolean).join(' ') }),
        ...(p.code && { codeRepository: p.code }),
        ...(p.site && { sameAs: p.site }),
        ...(p.builtOn && { isBasedOn: p.builtOn.href }),
        image: pictures(p).map((src) => address(`/${src}`)),
        author: { '@id': personId },
      },
    },
    trail([me.name, '/'], ['Projects', '/projects'], [p.name, `/projects/${p.id}`]),
  );

export const projectTitle = (p: Project) => `${p.name}, a project by ${me.name}`;
export const projectSummary = (p: Project) =>
  p.line || `Screens from ${p.name}, a project by ${me.name}, ${me.role} at ${me.employer} in ${me.city}.`;

/** A page that is something to read, such as /how-it-works. */
export const articleData = (a: {
  path: string;
  name: string;
  title: string;
  summary: string;
  images: string[];
  published: string;
  changed: string;
}) =>
  graph(
    person,
    {
      '@type': 'TechArticle',
      '@id': `${address(a.path)}#article`,
      headline: a.title,
      description: a.summary,
      url: address(a.path),
      mainEntityOfPage: address(a.path),
      image: a.images.map((src) => address(`/${src}`)),
      datePublished: moment(a.published),
      dateModified: moment(a.changed),
      inLanguage: 'en',
      isPartOf: { '@id': siteId },
      author: { '@id': personId },
      publisher: { '@id': personId },
    },
    trail([me.name, '/'], [a.name, a.path]),
  );
