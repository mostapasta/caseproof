// Looks for the finished case study. Each theme frames every screenshot the same way,
// so a page of mixed screenshots still looks like one consistent piece.
export type ThemeKey = "paper" | "ink" | "sand" | "sage";

export type Theme = {
  key: ThemeKey;
  label: string;
  bg: string;
  fg: string;
  muted: string;
  line: string;
  stage: [string, string]; // soft gradient behind each image
  frame: string; // device / window frame colour
  heading: string; // CSS font stack for headings
  palette: [string, string, string, string, string]; // illustrations: ink, accent, accent 2, soft, light
};

const sans = `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
const serif = `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;

export const THEMES: Theme[] = [
  { key: "paper", label: "Paper", bg: "#ffffff", fg: "#16181d", muted: "#5b6070", line: "#e3e3de", stage: ["#f5f5f2", "#ebebe6"], frame: "#16181d", heading: sans, palette: ["#16181d", "#f5c518", "#8da2fb", "#e3e3de", "#ffffff"] },
  { key: "ink", label: "Ink", bg: "#121316", fg: "#f3f3f0", muted: "#a2a6b2", line: "#2a2c33", stage: ["#1e2026", "#2a2d35"], frame: "#3a3d46", heading: sans, palette: ["#f3f3f0", "#f5c518", "#8b97ff", "#3a3d46", "#1e2026"] },
  { key: "sand", label: "Sand", bg: "#fbf8f3", fg: "#2a2420", muted: "#6f655c", line: "#e8e0d4", stage: ["#f1e7d8", "#e6d6bf"], frame: "#2a2420", heading: serif, palette: ["#2a2420", "#e8743b", "#f2b84b", "#e6d6bf", "#fbf8f3"] },
  { key: "sage", label: "Sage", bg: "#f7f9f7", fg: "#18211c", muted: "#57655c", line: "#dde5df", stage: ["#e3ece5", "#cfdcd3"], frame: "#18211c", heading: sans, palette: ["#18211c", "#4f9a74", "#f2c14e", "#cfdcd3", "#f7f9f7"] },
];

export const theme = (key?: string) => THEMES.find((t) => t.key === key) ?? THEMES[0];
