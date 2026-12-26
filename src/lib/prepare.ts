// Makes each item of the designer's work ready for reading, in the browser:
// screens are shrunk to a sensible size, PDFs become page text plus pictures of the visual pages,
// and links are fetched through Vera's server. Nothing leaves the browser except what's sent for reading.
import type { ReadableItem } from "./analysis";
import { BOARD_HINT, lookAtPdf } from "./figma";
import type { Material } from "./types";

const MAX_SIDE = 1400; // px, the long side of a screen sent for reading
const PDF_PAGES_AS_PICTURES = 8;
const PDF_MAX_PAGES = 60;
// Online hosts take about 4.5 MB per request, so what's sent for reading stays under this
const MAX_SEND = 3_800_000; // characters of JSON
const MAX_TEXT = 1_000_000;

/** Make the pictures smaller (and, as a last step, fewer) until the request fits */
async function fitPictures(images: { data: string; label: string }[], textLength: number) {
  const size = (list: typeof images) => Math.min(textLength, MAX_TEXT) + list.reduce((n, x) => n + x.data.length + x.label.length, 0);
  let list = images;
  let side = MAX_SIDE;
  while (size(list) > MAX_SEND && list.length > 0) {
    side = Math.round(side * 0.8);
    if (side < 700) {
      list = list.slice(0, -1); // drop the last picture page; its text is still read
      continue;
    }
    list = await Promise.all(list.map(async (x) => ({ ...x, data: await shrink(await (await fetch(x.data)).blob(), side) })));
  }
  return list;
}

/** Load a picture from a file */
function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image couldn’t be opened."));
    };
    img.src = url;
  });
}

/** A smaller JPEG copy of a screen, as a data URL */
export async function shrink(blob: Blob, maxSide = MAX_SIDE): Promise<string> {
  const img = await loadImage(blob);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

/** A PDF's text, page by page, plus pictures of the pages that are mostly visual (charts, slides, persona cards). */
async function readPdf(
  blob: Blob,
  onPage: (page: number, of: number) => void,
): Promise<{ text: string; images: { data: string; label: string }[] }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, PDF_MAX_PAGES);
  const texts: string[] = [];
  const visual: { page: number; chars: number }[] = [];
  for (let n = 1; n <= pages; n++) {
    onPage(n, pages);
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let line = "";
    const lines: string[] = [];
    for (const it of content.items) {
      if (!("str" in it)) continue;
      line += it.str;
      if (it.hasEOL) {
        lines.push(line.trim());
        line = "";
      } else line += " ";
    }
    if (line.trim()) lines.push(line.trim());
    const text = lines.filter(Boolean).join("\n").replace(/ {2,}/g, " ");
    texts.push(`[Page ${n}]\n${text}`);
    visual.push({ page: n, chars: text.length });
  }
  // Pictures: the first page, then the pages with the least text (they're likely charts or slides)
  const pick = [visual[0], ...visual.slice(1).sort((a, b) => a.chars - b.chars)]
    .filter(Boolean)
    .slice(0, PDF_PAGES_AS_PICTURES)
    .sort((a, b) => a.page - b.page);
  const images: { data: string; label: string }[] = [];
  for (const { page: n } of pick) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 1100 / Math.max(base.width, base.height)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    images.push({ data: canvas.toDataURL("image/jpeg", 0.78), label: `Page ${n}` });
  }
  await doc.cleanup();
  return { text: texts.join("\n\n"), images };
}

/** Ready one item for reading. Calls onStatus with a short line for the progress screen. */
export async function prepare(
  material: Material,
  alias: string,
  onStatus: (line: string) => void,
): Promise<ReadableItem> {
  const base = { id: material.id, alias, name: material.name };
  if (material.type === "image" && material.file) {
    onStatus("Looking at the screen");
    return { ...base, type: "image", images: [{ data: await shrink(material.file), label: "screen" }] };
  }
  if (material.type === "pdf" && material.file) {
    const { text: pages, images } = await readPdf(material.file, (n, of) => onStatus(`Reading page ${n} of ${of}`));
    // A FigJam board: tell the reader that the short texts are sticky notes, sorted by the section titles
    const text = (await lookAtPdf(material.file)).board ? `${BOARD_HINT}\n\n${pages}` : pages;
    return { ...base, type: "pdf", text: text.slice(0, MAX_TEXT), images: await fitPictures(images, text.length) };
  }
  if (material.type === "link" && material.url) {
    onStatus("Opening the page");
    const res = await fetch("/api/read-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: material.url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Vera couldn’t open this page.");
    return {
      ...base,
      name: data.title || material.name,
      type: "link",
      url: data.url,
      text: data.text,
      imageUrls: data.images,
    };
  }
  return { ...base, type: "text", text: material.text ?? "" };
}
