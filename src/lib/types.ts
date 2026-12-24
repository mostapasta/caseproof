import { questionPlan, type MethodKey, type Phase, type StructureKey } from "./sections";
// The step a project is on, in the order of the user flow.
export type Step = "upload" | "interview" | "draft" | "export";

export const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "Gather" },
  { key: "interview", label: "Tell" },
  { key: "draft", label: "Shape" },
  { key: "export", label: "Share" },
];

export type Project = {
  id: string;
  name: string;
  role: string;
  timeframe: string;
  structure?: StructureKey; // the story structure chosen at the start; empty = classic
  method?: MethodKey; // the design process followed (Design process structure)
  phases?: Phase[]; // its phases, saved with the project (custom names included)
  step: Step;
  flow?: "read"; // started on the one-screen Start: Vera reads the work first
  createdAt: number;
  updatedAt: number;
};

// One piece of evidence: an image, a PDF, a link, or a pasted text note.
export type Material = {
  id: string;
  projectId: string;
  type: MaterialType;
  name: string;
  caption: string;
  text?: string; // for notes; for links, the page text once Vera has read it
  file?: Blob; // for images and PDFs
  url?: string; // for links
  createdAt: number;
};

export type MaterialType = "image" | "pdf" | "link" | "text";

export const MAX_ITEMS = 20;
export const MAX_LINKS = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg"];
export const PDF_TYPE = "application/pdf";

// One interview question and the designer's answer.
export type Answer = {
  id: string;
  projectId: string;
  question: string;
  section: string;
  phase?: string; // which phase of the Design process this question is about
  materialId: string | null;
  options: string[]; // suggested kinds of answers the designer can pick
  picked: string[]; // the options they picked
  text: string; // the full answer: picked options + their own words
  status: "open" | "answered" | "skipped";
  fromDraft?: boolean; // asked with "Answer more" on the draft screen
  raw?: string; // the designer's own quick answer, when AI wrote it up into sentences
  createdAt: number;
};

/** How many questions the interview plans for this project, and the most it asks. */
export function interviewLength(project: Pick<Project, "structure" | "phases">) {
  const length = questionPlan(project.structure, project.phases).length;
  return { length, max: length + 2 };
}
