# App notes (foundation, 11 Dec 2026)

## What exists now
- **Expo app** (SDK 58, Expo Router). Runs on iPhone, Android and web from one codebase.
- **Two languages.** Kazakh and Russian. On first launch the app picks Russian if the phone is set to Russian, otherwise Kazakh. The student can switch on any screen, and the choice is remembered.
- **Home screen.** List of sessions with title and length, plus a short "not a replacement for medical help" note.
- **Session screen.** Shows the script text with the pauses marked. No audio yet.
- **Content pipeline.** Scripts live in `content/scripts/*.md`. `npm run content` turns them into `src/content/sessions.json`, which the app reads. No database, no accounts.
- **Publishing gate.** Students only see sessions marked `Published` for their language. In development, everything shows with a "not reviewed" badge.

## How content flows
1. Write or edit a script in `content/scripts/` (format: `content/system/session-template.md`).
2. `npm run content` checks that each file has an id and both language sections.
3. After language review, set `status_kk` / `status_ru` to `Published`.

## Decisions made (easy to change)
- Default language when the phone is neither kk nor ru: **Kazakh**.
- UI text in `src/i18n/*.json` was drafted by Claude and needs Zakir's language check.
- Colours are calm placeholders in `src/theme.ts`.

## Not yet done (next steps)
1. Audio player (waits for the voice decision, workstream D). Plan: audio files in cloud storage, link per session and language.
2. Category grouping and programmes (e.g. "7 Days of Stress Management").
3. Proper app icon, name and splash screen.
4. Publish the web version for the pilot (e.g. EAS Hosting), then test builds on phones with EAS Build.
5. Privacy note and simple, anonymous usage counts (no accounts in the pilot).
