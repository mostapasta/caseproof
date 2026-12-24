// Turns a draft into a finished case study: a single web page (images inside) or Markdown + images in a .zip.
// Runs in the browser. No libraries needed.
import { visibleSections, type Draft, type Illustration } from "./draft";
import { recolor, svgDataUrl } from "./art";
import { kindOf, phasesFor } from "./sections";
import { theme, type Theme } from "./themes";
import type { Material, Project } from "./types";

export type Frame = "phone" | "browser" | "card";
export type Figure = {
  material: Material;
  file: string;
  dataUrl: string;
  width: number;
  height: number;
  frame: Frame;
};
export type Layout = "editorial" | "minimal";
export const LAYOUTS: { key: Layout; label: string; hint: string }[] = [
  { key: "editorial", label: "Editorial", hint: "Numbered sections, split columns, dark highlight panels" },
  { key: "minimal", label: "Minimal", hint: "Bold headline, one calm column, big images" },
];

export type StudySection = {
  key: string;
  label: string;
  text: string;
  sentences: string[];
  figures: Figure[];
  headline: string;
  steps: { title: string; text: string }[];
  illustration: Illustration | null;
  intro: string[]; // sentences without a phase
  phases: { key: string; label: string; hint: string; sentences: string[] }[]; // Design process only, non-empty phases
};
export type CaseStudy = {
  title: string;
  meta: string;
  role: string;
  timeframe: string;
  tagline: string;
  cover: Figure | null;
  sections: StudySection[];
  gallery: Figure[]; // the designer's other screenshots, shown together at the end
};

/** The keys of the sections in the case study, in the designer's order. */
export function sectionOrder(draft: Draft): string[] {
  return visibleSections(draft).map((s) => s.key);
}

/** Collect the text and the images each section's sentences point to. Empty sections are left out. */
export async function buildCaseStudy(project: Project, draft: Draft, materials: Material[]): Promise<CaseStudy> {
  const used = new Set<string>();
  const sections: StudySection[] = [];
  let n = 0;
  const figureOf = async (material: Material): Promise<Figure> => {
    n += 1;
    const ext = material.file!.type === "image/png" ? "png" : "jpg";
    const { width, height } = await size(material.file!);
    return {
      material,
      file: `images/${String(n).padStart(2, "0")}-${slug(material.name) || "image"}.${ext}`,
      dataUrl: await toDataUrl(material.file!),
      width,
      height,
      frame: frameFor(width, height),
    };
  };

  // Cover: the one the designer picked, else the first image the text points to. "none" = no cover.
  const images = materials.filter((m) => m.type === "image" && m.file);
  let coverMaterial: Material | undefined;
  if (draft.cover && draft.cover !== "none") coverMaterial = images.find((m) => m.id === draft.cover);
  const linked = new Set(
    visibleSections(draft).flatMap(({ key }) =>
      (draft.sections[key] ?? []).flatMap((s) => (s.placeholder ? [] : s.sources)),
    ),
  );
  if (!coverMaterial && draft.cover !== "none") coverMaterial = images.find((m) => !linked.has(`material:${m.id}`));
  if (!coverMaterial && draft.cover !== "none") {
    for (const { key } of visibleSections(draft)) {
      for (const s of draft.sections[key] ?? []) {
        if (s.placeholder) continue;
        const ref = s.sources.find((r) => r.startsWith("material:") && images.some((m) => `material:${m.id}` === r));
        if (ref && !coverMaterial) coverMaterial = images.find((m) => `material:${m.id}` === ref);
      }
    }
  }
  const cover = coverMaterial ? await figureOf(coverMaterial) : null;
  if (coverMaterial) used.add(coverMaterial.id);

  for (const { key, label } of visibleSections(draft)) {
    const sentences = (draft.sections[key] ?? []).filter((s) => !s.placeholder && s.text.trim());
    if (sentences.length === 0) continue;
    const figures: Figure[] = [];
    const visual = draft.visuals?.[key];
    const hidden = new Set(draft.hiddenImages ?? []);
    const wanted = visual?.images
      ? visual.images
      : sentences.flatMap((s) => s.sources.filter((r) => r.startsWith("material:")).map((r) => r.slice(9)));
    for (const id of wanted) {
      if (used.has(id) || (!visual?.images && hidden.has(id))) continue;
      const material = images.find((m) => m.id === id);
      if (!material) continue;
      used.add(id);
      figures.push(await figureOf(material));
    }
    const list = sentences.map((s) => s.text.trim());
    const phases = phasesFor(project.phases).map((ph) => ({
      ...ph,
      sentences: sentences.filter((s) => s.phase === ph.key).map((s) => s.text.trim()),
    })).filter((ph) => ph.sentences.length > 0);
    sections.push({
      intro: sentences.filter((s) => !s.phase).map((s) => s.text.trim()),
      phases,
      key,
      label,
      text: list.join(" "),
      sentences: list,
      figures,
      headline: visual?.headline?.trim() ?? "",
      steps: visual?.steps ?? [],
      illustration: visual?.illustration ?? null,
    });
  }

  // Tagline: the first sentence of the opening section (the designer's own words), moved up into the hero
  const tagline = sections[0]?.sentences[0] ?? "";
  if (sections[0]) {
    sections[0].sentences = sections[0].sentences.slice(1);
    sections[0].text = sections[0].sentences.join(" ");
    if (sections[0].sentences.length === 0 && sections[0].figures.length === 0 && !sections[0].illustration)
      sections.shift();
  }

  // Gallery: screenshots that no sentence points to still belong in the case study
  const gallery: Figure[] = [];
  const hiddenAll = new Set(draft.hiddenImages ?? []);
  for (const m of images) if (!used.has(m.id) && !hiddenAll.has(m.id)) gallery.push(await figureOf(m));
  return {
    title: project.name,
    meta: [project.role, project.timeframe].filter(Boolean).join(" · "),
    role: project.role,
    timeframe: project.timeframe,
    tagline,
    cover,
    sections,
    gallery,
  };
}

/** Tall screenshots get a phone frame, wide ones a browser window, the rest a soft card. */
export function frameFor(width: number, height: number): Frame {
  if (height / width >= 1.6) return "phone";
  if (width / height >= 1.25) return "browser";
  return "card";
}

/* ---------- Web page ---------- */

// How each kind of section is laid out
type Kind = import("./sections").Kind;
/** How a section is laid out on the page: from the section registry (added sections are "intro"). */
export const KIND = new Proxy({} as Record<string, Kind>, { get: (_, key: string) => kindOf(key) });

export function toHtml(cs: CaseStudy, t: Theme = theme(), layout: Layout = "editorial"): string {
  const dark = t.key === "ink";
  const total = cs.sections.length;
  const pad = (i: number) => String(i).padStart(2, "0");

  const frameHtml = (f: Figure) => {
    const img = `<img src="${f.dataUrl}" alt="${esc(f.material.caption || f.material.name)}" width="${f.width}" height="${f.height}" loading="lazy">`;
    if (f.frame === "phone") return `<div class="phone"><span class="notch"></span>${img}</div>`;
    if (f.frame === "browser") return `<div class="browser"><div class="bar"><i></i><i></i><i></i></div>${img}</div>`;
    return `<div class="card-img">${img}</div>`;
  };
  const caption = (list: Figure[]) => {
    const caps = list.map((f) => f.material.caption).filter(Boolean);
    return caps.length ? `<figcaption>${caps.map(esc).join(" · ")}</figcaption>` : "";
  };
  // Phones sit side by side on one stage; wide images get a stage each
  const figures = (list: Figure[]) => {
    if (!list.length) return "";
    const phones = list.filter((f) => f.frame === "phone");
    const others = list.filter((f) => f.frame !== "phone");
    const out: string[] = [];
    for (let i = 0; i < phones.length; i += 3) {
      const group = phones.slice(i, i + 3);
      out.push(`<figure><div class="stage phones">${group.map(frameHtml).join("")}</div>${caption(group)}</figure>`);
    }
    const pairs = others.filter((f) => f.frame === "card");
    const wides = others.filter((f) => f.frame !== "card");
    for (const f of wides) out.push(`<figure><div class="stage">${frameHtml(f)}</div>${caption([f])}</figure>`);
    if (pairs.length > 1)
      out.push(`<div class="duo">${pairs.map((f) => `<figure><div class="stage">${frameHtml(f)}</div>${caption([f])}</figure>`).join("")}</div>`);
    else for (const f of pairs) out.push(`<figure><div class="stage">${frameHtml(f)}</div>${caption([f])}</figure>`);
    return `<div class="figs">${out.join("")}</div>`;
  };

  const illo = (s: StudySection) => {
    const il = s.illustration;
    if (!il) return "";
    const src = il.kind === "svg" ? svgDataUrl(recolor(il.svg, t)) : il.dataUrl;
    return `<div class="illo"><img src="${src}" alt="Illustration" loading="lazy"></div>`;
  };
  const flow = (s: StudySection) =>
    `<ol class="flow">${s.steps
      .map((x, i) => `<li><span class="fn">${pad(i + 1)}</span><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></li>`)
      .join("")}</ol>`;

  // Balanced rows on a 6-column grid: 3 → one row of 3, 4 → 2 × 2, 5 → 3 then 2, 6 → 3 × 2
  const phaseSpan = (i: number, n: number) =>
    n === 1 ? 6 : n === 2 || n === 4 ? 3 : n === 5 && i >= 3 ? 3 : 2;

  // Design process: its phases as a grid of cards, numbered, with what each phase covers
  const phaseGrid = (s: StudySection) =>
    `<div class="phases">${s.phases
      .map(
        (ph, i, all) =>
          `<div class="ph" style="--span:${phaseSpan(i, all.length)}"><span class="fn">${pad(i + 1)}</span><h3>${esc(ph.label)}</h3>${ph.hint ? `<p class="ph-hint">${esc(ph.hint)}</p>` : ""}${ph.sentences
            .map((x) => `<p>${esc(x)}</p>`)
            .join("")}</div>`,
      )
      .join("")}</div>`;

  const content = (s: StudySection, kind: Kind) => {
    const many = s.sentences.length > 1;
    if (kind === "phases" && s.phases.length) return s.intro.length ? `<p class="lead">${esc(s.intro.join(" "))}</p>` : "";
    if (kind === "statement") return `<p class="statement">${esc(s.text)}</p>`;
    if (kind === "steps" && many)
      return `<ol class="steps">${s.sentences.map((x, i) => `<li><span class="k">Step ${pad(i + 1)}</span><p>${esc(x)}</p></li>`).join("")}</ol>`;
    if (kind === "cards" && many)
      return `<div class="cards">${s.sentences.map((x, i) => `<div class="c"><span class="k">${pad(i + 1)}</span><p>${esc(x)}</p></div>`).join("")}</div>`;
    if (kind === "list" && many)
      return `<ul class="learn">${s.sentences.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (kind === "highlight") return `<p class="big">${esc(s.text)}</p>`;
    return `<p class="lead">${esc(s.text)}</p>`;
  };

  const sections = cs.sections
    .map((s, i) => {
      const kind = KIND[s.key] ?? "intro";
      const num = layout === "editorial" ? `${pad(i + 1)}/${pad(total)} · ${esc(s.label)}` : esc(s.label);
      const hasFlow = s.steps.length >= 2;
      const title = s.headline || s.label;
      const inner = `
        <div class="head"><p class="num">${num}</p><h2>${esc(title)}</h2>${layout === "editorial" ? illo(s) : ""}</div>
        <div class="body">${s.sentences.length && !hasFlow ? content(s, kind) : ""}${
          hasFlow ? `<p class="lead">${esc(s.sentences[0] ?? "")}</p>` : ""
        }${layout === "minimal" ? illo(s) : ""}</div>${hasFlow ? `<div class="flow-wrap">${flow(s)}</div>` : ""}${
          kind === "phases" && s.phases.length ? `<div class="flow-wrap">${phaseGrid(s)}</div>` : ""
        }`;
      const panel = kind === "highlight";
      return `
  <section id="s-${esc(s.key)}" class="sec k-${kind}${panel ? " panel" : ""}">
    <div class="wrap">
      ${panel ? `<div class="panel-box"><div class="grid">${inner}</div>${figures(s.figures)}</div>` : `<div class="grid">${inner}</div>${figures(s.figures)}`}
    </div>
  </section>`;
    })
    .join("");

  const metaItems = [
    ["Role", cs.role],
    ["Timeline", cs.timeframe],
  ].filter(([, v]) => v);
  const meta = `<dl class="meta">${metaItems.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const cover = cs.cover
    ? `<div class="cover"><div class="stage${cs.cover.frame === "phone" ? " phones" : ""}">${frameHtml(cs.cover)}</div></div>`
    : "";

  const hero =
    layout === "editorial"
      ? `
  <header class="hero">
    <div class="wrap">
      <div class="topline"><span>Case study</span><span>${esc(cs.timeframe)}</span></div>
      <div class="hero-grid">
        <h1>${esc(cs.title)}</h1>
        ${cs.tagline ? `<p class="tagline">${esc(cs.tagline)}</p>` : ""}
      </div>
      ${cover}
      ${meta}
    </div>
  </header>`
      : `
  <header class="hero">
    <div class="wrap">
      <h1>${esc(cs.title)}</h1>
      ${cover}
      ${meta}
      ${cs.tagline ? `<p class="tagline">${esc(cs.tagline)}</p>` : ""}
    </div>
  </header>`;

  // The highlight panel is always the inverse of the page: dark on light looks, light on Ink
  const panelBg = t.fg;
  const panelFg = t.bg;
  const display =
    layout === "editorial"
      ? `"Space Grotesk", ${t.heading}`
      : `"Inter Tight", Inter, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(cs.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@700;800&family=Space+Grotesk:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root { --bg: ${t.bg}; --fg: ${t.fg}; --muted: ${t.muted}; --line: ${t.line}; --frame: ${t.frame};
    --s0: ${t.stage[0]}; --s1: ${t.stage[1]}; --panel: ${panelBg}; --panel-fg: ${panelFg};
    --display: ${display}; }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body { margin: 0; background: var(--bg); color: var(--fg); -webkit-font-smoothing: antialiased;
    font: 18px/1.7 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  .wrap { max-width: 1160px; margin: 0 auto; padding: 0 clamp(20px, 4vw, 40px); }
  h1, h2 { font-family: var(--display); margin: 0; }
  p { margin: 0; }

  /* Hero */
  .hero { padding: clamp(48px, 8vw, 96px) 0 clamp(24px, 4vw, 40px); }
  .topline { display: flex; justify-content: space-between; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); padding-bottom: 20px; border-bottom: 1px solid var(--line); }
  .hero-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 48px; align-items: end; margin-top: clamp(28px, 5vw, 56px); }
  .editorial h1 { font-weight: 400; font-size: clamp(48px, 8.2vw, 112px); line-height: 0.98; letter-spacing: -0.035em; }
  .minimal h1 { font-weight: 800; text-transform: uppercase; font-size: clamp(44px, 7.4vw, 96px); line-height: 0.95; letter-spacing: -0.025em; max-width: 14ch; }
  .tagline { font-size: clamp(19px, 2vw, 22px); line-height: 1.45; color: var(--muted); }
  .minimal .tagline { max-width: 760px; margin: 40px auto 0; color: var(--fg); font-size: clamp(20px, 2.2vw, 26px); line-height: 1.45; }
  .cover { margin-top: clamp(36px, 6vw, 64px); }
  .cover .stage { min-height: clamp(280px, 42vw, 520px); }
  .meta { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin: 36px 0 0; padding-top: 24px; border-top: 1px solid var(--line); }
  .meta div { margin: 0; }
  .meta dt { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
  .meta dd { margin: 6px 0 0; font-size: 17px; font-weight: 500; }
  .minimal .meta { display: block; border: 0; padding: 0; margin-top: 40px; }
  .minimal .meta div { display: flex; gap: 10px; font-size: 14px; line-height: 2; text-transform: uppercase; letter-spacing: 0.04em; }
  .minimal .meta dt { font-size: inherit; letter-spacing: inherit; } .minimal .meta dt::after { content: ":"; }
  .minimal .meta dd { margin: 0; font-size: inherit; font-weight: 500; }

  /* Sections */
  .sec { padding: clamp(56px, 8vw, 104px) 0 0; }
  .grid { display: grid; grid-template-columns: 5fr 7fr; gap: clamp(24px, 5vw, 72px); align-items: start; }
  .minimal .grid { display: block; max-width: 780px; margin: 0 auto; border-top: 1px solid var(--line); padding-top: clamp(40px, 6vw, 64px); }
  .num { font-size: 13px; font-weight: 500; letter-spacing: 0.06em; color: var(--muted); font-variant-numeric: tabular-nums; margin-bottom: 10px; }
  .editorial h2 { font-weight: 400; font-size: clamp(34px, 4.6vw, 60px); line-height: 1.02; letter-spacing: -0.03em; }
  .minimal h2 { font-weight: 800; font-size: clamp(30px, 3.6vw, 44px); line-height: 1.05; letter-spacing: -0.025em; margin-bottom: 24px; }
  .lead { font-size: 19px; line-height: 1.7; }
  .statement { font-family: var(--display); font-size: clamp(24px, 2.8vw, 34px); line-height: 1.3; letter-spacing: -0.015em; }
  .minimal .statement { font-family: Inter, sans-serif; font-weight: 500; }
  .big { font-family: var(--display); font-size: clamp(24px, 3vw, 38px); line-height: 1.28; letter-spacing: -0.02em; }
  .k { display: block; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin-bottom: 10px; }
  .steps { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; counter-reset: s; }
  .steps li { position: relative; padding: 22px 22px 24px; border-radius: 24px; background: linear-gradient(160deg, var(--s0), var(--s1)); font-size: 16.5px; line-height: 1.55; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .cards .c { padding: 24px; border: 1px solid var(--line); border-radius: 24px; font-size: 16.5px; line-height: 1.55; }
  .cards .k { font-family: var(--display); font-size: 40px; letter-spacing: -0.03em; text-transform: none; color: var(--fg); line-height: 1; margin-bottom: 18px; }
  .learn { list-style: none; padding: 0; margin: 0; }
  .learn li { position: relative; padding: 18px 0 18px 40px; border-top: 1px solid var(--line); font-size: 18px; line-height: 1.55; }
  .learn li:last-child { border-bottom: 1px solid var(--line); }
  .learn li::before { content: "→"; position: absolute; left: 4px; top: 18px; color: var(--muted); }

  /* Dark highlight panel (Outcome) */
  .panel-box { background: var(--panel); color: var(--panel-fg); border-radius: clamp(24px, 3vw, 40px); padding: clamp(32px, 5vw, 72px); }
  .panel-box .num, .panel-box .k { color: color-mix(in srgb, var(--panel-fg) 60%, transparent); }
  .minimal .panel-box .grid { border-top: 0; padding-top: 0; }
  .panel-box .stage { background: color-mix(in srgb, var(--panel-fg) 8%, transparent); }

  /* Images */
  .figs { display: grid; gap: 20px; margin-top: clamp(32px, 4vw, 48px); }
  .minimal .figs { max-width: 1000px; margin-left: auto; margin-right: auto; }
  figure { margin: 0; }
  .duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  .stage { display: flex; justify-content: center; align-items: center; gap: clamp(16px, 4vw, 48px); padding: clamp(24px, 6vw, 72px);
    border-radius: clamp(20px, 2.4vw, 32px); background: linear-gradient(140deg, var(--s0), var(--s1)); overflow: hidden; }
  .stage img { display: block; width: 100%; height: auto; }
  .phone { position: relative; width: min(280px, 30%); min-width: 150px; padding: 9px; border-radius: 42px; background: var(--frame);
    box-shadow: 0 40px 80px -40px rgba(0,0,0,${dark ? 0.9 : 0.5}); }
  .stage.phones .phone:only-child { width: min(300px, 62%); }
  .phone img { border-radius: 34px; }
  .notch { position: absolute; top: 17px; left: 50%; width: 30%; height: 20px; margin-left: -15%; border-radius: 99px; background: var(--frame); z-index: 1; }
  .browser { width: 100%; max-width: 980px; overflow: hidden; border-radius: 14px; background: ${dark ? "#2a2d35" : "#ffffff"};
    box-shadow: 0 40px 80px -40px rgba(0,0,0,${dark ? 0.9 : 0.45}); }
  .bar { display: flex; gap: 7px; align-items: center; height: 36px; padding: 0 16px; border-bottom: 1px solid ${dark ? "#3a3d46" : "#ececec"}; }
  .bar i { width: 10px; height: 10px; border-radius: 50%; background: ${dark ? "#4a4e58" : "#dcdcd8"}; }
  .card-img { width: min(640px, 100%); }
  .card-img img { border-radius: 16px; box-shadow: 0 40px 80px -40px rgba(0,0,0,${dark ? 0.9 : 0.45}); }
  figcaption { color: var(--muted); font-size: 14px; margin-top: 12px; }
  .panel-box figcaption { color: color-mix(in srgb, var(--panel-fg) 60%, transparent); }

  /* Section label as a pill (minimal) and headline */
  .minimal .num { display: inline-block; padding: 5px 12px; border-radius: 99px; background: var(--s0); color: var(--fg);
    font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 18px; }
  .panel-box .num { background: transparent; padding: 0; }
  .editorial .num { text-transform: uppercase; }

  /* Illustration beside the headline (editorial) or under the text (minimal) */
  .illo { margin-top: 28px; border-radius: clamp(18px, 2vw, 28px); overflow: hidden; background: var(--s0); }
  .illo img { display: block; width: 100%; height: auto; max-height: 440px; object-fit: contain; }
  .editorial .illo { max-width: 420px; }
  .minimal .illo { margin-top: 32px; }

  /* Design process phases: a 2×2 grid of cards */
  .phases { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: clamp(12px, 1.6vw, 18px); margin-top: 8px; }
  .phases .ph { grid-column: span var(--span, 2); }
  @media (max-width: 760px) { .phases .ph { grid-column: 1 / -1; } }
  .ph { padding: clamp(20px, 2.4vw, 28px); border-radius: clamp(18px, 2vw, 26px); background: linear-gradient(160deg, var(--s0), var(--s1)); }
  .ph h3 { font-family: var(--display); font-size: 22px; line-height: 1.15; letter-spacing: -0.01em; margin: 8px 0 4px; font-weight: ${layout === "editorial" ? 400 : 700}; }
  .ph .ph-hint { font-size: 13px; color: var(--muted); margin-bottom: 14px; }
  .ph h3 + p:not(.ph-hint) { margin-top: 12px; }
  .ph p { font-size: 16.5px; line-height: 1.55; }
  .ph p + p { margin-top: 8px; }
  .panel-box .ph { background: color-mix(in srgb, var(--panel-fg) 8%, transparent); }

  /* The process as numbered columns */
  .flow-wrap { grid-column: 1 / -1; }
  .flow { list-style: none; padding: 0; margin: 8px 0 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: clamp(16px, 2.4vw, 28px); }
  .flow li { border-top: 2px solid var(--fg); padding-top: 14px; }
  .fn { display: block; font-family: var(--display); font-size: 15px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .flow h3 { font-family: var(--display); font-size: 22px; line-height: 1.15; letter-spacing: -0.01em; margin: 10px 0 8px; font-weight: ${layout === "editorial" ? 400 : 700}; }
  .flow p { font-size: 16px; line-height: 1.55; color: var(--muted); }
  .minimal .flow-wrap { max-width: 780px; margin: 32px auto 0; }
  .editorial .flow-wrap { margin-top: 24px; }

  footer { margin-top: clamp(72px, 10vw, 128px); padding: 28px 0 48px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
  footer .wrap { display: flex; justify-content: space-between; gap: 16px; }
  footer a { color: inherit; }

  @media (max-width: 760px) {
    .hero-grid, .grid { grid-template-columns: 1fr; gap: 20px; }
    .duo { grid-template-columns: 1fr; }
    .meta { grid-template-columns: 1fr 1fr; }
    .phone { width: 44%; }
  }
</style>
</head>
<body class="${layout}">
${hero}
<main>${sections}${
    cs.gallery.length
      ? `
  <section id="s-gallery" class="sec k-gallery">
    <div class="wrap">
      <div class="grid"><div class="head"><h2>Gallery</h2></div><div class="body"></div></div>
      ${figures(cs.gallery)}
    </div>
  </section>`
      : ""
  }
</main>
<footer><div class="wrap"><span>${esc(cs.title)}</span><span>Written with Vera · <a href="#">Back to top ↑</a></span></div></footer>
</body>
</html>`;
}

/* ---------- Markdown ---------- */
const illoFile = (i: number) => `images/illustration-${String(i + 1).padStart(2, "0")}.png`;

export function toMarkdown(cs: CaseStudy): string {
  const img = (f: Figure) => {
    const alt = (f.material.caption || f.material.name).replace(/[[\]]/g, "");
    return `![${alt}](${f.file.replace(/\.(jpg|png)$/, ".png")})` + (f.material.caption ? `\n*${f.material.caption}*` : "");
  };
  const parts = [`# ${cs.title}`];
  if (cs.meta) parts.push(`*${cs.meta}*`);
  if (cs.tagline) parts.push(`> ${cs.tagline}`);
  if (cs.cover) parts.push(img(cs.cover));
  cs.sections.forEach((s, i) => {
    parts.push(`## ${s.headline || s.label}`);
    if (s.headline) parts.push(`*${s.label}*`);
    if (s.illustration) parts.push(`![Illustration](${illoFile(i)})`);
    if (s.phases.length) {
      if (s.intro.length) parts.push(s.intro.join(" "));
      for (const ph of s.phases) parts.push(`### ${ph.label}`, ph.sentences.join(" "));
    } else if (s.steps.length >= 2) {
      if (s.sentences[0]) parts.push(s.sentences[0]);
      parts.push(s.steps.map((x, n) => `${n + 1}. **${x.title}** – ${x.text}`).join("\n"));
    } else if (s.text) parts.push(s.text);
    for (const f of s.figures) parts.push(img(f));
  });
  if (cs.gallery.length) parts.push("## Gallery", ...cs.gallery.map(img));
  return parts.join("\n\n") + "\n";
}

/** A .zip with the .md file and an images folder (each image framed in the chosen theme). */
export async function toMarkdownZip(cs: CaseStudy, t: Theme = theme()): Promise<Blob> {
  const folder = slug(cs.title) || "case-study";
  const files: { name: string; data: Uint8Array }[] = [
    { name: `${folder}/case-study.md`, data: new TextEncoder().encode(toMarkdown(cs)) },
  ];
  const all = [...(cs.cover ? [cs.cover] : []), ...cs.sections.flatMap((x) => x.figures), ...cs.gallery];
  for (const f of all) {
    const png = await renderFramed(f, t);
    files.push({ name: `${folder}/${f.file.replace(/\.(jpg|png)$/, ".png")}`, data: new Uint8Array(await png.arrayBuffer()) });
  }
  for (const [i, s] of cs.sections.entries()) {
    const il = s.illustration;
    if (!il) continue;
    const src = il.kind === "svg" ? svgDataUrl(recolor(il.svg, t)) : il.dataUrl;
    const png = await rasterize(src, 1280);
    files.push({ name: `${folder}/${illoFile(i)}`, data: new Uint8Array(await png.arrayBuffer()) });
  }
  return zip(files);
}

/** Draws an image (SVG or picture) into a PNG of the given width. */
async function rasterize(src: string, width: number): Promise<Blob> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const w = width;
  const h = Math.round((w * (img.naturalHeight || 3)) / (img.naturalWidth || 4));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
}

/** Draws the framed image (stage + phone/browser/card) into a PNG, matching the web page. */
export async function renderFramed(f: Figure, t: Theme): Promise<Blob> {
  const bitmap = await createImageBitmap(f.material.file!);
  const W = 1600;
  const pad = 112;
  const dark = t.key === "ink";
  let innerW: number;
  if (f.frame === "phone") innerW = 600;
  else if (f.frame === "card") innerW = Math.min(1120, W - pad * 2);
  else innerW = W - pad * 2;
  const bezel = f.frame === "phone" ? 20 : 0;
  const bar = f.frame === "browser" ? 68 : 0;
  const imgW = innerW - bezel * 2;
  const imgH = Math.round((imgW * f.height) / f.width);
  const objW = innerW;
  const objH = imgH + bezel * 2 + bar;
  const H = objH + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, t.stage[0]);
  g.addColorStop(1, t.stage[1]);
  c.fillStyle = g;
  rounded(c, 0, 0, W, H, 40);
  c.fill();

  const x = (W - objW) / 2;
  const y = pad;
  c.save();
  c.shadowColor = `rgba(0,0,0,${dark ? 0.6 : 0.28})`;
  c.shadowBlur = 80;
  c.shadowOffsetY = 40;
  c.fillStyle = f.frame === "phone" ? t.frame : dark ? "#2a2d35" : "#ffffff";
  rounded(c, x, y, objW, objH, f.frame === "phone" ? 80 : 28);
  c.fill();
  c.restore();

  if (f.frame === "browser") {
    c.fillStyle = dark ? "#4a4e58" : "#dcdcd8";
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(x + 32 + i * 30, y + bar / 2, 10, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.save();
  rounded(c, x + bezel, y + bezel + bar, imgW, imgH, f.frame === "phone" ? 60 : f.frame === "card" ? 28 : 0);
  if (f.frame === "browser") {
    c.beginPath();
    c.rect(x, y + bar, imgW, imgH);
  }
  c.clip();
  c.drawImage(bitmap, x + bezel, y + bezel + bar, imgW, imgH);
  c.restore();
  if (f.frame === "phone") {
    c.fillStyle = t.frame;
    rounded(c, W / 2 - objW * 0.15, y + 36, objW * 0.3, 36, 18);
    c.fill();
  }
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
}

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/* ---------- Helpers ---------- */
export function slug(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function esc(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function size(blob: Blob) {
  const b = await createImageBitmap(blob);
  const out = { width: b.width, height: b.height };
  b.close();
  return out;
}

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/* A minimal .zip writer (files stored, not compressed: images are already compressed). */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, f.data.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(local.buffer, name, f.data as BlobPart);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, f.data.length, true);
    c.setUint32(24, f.data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    const entry = new Uint8Array(46 + name.length);
    entry.set(new Uint8Array(c.buffer), 0);
    entry.set(name, 46);
    central.push(entry);
    offset += 30 + name.length + f.data.length;
  }

  const size = central.reduce((s, e) => s + e.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...(central as BlobPart[]), end.buffer], { type: "application/zip" });
}
