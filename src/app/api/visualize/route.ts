// POST /api/visualize → headline, process steps and illustration brief for each section.
import { planVisuals, type VisualizeInput } from "@/lib/ai/visualizer";
import { isPractice } from "@/lib/ai/client";

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as VisualizeInput;
    return Response.json({ sections: await planVisuals(input), practice: isPractice() });
  } catch (error) {
    console.error("Visualize error:", error);
    return Response.json({ error: "Couldn’t plan the visuals. Please try again." }, { status: 500 });
  }
}
