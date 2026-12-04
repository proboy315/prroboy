import ContactForm from "../components/ContactForm";
import Icon from "../components/Icon";
import { info, site } from "../lib/data";
import { useContent } from "../lib/studioStore";
import { onLink } from "../lib/router";
import { breadcrumbLd, personLd, useSeo } from "../lib/seo";
import { Crumbs } from "../components/series/primitives";

const sideHeading = "text-[11px] font-bold uppercase tracking-[0.28em] text-smoke";

export default function ContactPage() {
  const content = useContent();
  const trail: [string, string][] = [
    ["Home", "/"],
    ["Contact", "/contact"],
  ];

  useSeo({
    title: `Contact Shahan Ali | Web, Bots & Shopify`,
    description: `Contact Shahan Ali (PROBOY) about web apps, WhatsApp bots, Shopify stores or AI tools. Use the form, email or WhatsApp.`,
    path: "/contact",
    jsonLd: [
      breadcrumbLd(trail),
      personLd(),
      {
        "@context": "https://schema.org",
        "@type": "ContactPage",
        name: `Contact ${content.name} (${content.brand})`,
        url: `${site}/contact`,
        mainEntity: { "@id": `${site}/#person` },
      },
    ],
  });

  return (
    <article className="sr-page gutter mx-auto max-w-[1440px]">
      <Crumbs items={trail} />

      <header className="sr-reveal max-w-4xl">
        <p className="sr-kicker">Contact &amp; Inquiries</p>
        <h1 className="sr-page-title mt-4 text-bone">START A CONVERSATION</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-bone/80">
          Tell {content.name} ({content.brand}) about your web app, WhatsApp bot, Shopify store or AI automation. Use the form, email or
          WhatsApp — whichever is easiest. {info.availability}.
        </p>
      </header>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section aria-labelledby="contact-form-heading" className="sr-card p-6 sm:p-8">
          <h2 id="contact-form-heading" className="font-display text-3xl tracking-wide text-bone">
            Send an inquiry
          </h2>
          <div className="mt-6">
            <ContactForm />
          </div>
        </section>

        <aside className="space-y-6">
          <div className="sr-card p-6">
            <h2 className={sideHeading}>Direct Contact Details</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href={`mailto:${content.email}`} className="flex items-center gap-3 text-bone transition hover:text-crimson-2">
                  <Icon name="mail" className="h-4 w-4 text-crimson-2" /> {content.email}
                </a>
              </li>
              <li>
                <a href={`tel:${info.phoneTel}`} className="flex items-center gap-3 text-bone transition hover:text-crimson-2">
                  <Icon name="send" className="h-4 w-4 text-crimson-2" /> {info.phone}
                </a>
              </li>
              <li>
                <a href={info.whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-bone transition hover:text-crimson-2">
                  <Icon name="whatsapp" className="h-4 w-4 text-crimson-2" /> WhatsApp direct
                </a>
              </li>
              <li className="flex items-center gap-3 text-mist">
                <Icon name="pin" className="h-4 w-4 text-crimson-2" /> {content.location}
              </li>
            </ul>
          </div>

          <div className="sr-card p-6">
            <h2 className={sideHeading}>Official profiles</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {info.socials
                .filter((social) => social.url)
                .map((social) => (
                  <a
                    key={social.id}
                    href={social.url}
                    target={social.url.startsWith("http") ? "_blank" : undefined}
                    rel={social.url.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="sr-chip transition hover:text-bone"
                  >
                    {social.label}
                  </a>
                ))}
            </div>
          </div>

          <div className="sr-card p-6">
            <h2 className={sideHeading}>Before you write</h2>
            <p className="mt-3 text-sm leading-relaxed text-bone/75">
              Sharing the goal, timeline and any existing site or repository helps a faster, more accurate reply. You can also review{" "}
              <a href="/services" onClick={onLink} className="text-crimson-2 underline underline-offset-4">
                services
              </a>{" "}
              and{" "}
              <a href="/projects" onClick={onLink} className="text-crimson-2 underline underline-offset-4">
                real projects
              </a>{" "}
              first.
            </p>
          </div>
        </aside>
      </div>
    </article>
  );
}
