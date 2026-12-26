// Figma work, the free way: Figma links need the owner's sign-in, so Vera asks for a PDF export instead,
// then treats the PDF like the designer meant it: a design file's frames become screens,
// and a FigJam board is read as research (sticky notes, sections).

/** Is this a Figma or FigJam link? "board" for FigJam, "design" for everything else on figma.com */
export function figmaLinkKind(url: string): "design" | "board" | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/(^|\.)figma\.com$/i.test(u.hostname)) return null;
  return /^\/board\//.test(u.pathname) ? "board" : "design";
}

export type PdfLook = {
  fromFigma: boolean; // made by Figma or FigJam (the PDF says so)
  board: boolean; // looks like a FigJam board: one or a few very large pages
  screens: boolean; // pages look like app or web screens, not paper
  pages: number;
};

// Paper sizes in points (A3, A4, A5, Letter, Legal, Tabloid), either way round
const PAPER = [
  [842, 1191],
  [595, 842],
  [420, 595],
  [612, 792],
  [612, 1008],
  [792, 1224],
];
const isPaper = (w: number, h: number) => PAPER.some(([a, b]) => (Math.abs(w - a) < 12 && Math.abs(h - b) < 12) || (Math.abs(w - b) < 12 && Math.abs(h - a) < 12));

async function openPdf(blob: Blob) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
}

/** What kind of PDF this is, from its own information and its page sizes. Never throws. */
export async function lookAtPdf(blob: Blob): Promise<PdfLook> {
  const none = { fromFigma: false, board: false, screens: false, pages: 0 };
  try {
    const doc = await openPdf(blob);
    const meta = (await doc.getMetadata().catch(() => null)) as { info?: Record<string, unknown> } | null;
    const said = [meta?.info?.Producer, meta?.info?.Creator].map((x) => String(x ?? "")).join(" ");
    const fromFigma = /figma|figjam/i.test(said);
    const sizes: { w: number; h: number }[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
      const v = (await doc.getPage(n)).getViewport({ scale: 1 });
      sizes.push({ w: v.width, h: v.height });
    }
    const pages = doc.numPages;
    await doc.cleanup();
    const huge = sizes.some((s) => Math.max(s.w, s.h) > 2400);
    const board = fromFigma && pages <= 4 && huge;
    // Screens: no paper sizes, and each page shaped like a phone, tablet or desktop screen
    const screenish = sizes.every((s) => !isPaper(s.w, s.h) && Math.max(s.w, s.h) <= 4000 && s.h / s.w >= 0.5 && s.h / s.w <= 2.6);
    return { fromFigma, board, screens: !board && screenish && (fromFigma || pages >= 2), pages };
  } catch {
    return none;
  }
}

/** Each page as a picture file, for using a Figma export's frames as screens */
export async function pagesAsImages(blob: Blob, name: string, max: number): Promise<File[]> {
  const doc = await openPdf(blob);
  const out: File[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, max); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const png = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (png) out.push(new File([png], `${name} · frame ${n}.png`, { type: "image/png" }));
  }
  await doc.cleanup();
  return out;
}

/** A line for the reader when the PDF is a FigJam board, so research gets read as research */
export const BOARD_HINT =
  "[This PDF is an exported FigJam board. Short texts are sticky notes: they are research notes, quotes, ideas or decisions from the designer's workshop. Section and frame titles say what the notes around them are about (for example “Pain points”, “Insights”, “How might we”). Read every note and use the titles to tell which part of the story each one belongs to.]";
