// AI job · Analyst
// Takes what the reader found in every item and puts it together: one set of facts, personas, numbers,
// competitors, process stages, the designer's role, problems in the material, and what's still missing.
// It only combines what the items say. Every result keeps its sources (M1 · page 3).
import { completeFacts, FACT_TOPICS, practiceAnalyze, type Findings, type ItemNotes } from "@/lib/analysis";
import { askJson, isPractice, WRITING_MODEL } from "./client";

const SYSTEM = `You are the analyst inside Vera, an app that turns a UX designer's own work into an honest portfolio case study.

You get the notes a reader made from each item of their work (M1, M2…): every fact with where it was found. Put them together like a senior UX designer preparing a case study.

Rules:
- Use only what the notes say. Never invent people, numbers, quotes, results or decisions. Never make a claim stronger.
- Every result lists its sources: the item alias and where in it, copied from the notes.
- facts: merge facts that say the same thing (keep all their sources). Keep the designer's own numbers and words. Write each in plain, first-person-neutral words, max 35 words.
- role, team, timeline: one short line each from the notes, or "". tools: tool names found, or [].
- personas: only personas the material actually describes (name, label, about, quote, goals, frustrations). "quote" only if the material has one. If none are described, [].
- metrics: numbers about the project and its research that matter for a case study (participants, test results, scores, percentages from research, market sizes, outcomes), with a short label. unit: what was counted, 1–2 plural words from the material ("interviews", "participants", "survey respondents"), or "" for percentages, money, scores or when the value already says it. Max 8. Never sample values shown inside the design's own screens (“3 of 6 done”, “12 days left”). When two items give different numbers for the same thing, put neither in metrics; add a conflict issue instead.
- competitors: products the material compares against, with a short note on how this project differs, if the material says.
- process: the stages the designer went through, in order, with what happened in each, if the material shows them.
- issues: problems in the material a careful reviewer would fix before publishing: two different names or numbers for the same thing (conflict), spelling mistakes in names or headings (typo), the same text repeated (duplicate), or a claim too vague to use (unclear). Say what's wrong and a simple fix. Never invent an issue. It is only a conflict when the numbers really disagree: a total that equals the sum of its parts (6 + 2 = 8), or one item giving more detail than another, is not a conflict.
- gaps: what a strong UX case study needs that the material doesn't cover yet (for example: the problem, the designer's own role, research, how it was tested, the outcome, a reflection). For each, why it matters in one short line, and ONE friendly question to ask the designer (max 20 words). Max 6, most important first.
- offTopic: aliases of items that are clearly about a DIFFERENT project than the others (another app, another client). Take no facts, numbers or personas from them, and add an "unclear" issue saying so. [] if all items belong together.
- summary: two sentences on what the project is and what the material covers, in plain words.`;

const SOURCES = {
  type: "array",
  items: {
    type: "object",
    properties: { item: { type: "string" }, where: { type: "string" } },
    required: ["item", "where"],
    additionalProperties: false,
  },
};
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const strings = { type: "array", items: { type: "string" } };

const SCHEMA = obj({
  summary: { type: "string" },
  role: { type: "string" },
  team: { type: "string" },
  tools: strings,
  timeline: { type: "string" },
  facts: { type: "array", items: obj({ topic: { type: "string", enum: FACT_TOPICS }, text: { type: "string" }, sources: SOURCES }) },
  personas: {
    type: "array",
    items: obj({
      name: { type: "string" },
      label: { type: "string" },
      about: { type: "string" },
      quote: { type: "string" },
      goals: strings,
      frustrations: strings,
      sources: SOURCES,
    }),
  },
  metrics: { type: "array", items: obj({ value: { type: "string" }, unit: { type: "string" }, label: { type: "string" }, sources: SOURCES }) },
  competitors: { type: "array", items: obj({ name: { type: "string" }, note: { type: "string" }, sources: SOURCES }) },
  process: { type: "array", items: obj({ name: { type: "string" }, what: { type: "string" }, sources: SOURCES }) },
  issues: {
    type: "array",
    items: obj({
      kind: { type: "string", enum: ["conflict", "typo", "duplicate", "unclear"] },
      text: { type: "string" },
      fix: { type: "string" },
      sources: SOURCES,
    }),
  },
  gaps: { type: "array", items: obj({ topic: { type: "string", enum: FACT_TOPICS }, why: { type: "string" }, question: { type: "string" } }) },
  offTopic: strings,
});

type Raw = Omit<Findings, "facts" | "practice"> & { facts: Omit<Findings["facts"][number], "id">[] };

export async function analyze(
  items: ItemNotes[],
  project: { name: string; role: string; timeframe: string },
): Promise<Findings> {
  if (isPractice()) return practiceAnalyze(items);

  const notes = items
    .map((it) => {
      const facts = it.facts
        .map((f) => `  - [${f.topic}${f.where ? ` · ${f.where}` : ""}] ${f.text}${f.quote && f.quote !== f.text ? ` (“${f.quote}”)` : ""}`)
        .join("\n");
      const screen = it.screen.platform !== "none" && it.screen.shows ? `\n  screen (${it.screen.platform}): ${it.screen.shows}` : "";
      return `${it.alias} · ${it.type} “${it.name}”: ${it.summary}${screen}\n${facts || "  (no facts)"}`;
    })
    .join("\n\n");

  const raw = await askJson<Raw>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt: `Project: ${project.name}${project.role ? `\nDesigner's role, as they typed it: ${project.role}` : ""}${project.timeframe ? `\nTimeframe, as they typed it: ${project.timeframe}` : ""}

Notes from each item:

${notes}

Put it together.`,
    schema: SCHEMA,
    maxTokens: 12000,
  });

  const valid = new Set(items.map((i) => i.alias));
  const clean = <T extends { sources: { item: string; where: string }[] }>(list: T[]) =>
    list.map((x) => ({ ...x, sources: x.sources.filter((s) => valid.has(s.item)) }));
  const merged = clean(raw.facts)
    .filter((f) => f.sources.length > 0)
    .map((f, i) => ({ ...f, id: `F${i + 1}` }));
  return {
    ...raw,
    offTopic: (raw.offTopic ?? []).filter((x) => valid.has(x)),
    facts: completeFacts({ facts: merged, items, offTopic: raw.offTopic, issues: raw.issues }), // nothing a reader found gets lost

    personas: clean(raw.personas),
    metrics: keepRealNumbers(clean(raw.metrics), items, raw.issues ?? []),
    competitors: clean(raw.competitors),
    process: clean(raw.process),
    issues: clean(raw.issues),
  };
}

/** Safety net for numbers: drop ones that only come from inside a design's screens (sample UI content),
 *  and ones a "doesn't match" issue is about, until the designer sorts out which is right */
export function keepRealNumbers(metrics: Findings["metrics"], items: ItemNotes[], issues: Findings["issues"]) {
  const screens = new Set(items.filter((i) => i.kind === "screen").map((i) => i.alias));
  const conflicts = issues.filter((i) => i.kind === "conflict").map((i) => i.text.toLowerCase());
  const words = (t: string) => t.toLowerCase().match(/[a-z]{5,}/g) ?? [];
  return metrics.filter((m) => {
    if (m.sources.length === 0) return false;
    if (m.sources.every((s) => screens.has(s.item))) return false;
    const n = m.value.match(/\d+(?:[.,]\d+)?/g) ?? [];
    return !conflicts.some((c) => n.some((x) => new RegExp(`(^|[^\\d.,])${x.replace(".", "\\.")}($|[^\\d.,])`).test(c)) && words(m.label).some((w) => c.includes(w)));
  });
}
