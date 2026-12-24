// GET /api/status → whether the app runs with real AI or in practice mode.
import { connection } from "next/server";
import { isPractice } from "@/lib/ai/client";

export async function GET() {
  await connection(); // check on every request, not once at build time
  return Response.json({ practice: isPractice() });
}
