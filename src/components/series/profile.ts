// View preferences. A preference only changes the order of home sections; nothing is hidden.
import { useSyncExternalStore } from "react";

export type ProfileId = "proboy" | "recruiter" | "client" | "developer";
export type SectionId = "about" | "services" | "skills" | "projects" | "demos" | "certificates" | "qa" | "contact";

export const viewerProfiles: {
  id: ProfileId;
  name: string;
  blurb: string;
  color: string;
  icon: string;
  order: SectionId[];
}[] = [
  {
    id: "proboy",
    name: "Full portfolio",
    blurb: "Every section, in the original order",
    color: "#e5132b",
    icon: "user",
    order: ["about", "services", "skills", "projects", "demos", "certificates", "qa", "contact"],
  },
  {
    id: "recruiter",
    name: "Recruiter",
    blurb: "Skills, credentials & projects first",
    color: "#4cc9ff",
    icon: "briefcase",
    order: ["skills", "certificates", "projects", "about", "services", "demos", "qa", "contact"],
  },
  {
    id: "client",
    name: "Client",
    blurb: "Services, work & questions first",
    color: "#46e3a8",
    icon: "bag",
    order: ["services", "projects", "demos", "qa", "about", "skills", "certificates", "contact"],
  },
  {
    id: "developer",
    name: "Developer",
    blurb: "Projects, stack & demos first",
    color: "#ffb547",
    icon: "code",
    order: ["projects", "skills", "demos", "about", "services", "certificates", "qa", "contact"],
  },
];

const PROFILE_KEY = "pb-series-profile";
const GATE_KEY = "pb-series-gate";

const storage = {
  get(key: string) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      /* storage unavailable — the choice simply does not persist */
    }
  },
};

const isProfile = (value: string | null): value is ProfileId => viewerProfiles.some((p) => p.id === value);

let current: ProfileId = typeof window !== "undefined" && isProfile(storage.get(PROFILE_KEY)) ? (storage.get(PROFILE_KEY) as ProfileId) : "proboy";
// The previous movie-style "Who is watching?" gate interrupted visits and hid the professional
// introduction. The site now opens directly; the preferred section order is still remembered.
let gateOpen = false;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const getProfile = () => current;
export const getGate = () => gateOpen;

export function useProfile() {
  return useSyncExternalStore(subscribe, getProfile, () => "proboy" as ProfileId);
}

export function useGate() {
  return useSyncExternalStore(subscribe, getGate, () => false);
}

export function setProfile(id: ProfileId) {
  current = id;
  storage.set(PROFILE_KEY, id);
  emit();
}

export function closeGate() {
  gateOpen = false;
  storage.set(GATE_KEY, "1");
  emit();
}
