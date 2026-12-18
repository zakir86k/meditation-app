/**
 * Voice bake-off: turns one session script into test clips, one per provider, voice and language.
 *
 * How it works (segment and stitch):
 *   1. Reads a script from content/scripts (STR-02 by default), Kazakh and Russian sections.
 *   2. Sends each spoken line to the provider on its own.
 *   3. Puts the exact [pause Ns] silences back in locally (a short gap between lines with no pause).
 *   4. Normalises loudness to -16 LUFS and writes one mono MP3 per provider, voice and language.
 *
 * Runs on your own computer only. It needs ffmpeg and API keys in a local .env file
 * (copy .env.example to .env). See "Voice bake-off" in README.md.
 *
 *   npm run voice-bakeoff -- --dry-run              # shows what would be sent and what it costs, calls nothing
 *   npm run voice-bakeoff                           # every provider that has keys, both languages
 *   npm run voice-bakeoff -- --provider yandex --lang kk
 *
 * ISSAI Voice has no public API. For it the tool writes the text blocks to paste into the
 * ISSAI studio, and stitches the clips once you have saved them into the folder it names.
 *
 * Every line the providers return is cached, so running again only pays for new or changed lines.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import matter from "gray-matter";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

type Lang = "kk" | "ru";
type ProviderName = "elevenlabs" | "yandex" | "azure" | "issai" | "dummy";

const root = path.resolve(__dirname, "..");
const SAMPLE_RATE = 44100; // final clips: mono, 44.1 kHz
const TARGET_LUFS = -16;
const LINE_GAP_S = Number(process.env.BAKEOFF_LINE_GAP_S || 0.6); // between lines that have no [pause]
const LEAD_IN_S = 0.5; // silence before the first word
const TOLERANCE = 0.15; // clip length should be within ±15% of the script's estimate

type Voice = {
  /** Short name used in file names, e.g. "zhanar" or "female". */
  key: string;
  /** Provider's voice id or name. */
  id: string;
  /** Speaking speed. 1 = provider default. Lower is slower. */
  speed?: number;
  /** Yandex only: voice role such as "friendly", "good", "neutral", "whisper". */
  role?: string;
};

// Voices from the test plan. ElevenLabs voices are picked by Zakir in the Voice Library;
// put their ids in .env. The same two voices are used for both languages.
const VOICES: Record<Exclude<ProviderName, "dummy">, Record<Lang, Voice[]>> = {
  elevenlabs: {
    kk: elevenVoices(),
    ru: elevenVoices(),
  },
  yandex: {
    kk: [
      { key: "zhanar", id: "zhanar", role: "friendly", speed: 0.9 },
      { key: "madi", id: "madi", speed: 0.9 },
    ],
    ru: [
      { key: "marina", id: "marina", role: "whisper", speed: 0.9 },
      { key: "alexander", id: "alexander", role: "good", speed: 0.9 },
    ],
  },
  azure: {
    kk: [
      { key: "aigul", id: "kk-KZ-AigulNeural", speed: 0.9 },
      { key: "daulet", id: "kk-KZ-DauletNeural", speed: 0.9 },
    ],
    ru: [
      { key: "svetlana", id: "ru-RU-SvetlanaNeural", speed: 0.9 },
      { key: "dariya", id: "ru-RU-DariyaNeural", speed: 0.9 },
    ],
  },
  issai: {
    kk: [
      { key: "aigerim", id: "Aigerim" },
      { key: "nurlan", id: "Nurlan" },
    ],
    ru: [
      { key: "aigerim", id: "Aigerim" },
      { key: "nurlan", id: "Nurlan" },
    ],
  },
};

function elevenVoices(): Voice[] {
  const out: Voice[] = [];
  const speed = Number(process.env.ELEVENLABS_SPEED || 0.9);
  if (process.env.ELEVENLABS_VOICE_ID_FEMALE) out.push({ key: "female", id: process.env.ELEVENLABS_VOICE_ID_FEMALE, speed });
  if (process.env.ELEVENLABS_VOICE_ID_MALE) out.push({ key: "male", id: process.env.ELEVENLABS_VOICE_ID_MALE, speed });
  return out;
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

type Options = {
  script: string;
  providers: ProviderName[] | null; // null = every provider that has keys
  langs: Lang[];
  voices: string[] | null;
  dryRun: boolean;
  outDir: string;
};

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    script: "STR-02",
    providers: null,
    langs: ["kk", "ru"],
    voices: null,
    dryRun: false,
    outDir: path.join(root, "voice-bakeoff-output"),
  };
  const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--script") opts.script = next();
    else if (a === "--provider" || a === "--providers") opts.providers = list(next()) as ProviderName[];
    else if (a === "--lang" || a === "--langs") opts.langs = list(next()) as Lang[];
    else if (a === "--voice" || a === "--voices") opts.voices = list(next());
    else if (a === "--out") opts.outDir = path.resolve(next());
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--help" || a === "-h") {
      console.log(fs.readFileSync(__filename, "utf8").split("*/")[0]);
      process.exit(0);
    } else throw new Error(`Unknown option: ${a} (try --help)`);
  }
  const known: ProviderName[] = ["elevenlabs", "yandex", "azure", "issai", "dummy"];
  for (const p of opts.providers ?? []) if (!known.includes(p)) throw new Error(`Unknown provider "${p}". Use: ${known.join(", ")}`);
  for (const l of opts.langs) if (l !== "kk" && l !== "ru") throw new Error(`Unknown language "${l}". Use kk or ru.`);
  return opts;
}

// ---------------------------------------------------------------------------
// Reading the script
// ---------------------------------------------------------------------------

type Step = { type: "line"; text: string } | { type: "pause"; seconds: number };
type Script = { id: string; file: string; steps: Record<Lang, Step[]>; estMin: Record<Lang, number> };

export function parseSteps(body: string, heading: string): Step[] {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) return [];
  const steps: Step[] = [];
  for (const raw of lines.slice(start + 1)) {
    if (raw.startsWith("## ")) break;
    const line = raw.trim();
    if (!line) continue;
    const pause = line.match(/^\[pause\s+(\d+(?:\.\d+)?)\s*s\]$/i);
    if (pause) steps.push({ type: "pause", seconds: Number(pause[1]) });
    else steps.push({ type: "line", text: line });
  }
  return steps;
}

function loadScript(id: string): Script {
  const dir = path.join(root, "content", "scripts");
  const file = fs.readdirSync(dir).find((f) => f.startsWith(`${id}_`) && f.endsWith(".md"));
  if (!file) throw new Error(`No script found for ${id} in content/scripts`);
  const { data, content } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
  const steps = { kk: parseSteps(content, "Қазақша"), ru: parseSteps(content, "Русский") };
  if (!steps.kk.length || !steps.ru.length) throw new Error(`${file}: missing "## Қазақша" or "## Русский" section`);
  return { id, file, steps, estMin: { kk: Number(data.est_min_kk ?? 0), ru: Number(data.est_min_ru ?? 0) } };
}

/**
 * The plan for one clip: what to say and how much silence follows each piece.
 * API providers get one unit per line. ISSAI gets one unit per block between pauses,
 * because those blocks are pasted into its studio by hand.
 */
type Unit = { text: string; silenceAfter: number };

export function toUnits(steps: Step[], mode: "line" | "block"): Unit[] {
  const units: Unit[] = [];
  let block: string[] = [];
  const flush = (silence: number) => {
    if (!block.length) {
      // Two pauses in a row, or a pause before any speech: add it to the previous gap.
      if (units.length) units[units.length - 1].silenceAfter += silence;
      return;
    }
    if (mode === "block") units.push({ text: block.join(" "), silenceAfter: silence });
    else block.forEach((t, i) => units.push({ text: t, silenceAfter: i === block.length - 1 ? silence : LINE_GAP_S }));
    block = [];
  };
  for (const s of steps) {
    if (s.type === "line") block.push(s.text);
    else flush(s.seconds);
  }
  if (block.length) flush(LINE_GAP_S); // script ends without a pause
  return units;
}

// ---------------------------------------------------------------------------
// Providers. Each returns encoded audio that ffmpeg can read.
// ---------------------------------------------------------------------------

type Audio = { data: Buffer; ext: string; ffmpegInput?: string[] };
type Synth = (text: string, voice: Voice, lang: Lang) => Promise<Audio>;

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set in .env`);
  return v;
}

async function httpError(res: Response, who: string): Promise<never> {
  const body = await res.text().catch(() => "");
  throw new Error(`${who} returned HTTP ${res.status}: ${body.slice(0, 500)}`);
}

// ElevenLabs: https://elevenlabs.io/docs/api-reference/text-to-speech/convert
// Kazakh works only on the v3/v4 models. Set ELEVENLABS_MODEL to try another one.
const elevenlabs: Synth = async (text, voice, lang) => {
  const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": need("ELEVENLABS_API_KEY"), "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: model,
        language_code: lang,
        seed: 42, // same seed every time, so retakes sound alike
        voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: voice.speed ?? 1 },
      }),
    },
  );
  if (!res.ok) await httpError(res, "ElevenLabs");
  return { data: Buffer.from(await res.arrayBuffer()), ext: "mp3" };
};

// Yandex SpeechKit API v3 (REST): https://aistudio.yandex.ru/en/docs/speechkit/tts/api/tts-v3-rest
// Asks for raw 48 kHz 16-bit PCM; the answer is one JSON object per audio chunk.
const yandex: Synth = async (text, voice) => {
  const hints: Record<string, unknown>[] = [{ voice: voice.id }];
  if (voice.role) hints.push({ role: voice.role });
  if (voice.speed) hints.push({ speed: voice.speed });
  const headers: Record<string, string> = {
    Authorization: `Api-Key ${need("YANDEX_API_KEY")}`,
    "Content-Type": "application/json",
  };
  if (process.env.YANDEX_FOLDER_ID) headers["x-folder-id"] = process.env.YANDEX_FOLDER_ID;
  const res = await fetch("https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis", {
    method: "POST",
    headers,
    body: JSON.stringify({
      text,
      hints,
      outputAudioSpec: { rawAudio: { audioEncoding: "LINEAR16_PCM", sampleRateHertz: "48000" } },
      loudnessNormalizationType: "LUFS",
    }),
  });
  if (!res.ok) await httpError(res, "Yandex SpeechKit");
  const chunks = parseJsonStream(await res.text()).map((obj) => {
    const r = (obj.result ?? obj) as { audioChunk?: { data?: string } };
    if ((obj as { error?: unknown }).error) throw new Error(`Yandex SpeechKit error: ${JSON.stringify(obj.error)}`);
    return Buffer.from(r.audioChunk?.data ?? "", "base64");
  });
  const data = Buffer.concat(chunks);
  if (!data.length) throw new Error("Yandex SpeechKit returned no audio");
  return { data, ext: "pcm", ffmpegInput: ["-f", "s16le", "-ar", "48000", "-ac", "1"] };
};

/** Splits a body of concatenated JSON objects (newline-separated or not, or a JSON array). */
export function parseJsonStream(body: string): Record<string, any>[] {
  const trimmed = body.trim();
  if (trimmed.startsWith("[")) return JSON.parse(trimmed);
  const out: Record<string, any>[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < trimmed.length; i++) {
    const c = trimmed[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) out.push(JSON.parse(trimmed.slice(start, i + 1)));
    }
  }
  return out;
}

// Azure Speech (fallback): https://learn.microsoft.com/azure/ai-services/speech-service/rest-text-to-speech
const azure: Synth = async (text, voice, lang) => {
  const region = need("AZURE_SPEECH_REGION");
  const rate = `${Math.round(((voice.speed ?? 1) - 1) * 100)}%`;
  const xmlLang = lang === "kk" ? "kk-KZ" : "ru-RU";
  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}">` +
    `<voice name="${voice.id}"><prosody rate="${rate}">${escapeXml(text)}</prosody></voice></speak>`;
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": need("AZURE_SPEECH_KEY"),
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "riff-48khz-16bit-mono-pcm",
      "User-Agent": "voice-bakeoff",
    },
    body: ssml,
  });
  if (!res.ok) await httpError(res, "Azure Speech");
  return { data: Buffer.from(await res.arrayBuffer()), ext: "wav" };
};

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// Dummy: a quiet tone as long as the line would take to say. Checks ffmpeg and the
// pause timing without any account. Not part of the default run.
const dummy: Synth = async (text, _voice, lang) => {
  const wordsPerSecond = (lang === "kk" ? 85 : 100) / 60;
  const seconds = Math.max(0.5, text.split(/\s+/).length / wordsPerSecond);
  const data = ffmpeg(
    ["-f", "lavfi", "-i", `sine=frequency=220:duration=${seconds.toFixed(2)}:sample_rate=${SAMPLE_RATE}`, "-af", "volume=0.2", "-f", "wav", "pipe:1"],
  );
  return { data, ext: "wav" };
};

const SYNTHS: Record<Exclude<ProviderName, "issai">, Synth> = { elevenlabs, yandex, azure, dummy };

function hasKeys(p: ProviderName): boolean {
  switch (p) {
    case "elevenlabs":
      return !!process.env.ELEVENLABS_API_KEY;
    case "yandex":
      return !!process.env.YANDEX_API_KEY;
    case "azure":
      return !!(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);
    case "issai":
      return true; // no key: works from files you save by hand
    case "dummy":
      return true;
  }
}

function voicesFor(p: ProviderName, lang: Lang): Voice[] {
  if (p === "dummy") return [{ key: "tone", id: "tone" }];
  return VOICES[p][lang];
}

// ---------------------------------------------------------------------------
// Audio helpers (ffmpeg)
// ---------------------------------------------------------------------------

function ffmpeg(args: string[], input?: Buffer): Buffer {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    input,
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (r.error) throw new Error(`Could not run ffmpeg. Is it installed? (${r.error.message})`);
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr.toString().slice(-800)}`);
  return r.stdout;
}

/** Decodes any audio to raw mono 16-bit PCM at SAMPLE_RATE. */
function toPcm(audio: Audio): Buffer {
  const inputArgs = audio.ffmpegInput ?? [];
  return ffmpeg([...inputArgs, "-i", "pipe:0", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "s16le", "pipe:1"], audio.data);
}

function silence(seconds: number): Buffer {
  return Buffer.alloc(Math.round(seconds * SAMPLE_RATE) * 2);
}

function wavHeader(dataBytes: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + dataBytes, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(SAMPLE_RATE, 24);
  h.writeUInt32LE(SAMPLE_RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(dataBytes, 40);
  return h;
}

/** Two-pass loudness normalisation to -16 LUFS, then mono MP3. */
function writeMp3(pcm: Buffer, outFile: string) {
  const wav = Buffer.concat([wavHeader(pcm.length), pcm]);
  const base = `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11`;
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", "pipe:0", "-af", `${base}:print_format=json`, "-f", "null", "-"], {
    input: wav,
    maxBuffer: 1024 * 1024 * 64,
  });
  const stderr = r.stderr?.toString() ?? "";
  const json = stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1);
  let filter = base;
  try {
    const m = JSON.parse(json);
    if (![m.input_i, m.input_tp, m.input_lra, m.input_thresh].every((v) => Number.isFinite(Number(v)))) throw new Error("silent");
    filter +=
      `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
      `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  } catch {
    // Fall back to one-pass normalisation.
  }
  ffmpeg(["-i", "pipe:0", "-af", filter, "-ar", String(SAMPLE_RATE), "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "128k", outFile], wav);
}

// ---------------------------------------------------------------------------
// Making one clip
// ---------------------------------------------------------------------------

type Result = { provider: string; lang: Lang; voice: string; file: string; seconds: number; targetSeconds: number; chars: number };

function hash(s: string): string {
  return crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
}

async function makeClip(script: Script, provider: ProviderName, lang: Lang, voice: Voice, opts: Options): Promise<Result | null> {
  const units = toUnits(script.steps[lang], provider === "issai" ? "block" : "line");
  const label = `${provider}-${voice.key}`;
  const workDir = path.join(opts.outDir, script.id, "work", provider, `${lang}-${voice.key}`);
  fs.mkdirSync(workDir, { recursive: true });
  const pcmParts: Buffer[] = [silence(LEAD_IN_S)];

  if (provider === "issai") {
    // Manual route: write the blocks to paste, and stitch whatever clips are saved.
    const list = units.map((u, i) => `${String(i + 1).padStart(2, "0")}  (then ${u.silenceAfter}s silence)\n${u.text}\n`).join("\n");
    fs.writeFileSync(path.join(workDir, "blocks-to-paste.txt"), `ISSAI Voice, voice ${voice.id}, ${lang.toUpperCase()}\n` +
      `Make one clip per block in the ISSAI studio and save it in this folder as 01.mp3, 02.mp3 ... (wav also works).\n\n${list}`);
    const missing: string[] = [];
    for (let i = 0; i < units.length; i++) {
      const n = String(i + 1).padStart(2, "0");
      const found = ["mp3", "wav", "m4a", "ogg"].map((e) => path.join(workDir, `${n}.${e}`)).find((f) => fs.existsSync(f));
      if (!found) {
        missing.push(n);
        continue;
      }
      pcmParts.push(toPcm({ data: fs.readFileSync(found), ext: path.extname(found).slice(1) }), silence(units[i].silenceAfter));
    }
    if (missing.length) {
      console.log(`  ${label} ${lang}: waiting for ${missing.length} of ${units.length} ISSAI clips. Paste the blocks from\n    ${path.relative(root, path.join(workDir, "blocks-to-paste.txt"))}`);
      return null;
    }
  } else {
    const synth = SYNTHS[provider];
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const n = String(i + 1).padStart(2, "0");
      const key = hash(JSON.stringify([u.text, voice, process.env.ELEVENLABS_MODEL ?? ""]));
      const cached = fs.readdirSync(workDir).find((f) => f.startsWith(`${n}-${key}.`));
      let audio: Audio;
      if (cached) {
        audio = { data: fs.readFileSync(path.join(workDir, cached)), ext: path.extname(cached).slice(1) };
        if (audio.ext === "pcm") audio.ffmpegInput = ["-f", "s16le", "-ar", "48000", "-ac", "1"];
      } else {
        if (process.stdout.isTTY) process.stdout.write(`\r\x1b[K  ${label} ${lang}: line ${i + 1}/${units.length}`);
        audio = await withRetry(() => synth(u.text, voice, lang));
        fs.writeFileSync(path.join(workDir, `${n}-${key}.${audio.ext}`), audio.data);
      }
      pcmParts.push(toPcm(audio), silence(u.silenceAfter));
    }
  }

  const pcm = Buffer.concat(pcmParts);
  const file = path.join(opts.outDir, script.id, `${script.id}_${lang}_${label}.mp3`);
  writeMp3(pcm, file);
  const seconds = pcm.length / 2 / SAMPLE_RATE;
  const chars = units.reduce((n, u) => n + u.text.length, 0);
  return { provider, lang, voice: voice.key, file, seconds, targetSeconds: script.estMin[lang] * 60, chars };
}

async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function loadEnv() {
  const envFile = path.join(root, ".env");
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
}

function fmt(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

async function main() {
  loadEnv();
  const opts = parseArgs(process.argv.slice(2));
  const script = loadScript(opts.script);
  const providers = opts.providers ?? (["elevenlabs", "yandex", "issai"] as ProviderName[]).filter(hasKeys);

  console.log(`Script ${script.file}`);
  for (const lang of opts.langs) {
    const units = toUnits(script.steps[lang], "line");
    const chars = units.reduce((n, u) => n + u.text.length, 0);
    const pauses = script.steps[lang].filter((s) => s.type === "pause").length;
    console.log(`  ${lang.toUpperCase()}: ${units.length} lines, ${pauses} pauses, ${chars} characters, estimate ${script.estMin[lang]} min`);
  }

  if (opts.dryRun) {
    console.log("\nDry run: nothing is sent. Would make:");
    for (const p of opts.providers ?? ["elevenlabs", "yandex", "issai", "azure"]) {
      for (const lang of opts.langs) {
        const vs = voicesFor(p as ProviderName, lang).filter((v) => !opts.voices || opts.voices.includes(v.key));
        const keys = hasKeys(p as ProviderName) ? "" : "  (no keys in .env, skipped in a real run)";
        console.log(`  ${p} ${lang}: ${vs.map((v) => v.key).join(", ") || "no voices set"}${keys}`);
      }
    }
    for (const lang of opts.langs) {
      console.log(`\n${lang.toUpperCase()} timeline (silence after each line):`);
      for (const u of toUnits(script.steps[lang], "line")) console.log(`  ${u.silenceAfter.toFixed(1).padStart(5)}s  ${u.text}`);
    }
    return;
  }

  if (!providers.length) {
    console.log("\nNo provider keys found. Copy .env.example to .env and fill in at least one provider (or use --provider dummy to test).");
    return;
  }

  const results: Result[] = [];
  const failures: string[] = [];
  for (const provider of providers) {
    if (!hasKeys(provider)) {
      failures.push(`${provider}: keys missing in .env`);
      continue;
    }
    for (const lang of opts.langs) {
      const voices = voicesFor(provider, lang).filter((v) => !opts.voices || opts.voices.includes(v.key));
      if (!voices.length) console.log(`  ${provider} ${lang}: no voices set (ElevenLabs needs ELEVENLABS_VOICE_ID_FEMALE / _MALE)`);
      for (const voice of voices) {
        try {
          const r = await makeClip(script, provider, lang, voice, opts);
          if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
          if (r) {
            results.push(r);
            console.log(`  ✓ ${path.relative(root, r.file)}  ${fmt(r.seconds)}`);
          }
        } catch (e) {
          if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
          failures.push(`${provider}-${voice.key} ${lang}: ${(e as Error).message}`);
          console.log(`  ✗ ${provider}-${voice.key} ${lang}: ${(e as Error).message}`);
        }
      }
    }
  }

  if (results.length) {
    const rows = [["file", "provider", "voice", "lang", "seconds", "target_seconds", "within_15pct", "characters"].join(",")];
    console.log("\nLength check (target = script estimate, ±15%):");
    for (const r of results) {
      const ok = r.targetSeconds ? Math.abs(r.seconds - r.targetSeconds) / r.targetSeconds <= TOLERANCE : true;
      console.log(`  ${ok ? "ok  " : "SLOW/FAST"} ${path.basename(r.file)}  ${fmt(r.seconds)} vs ${fmt(r.targetSeconds)}`);
      rows.push([path.basename(r.file), r.provider, r.voice, r.lang, r.seconds.toFixed(1), r.targetSeconds.toFixed(0), ok ? "yes" : "no", r.chars].join(","));
    }
    // Keep rows from earlier runs for clips this run didn't remake.
    const summary = path.join(opts.outDir, script.id, "summary.csv");
    const made = new Set(results.map((r) => path.basename(r.file)));
    if (fs.existsSync(summary)) {
      for (const line of fs.readFileSync(summary, "utf8").split("\n").slice(1)) {
        if (line && !made.has(line.split(",")[0])) rows.push(line);
      }
    }
    fs.writeFileSync(summary, rows.join("\n") + "\n");
    console.log(`\nClips and summary.csv are in ${path.relative(root, path.dirname(summary))}/ (not committed; upload to Drive 04_Audio/00_Bake-off).`);
  }
  if (failures.length) {
    console.log("\nProblems:");
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error((e as Error).message);
    process.exit(1);
  });
}
