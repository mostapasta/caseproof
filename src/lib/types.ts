// The step a project is on, in the order of the user flow.
export type Step = "upload" | "interview" | "draft" | "export";

export const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "Upload material" },
  { key: "interview", label: "AI interview" },
  { key: "draft", label: "Review draft" },
  { key: "export", label: "Export" },
];

export type Project = {
  id: string;
  name: string;
  role: string;
  timeframe: string;
  step: Step;
  createdAt: number;
  updatedAt: number;
};

// One piece of evidence: an image or a pasted text note.
export type Material = {
  id: string;
  projectId: string;
  type: "image" | "text";
  name: string;
  caption: string;
  text?: string; // for notes
  file?: Blob; // for images
  createdAt: number;
};

export const MAX_ITEMS = 20;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg"];

// One interview question and the designer's answer.
export type Answer = {
  id: string;
  projectId: string;
  question: string;
  section: string;
  materialId: string | null;
  options: string[]; // suggested kinds of answers the designer can pick
  picked: string[]; // the options they picked
  text: string; // the full answer: picked options + their own words
  status: "open" | "answered" | "skipped";
  fromDraft?: boolean; // asked with "Answer more" on the draft screen
  raw?: string; // the designer's own quick answer, when AI wrote it up into sentences
  createdAt: number;
};

export const INTERVIEW_LENGTH = 8;
export const INTERVIEW_MAX = 10;
