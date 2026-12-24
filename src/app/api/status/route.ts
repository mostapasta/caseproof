// GET /api/status → whether the app runs with real AI or in practice mode.
// GET /api/status?check=1 → also sends the AI one tiny question, to test the key and the connection.
import { connection } from "next/server";
import { askJson, isPractice, provider } from "@/lib/ai/client";

export async function GET(request: Request) {
  await connection(); // check on every request, not once at build time
  const base = { practice: isPractice(), provider: provider(), model: provider() === "gemini" ? process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest" : undefined };
  if (!new URL(request.url).searchParams.get("check") || isPractice()) return Response.json(base);

  const started = Date.now();
  try {
    const answer = await askJson<{ ok: boolean }>({
      model: "claude-haiku-5-5",
      system: "Answer with JSON only.",
      prompt: 'Reply {"ok": true}.',
      schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
      maxTokens: 50,
    });
    return Response.json({ ...base, check: "works", answer, seconds: (Date.now() - started) / 1000 });
  } catch (e) {
    return Response.json({ ...base, check: "failed", reason: e instanceof Error ? e.message : String(e), seconds: (Date.now() - started) / 1000 });
  }
}
