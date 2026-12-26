// What Vera finds when it reads the designer's work. Shared by the browser and the server.
// Every fact points back to the item it came from (M1, M2…) and where in it (a page, the screen, a section).
import { guessTopic, TOPIC_KEYS, type TopicKey } from "./topics";

/* ---------- Step 1: reading one item ---------- */

/** One file, link or note, made ready for reading. Images are shrunk; PDFs become text plus a few page pictures. */
export type ReadableItem = {
  id: string; // material id
  alias: string; // M1, M2… in upload order
  type: "image" | "pdf" | "link" | "text";
  name: string;
  text?: string; // notes, PDF text (with "[Page n]" markers), or the page text of a link
  images?: { data: string; label: string }[]; // JPEG data URLs: the screen, or PDF pages
  imageUrls?: { url: string; label: string }[]; // pictures on a linked page
  url?: string;
};

/** A part of a screen: x, y, width and height as 0–1 of the screen, with a short name */
export type Focus = { x: number; y: number; w: number; h: number; label: string };

export type FactTopic = TopicKey | "role" | "team" | "tools" | "timeline" | "metric";
export const FACT_TOPICS: FactTopic[] = [...TOPIC_KEYS, "role", "team", "tools", "timeline", "metric"];

export type ItemFact = {
  topic: FactTopic;
  text: string; // the fact, in plain words, as the item says it
  where: string; // "page 3", "screen", "section: Research", "" if the whole item
  quote: string; // the item's own words, when it has text; "" for pictures
};

export type ItemNotes = {
  alias: string;
  id: string;
  name: string;
  type: ReadableItem["type"];
  summary: string; // what this item is, in one sentence
  kind: "screen" | "document" | "slides" | "web page" | "notes" | "chart" | "photo" | "other";
  facts: ItemFact[];
  screen: {
    shows: string;
    platform: "phone" | "tablet" | "desktop" | "web" | "none";
    focus?: Focus; // the most important part of the screen, for zoomed details
  };
  error?: string; // when the item couldn't be read
};

/* ---------- Step 2: putting it all together ---------- */

export type Source = { item: string; where: string }; // item = M1…

export type Finding = { id: string; topic: FactTopic; text: string; sources: Source[] };

export type Persona = {
  name: string;
  label: string; // "The Overthinker"
  about: string;
  quote: string; // only if the material has one, else ""
  goals: string[];
  frustrations: string[];
  sources: Source[];
};

export type Metric = { value: string; unit?: string; label: string; sources: Source[] }; // unit: what was counted ("interviews")

export type Competitor = { name: string; note: string; sources: Source[] };

export type Stage = { name: string; what: string; sources: Source[] };

export type Issue = {
  kind: "conflict" | "typo" | "duplicate" | "unclear";
  text: string; // what's wrong, in plain words
  fix: string; // what Vera suggests
  sources: Source[];
};

export type Gap = { topic: FactTopic; why: string; question: string };

export type Analysis = {
  projectId: string;
  status: "reading" | "thinking" | "done" | "error";
  items: ItemNotes[];
  summary: string;
  role: string;
  team: string;
  tools: string[];
  timeline: string;
  facts: Finding[];
  personas: Persona[];
  metrics: Metric[];
  competitors: Competitor[];
  process: Stage[];
  issues: Issue[];
  gaps: Gap[];
  offTopic?: string[]; // items (M5…) that are about a different project: nothing is taken from them
  practice?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type Findings = Omit<Analysis, "projectId" | "status" | "items" | "createdAt" | "updatedAt">;

/* ---------- Practice mode: simple rules instead of Claude ---------- */

const sentencesOf = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && s.length <= 400);

/** Practice reading: headings in notes become topics; other sentences are sorted by their words. */
export function practiceRead(item: ReadableItem): ItemNotes {
  const facts: ItemFact[] = [];
  const base = {
    alias: item.alias,
    id: item.id,
    name: item.name,
    type: item.type,
    screen: { shows: "", platform: "none" as const },
  };

  if (item.type === "image") {
    return {
      ...base,
      summary: `A screen from the project: “${item.name}”.`,
      kind: "screen",
      facts: [],
      screen: { shows: `The “${item.name}” screen`, platform: "phone" },
    };
  }

  const text = item.text ?? "";
  if (!text.trim()) {
    return {
      ...base,
      summary: item.type === "link" ? `A web page with no readable text: ${item.url}` : `An item with no readable text.`,
      kind: item.type === "link" ? "web page" : "other",
      facts: [],
    };
  }

  // Documents and web pages wrap sentences over several lines: join them back into paragraphs first.
  // A "[Page n]" marker, a "Heading:" line or a short title line starts a new paragraph.
  const isBreak = (l: string) => /^\[Page \d+\]$/.test(l) || /^[A-Za-z &]{2,30}:/.test(l) || (!/[.!?,;]$/.test(l) && l.split(/\s+/).length <= 4);
  const paragraphs: string[] = [];
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const last = paragraphs.length - 1;
    if (item.type !== "text" && last >= 0 && !isBreak(l) && !isBreak(paragraphs[last]) && !/[.!?]$/.test(paragraphs[last]))
      paragraphs[last] += ` ${l}`;
    else paragraphs.push(l);
  }

  // Walk the text: "[Page 3]" markers set the place, "Heading:" lines and short titles set the topic
  let where = "";
  let topic: FactTopic | null = null;
  for (const raw of paragraphs) {
    const line = raw.trim();
    if (!line) continue;
    const page = line.match(/^\[Page (\d+)\]$/);
    if (page) {
      where = `page ${page[1]}`;
      continue;
    }
    if (!/[.!?:]$/.test(line) && line.split(/\s+/).length <= 4) {
      const t = headingTopic(line);
      if (t) topic = t;
      continue;
    }
    // A line can hold several "Label: text" parts ("Team: 3 students. My role: research.")
    for (const sentence of sentencesOf(line).length ? sentencesOf(line) : [line]) {
      const heading = sentence.match(/^([A-Za-z &]{2,30}):\s*(.*)$/);
      let body = sentence;
      if (heading) {
        const t = headingTopic(heading[1]);
        if (t) {
          topic = t;
          body = heading[2];
          if (item.type === "text") where = `section: ${heading[1].trim()}`;
        }
      }
      body = body.trim();
      // Titles and labels aren't facts: keep full sentences only
      const words = body.split(/\s+/).length;
      if (words < 3 || (!/[.!?]$/.test(body) && words < 8)) continue;
      const t = heading && headingTopic(heading[1]) ? topic! : (topic ?? guessTopic(body));
      facts.push({ topic: t, text: body, where, quote: body });
    }
  }
  const kind = item.type === "text" ? "notes" : item.type === "pdf" ? "document" : "web page";
  return {
    ...base,
    summary:
      item.type === "text"
        ? "Your notes about the project."
        : item.type === "pdf"
          ? `A document: “${item.name}”.`
          : `A web page: ${item.url}`,
    kind,
    facts: facts.slice(0, 60),
  };
}

function headingTopic(word: string): FactTopic | null {
  const w = word.toLowerCase();
  if (/overview|about/.test(w)) return "overview";
  if (/problem|challenge/.test(w)) return "problem";
  if (/user|persona|audience/.test(w)) return "users";
  if (/competit|market/.test(w)) return "competitors";
  if (/research|discover/.test(w)) return "research";
  if (/process|design|ideat|prototyp/.test(w)) return "process";
  if (/decision/.test(w)) return "decisions";
  if (/test|validat/.test(w)) return "testing";
  if (/outcome|result|impact/.test(w)) return "outcome";
  if (/reflect|learn/.test(w)) return "reflection";
  if (/role/.test(w)) return "role";
  if (/team/.test(w)) return "team";
  if (/tool/.test(w)) return "tools";
  return null;
}

const METRIC = /(\d+(?:[.,]\d+)?\s?(?:%|percent\b|x\b)|\bSUS(?: score)?(?: of)? \d+(?:[.,]\d+)?|\b\d+ of \d+\b|\b\d+\s(?:interviews?|participants?|users?|students?|couples|people|testers?|respondents?)\b)/i;

/** Practice thinking: merge the facts, pull out numbers, spot repeats, and list what's missing. */
export function practiceAnalyze(items: ItemNotes[]): Findings {
  const facts: Finding[] = [];
  const seen = new Map<string, Finding>();
  const issues: Issue[] = [];
  for (const item of items) {
    for (const f of item.facts) {
      const key = f.text.toLowerCase().replace(/[^a-z0-9]/g, "");
      const source = { item: item.alias, where: f.where };
      const before = seen.get(key);
      if (before) {
        if (!before.sources.some((s) => s.item === item.alias)) {
          before.sources.push(source);
          if (!issues.some((i) => i.text.includes(f.text.slice(0, 40))))
            issues.push({
              kind: "duplicate",
              text: `The same line appears in ${before.sources.map((s) => s.item).join(" and ")}: “${f.text.slice(0, 90)}${f.text.length > 90 ? "…" : ""}”`,
              fix: "Vera uses it once in the case study.",
              sources: [...before.sources],
            });
        }
        continue;
      }
      const finding = { id: `F${facts.length + 1}`, topic: f.topic, text: f.text, sources: [source] };
      seen.set(key, finding);
      facts.push(finding);
    }
  }

  // Numbers: the number itself is the big value, the sentence it came from is the label
  const metrics: Metric[] = [];
  for (const f of facts) {
    const m = f.text.match(METRIC);
    if (!m || metrics.length >= 6) continue;
    const value = (m[1].match(/\d+ of \d+/) ?? m[1].match(/\d+(?:[.,]\d+)?\s?(?:%|x)?/))?.[0]?.trim() ?? m[1];
    if (!metrics.some((x) => x.value === value)) metrics.push({ value, label: f.text, sources: f.sources });
  }

  const has = (t: FactTopic) => facts.some((f) => f.topic === t);
  const ask: Partial<Record<FactTopic, [string, string]>> = {
    problem: ["Nothing says what wasn’t working before your design.", "What problem were people having before your design?"],
    research: ["There’s no research in your material yet.", "How did you learn about the people you designed for?"],
    process: ["The steps of your process aren’t described.", "Walk me through how you got from the first idea to the final design."],
    testing: ["Nothing shows how the design was tested.", "Did you test your design with anyone? What happened?"],
    outcome: ["The ending of the story is missing.", "What happened in the end: results, feedback, or what shipped?"],
    reflection: ["There’s no reflection yet.", "What would you do differently next time?"],
  };
  const gaps: Gap[] = (Object.keys(ask) as FactTopic[])
    .filter((t) => !has(t))
    .map((t) => ({ topic: t, why: ask[t]![0], question: ask[t]![1] }));

  const screens = items.filter((i) => i.type === "image").length;
  const docs = items.length - screens;
  return {
    summary:
      facts.length > 0
        ? `Vera read ${items.length} ${items.length === 1 ? "item" : "items"} and found ${facts.length} facts${screens ? `, plus ${screens} ${screens === 1 ? "screen" : "screens"}` : ""}.`
        : `Vera looked at ${screens} ${screens === 1 ? "screen" : "screens"}${docs ? ` and ${docs} other ${docs === 1 ? "item" : "items"}` : ""}, but found no text to build the story from yet.`,
    role: facts.find((f) => f.topic === "role")?.text ?? "",
    team: facts.find((f) => f.topic === "team")?.text ?? "",
    tools: facts
      .filter((f) => f.topic === "tools")
      .flatMap((f) => f.text.replace(/[.]$/, "").split(/,\s*|\sand\s/))
      .map((t) => t.trim())
      .filter((t) => t && t.length <= 30),
    timeline: facts.find((f) => f.topic === "timeline")?.text ?? "",
    facts,
    personas: [],
    metrics,
    competitors: [],
    process: [],
    issues,
    gaps,
    practice: true,
  };
}

/* ---------- Keeping every fact ---------- */

const STOP = new Set("a an the and or of to in on for with by at from as is are was were be been it its this that we i our my they their he she you your".split(" "));
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9%\s]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)));
/** How much two sentences say the same thing: shared words over the smaller one (0–1). */
function overlap(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
}

/**
 * The analyst sometimes merges too much and drops facts (lighter AI models especially).
 * Every fact a reader found that no combined fact covers yet is added back, with its own source,
 * so nothing from the designer's work gets lost on the way to the case study.
 */
export function completeFacts(a: Pick<Analysis, "facts" | "items"> & Partial<Pick<Analysis, "offTopic" | "issues">>): Finding[] {
  // Items about another project stay out: the analyst lists them, or an issue says so
  const off = new Set(a.offTopic ?? []);
  for (const i of a.issues ?? [])
    if (i.sources.length === 1 && /different project|another project|unrelated project|not about this project/i.test(i.text)) off.add(i.sources[0].item);
  const facts = a.facts.filter((f) => !f.sources.length || f.sources.some((x) => !off.has(x.item)));
  let next = facts.reduce((n, f) => Math.max(n, Number(f.id.slice(1)) || 0), 0);
  for (const item of a.items) {
    if (off.has(item.alias)) continue;
    for (const f of item.facts) {
      if (!f.text.trim()) continue;
      const same = facts.find((x) => overlap(x.text, f.text) >= 0.6);
      const source = { item: item.alias, where: f.where };
      if (same) {
        if (!same.sources.some((s) => s.item === source.item && s.where === source.where) && same.sources.length < 4) same.sources = [...same.sources, source];
        continue;
      }
      next += 1;
      facts.push({ id: `F${next}`, topic: f.topic, text: f.text, sources: [source] });
    }
  }
  return facts;
}
