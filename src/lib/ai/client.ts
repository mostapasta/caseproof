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
}: {
  model: string;
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<T> {
  const client = new Anthropic();
  const message = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: prompt }],
    output_config: { format: { type: "json_schema", schema } },
  });
  const text = message.content.find((b) => b.type === "text")?.text ?? "{}";
  return JSON.parse(text) as T;
}
