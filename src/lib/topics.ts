// The parts of a strong UX case study. Used by the Start screen's outline chips,
// by the analyst to sort what it finds, and by practice mode.

export type TopicKey =
  | "overview"
  | "problem"
  | "users"
  | "research"
  | "competitors"
  | "process"
  | "decisions"
  | "testing"
  | "outcome"
  | "reflection";

export const TOPICS: { label: string; key: TopicKey; hint: string; words: RegExp }[] = [
  { label: "Overview", key: "overview", hint: "What the project is, for whom, and your role", words: /\b(overview|about the project|the project is)\b/i },
  { label: "Problem", key: "problem", hint: "What wasn’t working, and for whom", words: /\b(problem|pain ?points?|struggl|frustrat|gave up|couldn.?t|challenge)/i },
  { label: "Users & personas", key: "users", hint: "Who you designed for", words: /\b(personas?|users?|target group|audience|students?|customers?)\b/i },
  { label: "Research", key: "research", hint: "Interviews, surveys, what you learned", words: /\b(research|interview|survey|observ|insight|found that|learned)/i },
  { label: "Competitive analysis", key: "competitors", hint: "Which products you compared, and what you took from them", words: /\b(competit|benchmark|compared|other apps|alternatives)/i },
  { label: "Design process", key: "process", hint: "Ideas, sketches, wireframes, prototypes, iterations", words: /\b(sketch|wireframe|prototyp|iterat|journey map|user flow|ideat|brainstorm)/i },
  { label: "Key decisions", key: "decisions", hint: "What you chose, and why", words: /\b(decid|decision|chose|instead of|replaced|trade-?off)/i },
  { label: "Testing", key: "testing", hint: "How you tested, and what changed after", words: /\b(usability|tested|testing|test with|feedback|SUS|UEQ)\b/i },
  { label: "Outcome", key: "outcome", hint: "What happened in the end: results, launch, feedback", words: /\b(outcome|result|launched|shipped|improv|increase|reduc)/i },
  { label: "Reflection", key: "reflection", hint: "What you learned, and what you’d do differently", words: /\b(reflect|next time|differently|i learned|lesson)/i },
];

export const TOPIC_KEYS = TOPICS.map((t) => t.key);
export const topicLabel = (key: string) => TOPICS.find((t) => t.key === key)?.label ?? key;
export const headingOf = (label: string) => `${label}:`;

/** The topic a piece of text is most likely about, by its words. */
export function guessTopic(text: string): TopicKey {
  // later topics are more specific, so check them first
  for (const t of [...TOPICS].reverse()) if (t.words.test(text)) return t.key;
  return "overview";
}

/** Quick answers for "Tell Vera more": kinds of answers, never facts. The designer picks and adds their own words. */
export const GAP_OPTIONS: Record<TopicKey, string[]> = {
  overview: ["A university project", "A client project", "A personal side project", "A team project"],
  problem: ["Users got stuck or gave up", "Information was scattered", "The old process took too long", "Users made mistakes"],
  users: ["Students", "First-time users", "Busy professionals", "People with a specific need"],
  research: ["User interviews", "A survey", "Observing people", "Desk research"],
  competitors: ["Compared similar apps", "Looked at what users use today", "No direct competitors", "I didn't compare"],
  process: ["Sketches and wireframes", "A journey map", "A clickable prototype", "Several iterations"],
  decisions: ["Simplified the flow", "Cut a feature", "Changed it after feedback", "Chose one concept over others"],
  testing: ["Usability tests", "Feedback from classmates", "A/B comparison", "We didn't test it yet"],
  outcome: ["Presented it to stakeholders", "It was launched", "Positive feedback from users", "We didn't measure it"],
  reflection: ["I'd test earlier", "I'd involve users sooner", "I learned to simplify", "I'd plan the scope better"],
};

/** Vera's question for a part of the story that's missing (used when the designer adds a part back). */
export const GAP_QUESTIONS: Record<TopicKey, { question: string; why: string }> = {
  overview: { question: "In one or two sentences, what is the project and who is it for?", why: "Recruiters decide in seconds whether to keep reading." },
  problem: { question: "What problem were people having before your design?", why: "A clear problem makes every decision after it make sense." },
  users: { question: "Who did you design for, and what did they need?", why: "It shows you design for real people, not for yourself." },
  research: { question: "How did you learn about the people you designed for?", why: "Research shows your decisions are grounded." },
  competitors: { question: "Which products did you compare, and what did you learn from them?", why: "It shows you know the landscape." },
  process: { question: "Walk me through how you got from the first idea to the final design.", why: "Recruiters hire your process, not just your screens." },
  decisions: { question: "What was one important decision you made, and why?", why: "Decisions show how you think." },
  testing: { question: "Did you test your design with anyone? What happened?", why: "Testing shows you check your work with real people." },
  outcome: { question: "What happened in the end: results, feedback, or what shipped?", why: "The ending is what recruiters remember." },
  reflection: { question: "What would you do differently next time?", why: "Reflection shows you grow from your work." },
};
