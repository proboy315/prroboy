// Ids of the blocks rendered on the home page, in reading order. The masthead scrollspy,
// in-page links and the runtime "sections" settings all refer to these ids.
// Dedicated routes (/about, /services, ...) stay unchanged and keep their own canonical URLs.
export const HOME_SECTION_IDS = [
  "about",
  "services",
  "skills",
  "projects",
  "proboy-md",
  "demos",
  "blog",
  "friends",
  "certificates",
  "qa",
  "contact",
] as const;

export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

export const HOME_NAV: { label: string; href: string; section: HomeSectionId | "hero" }[] = [
  { label: "Home", href: "/", section: "hero" },
  { label: "About", href: "/#about", section: "about" },
  { label: "Services", href: "/#services", section: "services" },
  { label: "Projects", href: "/#projects", section: "projects" },
  { label: "Showcase", href: "/#demos", section: "demos" },
  { label: "ProBoy-MD", href: "/#proboy-md", section: "proboy-md" },
  { label: "Blog", href: "/#blog", section: "blog" },
  { label: "Friends", href: "/#friends", section: "friends" },
];
