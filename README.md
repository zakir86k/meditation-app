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
| `scripts/voice-bakeoff.ts` | Makes voice test clips for the bake-off (runs on your computer) |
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

## Voice bake-off (on your computer)

`scripts/voice-bakeoff.ts` makes the test clips for the voice bake-off from STR-02, in Kazakh and Russian.
It sends each spoken line to the provider on its own, puts the exact `[pause Ns]` silences back in,
normalises loudness to -16 LUFS and writes one mono MP3 per provider, voice and language.
Run it on your own computer: the cloud workspace can't reach the voice providers.

**What you need once**

1. [Node.js](https://nodejs.org) 20 or newer, and `npm install` in this folder.
2. **ffmpeg**: on a Mac `brew install ffmpeg`; on Windows `winget install ffmpeg`. Check with `ffmpeg -version`.
3. Your keys: copy `.env.example` to `.env` and fill in the providers you have accounts for.
   `.env` is ignored by git, so it never gets committed. Don't paste keys into a chat.

| Provider | What goes in `.env` | Voices it makes |
| --- | --- | --- |
| ElevenLabs | `ELEVENLABS_API_KEY`, plus the ids of the two voices you picked: `ELEVENLABS_VOICE_ID_FEMALE`, `ELEVENLABS_VOICE_ID_MALE` | Same two voices in KK and RU (model `eleven_v3`; set `ELEVENLABS_MODEL=eleven_v4` to try v4) |
| Yandex SpeechKit | `YANDEX_API_KEY`, `YANDEX_FOLDER_ID` | KK zhanar (friendly), madi; RU marina (whisper), alexander (good) |
| ISSAI Voice | nothing (no API) | Aigerim, Nurlan, made by hand in the ISSAI studio (see below) |
| Azure (backup) | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | KK Aigul, Daulet; RU Svetlana, Dariya |

**Run it**

```bash
npm run voice-bakeoff -- --dry-run                    # shows the lines, pauses and voices; sends nothing
npm run voice-bakeoff -- --provider dummy             # test tones instead of voices: checks ffmpeg, costs nothing
npm run voice-bakeoff                                  # ElevenLabs, Yandex and ISSAI, whichever you have set up
npm run voice-bakeoff -- --provider yandex --lang kk  # one provider, one language
npm run voice-bakeoff -- --provider azure             # the backup, only when asked for by name
```

Other options: `--voice zhanar,madi` (only those voices), `--script STR-01` (another session).

Clips land in `voice-bakeoff-output/STR-02/`, for example `STR-02_kk_yandex-zhanar.mp3`, with a
`summary.csv` that gives each clip's length and whether it is within ±15% of the script's estimate.
That folder is ignored by git. Upload the clips to Drive `04_Audio/00_Bake-off/STR-02/`.

Each line the providers return is saved in `voice-bakeoff-output/STR-02/work/`, so running again only
pays for lines that are new or changed. Delete a line's file there to make it again.
Speeds and voices are at the top of `scripts/voice-bakeoff.ts` if a clip comes out too fast or too slow.

**ISSAI Voice (by hand)**

1. Run `npm run voice-bakeoff -- --provider issai`. It writes `blocks-to-paste.txt` for each voice and language,
   under `voice-bakeoff-output/STR-02/work/issai/<lang>-<voice>/`.
2. In the ISSAI studio, make one clip per numbered block and save it in that same folder as `01.mp3`, `02.mp3`, and so on.
3. Run the same command again. Once every block has a clip, it stitches them with the pauses.

## Publishing rule

A session reaches students only when its `status_kk` / `status_ru` is `Published`.
While developing, the app shows every session with a "not reviewed" badge, so review never blocks building.

## Useful commands

```bash
npm run content     # rebuild sessions.json from the scripts
npm run typecheck   # check the code for mistakes
npm run build:web   # build the web version into dist/
npm run voice-bakeoff -- --dry-run   # voice test clips (see "Voice bake-off")
```
