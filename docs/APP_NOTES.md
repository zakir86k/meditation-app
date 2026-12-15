# App notes (foundation 11 Dec 2026, pilot player 13 Dec 2026)

## What exists now
- **Expo app** (SDK 58, Expo Router). Runs on iPhone, Android and web from one codebase.
- **Two languages.** Kazakh and Russian. On first launch the app picks Russian if the phone is set to Russian, otherwise Kazakh. The student can switch on any screen, and the choice is remembered.
- **Home screen.** List of sessions with title and length, plus a short "not a replacement for medical help" note.
- **Session screen (text player, 13 Dec 2026).** Start / pause / back / next, a progress bar and a clock. Each line stays on screen about as long as it takes to say it (Kazakh 85 words/min, Russian 100, sleep sessions 15% slower), and each `[pause Ns]` counts down in silence. "Full text" shows the whole script with the current step highlighted. The screen stays on while playing. No audio yet.
- **Content pipeline.** Scripts live in `content/scripts/*.md`. `npm run content` turns them into `src/content/sessions.json`, which the app reads. No database, no accounts.
- **Publishing gate.** Store builds show only sessions marked `Published` for their language. The pilot web build (`npm run build:pilot`) also shows `Approved` sessions. In development, everything shows, with a "not reviewed" badge on anything not yet approved.

## Pilot web player
- Build: `npm run build:pilot` writes a static site to `dist-pilot/` (one page per session, no server, no accounts).
- Try it locally: `npm run serve:pilot`, then open the address it prints.
- Hosting (Zakir chose GitHub Pages, 14 Dec 2026): `.github/workflows/pilot-pages.yml` rebuilds and publishes on every push to main, at https://zakir86k.github.io/meditation-app/. One-time setup: repo Settings > Pages > Source: GitHub Actions. Pages on a private repo needs a paid GitHub plan; otherwise the repo must be public. The build sets `EXPO_BASE_URL=/meditation-app` (read in `app.config.js`).
- On web, pages are pre-rendered in Kazakh; the browser's language (or the student's last choice) is applied once the page has loaded.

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
4. Host the pilot web build (e.g. EAS Hosting) and share the link with the pilot group, then test builds on phones with EAS Build.
5. Privacy note and simple, anonymous usage counts (no accounts in the pilot).
