// Shared setup for every AI job. Server only.
// Vera works with Claude (ANTHROPIC_API_KEY) or, for free, with Google Gemini (GEMINI_API_KEY).
// With neither key, it runs in practice mode: simple rules instead of AI.
import Anthropic from "@anthropic-ai/sdk";

export type Provider = "claude" | "gemini" | "practice";

/** Which AI Vera uses right now: Claude first, then Gemini, else practice mode. */
export function provider(): Provider {
  if (process.env.CASEPROOF_PRACTICE_MODE === "1") return "practice";
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "claude";
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  return "practice";
}

/** Practice mode: no AI key (or switched on), so the jobs use simple rules instead. */
export function isPractice() {
  return provider() === "practice";
}

export const WRITING_MODEL = "claude-sonnet-5-5"; // drafting and checking need careful reading

type Picture = { data?: string; url?: string; label: string };

/** Ask the AI for JSON that follows a schema, and parse it. */
export async function askJson<T>(options: {
  model: string; // the Claude model; Gemini uses GEMINI_MODEL for every job
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  // pictures to look at: a data URL (screens, PDF pages) or a web address (pictures on a linked page)
  images?: Picture[];
}): Promise<T> {
  return provider() === "gemini" ? askGemini<T>(options) : askClaude<T>(options);
}

/* ---------- Claude ---------- */

async function askClaude<T>({
  model,
  system,
  prompt,
  schema,
  maxTokens = 2000,
  images = [],
}: Parameters<typeof askJson>[0]): Promise<T> {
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
function imageBlocks(image: Picture): Anthropic.ContentBlockParam[] {
  const label: Anthropic.TextBlockParam = { type: "text", text: `[${image.label}]` };
  if (image.url) return [label, { type: "image", source: { type: "url", url: image.url } }];
  const match = image.data?.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
  if (!match) return [];
  const media = match[1] as "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  return [label, { type: "image", source: { type: "base64", media_type: media, data: match[2] } }];
}

/* ---------- Gemini (free tier) ---------- */

const GEMINI_URL = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/models"; // override only for testing
// "gemini-flash-lite-latest": Google's current Flash-Lite model, which has the most generous free tier
const geminiModel = () => process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

async function askGemini<T>({ system, prompt, schema, maxTokens = 2000, images = [] }: Parameters<typeof askJson>[0]): Promise<T> {
  // Gemini can't open picture addresses itself, so Vera's server fetches them first
  const parts: Part[] = [];
  for (const image of images.slice(0, 12)) {
    const inline = image.url ? await fetchPicture(image.url) : fromDataUrl(image.data);
    if (!inline) continue;
    parts.push({ text: `[${image.label}]` }, { inline_data: inline });
  }
  parts.push({ text: prompt });

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      // Gemini counts its thinking in this limit too, so leave plenty of room for the answer
      maxOutputTokens: Math.max(maxTokens * 2, 16000),
      temperature: 0.2, // careful, not creative
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      // Reading carefully doesn't need long thinking: answers come much faster
      thinkingConfig: { thinkingLevel: "low" },
    },
  };

  let data;
  try {
    data = await callGemini(body);
  } catch (e) {
    // Older Gemini models don't know thinkingLevel: ask again without it
    if (!(e instanceof Error) || !/thinking/i.test(e.message)) throw e;
    const { thinkingConfig: _skip, ...config } = body.generationConfig;
    void _skip;
    data = await callGemini({ ...body, generationConfig: config });
  }
  const text: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string; thought?: boolean }) => (p.thought ? "" : (p.text ?? "")))
      .join("") ?? "";
  if (!text.trim()) {
    const reason = data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? "no answer";
    throw new Error(
      reason === "MAX_TOKENS"
        ? "Gemini ran out of room for its answer. Try fewer or smaller files."
        : `Gemini gave no answer (${reason}).`,
    );
  }
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as T;
}

/** Call Gemini. On the free tier's per-minute limit, wait and try again, twice at most. */
async function callGemini(body: unknown, attempt = 0): Promise<{ candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }> {
  const res = await fetch(`${GEMINI_URL}/${geminiModel()}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY!.trim() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (res.ok) return res.json();

  const detail = await res.json().catch(() => ({}));
  const message: string = detail?.error?.message ?? res.statusText;
  if ((res.status === 429 || res.status === 503) && attempt < 2) {
    // The error says how long to wait ("retryDelay": "23s"); otherwise wait a little longer each time
    const hint = JSON.stringify(detail).match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1];
    const wait = Math.min(hint ? Number(hint) * 1000 + 500 : 8000 * (attempt + 1), 30_000);
    await new Promise((r) => setTimeout(r, wait));
    return callGemini(body, attempt + 1);
  }
  console.error(`Gemini error ${res.status}:`, message);
  if (res.status === 400 && /thinking/i.test(message)) throw new Error(`Gemini thinking setting not supported: ${message}`);
  if (res.status === 429) {
    // Google says which limit: per minute, per day, or "limit: 0" (this model has no free tier)
    const none = /limit:\s*0\b/.test(message);
    const daily = /per ?day|PerDay|daily/i.test(message);
    throw new Error(
      none
        ? `Gemini’s free tier doesn’t include “${geminiModel()}”. Set GEMINI_MODEL=gemini-flash-lite-latest ${settingsPlace()}.`
        : daily
          ? "Gemini’s free daily limit is used up. It resets tomorrow (Pacific time)."
          : `Gemini’s free limit is reached for now. Wait a minute. (${message.slice(0, 180)})`,
    );
  }
  if (res.status === 400 && /api key/i.test(message)) throw new Error(`The Gemini API key isn’t valid. Check GEMINI_API_KEY ${settingsPlace()}. (${message.slice(0, 120)})`);
  if (res.status === 404) throw new Error(`Gemini doesn’t know the model “${geminiModel()}”. Set GEMINI_MODEL ${settingsPlace()}.`);
  throw new Error(`Gemini couldn’t answer (${res.status}): ${message.slice(0, 160)}`);
}

/** Where the settings live: the project's settings online, .env.local on a laptop */
function settingsPlace() {
  return process.env.VERCEL ? "in your Vercel project’s Environment Variables, then redeploy" : "in .env.local";
}

function fromDataUrl(data?: string) {
  const match = data?.match(/^data:([\w/+.-]+);base64,(.+)$/);
  return match ? { mime_type: match[1], data: match[2] } : null;
}

/** Fetch a picture from a public page, as base64. Skips anything too big or not a picture. */
async function fetchPicture(url: string) {
  try {
    if (!/^https:\/\//.test(url)) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp|heic|heif)/.test(type)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 4 * 1024 * 1024) return null;
    return { mime_type: type.split(";")[0], data: bytes.toString("base64") };
  } catch {
    return null;
  }
}
