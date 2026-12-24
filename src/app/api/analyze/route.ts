// POST /api/analyze → everything Vera found, put together: facts, personas, numbers, issues and gaps.
import { analyze } from "@/lib/ai/analyst";
import { isPractice } from "@/lib/ai/client";
import type { ItemNotes } from "@/lib/analysis";

export const maxDuration = 180;

export async function POST(request: Request) {
  try {
    const { items, project } = (await request.json()) as {
      items: ItemNotes[];
      project: { name: string; role: string; timeframe: string };
    };
    const findings = await analyze(items, project);
    return Response.json({ findings, practice: isPractice() });
  } catch (error) {
    console.error("Analyze error:", error);
    return Response.json({ error: "Vera couldn’t put your work together. Please try again." }, { status: 500 });
  }
}
