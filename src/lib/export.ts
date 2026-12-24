// Turns a draft into a finished case study: a single web page (images inside) or Markdown + images in a .zip.
// Runs in the browser. No libraries needed.
import type { Draft } from "./draft";
import { SECTIONS, sectionLabel, type SectionKey } from "./sections";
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
export type CaseStudy = {
  title: string;
  meta: string;
  sections: { key: SectionKey; label: string; text: string; figures: Figure[] }[];
};

/** The designer's section order, with any missing sections added at the end. */
export function sectionOrder(draft: Draft): SectionKey[] {
  const keys = SECTIONS.map((s) => s.key as SectionKey);
  const order = (draft.order ?? []).filter((k) => keys.includes(k));
  return [...order, ...keys.filter((k) => !order.includes(k))];
}

/** Collect the text and the images each section's sentences point to. Empty sections are left out. */
export async function buildCaseStudy(project: Project, draft: Draft, materials: Material[]): Promise<CaseStudy> {
  const used = new Set<string>();
  const sections: CaseStudy["sections"] = [];
  let n = 0;
  for (const key of sectionOrder(draft)) {
    const label = sectionLabel(key);
    const sentences = (draft.sections[key] ?? []).filter((s) => !s.placeholder && s.text.trim());
    if (sentences.length === 0) continue;
    const figures: Figure[] = [];
    for (const s of sentences) {
      for (const ref of s.sources) {
        const [kind, id] = ref.split(":");
        if (kind !== "material" || used.has(id)) continue;
        const material = materials.find((m) => m.id === id && m.type === "image" && m.file);
        if (!material) continue;
        used.add(id);
        n += 1;
        const ext = material.file!.type === "image/png" ? "png" : "jpg";
        const { width, height } = await size(material.file!);
        figures.push({
          material,
          file: `images/${String(n).padStart(2, "0")}-${slug(material.name) || "image"}.${ext}`,
          dataUrl: await toDataUrl(material.file!),
          width,
          height,
          frame: frameFor(width, height),
        });
      }
    }
    sections.push({ key, label, text: sentences.map((s) => s.text.trim()).join(" "), figures });
  }
  return {
    title: project.name,
    meta: [project.role, project.timeframe].filter(Boolean).join(" · "),
    sections,
  };
}

/** Tall screenshots get a phone frame, wide ones a browser window, the rest a soft card. */
export function frameFor(width: number, height: number): Frame {
  if (height / width >= 1.6) return "phone";
  if (width / height >= 1.25) return "browser";
  return "card";
}

/* ---------- Web page ---------- */
export function toHtml(cs: CaseStudy, t: Theme = theme()): string {
  const figure = (f: Figure) => {
    const img = `<img src="${f.dataUrl}" alt="${esc(f.material.caption || f.material.name)}" width="${f.width}" height="${f.height}">`;
    const framed =
      f.frame === "phone"
        ? `<div class="phone"><span class="notch"></span>${img}</div>`
        : f.frame === "browser"
          ? `<div class="browser"><div class="bar"><i></i><i></i><i></i></div>${img}</div>`
          : `<div class="card">${img}</div>`;
    return `
      <figure>
        <div class="stage">${framed}</div>
        ${f.material.caption ? `<figcaption>${esc(f.material.caption)}</figcaption>` : ""}
      </figure>`;
  };
  const body = cs.sections
    .map(
      (s, i) => `
    <section>
      <p class="num">${String(i + 1).padStart(2, "0")}</p>
      <h2>${esc(s.label)}</h2>
      <p class="text">${esc(s.text)}</p>${s.figures.map(figure).join("")}
    </section>`,
    )
    .join("");
  const dark = t.key === "ink";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(cs.title)}</title>
<style>
  :root { --bg: ${t.bg}; --fg: ${t.fg}; --muted: ${t.muted}; --line: ${t.line}; --frame: ${t.frame}; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--fg);
    font: 18px/1.7 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 88px 28px 104px; }
  header { padding-bottom: 40px; border-bottom: 1px solid var(--line); }
  .kicker { font-size: 13px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin: 0 0 16px; }
  h1 { font-family: ${t.heading}; font-size: clamp(36px, 6vw, 56px); line-height: 1.08; letter-spacing: -0.02em; margin: 0; font-weight: 650; }
  .meta { color: var(--muted); margin: 16px 0 0; font-size: 17px; }
  section { margin-top: 72px; }
  .num { font-size: 13px; font-weight: 600; color: var(--muted); margin: 0 0 6px; font-variant-numeric: tabular-nums; }
  h2 { font-family: ${t.heading}; font-size: 28px; line-height: 1.2; letter-spacing: -0.01em; margin: 0 0 14px; font-weight: 600; }
  .text { margin: 0; max-width: 640px; }
  figure { margin: 32px 0 0; }
  .stage { display: flex; justify-content: center; align-items: center; padding: clamp(24px, 6vw, 56px);
    border-radius: 20px; background: linear-gradient(135deg, ${t.stage[0]}, ${t.stage[1]}); }
  .stage img { display: block; width: 100%; height: auto; }
  .phone { position: relative; width: min(300px, 70%); padding: 10px; border-radius: 40px; background: var(--frame);
    box-shadow: 0 30px 60px -30px rgba(0,0,0,${dark ? 0.8 : 0.45}); }
  .phone img { border-radius: 30px; }
  .notch { position: absolute; top: 18px; left: 50%; width: 30%; height: 18px; margin-left: -15%; border-radius: 99px; background: var(--frame); z-index: 1; }
  .browser { width: 100%; overflow: hidden; border-radius: 12px; background: ${dark ? "#2a2d35" : "#ffffff"};
    box-shadow: 0 30px 60px -30px rgba(0,0,0,${dark ? 0.8 : 0.4}); }
  .bar { display: flex; gap: 7px; align-items: center; height: 34px; padding: 0 14px; border-bottom: 1px solid ${dark ? "#3a3d46" : "#ececec"}; }
  .bar i { width: 10px; height: 10px; border-radius: 50%; background: ${dark ? "#4a4e58" : "#dcdcd8"}; }
  .card { width: min(560px, 100%); }
  .card img { border-radius: 14px; box-shadow: 0 30px 60px -30px rgba(0,0,0,${dark ? 0.8 : 0.4}); }
  figcaption { color: var(--muted); font-size: 15px; margin-top: 12px; text-align: center; }
  footer { margin-top: 88px; padding-top: 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
  <header>
    <p class="kicker">Case study</p>
    <h1>${esc(cs.title)}</h1>
    ${cs.meta ? `<p class="meta">${esc(cs.meta)}</p>` : ""}
  </header>${body}
  <footer>Written with CaseProof.</footer>
</main>
</body>
</html>`;
}

/* ---------- Markdown ---------- */
export function toMarkdown(cs: CaseStudy): string {
  const parts = [`# ${cs.title}`];
  if (cs.meta) parts.push(`*${cs.meta}*`);
  for (const s of cs.sections) {
    parts.push(`## ${s.label}`, s.text);
    for (const f of s.figures) {
      const alt = (f.material.caption || f.material.name).replace(/[[\]]/g, "");
      parts.push(`![${alt}](${f.file.replace(/\.(jpg|png)$/, ".png")})` + (f.material.caption ? `\n*${f.material.caption}*` : ""));
    }
  }
  return parts.join("\n\n") + "\n";
}

/** A .zip with the .md file and an images folder (each image framed in the chosen theme). */
export async function toMarkdownZip(cs: CaseStudy, t: Theme = theme()): Promise<Blob> {
  const folder = slug(cs.title) || "case-study";
  const files: { name: string; data: Uint8Array }[] = [
    { name: `${folder}/case-study.md`, data: new TextEncoder().encode(toMarkdown(cs)) },
  ];
  for (const s of cs.sections) {
    for (const f of s.figures) {
      const png = await renderFramed(f, t);
      files.push({
        name: `${folder}/${f.file.replace(/\.(jpg|png)$/, ".png")}`,
        data: new Uint8Array(await png.arrayBuffer()),
      });
    }
  }
  return zip(files);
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

function toDataUrl(blob: Blob): Promise<string> {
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

function zip(files: { name: string; data: Uint8Array }[]): Blob {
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
