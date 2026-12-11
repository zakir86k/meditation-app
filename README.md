# Meditation app (Kazakh + Russian)

A meditation and wellbeing app for university students in Kazakhstan.
Built with **Expo** (one codebase for iPhone, Android and web).

This repository is the **main copy** of both the app code and the session scripts.

## What's inside

| Folder | What it is |
| --- | --- |
| `content/scripts/` | One file per session (e.g. `STR-01_exam-anxiety.md`), Kazakh and Russian text, with `[pause 5s]` marks |
| `content/system/` | Style guide, session template, content map (all 30 planned sessions) |
| `content/review/` | Weekly review packets |
| `src/app/` | The app's screens (every file here is a screen) |
| `src/i18n/` | Button and menu text in Kazakh (`kk.json`) and Russian (`ru.json`) |
| `src/content/` | Code that loads sessions; `sessions.json` is **generated**, don't edit it |
| `scripts/build-content.ts` | Turns the script files into `sessions.json` |
| `docs/APP_NOTES.md` | Plain-language notes on how the app works and what's next |

## Run it on your computer

You need [Node.js](https://nodejs.org) (version 20 or newer).

```bash
npm install        # once, downloads the libraries
npm start          # starts the app; press "w" for web, or scan the QR code with Expo Go on your phone
```

## Change a session's text

1. Edit the file in `content/scripts/`.
2. Run `npm run content` (or just `npm start`, which does it for you).
3. Commit both the `.md` file and `src/content/sessions.json`.

## Publishing rule

A session reaches students only when its `status_kk` / `status_ru` is `Published`.
While developing, the app shows every session with a "not reviewed" badge, so review never blocks building.

## Useful commands

```bash
npm run content     # rebuild sessions.json from the scripts
npm run typecheck   # check the code for mistakes
npm run build:web   # build the web version into dist/
```
