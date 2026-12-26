// The finished case study, as data: a hero, then sections in story order. Every line keeps its sources.
// The page (StoryPage) draws it; later steps edit it in place. Shared by the browser and the server.
import type { Analysis, Competitor, Finding, Metric, Persona, Source, Stage } from "./analysis";
import { TOPICS, type TopicKey } from "./topics";
import type { Style } from "./style";
import type { TextStyle } from "./textStyle";

export type Line = { id: string; text: string; sources: Source[]; edited?: boolean; rich?: string }; // edited: the designer changed or wrote it; rich: the same text with formatted words

export type SectionKind = "text" | "gap";

/** How a section's screens are arranged, and in which device */
export type Layout = "auto" | "trio" | "flow" | "compare" | "single" | "detail" | "grid";
export type Device = "auto" | "phone" | "simple" | "tablet" | "laptop" | "browser" | "plain"; // phone and simple both draw Vera's own phone (simple is kept for saved stories)
export type Visual = { layout: Layout; device: Device; labels?: string[] }; // labels: "Before" / "After" for compare
export const LAYOUTS: { key: Layout; label: string; hint: string }[] = [
  { key: "auto", label: "Auto", hint: "Vera picks" },
  { key: "single", label: "Hero", hint: "One big screen" },
  { key: "trio", label: "Trio", hint: "Three, middle raised" },
  { key: "flow", label: "Flow", hint: "A row, step by step" },
  { key: "compare", label: "Before → After", hint: "Two side by side" },
  { key: "detail", label: "Zoom", hint: "A detail, enlarged" },
  { key: "grid", label: "Grid", hint: "Many screens" },
];
export const DEVICES: { key: Device; label: string }[] = [
  { key: "auto", label: "Auto" },
  { key: "phone", label: "Phone" },
  { key: "tablet", label: "Tablet" },
  { key: "laptop", label: "Laptop" },
  { key: "browser", label: "Browser" },
  { key: "plain", label: "Plain" },
];

export type Section = {
  id: string;
  topic: TopicKey;
  label: string; // "Problem"
  headline: string; // a short insight, in the material's own words ("" = use the label)
  kind: SectionKind;
  lines: Line[];
  metrics: Metric[];
  personas: Persona[];
  competitors: Competitor[];
  stages: Stage[];
  screens: string[]; // item aliases (M1…) of screens shown in this section
  gap?: { why: string; question: string }; // for kind "gap": what's missing and what Vera will ask
  visual?: Visual; // how the screens are shown (auto if missing)
  hidden?: boolean; // the designer hid it: kept, but not on the page
  custom?: boolean; // a section the designer added
};

export type Story = {
  projectId: string;
  title: string;
  tagline: Line | null;
  meta: { role: string; team: string; timeline: string; tools: string[] };
  cover: string[]; // aliases of the screens in the hero
  coverVisual?: Visual;
  sections: Section[];
  theme: string; // older colour look (Paper, Ink, Sand, Sage); the style below wins when set
  style?: Style; // the full design: a template, or Vera's own
  basedOn?: number; // when the reading it was written from was made (analysis.updatedAt)
  textStyles?: Record<string, TextStyle>; // the designer's own styling of single texts (by pathKey)
  extras?: { alias: string; id: string }[]; // screens the designer uploaded on the page (U1…), by material id
  practice?: boolean;
  createdAt: number;
  updatedAt: number;
};

/** What the storyteller AI returns. Lines name fact ids (F1…), never sources directly. */
export type StoryPlan = {
  tagline: { text: string; facts: string[] };
  cover: string[];
  sections: {
    topic: TopicKey;
    headline: string;
    lines: { text: string; facts: string[] }[];
    screens: string[];
    metrics: number[]; // indexes into the analysis metrics
    personas: boolean;
    competitors: boolean;
    process: boolean;
    layout?: Layout; // how to show its screens
  }[];
};

const id = () => Math.random().toString(36).slice(2, 10);
const ORDER = TOPICS.map((t) => t.key);
export const topicTitle = (t: TopicKey) => TOPICS.find((x) => x.key === t)?.label ?? t;

/** Merge the sources of several facts, without repeats. */
function sourcesOf(factIds: string[], facts: Finding[]): Source[] {
  const out: Source[] = [];
  for (const fid of factIds) {
    const f = facts.find((x) => x.id === fid);
    for (const s of f?.sources ?? []) if (!out.some((o) => o.item === s.item && o.where === s.where)) out.push(s);
  }
  return out;
}

/* ---------- Saying each thing once ---------- */
const COMMON = new Set("the and for with that this was were are has have had his her their they them our who what when where which how about into from over under than then also just only very more most some such each other its it's was not but all any can could would should will been being did does done one two out off our you your project".split(" "));
const wordsOf = (t: string) => (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => (w.length > 2 || /\d/.test(w)) && !COMMON.has(w));

/**
 * Does this sentence only repeat what's already said? It does when almost all of its words are in one
 * earlier sentence, or in everything said so far. Returns the sentence it repeats (to keep its sources), or true.
 */
function repeated(text: string, said: Line[], extra: string | null = ""): Line | boolean {
  const w = wordsOf(text);
  if (!w.length) return true;
  const share = (pool: Set<string>) => w.filter((x) => pool.has(x)).length / w.length;
  let best: { line: Line; score: number } | null = null;
  for (const l of said) {
    const score = share(new Set(wordsOf(l.text)));
    if (!best || score > best.score) best = { line: l, score };
  }
  if (best && best.score >= 0.75) return best.line;
  // (extra = null: only compare with single sentences, for the writer's own sentences)
  if (extra !== null && share(new Set(wordsOf(said.map((l) => l.text).join(" ") + " " + extra))) >= 0.85) return best?.line ?? true;
  return false;
}

/** Add the sources of a repeated sentence to the one that already says it */
function keepSources(into: Line | boolean, sources: Source[]) {
  if (typeof into === "boolean") return;
  for (const s of sources) if (!into.sources.some((o) => o.item === s.item && o.where === s.where)) into.sources.push(s);
}

/** A clean sentence: no list bullet copied from a PDF, and a capital letter at the start */
const unbullet = (t: string) => t.replace(/^\s*[•·▪◦‣*–—-]+\s*/, "").trim();
const sentence = (t: string) => {
  // two list items stuck together ("… (Interview P3) • Students trust …") become two sentences
  const x = unbullet(t).replace(/([.!?])?\s+[•▪◦‣]\s+/g, (_m, end?: string) => `${end ?? "."} `);
  return x.charAt(0).toUpperCase() + x.slice(1);
};

/**
 * What a bare number counted, taken from its own sentence: "We interviewed 9 students: …" → "students".
 * Only words that are really there; percentages, money and values with words already get none.
 */
const STOP_UNIT = new Set("and or of who which that to in on at for with from by as than but were was had have are is did over per each about".split(" "));
export function unitFrom(value: string, label: string): string {
  const v = value.trim();
  if (!/^(?:[~≈<>]?\s*\d[\d.,]*\s*(?:of\s+\d[\d.,]*)?\+?)$/i.test(v)) return ""; // %, €, 3x, "4.5/5", ranges: no unit
  const last = v.match(/\d[\d.,]*(?=\+?\s*$)/)?.[0];
  if (!last) return "";
  const at = label.search(new RegExp(`(?<![\\d.,])${last.replace(/[.]/g, "\\.")}(?![\\d.,%])`));
  if (at < 0) return "";
  // the short phrase right after the number, up to a joining word or punctuation: "5 international students about…"
  const phrase: string[] = [];
  for (const w of label.slice(at + last.length).split(/\s+/).slice(1)) {
    const word = w.match(/^[\p{L}-]+/u)?.[0];
    if (!word || STOP_UNIT.has(word.toLowerCase())) break;
    phrase.push(word.toLowerCase());
    if (phrase.length === 3 || word.length !== w.length) break; // stop at a comma, colon or bracket
  }
  if (!phrase.length) return "";
  // the noun is the last word ("international students" → "students"); some pairs belong together
  const pair = phrase.slice(-2).join(" ");
  return /^(survey|user|usability|test|interview|focus|research) \S+$/.test(pair) ? pair : phrase[phrase.length - 1];
}

/** The screens Vera saw, in upload order. */
export const screensOf = (a: Analysis) => a.items.filter((i) => i.type === "image" && !i.error).map((i) => i.alias);

/**
 * Turn the storyteller's plan into a Story. Rules that keep it honest:
 * a line without a fact behind it is dropped, and every missing part of the arc becomes a gap.
 */
export function buildStory(project: { id: string; name: string; role: string; timeframe: string }, a: Analysis, plan: StoryPlan, theme = "sand"): Story {
  const screens = new Set(screensOf(a));
  const sections: Section[] = [];
  const usedFacts = new Set<string>();
  const metricsUsed = new Set<number>();
  const blank = (topic: TopicKey): Section => ({
    id: id(),
    topic,
    label: topicTitle(topic),
    headline: "",
    kind: "text",
    lines: [],
    metrics: [],
    personas: [],
    competitors: [],
    stages: [],
    screens: [],
  });
  const home = (t: TopicKey) => sections.find((x) => x.topic === t);
  const ensure = (t: TopicKey) => home(t) ?? (sections.push(blank(t)), sections[sections.length - 1]);
  const allSaid = () => sections.flatMap((x) => x.lines);
  const known = `${project.role} ${project.timeframe} timeline role team`; // shown at the top of the page already

  // 1. The storyteller's sections: its headlines and sentences, each tied to facts
  for (const p of plan.sections) {
    if (!ORDER.includes(p.topic) || home(p.topic)) continue;
    const lines: Line[] = p.lines
      .map((l) => {
        l.facts.forEach((f) => usedFacts.add(f));
        // AI models sometimes write the fact ids into the sentence ("…city [F1].") – take them out
        const text = l.text.replace(/\s*[[(]\s*F\d+(?:\s*[,;/]\s*F\d+)*\s*[\])]/g, "").replace(/\s+([.,;!?])/g, "$1").trim();
        return { id: id(), text: sentence(text), sources: sourcesOf(l.facts, a.facts) };
      })
      .filter((l) => l.text && l.sources.length > 0) // no source, no claim
      .reduce<Line[]>((kept, l) => {
        // the same thing said twice becomes one sentence that keeps both sources
        const same = repeated(l.text, [...allSaid(), ...kept], null);
        if (same) keepSources(same, l.sources);
        else kept.push(l);
        return kept;
      }, []);
    const metrics = p.metrics.filter((i) => a.metrics[i] && !metricsUsed.has(i)).map((i) => (metricsUsed.add(i), a.metrics[i]));
    if (!lines.length && !metrics.length) continue; // an empty part becomes a gap below, not an empty section
    sections.push({
      ...blank(p.topic),
      headline: p.headline.trim(),
      lines,
      metrics,
      screens: p.screens.filter((x) => screens.has(x)),
      visual: p.layout && p.layout !== "auto" ? { layout: p.layout, device: "auto" } : undefined,
    });
  }

  // 2. Nothing Vera found gets lost: facts the storyteller skipped go to their own part of the story
  for (const topic of ORDER) {
    const left = a.facts.filter((f) => f.topic === topic && !usedFacts.has(f.id));
    if (!left.length) continue;
    const sec = ensure(topic);
    const room = Math.max(0, 4 - sec.lines.length);
    let added = 0;
    const most = sec.lines.length ? Math.min(room, 2) : 4;
    for (const f of left) {
      usedFacts.add(f.id);
      // a fact the story already tells (in other words) only adds its source
      const same = repeated(f.text, allSaid(), known);
      if (same) {
        keepSources(same, f.sources);
        continue;
      }
      if (added >= most) continue;
      sec.lines.push({ id: id(), text: sentence(f.text.trim()), sources: [...f.sources] });
      added++;
    }
  }

  // 3. Personas, competitors and process stages each have one clear home
  if (a.personas.length) (home("users") ?? home("research") ?? ensure("users")).personas = a.personas;
  if (a.competitors.length) (home("competitors") ?? ensure("competitors")).competitors = a.competitors;
  if (a.process.length) (home("process") ?? ensure("process")).stages = a.process;

  // 4. Numbers the storyteller didn't place go where their facts are
  a.metrics.forEach((m, i) => {
    if (metricsUsed.has(i)) return;
    const fact = a.facts.find((f) => f.text.includes(m.value) || f.text === m.label || m.sources.some((s) => f.sources.some((x) => x.item === s.item && x.where === s.where && f.text.includes(m.value.split(/\s/)[0]))));
    const t = fact && (ORDER as string[]).includes(fact.topic) ? (fact.topic as TopicKey) : null;
    (t ? ensure(t) : (home("testing") ?? home("research") ?? sections[0]))?.metrics.push(m);
    metricsUsed.add(i);
  });

  // Number cards: no list bullet copied from a PDF in front of the label, and a word for what was counted
  for (const sec of sections) sec.metrics = sec.metrics.map((m) => ({ ...m, label: unbullet(m.label), unit: m.unit?.trim() || unitFrom(m.value, m.label) }));

  // 5. Each screen shows once below the hero; screens no section claimed go with the process or decisions
  const cover = plan.cover.filter((x) => screens.has(x)).slice(0, 3);
  const shown = new Set<string>();
  sections.sort((x, y) => ORDER.indexOf(x.topic) - ORDER.indexOf(y.topic));
  for (const sec of sections) sec.screens = sec.screens.filter((x) => !shown.has(x) && (shown.add(x), true));
  const unclaimed = [...screens].filter((x) => !shown.has(x) && !cover.includes(x));
  if (unclaimed.length) (home("process") ?? home("decisions") ?? home("testing"))?.screens.push(...unclaimed);

  // Sections left with nothing to show are dropped (their screens go to the next section)
  for (let i = sections.length - 1; i >= 0; i--) {
    const x = sections[i];
    if (x.lines.length || x.metrics.length || x.personas.length || x.competitors.length || x.stages.length) continue;
    (sections[i + 1] ?? sections[i - 1])?.screens.push(...x.screens);
    sections.splice(i, 1);
  }

  // 6. Gaps: the parts of a strong case study that are missing, placed where they'd sit in the arc
  for (const g of a.gaps) {
    const topic = (ORDER as string[]).includes(g.topic) ? (g.topic as TopicKey) : null;
    if (!topic || home(topic)) continue;
    sections.push({ ...blank(topic), kind: "gap", gap: { why: g.why, question: g.question } });
  }
  sections.sort((x, y) => ORDER.indexOf(x.topic) - ORDER.indexOf(y.topic));

  // The tagline sits in the hero: don't say it again in the first section
  const tag = plan.tagline.text.trim().toLowerCase();
  for (const s of sections) s.lines = s.lines.filter((l) => l.text.toLowerCase() !== tag);
  const filled = sections.filter((s) => s.kind === "gap" || s.lines.length || s.metrics.length || s.personas.length || s.competitors.length || s.stages.length);
  sections.length = 0;
  sections.push(...filled);

  const taglineSources = sourcesOf(plan.tagline.facts, a.facts);
  const now = Date.now();
  return {
    projectId: project.id,
    title: project.name,
    tagline: plan.tagline.text.trim() && taglineSources.length
      ? { id: id(), text: plan.tagline.text.replace(/\s*[[(]\s*F\d+(?:\s*[,;/]\s*F\d+)*\s*[\])]/g, "").trim(), sources: taglineSources }
      : null,
    meta: {
      role: project.role || a.role,
      team: a.team,
      timeline: project.timeframe || a.timeline,
      tools: a.tools,
    },
    cover: cover.length ? cover : [...screens].slice(0, 3),
    sections,
    theme,
    practice: a.practice,
    createdAt: now,
    updatedAt: now,
  };
}

/** Practice mode: one section per part of the story, the facts as its lines, screens shared out. */
export function practicePlan(a: Analysis): StoryPlan {
  const screens = screensOf(a);
  const factTopic = (text: string) => a.facts.find((f) => f.text === text)?.topic;
  const sections: StoryPlan["sections"] = ORDER.map((topic) => {
    const facts = a.facts.filter((f) => f.topic === topic).slice(0, 4);
    const metrics = a.metrics.map((m, i) => (factTopic(m.label) === topic ? i : -1)).filter((i) => i >= 0);
    return {
      topic,
      headline: "",
      lines: facts.map((f) => ({ text: f.text, facts: [f.id] })),
      screens: topic === "process" || (topic === "decisions" && !a.facts.some((f) => f.topic === "process")) ? screens : [],
      metrics,
      personas: topic === "users",
      competitors: topic === "competitors",
      process: topic === "process",
      layout: (topic === "process" ? "flow" : "auto") as Layout,
    };
  });
  // Metrics that didn't find a home go with testing, or research
  const placed = new Set(sections.flatMap((s) => s.metrics));
  const rest = a.metrics.map((_, i) => i).filter((i) => !placed.has(i));
  (sections.find((s) => s.topic === "testing" && s.lines.length) ?? sections.find((s) => s.lines.length))?.metrics.push(...rest);
  const overview = a.facts.find((f) => f.topic === "overview") ?? a.facts.find((f) => f.topic === "problem");
  return {
    tagline: overview ? { text: overview.text, facts: [overview.id] } : { text: "", facts: [] },
    cover: screens.slice(0, 3),
    sections,
  };
}

/** A rewrite starts from Vera's new plan, but never loses what the designer wrote:
 *  their own and edited sentences go back into the matching part, and parts that only
 *  exist in the old version (their answers, their own sections) are kept, replacing a "missing" card. */
export function keepDesignerWork(fresh: Story, previous: Story): Story {
  const mine = (l: Line) => l.edited || l.sources.some((s) => s.item === "You");
  const sections = fresh.sections.map((x) => ({ ...x, lines: [...x.lines] }));
  const texts = new Set(sections.flatMap((x) => x.lines.map((l) => l.text.trim().toLowerCase())));
  for (const old of previous.sections) {
    if (old.kind === "gap") continue;
    const own = old.lines.filter((l) => mine(l) && l.text.trim() && !texts.has(l.text.trim().toLowerCase()));
    const match = old.custom ? undefined : sections.find((x) => x.kind === "text" && x.topic === old.topic);
    if (match) {
      match.lines.push(...own);
      continue;
    }
    if (!old.custom && !own.length) continue; // nothing of theirs in it
    const keep = old.custom ? old : { ...old, lines: old.lines.filter((l) => l.text.trim()) };
    const gap = old.custom ? -1 : sections.findIndex((x) => x.kind === "gap" && x.topic === old.topic);
    if (gap >= 0) sections[gap] = keep;
    else {
      const firstGap = sections.findIndex((x) => x.kind === "gap");
      sections.splice(firstGap < 0 ? sections.length : firstGap, 0, keep);
    }
  }
  const tagline = previous.tagline?.edited ? previous.tagline : fresh.tagline;
  const title = previous.title !== fresh.title && previous.title.trim() ? previous.title : fresh.title;
  return { ...fresh, title, tagline, meta: { ...fresh.meta, ...Object.fromEntries(Object.entries(previous.meta).filter(([, v]) => (Array.isArray(v) ? v.length : v))) }, sections };
}
