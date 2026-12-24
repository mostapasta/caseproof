// The case study draft and its evidence flags. Shared by the browser and the server.
import { SECTION_DEFS, sectionLabel, sectionsOf, type Phase } from "./sections";

// A source is either an interview answer or a material item: "answer:<id>" or "material:<id>".
export type SourceRef = `answer:${string}` | `material:${string}`;

export type Sentence = {
  id: string;
  text: string;
  sources: SourceRef[];
  placeholder?: boolean; // "[Describe how you tested this]" – the section has no information yet
  phase?: string; // in the Design process section: research, define, design or testing
};

export type Flag = {
  id: string;
  section: string; // a built-in section key, or "custom-…" for one the designer added
  sentenceId: string | null; // null when the whole section is empty
  kind: "unsupported" | "empty";
  claim: string;
  reason: string;
  suggestion: string; // what the designer could do, in plain words
  rewrite?: string; // a softer, more honest version of the sentence ("" when nothing can be kept)
  status: "open" | "fixed";
};

/* Visuals for one section of the finished case study */
export type Illustration =
  | { kind: "svg"; svg: string; ai: boolean; brief?: string } // drawn by AI, or generated artwork
  | { kind: "image"; dataUrl: string; name: string }; // the designer's own illustration

export type Visual = {
  headline?: string; // a short insight headline from the section's own words
  steps?: { title: string; text: string }[]; // the process, step by step (designer's own steps only)
  illustration?: Illustration | null;
  images?: string[]; // screenshots shown in this section; leave out for automatic
};

export type Draft = {
  projectId: string;
  sections: Record<string, Sentence[]>;
  flags: Flag[];
  structure?: string; // the story structure (classic, process, short); empty = classic
  order?: string[]; // the designer's order for the finished case study
  custom?: { key: string; label: string }[]; // sections the designer added
  hidden?: string[]; // sections the designer removed (kept, so they can be added back)
  theme?: string; // the look chosen on the export screen
  layout?: "editorial" | "minimal"; // the case study layout
  cover?: string; // material id of the cover image, "none" for no cover, empty for automatic
  visuals?: Record<string, Visual>; // per section; "gallery" holds the gallery's own choice
  hiddenImages?: string[]; // screenshots the designer took out of the case study
  createdAt: number;
  updatedAt: number;
};

/* What the browser sends to the AI routes */
export type SourcePayload = {
  answers: {
    id: string;
    question: string;
    section: string;
    text: string;
    skipped: boolean;
    materialId: string | null;
    phase?: string;
  }[];
  materials: { id: string; type: "image" | "pdf" | "link" | "text"; name: string; caption: string; text?: string }[];
};

export type ProjectPayload = { name: string; role: string; timeframe: string; structure?: string; phases?: Phase[] };

/* ---------- Sections of a draft: the six built-in ones plus any the designer added ---------- */
export type SectionInfo = { key: string; label: string; custom: boolean };

/** Every section, in the designer's order, including removed ones. */
export function allSections(draft: Pick<Draft, "order" | "custom" | "structure">): SectionInfo[] {
  const list: SectionInfo[] = [
    ...sectionsOf(draft.structure).map((s) => ({ key: s.key, label: s.label, custom: false })),
    ...(draft.custom ?? []).map((c) => ({ ...c, custom: true })),
  ];
  const order = (draft.order ?? []).filter((k) => list.some((s) => s.key === k));
  const keys = [...order, ...list.map((s) => s.key).filter((k) => !order.includes(k))];
  return keys.map((k) => list.find((s) => s.key === k)!);
}

/** The sections that are in the case study (not removed), in order. */
export function visibleSections(draft: Pick<Draft, "order" | "custom" | "hidden" | "structure">): SectionInfo[] {
  return allSections(draft).filter((s) => !(draft.hidden ?? []).includes(s.key));
}

export function labelFor(draft: Pick<Draft, "custom">, key: string) {
  return draft.custom?.find((c) => c.key === key)?.label ?? sectionLabel(key);
}

/** Labels for every section, to send to the AI. */
export function labelsOf(draft: Pick<Draft, "custom">): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(SECTION_DEFS).map(([k, d]) => [k, d.label]),
    ...(draft.custom ?? []).map((c) => [c.key, c.label]),
  ]);
}
