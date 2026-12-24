// AI job 5 · Case study editor (the chat beside the preview)
// Edits the case study on request, using only the designer's answers, material and
// facts the designer states in the chat. Every change is re-checked for evidence afterwards.
import { sectionLabel } from "@/lib/sections";
import type { Flag, ProjectPayload, Sentence, SourcePayload, SourceRef } from "@/lib/draft";
import { askJson, isPractice, WRITING_MODEL } from "./client";

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type EditInput = {
  project: ProjectPayload;
  order: string[]; // the sections in the case study, in order (may include ones the designer added)
  labels: Record<string, string>;
  sections: Record<string, Sentence[]>;
  flags: Flag[];
  sources: SourcePayload;
  history: ChatTurn[];
  message: string;
};

export type Edit = {
  section: string;
  action: "replace" | "add" | "remove";
  sentenceId: string | null;
  text: string;
  sources: (SourceRef | `fact:${string}`)[];
};

export type EditResult = {
  reply: string;
  facts: { alias: string; section: string; text: string }[];
  edits: Edit[];
};

const SYSTEM = `You are the editor inside CaseProof, a tool for honest UX portfolio case studies. You chat with the designer beside a live preview of their case study and change it when they ask.

You get the case study (sentences with ids like S3 and their sources), the designer's sources (interview answers A1…, material M1…), open evidence flags, and the chat.

What you can do:
- Review: say plainly what the case study lacks (empty sections, unsupported claims, vague parts, missing outcome or reflection) and what the designer could add. Be specific and brief.
- Rewrite: improve clarity, flow, tone, length or structure of existing sentences ("replace"), add sentences ("add") or remove them ("remove").

Honesty rules (most important):
- Every sentence you write must be backed by its sources: list the ids it is based on. Never invent research, users, numbers, quotes, results, tools or decisions, and never make a claim stronger than its source.
- If the designer states a new fact in their message (e.g. "we tested with 6 people"), record it in "facts" with an alias F1, F2… in their words and the section it belongs to. You may then cite it as a source ("F1").
- If they ask you to add something nobody has stated (e.g. "add that conversion went up"), don't add it. Ask them what actually happened or to upload what shows it.
- Keep the designer's first person and wording where you can.

Reply in 1–3 short, friendly sentences saying what you changed or what's missing. Use "edits": [] when you only answer.`;

const schemaFor = (keys: string[]) => ({
  type: "object",
  properties: {
    reply: { type: "string" },
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          alias: { type: "string" },
          section: { type: "string", enum: keys },
          text: { type: "string" },
        },
        required: ["alias", "section", "text"],
        additionalProperties: false,
      },
    },
    edits: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string", enum: keys },
          action: { type: "string", enum: ["replace", "add", "remove"] },
          sentenceId: { type: ["string", "null"] },
          text: { type: "string" },
          sources: { type: "array", items: { type: "string" } },
        },
        required: ["section", "action", "sentenceId", "text", "sources"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "facts", "edits"],
  additionalProperties: false,
});

type Raw = {
  reply: string;
  facts: { alias: string; section: string; text: string }[];
  edits: { section: string; action: Edit["action"]; sentenceId: string | null; text: string; sources: string[] }[];
};

export async function editCaseStudy(input: EditInput): Promise<EditResult> {
  // Short aliases keep the prompt small and the ids safe
  const toRef = new Map<string, SourceRef>();
  const toAlias = new Map<string, string>();
  input.sources.answers.forEach((a, i) => {
    toRef.set(`A${i + 1}`, `answer:${a.id}`);
    toAlias.set(`answer:${a.id}`, `A${i + 1}`);
  });
  input.sources.materials.forEach((m, i) => {
    toRef.set(`M${i + 1}`, `material:${m.id}`);
    toAlias.set(`material:${m.id}`, `M${i + 1}`);
  });
  const sentenceIds = new Map<string, string>();
  let n = 0;
  for (const key of input.order) {
    for (const s of input.sections[key] ?? []) {
      if (s.placeholder) continue;
      sentenceIds.set(`S${++n}`, s.id);
    }
  }

  const raw = isPractice() ? practiceEdit(input) : await askJson<Raw>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt: describe(input, toAlias),
    schema: schemaFor(input.order),
    maxTokens: 3000,
  });

  const factAliases = new Set(raw.facts.map((f) => f.alias));
  const edits: Edit[] = [];
  for (const e of raw.edits) {
    if (!input.order.includes(e.section)) continue;
    const sentenceId = e.sentenceId ? (sentenceIds.get(e.sentenceId) ?? null) : null;
    if (e.action !== "add" && !sentenceId) continue;
    const sources = e.sources
      .map((a) => a.trim())
      .map((a) => (factAliases.has(a) ? (`fact:${a}` as const) : toRef.get(a)))
      .filter((r): r is Edit["sources"][number] => Boolean(r));
    edits.push({ section: e.section, action: e.action, sentenceId, text: e.text.trim(), sources });
  }
  return {
    reply: raw.reply.trim(),
    facts: raw.facts.filter((f) => input.order.includes(f.section) && f.text.trim()),
    edits,
  };
}

function describe(input: EditInput, toAlias: Map<string, string>) {
  const label = (key: string) => input.labels[key] ?? sectionLabel(key);
  let n = 0;
  const study = input.order
    .map((key) => {
      const lines = (input.sections[key] ?? [])
        .filter((s) => !s.placeholder)
        .map((s) => `  S${++n}: "${s.text}" [sources: ${s.sources.map((r) => toAlias.get(r)).filter(Boolean).join(", ") || "none"}]`);
      return `${label(key)} (${key}):\n${lines.length ? lines.join("\n") : "  (empty)"}`;
    })
    .join("\n");
  const answers = input.sources.answers
    .map((a, i) => `A${i + 1} [${a.section}] Q: ${a.question}\n    A: ${a.skipped ? "(skipped)" : a.text}`)
    .join("\n");
  const materials = input.sources.materials
    .map((m, i) => `M${i + 1} ${m.type} "${m.name}"${m.caption ? ` – ${m.caption}` : ""}${m.text ? ` – "${m.text.slice(0, 500)}"` : ""}`)
    .join("\n");
  const flags = input.flags
    .filter((f) => f.status === "open")
    .map((f) => `- ${label(f.section)}: ${f.kind === "empty" ? "section is empty" : `"${f.claim}" – ${f.reason}`}`)
    .join("\n");
  const chat = input.history
    .slice(-8)
    .map((t) => `${t.role === "user" ? "Designer" : "You"}: ${t.text}`)
    .join("\n");
  return `Project: ${input.project.name} · role: ${input.project.role} · ${input.project.timeframe}

Case study (in the designer's order):
${study}

Interview answers:
${answers || "None."}

Material:
${materials || "None."}

Open evidence flags:
${flags || "None."}

Chat so far:
${chat || "(new chat)"}

Designer: ${input.message}`;
}

/* Practice mode: no AI. It can point out gaps, and nothing else. */
function practiceEdit(input: EditInput): Raw {
  const label = (key: string) => input.labels[key] ?? sectionLabel(key);
  const empty = input.order
    .filter((k) => !(input.sections[k] ?? []).some((x) => !x.placeholder && x.text.trim()))
    .map(label);
  const open = input.flags.filter((f) => f.status === "open" && f.kind === "unsupported");
  if (/lack|missing|gap|weak|improve|review|check|better/i.test(input.message)) {
    const parts: string[] = [];
    if (empty.length) parts.push(`${empty.join(", ")} ${empty.length === 1 ? "is" : "are"} empty`);
    if (open.length) parts.push(`${open.length} ${open.length === 1 ? "claim has" : "claims have"} no evidence yet (“${open[0].claim}”)`);
    return {
      reply: parts.length
        ? `${parts.join(", and ")}. Tell me what happened there and I’ll add it, or go back to the draft to fix it.`
        : "Every section has text and every claim is backed. Nice work.",
      facts: [],
      edits: [],
    };
  }
  // "Add that we tested with 6 classmates" → saved as a fact and added where it fits
  const add = input.message.match(/^(?:please\s+)?(?:add|mention|include)\s+(?:that\s+)?(.+)$/i);
  if (add) {
    const said = add[1].trim().replace(/[.!]*$/, "");
    const text = said.charAt(0).toUpperCase() + said.slice(1) + ".";
    const guess = /result|feedback|outcome|launch|improv|users? (said|liked)/i.test(said)
      ? "outcome"
      : /decid|chose|chang/i.test(said)
        ? "decisions"
        : /learn|next time|differently/i.test(said)
          ? "reflection"
          : "process";
    // A section named in the message wins ("add to Tools that …"), then the guess, then the first section
    const named = input.order.find((k) => new RegExp(`\\b${label(k)}\\b`, "i").test(input.message));
    const section = named ?? (input.order.includes(guess) ? guess : input.order[0]);
    if (named) {
      // drop "…, to Team" / "in the Team section" from the sentence itself
      const clean = text.replace(new RegExp(`,?\\s*(to|in|under|for)\\s+(the\\s+)?${label(named)}(\\s+section)?\\.$`, "i"), ".");
      return {
        reply: `Added to ${label(section)}, based on what you just told me.`,
        facts: [{ alias: "F1", section, text: clean }],
        edits: [{ section, action: "add", sentenceId: null, text: clean, sources: ["F1"] }],
      };
    }
    return {
      reply: `Added to ${label(section)}, based on what you just told me.`,
      facts: [{ alias: "F1", section, text }],
      edits: [{ section, action: "add", sentenceId: null, text, sources: ["F1"] }],
    };
  }
  // "Shorten every section" → keep the first two sentences of each section
  if (/short|concise|tighten/i.test(input.message)) {
    const edits: Raw["edits"] = [];
    let n = 0;
    for (const key of input.order) {
      const real = (input.sections[key] ?? []).filter((x) => !x.placeholder);
      real.forEach((_, i) => {
        n += 1;
        if (i >= 2) edits.push({ section: key, action: "remove", sentenceId: `S${n}`, text: "", sources: [] });
      });
    }
    return {
      reply: edits.length ? `Kept the first two sentences of each section (${edits.length} removed).` : "Every section is already short.",
      facts: [],
      edits,
    };
  }
  return {
    reply: "In practice mode I can point out what’s missing, add facts you tell me (“Add that…”), and shorten sections. Add your Claude API key for full rewrites.",
    facts: [],
    edits: [],
  };
}
