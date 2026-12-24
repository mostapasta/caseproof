// AI job 1 · Interviewer
// Reads the project and the designer's material, and asks the next single question.
// Runs on the server only, so the API key never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";
import { beatOf, guideFor, phaseLabel, phasesFor, questionPlan, SECTION_DEFS, sectionLabel, structureOf, type Phase, type SectionKey } from "@/lib/sections";

export const INTERVIEW_MODEL = "claude-haiku-5-5";

export type InterviewInput = {
  project: { name: string; role: string; timeframe: string };
  structure?: string; // the story structure the designer chose
  phases?: Phase[]; // Design process: the phases of the process they followed
  materials: { id: string; type: "image" | "pdf" | "link" | "text"; name: string; caption: string; text?: string }[];
  answers: { question: string; section: SectionKey; phase?: string; answer: string; skipped: boolean }[];
  // "Answer more" from the draft: ask about this one gap
  focus?: { section: string; label?: string; claim: string | null; reason: string };
};

export type NextQuestion = {
  question: string;
  section: SectionKey;
  phase: string | null; // Design process only: which of its phases
  materialId: string | null;
  options: string[];
};

const systemFor = (structure?: string, phases?: Phase[]) => {
  const keys = structureOf(structure).sections;
  return `You are the interviewer inside Vera, a UX storytelling app. You help designers tell the true story of how they did their work, so it becomes an honest, engaging case study.

Interview like a curious, warm journalist. The story follows an arc; these are its sections, in order:
${keys.map((k) => `- ${k} (${sectionLabel(k)}) · ${beatOf(k)}: ${guideFor(k, phases)}`).join("\n")}

How to ask:
- Ask exactly one short, plain question (max 25 words). No jargon, no multi-part questions.
- Move through the arc in order: the beginning, the challenge, the journey, the turning points, the ending, looking back. Prefer a section that has no answer yet.
- Ask for moments and specifics, not summaries: "Tell me about the moment when…", "What happened next?", "What surprised you?", "What was the hardest part?", "What made you change your mind?".
- If an earlier answer opened a story but stayed vague ("we changed the flow"), you may ask ONE follow-up about it ("What made you change it?"), then move on.
- Stay true: ask what they actually did, saw, heard or decided. Never suggest results, numbers, quotes, feelings or decisions they haven't told you.
- When a material item is relevant, ask about it specifically ("This screenshot – what was happening when you made it?") and return its id as materialId. Only use ids from the material list. Otherwise return null.
- Never repeat a question. If an answer was skipped, don't ask the same thing again.
- The "designprocess" section follows the designer's own process, with these phases: ${phasesFor(phases).map((p) => `${p.key} (${p.label})`).join(", ")}. Ask about one phase at a time, in that order, and return its key as "phase". If the designer skips a phase, they didn't do it: move on. For every other section, phase is "none".
- Address the designer as "you", warmly and directly.

Answer options:
- Also give 4 or 5 short answer options the designer can pick (max 6 words each).
- Options are general KINDS of answers (methods, roles, types of outcome), never specific facts: no numbers, percentages, names, quotes or results.
- Make them distinct and realistic for a UX project. Where it fits, include one honest option such as "We didn't measure this" or "Not decided by me".
- The designer can pick several and add their own words, so the options only make answering faster.`;
};

const schemaFor = (structure?: string, phases?: Phase[]) => ({
  type: "object",
  properties: {
    question: { type: "string" },
    section: { type: "string", enum: structureOf(structure).sections },
    materialId: { type: ["string", "null"] },
    phase: { type: "string", enum: [...phasesFor(phases).map((p) => p.key), "none"] },
    options: { type: "array", items: { type: "string" } },
  },
  required: ["question", "section", "materialId", "phase", "options"],
  additionalProperties: false,
});

function describe(input: InterviewInput) {
  const materials = input.materials
    .map((m) => {
      const caption = m.caption ? ` – caption: "${m.caption}"` : " – no caption";
      const body = m.type === "text" && m.text ? `\n   text: "${m.text.slice(0, 600)}"` : "";
      return `- id ${m.id} · ${m.type} · "${m.name}"${caption}${body}`;
    })
    .join("\n");
  const answers = input.answers.length
    ? input.answers
        .map(
          (a, i) =>
            `${i + 1}. [${sectionLabel(a.section)}${a.phase ? ` › ${phaseLabel(a.phase, input.phases)}` : ""}] Q: ${a.question}\n   A: ${a.skipped ? "(skipped – the designer doesn't know)" : a.answer}`,
        )
        .join("\n")
    : "None yet.";

  return `Project: ${input.project.name}
Designer's role: ${input.project.role}
Timeframe: ${input.project.timeframe}

Material:
${materials || "None."}

Interview so far:
${answers}

${
  input.focus
    ? `The draft has a gap in the ${(input.focus.label ?? sectionLabel(input.focus.section))} section. ${
        input.focus.claim ? `This sentence isn't backed up yet: "${input.focus.claim}". ` : "The section is empty. "
      }Why: ${input.focus.reason}
Ask ONE question for the ${(input.focus.label ?? sectionLabel(input.focus.section))} section that gets the designer to tell you what actually happened or what they have that shows it. Don't assume the claim is true.`
    : "Ask the next question."
}`;
}

export async function askNextQuestion(input: InterviewInput): Promise<NextQuestion> {
  if (process.env.CASEPROOF_PRACTICE_MODE === "1" || !process.env.ANTHROPIC_API_KEY) {
    return practiceQuestion(input);
  }
  const client = new Anthropic();
  const message = await client.messages.create({
    model: INTERVIEW_MODEL,
    max_tokens: 400,
    system: systemFor(input.structure, input.phases),
    messages: [{ role: "user", content: describe(input) }],
    output_config: { format: { type: "json_schema", schema: schemaFor(input.structure, input.phases) } },
  });
  const text = message.content.find((b) => b.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(text) as NextQuestion;
  const known = new Set(input.materials.map((m) => m.id));
  return {
    question: parsed.question,
    section:
      input.focus?.section ??
      (structureOf(input.structure).sections.includes(parsed.section) ? parsed.section : structureOf(input.structure).sections[0]),
    materialId: parsed.materialId && known.has(parsed.materialId) ? parsed.materialId : null,
    phase: parsed.phase && parsed.phase !== "none" ? parsed.phase : null,
    options: (parsed.options ?? [])
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 5),
  };
}

/* Practice mode: fixed questions from the chosen structure, so the flow can be tried without an API key. */
function practiceList(structure?: string, phases?: Phase[]) {
  return questionPlan(structure, phases);
}

function practiceQuestion(input: InterviewInput): NextQuestion {
  if (input.focus) {
    const label = (input.focus.label ?? sectionLabel(input.focus.section)).toLowerCase();
    return {
      question: input.focus.claim
        ? `Tell me more about this: “${input.focus.claim}”. What happened, and what do you have that shows it?`
        : `Tell me about the ${label} part of your story. What actually happened?`,
      section: input.focus.section,
      phase: null,
      materialId: null,
      options: SECTION_DEFS[input.focus.section]?.practice[0]?.options ?? [
        "Something I did",
        "Something the team did",
        "Something I can show",
        "Not sure yet",
      ],
    };
  }
  const list = practiceList(input.structure, input.phases);
  const next = list[Math.min(input.answers.length, list.length - 1)];
  const material = next.aboutMaterial
    ? input.materials[input.answers.length % Math.max(input.materials.length, 1)]
    : undefined;
  return {
    question: next.question,
    section: next.section,
    phase: next.phase ?? null,
    materialId: material?.id ?? null,
    options: next.options,
  };
}
