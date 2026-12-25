// AI job · Ask Vera
// The designer asks for any change to their case study page in plain words: look, layout, screens, structure, text.
// Vera answers with one short reply and a list of actions the app applies. It never invents anything.
import type { Action, AssistReply } from "@/lib/assist";
import { askJson, isPractice, WRITING_MODEL } from "./client";

export type AssistInput = {
  message: string;
  history: { role: "user" | "vera"; text: string }[];
  story: string; // describeStory(...)
  facts: { id: string; text: string }[];
  screens: { alias: string; shows: string }[];
  themes: { key: string; label: string }[];
  sections: { id: string; label: string }[]; // for practice mode
};

const ACTIONS = [
  "set_theme",
  "set_layout",
  "set_screens",
  "move_section",
  "hide_section",
  "show_section",
  "delete_section",
  "add_section",
  "set_headline",
  "set_label",
  "rewrite_section",
  "add_lines",
  "set_tagline",
  "set_meta",
  "add_metric",
];

const SYSTEM = `You are Vera, an AI design assistant inside an app that turns a UX designer's own work into an honest portfolio case study. The designer asks you, in plain words, to change their case study page. Do it with actions, then reply in one or two short, friendly sentences saying what you did.

You can change everything:
- set_theme: text = one of the looks (keys given below).
- set_layout: section = a section id or "cover" (the top of the page); layout = auto | single (one big screen) | trio | flow (screens as steps) | compare (before → after) | detail (zoom into a part) | grid; device = auto | phone | tablet | laptop | browser | plain.
- set_screens: section (id or "cover") and screens = the screen ids (M1…) to show there, in order.
- move_section: section, after = a section id or "top".
- hide_section / show_section / delete_section: section.
- add_section: label (short section name), text = headline (may be ""), after = section id or "top", lines = its sentences, optional screens and layout.
- set_headline / set_label: section, text.
- rewrite_section: section, lines = the full new set of sentences (use this to rephrase, shorten, clarify or change tone).
- add_lines: section, lines = sentences to add at the end (also fills a MISSING section).
- set_tagline: lines = [one sentence].
- set_meta: label = role | team | timeline | tools, text = the value.
- add_metric: section, text = the number, label = what it means, lines = [{ text: label, from: [...] }].

Every sentence you write is a line { text, from }. "from" says what it is based on: fact ids (F3), the ids of existing sentences you are rewording (Labc123), or "user" when the designer said it in this chat. THE HONESTY RULE: never add a claim, number, result, quote, person or feeling that isn't in the facts, the existing sentences, or the designer's own chat messages. Rephrasing, shortening, clarifying, reordering and changing tone are fine, as long as the meaning stays true. If the designer asks you to add something that isn't there (e.g. "say users loved it"), don't add it: explain briefly and suggest they tell you what really happened, or use "Tell Vera more".

Writing: first person ("I", or "we" for team work), plain, specific and confident, like a designer talking to a recruiter. Keep numbers and names exactly. Headlines max 9 words.

Unused fields: section "", after "", text "", label "", lines [], layout "", device "", screens []. Use ids exactly as given. If the request is unclear, make no actions and ask one short question in the reply.`;

const line = { type: "object", properties: { text: { type: "string" }, from: { type: "array", items: { type: "string" } } }, required: ["text", "from"], additionalProperties: false };
const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ACTIONS },
          section: { type: "string" },
          after: { type: "string" },
          text: { type: "string" },
          label: { type: "string" },
          lines: { type: "array", items: line },
          layout: { type: "string" },
          device: { type: "string" },
          screens: { type: "array", items: { type: "string" } },
        },
        required: ["type", "section", "after", "text", "label", "lines", "layout", "device", "screens"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "actions"],
  additionalProperties: false,
};

export async function assist(input: AssistInput): Promise<AssistReply> {
  if (isPractice()) return practiceAssist(input);
  const history = input.history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Designer" : "Vera"}: ${m.text}`)
    .join("\n");
  return askJson<AssistReply>({
    model: WRITING_MODEL,
    system: SYSTEM,
    prompt: `Looks: ${input.themes.map((t) => `${t.key} (${t.label})`).join(", ")}

Screens:
${input.screens.map((s) => `${s.alias}: ${s.shows}`).join("\n") || "none"}

Facts from the designer's work:
${input.facts.map((f) => `${f.id}: ${f.text}`).join("\n")}

The page right now:
${input.story}
${history ? `\nConversation so far:\n${history}\n` : ""}
Designer: ${input.message}`,
    schema: SCHEMA,
    maxTokens: 4000,
  });
}

/* ---------- Practice mode: a few simple commands, understood by rules ---------- */
const blank = (type: Action["type"]): Action => ({ type, section: "", after: "", text: "", label: "", lines: [], layout: "", device: "", screens: [] });

function practiceAssist(input: AssistInput): AssistReply {
  const m = input.message.toLowerCase();
  const actions: Action[] = [];
  const done: string[] = [];
  const named = (text: string) => input.sections.find((s) => text.includes(s.label.toLowerCase()) || text.includes(s.label.toLowerCase().split(" ")[0]));

  const theme = input.themes.find((t) => m.includes(t.label.toLowerCase()) || m.includes(t.key)) ?? (/\bdark\b/.test(m) ? input.themes.find((t) => t.key === "ink") : undefined);
  if (theme) {
    actions.push({ ...blank("set_theme"), text: theme.key });
    done.push(`switched to the ${theme.label} look`);
  }
  const sec = named(m);
  const layout = /flow|steps?\b/.test(m) ? "flow" : /before|after|compare/.test(m) ? "compare" : /zoom|detail/.test(m) ? "detail" : /grid/.test(m) ? "grid" : /trio/.test(m) ? "trio" : null;
  if (layout) {
    const target = sec ?? input.sections.find((s) => s.label.toLowerCase().includes("process"));
    if (target) {
      actions.push({ ...blank("set_layout"), section: target.id, layout, device: "auto" });
      done.push(`showed ${target.label} as ${layout === "compare" ? "before → after" : layout}`);
    }
  }
  if (sec && /\bhide\b/.test(m)) {
    actions.push({ ...blank("hide_section"), section: sec.id });
    done.push(`hid ${sec.label}`);
  }
  if (sec && /\b(show|unhide)\b/.test(m)) {
    actions.push({ ...blank("show_section"), section: sec.id });
    done.push(`showed ${sec.label} again`);
  }
  if (sec && /\bmove\b.*\b(up|down|top|first)\b/.test(m)) {
    const i = input.sections.indexOf(sec);
    const after = /up/.test(m) ? (input.sections[i - 2]?.id ?? "top") : /top|first/.test(m) ? "top" : (input.sections[i + 1]?.id ?? sec.id);
    actions.push({ ...blank("move_section"), section: sec.id, after });
    done.push(`moved ${sec.label}`);
  }
  const add = input.message.match(/add (?:a )?section (?:called|named) ["“']?([^"”'.]+)["”']?/i);
  if (add) {
    actions.push({ ...blank("add_section"), label: add[1].trim(), after: input.sections[input.sections.length - 1]?.id ?? "top" });
    done.push(`added a “${add[1].trim()}” section at the end`);
  }
  if (!done.length)
    return {
      reply: "In practice mode I understand simple requests like “dark look”, “hide research”, “move testing up”, “show the process as a flow” or “add a section called …”. With a Gemini or Claude key I can do much more.",
      actions: [],
    };
  return { reply: `Done: I ${done.join(", ")}.`, actions };
}
