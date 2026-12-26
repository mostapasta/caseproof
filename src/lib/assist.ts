// "Ask Vera": the assistant answers with a short reply and a list of actions.
// The app applies the actions itself (so nothing can break the page), all as one change that can be undone.
// Honesty: every new or rewritten sentence must come from the designer's facts, an existing sentence, or what they typed in chat.
import type { Finding, Source } from "./analysis";
import { unitFrom, LAYOUTS, DEVICES, type Device, type Layout, type Line, type Section, type Story } from "./story";
import type { TopicKey } from "./topics";
import { COLOR_LOOKS, styleOf, tidyStyle, type DesignChange } from "./style";

export type LineSpec = { text: string; from: string[] }; // from: fact ids (F3), line ids (L…), or "user"

export type Action = {
  type:
    | "set_theme"
    | "set_layout"
    | "set_screens"
    | "move_section"
    | "hide_section"
    | "show_section"
    | "delete_section"
    | "add_section"
    | "set_headline"
    | "set_label"
    | "rewrite_section"
    | "add_lines"
    | "set_tagline"
    | "set_meta"
    | "add_metric";
  section: string; // a section id, or "cover" for the top of the page
  after: string; // for move/add: a section id, or "top"
  text: string; // headline, label, tagline, meta value, metric value, or theme key
  label: string; // section label for add_section; metric label for add_metric; meta field for set_meta
  lines: LineSpec[];
  layout: string;
  device: string;
  screens: string[];
};

export type AssistReply = { reply: string; actions: Action[]; design?: Partial<DesignChange> };

const YOU: Source = { item: "You", where: "in chat" };
const rid = () => Math.random().toString(36).slice(2, 10);

/** The story in a compact form the AI can read and point at (ids for sections and sentences). */
export function describeStory(s: Story) {
  return [
    `Look: ${s.theme}`,
    `Title: ${s.title}`,
    `Tagline: ${s.tagline?.text ?? "(none)"}`,
    `Meta: role "${s.meta.role}", team "${s.meta.team}", timeline "${s.meta.timeline}", tools "${s.meta.tools.join(", ")}"`,
    `Top of page (cover): screens [${s.cover.join(", ")}], layout ${s.coverVisual?.layout ?? "auto"}, device ${s.coverVisual?.device ?? "auto"}`,
    "Sections, in order:",
    ...s.sections.map((x) =>
      [
        `- ${x.id} · ${x.label}${x.kind === "gap" ? " (MISSING, waiting for the designer's answer)" : ""}${x.hidden ? " (hidden)" : ""}`,
        x.headline ? `  headline: ${x.headline}` : "",
        ...x.lines.map((l) => `  ${"L" + l.id}: ${l.text}`),
        x.metrics.length ? `  numbers: ${x.metrics.map((m) => `${m.value} (${m.label})`).join("; ")}` : "",
        x.stages.length ? `  process cards: ${x.stages.map((st) => st.name).join(", ")}` : "",
        x.personas.length ? `  persona cards: ${x.personas.map((p) => p.name).join(", ")}` : "",
        x.competitors.length ? `  competitors: ${x.competitors.map((c) => c.name).join(", ")}` : "",
        x.screens.length ? `  screens: [${x.screens.join(", ")}], layout ${x.visual?.layout ?? "auto"}, device ${x.visual?.device ?? "auto"}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n");
}

/** Turn a line spec into a sentence with sources, or null if nothing backs it */
function lineFrom(spec: LineSpec, story: Story, facts: Finding[]): Line | null {
  const text = spec.text.replace(/\s*[[(]\s*(?:F\d+|L\w+)(?:\s*[,;/]\s*(?:F\d+|L\w+))*\s*[\])]/g, "").trim();
  if (!text) return null;
  const sources: Source[] = [];
  let edited = false;
  const add = (s: Source) => {
    if (!sources.some((x) => x.item === s.item && x.where === s.where)) sources.push(s);
  };
  for (const ref of spec.from) {
    if (ref === "user") {
      add(YOU);
      edited = true;
    } else if (/^F\d+$/.test(ref)) facts.find((f) => f.id === ref)?.sources.forEach(add);
    else {
      const id = ref.replace(/^L/, "");
      const line = story.sections.flatMap((x) => x.lines).find((l) => l.id === id) ?? (story.tagline?.id === id ? story.tagline : null);
      if (line) {
        line.sources.forEach(add);
        if (line.edited) edited = true;
      }
    }
  }
  if (!sources.length && !edited) return null; // no source, no claim
  return { id: rid(), text, sources, edited: edited || undefined };
}

const isLayout = (x: string): x is Layout => LAYOUTS.some((l) => l.key === x);
const isDevice = (x: string): x is Device => DEVICES.some((d) => d.key === x);

/** Apply the assistant's actions to a story. Returns the new story and what couldn't be done. */
export function applyActions(story: Story, actions: Action[], facts: Finding[], themes: string[], screens: string[]) {
  let s: Story = structuredClone(story);
  const skipped: string[] = [];
  const find = (id: string) => s.sections.find((x) => x.id === id || x.id === id.replace(/^S/, ""));
  const known = (a: string) => screens.includes(a);

  for (const a of actions) {
    const sec = a.section && a.section !== "cover" ? find(a.section) : undefined;
    switch (a.type) {
      case "set_theme":
        if (themes.includes(a.text)) {
          const look = COLOR_LOOKS.find((c) => c.key === a.text);
          s.theme = a.text;
          if (look) s.style = tidyStyle(styleOf(s), { colors: look.colors });
        }
        break;
      case "set_layout": {
        const patch = { layout: isLayout(a.layout) ? a.layout : "auto", device: isDevice(a.device) ? a.device : "auto" } as const;
        if (a.section === "cover") s.coverVisual = { ...s.coverVisual, ...patch };
        else if (sec) sec.visual = { ...sec.visual, ...patch };
        break;
      }
      case "set_screens": {
        const list = a.screens.filter(known);
        if (a.section === "cover") s.cover = list.slice(0, 3);
        else if (sec) sec.screens = list;
        break;
      }
      case "move_section": {
        if (!sec) break;
        const rest = s.sections.filter((x) => x !== sec);
        const at = a.after === "top" ? 0 : rest.findIndex((x) => x.id === find(a.after)?.id) + 1;
        if (a.after !== "top" && at === 0) break;
        rest.splice(at, 0, sec);
        s.sections = rest;
        break;
      }
      case "hide_section":
        if (sec) sec.hidden = true;
        break;
      case "show_section":
        if (sec) sec.hidden = false;
        break;
      case "delete_section":
        if (sec) s.sections = s.sections.filter((x) => x !== sec);
        break;
      case "add_section": {
        const lines = a.lines.map((l) => lineFrom(l, s, facts)).filter((l): l is Line => Boolean(l));
        if (a.lines.length && !lines.length) skipped.push(`“${a.label}” had nothing from your work to say yet`);
        const fresh: Section = {
          id: rid(),
          topic: "overview" as TopicKey,
          label: a.label.trim() || "New section",
          headline: a.text.trim(),
          kind: "text",
          lines: lines.length ? lines : [{ id: rid(), text: "", sources: [], edited: true }],
          metrics: [],
          personas: [],
          competitors: [],
          stages: [],
          screens: a.screens.filter(known),
          visual: isLayout(a.layout) && a.layout !== "auto" ? { layout: a.layout, device: isDevice(a.device) ? a.device : "auto" } : undefined,
          custom: true,
        };
        const at = a.after === "top" ? 0 : (() => {
          const i = s.sections.findIndex((x) => x.id === find(a.after)?.id);
          return i < 0 ? s.sections.length : i + 1;
        })();
        s.sections.splice(at, 0, fresh);
        break;
      }
      case "set_headline":
        if (sec) sec.headline = a.text.trim();
        break;
      case "set_label":
        if (sec && a.text.trim()) sec.label = a.text.trim();
        break;
      case "rewrite_section": {
        if (!sec) break;
        const lines = a.lines.map((l) => lineFrom(l, s, facts)).filter((l): l is Line => Boolean(l));
        if (lines.length) sec.lines = lines;
        if (!lines.length) skipped.push(`${sec.label}: the new version had nothing from your work behind it, so I kept the old one`);
        else if (lines.length < a.lines.length) skipped.push(`left out ${a.lines.length - lines.length} sentence${a.lines.length - lines.length === 1 ? "" : "s"} in ${sec.label} that ${a.lines.length - lines.length === 1 ? "isn’t" : "aren’t"} in your work`);
        break;
      }
      case "add_lines": {
        if (!sec) break;
        const lines = a.lines.map((l) => lineFrom(l, s, facts)).filter((l): l is Line => Boolean(l));
        if (lines.length < a.lines.length) skipped.push(`some sentences for ${sec.label} weren’t in your work`);
        sec.lines = [...sec.lines, ...lines];
        if (sec.kind === "gap" && lines.length) {
          sec.kind = "text";
          sec.gap = undefined;
        }
        break;
      }
      case "set_tagline": {
        const line = a.lines[0] ? lineFrom(a.lines[0], s, facts) : null;
        if (line) s.tagline = line;
        break;
      }
      case "set_meta": {
        const field = a.label as "role" | "team" | "timeline" | "tools";
        if (!["role", "team", "timeline", "tools"].includes(field)) break;
        s = { ...s, meta: { ...s.meta, [field]: field === "tools" ? a.text.split(/\s*,\s*/).filter(Boolean) : a.text.trim() } };
        break;
      }
      case "add_metric": {
        if (!sec || !a.text.trim()) break;
        const from = a.lines[0]?.from ?? ["user"];
        const line = lineFrom({ text: a.label || a.text, from }, s, facts);
        if (!line) {
          skipped.push(`the number ${a.text} isn’t in your work`);
          break;
        }
        sec.metrics = [...sec.metrics, { value: a.text.trim(), unit: unitFrom(a.text, a.label), label: a.label.trim(), sources: line.sources }];
        break;
      }
    }
  }
  s = { ...s, sections: s.sections.filter(Boolean) };
  return { story: s, skipped };
}
