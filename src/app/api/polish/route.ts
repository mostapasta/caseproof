// POST /api/polish → the answer written up as 1–2 sentences.
import { polishAnswer, type PolishInput } from "@/lib/ai/polisher";

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as PolishInput;
    const text = await polishAnswer(input);
    return Response.json({ text });
  } catch (error) {
    console.error("Polish error:", error);
    return Response.json({ error: "Couldn’t write the answer up." }, { status: 500 });
  }
}
