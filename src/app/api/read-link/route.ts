// POST /api/read-link → the text and pictures of a public web page the designer linked.
// The server fetches it (browsers can't read other sites). Private and local addresses are refused.
import { readPage } from "@/lib/webpage";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const { url } = (await request.json()) as { url: string };
    return Response.json(await readPage(url));
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    console.error("Read link error:", reason);
    return Response.json(
      { error: reason.startsWith("Vera") ? reason : "Vera couldn’t open this page. Is it public?" },
      { status: 400 },
    );
  }
}
