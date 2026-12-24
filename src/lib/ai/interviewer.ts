// AI job 1 · Interviewer
// Reads the project and the designer's material, and asks the next single question.
// Runs on the server only, so the API key never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";
import { SECTION_KEYS, sectionLabel, type SectionKey } from "@/lib/sections";

export const INTERVIEW_MODEL = "claude-haiku-5-5";

export type InterviewInput = {
  project: { name: string; role: string; timeframe: string };
  materials: { id: string; type: "image" | "text"; name: string; caption: string; text?: string }[];
  answers: { question: string; section: SectionKey; answer: string; skipped: boolean }[];
  // "Answer more" from the draft: ask about this one gap
  focus?: { section: string; label?: string; claim: string | null; reason: string };
};

export type NextQuestion = {
  question: string;
  section: SectionKey;
  materialId: string | null;
  options: string[];
};

const SYSTEM = `You are the interviewer inside CaseProof, a tool that helps UX designers write honest portfolio case studies.

Your job: ask the designer the next single question, so that their answers can later fill six case study sections: ${SECTION_KEYS.map(sectionLabel).join(", ")}.

Rules:
- Ask exactly one short, plain question (max 25 words). No jargon, no multi-part questions.
- Prefer a section that has no answer yet, roughly in the order listed. Ask a follow-up only if an earlier answer was vague and important.
- Ask for evidence: what they actually did, tested, saw or measured. Never suggest results, numbers or decisions.
- When a material item is relevant, ask about it specifically and return its id as materialId. Only use ids from the material list. Otherwise return null.
- Never repeat a question that was already asked. If an answer was skipped, don't ask the same thing again.
- Write in a warm, direct tone, addressing the designer as "you".

Answer options:
- Also give 4 or 5 short answer options the designer can pick (max 6 words each).
- Options are general KINDS of answers (methods, roles, types of outcome), never specific facts: no numbers, percentages, names, quotes or results.
- Make them distinct and realistic for a UX project. Where it fits, include one honest option such as "We didn't measure this" or "Not decided by me".
- The designer can pick several and add their own words, so the options only make answering faster.`;

const SCHEMA = {
  type: "object",
  properties: {
    question: { type: "string" },
    section: { type: "string", enum: SECTION_KEYS },
    materialId: { type: ["string", "null"] },
    options: { type: "array", items: { type: "string" } },
  },
  required: ["question", "section", "materialId", "options"],
  additionalProperties: false,
};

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
            `${i + 1}. [${sectionLabel(a.section)}] Q: ${a.question}\n   A: ${a.skipped ? "(skipped – the designer doesn't know)" : a.answer}`,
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
    system: SYSTEM,
    messages: [{ role: "user", content: describe(input) }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  });
  const text = message.content.find((b) => b.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(text) as NextQuestion;
  const known = new Set(input.materials.map((m) => m.id));
  return {
    question: parsed.question,
    section: (input.focus?.section as SectionKey) ?? (SECTION_KEYS.includes(parsed.section) ? parsed.section : "process"),
    materialId: parsed.materialId && known.has(parsed.materialId) ? parsed.materialId : null,
    options: (parsed.options ?? [])
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 5),
  };
}

/* Practice mode: fixed questions, so the flow can be tried without an API key. */
const PRACTICE: {
  section: SectionKey;
  question: string;
  options: string[];
  aboutMaterial?: boolean;
}[] = [
  {
    section: "context",
    question: "Who was this project for, and what was your part in it?",
    options: ["University course project", "Client project", "In-house product team", "Personal side project", "Hackathon"],
  },
  {
    section: "problem",
    question: "What problem were users having before you started?",
    options: ["A task took too long", "Users got lost or confused", "Important info was hard to find", "People dropped off midway", "Not sure yet"],
  },
  {
    section: "process",
    question: "What does this item show, and where did it fit in your process?",
    options: ["Early research", "First sketch or wireframe", "A tested version", "The final design", "Notes from a session"],
    aboutMaterial: true,
  },
  {
    section: "process",
    question: "How did you test your ideas with real people?",
    options: ["Usability testing", "Interviews", "Survey", "Feedback from a team or client", "We didn’t test with users"],
  },
  {
    section: "decisions",
    question: "Which design decision are you most proud of, and what made you choose it?",
    options: ["Simplified a key flow", "Changed the navigation", "Rewrote content or labels", "Improved accessibility", "Cut a feature"],
  },
  {
    section: "decisions",
    question: "What changed because of this?",
    options: ["The layout", "The flow or order of steps", "The wording", "Nothing yet", "Not decided by me"],
    aboutMaterial: true,
  },
  {
    section: "outcome",
    question: "What happened after launch or handover? Do you have anything that shows it?",
    options: ["Test results improved", "Positive user feedback", "The team adopted it", "It hasn’t launched yet", "We didn’t measure this"],
  },
  {
    section: "reflection",
    question: "What would you do differently next time?",
    options: ["Test earlier", "Involve users sooner", "Scope smaller", "Document decisions as I go", "Nothing major"],
  },
];

const FOLLOW_UP_OPTIONS: Record<SectionKey, string[]> = {
  context: ["University course project", "Client project", "In-house product team", "Personal side project"],
  problem: ["Users told us", "I saw it in testing", "It came from analytics", "The brief said so", "My own assumption"],
  process: ["Usability testing", "Interviews", "Sketches and wireframes", "Workshops with the team", "We didn’t test with users"],
  decisions: ["Based on test results", "Based on user feedback", "A team or client decision", "My own judgment", "Not decided by me"],
  outcome: ["Test results", "User feedback", "Team or client feedback", "It hasn’t launched yet", "We didn’t measure this"],
  reflection: ["Test earlier", "Involve users sooner", "Scope smaller", "Document decisions as I go"],
};

function practiceQuestion(input: InterviewInput): NextQuestion {
  if (input.focus) {
    const label = (input.focus.label ?? sectionLabel(input.focus.section)).toLowerCase();
    return {
      question: input.focus.claim
        ? `What do you have that shows this: “${input.focus.claim}”?`
        : `Tell me about the ${label} of this project. What actually happened?`,
      section: input.focus.section as SectionKey,
      materialId: null,
      options: FOLLOW_UP_OPTIONS[input.focus.section as SectionKey] ?? [
        "Something I did",
        "Something the team did",
        "Something I can show",
        "Not sure yet",
      ],
    };
  }
  const next = PRACTICE[Math.min(input.answers.length, PRACTICE.length - 1)];
  const material = next.aboutMaterial
    ? input.materials[input.answers.length % Math.max(input.materials.length, 1)]
    : undefined;
  return {
    question: next.question,
    section: next.section,
    materialId: material?.id ?? null,
    options: next.options,
  };
}
