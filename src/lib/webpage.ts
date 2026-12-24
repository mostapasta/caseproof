// Reads a public web page: its title, readable text and the pictures on it. Server only. No libraries.

const MAX_BYTES = 4 * 1024 * 1024;

export type Page = { url: string; title: string; text: string; images: { url: string; label: string }[] };

/** Refuse addresses that point at this server or a private network. */
function safe(raw: string): URL {
  const url = new URL(raw);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Vera can only open web addresses (http or https).");
  const host = url.hostname.toLowerCase();
  const local =
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host === "[::1]" ||
    !host.includes(".");
  if (local) throw new Error("Vera can only open public web pages.");
  return url;
}

export async function readPage(raw: string): Promise<Page> {
  const url = safe(raw);
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Vera/1.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  if (!res.ok) throw new Error(`Vera couldn’t open this page (error ${res.status}). Is it public?`);
  safe(res.url || url.toString()); // a redirect mustn't lead somewhere private
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("html")) throw new Error("This link isn’t a web page. Add the file itself instead.");
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new Error("This page is too large for Vera to read.");
  const html = (await res.text()).slice(0, MAX_BYTES);
  return { url: res.url || url.toString(), ...extract(html, res.url || url.toString()) };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", mdash: "—", ndash: "–", hellip: "…" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });

export function extract(html: string, base: string) {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "");
  const meta = (name: string) =>
    decode(
      html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`, "i"))?.[1] ??
        html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`, "i"))?.[1] ??
        "",
    );

  // Pictures: the share image, then images in the page, largest-looking first, no icons or logos
  const images: { url: string; label: string }[] = [];
  const add = (src: string, alt: string) => {
    try {
      const abs = new URL(decode(src.trim()), base).toString();
      if (!/^https:/.test(abs) || /\.svg(\?|$)|favicon|logo|icon|avatar|sprite|pixel|tracking/i.test(abs)) return;
      if (images.some((i) => i.url.split("?")[0] === abs.split("?")[0])) return;
      images.push({ url: abs, label: alt ? decode(alt).slice(0, 80) : "" });
    } catch {
      /* not a usable address */
    }
  };
  const og = meta("og:image");
  if (og) add(og, "Share image");
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const srcset = tag.match(/\ssrcset=["']([^"']+)["']/i)?.[1];
    const largest = srcset
      ?.split(",")
      .map((c) => c.trim().split(/\s+/))
      .sort((a, b) => parseFloat(b[1] ?? "0") - parseFloat(a[1] ?? "0"))[0]?.[0];
    const src = largest ?? tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    if (src && !src.startsWith("data:")) add(src, tag.match(/\salt=["']([^"']*)["']/i)?.[1] ?? "");
    if (images.length >= 16) break;
  }

  // Text: drop what isn't content, keep blocks on their own lines
  const body = (html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html)
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|section|article|h[1-6]|li|ul|ol|tr|table|figure|figcaption|blockquote|header|main)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const lines = decode(body)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1);
  // Framer and similar builders repeat text for each screen size: keep each line once
  const seen = new Set<string>();
  const text = [meta("description"), ...lines]
    .filter((l) => {
      const k = l.toLowerCase();
      if (!l || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join("\n")
    .slice(0, 50000);

  return { title, text, images: images.slice(0, 12).map((i, n) => ({ ...i, label: `image ${n + 1}${i.label ? `: ${i.label}` : ""}` })) };
}
