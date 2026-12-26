// AI job · Storyteller
// Turns what the analyst found into the case study's story: a tagline, then sections in story order,
// each with a short headline and a few sentences. Every sentence names the facts it rests on (F1, F2…).
// It never adds anything the facts don't say.
import type { Analysis } from "@/lib/analysis";
import { practicePlan, type StoryPlan } from "@/lib/story";
import { TOPIC_KEYS } from "@/lib/topics";
import { askJson, isPractice, WRITING_MODEL } from "./client";

const SYSTEM = `You are the storyteller inside Vera, an app that turns a UX designer's own work into an honest, engaging portfolio case study.

You get the facts an analyst found in the designer's material (F1, F2…, each with a topic), plus numbers, personas, competitors, process stages and the screens (M1…). Write the case study's story from these facts ONLY.

The story arc, in this order. Write a section for EVERY part that has at least one fact, and leave out only the parts with no facts:
overview → problem → users → research → competitors → process → decisions → testing → outcome → reflection

Rules:
- Every sentence lists the fact ids it is based on. A sentence without facts is not allowed. Never invent people, numbers, quotes, results, feelings or decisions; never make a claim stronger than the facts.
- Write in the first person ("I", or "we" when the facts say it was a team), plain and specific, like a confident designer telling a recruiter what happened. 1–4 short sentences per section. Keep the facts' numbers and names exactly.
- headline: a short insight for the section, max 9 words, made from the section's own facts ("Students gave up halfway through"). No numbers that aren't in the facts. "" if nothing fits.
- tagline: one sentence (max 22 words) saying what the project is and why it matters, from overview/problem facts.
- metrics: give each number (by its index) to the section it belongs to, at most once.
- personas: true for the one section that should show the persona cards (usually users or research). competitors: true for the section that shows the competitor list. process: true for the section that shows the process stages (usually process).
- screens: give each section the screens that show what it talks about, using the screen descriptions. cover: 1–3 screens that best show the final design, for the top of the page.
- layout: how to show a section's screens: "flow" (2–4 screens as steps, good for process), "compare" (exactly 2: before and after, good for decisions), "detail" (1 screen with its key part enlarged), "single" (1 big screen), "trio" (3 screens), "grid" (4 or more), or "auto".
- Cover every fact once: don't repeat a fact in two sections, and don't skip facts. Facts often overlap ("I worked alone for 6 weeks", "working alone over 6 weeks", "the timeline was 6 weeks"): write ONE sentence for them that lists all their ids. Never write two sentences that say the same thing, and never repeat what the page already shows (the role and timeframe are shown at the top).
- Every sentence is a complete sentence, starting with a capital letter.
- Each screen at most once in the sections (the cover may repeat one).`;

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const strings = { type: "array", items: { type: "string" } };
const SCHEMA = obj({
  tagline: obj({ text: { type: "string" }, facts: strings }),
  cover: strings,
  sections: {
    type: "array",
    items: obj({
      topic: { type: "string", enum: TOPIC_KEYS },
      headline: { type: "string" },
      lines: { type: "array", items: obj({ text: { type: "string" }, facts: strings }) },
      screens: strings,
      metrics: { type: "array", items: { type: "integer" } },
      personas: { type: "boolean" },
      competitors: { type: "boolean" },
      process: { type: "boolean" },
      layout: { type: "string", enum: ["auto", "trio", "flow", "compare", "single", "detail", "grid"] },
    }),
  },
});

export async function planStory(a: Analysis, project: { name: string; role: string; timeframe: string }): Promise<StoryPlan> {
  if (isPractice()) return practicePlan(a);
  const screens = a.items
    .filter((i) => i.type === "image" && !i.error)
    .map((i) => `${i.alias}: ${i.screen.shows || i.summary} (${i.screen.platform})`)
    .join("\n");
  const prompt = `Project: ${project.name}${project.role ? `\nDesigner's role: ${project.role}` : ""}${project.timeframe ? `\nTimeframe: ${project.timeframe}` : ""}
Summary: ${a.summary}

Facts:
${a.facts.map((f) => `${f.id} [${f.topic}] ${f.text}`).join("\n")}

Numbers (index: value – label):
${a.metrics.map((m, i) => `${i}: ${m.value} – ${m.label}`).join("\n") || "none"}

Personas: ${a.personas.map((p) => `${p.name}${p.label ? ` (${p.label})` : ""}`).join(", ") || "none"}
Competitors: ${a.competitors.map((c) => c.name).join(", ") || "none"}
Process stages: ${a.process.map((s) => s.name).join(" → ") || "none"}

Screens:
${screens || "none"}

Write the story.`;
  return askJson<StoryPlan>({ model: WRITING_MODEL, system: SYSTEM, prompt, schema: SCHEMA, maxTokens: 6000 });
}
