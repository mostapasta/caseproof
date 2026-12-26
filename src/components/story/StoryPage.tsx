// Draws a Story as a finished, editorial case study page.
// The same component renders inside Vera (with sources and gaps) and, later, the exported web page (without them).
import type { Persona, Source } from "@/lib/analysis";
import type { Device, Layout, Section, Story, Visual } from "@/lib/story";
import type { Focus } from "@/lib/analysis";
import { contrast, FONTS, fontsUrl, type Style } from "@/lib/style";
import { canFormatWords, fontsInStyles, isSafeRich, listKey, pathKey, richFrom, styleCss, type TextStyle } from "@/lib/textStyle";
import { GAP_OPTIONS } from "@/lib/topics";
import { createContext, useContext, useEffect, useState } from "react";

/** The phone frame picture (a real iPhone outline with a see-through screen). Downloads pass it in as a data URL. */
/** A studio photo is already a finished picture: it fills its area edge to edge, no frame or backdrop */
export const STUDIO_PHOTO = "Studio photo";

export type Picture = { src: string; width: number; height: number; name: string; focus?: Focus };

/** Where an edited piece of text lives in the story */
export type TextPath =
  | { at: "title" }
  | { at: "tagline" }
  | { at: "meta"; key: "role" | "team" | "timeline" | "tools" }
  | { at: "headline"; section: string }
  | { at: "label"; section: string }
  | { at: "line"; section: string; line: string }
  | { at: "metric"; section: string; index: number; field: "value" | "unit" | "label" }
  | { at: "stage"; section: string; index: number; field: "name" | "what" }
  | { at: "competitor"; section: string; index: number; field: "name" | "note" }
  | { at: "persona"; section: string; index: number; field: "name" | "label" | "quote" | "about" };

/** What the page can ask Vera to change, when it's being edited */
export type StoryEditor = {
  text: (path: TextPath, value: string, rich?: string) => void;
  select?: (path: TextPath) => void; // clicking a text selects it for the format bar
  selected?: string; // pathKey of the selected text
  addLine: (section: string) => void;
  remove: (path: TextPath) => void; // a metric, stage, competitor or persona
  section: (id: string, action: "up" | "down" | "hide" | "show" | "delete") => void;
  addSection: (afterId: string | null) => void;
  picture: (target: { section: string | "cover"; alias: string | null }, at: DOMRect) => void; // alias null: add a screen
  fillGap: (section: string, picked: string[], own: string) => Promise<void>; // "Tell Vera more": throws with a reason if it fails
};

/** Text you can click and change. Enter (or clicking away) saves; Escape cancels; emptying a line removes it. */
/** The styles of single texts, shared by every Editable on the page */
const TextStyles = createContext<Record<string, TextStyle> | undefined>(undefined);

function Editable({
  value,
  rich,
  path,
  onSave,
  editor,
  as: Tag = "span",
  className,
  multiline,
  placeholder,
}: {
  value: string;
  rich?: string; // the same text with formatted words (sentences only)
  path?: TextPath;
  onSave?: (v: string, rich?: string) => void;
  editor?: StoryEditor;
  as?: "span" | "h1" | "h2" | "h3" | "p" | "dd";
  className?: string;
  multiline?: boolean;
  placeholder?: string;
}) {
  const styles = useContext(TextStyles);
  const key = path ? pathKey(path) : undefined;
  const look = key ? styles?.[key] : undefined;
  const css = styleCss(look);
  const html = isSafeRich(rich) ? rich : undefined;
  const content = html ? { dangerouslySetInnerHTML: { __html: html } } : { children: value };
  if (!editor || !onSave) return <Tag className={className} style={css} {...content} />;
  const selected = Boolean(key && editor.selected === key);
  return (
    <Tag
      key={`${value}|${html ?? ""}`}
      className={`${className ?? ""} vs-edit${selected ? " vs-selected" : ""}${look ? " vs-styled" : ""}`}
      style={css}
      data-tkey={key}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      onFocus={() => path && editor.select?.(path)}
      onMouseDown={() => path && editor.select?.(path)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (html) e.currentTarget.innerHTML = html;
          else e.currentTarget.textContent = value;
          e.currentTarget.blur();
        } else if (e.key === "Enter" && (!multiline || !e.shiftKey)) {
          e.preventDefault();
          e.currentTarget.blur();
        } else if ((e.metaKey || e.ctrlKey) && ["b", "i", "u"].includes(e.key.toLowerCase())) {
          // ⌘B / ⌘I / ⌘U: words in sentences; whole texts are styled from the format bar
          if (!path || !canFormatWords(path)) e.preventDefault();
        }
      }}
      onPaste={(e) => {
        // paste plain text only
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) e.preventDefault(); // links open in Preview, not while editing
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? "").replace(/\s+/g, " ").trim();
        const nextRich = path && canFormatWords(path) ? richFrom(e.currentTarget) : undefined;
        if (next !== value.trim() || !next || (nextRich ?? "") !== (html ?? "")) onSave(next, nextRich); // an empty new sentence is removed again
      }}
      {...content}
    />
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function StoryPage({
  story,
  design,
  pictures,
  showSources = false,
  inApp = false,
  editor,
}: {
  story: Story;
  design: Style;
  pictures: Map<string, Picture>; // by item alias (M1…)
  showSources?: boolean;
  inApp?: boolean; // gaps and source chips only show inside Vera
  editor?: StoryEditor; // when set, everything on the page can be clicked and changed
}) {
  const serif = Boolean(FONTS[design.display].serif);
  const shown = story.sections.filter((s) => (inApp || s.kind !== "gap") && (!s.hidden || editor));
  let n = 0;
  const numbered = new Map(shown.filter((s) => s.kind !== "gap" && !s.hidden).map((s) => [s.id, ++n]));
  const total = n;
  const cover = story.cover.map((a) => pictures.get(a)).filter((p): p is Picture => Boolean(p));
  const meta = (
    [
      ["Role", "role", story.meta.role],
      ["Team", "team", story.meta.team],
      ["Timeline", "timeline", story.meta.timeline],
      ["Tools", "tools", story.meta.tools.join(", ")],
    ] as const
  ).filter(([, , v]) => v || editor);
  const t = (path: TextPath) => (editor ? (v: string, rich?: string) => editor.text(path, v, rich) : undefined);

  return (
    <>
    <TextStyles.Provider value={story.textStyles}>
    <div
      className={[
        "vs",
        serif && "vs-serif",
        inApp && "vs-app",
        editor && "vs-editing",
        `vs-h-${design.hero}`,
        design.heads === "stacked" && "vs-stacked",
        `vs-surf-${design.surfaces}`,
        `vs-st-${design.stage}`,
        !design.dividers && "vs-nodiv",
        !design.numbers && "vs-nonum",
        design.uppercase && "vs-caps",
      ]
        .filter(Boolean)
        .join(" ")}
      style={vars(design)}
    >
      <style>{`@import url("${fontsUrl(design)}");${extraFonts(design, story.textStyles)}`}</style>
      <style>{CSS}</style>

      {/* Hero */}
      <header className="vs-hero">
        <div className="vs-wrap">
          <div className="vs-topline">
            <span>Case study</span>
            <span>{story.meta.timeline}</span>
          </div>
          <Editable as="h1" className="vs-title" value={story.title} path={{ at: "title" }} onSave={t({ at: "title" })} editor={editor} />
          {(story.tagline || editor) && (
            <p className="vs-tagline">
              <Editable value={story.tagline?.text ?? ""} rich={story.tagline?.rich} path={{ at: "tagline" }} onSave={t({ at: "tagline" })} editor={editor} multiline placeholder="One line about the project" />
              {story.tagline && showSources && <Chips sources={story.tagline.sources} edited={story.tagline.edited} />}
            </p>
          )}
          {meta.length > 0 && (
            <dl className="vs-meta">
              {meta.map(([k, key, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <Editable as="dd" value={v} path={{ at: "meta", key }} onSave={t({ at: "meta", key })} editor={editor} placeholder={`Add ${k.toLowerCase()}`} />
                </div>
              ))}
            </dl>
          )}
        </div>
        {(cover.length > 0 || editor) && (
          <div className="vs-wrap">
            <Stage
              pictures={story.cover.map((a) => ({ alias: a, picture: pictures.get(a) }))}
              hero
              visual={story.coverVisual}
              onPick={editor ? (alias, rect) => editor.picture({ section: "cover", alias }, rect) : undefined}
            />
          </div>
        )}
      </header>

      {editor && <AddSection after={null} editor={editor} />}
      {shown.map((s) =>
        s.kind === "gap" ? (
          <Gap key={s.id} section={s} editor={editor} />
        ) : s.hidden ? (
          <div key={s.id} className="vs-hiddenbar">
            <div className="vs-wrap">
              <span>Hidden: {s.label}</span>
              <button type="button" onClick={() => editor?.section(s.id, "show")}>
                Show
              </button>
            </div>
          </div>
        ) : (
          <section key={s.id} id={`s-${s.id}`} className={`vs-sec vs-${s.topic}`}>
            {editor && <SectionTools section={s} editor={editor} first={s.id === shown[0]?.id} last={s.id === shown[shown.length - 1]?.id} />}
            <div className="vs-wrap">
              <div className="vs-head">
                <p className="vs-num">
                  <span className="vs-digits">
                    {pad(numbered.get(s.id) ?? 0)}
                    <span>/{pad(total)}</span>{" "}
                  </span>
                  <Editable value={s.label} path={{ at: "label", section: s.id }} onSave={t({ at: "label", section: s.id })} editor={editor} />
                </p>
                <div>
                  <Editable as="h2" value={s.headline || s.label} path={{ at: "headline", section: s.id }} onSave={t({ at: "headline", section: s.id })} editor={editor} multiline />
                  {(s.lines.length > 0 || editor) && (
                    <p className={`${s.topic === "problem" && !s.custom ? "vs-statement" : "vs-body"}${story.textStyles?.[listKey(s.id)]?.list ? " vs-list" : ""}`}>
                      {s.lines.map((l, i) => (
                        <span key={l.id}>
                          {i > 0 && " "}
                          <Editable value={l.text} rich={l.rich} path={{ at: "line", section: s.id, line: l.id }} onSave={t({ at: "line", section: s.id, line: l.id })} editor={editor} multiline />
                          {showSources && <Chips sources={l.sources} edited={l.edited} />}
                        </span>
                      ))}
                      {editor && (
                        <button type="button" className="vs-addline" onClick={() => editor.addLine(s.id)}>
                          + Add a sentence
                        </button>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {s.metrics.length > 0 && (
                <div className="vs-metrics">
                  {s.metrics.map((m, i) => (
                    <div key={i} className="vs-metric vs-item">
                      {editor && <Remove onClick={() => editor.remove({ at: "metric", section: s.id, index: i, field: "value" })} label="Remove this number" />}
                      <MetricValue value={m.value} reserve={s.metrics.some((x) => splitRange(x.value))} path={{ at: "metric", section: s.id, index: i, field: "value" }} save={t({ at: "metric", section: s.id, index: i, field: "value" })} editor={editor} />
                      {(m.unit || editor) && (
                        <Editable
                          as="p"
                          className={`vs-unit${m.unit ? "" : " vs-unit-empty"}`}
                          value={m.unit ?? ""}
                          placeholder="what was counted"
                          path={{ at: "metric", section: s.id, index: i, field: "unit" }}
                          onSave={t({ at: "metric", section: s.id, index: i, field: "unit" })}
                          editor={editor}
                        />
                      )}
                      <p className="vs-mlabel">
                        <Editable value={m.label} path={{ at: "metric", section: s.id, index: i, field: "label" }} onSave={t({ at: "metric", section: s.id, index: i, field: "label" })} editor={editor} multiline />
                        {showSources && <Chips sources={m.sources} />}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {s.personas.length > 0 && (
                <div className="vs-personas">
                  {s.personas.map((p, i) => (
                    <PersonaCard key={i} persona={p} showSources={showSources} editor={editor} section={s.id} index={i} />
                  ))}
                </div>
              )}

              {s.stages.length > 0 && (
                <ol className="vs-stages">
                  {s.stages.map((st, i, all) => (
                    <li key={i} className="vs-item" style={{ gridColumn: `span ${span(i, all.length)}` }}>
                      {editor && <Remove onClick={() => editor.remove({ at: "stage", section: s.id, index: i, field: "name" })} label="Remove this stage" />}
                      <span className="vs-fn">{pad(i + 1)}</span>
                      <Editable as="h3" value={st.name} path={{ at: "stage", section: s.id, index: i, field: "name" }} onSave={t({ at: "stage", section: s.id, index: i, field: "name" })} editor={editor} />
                      <p>
                        <Editable value={st.what} path={{ at: "stage", section: s.id, index: i, field: "what" }} onSave={t({ at: "stage", section: s.id, index: i, field: "what" })} editor={editor} multiline />
                        {showSources && <Chips sources={st.sources} />}
                      </p>
                    </li>
                  ))}
                </ol>
              )}

              {s.competitors.length > 0 && (
                <ul className="vs-competitors">
                  {s.competitors.map((c, i) => (
                    <li key={i} className="vs-item">
                      {editor && <Remove onClick={() => editor.remove({ at: "competitor", section: s.id, index: i, field: "name" })} label="Remove this competitor" />}
                      <Editable className="vs-cname" value={c.name} path={{ at: "competitor", section: s.id, index: i, field: "name" }} onSave={t({ at: "competitor", section: s.id, index: i, field: "name" })} editor={editor} />
                      <span className="vs-cnote">
                        <Editable value={c.note} path={{ at: "competitor", section: s.id, index: i, field: "note" }} onSave={t({ at: "competitor", section: s.id, index: i, field: "note" })} editor={editor} multiline />
                        {showSources && <Chips sources={c.sources} />}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {(s.screens.length > 0) && (
                <Stage
                  pictures={s.screens.map((a) => ({ alias: a, picture: pictures.get(a) }))}
                  visual={s.visual}
                  topic={s.topic}
                  onPick={editor ? (alias, rect) => editor.picture({ section: s.id, alias }, rect) : undefined}
                />
              )}
            </div>
            {editor && <AddSection after={s.id} editor={editor} />}
          </section>
        ),
      )}

      <footer className="vs-foot">
        <div className="vs-wrap">
          <span>{story.title}</span>
          <span>{story.meta.timeline}</span>
        </div>
      </footer>
    </div>
    </TextStyles.Provider>
    </>
  );
}

/* ---------- Pieces ---------- */

function Chips({ sources, edited }: { sources: Source[]; edited?: boolean }) {
  return (
    <>
      {edited && (
        <sup className="vs-src vs-you" title={sources.length ? "You changed this sentence" : "Written by you"}>
          {sources.length ? "edited" : "you"}
        </sup>
      )}
      {chipsOf(sources).map((c) => (
        <sup key={c.label} className="vs-src" title={c.title}>
          {c.label}
        </sup>
      ))}
    </>
  );
}

/** One chip per file and page: two facts from the same place show one chip, not "M1 M1" */
function chipsOf(sources: Source[]) {
  const out: { label: string; title: string }[] = [];
  for (const s of sources) {
    const page = s.where && /page \d+/.test(s.where) ? ` · p${s.where.match(/\d+/)![0]}` : "";
    const label = s.item + page;
    const hit = out.find((c) => c.label === label);
    if (hit) {
      if (s.where && !hit.title.includes(s.where)) hit.title += `; ${s.where}`;
    } else out.push({ label, title: `${s.item}${s.where ? ` · ${s.where}` : ""}` });
  }
  return out.slice(0, 3);
}

function PersonaCard({
  persona: p,
  showSources,
  editor,
  section,
  index,
}: {
  persona: Persona;
  showSources: boolean;
  editor?: StoryEditor;
  section: string;
  index: number;
}) {
  const t = (field: "name" | "label" | "quote" | "about") => (editor ? (v: string) => editor.text({ at: "persona", section, index, field }, v) : undefined);
  return (
    <article className="vs-persona vs-item">
      {editor && <Remove onClick={() => editor.remove({ at: "persona", section, index, field: "name" })} label="Remove this persona" />}
      <div className="vs-who">
        <span className="vs-avatar" aria-hidden>
          {initials(p.name)}
        </span>
        <div>
          <Editable as="h3" value={p.name} path={{ at: "persona", section, index, field: "name" }} onSave={t("name")} editor={editor} />
          {(p.label || editor) && <Editable as="p" className="vs-plabel" value={p.label} path={{ at: "persona", section, index, field: "label" }} onSave={t("label")} editor={editor} placeholder="Add a label" />}
        </div>
      </div>
      {(p.quote || editor) && (
        <blockquote>
          <Editable value={p.quote.replace(/^[“"]|[”"]$/g, "")} path={{ at: "persona", section, index, field: "quote" }} onSave={t("quote")} editor={editor} multiline placeholder="Add their quote" />
        </blockquote>
      )}
      {(p.about || editor) && <Editable as="p" className="vs-about" value={p.about} path={{ at: "persona", section, index, field: "about" }} onSave={t("about")} editor={editor} multiline placeholder="Add a short description" />}
      {(p.goals.length > 0 || p.frustrations.length > 0) && (
        <div className="vs-pcols">
          {p.goals.length > 0 && (
            <div>
              <p className="vs-small">Goals</p>
              <ul>{p.goals.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
          )}
          {p.frustrations.length > 0 && (
            <div>
              <p className="vs-small">Frustrations</p>
              <ul>{p.frustrations.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      {showSources && (
        <p className="vs-psrc">
          <Chips sources={p.sources} />
        </p>
      )}
    </article>
  );
}

/* ---------- Screens: devices and compositions ---------- */

type Item = { alias: string; picture: Picture };
const FALLBACK_FOCUS: Focus = { x: 0.05, y: 0.2, w: 0.9, h: 0.3, label: "" }; // when Vera hasn't picked a detail

/** Which layout to use: the designer's or Vera's choice, or a sensible one for this many screens */
export function layoutFor(visual: Visual | undefined, count: number, topic?: string, hero?: boolean): Exclude<Layout, "auto"> {
  const want = visual?.layout ?? "auto";
  if (want !== "auto") {
    if (want === "compare" && count < 2) return "single";
    if ((want === "trio" || want === "flow" || want === "grid") && count < 2) return count === 1 ? "single" : "trio";
    return want;
  }
  if (hero) return count === 1 ? "single" : count >= 4 ? "grid" : "trio";
  if (count === 1) return topic === "decisions" || topic === "testing" ? "detail" : "single";
  if (count === 2) return topic === "decisions" ? "compare" : "flow";
  if (topic === "process" && count <= 4) return "flow";
  return count === 3 ? "trio" : "grid";
}

/** Which device frame fits a screen: by its shape, unless the designer chose one */
export function deviceFor(p: Picture, chosen: Device | undefined, big: boolean): Exclude<Device, "auto"> {
  if (chosen && chosen !== "auto") return chosen;
  const r = p.height / p.width;
  if (r >= 1.6) return "phone";
  if (r >= 1.15) return "tablet";
  if (r >= 0.8) return "plain";
  return big ? "laptop" : "browser";
}

function Frame({ item, device, onPick }: { item: Item; device: Exclude<Device, "auto">; onPick?: (alias: string, rect: DOMRect) => void }) {
  const p = item.picture;
  const pick = onPick
    ? {
        role: "button",
        tabIndex: 0,
        title: "Change this screen",
        onClick: (e: React.MouseEvent<HTMLElement>) => onPick(item.alias, e.currentTarget.getBoundingClientRect()),
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPick(item.alias, e.currentTarget.getBoundingClientRect());
          }
        },
      }
    : {};
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={p.src} alt={p.name} width={p.width} height={p.height} />;
  const cls = `vs-dev vs-${device}${onPick ? " vs-pickable" : ""}`;
  // Both phone options draw Vera's own phone: no outside mockup image is used
  if (device === "phone" || device === "simple")
    return (
      <div className={`vs-dev vs-phone vs-simple${onPick ? " vs-pickable" : ""}`} {...pick}>
        <span className="vs-island" />
        {img}
      </div>
    );
  if (device === "tablet")
    return (
      <div className={cls} {...pick}>
        <span className="vs-cam" />
        {img}
      </div>
    );
  if (device === "laptop")
    return (
      <div className={cls} {...pick}>
        <div className="vs-lid">{img}</div>
        <div className="vs-base" />
      </div>
    );
  if (device === "browser")
    return (
      <div className={cls} {...pick}>
        <div className="vs-bar">
          <i />
          <i />
          <i />
        </div>
        {img}
      </div>
    );
  return (
    <div className={cls} {...pick}>
      {img}
    </div>
  );
}

/** A part of a screen, enlarged on its own card */
function Zoom({ picture: p }: { picture: Picture }) {
  const f = p.focus ?? FALLBACK_FOCUS;
  const ratio = (f.w * p.width) / (f.h * p.height);
  return (
    <figure className="vs-zoom">
      <div
        className="vs-zoomimg"
        role="img"
        aria-label={f.label || `Detail of ${p.name}`}
        style={{
          aspectRatio: `${Math.max(0.6, Math.min(3, ratio))}`,
          backgroundImage: `url("${p.src}")`,
          backgroundSize: `${100 / f.w}% auto`,
          backgroundPosition: `${f.w >= 1 ? 0 : (f.x / (1 - f.w)) * 100}% ${f.h >= 1 ? 0 : (f.y / (1 - f.h)) * 100}%`,
        }}
      />
      {f.label && <figcaption>{f.label}</figcaption>}
    </figure>
  );
}

/** Screens on a soft stage, arranged the way that tells the section best */
function Stage({
  pictures: list,
  hero,
  visual,
  topic,
  onPick,
}: {
  pictures: { alias: string; picture?: Picture }[];
  hero?: boolean;
  visual?: Visual;
  topic?: string;
  onPick?: (alias: string | null, rect: DOMRect) => void; // editing: click a screen to change it, or add one
}) {
  const items = list.filter((x): x is Item => Boolean(x.picture));
  if (!items.length && !onPick) return null;
  const layout = layoutFor(visual, items.length, topic, hero);
  const big = layout === "single" || layout === "detail" || Boolean(hero && items.length === 1);
  const dev = (it: Item, isBig = big) => deviceFor(it.picture, visual?.device, isBig);
  const pick = onPick ? (alias: string, rect: DOMRect) => onPick(alias, rect) : undefined;
  const wide = items.some((it) => ["laptop", "browser", "plain"].includes(dev(it, false)));

  let body: React.ReactNode = null;
  if (items.length) {
    if (layout === "single") {
      const d = dev(items[0], true);
      body = (
        <div className={`vs-stage vs-single vs-on-${d}${items[0].picture.name === STUDIO_PHOTO ? " vs-photo" : ""}`}>
          <div className="vs-tilt">
            <Frame item={items[0]} device={d} onPick={pick} />
          </div>
        </div>
      );
    } else if (layout === "detail") {
      const d = dev(items[0], true);
      body = (
        <div className={`vs-stage vs-detail vs-on-${d}`}>
          <Frame item={items[0]} device={d} onPick={pick} />
          <Zoom picture={items[0].picture} />
        </div>
      );
    } else if (layout === "compare") {
      const labels = visual?.labels ?? ["Before", "After"];
      body = (
        <div className={`vs-stage vs-compare${wide ? " vs-wide" : ""}`}>
          {items.slice(0, 2).map((it, i) => (
            <figure key={it.alias}>
              <figcaption className={i === 1 ? "vs-after" : ""}>{labels[i]}</figcaption>
              <Frame item={it} device={dev(it, false)} onPick={pick} />
            </figure>
          ))}
        </div>
      );
    } else if (layout === "flow" && !wide) {
      body = (
        <div className="vs-stage vs-flow">
          {items.slice(0, 4).flatMap((it, i) => [
            i > 0 ? (
              <span key={`a${i}`} className="vs-arrow" aria-hidden>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            ) : null,
            <figure key={it.alias} className="vs-step">
              <Frame item={it} device={dev(it, false)} onPick={pick} />
              <figcaption>{String(i + 1).padStart(2, "0")}</figcaption>
            </figure>,
          ])}
        </div>
      );
    } else if (layout === "trio" && !wide) {
      body = (
        <div className={`vs-stage vs-phones vs-n${Math.min(items.length, 3)}`}>
          {items.slice(0, 3).map((it) => (
            <Frame key={it.alias} item={it} device={dev(it, false)} onPick={pick} />
          ))}
        </div>
      );
    } else {
      body = (
        <div className={`vs-stage vs-grid${wide ? " vs-wide" : ""}`}>
          {items.map((it) => (
            <Frame key={it.alias} item={it} device={dev(it, false)} onPick={pick} />
          ))}
        </div>
      );
    }
  }

  return (
    <div className={`vs-figs${hero ? " vs-cover" : ""}`}>
      {body}
      {onPick && (
        <button type="button" className="vs-addscreen" onClick={(e) => onPick(null, e.currentTarget.getBoundingClientRect())}>
          {items.length ? "Screens & layout" : `+ Add a screen${hero ? " to the top" : ""}`}
        </button>
      )}
    </div>
  );
}

/* ---------- Editing controls (only while editing) ---------- */

function SectionTools({ section, editor, first, last }: { section: Section; editor: StoryEditor; first: boolean; last: boolean }) {
  return (
    <div className="vs-tools" role="toolbar" aria-label={`${section.label} section`}>
      <button type="button" onClick={() => editor.section(section.id, "up")} disabled={first} title="Move up" aria-label="Move up">
        ↑
      </button>
      <button type="button" onClick={() => editor.section(section.id, "down")} disabled={last} title="Move down" aria-label="Move down">
        ↓
      </button>
      {section.screens.length === 0 && (
        <button type="button" onClick={(e) => editor.picture({ section: section.id, alias: null }, e.currentTarget.getBoundingClientRect())}>
          + Screen
        </button>
      )}
      <button type="button" onClick={() => editor.section(section.id, "hide")}>
        Hide
      </button>
      <button type="button" onClick={() => editor.section(section.id, "delete")} title="Delete section" aria-label="Delete section">
        Delete
      </button>
    </div>
  );
}

function AddSection({ after, editor }: { after: string | null; editor: StoryEditor }) {
  return (
    <div className="vs-addsec">
      <button type="button" onClick={() => editor.addSection(after)}>
        + Add section
      </button>
    </div>
  );
}

function Remove({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="vs-remove" onClick={onClick} title={label} aria-label={label}>
      ×
    </button>
  );
}

/** A missing part of the story. "Tell Vera more" opens one quick question right here; the answer becomes the section. */
function Gap({ section, editor }: { section: Section; editor?: StoryEditor }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = GAP_OPTIONS[section.topic] ?? [];
  // The Recruiter check can open this question from its panel
  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail === section.id) setOpen(true);
    };
    window.addEventListener("vera:open-gap", onOpen);
    return () => window.removeEventListener("vera:open-gap", onOpen);
  }, [section.id]);
  const ready = picked.length > 0 || own.trim().length > 0;

  async function send() {
    if (!editor || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await editor.fillGap(section.id, picked, own);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <section id={`s-${section.id}`} className="vs-sec vs-gapsec">
      <div className="vs-wrap">
        <div className="vs-gap vs-item">
          {editor && !open && <Remove onClick={() => editor.section(section.id, "delete")} label="I don’t need this part" />}
          <p className="vs-gapk">
            <span>Missing</span> {section.label}
          </p>
          <p className="vs-gapq">“{section.gap?.question}”</p>
          {!open ? (
            <>
              <p className="vs-gapw">{section.gap?.why}</p>
              <button type="button" className="vs-gapb" onClick={() => setOpen(true)} disabled={!editor}>
                ✦ Tell Vera more
              </button>
            </>
          ) : (
            <div className="vs-gapform" aria-busy={busy}>
              {options.length > 0 && (
                <div className="vs-chips" role="group" aria-label="Quick answers">
                  {options.map((o) => {
                    const on = picked.includes(o);
                    return (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={on}
                        className={on ? "on" : ""}
                        onClick={() => setPicked((p) => (on ? p.filter((x) => x !== o) : [...p, o]))}
                      >
                        {on && "✓ "}
                        {o}
                      </button>
                    );
                  })}
                </div>
              )}
              <textarea
                autoFocus
                rows={3}
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
                }}
                placeholder="In your own words, what actually happened…"
                aria-label={`Your answer about ${section.label.toLowerCase()}`}
              />
              {error && <p className="vs-gaperr" role="alert">{error}</p>}
              <div className="vs-gaprow">
                <button type="button" className="vs-gapb" onClick={send} disabled={!ready || busy}>
                  {busy ? "Vera is writing…" : "✦ Write this part"}
                </button>
                <button type="button" className="vs-gapno" onClick={() => setOpen(false)} disabled={busy}>
                  Not now
                </button>
                <span className="vs-gapnote">Vera only writes what you say.</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// Balanced rows on a 6-column grid: 3 → one row, 4 → 2 × 2, 5 → 3 then 2
const span = (i: number, n: number) => (n === 1 ? 6 : n === 2 || n === 4 ? 3 : n === 5 && i >= 3 ? 3 : 2);

/** A number. A change like "50% to 88%" shows as a small "from 50%" and a big "88%", so every card stays on one line */
const RANGE = /^\s*(.*?\d.*?)\s+(?:to|→|->|–|—)\s+(.*?\d.*?)\s*$/i;
export function splitRange(value: string) {
  const m = value.match(RANGE);
  return m ? { from: m[1], to: m[2] } : null;
}
function MetricValue({ value, save, editor, reserve, path }: { value: string; save?: (text: string) => void; editor?: StoryEditor; reserve?: boolean; path?: TextPath }) {
  const range = splitRange(value);
  if (!range)
    return (
      <div>
        {reserve && (
          <p className="vs-from" aria-hidden style={{ visibility: "hidden" }}>
            <span className="vs-up">↗</span>
          </p>
        )}
        <Editable as="p" className={`vs-value${value.length > 6 ? " vs-long" : ""}`} value={value} path={path} onSave={save} editor={editor} />
      </div>
    );
  const n = (v: string) => parseFloat(v.replace(/[^\d.,-]/g, "").replace(",", "."));
  const down = n(range.to) < n(range.from);
  return (
    <div>
      <p className="vs-from">
        <span aria-hidden className="vs-up">{down ? "↘" : "↗"}</span> from{" "}
        <Editable value={range.from} path={path} onSave={save && ((t) => save(t.trim() ? `${t.trim()} to ${range.to}` : range.to))} editor={editor} />
      </p>
      <Editable as="p" className={`vs-value${range.to.length > 6 ? " vs-long" : ""}`} value={range.to} path={path} onSave={save && ((t) => save(t.trim() ? `${range.from} to ${t.trim()}` : range.from))} editor={editor} />
    </div>
  );
}

/** Fonts picked for single texts that the design itself doesn't load */
function extraFonts(design: Style, styles: Record<string, TextStyle> | undefined) {
  const extra = fontsInStyles(styles).filter((f) => f !== design.display && f !== design.body && f !== "inter");
  return extra.length ? `@import url("https://fonts.googleapis.com/css2?${extra.map((k) => `family=${FONTS[k].google}`).join("&")}&display=swap");` : "";
}

function vars(d: Style): React.CSSProperties {
  const c = d.colors;
  const space = d.density === "tight" ? 0.75 : d.density === "airy" ? 1.3 : 1;
  return {
    "--bg": c.bg,
    "--fg": c.fg,
    "--muted": c.muted,
    "--line": c.line,
    "--s0": c.stage0,
    "--s1": c.stage1,
    "--frame": c.frame,
    "--accent": c.accent,
    "--onaccent": contrast(c.accent, "#ffffff") >= 3 ? "#ffffff" : "#111111",
    "--display": FONTS[d.display].css,
    "--body": FONTS[d.body].css,
    "--dw": String(d.weight),
    "--dt": `${d.tracking}em`,
    "--case": d.uppercase ? "uppercase" : "none",
    "--scale": String(d.scale),
    "--r": `${d.radius}px`,
    "--rs": `${Math.round(d.radius * 1.3)}px`,
    "--space": String(space),
  } as React.CSSProperties;
}

const CSS = `
.vs { background: var(--bg); color: var(--fg); font: 18px/1.65 var(--body); -webkit-font-smoothing: antialiased; }
.vs * { box-sizing: border-box; }
.vs :where(h1, h2, h3, p, dl, dd, ul, ol, blockquote, figure) { margin: 0; padding: 0; }
.vs :where(ul, ol) { list-style: none; }
.vs-wrap { max-width: 1180px; margin: 0 auto; padding: 0 clamp(20px, 5vw, 56px); }

/* Hero */
.vs-hero { padding: calc(clamp(40px, 7vw, 88px) * var(--space)) 0 calc(clamp(40px, 6vw, 72px) * var(--space)); }
.vs-topline { display: flex; justify-content: space-between; padding-bottom: 18px; border-bottom: 1px solid var(--line); font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-hero > .vs-wrap:first-child { container-type: inline-size; }
.vs-title { overflow-wrap: normal; word-break: normal; hyphens: none; }
.vs-title { margin-top: clamp(28px, 5vw, 56px); font-family: var(--display); font-weight: var(--dw); font-size: min(calc(clamp(52px, 9vw, 120px) * var(--scale)), 18cqi); line-height: .95; letter-spacing: calc(var(--dt) - .01em); text-transform: var(--case); }
.vs-tagline { margin-top: clamp(18px, 2.4vw, 28px); max-width: 760px; font-size: clamp(20px, 2.1vw, 26px); line-height: 1.45; color: var(--muted); }
.vs-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 24px; margin-top: clamp(40px, 5.5vw, 72px); padding-top: 22px; border-top: 1px solid var(--line); }
.vs-meta dt { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-meta dd { margin-top: 6px; font-size: 16px; line-height: 1.45; }

/* Sections */
.vs-sec { padding: calc(clamp(56px, 8vw, 112px) * var(--space)) 0; border-top: 1px solid var(--line); }
.vs-head { display: grid; grid-template-columns: minmax(150px, 260px) 1fr; gap: clamp(20px, 4vw, 56px); }
.vs-num { font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding-top: 12px; }
.vs-num span { opacity: .5; margin-right: 6px; }
.vs h2 { font-family: var(--display); font-weight: var(--dw); font-size: calc(clamp(32px, 4vw, 52px) * var(--scale)); line-height: 1.04; letter-spacing: var(--dt); max-width: 820px; text-transform: var(--case); }
.vs-body { margin-top: 26px; max-width: 720px; font-size: 19px; line-height: 1.7; }
.vs-statement { margin-top: 26px; max-width: 800px; font-family: var(--display); font-size: clamp(22px, 2.4vw, 30px); line-height: 1.35; letter-spacing: -.01em; color: var(--fg); }
.vs-src { display: inline-block; margin-left: 5px; padding: 1px 6px; border: 1px solid var(--line); border-radius: 99px; font: 500 10.5px/1.5 Inter, sans-serif; letter-spacing: 0; color: var(--muted); vertical-align: 3px; white-space: nowrap; }
.vs-statement .vs-src { vertical-align: 8px; }

/* Numbers */
.vs-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-metric { padding: 28px; border-radius: var(--r); background: linear-gradient(160deg, var(--s0), var(--s1)); }
.vs-value { font-family: var(--display); font-weight: var(--dw); font-size: calc(clamp(44px, 5vw, 68px) * var(--scale)); line-height: 1; letter-spacing: var(--dt); }
.vs-value.vs-long { font-size: clamp(36px, 3.6vw, 52px); }
/* What was counted, right under the number: "9" then "interviews" */
.vs-unit { margin-top: 8px; font-family: var(--display); font-weight: var(--dw); font-size: calc(clamp(18px, 1.7vw, 22px) * var(--scale)); line-height: 1.2; letter-spacing: var(--dt); }
.vs-unit-empty { font-size: 14px; font-family: var(--body); font-weight: 400; }
.vs-unit-empty:not(:focus) { opacity: 0; transition: opacity .15s; }
.vs-metric:hover .vs-unit-empty:not(:focus) { opacity: .45; }
.vs-from { margin-bottom: 12px; font-size: 15px; line-height: 1.4; color: var(--muted); }
.vs-up { display: inline-flex; width: 22px; height: 22px; margin-right: 6px; align-items: center; justify-content: center; border-radius: 99px; background: var(--accent); color: var(--onaccent); font-size: 12px; vertical-align: 1px; }
.vs-mlabel { margin-top: 14px; min-height: 3em; font-size: 15px; line-height: 1.55; color: var(--muted); }
.vs-mlabel .vs-src { vertical-align: middle; margin-top: -2px; }

/* Personas */
.vs-personas { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-persona { padding: clamp(24px, 3vw, 36px); border: 1px solid var(--line); border-radius: var(--r); }
.vs-who { display: flex; align-items: center; gap: 16px; }
.vs-avatar { display: flex; width: 56px; height: 56px; flex: none; align-items: center; justify-content: center; border-radius: 99px; background: var(--accent); color: var(--onaccent); font: 600 18px/1 var(--body); }
.vs-who h3 { font-size: 20px; font-weight: 600; letter-spacing: -.01em; }
.vs-plabel { margin-top: 2px; font-size: 14px; color: var(--muted); }
.vs-persona blockquote { margin-top: 22px; font-family: var(--display); font-size: 24px; line-height: 1.3; letter-spacing: -.01em; }
.vs-serif .vs-persona blockquote { font-style: italic; font-size: 28px; }
.vs-about { margin-top: 14px; font-size: 16px; color: var(--muted); }
.vs-pcols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
.vs-small { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-pcols li { margin-top: 8px; font-size: 15px; line-height: 1.5; }
.vs-psrc { margin-top: 14px; }

/* Process */
.vs-stages { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-stages li { padding: clamp(22px, 2.6vw, 30px); border-radius: var(--r); background: linear-gradient(160deg, var(--s0), var(--s1)); }
.vs-fn { font-size: 13px; color: var(--muted); }
.vs-stages h3 { margin-top: 10px; font-family: var(--display); font-weight: var(--dw); font-size: calc(24px * var(--scale)); letter-spacing: var(--dt); }
.vs-serif .vs-stages h3 { font-size: calc(28px * var(--scale)); }
.vs-stages p { margin-top: 10px; font-size: 16px; line-height: 1.55; }

/* Competitors */
.vs-competitors { margin-top: clamp(36px, 5vw, 56px); border-top: 1px solid var(--line); }
.vs-competitors li { display: grid; grid-template-columns: minmax(150px, 260px) 1fr; gap: clamp(20px, 4vw, 56px); padding: 22px 0; border-bottom: 1px solid var(--line); }
.vs-cname { font-family: var(--display); font-weight: var(--dw); font-size: calc(22px * var(--scale)); letter-spacing: var(--dt); }
.vs-serif .vs-cname { font-size: calc(26px * var(--scale)); }
.vs-cnote { font-size: 17px; line-height: 1.6; color: var(--muted); }

/* Screens */
.vs-figs { display: grid; gap: 16px; margin-top: clamp(36px, 5vw, 64px); }
.vs-cover { margin-top: clamp(36px, 5vw, 56px); }
.vs-stage { display: flex; justify-content: center; align-items: center; gap: clamp(16px, 3.5vw, 44px); padding: clamp(28px, 6vw, 80px); border-radius: var(--rs); background: linear-gradient(160deg, var(--s0), var(--s1)); overflow: hidden; }
.vs-cover .vs-stage { padding-top: clamp(40px, 7vw, 96px); padding-bottom: clamp(40px, 7vw, 96px); }
.vs-stage img { display: block; width: 100%; height: auto; }
.vs figure { margin: 0; }

/* Devices */
.vs-dev { position: relative; box-shadow: 0 40px 80px -30px rgba(20, 16, 10, .45); }
.vs-phone { width: min(290px, 30%); min-width: 120px; padding: 0; border-radius: 16% / 7.6%; background: var(--frame); }
.vs-phone img { display: block; width: calc(100% - 7cqi); margin: 3.5cqi; border-radius: 13% / 6.1%; }
/* The notch is sized from the phone itself (cqi = 1% of the phone width), so it always sits in the status bar */
.vs-phone { container-type: inline-size; box-shadow: inset 0 0 0 1px rgba(255,255,255,.16), 0 0 0 1px rgba(0,0,0,.28), 0 40px 80px -30px rgba(20,16,10,.45); }
/* Side buttons: volume on the left, power on the right */
.vs-phone::before, .vs-phone::after { content: ""; position: absolute; width: 3px; background: var(--frame); border-radius: 2px; }
.vs-phone::before { left: -3px; top: 22%; height: 9%; border-radius: 2px 0 0 2px; }
.vs-phone::after { right: -3px; top: 27%; height: 13%; border-radius: 0 2px 2px 0; }
.vs-island { position: absolute; top: 5.6cqi; left: 50%; width: 27cqi; height: 7.6cqi; transform: translateX(-50%); border-radius: 99px; background: var(--frame); z-index: 1; }
.vs-tablet { width: min(520px, 60%); padding: 14px; border-radius: 34px; background: var(--frame); }
.vs-tablet img { border-radius: 20px; }
.vs-cam { position: absolute; top: 5px; left: 50%; width: 5px; height: 5px; margin-left: -2.5px; border-radius: 99px; background: #444; }
.vs-laptop { width: min(900px, 100%); box-shadow: none; }
.vs-lid { padding: 2.2% 2.2% 3%; border-radius: 18px 18px 0 0; background: var(--frame); box-shadow: 0 40px 80px -36px rgba(20, 16, 10, .45); }
.vs-lid img { border-radius: 4px; }
.vs-base { position: relative; height: clamp(10px, 1.6vw, 18px); margin: 0 -7%; border-radius: 2px 2px 16px 16px; background: linear-gradient(#e7e5e0, #b9b6af); box-shadow: 0 24px 40px -18px rgba(20, 16, 10, .45); }
.vs-base::before { content: ""; position: absolute; top: 0; left: 50%; width: 16%; height: 45%; margin-left: -8%; border-radius: 0 0 10px 10px; background: #cfccc5; }
.vs-browser { width: 100%; max-width: 1000px; overflow: hidden; border-radius: 14px; background: #fff; }
.vs-bar { display: flex; gap: 7px; padding: 12px 16px; background: #f1f1ef; }
.vs-bar i { width: 11px; height: 11px; border-radius: 99px; background: #d6d6d2; }
.vs-plain { width: 100%; max-width: 760px; overflow: hidden; border-radius: 18px; }

/* Compositions */
.vs-stage.vs-photo { padding: 0; background: none; }
.vs-photo .vs-tilt { perspective: none; }
.vs-photo .vs-plain { max-width: none; border-radius: var(--rs); box-shadow: none; }
.vs-photo .vs-plain img { display: block; width: 100%; height: auto; }
.vs-single .vs-tilt { display: flex; justify-content: center; width: 100%; perspective: 1600px; }
.vs-single.vs-on-phone .vs-phone, .vs-single.vs-on-simple .vs-phone { width: min(320px, 58%); transform: rotateY(-14deg) rotateX(6deg) rotateZ(2deg); }
.vs-single.vs-on-tablet .vs-tablet { width: min(620px, 80%); transform: rotateY(-10deg) rotateX(5deg); }
.vs-phones.vs-n3 .vs-phone:nth-child(1) { transform: translateY(8%) rotate(-4deg); }
.vs-phones.vs-n3 .vs-phone:nth-child(2) { transform: translateY(-4%); z-index: 1; }
.vs-phones.vs-n3 .vs-phone:nth-child(3) { transform: translateY(8%) rotate(4deg); }
.vs-phones.vs-n2 .vs-phone:nth-child(1) { transform: translateY(-4%); }
.vs-phones.vs-n2 .vs-phone:nth-child(2) { transform: translateY(6%); }
.vs-flow { align-items: flex-start; gap: 0; }
.vs-step { display: flex; flex: 1 1 0; flex-direction: column; align-items: center; gap: 14px; min-width: 0; max-width: 260px; }
.vs-step .vs-dev { width: 100%; min-width: 0; }

.vs-step figcaption { font-size: 13px; letter-spacing: .1em; color: var(--muted); }
.vs-arrow { display: flex; flex: none; align-self: center; padding: 0 clamp(6px, 1.2vw, 16px) 30px; color: var(--muted); }
.vs-compare { align-items: flex-start; gap: clamp(20px, 5vw, 72px); }
.vs-compare figure { display: flex; flex-direction: column; align-items: center; gap: 16px; width: min(300px, 42%); }
.vs-compare .vs-dev { width: 100%; min-width: 0; }
.vs-compare.vs-wide { flex-direction: column; align-items: center; }
.vs-compare.vs-wide figure { width: 100%; max-width: 900px; }
.vs-compare figcaption { padding: 4px 12px; border-radius: 99px; background: color-mix(in srgb, var(--fg) 8%, transparent); font-size: 13px; font-weight: 600; letter-spacing: .04em; }
.vs-compare figcaption.vs-after { background: var(--fg); color: var(--bg); }
.vs-detail { position: relative; justify-content: center; gap: clamp(20px, 4vw, 56px); }
.vs-detail .vs-phone { width: min(280px, 36%); }
.vs-detail .vs-tablet, .vs-detail .vs-laptop, .vs-detail .vs-browser, .vs-detail .vs-plain { width: 56%; }
.vs-zoom { width: min(420px, 44%); }
.vs-zoomimg { width: 100%; border-radius: 22px; background-color: #fff; background-repeat: no-repeat; box-shadow: 0 50px 90px -30px rgba(20, 16, 10, .5), 0 0 0 1px rgba(0,0,0,.04); }
.vs-zoom figcaption { margin-top: 14px; font-size: 15px; color: var(--muted); }
.vs-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); justify-items: center; align-items: start; gap: clamp(16px, 3vw, 36px); }
.vs-grid .vs-phone { width: 100%; max-width: 240px; min-width: 0; }
.vs-grid.vs-wide { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
.vs-grid .vs-tablet { width: 100%; }

/* Gaps (only inside Vera) */
.vs-gapsec { padding: clamp(28px, 4vw, 48px) 0; }
.vs-gap { max-width: 900px; margin-left: auto; padding: clamp(24px, 3vw, 36px); border: 2px dashed color-mix(in srgb, #e0a100 45%, transparent); border-radius: 28px; background: color-mix(in srgb, #f2c14e 14%, transparent); }
.vs-gapk { font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-gapk span { margin-right: 6px; padding: 2px 8px; border-radius: 99px; background: #f2c14e; color: #1b1a18; font-weight: 600; letter-spacing: .06em; }
.vs-gapq { margin-top: 14px; font-family: var(--display); font-size: clamp(22px, 2.4vw, 30px); line-height: 1.3; letter-spacing: -.01em; }
.vs-gapw { margin-top: 8px; font-size: 16px; color: var(--muted); }
.vs-gapb { margin-top: 20px; height: 44px; padding: 0 20px; border: 0; border-radius: 99px; background: var(--fg); color: var(--bg); font: 500 15px/1 Inter, sans-serif; cursor: pointer; }
.vs-gapb:disabled { cursor: default; background: color-mix(in srgb, var(--fg) 18%, transparent); color: color-mix(in srgb, var(--fg) 55%, transparent); }
.vs-gapform { margin-top: 18px; }
.vs-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.vs-chips button { height: 36px; padding: 0 14px; border: 1px solid color-mix(in srgb, var(--fg) 18%, transparent); border-radius: 99px; background: var(--bg); color: var(--fg); font: 500 14px/1 Inter, sans-serif; cursor: pointer; transition: border-color .15s, background .15s; }
.vs-chips button:hover { border-color: var(--fg); }
.vs-chips button.on { border-color: var(--fg); background: var(--fg); color: var(--bg); }
.vs-gapform textarea { display: block; width: 100%; margin-top: 14px; padding: 12px 14px; border: 1px solid color-mix(in srgb, var(--fg) 18%, transparent); border-radius: 16px; background: var(--bg); color: var(--fg); font: 16px/1.55 Inter, sans-serif; resize: vertical; outline: none; }
.vs-gapform textarea:focus { border-color: var(--fg); box-shadow: 0 0 0 3px color-mix(in srgb, var(--fg) 10%, transparent); }
.vs-gaprow { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 14px; }
.vs-gaprow .vs-gapb { margin-top: 0; }
.vs-gapno { height: 44px; padding: 0 16px; border: 0; border-radius: 99px; background: transparent; color: var(--muted); font: 500 15px/1 Inter, sans-serif; cursor: pointer; }
.vs-gapno:hover { color: var(--fg); }
.vs-gapnote { font-size: 13px; color: var(--muted); }
.vs-gaperr { margin-top: 10px; font-size: 14px; color: #c2410c; }

/* Editing (inside Vera only) */
.vs-editing .vs-edit { border-radius: 6px; outline: none; transition: background .15s, box-shadow .15s; cursor: text; }
.vs-editing .vs-edit:hover { background: color-mix(in srgb, var(--fg) 5%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--fg) 5%, transparent); }
.vs-editing .vs-edit:focus { background: color-mix(in srgb, #e5603b 8%, transparent); box-shadow: 0 0 0 2px #e5603b; }
.vs-editing .vs-edit:empty::before { content: attr(data-placeholder); color: var(--muted); opacity: .6; }
.vs-editing .vs-sec { position: relative; }
.vs-tools { position: absolute; top: 18px; right: clamp(16px, 3vw, 40px); z-index: 5; display: flex; gap: 2px; padding: 4px; border: 1px solid var(--line); border-radius: 99px; background: var(--bg); box-shadow: 0 10px 30px -12px rgba(0,0,0,.25); opacity: 0; transform: translateY(-4px); transition: opacity .15s, transform .15s; }
.vs-sec:hover > .vs-tools, .vs-tools:focus-within { opacity: 1; transform: none; }
.vs-tools button, .vs-hiddenbar button { height: 32px; min-width: 32px; padding: 0 12px; border: 0; border-radius: 99px; background: transparent; color: var(--fg); font: 500 13px/1 Inter, sans-serif; cursor: pointer; }
.vs-tools button:hover:not(:disabled), .vs-hiddenbar button:hover { background: color-mix(in srgb, var(--fg) 8%, transparent); }
.vs-tools button:disabled { opacity: .3; cursor: default; }
.vs-tools button:last-child { color: #c2410c; }
.vs-addsec { position: relative; height: 0; z-index: 4; display: flex; justify-content: center; }
.vs-addsec button { transform: translateY(-50%); height: 30px; padding: 0 14px; border: 1px dashed color-mix(in srgb, var(--fg) 30%, transparent); border-radius: 99px; background: var(--bg); color: var(--muted); font: 500 13px/1 Inter, sans-serif; cursor: pointer; opacity: 0; transition: opacity .15s; }
.vs-sec:hover + .vs-addsec button, .vs-addsec:hover button, .vs-addsec button:focus, .vs-sec:hover .vs-addsec button { opacity: 1; }
.vs-addsec button:hover { color: var(--fg); border-color: var(--fg); }
.vs-sec > .vs-addsec { position: absolute; left: 0; right: 0; bottom: 0; }
.vs-addline { display: inline-block; margin-left: 8px; padding: 2px 10px; border: 0; border-radius: 99px; background: transparent; color: var(--muted); font: 500 13px/1.6 Inter, sans-serif; vertical-align: 2px; cursor: pointer; opacity: 0; transition: opacity .15s; }
.vs-sec:hover .vs-addline, .vs-addline:focus { opacity: 1; }
.vs-addline:hover { background: color-mix(in srgb, var(--fg) 6%, transparent); color: var(--fg); }
.vs-item { position: relative; }
.vs-remove { position: absolute; top: 10px; right: 10px; z-index: 2; display: flex; width: 28px; height: 28px; align-items: center; justify-content: center; border: 0; border-radius: 99px; background: var(--bg); color: var(--muted); font: 400 18px/1 Inter, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,.12); cursor: pointer; opacity: 0; transition: opacity .15s; }
.vs-item:hover > .vs-remove, .vs-remove:focus { opacity: 1; }
.vs-remove:hover { color: #c2410c; }
.vs-pickable { cursor: pointer; transition: outline-color .15s, transform .2s; outline: 3px solid transparent; outline-offset: 6px; }
.vs-pickable:hover, .vs-pickable:focus { outline-color: #e5603b; }
.vs-addscreen { justify-self: center; margin-top: -4px; height: 36px; padding: 0 16px; border: 1px dashed color-mix(in srgb, var(--fg) 30%, transparent); border-radius: 99px; background: transparent; color: var(--muted); font: 500 13px/1 Inter, sans-serif; cursor: pointer; opacity: 0; transition: opacity .15s; }
.vs-sec:hover .vs-addscreen, .vs-hero:hover .vs-addscreen, .vs-addscreen:focus { opacity: 1; }
.vs-addscreen:hover { color: var(--fg); border-color: var(--fg); }
.vs-hiddenbar { padding: 14px 0; border-top: 1px solid var(--line); background: color-mix(in srgb, var(--fg) 3%, transparent); font-size: 14px; color: var(--muted); }
.vs-hiddenbar .vs-wrap { display: flex; align-items: center; justify-content: space-between; }
.vs-you { border-color: color-mix(in srgb, #e5603b 40%, transparent); color: #c2410c; }

/* Design variations (from the Style) */
.vs-num > .vs-digits { color: var(--accent); opacity: 1; }
.vs-src { border-color: color-mix(in srgb, var(--muted) 30%, transparent); }
.vs-digits span { color: var(--muted); }
.vs-nonum .vs-digits { display: none; }
.vs-caps .vs-num, .vs-caps .vs-topline, .vs-caps .vs-meta dt { letter-spacing: .14em; }
.vs-stacked .vs-head { grid-template-columns: 1fr; gap: 14px; }
.vs-stacked .vs-num { padding-top: 0; }
.vs-stacked .vs-competitors li { grid-template-columns: minmax(140px, 220px) 1fr; }
.vs-nodiv .vs-sec, .vs-nodiv .vs-topline, .vs-nodiv .vs-meta, .vs-nodiv .vs-foot { border-color: transparent; }
.vs-nodiv .vs-topline { padding-bottom: 0; }
.vs-surf-outline .vs-metric, .vs-surf-outline .vs-stages li { background: transparent; border: 1px solid var(--line); }
.vs-surf-none .vs-metric, .vs-surf-none .vs-stages li { background: transparent; border-radius: 0; padding: 22px 0 0; border-top: 1px solid var(--line); }
.vs-surf-none .vs-persona { border-width: 1px 0 0; border-radius: 0; padding-left: 0; padding-right: 0; }
.vs-st-flat .vs-stage { background: var(--s0); }
.vs-st-none .vs-stage { background: transparent; padding-left: 0; padding-right: 0; }
/* Hero: centred */
.vs-h-centered .vs-hero > .vs-wrap:first-child { text-align: center; }
.vs-h-centered .vs-tagline { margin-left: auto; margin-right: auto; }
.vs-h-centered .vs-meta { justify-items: center; }
/* Hero: split, text beside the screens */
.vs-h-split .vs-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: clamp(24px, 4vw, 64px); max-width: 1280px; margin: 0 auto; padding-left: clamp(20px, 5vw, 56px); padding-right: clamp(20px, 5vw, 56px); }
.vs-h-split .vs-hero > .vs-wrap { max-width: none; margin: 0; padding: 0; }
.vs-h-split .vs-title { font-size: min(calc(clamp(44px, 6.2vw, 92px) * var(--scale)), 17cqi); }
.vs-h-split .vs-meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.vs-h-split .vs-cover { margin-top: 0; }
.vs-h-split .vs-cover .vs-stage { min-height: 520px; }
/* Side-by-side cover: bigger phones, fanned out and slightly overlapping */
.vs-h-split .vs-cover .vs-stage { padding: clamp(28px, 4vw, 56px) clamp(16px, 2.5vw, 32px); }
.vs-h-split .vs-cover .vs-phones { gap: 0; }
.vs-h-split .vs-cover .vs-phones .vs-phone { width: 46%; min-width: 0; }
.vs-h-split .vs-cover .vs-phones.vs-n3 .vs-phone { width: 40%; }
.vs-h-split .vs-cover .vs-phones .vs-phone + .vs-phone { margin-left: -7%; }
.vs-h-split .vs-cover .vs-phones.vs-n3 .vs-phone:nth-child(1) { transform: translateY(6%) rotate(-6deg); }
.vs-h-split .vs-cover .vs-phones.vs-n3 .vs-phone:nth-child(3) { transform: translateY(6%) rotate(6deg); }
.vs-h-split .vs-cover .vs-phones.vs-n2 .vs-phone:nth-child(1) { transform: translateY(-3%) rotate(-4deg); }
.vs-h-split .vs-cover .vs-phones.vs-n2 .vs-phone:nth-child(2) { transform: translateY(5%) rotate(4deg); z-index: 1; }
@media (max-width: 900px) { .vs-h-split .vs-hero { grid-template-columns: 1fr; } }

/* While a text is selected, the format bar takes over: section tools step aside */
.vs-sec:has(.vs-selected) .vs-tools { opacity: 0 !important; pointer-events: none; }
/* Single texts styled by the designer, and the selected one */
.vs-edit.vs-selected { outline: 2px solid #e5603b !important; outline-offset: 4px; border-radius: 4px; background: transparent; }
.vs-editing .vs-styled { position: relative; }
.vs-editing .vs-styled::after { content: ""; position: absolute; top: -3px; right: -9px; width: 6px; height: 6px; border-radius: 99px; background: #e5603b; opacity: .7; pointer-events: none; }
.vs a { color: inherit; text-decoration: underline; text-decoration-color: var(--accent); text-underline-offset: 3px; }
/* A section's sentences as bullets */
.vs-list > span { display: list-item; list-style: disc; margin-left: 1.15em; padding-left: .2em; }
.vs-list > span::marker { color: var(--accent); }
.vs-list > span + span { margin-top: .5em; }
.vs-list .vs-addline { display: block; }

.vs-foot { padding: 40px 0 56px; border-top: 1px solid var(--line); font-size: 14px; color: var(--muted); }
.vs-foot .vs-wrap { display: flex; justify-content: space-between; }

@media (max-width: 760px) {
  .vs-head, .vs-competitors li { grid-template-columns: 1fr; gap: 10px; }
  .vs-num { padding-top: 0; }
  .vs-stages { grid-template-columns: 1fr; }
  .vs-stages li { grid-column: auto !important; }
  .vs-pcols { grid-template-columns: 1fr; }
  .vs-phone { width: 44%; }
  .vs-flow { flex-wrap: wrap; justify-content: center; gap: 16px; }
  .vs-step { flex: 0 0 42%; max-width: none; }
  .vs-arrow { display: none; }
  .vs-detail { flex-direction: column; }
  .vs-detail .vs-phone { width: 60%; }
  .vs-zoom { width: 90%; }
}
`;
