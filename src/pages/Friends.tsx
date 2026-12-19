import { info } from "../lib/data";
import {
  FRIENDS_PAGE_DESCRIPTION,
  FRIENDS_PAGE_PATH,
  FRIENDS_PAGE_TITLE,
  friends,
  friendsLd,
} from "../lib/friends";
import { breadcrumbLd, personLd, useSeo } from "../lib/seo";
import { Crumbs } from "../components/series/primitives";
import Icon from "../components/Icon";

const trail: [string, string][] = [
  ["Home", "/"],
  ["Friends", FRIENDS_PAGE_PATH],
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function FriendsPage() {
  useSeo({
    title: FRIENDS_PAGE_TITLE,
    description: FRIENDS_PAGE_DESCRIPTION,
    path: FRIENDS_PAGE_PATH,
    ogType: "website",
    jsonLd: [breadcrumbLd(trail), personLd(), friendsLd()],
  });

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="sr-reveal max-w-4xl">
        <p className="sr-kicker">Friends &amp; Developer Network</p>
        <h1 className="sr-page-title mt-4 text-bone">PEOPLE I BUILD WITH</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-bone/80">
          A few of the developers and friends in {info.name}&apos;s ({info.brand}) network. Every card links to a
          public profile its owner maintains and describes only what is publicly known.
        </p>
      </header>

      <section aria-labelledby="friends-grid-heading" className="mt-12">
        <h2 id="friends-grid-heading" className="sr-only">
          Friends of {info.name}
        </h2>
        <ul className="grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {friends.map((friend) => (
            <li key={friend.id} className="sr-card group flex min-w-0 flex-col overflow-hidden">
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-black/40">
                {friend.image ? (
                  <img
                    src={friend.image}
                    alt={friend.imageAlt || `Photo of ${friend.name}`}
                    width={480}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center"
                    style={{
                      background:
                        "radial-gradient(circle at 30% 20%, rgba(255,255,255,0.16), transparent 55%), linear-gradient(140deg, #7f1d1d, #18181b 72%)",
                    }}
                    aria-hidden="true"
                  >
                    <span className="font-display text-7xl leading-none tracking-[0.08em] text-bone/90">
                      {initials(friend.name)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-crimson-2">{friend.role}</p>
                <h3 className="mt-2 font-display text-3xl leading-none tracking-wide text-bone">{friend.name}</h3>
                {friend.alsoKnownAs.length > 0 && (
                  <p className="mt-1.5 text-xs text-mist">Also known as {friend.alsoKnownAs.join(" · ")}</p>
                )}

                <p className="mt-4 text-sm leading-relaxed text-bone/75">{friend.description}</p>

                {friend.channel && (
                  <p className="mt-3 text-xs leading-relaxed text-mist">
                    Channel: <span className="font-medium text-bone/90">{friend.channel}</span>
                  </p>
                )}
                {friend.location && (
                  <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-smoke">
                    <Icon name="pin" className="mt-0.5 h-3.5 w-3.5 flex-none text-crimson-2" />
                    <span>{friend.location}</span>
                  </p>
                )}

                {friend.tags.length > 0 && (
                  <ul className="mt-4 flex list-none flex-wrap gap-2 p-0" aria-label={`Topics for ${friend.name}`}>
                    {friend.tags.map((tag) => (
                      <li key={tag} className="sr-chip">
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto pt-5">
                  {friend.url ? (
                    <a
                      href={friend.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${friend.urlLabel || "Visit profile"} of ${friend.name} (opens in a new tab)`}
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold tracking-[0.08em] text-bone transition hover:border-crimson-2 hover:text-crimson-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-2"
                    >
                      <Icon name={friend.url.includes("github.com") ? "github" : "external"} className="h-4 w-4" />
                      {friend.urlLabel || "Visit profile"}
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs text-mist">
                      <Icon name="lock" className="h-3.5 w-3.5" />
                      {friend.status || "No public link shared yet"}
                    </span>
                  )}
                  {friend.url && friend.status && <p className="mt-2 text-[11px] text-smoke">{friend.status}</p>}
                  {friend.image && friend.imageCredit && (
                    <p className="mt-3 text-[10px] uppercase tracking-[0.16em] text-smoke">
                      Photo: {friend.imageCredit}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 max-w-3xl text-sm leading-relaxed text-mist">
        Profiles linked here are owned and maintained by each friend. Descriptions are intentionally short and factual;
        no traffic, revenue, ranking or client claims are made on their behalf.
      </p>
    </article>
  );
}
