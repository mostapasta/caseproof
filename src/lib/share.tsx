// Sharing the finished case study: one web page file (images inside), Markdown with images (.zip), or PDF.
// It draws the same StoryPage as Vera shows, without sources, gaps or editing tools.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import StoryPage, { PHONE_FRAME, type Picture } from "@/components/story/StoryPage";
import { slug, toDataUrl, zip } from "./files";
import type { Story } from "./story";
import { topicTitle } from "./story";
import type { Style } from "./style";
import { isSafeRich, listKey, richToMarkdown } from "./textStyle";

/** The pictures as data URLs, so the page file works on its own, offline and anywhere. */
async function embedded(pictures: Map<string, Picture>, used: Set<string>) {
  const out = new Map<string, Picture>();
  for (const [alias, p] of pictures) {
    if (!used.has(alias)) continue;
    const blob = await fetch(p.src).then((r) => r.blob());
    out.set(alias, { ...p, src: await toDataUrl(blob) });
  }
  return out;
}

const usedScreens = (story: Story) =>
  new Set([...story.cover, ...story.sections.filter((s) => !s.hidden && s.kind !== "gap").flatMap((s) => s.screens)]);

/** The case study as one complete web page */
export async function storyHtml(story: Story, design: Style, pictures: Map<string, Picture>, forPrint = false): Promise<string> {
  const pics = await embedded(pictures, usedScreens(story));
  const frame = await fetch(PHONE_FRAME)
    .then((r) => r.blob())
    .then(toDataUrl)
    .catch(() => PHONE_FRAME); // the phone frame goes inside the file too
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<StoryPage story={story} design={design} pictures={pics} phoneFrame={frame} />));
  const body = host.innerHTML;
  root.unmount();
  const description = (story.tagline?.text ?? "").replace(/"/g, "&quot;");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(story.title)} · Case study</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${escape(story.title)}">
<meta property="og:description" content="${description}">
<style>html,body{margin:0;background:${design.colors.bg}}${forPrint ? PRINT : ""}</style>
</head>
<body>
${body}
</body>
</html>`;
}

// For PDF: keep cards and screens whole on a page, and print the soft backgrounds too
const PRINT = `@page{size:A4;margin:12mm}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.vs-sec{break-inside:auto;padding:36px 0 !important}
.vs-metric,.vs-persona,.vs-stages li,.vs-competitors li,.vs-stage,.vs-head{break-inside:avoid}
.vs-hero{padding-top:8px !important}
.vs-wrap{padding:0 6mm !important}`;

/** Download the page as one .html file */
export async function downloadHtml(story: Story, design: Style, pictures: Map<string, Picture>) {
  const html = await storyHtml(story, design, pictures);
  save(new Blob([html], { type: "text/html" }), `${slug(story.title) || "case-study"}.html`);
}

/** Open the page in a new tab, ready to "Save as PDF" in the print dialog */
export async function printPdf(story: Story, design: Style, pictures: Map<string, Picture>) {
  const win = window.open("", "_blank");
  if (!win) throw new Error("Allow pop-ups for Vera to save the PDF.");
  win.document.write("<p style='font:16px Inter,sans-serif;padding:40px'>Preparing your PDF…</p>");
  const html = await storyHtml(story, design, pictures, true);
  win.document.open();
  win.document.write(html);
  win.document.close();
  // wait for fonts and images, then open the print dialog
  win.onload = () => setTimeout(() => win.print(), 600);
}

/** Markdown + images in a .zip, for Notion, Medium, GitHub or a portfolio builder */
export async function downloadMarkdown(story: Story, pictures: Map<string, Picture>) {
  const files: { name: string; data: Uint8Array }[] = [];
  const names = new Map<string, string>();
  let n = 0;
  for (const alias of usedScreens(story)) {
    const p = pictures.get(alias);
    if (!p) continue;
    const blob = await fetch(p.src).then((r) => r.blob());
    const ext = blob.type === "image/png" ? "png" : "jpg";
    const name = `images/${String(++n).padStart(2, "0")}-${slug(p.name) || "screen"}.${ext}`;
    names.set(alias, name);
    files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  const img = (alias: string) => (names.has(alias) ? `![${pictures.get(alias)?.name ?? "Screen"}](${names.get(alias)})\n` : "");
  const md: string[] = [`# ${story.title}`, ""];
  if (story.tagline) md.push(`*${isSafeRich(story.tagline.rich) ? richToMarkdown(story.tagline.rich) : story.tagline.text}*`, "");
  const meta = [
    ["Role", story.meta.role],
    ["Team", story.meta.team],
    ["Timeline", story.meta.timeline],
    ["Tools", story.meta.tools.join(", ")],
  ].filter(([, v]) => v);
  if (meta.length) md.push(meta.map(([k, v]) => `**${k}:** ${v}`).join("  \n"), "");
  md.push(...story.cover.map(img), "");
  for (const s of story.sections) {
    if (s.hidden || s.kind === "gap") continue;
    md.push(`## ${s.label || topicTitle(s.topic)}`, "");
    if (s.headline && s.headline !== s.label) md.push(`### ${s.headline}`, "");
    if (s.lines.length) {
      const words = s.lines.map((l) => (isSafeRich(l.rich) ? richToMarkdown(l.rich) : l.text));
      md.push(story.textStyles?.[listKey(s.id)]?.list ? words.map((w) => `- ${w}`).join("\n") : words.join(" "), "");
    }
    if (s.metrics.length) md.push(...s.metrics.map((m) => `- **${m.value}** ${m.label}`), "");
    for (const p of s.personas) {
      md.push(`**${p.name}**${p.label ? ` · ${p.label}` : ""}`, "");
      if (p.quote) md.push(`> ${p.quote}`, "");
      if (p.about) md.push(p.about, "");
      if (p.goals.length) md.push(`Goals: ${p.goals.join("; ")}`, "");
      if (p.frustrations.length) md.push(`Frustrations: ${p.frustrations.join("; ")}`, "");
    }
    if (s.stages.length) md.push(...s.stages.map((st, i) => `${i + 1}. **${st.name}**: ${st.what}`), "");
    if (s.competitors.length) md.push(...s.competitors.map((c) => `- **${c.name}**: ${c.note}`), "");
    md.push(...s.screens.map(img));
    md.push("");
  }
  files.unshift({ name: "case-study.md", data: new TextEncoder().encode(md.join("\n").replace(/\n{3,}/g, "\n\n")) });
  save(zip(files), `${slug(story.title) || "case-study"}-markdown.zip`);
}

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const escape = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
