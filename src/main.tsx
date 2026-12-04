import { StrictMode, useEffect, useRef, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { bootSiteConfig } from "./lib/siteConfig";
import { applyStudioToDom } from "./lib/studioStore";
import { shouldAutoIntro } from "./lib/intro";
import { initEffects } from "./lib/effects";
import { initEventTracking } from "./lib/collector";
import { normalizePath, preloadRoute } from "./routes/routeMap";
import { applyPreviewRobots } from "./lib/seo";
import { useLocation } from "./lib/router";

bootSiteConfig();
applyStudioToDom();
if (shouldAutoIntro(window.location.pathname)) document.body.dataset.intro = "open";
if (new URLSearchParams(window.location.search).has("studio-preview")) document.body.dataset.studioPreview = "1";
initEffects();
initEventTracking();
applyPreviewRobots();

type Route = { path: string; page: ReactElement };

function Root() {
  const location = useLocation();
  const [route, setRoute] = useState<Route | null>(null);
  const first = useRef(true);

  useEffect(() => {
    let active = true;
    const path = normalizePath(window.location.pathname);
    void preloadRoute(path).then((page) => {
      if (active) setRoute({ path, page });
    });
    return () => {
      active = false;
    };
  }, [location]);

  // A new route starts at the top, or at the linked section when the URL carries a hash.
  useEffect(() => {
    if (!route) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const hash = window.location.hash;
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target) target.scrollIntoView({ behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [route]);

  if (!route) return null;
  return (
    <StrictMode>
      <App path={route.path} page={route.page} />
    </StrictMode>
  );
}

createRoot(document.getElementById("root")!).render(<Root />);
