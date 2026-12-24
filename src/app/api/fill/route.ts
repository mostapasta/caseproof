// POST /api/fill → a missing part of the case study, written from the designer's answer.
import { writeGap, type GapAnswer } from "@/lib/ai/gapwriter";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as GapAnswer;
    if (!input.picked?.length && !input.own?.trim()) return Response.json({ error: "Pick an answer or write a few words." }, { status: 400 });
    return Response.json(await writeGap(input));
  } catch (error) {
    console.error("Fill error:", error);
    const m = error instanceof Error ? error.message : "";
    return Response.json({ error: /^(Gemini|The Gemini|Vera)/.test(m) ? m : "Vera couldn’t write this part. Please try again." }, { status: 500 });
  }
}
