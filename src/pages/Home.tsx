import { useState } from "react";
import { info, site, type Project } from "../lib/data";
import { botLd, certificateLd, faqLd, personLd, profilePageLd, useSeo, websiteLd } from "../lib/seo";
import { useContent, usePublicProjects } from "../lib/studioStore";
import { HomeHero } from "../components/home/HomeHero";
import {
  AboutSection,
  CertificatesSection,
  ChapterIndex,
  ContactSection,
  DemosSection,
  FriendsSection,
  ProBoyMdSection,
  ProjectsSection,
  QuestionsSection,
  ServicesSection,
  SkillsSection,
  WritingSection,
} from "../components/home/HomeSections";
import { IntroModal, ProjectModal } from "../components/series/Modals";
import "./home.css";

/**
 * The home page is a single editorial portfolio page. Every section is rendered up front;
 * the masthead links scroll to in-page anchors. Dedicated routes stay canonical and in the
 * sitemap, and each section links to its full page.
 */
export default function Home() {
  const content = useContent();
  const publicProjects = usePublicProjects();
  const [intro, setIntro] = useState(false);
  const [project, setProject] = useState<Project | null>(null);

  useSeo({
    title: content.seoTitle || info.seo.title,
    description: content.seoDescription || info.seo.description,
    path: "/",
    ogType: "profile",
    jsonLd: [
      profilePageLd({
        path: "/",
        name: info.seo.title,
        description:
          "Official profile of Shahan Ali (PROBOY), a full-stack and frontend developer in Burewala, Punjab, Pakistan. It links his background, services, projects, credentials and contact routes.",
        speakable: ["#who-is-shahan-ali", "#qa"],
      }),
      personLd(),
      websiteLd(),
      botLd(),
      faqLd(info.faq, "/"),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Projects by ${content.name} (${content.brand})`,
        itemListElement: publicProjects.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.title,
          description: p.summary,
          url: `${site}/projects/${p.slug}`,
        })),
      },
      certificateLd(),
    ],
  });

  const botProject = publicProjects.find((item) => item.slug === "proboy-md");

  return (
    <div className="pf-home">
      <HomeHero onPlay={() => setIntro(true)} />
      <ChapterIndex />
      <AboutSection content={content} />
      <ServicesSection />
      <SkillsSection />
      <ProjectsSection list={publicProjects} onDetails={setProject} />
      <ProBoyMdSection project={botProject} />
      <DemosSection />
      <WritingSection />
      <FriendsSection />
      <CertificatesSection />
      <QuestionsSection />
      <ContactSection content={content} />

      {intro && <IntroModal onClose={() => setIntro(false)} />}
      {project && <ProjectModal project={project} onClose={() => setProject(null)} />}
    </div>
  );
}
