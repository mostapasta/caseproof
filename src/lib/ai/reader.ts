// AI job · Reader
// Reads ONE item of the designer's work (a screen, a PDF, a web page or their notes) and writes down
// what it shows, fact by fact, with where each fact is. It never adds anything that isn't there.
import { FACT_TOPICS, practiceRead, type ItemNotes, type ReadableItem } from "@/lib/analysis";
import { askJson, isPractice } from "./client";

export const READER_MODEL = "claude-sonnet-5-5"; // careful reading of pictures and documents

const SYSTEM = `You are the reader inside Vera, an app that turns a UX designer's own work into an honest portfolio case study.

You get ONE item of their work: a screenshot of their design, a document (with page text and some page pictures), a web page (text and pictures), or their own notes. Read it closely, like a senior UX designer reviewing a colleague's project, and write down what it actually shows.

Facts:
- One fact per finding, in plain words, close to how the item says it. Include the item's own numbers, names and quotes exactly.
- Topics: overview, problem, users (target group, personas), research (methods, participants, insights), competitors (and market), process (stages, methods, iterations), decisions (what was chosen and why), testing (methods and results), outcome, reflection, role (the designer's own role and contributions), team, tools, timeline, metric (any number that matters: participants, scores like SUS 82.5, percentages, market sizes).
- "where" says where in the item: "page 4", "screen", "section: Research", "image 2", or "" for the whole item.
- "quote" is the item's exact words for that fact when the item has text (at most 30 words). For pictures without readable text, "".
- Text inside pictures counts: charts, sticky notes, survey results, persona cards, slides. Read it.
- Never guess, never add what the item doesn't show, never make numbers stronger. If something is unclear, leave it out.
- In a screenshot of a design, the names, dates and numbers inside the interface (“3 of 6 done”, “12 days left”, a plan called “Semester in Lyon”) are sample content of the design, not facts about the project. Describe what the design does and why (topic process or decisions, e.g. “The plan screen shows progress through 6 milestones”), never as a metric, and never as the project's overview or outcome.
- Skip navigation, cookie banners, footers and anything that isn't about this project.
- Up to 40 facts. The most useful ones first.

Screen:
- If the item is a screenshot of a design, say in one sentence what the screen shows ("The milestone checklist, with three steps done") and its platform. Otherwise shows is "" and platform "none".
- focus: for a screenshot, the one part of the screen that best shows the design idea (a card, a key button, a chart), as x, y, w, h fractions of the screen (0 to 1; w and h at least 0.2), with a label of max 5 words ("Milestone progress card"). For anything else: x 0, y 0, w 1, h 1, label "".`;

const SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    kind: { type: "string", enum: ["screen", "document", "slides", "web page", "notes", "chart", "photo", "other"] },
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic: { type: "string", enum: FACT_TOPICS },
          text: { type: "string" },
          where: { type: "string" },
          quote: { type: "string" },
        },
        required: ["topic", "text", "where", "quote"],
        additionalProperties: false,
      },
    },
    screen: {
      type: "object",
      properties: {
        shows: { type: "string" },
        platform: { type: "string", enum: ["phone", "tablet", "desktop", "web", "none"] },
        focus: {
          type: "object",
          properties: { x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" }, label: { type: "string" } },
          required: ["x", "y", "w", "h", "label"],
          additionalProperties: false,
        },
      },
      required: ["shows", "platform", "focus"],
      additionalProperties: false,
    },
  },
  required: ["summary", "kind", "facts", "screen"],
  additionalProperties: false,
};

type Raw = Pick<ItemNotes, "summary" | "kind" | "facts" | "screen">;

export async function readItem(
  item: ReadableItem,
  project: { name: string; role: string; timeframe: string },
): Promise<ItemNotes> {
  if (isPractice()) return practiceRead(item);

  const images = [
    ...(item.images ?? []).map((i) => ({ data: i.data, label: i.label })),
    ...(item.imageUrls ?? []).slice(0, 10).map((i) => ({ url: i.url, label: i.label })),
  ];
  const what =
    item.type === "image"
      ? "a screenshot of their design"
      : item.type === "pdf"
        ? "a PDF document. Its text is below with [Page n] markers; some pages are also shown as pictures"
        : item.type === "link"
          ? `a web page (${item.url}). Its text is below; pictures from the page are shown as image 1, image 2…`
          : "their own notes";

  const raw = await askJson<Raw>({
    model: READER_MODEL,
    system: SYSTEM,
    images,
    prompt: `Project: ${project.name}${project.role ? `\nDesigner's role: ${project.role}` : ""}${project.timeframe ? `\nTimeframe: ${project.timeframe}` : ""}

This item is ${what}. Its name: "${item.name}".
${item.text ? `\nText:\n"""\n${item.text.slice(0, 60000)}\n"""` : ""}

Read it and return the summary, the facts, and the screen.`,
    schema: SCHEMA,
    maxTokens: 6000,
  });

  return {
    alias: item.alias,
    id: item.id,
    name: item.name,
    type: item.type,
    summary: raw.summary,
    kind: raw.kind,
    facts: raw.facts.filter((f) => f.text.trim()),
    screen: { ...raw.screen, focus: tidyFocus(raw.screen.focus) },
  };
}

/** Keep a focus box inside the screen and big enough to read */
function tidyFocus(f?: { x: number; y: number; w: number; h: number; label: string }) {
  if (!f || !f.label) return undefined;
  const w = Math.min(1, Math.max(0.2, f.w || 0));
  const h = Math.min(1, Math.max(0.15, f.h || 0));
  const x = Math.min(1 - w, Math.max(0, f.x || 0));
  const y = Math.min(1 - h, Math.max(0, f.y || 0));
  if (w > 0.95 && h > 0.95) return undefined; // the whole screen isn't a detail
  return { x, y, w, h, label: f.label.trim() };
}
