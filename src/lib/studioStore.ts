// Local-first content layer for the PROBOY studio.
//
// The static build has no authoring server, so owner edits are stored in this browser with
// version history. Public pages read the same store and only ever receive `public` projects.
// A configured deployment can additionally use the existing server admin (/api/admin/*) for
// server-verified sessions and GitHub-backed publishing. Nothing here is a secret or a server
// permission boundary: access to production authoring must be enforced server-side.
import { useSyncExternalStore } from "react";
import projectsDefault from "../data/projects.json";
import infoDefault from "../data/info.json";

export type Visibility = "public" | "private" | "draft" | "archived";

export type StudioProject = {
  slug: string;
  title: string;
  featured?: boolean;
  category: string;
  summary: string;
  description: string[];
  features: string[];
  technologies: string[];
  image: string;
  screenshots: string[];
  repo: string;
  demo: string;
  docs: string;
  creator: string;
  year: string;
  visibility: Visibility;
  order: number;
  updatedAt: string;
};

export type StudioContent = {
  name: string;
  brand: string;
  role: string;
  availability: string;
  heroDescription: string;
  intro: string;
  introEmphasis: string;
  about: string[];
  email: string;
  location: string;
  seoTitle: string;
  seoDescription: string;
};

export type StudioSection = "hero" | "explore" | "about" | "services" | "skills" | "projects" | "demos" | "certificates" | "qa" | "contact";
export const STUDIO_SECTIONS: { id: StudioSection; label: string }[] = [
  { id: "hero", label: "Hero / introduction" },
  { id: "explore", label: "Quick links" },
  { id: "about", label: "About" },
  { id: "services", label: "Services" },
  { id: "skills", label: "Skills" },
  { id: "projects", label: "Projects" },
  { id: "demos", label: "Demos" },
  { id: "certificates", label: "Credentials" },
  { id: "qa", label: "Questions / FAQ" },
  { id: "contact", label: "Contact" },
];

export type TextPatch = {
  text?: string;
  transform?: string;
  fontSize?: string;
  color?: string;
  fontWeight?: string;
  hidden?: boolean;
};

export type StudioSettings = {
  accent: string;
  background: string;
  motion: boolean;
  sections: Record<StudioSection, boolean>;
};

export type StudioState = {
  projects: StudioProject[];
  content: StudioContent;
  settings: StudioSettings;
  patches: Record<string, TextPatch>;
  revision: number;
  updatedAt: string;
};

export type StudioVersion = { id: string; label: string; at: number; state: Omit<StudioState, "revision"> };

const STATE_KEY = "pb_studio_state_v1";
const VERSIONS_KEY = "pb_studio_versions_v1";
const AUTH_KEY = "pb_studio_owner_v1";
const SESSION_KEY = "pb_studio_session_v1";
const ATTEMPTS_KEY = "pb_studio_attempts_v1";
const MAX_VERSIONS = 20;

const now = () => new Date().toISOString();
const clean = (value: unknown, max = 4000) =>
  typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const safeUrl = (value: unknown) => {
  const s = clean(value, 2_200_000);
  return !s || /^(https:\/\/|\/(?!\/)|mailto:)/i.test(s) || /^data:image\/(png|jpeg|webp|avif);base64,[a-z0-9+/=]+$/i.test(s) ? s : "";
};
const safeHex = (value: unknown, fallback: string) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;

function normalizeProject(input: Partial<StudioProject>, index: number): StudioProject {
  const title = clean(input.title, 160);
  const slug = (clean(input.slug, 120) || title).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const visibility: Visibility = ["public", "private", "draft", "archived"].includes(String(input.visibility))
    ? (input.visibility as Visibility)
    : "public";
  const strings = (v: unknown, max = 120, cap = 30) =>
    Array.isArray(v) ? v.map((x) => clean(x, max)).filter(Boolean).slice(0, cap) : [];
  return {
    slug,
    title,
    featured: Boolean(input.featured),
    category: clean(input.category, 80) || "Project",
    summary: clean(input.summary, 1200),
    description: strings(input.description, 3000, 20),
    features: strings(input.features, 500, 20),
    technologies: strings(input.technologies, 60, 20),
    image: safeUrl(input.image),
    screenshots: strings(input.screenshots, 600, 12),
    repo: safeUrl(input.repo),
    demo: safeUrl(input.demo),
    docs: safeUrl(input.docs),
    creator: clean(input.creator, 80) || "Shahan Ali",
    year: clean(input.year, 12),
    visibility,
    order: Number.isFinite(Number(input.order)) ? Number(input.order) : index,
    updatedAt: clean(input.updatedAt, 40) || now(),
  };
}

function initialProjects(): StudioProject[] {
  return (projectsDefault as Partial<StudioProject>[]).map((p, i) => normalizeProject({ ...p, visibility: "public", order: i }, i));
}

function initialContent(): StudioContent {
  const i = infoDefault as any;
  return {
    name: clean(i.name, 80) || "Shahan Ali",
    brand: clean(i.brand, 40) || "PROBOY",
    role: clean(i.role, 100) || "Full-Stack Developer",
    availability: clean(i.availability, 220),
    heroDescription: clean(i.heroDescription, 700),
    intro: clean(i.intro, 900),
    introEmphasis: clean(i.introEmphasis, 300),
    about: Array.isArray(i.about) ? i.about.map((p: unknown) => clean(p, 2000)).filter(Boolean) : [],
    email: clean(i.email, 160),
    location: clean(i.location, 160),
    seoTitle: clean(i.seo?.title, 160),
    seoDescription: clean(i.seo?.description, 320),
  };
}

function initialSettings(): StudioSettings {
  const sections = Object.fromEntries(STUDIO_SECTIONS.map((s) => [s.id, true])) as Record<StudioSection, boolean>;
  return { accent: "#ff3d5a", background: "#07070a", motion: true, sections };
}

function defaults(): StudioState {
  return {
    projects: initialProjects(),
    content: initialContent(),
    settings: initialSettings(),
    patches: {},
    revision: 1,
    updatedAt: now(),
  };
}

function sanitizeState(raw: any): StudioState {
  const base = defaults();
  if (!raw || typeof raw !== "object") return base;
  const projects = Array.isArray(raw.projects)
    ? raw.projects.map((p: Partial<StudioProject>, i: number) => normalizeProject(p, i)).filter((p: StudioProject) => p.slug && p.title)
    : base.projects;
  const content: StudioContent = { ...base.content };
  if (raw.content && typeof raw.content === "object") {
    for (const key of Object.keys(base.content) as (keyof StudioContent)[]) {
      if (key === "about") {
        if (Array.isArray(raw.content.about)) content.about = raw.content.about.map((p: unknown) => clean(p, 2000)).filter(Boolean).slice(0, 12);
      } else if (typeof raw.content[key] === "string") {
        (content as any)[key] = clean(raw.content[key], 1200);
      }
    }
  }
  const settings: StudioSettings = { ...base.settings };
  if (raw.settings && typeof raw.settings === "object") {
    settings.accent = safeHex(raw.settings.accent, base.settings.accent);
    settings.background = safeHex(raw.settings.background, base.settings.background);
    settings.motion = raw.settings.motion !== false;
    if (raw.settings.sections && typeof raw.settings.sections === "object") {
      for (const { id } of STUDIO_SECTIONS) settings.sections[id] = raw.settings.sections[id] !== false;
    }
  }
  const patches: Record<string, TextPatch> = {};
  if (raw.patches && typeof raw.patches === "object") {
    for (const [id, patch] of Object.entries(raw.patches).slice(0, 300)) {
      if (!/^[a-z0-9._-]{1,120}$/i.test(id) || !patch || typeof patch !== "object") continue;
      const p = patch as TextPatch;
      const out: TextPatch = {};
      if (typeof p.text === "string") out.text = clean(p.text, 4000);
      if (typeof p.transform === "string" && /^translate\(-?\d{1,3}px, -?\d{1,3}px\)$/.test(p.transform)) out.transform = p.transform;
      if (typeof p.fontSize === "string" && /^\d{1,3}px$/.test(p.fontSize)) out.fontSize = p.fontSize;
      if (typeof p.color === "string" && /^#[0-9a-f]{6}$/i.test(p.color)) out.color = p.color;
      if (typeof p.fontWeight === "string" && /^[1-9]00$/.test(p.fontWeight)) out.fontWeight = p.fontWeight;
      if (typeof p.hidden === "boolean") out.hidden = p.hidden;
      if (Object.keys(out).length) patches[id] = out;
    }
  }
  return { projects, content, settings, patches, revision: Number(raw.revision) || 1, updatedAt: clean(raw.updatedAt, 40) || now() };
}

function load(): StudioState {
  if (typeof window === "undefined") return defaults();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? sanitizeState(JSON.parse(raw)) : defaults();
  } catch {
    return defaults();
  }
}

let current: StudioState = load();
const listeners = new Set<() => void>();
const historyListeners = new Set<() => void>();
let past: StudioState[] = [];
let future: StudioState[] = [];
let historySnapshot = { canUndo: false, canRedo: false, undo: 0, redo: 0 };
const emit = () => listeners.forEach((fn) => fn());
const emitHistory = () => {
  historySnapshot = { canUndo: past.length > 0, canRedo: future.length > 0, undo: past.length, redo: future.length };
  historyListeners.forEach((fn) => fn());
};

function persist(next: StudioState) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(next));
  } catch {
    /* storage can be unavailable in private mode; the session still works */
  }
}

function setState(next: StudioState, options: { remember?: boolean } = {}) {
  if (options.remember !== false) {
    past = [...past.slice(-29), current];
    future = [];
  }
  current = next;
  persist(current);
  applyStudioToDom();
  emit();
  emitHistory();
}

export const getStudio = () => current;
export const useStudio = () => useSyncExternalStore(
  (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
  () => current,
  () => current
);
export const useStudioHistory = () => useSyncExternalStore(
  (fn) => (historyListeners.add(fn), () => void historyListeners.delete(fn)),
  () => historySnapshot,
  () => historySnapshot
);

export function updateStudio(mutator: (draft: StudioState) => void, options: { remember?: boolean } = {}) {
  const draft = JSON.parse(JSON.stringify(current)) as StudioState;
  mutator(draft);
  draft.revision = current.revision + 1;
  draft.updatedAt = now();
  setState(draft, options);
}

export function undoStudio() {
  const previous = past.pop();
  if (!previous) return;
  future = [current, ...future].slice(0, 30);
  current = previous;
  persist(current);
  emit();
  emitHistory();
}
export function redoStudio() {
  const next = future.shift();
  if (!next) return;
  past = [...past, current].slice(-30);
  current = next;
  persist(current);
  applyStudioToDom();
  emit();
  emitHistory();
}

export function resetStudio() {
  updateStudio((draft) => {
    const base = defaults();
    draft.projects = base.projects;
    draft.content = base.content;
    draft.settings = base.settings;
    draft.patches = {};
  });
}

/* --------------------------------- projects -------------------------------- */

export function saveProject(input: Partial<StudioProject>, originalSlug?: string) {
  updateStudio((draft) => {
    const index = draft.projects.findIndex((p) => p.slug === (originalSlug || input.slug));
    const project = normalizeProject({ ...input, updatedAt: now() }, index >= 0 ? index : draft.projects.length);
    if (!project.title) throw new Error("Project title is required.");
    if (!project.slug) throw new Error("Add a title so a project slug can be generated.");
    if (draft.projects.some((p, i) => p.slug === project.slug && i !== index)) throw new Error("That slug is already used.");
    if (index >= 0) draft.projects[index] = project;
    else draft.projects.push(project);
    draft.projects = draft.projects.map((p, i) => ({ ...p, order: i }));
  });
}

export function setProjectVisibility(slug: string, visibility: Visibility) {
  updateStudio((draft) => {
    const p = draft.projects.find((x) => x.slug === slug);
    if (p) {
      p.visibility = visibility;
      p.updatedAt = now();
    }
  });
}

export function archiveProject(slug: string) {
  setProjectVisibility(slug, "archived");
}

export function restoreProject(slug: string) {
  setProjectVisibility(slug, "draft");
}

export function deleteProject(slug: string) {
  updateStudio((draft) => {
    draft.projects = draft.projects.filter((p) => p.slug !== slug).map((p, i) => ({ ...p, order: i }));
  });
}

export function duplicateProject(slug: string) {
  updateStudio((draft) => {
    const index = draft.projects.findIndex((p) => p.slug === slug);
    if (index < 0) return;
    const source = draft.projects[index];
    let candidate = `${source.slug}-copy`;
    let n = 2;
    while (draft.projects.some((p) => p.slug === candidate)) candidate = `${source.slug}-copy-${n++}`;
    const copy: StudioProject = { ...source, slug: candidate, title: `${source.title} (copy)`, visibility: "draft", featured: false, order: index + 1, updatedAt: now() };
    draft.projects.splice(index + 1, 0, copy);
    draft.projects = draft.projects.map((p, i) => ({ ...p, order: i }));
  });
}

export function moveProject(slug: string, direction: -1 | 1) {
  updateStudio((draft) => {
    const index = draft.projects.findIndex((p) => p.slug === slug);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= draft.projects.length) return;
    [draft.projects[index], draft.projects[target]] = [draft.projects[target], draft.projects[index]];
    draft.projects = draft.projects.map((p, i) => ({ ...p, order: i }));
  });
}

export function toggleFeatured(slug: string) {
  updateStudio((draft) => {
    const p = draft.projects.find((x) => x.slug === slug);
    if (p) p.featured = !p.featured;
  });
}

export const publicProjects = () =>
  current.projects.filter((p) => p.visibility === "public").sort((a, b) => a.order - b.order);
export const usePublicProjects = () => {
  useStudio();
  return publicProjects();
};
export function getPublicProject(slug: string) {
  return publicProjects().find((p) => p.slug === slug);
}

/* ---------------------------------- content -------------------------------- */

export function updateContent(partial: Partial<StudioContent>) {
  updateStudio((draft) => {
    for (const key of Object.keys(partial) as (keyof StudioContent)[]) {
      if (key === "about") {
        if (Array.isArray(partial.about)) draft.content.about = partial.about.map((p) => clean(p, 2000)).filter(Boolean).slice(0, 12);
      } else {
        const value = clean(partial[key], key === "seoDescription" ? 320 : 1200);
        if (key === "email" && value && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(value)) continue;
        (draft.content as any)[key] = value;
      }
    }
  });
}

export function updateSettings(partial: Partial<StudioSettings>) {
  updateStudio((draft) => {
    if (typeof partial.accent === "string") draft.settings.accent = safeHex(partial.accent, draft.settings.accent);
    if (typeof partial.background === "string") draft.settings.background = safeHex(partial.background, draft.settings.background);
    if (typeof partial.motion === "boolean") draft.settings.motion = partial.motion;
    if (partial.sections) {
      for (const { id } of STUDIO_SECTIONS) {
        if (typeof partial.sections[id] === "boolean") draft.settings.sections[id] = partial.sections[id];
      }
    }
  });
  applyStudioToDom();
}

export function useContent(): StudioContent {
  useStudio();
  return current.content;
}

/* ---------------------------------- patches -------------------------------- */

export function setPatch(id: string, patch: TextPatch) {
  if (!/^[a-z0-9._-]{1,120}$/i.test(id)) return;
  updateStudio((draft) => {
    draft.patches[id] = { ...draft.patches[id], ...patch };
  });
  applyStudioPatches();
}
export function clearPatch(id: string) {
  updateStudio((draft) => { delete draft.patches[id]; });
  applyStudioPatches();
}
export function setPatches(patches: Record<string, TextPatch>) {
  updateStudio((draft) => { draft.patches = patches; });
  applyStudioPatches();
}

/** Apply saved text patches to the current document (idempotent; used after route changes). */
export function applyStudioPatches(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>("[data-edit]").forEach((el) => {
    const id = el.dataset.edit || "";
    const patch = current.patches[id];
    if (!patch) return;
    if (typeof patch.text === "string") el.textContent = patch.text;
    if (patch.transform) el.style.transform = patch.transform;
    if (patch.fontSize) el.style.fontSize = patch.fontSize;
    if (patch.color) el.style.color = patch.color;
    if (patch.fontWeight) el.style.fontWeight = patch.fontWeight;
    el.style.display = patch.hidden ? "none" : "";
  });
}

/** Apply public theme + section visibility. Admin preview can opt out with data-studio-preview. */
export function applyStudioToDom() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--color-crimson-2", current.settings.accent);
  root.style.setProperty("--pb-studio-accent", current.settings.accent);
  root.style.setProperty("--pb-studio-bg", current.settings.background);
  document.body.dataset.studioMotion = current.settings.motion ? "on" : "off";
  let style = document.getElementById("pb-studio-sections") as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = "pb-studio-sections";
    document.head.appendChild(style);
  }
  const hidden = STUDIO_SECTIONS.filter((s) => !current.settings.sections[s.id]);
  style.textContent = hidden
    .map((s) => `body:not([data-studio-preview="1"]) #${s.id}{display:none!important}body:not([data-studio-preview="1"]) a[href="/#${s.id}"]{display:none!important}`)
    .join("");
  applyStudioPatches();
}

/* --------------------------------- versions -------------------------------- */

function readVersions(): StudioVersion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(VERSIONS_KEY);
    return Array.isArray(JSON.parse(raw || "[]")) ? JSON.parse(raw || "[]") : [];
  } catch {
    return [];
  }
}
export function getVersions(): StudioVersion[] {
  return readVersions();
}
export function saveVersion(label = "Manual save") {
  const versions = readVersions();
  const entry: StudioVersion = {
    id: `v-${Date.now()}`,
    label: clean(label, 80) || "Manual save",
    at: Date.now(),
    state: JSON.parse(JSON.stringify({ ...current, revision: undefined })),
  };
  const next = [entry, ...versions].slice(0, MAX_VERSIONS);
  try { localStorage.setItem(VERSIONS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return entry;
}
export function restoreVersion(id: string) {
  const version = readVersions().find((v) => v.id === id);
  if (!version) return false;
  const restored = sanitizeState(version.state);
  restored.revision = current.revision + 1;
  restored.updatedAt = now();
  setState(restored);
  applyStudioToDom();
  return true;
}
export function deleteVersion(id: string) {
  const next = readVersions().filter((v) => v.id !== id);
  try { localStorage.setItem(VERSIONS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

/* ---------------------------------- export --------------------------------- */

export function exportStudio() {
  const data = {
    exportedAt: now(),
    note: "PROBOY studio content export. Commit projects/info fields to repository data after owner review.",
    projects: current.projects,
    content: current.content,
    settings: current.settings,
    patches: current.patches,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `proboy-studio-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ----------------------------------- auth ---------------------------------- */

type AuthRecord = { username: string; salt: string; hash: string; iterations: number; createdAt: number };

const toB64 = (bytes: ArrayBuffer | Uint8Array) => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

async function derive(passphrase: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, material, 256));
}

function readAuth(): AuthRecord | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.username === "string" && typeof parsed.hash === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export const ownerExists = () => Boolean(readAuth());

export async function createOwner(username: string, passphrase: string) {
  if (!crypto?.subtle) throw new Error("Web Crypto is unavailable in this browser.");
  if (!/^[a-z0-9._-]{3,40}$/i.test(username.trim())) throw new Error("Use 3–40 letters, numbers, dots, dashes or underscores.");
  if (passphrase.length < 10) throw new Error("Use a passphrase of at least 10 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 210_000;
  const hash = await derive(passphrase, salt, iterations);
  localStorage.setItem(AUTH_KEY, JSON.stringify({ username: username.trim(), salt: toB64(salt), hash: toB64(hash), iterations, createdAt: Date.now() }));
  startSession(username.trim());
}

function attempts(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((t: number) => Date.now() - t < 15 * 60_000) : [];
  } catch {
    return [];
  }
}

export function attemptsRemaining() {
  return Math.max(0, 5 - attempts().length);
}

export async function loginOwner(username: string, passphrase: string) {
  const auth = readAuth();
  if (!auth) throw new Error("No owner account exists yet. Complete the setup first.");
  if (attempts().length >= 5) throw new Error("Too many attempts. Wait 15 minutes before trying again.");
  const hash = await derive(passphrase, fromB64(auth.salt), auth.iterations);
  const actual = toB64(hash);
  const match = actual.length === auth.hash.length && [...actual].every((c, i) => c === auth.hash[i]);
  if (username.trim().toLowerCase() !== auth.username.toLowerCase() || !match) {
    const next = [...attempts(), Date.now()];
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    throw new Error(`Incorrect username or passphrase. ${Math.max(0, 5 - next.length)} attempt${5 - next.length === 1 ? "" : "s"} remaining.`);
  }
  localStorage.removeItem(ATTEMPTS_KEY);
  startSession(auth.username);
}

function startSession(username: string) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ username, token: crypto.randomUUID(), expiresAt: Date.now() + 8 * 3600_000 }));
}

export function sessionOwner(): string | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return session?.token && session.expiresAt > Date.now() ? String(session.username) : null;
  } catch {
    return null;
  }
}
export const isOwner = () => Boolean(sessionOwner());
export function logoutOwner() {
  sessionStorage.removeItem(SESSION_KEY);
}

export async function changeOwnerPassphrase(currentPass: string, nextPass: string) {
  const auth = readAuth();
  if (!auth) throw new Error("No owner account exists.");
  await loginOwner(auth.username, currentPass);
  if (nextPass.length < 10) throw new Error("Use a passphrase of at least 10 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 210_000;
  const hash = await derive(nextPass, salt, iterations);
  localStorage.setItem(AUTH_KEY, JSON.stringify({ ...auth, salt: toB64(salt), hash: toB64(hash), iterations }));
}
