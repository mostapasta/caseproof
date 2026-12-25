// POST /api/assist → Ask Vera: a short reply and the actions that change the page.
import { assist, type AssistInput } from "@/lib/ai/assistant";
import { isPractice } from "@/lib/ai/client";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as AssistInput;
    if (!input.message?.trim()) return Response.json({ error: "Type what you’d like to change." }, { status: 400 });
    return Response.json({ ...(await assist(input)), practice: isPractice() });
  } catch (error) {
    console.error("Assist error:", error);
    const m = error instanceof Error ? error.message : "";
    return Response.json({ error: /^(Gemini|The Gemini|Vera)/.test(m) ? m : "Vera couldn’t do that just now. Please try again." }, { status: 500 });
  }
}
