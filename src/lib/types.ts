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
