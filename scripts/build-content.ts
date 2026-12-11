/**
 * Turns the script files in content/scripts/*.md into one JSON file the app reads:
 * src/content/sessions.json
 *
 * Run it with:  npm run content
 * (It also runs automatically before `npm start`.)
 *
 * The .md files stay the main copy. Never edit sessions.json by hand.
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

type Step = { type: "line"; text: string } | { type: "pause"; seconds: number };

const root = path.resolve(__dirname, "..");
const scriptsDir = path.join(root, "content", "scripts");
const outFile = path.join(root, "src", "content", "sessions.json");

// Pulls the lines under one "## Heading" until the next "## " heading.
function section(body: string, heading: string): string[] {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    out.push(line);
  }
  return out;
}

function toSteps(lines: string[]): Step[] {
  const steps: Step[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const pause = line.match(/^\[pause\s+(\d+)\s*s\]$/i);
    if (pause) steps.push({ type: "pause", seconds: Number(pause[1]) });
    else steps.push({ type: "line", text: line });
  }
  return steps;
}

const files = fs
  .readdirSync(scriptsDir)
  .filter((f) => f.endsWith(".md"))
  .sort();

const sessions = files.map((file) => {
  const { data, content } = matter(fs.readFileSync(path.join(scriptsDir, file), "utf8"));
  const kk = toSteps(section(content, "Қазақша"));
  const ru = toSteps(section(content, "Русский"));
  if (!data.id) throw new Error(`${file}: missing "id" in front matter`);
  if (!kk.length || !ru.length) throw new Error(`${file}: missing "## Қазақша" or "## Русский" section`);
  return {
    id: String(data.id),
    file,
    title: { kk: data.title_kk, ru: data.title_ru, en: data.title_en },
    category: data.category ?? "",
    format: data.format ?? "",
    targetMin: Number(data.target_min ?? 0),
    estMin: { kk: Number(data.est_min_kk ?? 0), ru: Number(data.est_min_ru ?? 0) },
    difficulty: data.difficulty ?? "",
    status: data.status ?? "Draft",
    statusByLang: { kk: data.status_kk ?? data.status ?? "Draft", ru: data.status_ru ?? data.status ?? "Draft" },
    version: String(data.version ?? ""),
    body: { kk, ru },
  };
});

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(sessions, null, 2) + "\n");
console.log(`Built ${sessions.length} sessions -> ${path.relative(root, outFile)}`);
