// AI job 3 · Evidence checker
// Reads every sentence next to the sources it names, and flags what they don't back up.
import { sectionLabel } from "@/lib/sections";
import type { Flag, Sentence, SourcePayload } from "@/lib/draft";
import { askJson, isPractice, WRITING_MODEL } from "./client";

const SYSTEM = `You are the evidence checker inside CaseProof, a tool that helps UX designers write honest portfolio case studies.

You get case study sentences, each with the sources it claims to be based on (interview answers and material the designer provided).

For every sentence, decide if its sources really support it:
- supported: everything the sentence states can be found in its sources.
- unsupported: it states something the sources don't say – e.g. a result, number, user reaction, method or decision that isn't there, or a stronger claim than the source makes. A sentence with no sources is unsupported.

For each unsupported sentence give:
- reason: one short, friendly sentence on what evidence is missing.
- suggestion: one short sentence on what the designer could add or do (e.g. "Upload the test notes that show this").
- rewrite: the same sentence made weaker and more honest so it only says what the sources support ("we expected" instead of "we proved"; drop numbers and results the sources don't show). Never stronger, never new facts, keep the designer's first person and wording. Use "" if nothing can be kept.
For supported sentences, use "" for reason, suggestion and rewrite.

Be fair: a plain restatement of the designer's answer is supported. Only flag real gaps.`;

const SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          sentenceId: { type: "string" },
          supported: { type: "boolean" },
          reason: { type: "string" },
          suggestion: { type: "string" },
          rewrite: { type: "string" },
        },
        required: ["sentenceId", "supported", "reason", "suggestion", "rewrite"],
        additionalProperties: false,
      },
    },
  },
  required: ["results"],
  additionalProperties: false,
};

type RawCheck = {
  results: { sentenceId: string; supported: boolean; reason: string; suggestion: string; rewrite: string }[];
};

/** Checks the given sections and returns fresh flags for them. */
export async function checkEvidence(
  sections: Record<string, Sentence[] | undefined>,
  sources: SourcePayload,
  labels: Record<string, string> = {},
): Promise<Flag[]> {
  const label = (key: string) => labels[key] ?? sectionLabel(key);
  const flags: Flag[] = [];
  const toCheck: { alias: string; section: string; sentence: Sentence }[] = [];

  for (const key of Object.keys(sections)) {
    const sentences = sections[key];
    if (!sentences) continue;
    const real = sentences.filter((s) => !s.placeholder && s.text.trim());
    if (real.length === 0) {
      flags.push({
        id: crypto.randomUUID(),
        section: key,
        sentenceId: null,
        kind: "empty",
        claim: label(key),
        reason: `${label(key)} is empty.`,
        suggestion: "Answer a question about it, or write it yourself.",
        rewrite: "",
        status: "open",
      });
    }
    real.forEach((sentence) =>
      toCheck.push({ alias: `S${toCheck.length + 1}`, section: key, sentence }),
    );
  }
  if (toCheck.length === 0) return flags;

  const raw = isPractice()
    ? practiceCheck(toCheck)
    : await askJson<RawCheck>({
        model: WRITING_MODEL,
        system: SYSTEM,
        prompt: describe(toCheck, sources, label),
        schema: SCHEMA,
        maxTokens: 3000,
      });

  for (const r of raw.results) {
    if (r.supported) continue;
    const item = toCheck.find((t) => t.alias === r.sentenceId);
    if (!item) continue;
    flags.push({
      id: crypto.randomUUID(),
      section: item.section,
      sentenceId: item.sentence.id,
      kind: "unsupported",
      claim: item.sentence.text,
      reason: r.reason,
      suggestion: r.suggestion,
      rewrite: r.rewrite.trim(),
      status: "open",
    });
  }
  return flags;
}

function describe(
  items: { alias: string; section: string; sentence: Sentence }[],
  sources: SourcePayload,
  label: (key: string) => string,
) {
  const lookup = (ref: string) => {
    const [kind, id] = ref.split(":");
    if (kind === "answer") {
      const a = sources.answers.find((x) => x.id === id);
      return a ? `Interview – Q: ${a.question} A: ${a.skipped ? "(skipped)" : a.text}` : null;
    }
    const m = sources.materials.find((x) => x.id === id);
    return m
      ? `Material ${m.type} "${m.name}"${m.caption ? ` – ${m.caption}` : ""}${m.text ? ` – text: "${m.text.slice(0, 600)}"` : ""}`
      : null;
  };
  return items
    .map(({ alias, section, sentence }) => {
      const src = sentence.sources.map(lookup).filter(Boolean);
      return `${alias} [${label(section)}] "${sentence.text}"\n  sources:\n${src.length ? src.map((s) => `   - ${s}`).join("\n") : "   (none)"}`;
    })
    .join("\n\n");
}

/* Practice mode: a sentence is unsupported if it has no source, or states a number without any material behind it. */
function practiceCheck(items: { alias: string; sentence: Sentence }[]): RawCheck {
  return {
    results: items.map(({ alias, sentence }) => {
      const noSource = sentence.sources.length === 0;
      const numberWithoutMaterial =
        /\d/.test(sentence.text) && !sentence.sources.some((s) => s.startsWith("material:"));
      const supported = !noSource && !numberWithoutMaterial;
      return {
        sentenceId: alias,
        supported,
        reason: noSource
          ? "Nothing you uploaded or answered backs this up."
          : "This includes a number, but no material shows where it comes from.",
        suggestion: noSource
          ? "Add evidence from your answers or material, or remove it."
          : "Add the notes or results that show this number, or rephrase it without the number.",
        rewrite: noSource ? "" : softer(sentence.text),
      };
    }),
  };
}

/** Practice rewrite: drops numbers and percentages, and softens "proved/showed". */
function softer(text: string) {
  return text
    .replace(/\s*(by|to|of)?\s*\d+([.,]\d+)?\s*(%|percent|x)?/gi, "")
    .replace(/\b(proved|showed)\b/gi, "suggested")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}
