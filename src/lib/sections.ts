// Story structures: which sections a Vera case study has, in which order.
// Every section has a label, a layout kind (how the finished page shows it), a guide for the AI
// and practice-mode questions.

export type SectionKey = string;
export type Kind = "intro" | "statement" | "steps" | "cards" | "highlight" | "list" | "phases";

type Practice = { question: string; options: string[]; aboutMaterial?: boolean; phase?: PhaseKey };
type Def = { label: string; kind: Kind; beat: Beat; guide: string; practice: Practice[] };

// The story arc every structure follows, whatever its sections are called
export type Beat = "The beginning" | "The challenge" | "The journey" | "Turning points" | "The ending" | "Looking back";

export const SECTION_DEFS: Record<string, Def> = {
  /* Classic */
  context: {
    beat: "The beginning",
    label: "Context",
    kind: "intro",
    guide: "who the project was for, the team, and the designer's role",
    practice: [
      {
        question: "Let’s start at the beginning: what was this project, and where did you come in?",
        options: ["University course project", "Client project", "In-house product team", "Personal side project", "Hackathon"],
      },
    ],
  },
  problem: {
    beat: "The challenge",
    label: "Problem",
    kind: "statement",
    guide: "what was going wrong for users or the business before the work started",
    practice: [
      {
        question: "What was going wrong for people before you started? Tell me about a moment you noticed it.",
        options: ["A task took too long", "Users got lost or confused", "Important info was hard to find", "People dropped off midway", "Not sure yet"],
      },
    ],
  },
  process: {
    beat: "The journey",
    label: "Process",
    kind: "steps",
    guide: "what the designer actually did, step by step, and how ideas were tested",
    practice: [
      {
        question: "This one is from your material. What was happening when you made it?",
        options: ["Early research", "First sketch or wireframe", "A tested version", "The final design", "Notes from a session"],
        aboutMaterial: true,
      },
      {
        question: "When you showed your ideas to real people, what happened?",
        options: ["Usability testing", "Interviews", "Survey", "Feedback from a team or client", "We didn’t test with users"],
      },
    ],
  },
  decisions: {
    beat: "Turning points",
    label: "Key decisions",
    kind: "cards",
    guide: "the important design decisions, and why they were made",
    practice: [
      {
        question: "What was the biggest decision you made, and what made you choose it?",
        options: ["Simplified a key flow", "Changed the navigation", "Rewrote content or labels", "Improved accessibility", "Cut a feature"],
      },
      {
        question: "What changed because of this one?",
        options: ["The layout", "The flow or order of steps", "The wording", "Nothing yet", "Not decided by me"],
        aboutMaterial: true,
      },
    ],
  },
  outcome: {
    beat: "The ending",
    label: "Outcome",
    kind: "highlight",
    guide: "what happened after launch or handover, and what shows it",
    practice: [
      {
        question: "How did it end? What changed, and do you have anything that shows it?",
        options: ["Test results improved", "Positive user feedback", "The team adopted it", "It hasn’t launched yet", "We didn’t measure this"],
      },
    ],
  },
  reflection: {
    beat: "Looking back",
    label: "Reflection",
    kind: "list",
    guide: "what the designer learned and would do differently",
    practice: [
      {
        question: "Looking back, what would you do differently next time?",
        options: ["Test earlier", "Involve users sooner", "Scope smaller", "Document decisions as I go", "Nothing major"],
      },
    ],
  },

  /* Design process */
  overview: {
    beat: "The beginning",
    label: "Overview",
    kind: "intro",
    guide: "the project in short: what it is, who it was for, the team, timeline and the designer's role",
    practice: [
      {
        question: "Let’s start at the beginning: what was this project, and what was your role in it?",
        options: ["University course project", "Client project", "In-house product team", "Personal side project", "Solo designer"],
      },
    ],
  },
  research: {
    beat: "The journey",
    label: "Research",
    kind: "cards",
    guide: "the research the designer actually did (interviews, surveys, competitor analysis, desk research) and what they learned",
    practice: [
      {
        question: "What did you do to understand the people you designed for, and what surprised you?",
        options: ["User interviews", "Survey", "Competitor analysis", "An assumption was wrong", "We skipped research"],
      },
    ],
  },
  define: {
    beat: "The journey",
    label: "Define",
    kind: "cards",
    guide: "how the designer framed the problem: personas, journeys, problem statements, how-might-we questions",
    practice: [
      {
        question: "How did everything you learned turn into one clear problem to solve?",
        options: ["Personas", "User journey map", "Problem statement", "How-might-we questions", "Talked it through with the team"],
      },
    ],
  },
  design: {
    beat: "The journey",
    label: "Design",
    kind: "steps",
    guide: "how the design took shape: sketches, user flows, wireframes, iterations and prototypes",
    practice: [
      {
        question: "This one is from your material. What were you trying here, and where did it go next?",
        options: ["Early sketch", "User flow", "Wireframe", "Prototype", "Final screen"],
        aboutMaterial: true,
      },
      {
        question: "What was the hardest part of designing it, and how did you get past it?",
        options: ["Too many ideas at once", "A tricky constraint", "Conflicting feedback", "Time pressure", "Nothing major"],
      },
    ],
  },
  testing: {
    beat: "The journey",
    label: "Testing",
    kind: "list",
    guide: "how the design was tested, what was found and what was changed because of it",
    practice: [
      {
        question: "When people tried your design, what happened, and what did you change?",
        options: ["Usability testing", "A/B test", "Feedback from classmates or team", "Expert review", "We didn’t test yet"],
      },
    ],
  },

  /* Design process: one section, four phases inside it */
  designprocess: {
    beat: "The journey",
    label: "Design process",
    kind: "phases",
    guide:
      "how the work was done, in up to four phases: Research & Discovery (interviews, surveys, competitor analysis, insights), Define & Ideate (personas, user journeys, problem statements, brainstorming), Design & Prototyping (wireframes, user flows, iterations, prototypes), Testing & Validation (usability testing, findings, improvements). Only the phases the designer actually did",
    practice: [
      {
        phase: "research",
        question: "What did you do to understand the people you designed for, and what surprised you?",
        options: ["User interviews", "Survey", "Competitor analysis", "An assumption was wrong", "We skipped research"],
      },
      {
        phase: "define",
        question: "How did everything you learned turn into one clear problem to solve?",
        options: ["Personas", "User journey map", "Problem statement", "Brainstorming", "Talked it through with the team"],
      },
      {
        phase: "design",
        question: "This one is from your material. What were you trying here, and where did it go next?",
        options: ["User flow", "Wireframe", "A design iteration", "Prototype", "Final screen"],
        aboutMaterial: true,
      },
      {
        phase: "testing",
        question: "When people tried your design, what happened, and what did you change?",
        options: ["Usability testing", "Feedback from classmates or team", "Expert review", "Changed the design after", "We didn’t test yet"],
      },
    ],
  },

  /* Short */
  approach: {
    beat: "The journey",
    label: "What I did",
    kind: "steps",
    guide: "what the designer did to solve the problem, in a few steps",
    practice: [
      {
        question: "This one is from your material. What was happening when you made it?",
        options: ["Research", "Sketches", "Wireframes", "A prototype", "The final design"],
        aboutMaterial: true,
      },
      {
        question: "Walk me through what you did, step by step. What happened next?",
        options: ["Talked to users", "Mapped the flow", "Designed new screens", "Tested a prototype", "Iterated on feedback"],
      },
    ],
  },
  result: {
    beat: "The ending",
    label: "Result",
    kind: "highlight",
    guide: "what changed in the end, and what shows it",
    practice: [
      {
        question: "How did it end? What changed for people or for the team?",
        options: ["Users finished the task faster", "Positive feedback", "The team shipped it", "It hasn’t launched yet", "We didn’t measure this"],
      },
      {
        question: "Looking back, what would you do differently next time?",
        options: ["Test earlier", "Involve users sooner", "Scope smaller", "Nothing major"],
      },
    ],
  },
};

/* The four phases inside the Design process section */
export type PhaseKey = "research" | "define" | "design" | "testing";
export const PHASES: { key: PhaseKey; label: string; hint: string }[] = [
  { key: "research", label: "Research & Discovery", hint: "Interviews, surveys, competitor analysis, and insights" },
  { key: "define", label: "Define & Ideate", hint: "Personas, user journeys, problem statements, and brainstorming" },
  { key: "design", label: "Design & Prototyping", hint: "Wireframes, user flows, design iterations, and prototypes" },
  { key: "testing", label: "Testing & Validation", hint: "Usability testing, findings, and design improvements" },
];
export const PHASE_KEYS = PHASES.map((p) => p.key);
export const phaseLabel = (k?: string) => PHASES.find((p) => p.key === k)?.label ?? "";

export type StructureKey = "classic" | "process" | "short";

export const STRUCTURES: {
  key: StructureKey;
  label: string;
  hint: string;
  best: string;
  sections: string[];
  length: number; // planned interview questions
}[] = [
  {
    key: "classic",
    label: "Classic",
    hint: "The story recruiters read in two minutes.",
    best: "Most projects",
    sections: ["context", "problem", "process", "decisions", "outcome", "reflection"],
    length: 8,
  },
  {
    key: "process",
    label: "Design process",
    hint: "Your process in four phases, from research to testing.",
    best: "Projects with research and testing",
    sections: ["overview", "problem", "designprocess", "decisions", "outcome", "reflection"],
    length: 10,
  },
  {
    key: "short",
    label: "Short",
    hint: "Problem, what you did, the result. Done in minutes.",
    best: "Small projects and quick portfolio pieces",
    sections: ["problem", "approach", "result"],
    length: 5,
  },
];

export function structureOf(key?: string) {
  return STRUCTURES.find((s) => s.key === key) ?? STRUCTURES[0];
}

/** The sections of a structure, in order. */
export function sectionsOf(key?: string) {
  return structureOf(key).sections.map((k) => ({ key: k, label: SECTION_DEFS[k].label }));
}

/** The classic six, for older code and projects made before structures existed. */
export const SECTIONS = sectionsOf("classic");
export const SECTION_KEYS = Object.keys(SECTION_DEFS);

export function isBuiltIn(key: string) {
  return key in SECTION_DEFS;
}

export function sectionLabel(key: string) {
  return SECTION_DEFS[key]?.label ?? key;
}

export function kindOf(key: string): Kind {
  return SECTION_DEFS[key]?.kind ?? "intro";
}

export function guideOf(key: string) {
  return SECTION_DEFS[key]?.guide ?? "";
}

export function beatOf(key: string): string {
  return SECTION_DEFS[key]?.beat ?? "Your story";
}
