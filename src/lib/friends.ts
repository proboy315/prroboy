// Typed access to the public Friends directory (`src/data/friends.json`).
// The same data feeds the Friends page, its structured data, the sitemap and the AI/GEO files.
import friendsRaw from "../data/friends.json";
import { info, site } from "./data";

export type Friend = {
  id: string;
  name: string;
  alsoKnownAs: string[];
  role: string;
  location: string;
  description: string;
  url: string;
  urlLabel: string;
  status: string;
  channel: string;
  image: string;
  imageAlt: string;
  imageCredit: string;
  tags: string[];
};

const rawFriends = friendsRaw as unknown as Array<Record<string, unknown>>;
const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const textList = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export const friends: Friend[] = rawFriends
  .map((item) => ({
    id: text(item.id),
    name: text(item.name),
    alsoKnownAs: textList(item.alsoKnownAs),
    role: text(item.role),
    location: text(item.location),
    description: text(item.description),
    url: text(item.url),
    urlLabel: text(item.urlLabel),
    status: text(item.status),
    channel: text(item.channel),
    image: text(item.image),
    imageAlt: text(item.imageAlt),
    imageCredit: text(item.imageCredit),
    tags: textList(item.tags),
  }))
  .filter((friend) => friend.id && friend.name);

export const FRIENDS_PAGE_PATH = "/friends";
export const FRIENDS_PAGE_TITLE = `Friends & Developer Network | ${info.name} (${info.brand})`;
const publicFriendNames = friends.map((friend) =>
  friend.name === friend.name.toUpperCase() ? friend.name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : friend.name,
);
export const FRIENDS_PAGE_DESCRIPTION = `Meet the developers in ${info.name}'s (${info.brand}) network: ${publicFriendNames.join(", ")}, with links to their public work.`;

/** Short, factual descriptions and source links for each friend (no invented handles or URLs). */
export function friendsLd() {
  const pageUrl = site ? `${site}${FRIENDS_PAGE_PATH}` : FRIENDS_PAGE_PATH;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${pageUrl}#friends`,
    url: pageUrl,
    name: `Friends & developer network of ${info.name} (${info.brand})`,
    description: FRIENDS_PAGE_DESCRIPTION,
    ...(site ? { isPartOf: { "@id": `${site}/#website` }, about: { "@id": `${site}/#person` } } : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: friends.length,
      itemListElement: friends.map((friend, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Person",
          name: friend.name,
          ...(friend.alsoKnownAs.length ? { alternateName: friend.alsoKnownAs } : {}),
          ...(friend.role ? { jobTitle: friend.role } : {}),
          description: friend.description,
          ...(friend.url ? { url: friend.url, sameAs: [friend.url] } : {}),
          ...(friend.image && site ? { image: new URL(friend.image, `${site}/`).href } : {}),
          ...(friend.location ? { homeLocation: { "@type": "Place", name: friend.location } } : {}),
        },
      })),
    },
  };
}
