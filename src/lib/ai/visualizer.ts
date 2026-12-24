// AI job 6 · Visualizer
// For each section: a short insight headline, the process as steps, and a brief for an illustration.
// Everything comes from the section's own sentences: no new facts.
import { askJson, isPractice, WRITING_MODEL } from "./client";

export type VisualizeInput = {
  project: { name: string; role: string; timeframe: string };
  sections: { key: string; label: string; kind: string; sentences: string[] }[];
};

export type SectionPlan = {
  key: string;
  headline: string;
  steps: { title: string; text: string }[];
  scene: string;
};

const SYSTEM = `You help UX designers turn an honest case study into a visual one.

For every section you get its label, its kind and its sentences (written from the designer's own answers).

Return for each section:
- headline: one short insight headline (max 9 words) that states the section's main point, like a magazine headline ("Students got lost before they could book"). Use ONLY what the sentences say. No numbers or results that aren't in them. Empty "" if the sentences are too thin.
- steps: ONLY for the section of kind "steps" (the process): the steps the designer actually describes, in order, each with a 1–3 word title ("Mapped the flow") and a short text in their words. Never add steps, methods or tools they didn't mention. 2–6 steps, or [] if fewer than 2 are described. Other sections: [].
- scene: a brief for a decorative illustration (max 25 words) that fits the section's idea: simple objects, shapes or people in a flat editorial style. It must NOT show data, charts, numbers, text, research artefacts (sticky notes, personas, results) or product screens, because those would look like evidence.`;

const schema = (keys: string[]) => ({
  type: "object",
  properties: {
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string", enum: keys },
          headline: { type: "string" },
          steps: {
            type: "array",
            items: {
              type: "object",
              properties: { title: { type: "string" }, text: { type: "string" } },
              required: ["title", "text"],
              additionalProperties: false,
            },
          },
          scene: { type: "string" },
        },
        required: ["key", "headline", "steps", "scene"],
        additionalProperties: false,
      },
    },
  },
  required: ["sections"],
  additionalProperties: false,
});

export async function planVisuals(input: VisualizeInput): Promise<SectionPlan[]> {
  if (isPractice()) return input.sections.map(practicePlan);
  const prompt = `Project: ${input.project.name} (${input.project.role}, ${input.project.timeframe})

${input.sections
  .map((s) => `[${s.key}] ${s.label} · kind: ${s.kind}\n${s.sentences.map((x) => `- ${x}`).join("\n") || "- (empty)"}`)
  .join("\n\n")}`;
  const out = await askJson<{ sections: SectionPlan[] }>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt,
    schema: schema(input.sections.map((s) => s.key)),
    maxTokens: 2500,
  });
  return out.sections.map((s) => ({
    ...s,
    headline: s.headline.trim(),
    steps: s.steps.slice(0, 6).filter((x) => x.title.trim()),
  }));
}

/* Practice mode: no headlines; the process is split into steps by its own verbs. */
function practicePlan(s: VisualizeInput["sections"][number]): SectionPlan {
  let steps: SectionPlan["steps"] = [];
  if (s.kind === "steps") {
    const clauses = s.sentences
      .flatMap((x) => x.replace(/\.$/, "").split(/,\s*(?:and\s+|then\s+)?|\s+(?:and then|then|and)\s+(?=[a-z]+ed\b)/i))
      .map((c) => c.trim().replace(/^(I|We)\s+/i, ""))
      .filter((c) => c.split(" ").length >= 2);
    steps = clauses.slice(0, 6).map((c) => {
      const [verb, ...rest] = c.split(" ");
      const text = rest.join(" ");
      return { title: verb.charAt(0).toUpperCase() + verb.slice(1), text: text.charAt(0).toUpperCase() + text.slice(1) + "." };
    });
    if (steps.length < 2) steps = [];
  }
  return { key: s.key, headline: "", steps, scene: "" };
}
