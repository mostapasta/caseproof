// The Recruiter check: what a recruiter looks for in a UX case study, checked against the story.
// Simple rules, no AI: free, instant, and it updates as the designer edits.
import type { Story } from "./story";
import type { TopicKey } from "./topics";

export type Check = {
  id: string;
  label: string;
  why: string; // why recruiters care, in one line
  ok: boolean;
  weight: number;
  note?: string; // what Vera saw, e.g. "2 numbers"
  topic?: TopicKey; // the part of the story that fixes it
};

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function recruiterCheck(story: Story) {
  const shown = story.sections.filter((s) => !s.hidden && s.kind === "text");
  const has = (t: TopicKey) => shown.some((s) => s.topic === t && (s.lines.length > 0 || s.metrics.length > 0 || s.stages.length > 0 || s.personas.length > 0 || s.competitors.length > 0));
  const text = [story.tagline?.text ?? "", ...shown.flatMap((s) => [s.headline, ...s.lines.map((l) => l.text), ...s.stages.map((x) => `${x.name} ${x.what}`)])].join(" ");
  const total = words(text);
  const metrics = shown.reduce((n, s) => n + s.metrics.length, 0);
  const screens = new Set([...story.cover, ...shown.flatMap((s) => s.screens)]).size;
  const firstPerson = (text.match(/\b(I|I'm|I’ve|I've|my|me)\b/g) ?? []).length;

  const checks: Check[] = [
    { id: "problem", label: "A clear problem", why: "Every decision after it only makes sense if the problem is clear.", ok: has("problem"), weight: 12, topic: "problem" },
    { id: "role", label: "Your role is clear", why: "Recruiters hire you, not your team: say what you did.", ok: Boolean(story.meta.role.trim()), weight: 10, note: story.meta.role || undefined },
    { id: "you", label: "Your own contribution", why: "Write “I” for what you did yourself, not only “we”.", ok: firstPerson >= 2, weight: 6, note: firstPerson ? `“I” or “my” ${firstPerson}×` : "only “we” so far" },
    { id: "research", label: "Research", why: "It shows your decisions are grounded in real people.", ok: has("research") || has("users"), weight: 10, topic: "research" },
    { id: "process", label: "Your process", why: "Recruiters hire your process, not just your final screens.", ok: has("process"), weight: 10, topic: "process" },
    { id: "decisions", label: "Key decisions, with reasons", why: "Decisions and their “why” show how you think.", ok: has("decisions"), weight: 10, topic: "decisions" },
    { id: "testing", label: "Evidence of testing", why: "It shows you check your work with real people.", ok: has("testing"), weight: 10, topic: "testing" },
    { id: "outcome", label: "An outcome", why: "The ending is what recruiters remember.", ok: has("outcome"), weight: 10, topic: "outcome" },
    { id: "numbers", label: "Numbers that prove it", why: "Two or more real numbers make the story believable.", ok: metrics >= 2, weight: 8, note: `${metrics} ${metrics === 1 ? "number" : "numbers"}` },
    { id: "screens", label: "Real screens", why: "Recruiters want to see the work itself.", ok: screens >= 2, weight: 6, note: `${screens} ${screens === 1 ? "screen" : "screens"}` },
    { id: "reflection", label: "A reflection", why: "It shows you learn and grow from your work.", ok: has("reflection"), weight: 5, topic: "reflection" },
    {
      id: "length",
      label: "Quick to read",
      why: "Most recruiters skim for 2–3 minutes: about 300–1,200 words.",
      ok: total >= 250 && total <= 1300,
      weight: 3,
      note: `${total} words${total < 250 ? ", a bit thin" : total > 1300 ? ", a bit long" : ""}`,
    },
  ];
  const max = checks.reduce((n, c) => n + c.weight, 0);
  const score = Math.round((checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0) / max) * 100);
  const verdict = score >= 85 ? "Ready to send" : score >= 65 ? "Almost there" : "Needs work";
  return { checks, score, verdict };
}
