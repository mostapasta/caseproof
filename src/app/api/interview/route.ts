// POST /api/interview → the next interview question as JSON.
import { askNextQuestion, type InterviewInput } from "@/lib/ai/interviewer";

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as InterviewInput;
    const next = await askNextQuestion(input);
    const practice = process.env.CASEPROOF_PRACTICE_MODE === "1" || !process.env.ANTHROPIC_API_KEY;
    return Response.json({ ...next, practice });
  } catch (error) {
    console.error("Interview error:", error);
    return Response.json(
      { error: "The AI couldn’t come up with a question. Please try again." },
      { status: 500 },
    );
  }
}
