// AI job · Ask Vera
// The designer asks for any change to their case study page in plain words: look, layout, screens, structure, text.
// Vera answers with one short reply and a list of actions the app applies. It never invents anything.
import type { Action, AssistReply } from "@/lib/assist";
import { askJson, isPractice, WRITING_MODEL } from "./client";
import { DESIGN_FIELDS, FONTS, TEMPLATES, type DesignChange } from "@/lib/style";

export type AssistInput = {
  message: string;
  history: { role: "user" | "vera"; text: string }[];
  story: string; // describeStory(...)
  facts: { id: string; text: string }[];
  screens: { alias: string; shows: string }[];
  themes: { key: string; label: string }[];
  style: string; // describeStyle(...): the page's design right now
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

You can change everything.

THE DESIGN of the whole page goes in "design" (not in actions). Every field is text; "" means keep it as it is.
- To switch to a ready template: template = its key (given below), everything else "".
- To design something new for a request like "clean and modern, minimal", "warm and playful", "like an Apple page", "brutalist", "corporate": template = "custom", give it a short name, and fill EVERY field so it is a complete, coherent design. Be bold and make it clearly different from the current one when they ask for a new look.
- For a tweak ("a bit warmer", "bigger headlines", "less rounded", "no dividers"): template = "", and change only the fields involved.
Fields: name; colours as #rrggbb: bg (page), fg (text), muted (secondary text), line (hairlines), accent (one highlight colour), stage0 + stage1 (soft backgrounds behind screens and cards, a gentle gradient), frame (device frames); display (headline font) and body (text font) from: ${Object.entries(FONTS).map(([k, f]) => `${k}${f.serif ? " (serif)" : ""}`).join(", ")}; body must be a sans font; weight 400–800; tracking -0.06 to 0.02 (letter spacing of headlines, negative is tighter); uppercase yes|no; scale 0.8–1.3 (headline size); radius 0–40 (corner roundness in px); density tight|normal|airy; hero classic | centered | split (title beside the main screens); heads side (label left of the headline) | stacked (label above); surfaces filled | outline | none (cards for numbers, process, personas); stage gradient | flat | none (area behind screens); dividers yes|no; numbers yes|no (01/08 section numbers).
Good taste: high contrast text, one accent, at most two fonts, minimal = lots of space (airy), no surfaces or outline, few lines, a neutral palette.

Actions (for content and layout of sections):
- set_theme: text = one of the colour looks (keys given below); it only changes colours.
- set_layout: section = a section id or "cover" (the top of the page); layout = auto | single (one big screen) | trio | flow (screens as steps) | compare (before → after) | detail (zoom into a part) | grid; device = auto | phone (a real iPhone frame) | simple (a simple drawn phone) | tablet | laptop | browser | plain. For a "studio photo" (two phones floating in a real product photo), tell them to click a screen and pick Studio photo.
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

If they only ask for a design change, actions can be []. Unused fields: section "", after "", text "", label "", lines [], layout "", device "", screens []. Use ids exactly as given. If the request is unclear, make no actions and ask one short question in the reply.`;

const line = { type: "object", properties: { text: { type: "string" }, from: { type: "array", items: { type: "string" } } }, required: ["text", "from"], additionalProperties: false };
const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    design: {
      type: "object",
      properties: Object.fromEntries(DESIGN_FIELDS.map((k) => [k, { type: "string" }])),
      required: [...DESIGN_FIELDS],
      additionalProperties: false,
    },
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
  required: ["reply", "design", "actions"],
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
    prompt: `Templates: ${TEMPLATES.map((t) => `${t.key} (${t.label}: ${t.hint})`).join("; ")}
Colour looks: ${input.themes.map((t) => `${t.key} (${t.label})`).join(", ")}
The design right now: ${input.style}

Screens:
${input.screens.map((s) => `${s.alias}: ${s.shows}`).join("\n") || "none"}

Facts from the designer's work:
${input.facts.map((f) => `${f.id}: ${f.text}`).join("\n")}

The page right now:
${input.story}
${history ? `\nConversation so far:\n${history}\n` : ""}
Designer: ${input.message}`,
    schema: SCHEMA,
    maxTokens: 5000,
  });
}

/* ---------- Practice mode: a few simple commands, understood by rules ---------- */
const blank = (type: Action["type"]): Action => ({ type, section: "", after: "", text: "", label: "", lines: [], layout: "", device: "", screens: [] });

function practiceAssist(input: AssistInput): AssistReply {
  const m = input.message.toLowerCase();
  const actions: Action[] = [];
  const done: string[] = [];
  const named = (text: string) => input.sections.find((s) => text.includes(s.label.toLowerCase()) || text.includes(s.label.toLowerCase().split(" ")[0]));

  const design = practiceDesign(m);
  if (design) done.push(design.said);
  const theme = design ? undefined : input.themes.find((t) => m.includes(t.label.toLowerCase()) || m.includes(t.key)) ?? (/\bdark\b/.test(m) ? input.themes.find((t) => t.key === "ink") : undefined);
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
      design: blankDesign(),
      reply: "In practice mode I understand simple requests like “minimal design”, “Swiss template”, “bigger headlines”, “dark look”, “hide research”, “move testing up”, “show the process as a flow” or “add a section called …”. With a Gemini or Claude key I can do much more.",
      actions: [],
    };
  return { reply: `Done: I ${done.join(", ")}.`, actions, design: design?.change ?? blankDesign() };
}

const blankDesign = (): DesignChange => Object.fromEntries(DESIGN_FIELDS.map((k) => [k, ""])) as DesignChange;

/** Practice mode: templates by name, plus a few simple tweaks */
function practiceDesign(m: string): { change: DesignChange; said: string } | null {
  const d = blankDesign();
  const said: string[] = [];
  const t =
    TEMPLATES.find((x) => m.includes(x.label.toLowerCase()) || new RegExp(`\\b${x.key}\\b`).test(m)) ??
    (/minimal|clean|simple/.test(m) ? TEMPLATES.find((x) => x.key === "minimal") : /playful|friendly|pastel/.test(m) ? TEMPLATES.find((x) => x.key === "soft") : undefined);
  if (t) {
    d.template = t.key;
    said.push(`switched to the ${t.label} template`);
  }
  if (/bigger (headline|title)/.test(m)) {
    d.scale = "1.2";
    said.push("made the headlines bigger");
  }
  if (/smaller (headline|title)/.test(m)) {
    d.scale = "0.85";
    said.push("made the headlines smaller");
  }
  if (/less round|sharp|square/.test(m)) {
    d.radius = "0";
    said.push("made the corners sharp");
  }
  if (/more round|rounder/.test(m)) {
    d.radius = "36";
    said.push("made the corners rounder");
  }
  if (/no (dividers|lines)/.test(m)) {
    d.dividers = "no";
    said.push("removed the dividers");
  }
  if (/more space|airy|breath/.test(m)) {
    d.density = "airy";
    said.push("added more space");
  }
  return said.length ? { change: d, said: said.join(", ") } : null;
}
