// AI job 7 · Illustrator
// Draws one decorative illustration as SVG, in the 5 canonical colours (recoloured later to the chosen look).
import { artSvg, CANON, sanitizeSvg, type ArtKind } from "@/lib/art";
import { askJson, isPractice, WRITING_MODEL } from "./client";

const SYSTEM = `You are an illustrator. You draw flat, calm editorial illustrations as clean SVG code.

Rules:
- Root: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">. Fill the whole canvas with a background rect.
- Use ONLY these 5 colours, written exactly: ${CANON.join(", ")} (dark ink for outlines and figures, two accents, a soft and a light tone).
- Style: simple geometric shapes, rounded corners, 3–4px ink outlines, generous space, one clear focal point. Simple faceless human figures are fine.
- NEVER draw text, letters, numbers, charts, graphs, data, logos, sticky notes, research artefacts or app screens with content. It is decoration, not evidence.
- No <text>, <image>, <script>, <style>, <foreignObject>, links or filters. Max 70 elements.`;

const SCHEMA = {
  type: "object",
  properties: { svg: { type: "string" } },
  required: ["svg"],
  additionalProperties: false,
};

export async function drawIllustration(scene: string, kind: ArtKind, seed: number): Promise<{ svg: string; ai: boolean }> {
  if (isPractice() || !scene.trim()) return { svg: artSvg(kind, seed), ai: false };
  const out = await askJson<{ svg: string }>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt: `Draw: ${scene.trim()}\nVariation ${seed % 1000} – make it different from other versions.`,
    schema: SCHEMA,
    maxTokens: 6000,
  });
  const safe = sanitizeSvg(out.svg);
  return safe ? { svg: safe, ai: true } : { svg: artSvg(kind, seed), ai: false };
}
