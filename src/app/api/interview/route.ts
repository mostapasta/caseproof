// POST /api/interview → the next interview question as JSON.
import { askNextQuestion, type InterviewInput } from "@/lib/ai/interviewer";
import { isPractice } from "@/lib/ai/client";

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as InterviewInput;
    const next = await askNextQuestion(input);
    return Response.json({ ...next, practice: isPractice() });
  } catch (error) {
    console.error("Interview error:", error);
    return Response.json(
      { error: "The AI couldn’t come up with a question. Please try again." },
      { status: 500 },
    );
  }
}
