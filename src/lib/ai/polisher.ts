// AI job 4 · Answer writer
// Turns a quick answer (picked options + the designer's own words) into 1–2 clear sentences.
// It may only reword: no new facts.
import { sectionLabel, type SectionKey } from "@/lib/sections";
import { askJson, isPractice } from "./client";

export const POLISH_MODEL = "claude-haiku-5-5"; // fast: runs after every answer

export type PolishInput = {
  project: { name: string; role: string; timeframe: string };
  question: string;
  section: SectionKey;
  picked: string[];
  own: string;
};

const SYSTEM = `You help UX designers turn quick interview answers into clear case study sentences.

Write the designer's answer as 1 or 2 solid sentences in the first person ("I", or "we" if they said "we").

Rules:
- Use ONLY what is in the answer: the options they picked and their own words. The question is context, not a fact.
- Never add numbers, names, methods, tools, results, feelings or reasons they didn't give. Never make a claim stronger ("significantly", "greatly", "proved").
- Keep their wording and specific details. Fix grammar, join fragments, drop filler.
- Let it read like part of a story: plain past tense, in the order things happened ("First…, so I…"). Never add drama, feelings or stakes they didn't mention.
- If the answer is very short, write one short plain sentence. Don't pad it.
- Max 45 words.`;

const SCHEMA = {
  type: "object",
  properties: { text: { type: "string" } },
  required: ["text"],
  additionalProperties: false,
};

export async function polishAnswer(input: PolishInput): Promise<string> {
  if (isPractice()) return practicePolish(input);
  const prompt = `Project: ${input.project.name} (role: ${input.project.role})
Section: ${sectionLabel(input.section)}
Question: ${input.question}
Options they picked: ${input.picked.length ? input.picked.join("; ") : "none"}
Their own words: ${input.own || "none"}

Write the answer up.`;
  const out = await askJson<{ text: string }>({
    model: POLISH_MODEL,
    system: SYSTEM,
    prompt,
    schema: SCHEMA,
    maxTokens: 300,
  });
  return out.text.trim();
}

/* Practice mode: join the pieces into tidy sentences, without AI. */
function practicePolish({ picked, own }: PolishInput) {
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const dot = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
  const words = own.trim();
  const list = picked.map((p) => p.toLowerCase()).join(picked.length > 2 ? ", " : " and ");
  if (words && list) return `${cap(dot(words))} In short: ${list}.`;
  if (words) return cap(dot(words));
  return cap(dot(list));
}
