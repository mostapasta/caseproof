// Turns a draft into a finished case study: a single web page (images inside) or Markdown + images in a .zip.
// Runs in the browser. No libraries needed.
import type { Draft } from "./draft";
import { SECTIONS } from "./sections";
import type { Material, Project } from "./types";

export type Figure = { material: Material; file: string; dataUrl: string };
export type CaseStudy = {
  title: string;
  meta: string;
  sections: { label: string; text: string; figures: Figure[] }[];
};

/** Collect the text and the images each section's sentences point to. Empty sections are left out. */
export async function buildCaseStudy(project: Project, draft: Draft, materials: Material[]): Promise<CaseStudy> {
  const used = new Set<string>();
  const sections: CaseStudy["sections"] = [];
  let n = 0;
  for (const { key, label } of SECTIONS) {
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
        figures.push({
          material,
          file: `images/${String(n).padStart(2, "0")}-${slug(material.name) || "image"}.${ext}`,
          dataUrl: await toDataUrl(material.file!),
        });
      }
    }
    sections.push({ label, text: sentences.map((s) => s.text.trim()).join(" "), figures });
  }
  return {
    title: project.name,
    meta: [project.role, project.timeframe].filter(Boolean).join(" · "),
    sections,
  };
}

/* ---------- Web page ---------- */
export function toHtml(cs: CaseStudy): string {
  const body = cs.sections
    .map(
      (s) => `
    <section>
      <h2>${esc(s.label)}</h2>
      <p>${esc(s.text)}</p>${s.figures
        .map(
          (f) => `
      <figure>
        <img src="${f.dataUrl}" alt="${esc(f.material.caption || f.material.name)}">
        ${f.material.caption ? `<figcaption>${esc(f.material.caption)}</figcaption>` : ""}
      </figure>`,
        )
        .join("")}
    </section>`,
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(cs.title)}</title>
<style>
  :root { --fg: #16181d; --muted: #5b6070; --line: #e3e3de; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: var(--fg);
    font: 18px/1.7 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  main { max-width: 680px; margin: 0 auto; padding: 72px 24px 96px; }
  h1 { font-size: 40px; line-height: 1.15; letter-spacing: -0.02em; margin: 0; }
  .meta { color: var(--muted); margin: 12px 0 0; font-size: 16px; }
  section { margin-top: 56px; }
  h2 { font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin: 0 0 12px; }
  p { margin: 0; }
  figure { margin: 28px 0 0; }
  img { display: block; max-width: 100%; height: auto; border: 1px solid var(--line); border-radius: 12px; }
  figcaption { color: var(--muted); font-size: 15px; margin-top: 10px; }
  footer { margin-top: 72px; padding-top: 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
  <h1>${esc(cs.title)}</h1>
  ${cs.meta ? `<p class="meta">${esc(cs.meta)}</p>` : ""}${body}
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
      parts.push(`![${alt}](${f.file})` + (f.material.caption ? `\n*${f.material.caption}*` : ""));
    }
  }
  return parts.join("\n\n") + "\n";
}

/** A .zip with the .md file and an images folder. */
export async function toMarkdownZip(cs: CaseStudy): Promise<Blob> {
  const folder = slug(cs.title) || "case-study";
  const files: { name: string; data: Uint8Array }[] = [
    { name: `${folder}/case-study.md`, data: new TextEncoder().encode(toMarkdown(cs)) },
  ];
  for (const s of cs.sections) {
    for (const f of s.figures) {
      files.push({ name: `${folder}/${f.file}`, data: new Uint8Array(await f.material.file!.arrayBuffer()) });
    }
  }
  return zip(files);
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
