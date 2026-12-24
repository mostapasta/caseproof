// POST /api/illustrate → one illustration (SVG) for a section.
import { drawIllustration } from "@/lib/ai/illustrator";
import type { ArtKind } from "@/lib/art";

export async function POST(request: Request) {
  try {
    const { scene, kind, seed } = (await request.json()) as { scene: string; kind: ArtKind; seed: number };
    return Response.json(await drawIllustration(scene ?? "", kind ?? "intro", seed ?? Date.now()));
  } catch (error) {
    console.error("Illustrate error:", error);
    return Response.json({ error: "Couldn’t draw the illustration. Please try again." }, { status: 500 });
  }
}
