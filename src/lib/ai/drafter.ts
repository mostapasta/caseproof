// AI job 2 · Drafter
// Turns the interview answers into the sections of the chosen story structure.
// Every sentence must name the answers or material it comes from.
import { guideFor, phaseLabel, phasesFor, sectionLabel, structureOf, type Phase, type SectionKey } from "@/lib/sections";
import type { ProjectPayload, Sentence, SourcePayload, SourceRef } from "@/lib/draft";
import { askJson, isPractice, WRITING_MODEL } from "./client";

const systemFor = (keys: string[], phases?: Phase[]) => `You are the drafter inside Vera, a tool that helps UX designers write honest portfolio case studies.

Write a case study draft in these sections, in this order:
${keys.map((k) => `- ${k} (${sectionLabel(k)}): ${guideFor(k, phases)}`).join("\n")}

The only facts you may use are in the designer's interview answers and material list. Each has a short id (A1, A2… for answers, M1, M2… for material).

Rules:
- Every sentence must list the ids it is based on in "sources". If you can't name a source for a sentence, don't write it.
- Never invent research, users, numbers, percentages, quotes, results, tools or decisions. Don't make claims stronger than the answers do.
- Skipped answers contain no information.
- If a section has no information, write exactly one placeholder sentence in square brackets that tells the designer what to add, e.g. "[Describe how you tested your design]", with empty sources and placeholder true.
- Write in the first person ("I"), plain and specific, 1–4 short sentences per section. Keep the designer's own wording where you can.
- The "designprocess" section is written in phases: give each sentence its "phase" (${phasesFor(phases).map((p) => p.key).join(", ")}), 1–3 sentences per phase, and only for phases the answers describe. Never a placeholder for a phase they didn't do. Every other sentence has phase "none".`;

const schemaFor = (keys: string[], phases?: Phase[]) => ({
  type: "object",
  properties: {
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string", enum: keys },
          sentences: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                sources: { type: "array", items: { type: "string" } },
                placeholder: { type: "boolean" },
                phase: { type: "string", enum: [...phasesFor(phases).map((p) => p.key), "none"] },
              },
              required: ["text", "sources", "placeholder", "phase"],
              additionalProperties: false,
            },
          },
        },
        required: ["key", "sentences"],
        additionalProperties: false,
      },
    },
  },
  required: ["sections"],
  additionalProperties: false,
});

type RawDraft = {
  sections: { key: SectionKey; sentences: { text: string; sources: string[]; placeholder: boolean; phase?: string }[] }[];
};

export async function writeDraft(
  project: ProjectPayload,
  sources: SourcePayload,
  only?: SectionKey, // write just this section (after "Answer more" on an empty section)
): Promise<Record<SectionKey, Sentence[]>> {
  const KEYS = structureOf(project.structure).sections;
  // Short aliases keep the prompt small: A1 → answer:<id>, M1 → material:<id>
  const alias = new Map<string, SourceRef>();
  sources.answers.forEach((a, i) => alias.set(`A${i + 1}`, `answer:${a.id}`));
  sources.materials.forEach((m, i) => alias.set(`M${i + 1}`, `material:${m.id}`));

  const raw = isPractice()
    ? practiceDraft(sources, KEYS)
    : await askJson<RawDraft>({
        model: WRITING_MODEL,
        system: systemFor(KEYS, project.phases),
        prompt:
          describe(project, sources) +
          (only ? `\n\nOnly write the "${only}" section. Return the other sections with no sentences.` : ""),
        schema: schemaFor(KEYS, project.phases),
        maxTokens: 3000,
      });

  // Map aliases back to real ids, drop unknown ones, and link the material an answer was about.
  const byAnswer = new Map(sources.answers.map((a) => [`answer:${a.id}`, a.materialId]));
  const result = Object.fromEntries(KEYS.map((k) => [k, [] as Sentence[]])) as Record<
    SectionKey,
    Sentence[]
  >;
  for (const section of raw.sections) {
    if (!KEYS.includes(section.key)) continue;
    if (only && section.key !== only) continue;
    for (const s of section.sentences) {
      const refs = new Set<SourceRef>();
      for (const a of s.sources) {
        const ref = alias.get(a.trim()) ?? (a.startsWith("answer:") || a.startsWith("material:") ? (a as SourceRef) : undefined);
        if (!ref) continue;
        refs.add(ref);
        const linked = byAnswer.get(ref);
        if (linked) refs.add(`material:${linked}`);
      }
      result[section.key].push({
        id: crypto.randomUUID(),
        text: s.text.trim(),
        sources: [...refs],
        placeholder: s.placeholder || undefined,
        phase: s.phase && s.phase !== "none" ? s.phase : undefined,
      });
    }
  }
  for (const key of KEYS) {
    if (result[key].length === 0) {
      result[key].push({
        id: crypto.randomUUID(),
        text: `[Add something about ${sectionLabel(key).toLowerCase()}]`,
        sources: [],
        placeholder: true,
      });
    }
  }
  return result;
}

function describe(project: ProjectPayload, sources: SourcePayload) {
  const answers = sources.answers
    .map((a, i) => {
      const about = a.materialId
        ? ` (about M${sources.materials.findIndex((m) => m.id === a.materialId) + 1})`
        : "";
      return `A${i + 1} [${a.section}${a.phase ? ` › ${a.phase} (${phaseLabel(a.phase, project.phases)})` : ""}]${about} Q: ${a.question}\n    A: ${a.skipped ? "(skipped)" : a.text}`;
    })
    .join("\n");
  const materials = sources.materials
    .map(
      (m, i) =>
        `M${i + 1} ${m.type} "${m.name}"${m.caption ? ` – ${m.caption}` : ""}${m.type === "text" && m.text ? `\n    text: "${m.text.slice(0, 800)}"` : ""}`,
    )
    .join("\n");
  return `Project: ${project.name}\nDesigner's role: ${project.role}\nTimeframe: ${project.timeframe}\n\nInterview answers:\n${answers}\n\nMaterial:\n${materials || "None."}\n\nWrite the draft.`;
}

/* Practice mode: each answer becomes a sentence in its own section, sourced to that answer. */
function practiceDraft(sources: SourcePayload, KEYS: string[]): RawDraft {
  return {
    sections: KEYS.map((key) => {
      const own = sources.answers
        .map((a, i) => ({ a, alias: `A${i + 1}` }))
        .filter(({ a }) => a.section === key && !a.skipped && a.text.trim());
      return {
        key,
        sentences: own.map(({ a, alias }) => ({
          text: a.text.trim().replace(/([^.!?])$/, "$1."),
          sources: [alias],
          placeholder: false,
          phase: a.phase,
        })),
      };
    }),
  };
}
