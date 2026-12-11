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

// Publishing gate: students only ever see "Published" sessions.
// While developing (__DEV__), everything is shown with a "not reviewed" badge,
// so review never blocks building.
export function isPublished(s: Session, lang: Lang) {
  return s.statusByLang[lang] === "Published";
}

export function listSessions(lang: Lang): Session[] {
  return __DEV__ ? all : all.filter((s) => isPublished(s, lang));
}

export function getSession(id: string): Session | undefined {
  return all.find((s) => s.id === id);
}
