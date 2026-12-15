// Sessions come from content/scripts/*.md via `npm run content`.
import data from "./sessions.json";
import type { Lang } from "../i18n";

export type Step = { type: "line"; text: string } | { type: "pause"; seconds: number };

export type Session = {
  id: string;
  file: string;
  title: Record<Lang | "en", string>;
  category: string;
  format: string;
  targetMin: number;
  estMin: Record<Lang, number>;
  difficulty: string;
  status: string;
  statusByLang: Record<Lang, string>;
  version: string;
  body: Record<Lang, Step[]>;
};

const all = data as Session[];

// Publishing gate.
// - Store builds (the default): students only see "Published" sessions.
// - Pilot web build (`npm run build:pilot`, sets EXPO_PUBLIC_CONTENT_GATE=approved):
//   "Approved" sessions are shown too, for the invited pilot group.
// - While developing (__DEV__): everything is shown, with a "not reviewed" badge
//   on anything not yet approved, so review never blocks building.
const gate = process.env.EXPO_PUBLIC_CONTENT_GATE === "approved" ? "approved" : "published";

export function isPublished(s: Session, lang: Lang) {
  return s.statusByLang[lang] === "Published";
}

export function isReviewed(s: Session, lang: Lang) {
  const status = s.statusByLang[lang];
  return status === "Published" || status === "Approved";
}

export function isVisible(s: Session, lang: Lang) {
  if (__DEV__) return true;
  return gate === "approved" ? isReviewed(s, lang) : isPublished(s, lang);
}

export function listSessions(lang: Lang): Session[] {
  return all.filter((s) => isVisible(s, lang));
}

export function getSession(id: string): Session | undefined {
  return all.find((s) => s.id === id);
}

export function listAllIds(): string[] {
  return all.map((s) => s.id);
}
