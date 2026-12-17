/*
 * Everything the site says about you. Edit the words here; the pages, the search
 * results and the share cards all read from this file.
 */

/**
 * The day each page last changed in a way a reader would notice. Google reads these in the sitemap,
 * and only trusts them while they are true. Projects have a date of their own in projects.ts.
 */
export const changed = { home: '2026-12-17', projects: '2026-12-17', howItWorks: '2026-12-17' };

export const me = {
  name: 'Nishit R Kirani',
  /** Other spellings people search for. Search engines read these; visitors don't see them. */
  alsoKnownAs: ['Nishit Kirani', 'nishitrk'],
  role: 'Systems Development Engineer',
  employer: 'Boomi',
  city: 'Bengaluru',
  /** The line under your name in Google. Keep it under about 155 characters. */
  summary:
    'Nishit R Kirani is a Systems Development Engineer at Boomi in Bengaluru, India. See his projects, experience and skills, or leave him a note.',
  /** Who you are in one line, for search engines only. */
  bio: 'Systems Development Engineer at Boomi in Bengaluru, India. Studied Computer Science and Engineering at BNM Institute of Technology.',
  github: 'https://github.com/PoRiFiRo123',
  linkedin: 'https://www.linkedin.com/in/nishitrk',
};

/** Your day job: an overview of the work, one step at a time. */
export const work = {
  title: 'What I do at Boomi',
  intro:
    'I’m a Systems Development Engineer at Boomi Software India, in Bengaluru. Boomi links the software a company already runs, so data moves between its apps without anyone copying it across.',
  steps: [
    { name: 'Understand', text: 'Find out which systems have to talk, and what has to move between them.' },
    { name: 'Build', text: 'Design the integration and build it on the Boomi platform.' },
    { name: 'Test', text: 'Run it with real cases, then fix what breaks.' },
    { name: 'Keep it running', text: 'Deploy it, write it down and watch it in use.' },
  ],
  small: 'Boomi is a trademark of Boomi, LP. This is my own site, not the company’s.',
};

/**
 * Your experience, newest first. `from` and `to` are year-month and place the entry on the
 * door frame; leave `to` out for something that is still going.
 */
export const experience: { org: string; text: string; when: string; from: string; to?: string }[] = [
  { org: 'Boomi', text: 'Systems Development Engineer.', when: 'Now', from: '2026-11' },
  {
    org: 'Pragya CyberSecurity',
    text: 'Front-end developer. I built their services website with Next.js and the OpenAI API.',
    when: 'January to April 2025',
    from: '2025-01',
    to: '2025-04',
  },
  {
    org: 'Subhanu Technologies',
    text: 'Project intern. I worked on an IoT tracking device and several smaller IoT builds.',
    when: 'August to September 2024',
    from: '2024-08',
    to: '2024-09',
  },
  {
    org: 'Claxon Tournaments',
    text: 'Discord bot developer. I built their bot in Discord.js, from moderation to database commands.',
    when: 'From February 2023',
    from: '2023-02',
    to: '2025-06',
  },
  {
    org: 'BNM Institute of Technology',
    text: 'B.E. in Computer Science and Engineering, Bengaluru.',
    when: '2022 to 2026',
    from: '2022-08',
    to: '2026-06',
  },
];

/** College, besides the degree: three things on the wall under the door frame. */
export const college = {
  title: 'While I was at BNMIT',
  paper: {
    title:
      'Design and Implementation of a Sensor-Fused IoT-Based Rifle Training Simulator with Real-Time Scoring and Feedback Analytics',
    authors: [
      'Nishit R Kirani',
      'Parikshit M Rao',
      'Kalyani S Kumar',
      'Mrinaal M S',
      'Rohan M R',
      'Supriya Sudhir',
    ],
    journal: 'International Journal of Advance Research Publication and Reviews',
    where: 'Volume 2, issue 12, December 2025',
    date: '2025-12',
    href: 'https://ijarpr.com/uploads/V2ISSUE12/IJARPR1244.pdf',
  },
  club: {
    name: 'Nexus Community',
    what: 'BNMIT’s coding club',
    role: 'Student coordinator',
    href: 'https://www.bnmit.org/home/nexus-community/',
  },
  event: {
    name: 'COMET',
    what: 'BNMIT’s club day',
    role: 'Website with Ujwal Ramesh Karajgikar and Abhiram H',
    href: 'https://cometbnmit.framer.ai/',
  },
};

export const skills: { group: string; items: string[] }[] = [
  { group: 'Integration', items: ['Boomi', 'REST APIs'] },
  { group: 'Phone apps', items: ['Swift', 'SwiftUI', 'Kotlin', 'Jetpack Compose'] },
  { group: 'Web', items: ['React', 'Next.js', 'TypeScript', 'Node.js', 'MongoDB', 'Supabase'] },
  { group: 'Python', items: ['OpenCV', 'Streamlit'] },
  { group: 'Hardware', items: ['Raspberry Pi', 'NodeMCU', 'Embedded C', 'Linux'] },
  { group: 'Automation', items: ['Discord.js', 'GitHub Actions', 'Vercel'] },
];

export const about = [
  'I’m Nishit R Kirani, a Systems Development Engineer at Boomi in Bengaluru, India. I studied Computer Science and Engineering at BNM Institute of Technology, and took on web, bot and IoT work while I was there.',
  'I like building a thing all the way through: the server, the app on the phone, and now and then the box it sits in.',
  'The room on this page is a 3D model. Every light in it was rendered on its own, so the page can mix them while you watch. The screens come from the real apps, filled with sample data.',
];
