"use client";

import Title from "@/components/Title";
import { useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnPrimary, btnSmallDark, focusRing } from "@/components/ui";
import { addAnswer, getDraft, listAnswers, listMaterials, saveAnswer, saveDraft } from "@/lib/db";
import {
  allSections,
  labelFor,
  labelsOf,
  visibleSections,
  type Draft,
  type Flag,
  type Sentence,
  type SourcePayload,
  type SourceRef,
  type Visual,
} from "@/lib/draft";
import type { ChatTurn, EditResult } from "@/lib/ai/editor";
import type { SectionPlan } from "@/lib/ai/visualizer";
import type { ArtKind } from "@/lib/art";
import { kindOf } from "@/lib/sections";
import VisualsPanel, { drawFor, GalleryPanel } from "./VisualsPanel";
import {
  buildCaseStudy,
  download,
  LAYOUTS,
  sectionOrder,
  slug,
  toHtml,
  toMarkdownZip,
  type CaseStudy,
} from "@/lib/export";
import { THEMES, theme as getTheme } from "@/lib/themes";
import type { Answer, Material, Project } from "@/lib/types";

type Message = ChatTurn & { changed?: string[]; undo?: Draft; error?: boolean };

const SUGGESTIONS = [
  "What does my case study lack?",
  "Make the opening stronger",
  "Shorten every section",
  "Make the tone more confident, without new claims",
];

// Screen D · Preview and export: reorder sections, pick a look, ask the AI for changes, download.
export default function ExportStep({ project, onBack }: { project: Project; onBack: () => void }) {
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [study, setStudy] = useState<CaseStudy | null>(null);
  const [done, setDone] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // section whose visuals are open, or "gallery"
  const [visualizing, setVisualizing] = useState<string | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getDraft(project.id), listAnswers(project.id), listMaterials(project.id)]).then(
      ([d, a, m]) => {
        setDraft(d ?? null);
        setAnswers(a.filter((x) => x.status !== "open"));
        setMaterials(m);
      },
    );
  }, [project.id]);

  // Rebuild the case study whenever the draft changes (order, theme, AI edits)
  useEffect(() => {
    if (!draft) return;
    let live = true;
    buildCaseStudy(project, draft, materials).then((cs) => live && setStudy(cs));
    return () => {
      live = false;
    };
  }, [project, draft, materials]);

  const layout = draft?.layout ?? "editorial";
  const look = getTheme(draft?.theme ?? (layout === "editorial" ? "sand" : "paper"));
  const html = useMemo(() => (study ? toHtml(study, look, layout) : ""), [study, look, layout]);
  const name = slug(project.name) || "case-study";

  // Always build on the newest draft, even while slow AI work is still running
  const latest = useRef<Draft | null | undefined>(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  // Saves run one after another, each on top of the one before, so parallel AI results never overwrite each other
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  function update(patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) {
    const run = queue.current.then(async () => {
      const base = latest.current;
      if (!base) return;
      const next = await saveDraft({ ...base, ...(typeof patch === "function" ? patch(base) : patch) });
      latest.current = next;
      setDraft(next);
    });
    queue.current = run.catch(() => {});
    return run;
  }

  function setVisual(key: string, visual: Visual) {
    return update((d) => ({ visuals: { ...(d.visuals ?? {}), [key]: visual } }));
  }

  // "Make it visual": headlines, process steps and an illustration for every section
  async function makeVisual() {
    const base = latest.current;
    if (!base) return;
    setVisualizing("Reading your sections…");
    try {
      const sections = visibleSections(base)
        .map((s) => ({
          key: s.key,
          label: s.label,
          kind: kindOf(s.key),
          sentences: (base.sections[s.key] ?? []).filter((x) => !x.placeholder).map((x) => x.text),
        }))
        .filter((s) => s.sentences.length);
      const res = await fetch("/api/visualize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: { name: project.name, role: project.role, timeframe: project.timeframe, structure: project.structure, phases: project.phases }, sections }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const plans: SectionPlan[] = data.sections;
      const visuals = { ...(base.visuals ?? {}) };
      for (const p of plans) {
        const old = visuals[p.key] ?? {};
        visuals[p.key] = {
          ...old,
          headline: p.headline || old.headline,
          steps: p.steps.length >= 2 ? p.steps : old.steps,
        };
      }
      await update((d) => {
        const merged = { ...(d.visuals ?? {}) };
        for (const p of plans) merged[p.key] = { ...(merged[p.key] ?? {}), headline: visuals[p.key].headline, steps: visuals[p.key].steps };
        return { visuals: merged };
      });
      // Illustrations, drawn side by side. The designer's own uploads are kept.
      let drawn = 0;
      const todo = plans.filter((p) => visuals[p.key]?.illustration?.kind !== "image");
      setVisualizing(`Drawing illustrations… 0 of ${todo.length}`);
      await Promise.all(
        todo.map(async (p) => {
          const kind = kindOf(p.key) as ArtKind;
          const illustration = await drawFor(p.scene, kind).catch(() => null);
          drawn += 1;
          setVisualizing(`Drawing illustrations… ${drawn} of ${todo.length}`);
          if (!illustration) return;
          await update((d) => ({
            visuals: { ...(d.visuals ?? {}), [p.key]: { ...(d.visuals?.[p.key] ?? {}), illustration } },
          }));
        }),
      );
    } catch (e) {
      setVisualError(e instanceof Error && e.message ? e.message : "Couldn’t make it visual. Please try again.");
    } finally {
      setVisualizing(null);
    }
  }

  if (draft === undefined) return <Heading />;
  if (draft === null || (study && study.sections.length === 0)) {
    return (
      <section className="max-w-2xl">
        <Heading />
        <div className="mt-10 card p-8">
          <p className="text-lg font-medium">There’s nothing to export yet</p>
          <p className="mt-2 text-base text-muted">Write at least one section in the draft first.</p>
          <button type="button" className={`${btnPrimary} mt-6`} onClick={onBack}>
            ← Back to the draft
          </button>
        </div>
      </section>
    );
  }

  const visible = sectionOrder(draft);
  const openFlags = draft.flags.filter((f) => f.status === "open" && visible.includes(f.section)).length;

  // Add a section of your own. What you write in it is your own statement, saved as evidence.
  async function addSection(label: string, text: string) {
    if (!draft) return;
    const key = `custom-${crypto.randomUUID().slice(0, 8)}`;
    let sentences: Sentence[] = [placeholder(label)];
    let flags: Flag[] = [emptyFlag(key, label)];
    if (text.trim()) {
      const a = await addAnswer({
        projectId: project.id,
        question: `Written for the “${label}” section`,
        section: key,
        materialId: null,
        options: [],
        fromDraft: true,
      });
      const saved = (await saveAnswer(a.id, { text: text.trim(), status: "answered" })) ?? a;
      setAnswers((list) => [...list, saved]);
      sentences = [{ id: crypto.randomUUID(), text: text.trim(), sources: [`answer:${saved.id}`] }];
      flags = [];
    }
    await update({
      custom: [...(draft.custom ?? []), { key, label }],
      order: [...allSections(draft).map((x) => x.key), key],
      sections: { ...draft.sections, [key]: sentences },
      flags: [...draft.flags, ...flags],
    });
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Heading />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnGhost + " h-11 px-5 text-[15px]"}
            disabled={!study}
            onClick={async () => {
              download(await toMarkdownZip(study!, look), `${name}-markdown.zip`);
              setDone(true);
            }}
          >
            Markdown (.zip)
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!study}
            onClick={() => {
              download(new Blob([html], { type: "text/html" }), `${name}.html`);
              setDone(true);
            }}
          >
            Download web page
          </button>
        </div>
      </div>

      {openFlags > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent-soft px-5 py-3.5">
          <p className="text-[15px]">
            <strong>
              {openFlags} {openFlags === 1 ? "flag is" : "flags are"} still open.
            </strong>{" "}
            {openFlags === 1
              ? "That sentence goes out without evidence behind it."
              : "Those sentences go out without evidence behind them."}
          </p>
          <button type="button" className={btnGhost} onClick={onBack}>
            Fix them first
          </button>
        </div>
      )}
      {done && (
        <p role="status" className="mt-4 text-sm font-medium">
          ✓ Downloaded. Keep it as your backup: Vera only saves projects in this browser.
        </p>
      )}

      <div
        className={`mt-8 grid gap-6 ${editing ? "xl:grid-cols-[300px_minmax(0,1fr)_340px]" : "xl:grid-cols-[240px_minmax(0,1fr)_340px]"}`}
      >
        {/* Left: outline and look */}
        <div className="space-y-6 xl:sticky xl:top-24 xl:max-h-[calc(100vh-8rem)] xl:self-start xl:overflow-y-auto xl:pb-1">
          {editing === "gallery" ? (
            <GalleryPanel
              draft={draft}
              materials={materials}
              inSections={(study?.sections ?? []).flatMap((x) => x.figures.map((f) => f.material.id)).concat(study?.cover ? [study.cover.material.id] : [])}
              onHidden={(hiddenImages) => update({ hiddenImages })}
              onBack={() => setEditing(null)}
            />
          ) : editing ? (
            <VisualsPanel
              key={editing}
              draft={draft}
              sectionKey={editing}
              label={labelFor(draft, editing)}
              materials={materials}
              look={look}
              onChange={(v) => setVisual(editing, v)}
              onBack={() => setEditing(null)}
            />
          ) : (
            <>
          <div className="card p-4">
            <p className="px-2 text-sm font-semibold">Visuals</p>
            <p className="mt-0.5 px-2 text-xs text-muted">Headlines, your process as steps, and an illustration per section</p>
            <button
              type="button"
              disabled={visualizing !== null}
              onClick={() => {
                setVisualError(null);
                makeVisual();
              }}
              className={`${btnSmallDark} mt-3 w-full gap-1.5 disabled:cursor-wait disabled:bg-line disabled:text-muted`}
            >
              <span aria-hidden>✦</span> {visualizing ? "Working…" : "Make it visual"}
            </button>
            {visualizing && (
              <p className="mt-2 px-1 text-xs text-muted" aria-live="polite">
                {visualizing}
              </p>
            )}
            {visualError && (
              <p role="alert" className="mt-2 rounded-lg bg-accent-soft px-2 py-1.5 text-xs">
                {visualError}
              </p>
            )}
          </div>
          <Outline
            draft={draft}
            onReorder={(order) => {
              // keep removed sections in the saved order too, after the visible ones
              const hidden = allSections(draft).map((x) => x.key).filter((k) => !order.includes(k));
              update({ order: [...order, ...hidden] });
            }}
            onRemove={(key) => update({ hidden: [...(draft.hidden ?? []), key] })}
            onRestore={(key) => update({ hidden: (draft.hidden ?? []).filter((k) => k !== key) })}
            onAdd={addSection}
            onEdit={setEditing}
            hasGallery={(study?.gallery.length ?? 0) > 0 || (draft.hiddenImages ?? []).length > 0}
          />
          <LayoutPicker value={layout} onChange={(key) => update({ layout: key })} />
          <LookPicker value={look.key} onChange={(key) => update({ theme: key })} />
          <CoverPicker
            materials={materials}
            value={draft.cover ?? ""}
            onChange={(cover) => update({ cover })}
          />
            </>
          )}
        </div>

        {/* Middle: live preview */}
        <Preview html={html} focus={editing} />

        {/* Right: AI chat */}
        <Chat
          project={project}
          draft={draft}
          answers={answers}
          materials={materials}
          onDraft={setDraft}
          onAnswers={setAnswers}
        />
      </div>
    </section>
  );
}

function Heading() {
  return (
    <div className="max-w-2xl">
      <Title quiet="make it yours">Share your story</Title>
      <p className="mt-4 text-base leading-relaxed text-muted">
        Drag sections into your order, pick a look, and ask the AI for changes. It only uses what you’ve
        told it.
      </p>
    </div>
  );
}

/* ---------- Outline: drag, move, remove and add sections ---------- */
function Outline({
  draft,
  onReorder,
  onRemove,
  onRestore,
  onAdd,
  onEdit,
  hasGallery,
}: {
  draft: Draft;
  onReorder: (order: string[]) => void;
  onRemove: (key: string) => void;
  onRestore: (key: string) => void;
  onAdd: (label: string, text: string) => Promise<void>;
  onEdit: (key: string) => void;
  hasGallery: boolean;
}) {
  const [local, setOrder] = useState<string[] | null>(null); // order while you're moving things
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [adding, setAdding] = useState(false);
  const visible = visibleSections(draft);
  const keys = visible.map((s) => s.key);
  const order = local && local.length === keys.length && local.every((k) => keys.includes(k)) ? local : keys;
  const removed = allSections(draft).filter((s) => (draft.hidden ?? []).includes(s.key));
  const label = (k: string) => labelFor(draft, k);
  const hasText = (k: string) => (draft.sections[k] ?? []).some((s) => !s.placeholder && s.text.trim());

  function move(key: string, to: number) {
    const next = order.filter((k) => k !== key);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, key);
    setOrder(next);
    return next;
  }

  const iconBtn = `flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-white disabled:opacity-30 ${focusRing}`;

  return (
    <div className="card p-4">
      <p className="px-2 text-sm font-semibold">Sections</p>
      <p className="mt-0.5 px-2 text-xs text-muted">Drag to reorder</p>
      <ol className="mt-3 space-y-1" aria-label="Section order">
        {order.map((key, i) => (
          <li
            key={key}
            draggable
            onDragStart={(e) => {
              setDragging(key);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", key);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragging && dragging !== key) move(dragging, i);
            }}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={() => {
              setDragging(null);
              onReorder(order);
            }}
            className={`group relative flex cursor-grab items-center gap-2 rounded-xl px-2 py-2 transition active:cursor-grabbing ${
              dragging === key ? "bg-accent-soft shadow-sm" : "hover:bg-surface"
            }`}
          >
            <span aria-hidden className="text-muted">
              <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor">
                {[3, 8, 13].map((y) => (
                  <g key={y}>
                    <circle cx="3" cy={y} r="1.4" />
                    <circle cx="9" cy={y} r="1.4" />
                  </g>
                ))}
              </svg>
            </span>
            <span className="w-5 text-xs font-semibold tabular-nums text-muted">{String(i + 1).padStart(2, "0")}</span>
            <span className={`min-w-0 flex-1 truncate text-[15px] ${hasText(key) ? "" : "text-muted"}`}>
              {label(key)}
            </span>
            {!hasText(key) && <span className="text-[11px] text-muted">empty</span>}
            {draft.visuals?.[key]?.illustration && (
              <span aria-label="has illustration" title="Has an illustration" className="h-1.5 w-1.5 rounded-full bg-accent" />
            )}
            <span className="absolute inset-y-1 right-1 flex items-center rounded-lg bg-surface opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                aria-label={`Visuals for ${label(key)}`}
                title="Headline, illustration, steps, screenshots"
                onClick={() => onEdit(key)}
                className={iconBtn}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="M21 15l-5-5L5 21" />
                </svg>
              </button>
              <button
                type="button"
                disabled={i === 0}
                aria-label={`Move ${label(key)} up`}
                onClick={() => {
                  const next = move(key, i - 1);
                  onReorder(next);
                  setAnnounce(`${label(key)} moved to position ${next.indexOf(key) + 1}`);
                }}
                className={iconBtn}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === order.length - 1}
                aria-label={`Move ${label(key)} down`}
                onClick={() => {
                  const next = move(key, i + 1);
                  onReorder(next);
                  setAnnounce(`${label(key)} moved to position ${next.indexOf(key) + 1}`);
                }}
                className={iconBtn}
              >
                ↓
              </button>
              <button
                type="button"
                disabled={order.length === 1}
                aria-label={`Remove ${label(key)}`}
                title="Remove from the case study"
                onClick={() => {
                  onRemove(key);
                  setAnnounce(`${label(key)} removed. You can add it back below.`);
                }}
                className={iconBtn}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          </li>
        ))}
      </ol>

      {hasGallery && (
        <button
          type="button"
          onClick={() => onEdit("gallery")}
          className={`mt-1 flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-[15px] transition hover:bg-surface ${focusRing}`}
        >
          <span aria-hidden className="w-[12px]" />
          <span className="w-5 text-xs font-semibold text-muted">+</span>
          <span className="flex-1">Gallery</span>
          <span className="text-xs text-muted">Edit</span>
        </button>
      )}
      {adding ? (
        <AddSectionForm
          onCancel={() => setAdding(false)}
          onAdd={async (name, text) => {
            await onAdd(name, text);
            setAdding(false);
            setAnnounce(`${name} added at the end.`);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`mt-2 flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-[15px] font-medium transition hover:border-foreground ${focusRing}`}
        >
          <span aria-hidden className="text-lg leading-none">+</span> Add a section
        </button>
      )}

      {removed.length > 0 && (
        <div className="mt-4 border-t border-line px-2 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Removed</p>
          <ul className="mt-2 space-y-1">
            {removed.map((s) => (
              <li key={s.key} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-muted">{s.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    onRestore(s.key);
                    setAnnounce(`${s.label} added back.`);
                  }}
                  className={`shrink-0 rounded font-medium underline underline-offset-4 ${focusRing}`}
                >
                  Add back
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

function AddSectionForm({
  onAdd,
  onCancel,
}: {
  onAdd: (name: string, text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const ideas = ["Research", "Team", "Tools", "Constraints", "Next steps"];
  return (
    <form
      className="mt-2 rounded-2xl border border-line p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || saving) return;
        setSaving(true);
        await onAdd(name.trim(), text);
      }}
    >
      <label htmlFor="new-section" className="text-sm font-medium">
        Section name
      </label>
      <input
        id="new-section"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={40}
        placeholder="e.g. Research"
        className={`mt-1.5 h-10 w-full rounded-xl border border-line px-3 text-[15px] outline-none focus:border-foreground`}
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ideas.map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => setName(i)}
            className={`rounded-full border border-line px-2.5 py-0.5 text-xs transition hover:border-foreground ${focusRing}`}
          >
            {i}
          </button>
        ))}
      </div>
      <label htmlFor="new-section-text" className="mt-3 block text-sm font-medium">
        What should it say? <span className="font-normal text-muted">(optional)</span>
      </label>
      <textarea
        id="new-section-text"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="In your own words. Or leave it empty and ask the AI to fill it."
        className="mt-1.5 w-full resize-y rounded-xl border border-line px-3 py-2 text-[15px] leading-snug outline-none focus:border-foreground"
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="submit" disabled={!name.trim() || saving} className={`${btnSmallDark} w-full whitespace-nowrap px-2 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted`}>
          {saving ? "Adding…" : "Add section"}
        </button>
        <button type="button" onClick={onCancel} className={`${btnGhost} w-full whitespace-nowrap px-2`}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------- Layout: how sections are placed on the page ---------- */
function LayoutPicker({ value, onChange }: { value: string; onChange: (key: "editorial" | "minimal") => void }) {
  return (
    <fieldset className="card p-4">
      <legend className="sr-only">Layout</legend>
      <p className="px-2 text-sm font-semibold" aria-hidden>
        Layout
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {LAYOUTS.map((l) => {
          const on = l.key === value;
          return (
            <button
              key={l.key}
              type="button"
              aria-pressed={on}
              title={l.hint}
              onClick={() => onChange(l.key)}
              className={`rounded-2xl border p-2 text-left transition ${focusRing} ${
                on ? "border-foreground ring-1 ring-foreground" : "border-line hover:border-foreground/40"
              }`}
            >
              <LayoutThumb kind={l.key} />
              <span className="mt-1.5 block px-0.5 text-sm font-medium">{l.label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

// Tiny wireframes of each layout, so the choice is visual
function LayoutThumb({ kind }: { kind: "editorial" | "minimal" }) {
  return (
    <svg viewBox="0 0 80 60" className="block h-auto w-full rounded-xl bg-surface" aria-hidden>
      {kind === "editorial" ? (
        <>
          <rect x="8" y="8" width="34" height="6" rx="1.5" fill="#16181d" />
          <rect x="48" y="9" width="24" height="2" rx="1" fill="#a2a6b2" />
          <rect x="48" y="13" width="18" height="2" rx="1" fill="#a2a6b2" />
          <rect x="8" y="20" width="64" height="14" rx="3" fill="#e3e3de" />
          <rect x="8" y="39" width="18" height="4" rx="1" fill="#16181d" />
          <rect x="34" y="39" width="38" height="2" rx="1" fill="#a2a6b2" />
          <rect x="34" y="43" width="30" height="2" rx="1" fill="#a2a6b2" />
          <rect x="8" y="49" width="64" height="8" rx="3" fill="#16181d" />
        </>
      ) : (
        <>
          <rect x="8" y="8" width="44" height="7" rx="1.5" fill="#16181d" />
          <rect x="8" y="17" width="30" height="7" rx="1.5" fill="#16181d" />
          <rect x="8" y="28" width="64" height="14" rx="3" fill="#e3e3de" />
          <rect x="22" y="46" width="22" height="4" rx="1" fill="#16181d" />
          <rect x="22" y="52" width="36" height="2" rx="1" fill="#a2a6b2" />
          <rect x="22" y="55.5" width="30" height="2" rx="1" fill="#a2a6b2" />
        </>
      )}
    </svg>
  );
}

/* ---------- Cover image ---------- */
function CoverPicker({
  materials,
  value,
  onChange,
}: {
  materials: Material[];
  value: string;
  onChange: (cover: string) => void;
}) {
  const images = materials.filter((m) => m.type === "image");
  if (images.length === 0) return null;
  return (
    <div className="card p-4">
      <label htmlFor="cover" className="px-2 text-sm font-semibold">
        Cover image
      </label>
      <select
        id="cover"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-2 h-10 w-full rounded-xl border border-line bg-white px-3 text-[15px] ${focusRing}`}
      >
        <option value="">Automatic</option>
        {images.map((m) => (
          <option key={m.id} value={m.id}>
            {m.caption || m.name}
          </option>
        ))}
        <option value="none">No cover</option>
      </select>
    </div>
  );
}

/* ---------- Look: one consistent style for the whole case study ---------- */
function LookPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  return (
    <fieldset className="card p-4">
      <legend className="sr-only">Look</legend>
      <p className="px-2 text-sm font-semibold" aria-hidden>
        Look
      </p>
      <p className="mt-0.5 px-2 text-xs text-muted">Screenshots get matching frames</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {THEMES.map((t) => {
          const on = t.key === value;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(t.key)}
              className={`rounded-2xl border p-2 text-left transition ${focusRing} ${
                on ? "border-foreground ring-1 ring-foreground" : "border-line hover:border-foreground/40"
              }`}
            >
              <span
                aria-hidden
                className="flex h-12 items-end gap-1 rounded-xl p-2"
                style={{ background: `linear-gradient(135deg, ${t.stage[0]}, ${t.stage[1]})` }}
              >
                <span className="h-5 w-3 rounded-[4px]" style={{ background: t.frame }} />
                <span className="h-3.5 flex-1 rounded-[4px]" style={{ background: t.bg, border: `1px solid ${t.line}` }} />
              </span>
              <span className="mt-1.5 block px-0.5 text-sm font-medium">{t.label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ---------- Live preview (keeps its scroll position when the page updates) ---------- */
function Preview({ html, focus }: { html: string; focus: string | null }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const scroll = useRef(0);

  // Jump to the section whose visuals are open
  useEffect(() => {
    if (!focus) return;
    const doc = frame.current?.contentDocument;
    doc?.getElementById(`s-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focus]);

  useEffect(() => {
    const win = frame.current?.contentWindow;
    if (win) scroll.current = win.scrollY;
  }, [html]);

  return (
    <div className="flex min-w-0 flex-col overflow-hidden card bg-surface xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)]">
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-line bg-white px-4" aria-hidden>
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="ml-3 text-xs text-muted">Live preview</span>
      </div>
      <iframe
        ref={frame}
        title="Case study preview"
        srcDoc={html}
        className="block h-[80vh] w-full flex-1 bg-white xl:h-auto"
        onLoad={(e) => e.currentTarget.contentWindow?.scrollTo(0, scroll.current)}
      />
    </div>
  );
}

/* ---------- AI chat: ask for changes, it edits the case study ---------- */
function Chat({
  project,
  draft,
  answers,
  materials,
  onDraft,
  onAnswers,
}: {
  project: Project;
  draft: Draft;
  answers: Answer[];
  materials: Material[];
  onDraft: (d: Draft) => void;
  onAnswers: (a: Answer[]) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    const history: ChatTurn[] = messages.map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    const before = draft;
    try {
      const data: EditResult = await post("/api/edit", {
        project: { name: project.name, role: project.role, timeframe: project.timeframe },
        order: sectionOrder(draft),
        labels: labelsOf(draft),
        sections: draft.sections,
        flags: draft.flags,
        sources: toPayload(answers, materials),
        history,
        message,
      });

      // Facts the designer stated in the chat become evidence
      let allAnswers = answers;
      const factRef = new Map<string, SourceRef>();
      for (const f of data.facts) {
        const a = await addAnswer({
          projectId: project.id,
          question: "Told in the AI chat",
          section: f.section,
          materialId: null,
          options: [],
          fromDraft: true,
        });
        const saved = (await saveAnswer(a.id, { text: f.text, status: "answered" })) ?? a;
        allAnswers = [...allAnswers, saved];
        factRef.set(`fact:${f.alias}`, `answer:${saved.id}`);
      }
      if (data.facts.length) onAnswers(allAnswers);

      // Apply the edits section by section
      const sections = { ...draft.sections };
      const changed = new Set<string>();
      for (const e of data.edits) {
        const refs = e.sources
          .map((r) => (r.startsWith("fact:") ? factRef.get(r) : (r as SourceRef)))
          .filter((r): r is SourceRef => Boolean(r));
        let list = (sections[e.section] ?? []).filter((s) => !s.placeholder);
        if (e.action === "remove") list = list.filter((s) => s.id !== e.sentenceId);
        else if (e.action === "replace")
          list = list.map((s) => (s.id === e.sentenceId ? { ...s, text: e.text, sources: refs } : s));
        else list = [...list, { id: crypto.randomUUID(), text: e.text, sources: refs }];
        sections[e.section] = list;
        changed.add(e.section);
      }

      let next = draft;
      if (changed.size) {
        for (const k of changed) if (sections[k].length === 0) sections[k] = [placeholder(labelFor(draft, k))];
        const partial = Object.fromEntries([...changed].map((k) => [k, sections[k]]));
        const check = await post("/api/check", {
          sections: partial,
          sources: toPayload(allAnswers, materials),
          labels: labelsOf(draft),
        });
        next = await saveDraft({ ...draft, sections, flags: mergeFlags(draft.flags, [...changed], check.flags) });
        onDraft(next);
      }
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: data.reply,
          changed: [...changed].map((k) => labelFor(draft, k)),
          undo: changed.size ? before : undefined,
        },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: e instanceof Error ? e.message : "Something went wrong.", error: true },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function undo(index: number) {
    const snapshot = messages[index].undo;
    if (!snapshot) return;
    onDraft(await saveDraft({ ...snapshot, order: draft.order, theme: draft.theme }));
    setMessages((m) => m.map((x, i) => (i === index ? { ...x, undo: undefined, changed: [], text: x.text + " (undone)" } : x)));
  }

  return (
    <aside
      aria-label="AI chat"
      className="flex flex-col card xl:sticky xl:top-24 xl:h-[calc(100vh-8rem)] xl:self-start"
    >
      <div className="border-b border-line px-5 py-4">
        <p className="text-base font-semibold">Ask the AI</p>
        <p className="mt-0.5 text-sm text-muted">It rewrites from your own material, never invents.</p>
      </div>

      <div ref={list} className="min-h-64 flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-muted">Try one of these, or type your own:</p>
            <div className="mt-3 flex flex-col items-start gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className={`rounded-2xl border border-line px-3.5 py-2 text-left text-sm transition hover:border-foreground ${focusRing}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className="ml-8 rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-[15px] leading-relaxed text-white">
              {m.text}
            </p>
          ) : (
            <div key={i} className={`mr-4 rounded-2xl rounded-bl-md px-4 py-2.5 ${m.error ? "bg-accent-soft" : "bg-surface"}`}>
              <p className="text-[15px] leading-relaxed">{m.text}</p>
              {m.changed && m.changed.length > 0 && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>Changed: {m.changed.join(", ")} · re-checked</span>
                  {m.undo && (
                    <button
                      type="button"
                      onClick={() => undo(i)}
                      className={`rounded font-medium text-foreground underline underline-offset-4 ${focusRing}`}
                    >
                      Undo
                    </button>
                  )}
                </p>
              )}
            </div>
          ),
        )}
        {busy && <p className="mr-4 w-fit rounded-2xl bg-surface px-4 py-2.5 text-[15px] text-muted">Working on it…</p>}
      </div>

      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Message the AI
        </label>
        <div className="flex items-end gap-2 rounded-2xl border border-line p-1.5 focus-within:border-foreground">
          <textarea
            id="chat-input"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder="e.g. Add that we tested with 6 classmates"
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-snug outline-none placeholder:text-muted/70"
          />
          <button
            type="submit"
            disabled={!input.trim() || busy}
            aria-label="Send"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-foreground text-white transition hover:bg-black disabled:bg-line disabled:text-muted ${focusRing}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        </div>
      </form>
    </aside>
  );
}

/* ---------- Helpers ---------- */
async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

/** Fresh flags for the changed sections; flags that didn't come back count as fixed. */
function mergeFlags(old: Flag[], changed: string[], fresh: Flag[]): Flag[] {
  const same = (a: Flag, b: Flag) => a.sentenceId === b.sentenceId && a.kind === b.kind;
  const fixed = old
    .filter((f) => changed.includes(f.section) && !fresh.some((n) => same(n, f)))
    .map((f) => ({ ...f, status: "fixed" as const }));
  return [...old.filter((f) => !changed.includes(f.section)), ...fixed, ...fresh];
}

function placeholder(name: string): Sentence {
  return {
    id: crypto.randomUUID(),
    text: `[Add something about ${name.toLowerCase()}]`,
    sources: [],
    placeholder: true,
  };
}

function emptyFlag(key: string, name: string): Flag {
  return {
    id: crypto.randomUUID(),
    section: key,
    sentenceId: null,
    kind: "empty",
    claim: name,
    reason: `${name} is empty.`,
    suggestion: "Write it yourself, or ask the AI to fill it from your answers.",
    rewrite: "",
    status: "open",
  };
}

function toPayload(answers: Answer[], materials: Material[]): SourcePayload {
  return {
    answers: answers.map((a) => ({
      id: a.id,
      question: a.question,
      section: a.section,
      text: a.text,
      skipped: a.status === "skipped",
      materialId: a.materialId,
      phase: a.phase,
    })),
    materials: materials.map(({ id, type, name, caption, text }) => ({ id, type, name, caption, text })),
  };
}
