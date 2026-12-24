// POST /api/story → the case study's story plan, written from what Vera found.
import { planStory } from "@/lib/ai/storyteller";
import { isPractice } from "@/lib/ai/client";
import type { Analysis } from "@/lib/analysis";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { analysis, project } = (await request.json()) as {
      analysis: Analysis;
      project: { name: string; role: string; timeframe: string };
    };
    return Response.json({ plan: await planStory(analysis, project), practice: isPractice() });
  } catch (error) {
    console.error("Story error:", error);
    const m = error instanceof Error ? error.message : "";
    return Response.json(
      { error: /^(Gemini|The Gemini|Vera)/.test(m) ? m : "Vera couldn’t write the story. Please try again." },
      { status: 500 },
    );
  }
}
