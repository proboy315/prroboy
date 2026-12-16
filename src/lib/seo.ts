import { useEffect } from "react";
import { info, site, type Project, type ServiceDetail } from "./data";

/** One consistent public site/entity name for Open Graph, WebSite and ProfilePage nodes. */
export const SITE_NAME = "Shahan Ali (PROBOY)";

/** Rich-result friendly indexing directive; preview origins always override this. */
export const INDEX_ROBOTS = "index, follow, max-image-preview:large, max-snippet:-1";

export type SeoConfig = {
  title: string;
  description: string;
  path: string;
  ogType?: "website" | "profile" | "article";
  jsonLd?: object[];
  noindex?: boolean;
};

function meta(attr: string, key: string, val: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = val;
}

export function resolveOgImage() {
  const source = info.seo.ogImage || info.profileImage || "/images/og-shahan-ali.jpg";
  const image = site ? new URL(source, site + "/").href : source;
  const isCustomCard = source === "/images/og-shahan-ali.jpg";
  return {
    url: image,
    alt: isCustomCard
      ? "Shahan Ali (PROBOY), developer from Burewala, Pakistan"
      : info.portrait.alt,
    width: isCustomCard ? "1200" : String(info.portrait.width),
    height: isCustomCard ? "630" : String(info.portrait.height),
  };
}

export function applyPreviewRobots() {
  if (window.location.origin !== site) meta("name", "robots", "noindex, nofollow");
}

// The prerendered document already carries the correct title, description, canonical and JSON-LD.
// Keep that head for the first paint (no duplicate work, no schema drift), then resume head updates
// for later client-side navigations and Studio content changes.
let initialHeadSealed = false;

export function useSeo(o: SeoConfig) {
  useEffect(() => {
    if (!initialHeadSealed) {
      initialHeadSealed = true;
      if (document.getElementById("root")?.dataset.prerendered === "true") return;
    }
    document.title = o.title;
    const cleanPath = o.path === "/" ? "/" : o.path.replace(/\/$/, "");
    const url = site ? site + cleanPath : "";
    const og = resolveOgImage();

    meta("name", "description", o.description);
    meta(
      "name",
      "robots",
      window.location.origin !== site ? "noindex, nofollow" : o.noindex ? "noindex, follow" : INDEX_ROBOTS,
    );
    meta("property", "og:title", o.title);
    meta("property", "og:description", o.description);
    meta("property", "og:type", o.ogType || "website");
    meta("property", "og:site_name", SITE_NAME);
    meta("property", "og:locale", "en_US");
    meta("name", "geo.region", info.geo.region);
    meta("name", "geo.placename", info.geo.placename);
    meta("name", "geo.position", `${info.geo.lat};${info.geo.lng}`);
    if (url) meta("property", "og:url", url);
    if (site) {
      meta("property", "og:image", og.url);
      meta("property", "og:image:alt", og.alt);
      meta("property", "og:image:width", og.width);
      meta("property", "og:image:height", og.height);
      meta("name", "twitter:card", "summary_large_image");
      meta("name", "twitter:site", "@itx_proboy");
      meta("name", "twitter:creator", "@itx_proboy");
      meta("name", "twitter:title", o.title);
      meta("name", "twitter:description", o.description);
      meta("name", "twitter:image", og.url);
      meta("name", "twitter:image:alt", og.alt);
    }

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (o.noindex) {
      link?.remove();
    } else if (url) {
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.appendChild(link);
      }
      link.href = url;
    } else {
      link?.remove();
    }

    document.getElementById("ld-static")?.remove();
    document.getElementById("ld")?.remove();
    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.id = "ld";
    s.textContent = JSON.stringify(o.jsonLd ?? []);
    document.head.appendChild(s);
  }, [o.title, o.description, o.path, o.ogType, o.noindex]);
}

export const personLd = () => ({
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": site ? `${site}/#person` : undefined,
  name: info.name,
  givenName: "Shahan",
  familyName: "Ali",
  alternateName: [info.brand, ...info.aliases],
  disambiguatingDescription:
    "Shahan Ali (PROBOY), full-stack developer and maintainer of the ProBoy-MD open-source WhatsApp bot, working from Burewala, Punjab, Pakistan. This profile describes the PROBOY developer and is not about other people who share the name.",
  jobTitle: [info.role, "Frontend Developer"],
  description: info.seo.description,
  email: `mailto:${info.email}`,
  telephone: info.phoneTel,
  address: {
    "@type": "PostalAddress",
    addressLocality: "Burewala",
    addressRegion: "Punjab",
    addressCountry: "PK",
  },
  homeLocation: {
    "@type": "Place",
    name: "Burewala, Punjab, Pakistan",
  },
  affiliation: {
    "@type": "EducationalOrganization",
    name: "Govt Graduate College Burewala",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Burewala",
      addressRegion: "Punjab",
      addressCountry: "PK",
    },
  },
  hasCredential: {
    "@type": "EducationalOccupationalCredential",
    name: "Google Gemini QuizOff 2026 Certificate of Recognition",
    credentialCategory: "Certificate of Recognition",
    dateCreated: "2026-07-19",
  },
  ...(site ? { url: site } : {}),
  ...(site && info.profileImage
    ? {
        image: {
          "@type": "ImageObject",
          "@id": `${site}/#portrait`,
          url: new URL(info.profileImage, site + "/").href,
          width: info.portrait.width,
          height: info.portrait.height,
          caption: info.portrait.alt,
        },
      }
    : {}),
  ...(site ? { mainEntityOfPage: { "@id": `${site}/#profile` } } : {}),
  // Only owner-controlled profile URLs; no unverified LinkedIn profile is claimed.
  sameAs: [
    info.github,
    "https://t.me/itx_proboy",
    "https://www.tiktok.com/@itx_proboy",
    "https://instagram.com/itx___proboy",
    "https://www.facebook.com/profile.php?id=100093176537267",
  ],
  // Deduplicated capability list. Every entry is backed by the portfolio's skills or services copy.
  knowsAbout: [
    "Full-Stack Web Development",
    "Frontend Engineering",
    "React",
    "TypeScript",
    "JavaScript",
    "Node.js",
    "REST APIs",
    "MySQL",
    "Firebase / Firestore",
    "Upstash Redis",
    "ProBoy-MD",
    "Baileys WhatsApp Bot Development",
    "Shopify Online Store 2.0",
    "Shopify Liquid",
    "Google Gemini AI",
    "Technical SEO",
    "Answer Engine Optimization (AEO)",
    "Web Crypto API",
    "Vite",
    "Tailwind CSS",
    "Authentication & Sessions",
    "AI Automation",
    "AEO, GEO & LLMO",
    "Web Performance & Core Web Vitals",
    "Linux, Vercel, Netlify & Render",
    "Git & Open Source",
  ],
});

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": site ? `${site}/#website` : undefined,
  url: site,
  name: SITE_NAME,
  alternateName: ["PROBOY", "ProBoy", "Shahan Ali"],
  inLanguage: "en",
  description: info.seo.description,
  publisher: site ? { "@id": `${site}/#person` } : undefined,
});

/**
 * ProfilePage is used only for the homepage and About page, where the visible content really is
 * a profile of the person. `speakable` targets stable IDs of concise, visible summary copy.
 */
export const profilePageLd = ({
  path,
  name,
  description,
  speakable,
}: {
  path: string;
  name: string;
  description: string;
  speakable?: string[];
}) => {
  const clean = path === "/" ? "/" : path.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": site ? `${site}${clean === "/" ? "/" : clean}#profile` : undefined,
    name,
    url: site ? site + clean : undefined,
    description,
    inLanguage: "en",
    isPartOf: site ? { "@id": `${site}/#website` } : undefined,
    mainEntity: site ? { "@id": `${site}/#person` } : undefined,
    ...(speakable?.length
      ? {
          speakable: {
            "@type": "SpeakableSpecification",
            cssSelector: speakable,
          },
        }
      : {}),
  };
};

export const breadcrumbLd = (items: [string, string][]) => {
  const currentRaw = items[items.length - 1]?.[1] || "/";
  const current = currentRaw === "/" ? "/" : currentRaw.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": site ? `${site}${current === "/" ? "/" : current}#breadcrumb` : undefined,
    itemListElement: items.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      ...(site ? { item: site + (path === "/" ? "/" : path.replace(/\/$/, "")) } : {}),
    })),
  };
};

export const faqLd = (items: { q: string; a: string }[], path?: string) => {
  const clean = path === "/" ? "/" : path?.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(site && clean ? { "@id": `${site}${clean === "/" ? "/" : clean}#faq` } : {}),
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
};

export const serviceLd = (service: ServiceDetail) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  "@id": `${site}/services/${service.slug}#service`,
  name: service.title,
  serviceType: service.title,
  description: service.summary,
  url: `${site}/services/${service.slug}`,
  provider: { "@id": `${site}/#person` },
  areaServed: "Worldwide",
});

export const projectLd = (project: Project) => {
  const url = `${site}/projects/${project.slug}`;
  const type = project.repo
    ? "SoftwareSourceCode"
    : project.slug === "proboy-sim-database"
      ? "WebPage"
      : "SoftwareApplication";
  // Only a language that is both present in the project's visible stack and genuinely a language.
  const language =
    type === "SoftwareSourceCode"
      ? project.technologies.find((t) => /^(JavaScript|TypeScript|HTML|CSS|Python|PHP)$/i.test(t)) || "JavaScript"
      : undefined;
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#project`,
    name: project.title,
    description: project.summary,
    url,
    mainEntityOfPage: url,
    isPartOf: { "@id": `${site}/#website` },
    author: { "@id": `${site}/#person`, "@type": "Person", name: info.name },
    ...(type === "SoftwareApplication" ? { applicationCategory: project.category } : {}),
    ...(type === "SoftwareSourceCode" ? { programmingLanguage: language } : {}),
    ...(project.repo ? { codeRepository: project.repo } : {}),
  };
};

export const botLd = () => ({
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  "@id": `${site}/proboy-md#software`,
  name: "ProBoy-MD",
  alternateName: ["ProBoy MD", "ProBoy315 WhatsApp Bot"],
  runtimePlatform: "Node.js",
  programmingLanguage: "JavaScript",
  description:
    "A modular Node.js WhatsApp Multi-Device bot by Shahan Ali (PROBOY), using Baileys. It is separate from the official WhatsApp Business Platform.",
  codeRepository: "https://github.com/ProBoy315/ProBoy-MD",
  url: `${site}/proboy-md`,
  mainEntityOfPage: `${site}/proboy-md`,
  author: { "@id": `${site}/#person` },
});

/**
 * The visible credential image is the 1000x707 JPEG preview. Pointing schema at that rendered
 * asset (rather than the large original PNG) keeps the ImageObject consistent with the page.
 */
export const certificateLd = () => {
  const preview = info.certificate.previewImage || info.certificate.image;
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    "@id": site ? `${site}/#certificate` : undefined,
    name: info.certificate.title,
    description: info.certificate.quote,
    contentUrl: site ? new URL(preview, site + "/").href : preview,
    width: 1000,
    height: 707,
    encodingFormat: "image/jpeg",
    caption: `${info.certificate.title} — ${info.certificate.awardedTo}`,
    creator: site ? { "@id": `${site}/#person` } : undefined,
  };
};

/** A sample interactive demo is a SoftwareApplication, linked to the owner and website entities. */
export const demoLd = (demo: {
  slug: string;
  name: string;
  category: string;
  summary: string;
}) => {
  const url = site ? `${site}/demos/${demo.slug}` : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": url ? `${url}#app` : undefined,
    name: demo.name,
    applicationCategory: demo.category,
    description: demo.summary,
    ...(url ? { url, mainEntityOfPage: url } : {}),
    isPartOf: site ? { "@id": `${site}/#website` } : undefined,
    creator: site ? { "@id": `${site}/#person` } : undefined,
  };
};
