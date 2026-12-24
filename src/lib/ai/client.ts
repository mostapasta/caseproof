// Shared setup for every AI job. Server only.
import Anthropic from "@anthropic-ai/sdk";

/** Practice mode: no API key (or switched on), so the jobs use simple rules instead of Claude. */
export function isPractice() {
  return process.env.CASEPROOF_PRACTICE_MODE === "1" || !process.env.ANTHROPIC_API_KEY;
}

export const WRITING_MODEL = "claude-sonnet-5-5"; // drafting and checking need careful reading

/** Ask Claude for JSON that follows a schema, and parse it. */
export async function askJson<T>({
  model,
  system,
  prompt,
  schema,
  maxTokens = 2000,
  images = [],
}: {
  model: string;
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  // pictures for Claude to look at: a data URL (screens, PDF pages) or a web address (pictures on a linked page)
  images?: { data?: string; url?: string; label: string }[];
}): Promise<T> {
  const client = new Anthropic();
  const message = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: images.length ? [...images.flatMap(imageBlocks), { type: "text", text: prompt }] : prompt }],
    output_config: { format: { type: "json_schema", schema } },
  });
  const text = message.content.find((b) => b.type === "text")?.text ?? "{}";
  return JSON.parse(text) as T;
}

/** A picture as message content, with its label just before it so Claude can refer to it. */
function imageBlocks(image: { data?: string; url?: string; label: string }): Anthropic.ContentBlockParam[] {
  const label: Anthropic.TextBlockParam = { type: "text", text: `[${image.label}]` };
  if (image.url) return [label, { type: "image", source: { type: "url", url: image.url } }];
  const match = image.data?.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
  if (!match) return [];
  const media = match[1] as "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  return [label, { type: "image", source: { type: "base64", media_type: media, data: match[2] } }];
}
