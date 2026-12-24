// POST /api/check → fresh evidence flags for the sections sent (used after a manual edit).
import { checkEvidence } from "@/lib/ai/checker";
import type { Sentence, SourcePayload } from "@/lib/draft";
import type { SectionKey } from "@/lib/sections";

export async function POST(request: Request) {
  try {
    const { sections, sources } = (await request.json()) as {
      sections: Partial<Record<SectionKey, Sentence[]>>;
      sources: SourcePayload;
    };
    const flags = await checkEvidence(sections, sources);
    return Response.json({ flags });
  } catch (error) {
    console.error("Check error:", error);
    return Response.json(
      { error: "The evidence check failed. Please try again." },
      { status: 500 },
    );
  }
}
