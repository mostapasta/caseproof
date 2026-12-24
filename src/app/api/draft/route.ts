// POST /api/draft → a full draft (six sections) plus its evidence flags.
// With "section", it writes only that section.
import { writeDraft } from "@/lib/ai/drafter";
import { checkEvidence } from "@/lib/ai/checker";
import { isPractice } from "@/lib/ai/client";
import type { ProjectPayload, SourcePayload } from "@/lib/draft";
import type { SectionKey } from "@/lib/sections";

export async function POST(request: Request) {
  try {
    const { project, sources, section } = (await request.json()) as {
      project: ProjectPayload;
      sources: SourcePayload;
      section?: SectionKey;
    };
    const all = await writeDraft(project, sources, section);
    const sections = section ? { [section]: all[section] } : all;
    const flags = await checkEvidence(sections, sources);
    return Response.json({ sections, flags, practice: isPractice() });
  } catch (error) {
    console.error("Draft error:", error);
    return Response.json(
      { error: "The draft couldn’t be written. Please try again." },
      { status: 500 },
    );
  }
}
