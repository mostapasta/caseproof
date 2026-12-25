// The case study's design: colours, fonts, shape and layout choices.
// Templates are complete designs; Vera can also make a custom one. Every value is checked here,
// so whatever the AI asks for, the page stays readable and well put together.
import { THEMES } from "./themes";

export type FontKey =
  | "inter"
  | "inter-tight"
  | "manrope"
  | "dm-sans"
  | "plus-jakarta"
  | "space-grotesk"
  | "syne"
  | "ibm-plex-sans"
  | "fraunces"
  | "instrument-serif"
  | "playfair"
  | "dm-serif";

/** The fonts Vera may use: Google Fonts that read well and pair well */
export const FONTS: Record<FontKey, { label: string; css: string; google: string; serif?: boolean }> = {
  inter: { label: "Inter", css: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`, google: "Inter:wght@400;500;600;700" },
  "inter-tight": { label: "Inter Tight", css: `"Inter Tight", Inter, sans-serif`, google: "Inter+Tight:wght@400;500;600;700;800" },
  manrope: { label: "Manrope", css: `Manrope, Inter, sans-serif`, google: "Manrope:wght@400;500;600;700;800" },
  "dm-sans": { label: "DM Sans", css: `"DM Sans", Inter, sans-serif`, google: "DM+Sans:wght@400;500;600;700;800" },
  "plus-jakarta": { label: "Plus Jakarta Sans", css: `"Plus Jakarta Sans", Inter, sans-serif`, google: "Plus+Jakarta+Sans:wght@400;500;600;700;800" },
  "space-grotesk": { label: "Space Grotesk", css: `"Space Grotesk", Inter, sans-serif`, google: "Space+Grotesk:wght@400;500;600;700" },
  syne: { label: "Syne", css: `Syne, Inter, sans-serif`, google: "Syne:wght@500;600;700;800" },
  "ibm-plex-sans": { label: "IBM Plex Sans", css: `"IBM Plex Sans", Inter, sans-serif`, google: "IBM+Plex+Sans:wght@400;500;600;700" },
  fraunces: { label: "Fraunces", css: `Fraunces, Georgia, serif`, google: "Fraunces:ital,wght@0,400;0,500;0,600;0,700;1,400", serif: true },
  "instrument-serif": { label: "Instrument Serif", css: `"Instrument Serif", Georgia, serif`, google: "Instrument+Serif:ital@0;1", serif: true },
  playfair: { label: "Playfair Display", css: `"Playfair Display", Georgia, serif`, google: "Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400", serif: true },
  "dm-serif": { label: "DM Serif Display", css: `"DM Serif Display", Georgia, serif`, google: "DM+Serif+Display:ital@0;1", serif: true },
};
export const FONT_KEYS = Object.keys(FONTS) as FontKey[];

export type Style = {
  template: string; // which template it started from ("custom" when Vera made it)
  name: string; // shown in the Design menu
  colors: {
    bg: string;
    fg: string;
    muted: string;
    line: string;
    accent: string;
    stage0: string; // the soft background behind screens and cards
    stage1: string;
    frame: string; // device frames
  };
  display: FontKey; // headlines
  body: FontKey; // text
  weight: 400 | 500 | 600 | 700 | 800; // headline weight
  tracking: number; // headline letter spacing, em (-0.06 … 0.02)
  uppercase: boolean; // headlines and labels in capitals
  scale: number; // headline size (0.8 … 1.3)
  radius: number; // corner roundness in px (0 … 40)
  density: "tight" | "normal" | "airy";
  hero: "classic" | "centered" | "split";
  heads: "side" | "stacked"; // section labels beside or above the headline
  surfaces: "filled" | "outline" | "none"; // cards for numbers, process, personas
  stage: "gradient" | "flat" | "none"; // the area behind screens
  dividers: boolean; // thin lines between sections
  numbers: boolean; // 01/08 section numbers
};

const base = (s: Omit<Style, "template">, template: string): Style => ({ ...s, template });

/** Complete designs to start from */
export const TEMPLATES: { key: string; label: string; hint: string; style: Style }[] = [
  {
    key: "editorial",
    label: "Editorial",
    hint: "Serif headlines, warm paper, calm",
    style: base(
      {
        name: "Editorial",
        colors: { bg: "#fbf8f3", fg: "#2a2420", muted: "#6f655c", line: "#e8e0d4", accent: "#e8743b", stage0: "#f1e7d8", stage1: "#e6d6bf", frame: "#2a2420" },
        display: "instrument-serif",
        body: "inter",
        weight: 400,
        tracking: -0.02,
        uppercase: false,
        scale: 1,
        radius: 26,
        density: "normal",
        hero: "classic",
        heads: "side",
        surfaces: "filled",
        stage: "gradient",
        dividers: true,
        numbers: true,
      },
      "editorial",
    ),
  },
  {
    key: "minimal",
    label: "Minimal",
    hint: "White space, one thin sans, no boxes",
    style: base(
      {
        name: "Minimal",
        colors: { bg: "#ffffff", fg: "#111111", muted: "#7c7c7c", line: "#ececec", accent: "#111111", stage0: "#f5f5f5", stage1: "#f5f5f5", frame: "#111111" },
        display: "inter-tight",
        body: "inter",
        weight: 500,
        tracking: -0.04,
        uppercase: false,
        scale: 0.88,
        radius: 10,
        density: "airy",
        hero: "centered",
        heads: "stacked",
        surfaces: "none",
        stage: "flat",
        dividers: false,
        numbers: false,
      },
      "minimal",
    ),
  },
  {
    key: "swiss",
    label: "Swiss",
    hint: "Strict grid, bold caps, one red",
    style: base(
      {
        name: "Swiss",
        colors: { bg: "#f3f3ef", fg: "#0b0b0b", muted: "#555555", line: "#0b0b0b", accent: "#ff3b1f", stage0: "#e6e6e0", stage1: "#e6e6e0", frame: "#0b0b0b" },
        display: "inter-tight",
        body: "inter",
        weight: 800,
        tracking: -0.02,
        uppercase: true,
        scale: 1.05,
        radius: 0,
        density: "normal",
        hero: "classic",
        heads: "side",
        surfaces: "outline",
        stage: "flat",
        dividers: true,
        numbers: true,
      },
      "swiss",
    ),
  },
  {
    key: "bold",
    label: "Bold",
    hint: "Huge type, warm colour blocks",
    style: base(
      {
        name: "Bold",
        colors: { bg: "#fff4e6", fg: "#1c1206", muted: "#6b5843", line: "#efdcc1", accent: "#ff5a1f", stage0: "#ffd8b3", stage1: "#ffb184", frame: "#1c1206" },
        display: "syne",
        body: "dm-sans",
        weight: 800,
        tracking: -0.035,
        uppercase: false,
        scale: 1.22,
        radius: 30,
        density: "normal",
        hero: "split",
        heads: "stacked",
        surfaces: "filled",
        stage: "gradient",
        dividers: false,
        numbers: true,
      },
      "bold",
    ),
  },
  {
    key: "soft",
    label: "Soft",
    hint: "Rounded, pastel, friendly",
    style: base(
      {
        name: "Soft",
        colors: { bg: "#f7f6ff", fg: "#25223d", muted: "#6c6889", line: "#e4e1f6", accent: "#7a69ee", stage0: "#ebe8ff", stage1: "#dff2ee", frame: "#25223d" },
        display: "plus-jakarta",
        body: "plus-jakarta",
        weight: 700,
        tracking: -0.03,
        uppercase: false,
        scale: 0.95,
        radius: 36,
        density: "airy",
        hero: "centered",
        heads: "stacked",
        surfaces: "filled",
        stage: "gradient",
        dividers: false,
        numbers: false,
      },
      "soft",
    ),
  },
  {
    key: "studio",
    label: "Dark studio",
    hint: "Deep dark, glowing accent",
    style: base(
      {
        name: "Dark studio",
        colors: { bg: "#0d0e12", fg: "#f2f2f0", muted: "#9b9eaa", line: "#24262e", accent: "#9d8cff", stage0: "#181a21", stage1: "#232542", frame: "#050507" },
        display: "manrope",
        body: "manrope",
        weight: 700,
        tracking: -0.035,
        uppercase: false,
        scale: 1.05,
        radius: 22,
        density: "normal",
        hero: "split",
        heads: "side",
        surfaces: "filled",
        stage: "gradient",
        dividers: true,
        numbers: true,
      },
      "studio",
    ),
  },
];

/** The old four looks (Paper, Ink, Sand, Sage) as colour variations of the Editorial design */
export const COLOR_LOOKS = THEMES.map((t) => ({
  key: t.key,
  label: t.label,
  colors: { bg: t.bg, fg: t.fg, muted: t.muted, line: t.line, accent: t.palette[1], stage0: t.stage[0], stage1: t.stage[1], frame: t.frame },
}));

/** The style a story uses: its own, or one made from its older "look" */
export function styleOf(story: { style?: Style; theme?: string }): Style {
  if (story.style) return story.style;
  const editorial = TEMPLATES[0].style;
  const look = COLOR_LOOKS.find((c) => c.key === story.theme);
  if (!look) return editorial;
  return { ...editorial, name: `Editorial · ${look.label}`, colors: look.colors, display: story.theme === "sand" ? "instrument-serif" : "inter-tight", weight: story.theme === "sand" ? 400 : 600 };
}

export const templateStyle = (key: string) => TEMPLATES.find((t) => t.key === key)?.style;

/* ---------- Keeping any style readable and well formed ---------- */

const HEX = /^#[0-9a-f]{6}$/i;
const hexOr = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : fallback);
const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const clamp = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);

function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Move a colour towards black or white until it reads on the background */
function readable(color: string, bg: string, min: number) {
  if (contrast(color, bg) >= min) return color;
  const dark = luminance(bg) > 0.4;
  for (let t = 0.1; t <= 1; t += 0.1) {
    const mixed = mix(color, dark ? "#000000" : "#ffffff", t);
    if (contrast(mixed, bg) >= min) return mixed;
  }
  return dark ? "#111111" : "#f5f5f5";
}
function mix(a: string, b: string, t: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  const out = [1, 3, 5].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, "0"));
  return `#${out.join("")}`;
}

/** Merge a change into a style and check everything: allowed fonts and values, readable colours */
type StylePatch = Partial<Omit<Style, "colors">> & { colors?: Partial<Style["colors"]> };
export function tidyStyle(current: Style, patch: StylePatch): Style {
  const c = { ...current.colors, ...(patch.colors ?? {}) };
  const bg = hexOr(c.bg, current.colors.bg);
  const fg = readable(hexOr(c.fg, current.colors.fg), bg, 7);
  const colors = {
    bg,
    fg,
    muted: readable(hexOr(c.muted, current.colors.muted), bg, 4.5),
    line: hexOr(c.line, current.colors.line),
    accent: hexOr(c.accent, current.colors.accent),
    stage0: hexOr(c.stage0, current.colors.stage0),
    stage1: hexOr(c.stage1, current.colors.stage1),
    frame: hexOr(c.frame, current.colors.frame),
  };
  return {
    template: typeof patch.template === "string" ? patch.template : current.template,
    name: typeof patch.name === "string" && patch.name.trim() ? patch.name.trim().slice(0, 40) : current.name,
    colors,
    display: pick(patch.display, FONT_KEYS, current.display),
    body: pick(patch.body, FONT_KEYS.filter((k) => !["syne", "dm-serif", "instrument-serif", "playfair"].includes(k)), current.body),
    weight: pick(patch.weight as never, [400, 500, 600, 700, 800] as never[], current.weight as never),
    tracking: clamp(patch.tracking, -0.06, 0.02, current.tracking),
    uppercase: typeof patch.uppercase === "boolean" ? patch.uppercase : current.uppercase,
    scale: clamp(patch.scale, 0.8, 1.3, current.scale),
    radius: Math.round(clamp(patch.radius, 0, 40, current.radius)),
    density: pick(patch.density, ["tight", "normal", "airy"] as const, current.density),
    hero: pick(patch.hero, ["classic", "centered", "split"] as const, current.hero),
    heads: pick(patch.heads, ["side", "stacked"] as const, current.heads),
    surfaces: pick(patch.surfaces, ["filled", "outline", "none"] as const, current.surfaces),
    stage: pick(patch.stage, ["gradient", "flat", "none"] as const, current.stage),
    dividers: typeof patch.dividers === "boolean" ? patch.dividers : current.dividers,
    numbers: typeof patch.numbers === "boolean" ? patch.numbers : current.numbers,
  };
}

/** The Google Fonts stylesheet for a style's fonts */
export function fontsUrl(s: Style) {
  const keys = [...new Set<FontKey>([s.display, s.body, "inter"])];
  return `https://fonts.googleapis.com/css2?${keys.map((k) => `family=${FONTS[k].google}`).join("&")}&display=swap`;
}

/* ---------- Vera's design changes (Ask Vera) ---------- */

/** What Vera sends back for the design. Every value is text; "" means "keep as it is". */
export type DesignChange = {
  template: string; // a template key to start from, "custom" for Vera's own design, or ""
  name: string;
  bg: string;
  fg: string;
  muted: string;
  line: string;
  accent: string;
  stage0: string;
  stage1: string;
  frame: string;
  display: string;
  body: string;
  weight: string;
  tracking: string;
  uppercase: string; // "yes" | "no" | ""
  scale: string;
  radius: string;
  density: string;
  hero: string;
  heads: string;
  surfaces: string;
  stage: string;
  dividers: string; // "yes" | "no" | ""
  numbers: string; // "yes" | "no" | ""
};

export const DESIGN_FIELDS = [
  "template", "name", "bg", "fg", "muted", "line", "accent", "stage0", "stage1", "frame", "display", "body", "weight", "tracking",
  "uppercase", "scale", "radius", "density", "hero", "heads", "surfaces", "stage", "dividers", "numbers",
] as const;

const yesNo = (v: string) => (/^(yes|true|on)$/i.test(v) ? true : /^(no|false|off)$/i.test(v) ? false : undefined);
const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v));

/** Turn Vera's design change into a checked style. Returns null when nothing changes. */
export function applyDesign(current: Style, d: Partial<DesignChange> | undefined | null): Style | null {
  if (!d || !Object.values(d).some((v) => typeof v === "string" && v.trim())) return null;
  const get = (k: keyof DesignChange) => (typeof d[k] === "string" ? (d[k] as string).trim() : "");
  const start = templateStyle(get("template")) ?? current;
  const colors: Partial<Style["colors"]> = {};
  for (const k of ["bg", "fg", "muted", "line", "accent", "stage0", "stage1", "frame"] as const) if (get(k)) colors[k] = get(k);
  const patch: StylePatch = { colors };
  const t = get("template");
  if (t) patch.template = templateStyle(t) ? t : "custom";
  if (get("name")) patch.name = get("name");
  else if (t && !templateStyle(t)) patch.name = "Vera’s design";
  for (const k of ["display", "body", "density", "hero", "heads", "surfaces", "stage"] as const) if (get(k)) (patch as Record<string, unknown>)[k] = get(k).toLowerCase();
  for (const k of ["weight", "tracking", "scale", "radius"] as const) {
    const n = num(get(k));
    if (n !== undefined) (patch as Record<string, unknown>)[k] = k === "weight" ? Math.round(n / 100) * 100 : n;
  }
  for (const k of ["uppercase", "dividers", "numbers"] as const) {
    const b = yesNo(get(k));
    if (b !== undefined) patch[k] = b;
  }
  const next = tidyStyle(start, patch);
  return JSON.stringify(next) === JSON.stringify(current) ? null : next;
}

/** The current style in Vera's words, so it can make small tweaks ("a bit warmer") */
export function describeStyle(s: Style) {
  return JSON.stringify({ template: s.template, name: s.name, ...s.colors, display: s.display, body: s.body, weight: s.weight, tracking: s.tracking, uppercase: s.uppercase, scale: s.scale, radius: s.radius, density: s.density, hero: s.hero, heads: s.heads, surfaces: s.surfaces, stage: s.stage, dividers: s.dividers, numbers: s.numbers });
}
