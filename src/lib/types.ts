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
