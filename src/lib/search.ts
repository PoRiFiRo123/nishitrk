/* What search engines and share cards are told about each page. */
import { about, me, skills } from '../content/me';
import { pictures, projects, type Project } from '../content/projects';

export const site = 'https://nishitrk.tech';
export const address = (path = '/') => (path === '/' ? `${site}/` : site + path);

const personId = `${site}/#nishit`;
const siteId = `${site}/#website`;

const person = {
  '@type': 'Person',
  '@id': personId,
  name: me.name,
  alternateName: me.alsoKnownAs,
  url: address(),
  image: address('/og/home.jpg'),
  description: me.summary,
  jobTitle: me.role,
  worksFor: { '@type': 'Organization', name: me.employer, url: 'https://boomi.com' },
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'BNM Institute of Technology' },
  address: {
    '@type': 'PostalAddress',
    addressLocality: me.city,
    addressRegion: 'Karnataka',
    addressCountry: 'IN',
  },
  knowsAbout: skills.flatMap((s) => s.items),
  sameAs: [me.linkedin, me.github],
};

const website = {
  '@type': 'WebSite',
  '@id': siteId,
  url: address(),
  name: me.name,
  alternateName: ['nishitrk', 'nishitrk.tech'],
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

export const homeData = (title: string) =>
  graph(website, person, {
    '@type': 'ProfilePage',
    '@id': `${site}/#page`,
    url: address(),
    name: title,
    isPartOf: { '@id': siteId },
    mainEntity: { '@id': personId },
    dateModified: new Date().toISOString(),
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

export const projectData = (p: Project, title: string) =>
  graph(
    person,
    {
      '@type': 'WebPage',
      url: address(`/projects/${p.id}`),
      name: title,
      isPartOf: { '@id': siteId },
      mainEntity: {
        '@type': p.code ? 'SoftwareSourceCode' : 'CreativeWork',
        name: p.name,
        ...(p.line && { description: p.line }),
        ...(p.code && { codeRepository: p.code }),
        image: pictures(p).map((src) => address(`/${src}`)),
        author: { '@id': personId },
      },
    },
    trail([me.name, '/'], ['Projects', '/projects'], [p.name, `/projects/${p.id}`]),
  );

export const projectTitle = (p: Project) => `${p.name}, a project by ${me.name}`;
export const projectSummary = (p: Project) =>
  p.line || `Screens from ${p.name}, a project by ${me.name}, ${me.role} at ${me.employer} in ${me.city}.`;
