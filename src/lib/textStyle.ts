// Styling single pieces of text on the case study: a headline in another font, a sentence in the accent colour,
// a bold word. The design (template) sets how everything looks; these are the designer's own exceptions.
import type React from "react";
import { FONTS, type FontKey } from "./style";
import type { TextPath } from "@/components/story/StoryPage";

export type TextStyle = {
  font?: FontKey;
  size?: number; // in px at full width; shrinks on small screens
  color?: string; // #rrggbb
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  case?: "upper" | "lower" | "capitalize";
  align?: "left" | "center" | "right";
  leading?: number; // line height, e.g. 1.4
  tracking?: number; // letter spacing in em, e.g. -0.02
  list?: boolean; // for a section's sentences: show them as bullets
};

/** A stable name for each editable text, so its style can be saved */
export function pathKey(p: TextPath): string {
  switch (p.at) {
    case "title":
    case "tagline":
      return p.at;
    case "meta":
      return `meta:${p.key}`;
    case "headline":
    case "label":
      return `${p.at}:${p.section}`;
    case "line":
      return `line:${p.section}:${p.line}`;
    default:
      return `${p.at}:${p.section}:${p.index}:${p.field}`;
  }
}

/** Where a section's "show as bullets" choice is kept */
export const listKey = (section: string) => `list:${section}`;

/** Which parts can hold bold or linked words (the rest are styled as a whole) */
export const canFormatWords = (p: TextPath) => p.at === "line" || p.at === "tagline";

/** The style as CSS for the element */
export function styleCss(s: TextStyle | undefined): React.CSSProperties | undefined {
  if (!s) return undefined;
  const css: React.CSSProperties = {};
  if (s.font) css.fontFamily = FONTS[s.font].css;
  if (s.size) css.fontSize = `clamp(${Math.round(s.size * 0.55)}px, ${(s.size / 12.8).toFixed(2)}vw, ${s.size}px)`;
  if (s.color) css.color = s.color;
  if (s.bold !== undefined) css.fontWeight = s.bold ? 700 : 400;
  if (s.italic !== undefined) css.fontStyle = s.italic ? "italic" : "normal";
  const lines = [s.underline && "underline", s.strike && "line-through"].filter(Boolean).join(" ");
  if (s.underline !== undefined || s.strike !== undefined) css.textDecoration = lines || "none";
  if (s.case) css.textTransform = s.case;
  if (s.align) {
    css.textAlign = s.align;
    css.display = "block";
  }
  if (s.leading) css.lineHeight = s.leading;
  if (s.tracking !== undefined) css.letterSpacing = `${s.tracking}em`;
  return Object.keys(css).length ? css : undefined;
}

/** Fonts used by text styles, so the page can load them */
export const fontsInStyles = (styles: Record<string, TextStyle> | undefined) =>
  [...new Set(Object.values(styles ?? {}).flatMap((s) => (s.font ? [s.font] : [])))];

/* ---------- Words with formatting ---------- */
// Kept as a small, safe piece of HTML (only <b>, <i>, <u>, <s> and <a href>), next to the sentence's plain text.

const ALLOWED: Record<string, string> = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", S: "s", STRIKE: "s", DEL: "s", A: "a" };
const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeHref = (h: string | null) => (h && /^(https?:\/\/|mailto:)/i.test(h.trim()) ? h.trim() : null);

/** The formatted words of an edited element, cleaned to the safe tags. Returns undefined when nothing is formatted. */
export function richFrom(el: HTMLElement): string | undefined {
  let formatted = false;
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? "");
    if (!(node instanceof HTMLElement)) return "";
    const inner = [...node.childNodes].map(walk).join("");
    // Inline styles from the browser's own formatting commands count as tags too
    const st = node.style;
    let out = inner;
    if (st?.fontWeight && Number(st.fontWeight) >= 600) out = `<b>${out}</b>`;
    if (st?.fontStyle === "italic") out = `<i>${out}</i>`;
    if (st?.textDecorationLine?.includes("underline") || st?.textDecoration?.includes("underline")) out = `<u>${out}</u>`;
    if (st?.textDecorationLine?.includes("line-through") || st?.textDecoration?.includes("line-through")) out = `<s>${out}</s>`;
    if (out !== inner) formatted = true;
    const tag = ALLOWED[node.tagName];
    if (!tag) return out;
    if (tag === "a") {
      const href = safeHref(node.getAttribute("href"));
      if (!href) return out;
      formatted = true;
      return `<a href="${escapeHtml(href)}">${out}</a>`;
    }
    formatted = true;
    return `<${tag}>${out}</${tag}>`;
  };
  const html = [...el.childNodes].map(walk).join("").replace(/\s+/g, " ").trim();
  return formatted ? html : undefined;
}

/** Only HTML made by richFrom is shown as HTML; anything else falls back to plain text */
export function isSafeRich(html: string | undefined): html is string {
  if (!html) return false;
  const tags = html.match(/<[^>]*>/g) ?? [];
  return tags.every((t) => /^<\/?(b|i|u|s)>$/.test(t) || /^<a href="(https?:\/\/|mailto:)[^"<>]*">$/i.test(t) || t === "</a>");
}

/** For downloads as Markdown */
export function richToMarkdown(html: string): string {
  return html
    .replace(/<a href="([^"]*)">(.*?)<\/a>/g, "[$2]($1)")
    .replace(/<\/?b>/g, "**")
    .replace(/<\/?i>/g, "_")
    .replace(/<\/?s>/g, "~~")
    .replace(/<\/?u>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
