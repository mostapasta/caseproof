// The case study draft and its evidence flags. Shared by the browser and the server.
import type { SectionKey } from "./sections";

// A source is either an interview answer or a material item: "answer:<id>" or "material:<id>".
export type SourceRef = `answer:${string}` | `material:${string}`;

export type Sentence = {
  id: string;
  text: string;
  sources: SourceRef[];
  placeholder?: boolean; // "[Describe how you tested this]" – the section has no information yet
};

export type Flag = {
  id: string;
  section: SectionKey;
  sentenceId: string | null; // null when the whole section is empty
  kind: "unsupported" | "empty";
  claim: string;
  reason: string;
  suggestion: string; // what the designer could do, in plain words
  rewrite?: string; // a softer, more honest version of the sentence ("" when nothing can be kept)
  status: "open" | "fixed";
};

export type Draft = {
  projectId: string;
  sections: Record<SectionKey, Sentence[]>;
  flags: Flag[];
  order?: SectionKey[]; // the designer's order for the finished case study
  theme?: string; // the look chosen on the export screen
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
  }[];
  materials: { id: string; type: "image" | "text"; name: string; caption: string; text?: string }[];
};

export type ProjectPayload = { name: string; role: string; timeframe: string };
