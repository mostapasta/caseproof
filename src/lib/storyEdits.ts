// Changes the designer makes on the case study page. Each one returns a new Story (nothing is changed in place),
// so every step can be undone.
import type { TextStyle } from "./textStyle";
import type { TextPath } from "@/components/story/StoryPage";
import type { Device, Layout, Section, Story, Visual } from "./story";

const id = () => Math.random().toString(36).slice(2, 10);
const mapSection = (s: Story, sectionId: string, fn: (x: Section) => Section): Story => ({
  ...s,
  sections: s.sections.map((x) => (x.id === sectionId ? fn(x) : x)),
});
const setAt = <T,>(list: T[], i: number, fn: (x: T) => T) => list.map((x, j) => (j === i ? fn(x) : x));

/** Change one piece of text. An emptied sentence is removed. Changed sentences are marked as edited by the designer. */
export function editText(s: Story, path: TextPath, value: string, rich?: string): Story {
  switch (path.at) {
    case "title":
      return value ? { ...s, title: value } : s;
    case "tagline":
      if (!value) return { ...s, tagline: null };
      return { ...s, tagline: s.tagline ? { ...s.tagline, text: value, rich, edited: true } : { id: id(), text: value, rich, sources: [], edited: true } };
    case "meta":
      return {
        ...s,
        meta: { ...s.meta, [path.key]: path.key === "tools" ? value.split(/\s*,\s*/).filter(Boolean) : value },
      };
    case "headline":
      return mapSection(s, path.section, (x) => ({ ...x, headline: value }));
    case "label":
      return value ? mapSection(s, path.section, (x) => ({ ...x, label: value })) : s;
    case "line":
      return mapSection(s, path.section, (x) => ({
        ...x,
        lines: value
          ? x.lines.map((l) => (l.id === path.line ? { ...l, text: value, rich, edited: true } : l))
          : x.lines.filter((l) => l.id !== path.line),
      }));
    case "metric":
      return mapSection(s, path.section, (x) => ({ ...x, metrics: setAt(x.metrics, path.index, (m) => ({ ...m, [path.field]: value })) }));
    case "stage":
      return mapSection(s, path.section, (x) => ({ ...x, stages: setAt(x.stages, path.index, (m) => ({ ...m, [path.field]: value })) }));
    case "competitor":
      return mapSection(s, path.section, (x) => ({ ...x, competitors: setAt(x.competitors, path.index, (m) => ({ ...m, [path.field]: value })) }));
    case "persona":
      return mapSection(s, path.section, (x) => ({ ...x, personas: setAt(x.personas, path.index, (m) => ({ ...m, [path.field]: value })) }));
  }
}

/** Remove one card: a number, a stage, a competitor or a persona. */
export function removeItem(s: Story, path: TextPath): Story {
  if (!("index" in path)) return s;
  const drop = <T,>(list: T[]) => list.filter((_, j) => j !== path.index);
  return mapSection(s, path.section, (x) =>
    path.at === "metric"
      ? { ...x, metrics: drop(x.metrics) }
      : path.at === "stage"
        ? { ...x, stages: drop(x.stages) }
        : path.at === "competitor"
          ? { ...x, competitors: drop(x.competitors) }
          : path.at === "persona"
            ? { ...x, personas: drop(x.personas) }
            : x,
  );
}

/** A new sentence, written by the designer. It starts empty so they can type straight away. */
export function addLine(s: Story, sectionId: string, lineId: string): Story {
  return mapSection(s, sectionId, (x) => ({ ...x, lines: [...x.lines, { id: lineId, text: "", sources: [], edited: true }] }));
}

export function moveSection(s: Story, sectionId: string, dir: -1 | 1): Story {
  const list = [...s.sections];
  const i = list.findIndex((x) => x.id === sectionId);
  // skip over gaps and hidden sections, so one click always moves past a visible section
  let j = i + dir;
  while (list[j] && list[j].kind === "gap" && list[j + dir]) j += dir;
  if (i < 0 || !list[j]) return s;
  const [moved] = list.splice(i, 1);
  list.splice(j, 0, moved);
  return { ...s, sections: list };
}

export function setHidden(s: Story, sectionId: string, hidden: boolean): Story {
  return mapSection(s, sectionId, (x) => ({ ...x, hidden }));
}

export function deleteSection(s: Story, sectionId: string): Story {
  return { ...s, sections: s.sections.filter((x) => x.id !== sectionId) };
}

/** A blank section of the designer's own, after the given one (or at the top). */
export function addSection(s: Story, afterId: string | null, newId: string): Story {
  const section: Section = {
    id: newId,
    topic: "overview",
    label: "New section",
    headline: "",
    kind: "text",
    lines: [{ id: id(), text: "", sources: [], edited: true }],
    metrics: [],
    personas: [],
    competitors: [],
    stages: [],
    screens: [],
    custom: true,
  };
  const list = [...s.sections];
  const at = afterId ? list.findIndex((x) => x.id === afterId) + 1 : 0;
  list.splice(at, 0, section);
  return { ...s, sections: list };
}

/** Put a screen in place of another, add one, or take one out: in a section or in the top of the page. */
export function setScreen(s: Story, target: { section: string | "cover"; alias: string | null }, next: string | null): Story {
  const swap = (list: string[]) => {
    if (target.alias === null) return next && !list.includes(next) ? [...list, next] : list; // add
    if (next === null) return list.filter((a) => a !== target.alias); // remove
    return list.includes(next) ? list.map((a) => (a === target.alias ? next : a === next ? target.alias! : a)) : list.map((a) => (a === target.alias ? next : a));
  };
  if (target.section === "cover") return { ...s, cover: swap(s.cover).slice(0, 3) };
  return mapSection(s, target.section, (x) => ({ ...x, screens: swap(x.screens) }));
}

/** Change how a section's screens (or the top of the page) are shown */
export function setVisual(s: Story, section: string | "cover", patch: Partial<Visual>): Story {
  const merge = (v?: Visual): Visual => ({ layout: "auto" as Layout, device: "auto" as Device, ...v, ...patch });
  if (section === "cover") return { ...s, coverVisual: merge(s.coverVisual) };
  return mapSection(s, section, (x) => ({ ...x, visual: merge(x.visual) }));
}

/** Change the style of one text (an empty change clears it) */
export function setTextStyle(s: Story, key: string, patch: Partial<TextStyle> | null): Story {
  const all = { ...(s.textStyles ?? {}) };
  if (patch === null) delete all[key];
  else {
    const next = { ...(all[key] ?? {}), ...patch } as Record<string, unknown>;
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    if (Object.keys(next).length) all[key] = next as TextStyle;
    else delete all[key];
  }
  return { ...s, textStyles: all };
}
