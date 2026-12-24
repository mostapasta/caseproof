// The six sections every CaseProof case study follows.
export const SECTIONS = [
  { key: "context", label: "Context" },
  { key: "problem", label: "Problem" },
  { key: "process", label: "Process" },
  { key: "decisions", label: "Key decisions" },
  { key: "outcome", label: "Outcome" },
  { key: "reflection", label: "Reflection" },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];

export const SECTION_KEYS = SECTIONS.map((s) => s.key) as SectionKey[];

export function sectionLabel(key: string) {
  return SECTIONS.find((s) => s.key === key)?.label ?? key;
}
