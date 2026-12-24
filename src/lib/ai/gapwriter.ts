// AI job · Gap writer
// The designer answers Vera's question about a missing part of the story (say, the reflection).
// This turns their answer into a short headline and 1–3 sentences, in their voice, using ONLY what they said.
import { askJson, isPractice, WRITING_MODEL } from "./client";

export type GapAnswer = {
  project: { name: string; role: string };
  part: string; // "Reflection"
  question: string;
  picked: string[];
  own: string;
  context: string; // a few lines of the story so far, so the writing fits (not a source of facts)
};

export type GapWriting = { headline: string; lines: string[] };

const SYSTEM = `You are the writer inside Vera, an app that turns a UX designer's own work into an honest portfolio case study.

The designer just answered a question about one part of their case study that was missing. Turn their answer into that part of the story.

Rules:
- Use ONLY what the answer says. Never add numbers, results, quotes, people, feelings or decisions that aren't in it. Don't make it sound stronger than they said.
- Write in the first person ("I", or "we" if they say it was a team), plain and specific, like a confident designer talking to a recruiter. 1–3 short sentences. Keep their own words where you can.
- headline: a short insight for the section, max 9 words, from the answer.
- The story so far is only there so your writing fits. Don't repeat it and don't take facts from it.`;

const SCHEMA = {
  type: "object",
  properties: { headline: { type: "string" }, lines: { type: "array", items: { type: "string" } } },
  required: ["headline", "lines"],
  additionalProperties: false,
};

export async function writeGap(input: GapAnswer): Promise<GapWriting> {
  if (isPractice()) return practiceGap(input);
  const answer = [input.picked.join(", "), input.own.trim()].filter(Boolean).join(". ");
  const raw = await askJson<GapWriting>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt: `Project: ${input.project.name}${input.project.role ? ` (designer's role: ${input.project.role})` : ""}
Missing part: ${input.part}
Vera asked: "${input.question}"
The designer answered: "${answer}"

Story so far (for tone only):
${input.context.slice(0, 1500)}

Write this part.`,
    schema: SCHEMA,
    maxTokens: 800,
  });
  return { headline: raw.headline.trim(), lines: raw.lines.map((l) => l.trim()).filter(Boolean).slice(0, 3) };
}

/* Practice mode: the answer itself, tidied into sentences */
function practiceGap(input: GapAnswer): GapWriting {
  const lines: string[] = [];
  if (input.picked.length) lines.push(`${input.picked.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()));
  const own = input.own.trim();
  if (own) lines.push(...own.split(/(?<=[.!?])\s+/).map((s) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([^.!?])$/, "$1.")));
  return { headline: "", lines: lines.slice(0, 3) };
}
