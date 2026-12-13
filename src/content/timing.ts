// How long each step lasts in the text player (before audio exists).
// Same assumptions as the script timing in the style guide:
// Russian ~100 words/min, Kazakh ~85 words/min, sleep sessions 15% slower.
import type { Lang } from "../i18n";
import type { Session, Step } from "./index";

const WORDS_PER_MIN: Record<Lang, number> = { kk: 85, ru: 100 };
const SLEEP_SLOWDOWN = 0.85;
// A short breath after each spoken line, so lines don't run into each other.
const LINE_GAP_MS = 1200;
const MIN_LINE_MS = 2500;

export function stepDurationMs(step: Step, lang: Lang, format: string): number {
  if (step.type === "pause") return step.seconds * 1000;
  const words = step.text.split(/\s+/).filter(Boolean).length;
  const wpm = WORDS_PER_MIN[lang] * (format === "sleep" ? SLEEP_SLOWDOWN : 1);
  return Math.max(MIN_LINE_MS, (words / wpm) * 60_000 + LINE_GAP_MS);
}

export function timeline(session: Session, lang: Lang): number[] {
  return session.body[lang].map((s) => stepDurationMs(s, lang, session.format));
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
