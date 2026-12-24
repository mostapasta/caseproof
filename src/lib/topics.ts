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
