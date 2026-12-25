// Where a project is: Vera reading the work ("upload"), or the case study page ("draft").
// Older projects may still say "interview" or "export"; they are moved to "upload" when opened.
export type Step = "upload" | "interview" | "draft" | "export";

export type Project = {
  id: string;
  name: string;
  role: string;
  timeframe: string;
  step: Step;
  flow?: "read"; // Vera reads the work first (older projects without it are read again once)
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

// Something the designer told Vera to fill a missing part ("Tell Vera more").
export type Answer = {
  id: string;
  projectId: string;
  question: string;
  section: string;
  materialId: string | null;
  options: string[]; // quick answers offered
  picked: string[]; // the ones they picked
  text: string; // their full answer
  status: "open" | "answered" | "skipped";
  raw?: string;
  createdAt: number;
};
