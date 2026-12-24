// POST /api/read → what one item of the designer's work shows, fact by fact.
import { readItem } from "@/lib/ai/reader";
import { isPractice } from "@/lib/ai/client";
import type { ReadableItem } from "@/lib/analysis";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { item, project } = (await request.json()) as {
      item: ReadableItem;
      project: { name: string; role: string; timeframe: string };
    };
    const notes = await readItem(item, project);
    return Response.json({ notes, practice: isPractice() });
  } catch (error) {
    console.error("Read error:", error);
    return Response.json({ error: reasonOf(error, "Vera couldn’t read this item.") }, { status: 500 });
  }
}

/** Show the AI's own plain reason (limit reached, bad key…) instead of a vague error. */
function reasonOf(error: unknown, fallback: string) {
  const m = error instanceof Error ? error.message : "";
  if (/timeout|aborted/i.test(m)) return "Gemini took too long to answer. Try again in a minute.";
  return /^(Gemini|The Gemini|Vera)/.test(m) ? m : fallback;
}
