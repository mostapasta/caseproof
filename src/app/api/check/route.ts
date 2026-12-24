// POST /api/check → fresh evidence flags for the sections sent (used after a manual edit).
import { checkEvidence } from "@/lib/ai/checker";
import type { Sentence, SourcePayload } from "@/lib/draft";

export async function POST(request: Request) {
  try {
    const { sections, sources, labels } = (await request.json()) as {
      sections: Record<string, Sentence[]>;
      sources: SourcePayload;
      labels?: Record<string, string>;
    };
    const flags = await checkEvidence(sections, sources, labels);
    return Response.json({ flags });
  } catch (error) {
    console.error("Check error:", error);
    return Response.json(
      { error: "The evidence check failed. Please try again." },
      { status: 500 },
    );
  }
}
