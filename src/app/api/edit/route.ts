// POST /api/edit → the editor's reply, new facts the designer stated, and the edits to apply.
import { editCaseStudy, type EditInput } from "@/lib/ai/editor";

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as EditInput;
    return Response.json(await editCaseStudy(input));
  } catch (error) {
    console.error("Edit error:", error);
    return Response.json({ error: "The AI couldn’t answer. Please try again." }, { status: 500 });
  }
}
