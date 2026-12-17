# nishitrk.tech

The personal site of [Nishit R Kirani](https://nishitrk.tech), Systems Development Engineer in
Bengaluru. The first screen is a 3D room that the page lights live; under it is plain HTML, so search
engines and slow phones get everything too. Every project has its own address, and one panel to
browse them all. Two of them, LG TV OS and RTX Buttons, can be used right on their pages.

[How this 3D room works](https://nishitrk.tech/how-it-works) takes it apart, one light at a time.

Built with [Astro](https://astro.build). No UI framework, no tracking, no cookies.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:4321, reloads as you edit
npm run build      # makes the finished site in dist/
npm run preview    # serves dist/ the way it will run online
npm run check      # finds type errors
```

## Change the words

| File                           | What is in it                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| `src/content/me.ts`            | Name, job, the line Google shows, what you do at Boomi, experience, college, skills, about |
| `src/content/projects.ts`      | Every project: name, links, screenshots, and your words about it                           |
| `src/content/screens.ts`       | What each screenshot is called, for people who can't see it and for image search           |
| `src/pages/how-it-works.astro` | The page that takes the room apart                                                         |

After a change a reader would notice, set that page's date: `changed` in `me.ts`, or `changed` on a
project. Google and Bing read those dates and come back sooner, as long as they are true.

After changing your name or job title, run `npm run pictures share` so the share cards match.

## Write about a project

Project pages have room for three things, all optional. They stay hidden until you write them:

```ts
{
  id: 'kettle',
  name: 'Kettle',
  // one sentence: under the name, on its card in the room, and in search results
  line: 'A kettle that starts heating when my alarm rings.',
  // a paragraph per entry
  story: ['I built it because cold mornings and cold water are a bad mix.'],
  // the parts, in the order things travel: they hang on a cable with a light running along it
  how: [
    { name: 'Phone', text: 'Sends a message when the alarm rings.' },
    { name: 'Plug', text: 'Hears it and switches on.' },
    { name: 'Kettle', text: 'Boils, and the plug switches off again.' },
  ],
  changed: '2026-12-20',
}
```

## Add a project

1. Save its icon as `public/icons/<id>.webp`, square, 256 by 256.
2. Save its screenshots as WebP in `public/shots/`.
3. Give each screenshot a short name in `src/content/screens.ts`.
4. Add an entry to `src/content/projects.ts`. `on` picks the frame drawn around a screenshot:
   `phone`, `android`, `display` or `browser`. A program without a screen can show `terminal`
   text instead, from a file in `src/content/terminal/`. `builtOn` links the open-source project
   yours grew out of. `rows` says how many screens share each row on a wide window, such as
   `[1, 3]` for one large screen and three under it; they have to add up to all of them.
5. Add its `id` to one of the `groups` at the end of the same file.
6. Run `npm run pictures share` for its share card. This needs Google Chrome on your computer.

The overview, the project's page, the sitemap and the search data all follow from that entry.

To put a project in the room as well, add it to `tour` in the same file. Two projects can share a
device, such as the ultrawide: give the stop an `also`, say in `src/components/Tour.astro` which
layer of the screen belongs to each, and load the pictures for those layers at the end of
`src/scripts/room/room.ts`. Then run `npm run pictures stops`.

## The two live pages

`src/scripts/live/bike.ts` and `tv.ts` say what the keys on the RTX Buttons and LG TV OS pages do.
Everything the two show is sample content: the songs, names, messages, weather and films are made
up, and the television's apps are the other projects on this site.

The home screen in `public/live/tv/home` is made from the `lg-tv-os` repo, as it runs on the TV.
After changing the app there:

```sh
python3 webos/build.py --generic                # in lg-tv-os
node tools/tv-app.mjs ../lg-tv-os/out/webos     # here
npm run pictures loops                          # films its tile for the overview again
```

It is open-source code (MIT, Free My TV contributors); its licence is next to it.

## Put it online

1. In [Vercel](https://vercel.com/new), import the repo. It recognises Astro; change nothing.
2. In the project, open Settings, then Domains. Add `nishitrk.tech`, then `www.nishitrk.tech` set
   to redirect to it.
3. In Cloudflare, open `nishitrk.tech`, then DNS, and add both records with the proxy off (grey
   cloud). If Vercel shows other values on its Domains page, use those.

   | Type  | Name  | Content                |
   | ----- | ----- | ---------------------- |
   | A     | `@`   | `76.76.21.21`          |
   | CNAME | `www` | `cname.vercel-dns.com` |

Every push to `main` goes live by itself after that.

The note on the contact screen is copied and LinkedIn opens, so nothing needs setting up. To have
notes sent to your inbox instead, make a form at [Formspree](https://formspree.io) and put its
address in Vercel as `PUBLIC_NOTE_ENDPOINT` (see `.env.example`), then redeploy.

## The title in the tab

On the home page it follows the visitor (`src/scripts/title.ts`): "Experience | Nishit R Kirani" at the
experience, a project's name at its stop. Search engines read the title the page comes with.

## The icon

The N in the browser tab is lit like the room: by the time of day in Bengaluru, or by the light someone
picked. `npm run icon` draws all of it from `tools/icon.mjs`: the five lights in `public/tab`, and the
evening one for search results, bookmarks and phones. After a change, raise `ICON` in
`src/layouts/Page.astro` and the numbers in `public/site.webmanifest`.

## Get found on Google

The site does its part: each page has its own title, description, address and structured data that
says who you are, `/sitemap.xml` lists them all with the day they changed, and after every push
`tools/tell-search.mjs` tells Bing and the other IndexNow search engines which ones have a new date or
new words. Google
still has to be told:

1. In [Search Console](https://search.google.com/search-console), add `nishitrk.tech` as a Domain
   property. Google gives you a TXT record; add it in Cloudflare.
2. Under Sitemaps, submit `https://nishitrk.tech/sitemap.xml`.
3. Paste `https://nishitrk.tech/` in the bar at the top and press Request indexing.
4. Put `https://nishitrk.tech` on your LinkedIn and GitHub profiles, and behind your name on sites you
   helped build. Those links are how Google learns that this is the site for your name.
5. For Bing, import the site from Search Console at [Bing Webmaster Tools](https://www.bing.com/webmasters).

## How it is put together

| Folder                       | What is in it                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `src/pages`                  | The home page, `/projects`, `/projects/<id>`, `/how-it-works`, sitemap and robots.txt |
| `src/components`             | One file per part of the page; `projects/` is the panel, `live/` the two live pages   |
| `src/scripts/panel.ts`       | The projects panel: opening, switching, the address bar, keyboard and finger          |
| `src/scripts/viewer.ts`      | One screen at full size: swipe, zoom, drag away                                       |
| `src/scripts/live`           | The two live pages: what the keys do, and how the scene is lit                        |
| `src/scripts/room`           | The live room: light, camera, screens, and the wires that link them                   |
| `src/scripts/works`          | The room on `/how-it-works`: its faders, its clock and the five sheets                |
| `src/styles`                 | `base` for shared parts, then one file per part of the site                           |
| `public/room`, `public/live` | The light pictures of the room and of the two live scenes                             |
| `tools`                      | `pictures.mjs` takes the share cards, room photos and loops; `room/` is the 3D itself |

A project's page holds only that project. The panel fetches the others from `/parts/projects` once the
page has settled, so moving between them needs no page load; without that file every link still works
as an ordinary link.

How the room and the live pages work: each light was rendered on its own in Blender. A WebGL shader
adds them up at whatever strength the moment needs, and draws the live screens on top. Nothing is
drawn while nothing moves. Computers without a graphics chip get photographs instead; add `?live`
to the address to force the live version.
