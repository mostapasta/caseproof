// Illustrations for case study sections.
// Every illustration is drawn with the 5 "canonical" colours below, then recoloured to the chosen look,
// so a case study stays consistent when you switch looks.
import type { Theme } from "./themes";

export const CANON = ["#1a1a1a", "#e8743b", "#f2b84b", "#e6d6bf", "#fbf8f3"] as const;
// what each colour is for: ink lines/figures, accent, second accent, soft shapes, light fills

export type ArtKind = "intro" | "statement" | "steps" | "cards" | "highlight" | "list" | "phases";

/** Swap the canonical colours for the look's own palette. */
export function recolor(svg: string, t: Theme) {
  let out = svg;
  CANON.forEach((c, i) => {
    out = out.replace(new RegExp(c, "gi"), `__P${i}__`);
  });
  t.palette.forEach((c, i) => {
    out = out.split(`__P${i}__`).join(c);
  });
  return out;
}

export function svgDataUrl(svg: string) {
  const bytes = new TextEncoder().encode(svg);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

/** Make an SVG safe to show: no scripts, events, links, embedded pages or outside images. */
export function sanitizeSvg(svg: string): string | null {
  const s = svg.trim();
  const start = s.indexOf("<svg");
  const end = s.lastIndexOf("</svg>");
  if (start < 0 || end < 0) return null;
  let out = s.slice(start, end + 6);
  out = out
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<(image|use|a|iframe|object|embed|style)\b[\s\S]*?(\/>|<\/\1>)/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/<text[\s\S]*?<\/text>/gi, ""); // no words in illustrations
  if (!/xmlns=/.test(out)) out = out.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  return out;
}

/* ---------- Generated artwork (no AI): calm geometric scenes, one motif per kind of section ---------- */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function artSvg(kind: ArtKind, seed: number): string {
  const r = rng(seed);
  const [ink, acc, acc2, soft, light] = CANON;
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const W = 640;
  const H = 480;
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${soft}"/>`];

  // soft background blobs
  for (let i = 0; i < 3; i++) {
    const cx = 80 + r() * 480;
    const cy = 60 + r() * 360;
    parts.push(`<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(70 + r() * 110).toFixed(0)}" fill="${light}" opacity="${(0.5 + r() * 0.4).toFixed(2)}"/>`);
  }

  if (kind === "steps" || kind === "phases") {
    // a path of connected stations
    const n = 4 + Math.floor(r() * 2);
    const pts = Array.from({ length: n }, (_, i) => [90 + (i * 460) / (n - 1), 240 + (r() - 0.5) * 160]);
    parts.push(`<path d="M${pts.map((p) => p.map((v) => v.toFixed(0)).join(" ")).join(" L")}" fill="none" stroke="${ink}" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round"/>`);
    pts.forEach(([x, y], i) => {
      const last = i === n - 1;
      parts.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${last ? 34 : 24}" fill="${last ? acc : i % 2 ? acc2 : light}" stroke="${ink}" stroke-width="4"/>`);
    });
  } else if (kind === "statement") {
    // a tangle with one way out
    let d = "M120 240";
    for (let i = 0; i < 7; i++) d += ` Q${(140 + r() * 300).toFixed(0)} ${(80 + r() * 320).toFixed(0)} ${(160 + r() * 280).toFixed(0)} ${(120 + r() * 240).toFixed(0)}`;
    parts.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`);
    parts.push(`<path d="M430 300 C 480 300 500 240 560 230" fill="none" stroke="${acc}" stroke-width="8" stroke-linecap="round"/>`);
    parts.push(`<circle cx="566" cy="229" r="16" fill="${acc}"/>`);
  } else if (kind === "cards") {
    // a fork: options, one chosen
    parts.push(`<path d="M110 240 H260" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>`);
    const ys = [130, 240, 350];
    const chosen = Math.floor(r() * 3);
    ys.forEach((y, i) => {
      parts.push(`<path d="M260 240 C 330 240 340 ${y} 420 ${y}" fill="none" stroke="${i === chosen ? acc : ink}" stroke-width="${i === chosen ? 8 : 4}" stroke-linecap="round" ${i === chosen ? "" : 'stroke-dasharray="3 12"'}/>`);
      parts.push(`<rect x="430" y="${y - 28}" width="110" height="56" rx="18" fill="${i === chosen ? acc : light}" stroke="${ink}" stroke-width="4"/>`);
    });
  } else if (kind === "highlight") {
    // rising bars and a star: things got better
    const n = 4;
    for (let i = 0; i < n; i++) {
      const h = 60 + i * 55 + r() * 20;
      parts.push(`<rect x="${130 + i * 95}" y="${400 - h}" width="64" height="${h.toFixed(0)}" rx="14" fill="${i === n - 1 ? acc : i % 2 ? acc2 : light}" stroke="${ink}" stroke-width="4"/>`);
    }
    parts.push(`<path d="M500 90 l14 30 32 4 -24 22 7 32 -29 -16 -29 16 7 -32 -24 -22 32 -4z" fill="${acc2}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>`);
  } else if (kind === "list") {
    // a loop: learn and go again
    parts.push(`<path d="M200 240 C 200 140 440 140 440 240 C 440 340 200 340 200 240" fill="none" stroke="${ink}" stroke-width="5"/>`);
    parts.push(`<path d="M440 240 l-16 -22 M440 240 l18 -20" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`);
    parts.push(`<circle cx="${pick([200, 320])}" cy="${pick([168, 312])}" r="26" fill="${acc}" stroke="${ink}" stroke-width="4"/>`);
    parts.push(`<circle cx="320" cy="240" r="40" fill="${acc2}" stroke="${ink}" stroke-width="4"/>`);
  } else {
    // context: overlapping shapes, people and a product meeting
    parts.push(`<circle cx="270" cy="240" r="110" fill="${acc2}" stroke="${ink}" stroke-width="4" opacity="0.95"/>`);
    parts.push(`<circle cx="380" cy="240" r="110" fill="${acc}" stroke="${ink}" stroke-width="4" opacity="0.85"/>`);
    parts.push(`<rect x="300" y="170" width="54" height="96" rx="12" fill="${light}" stroke="${ink}" stroke-width="4"/>`);
    parts.push(`<circle cx="327" cy="292" r="14" fill="${ink}"/>`);
  }
  // a few sparkles
  for (let i = 0; i < 4; i++) {
    const x = 40 + r() * 560;
    const y = 30 + r() * 420;
    parts.push(`<path d="M${x.toFixed(0)} ${(y - 9).toFixed(0)} v18 M${(x - 9).toFixed(0)} ${y.toFixed(0)} h18" stroke="${ink}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}
