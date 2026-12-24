// The finished case study, as data: a hero, then sections in story order. Every line keeps its sources.
// The page (StoryPage) draws it; later steps edit it in place. Shared by the browser and the server.
import type { Analysis, Competitor, Finding, Metric, Persona, Source, Stage } from "./analysis";
import { TOPICS, type TopicKey } from "./topics";

export type Line = { id: string; text: string; sources: Source[] };

export type SectionKind = "text" | "gap";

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
};

export type Story = {
  projectId: string;
  title: string;
  tagline: Line | null;
  meta: { role: string; team: string; timeline: string; tools: string[] };
  cover: string[]; // aliases of the screens in the hero
  sections: Section[];
  theme: string;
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

/** The screens Vera saw, in upload order. */
export const screensOf = (a: Analysis) => a.items.filter((i) => i.type === "image" && !i.error).map((i) => i.alias);

/**
 * Turn the storyteller's plan into a Story. Rules that keep it honest:
 * a line without a fact behind it is dropped, and every missing part of the arc becomes a gap.
 */
export function buildStory(project: { id: string; name: string; role: string; timeframe: string }, a: Analysis, plan: StoryPlan, theme = "sand"): Story {
  const screens = new Set(screensOf(a));
  const seenTopic = new Set<TopicKey>();
  const sections: Section[] = [];
  let personasUsed = false;
  let competitorsUsed = false;
  let processUsed = false;
  const metricsUsed = new Set<number>();

  for (const p of plan.sections) {
    if (!ORDER.includes(p.topic) || seenTopic.has(p.topic)) continue;
    const lines: Line[] = p.lines
      .map((l) => ({ id: id(), text: l.text.trim(), sources: sourcesOf(l.facts, a.facts) }))
      .filter((l) => l.text && l.sources.length > 0); // no source, no claim
    const metrics = p.metrics.filter((i) => a.metrics[i] && !metricsUsed.has(i)).map((i) => (metricsUsed.add(i), a.metrics[i]));
    const personas = p.personas && !personasUsed ? ((personasUsed = true), a.personas) : [];
    const competitors = p.competitors && !competitorsUsed ? ((competitorsUsed = true), a.competitors) : [];
    const stages = p.process && !processUsed ? ((processUsed = true), a.process) : [];
    const shown = p.screens.filter((s) => screens.has(s));
    if (!lines.length && !metrics.length && !personas.length && !competitors.length && !stages.length) continue;
    seenTopic.add(p.topic);
    sections.push({
      id: id(),
      topic: p.topic,
      label: topicTitle(p.topic),
      headline: p.headline.trim(),
      kind: "text",
      lines,
      metrics,
      personas,
      competitors,
      stages,
      screens: shown,
    });
  }

  // Findings the plan left out still belong somewhere
  const home = (t: TopicKey) => sections.find((s) => s.topic === t);
  if (!personasUsed && a.personas.length) (home("users") ?? home("research") ?? sections[0])?.personas.push(...a.personas);
  if (!competitorsUsed && a.competitors.length) (home("competitors") ?? home("research") ?? sections[0])?.competitors.push(...a.competitors);
  if (!processUsed && a.process.length) (home("process") ?? home("decisions") ?? sections[0])?.stages.push(...a.process);

  // Gaps: the parts of a strong case study that are missing, placed where they'd sit in the arc
  for (const g of a.gaps) {
    const topic = (ORDER as string[]).includes(g.topic) ? (g.topic as TopicKey) : null;
    if (!topic || seenTopic.has(topic)) continue;
    seenTopic.add(topic);
    sections.push({
      id: id(),
      topic,
      label: topicTitle(topic),
      headline: "",
      kind: "gap",
      lines: [],
      metrics: [],
      personas: [],
      competitors: [],
      stages: [],
      screens: [],
      gap: { why: g.why, question: g.question },
    });
  }
  sections.sort((x, y) => ORDER.indexOf(x.topic) - ORDER.indexOf(y.topic));

  // The tagline sits in the hero: don't say it again in the first section
  const tag = plan.tagline.text.trim().toLowerCase();
  for (const s of sections) s.lines = s.lines.filter((l) => l.text.toLowerCase() !== tag);
  const filled = sections.filter((s) => s.kind === "gap" || s.lines.length || s.metrics.length || s.personas.length || s.competitors.length || s.stages.length);
  sections.length = 0;
  sections.push(...filled);

  const cover = plan.cover.filter((s) => screens.has(s)).slice(0, 3);
  const taglineSources = sourcesOf(plan.tagline.facts, a.facts);
  const now = Date.now();
  return {
    projectId: project.id,
    title: project.name,
    tagline: plan.tagline.text.trim() && taglineSources.length ? { id: id(), text: plan.tagline.text.trim(), sources: taglineSources } : null,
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
