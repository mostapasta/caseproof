"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Title from "@/components/Title";
import StoryPage, { type Picture, type StoryEditor } from "@/components/story/StoryPage";
import { btnGhost, btnPrimary, focusRing } from "@/components/ui";
import { addMaterial, getAnalysis, getStory, listMaterials, saveStory } from "@/lib/db";
import * as edits from "@/lib/storyEdits";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/types";
import { completeFacts, type Analysis } from "@/lib/analysis";
import { buildStory, type Story } from "@/lib/story";
import { THEMES, theme as getTheme } from "@/lib/themes";
import type { Project } from "@/lib/types";

// The case study page: Vera writes the story from what it found, then shows the finished page.
export default function StoryStep({ project, onBack }: { project: Project; onBack: () => void }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [story, setStory] = useState<Story | null | undefined>(undefined);
  const [pictures, setPictures] = useState<Map<string, Picture>>(new Map());
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState(true);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [picking, setPicking] = useState<{ target: { section: string; alias: string | null }; at: DOMRect } | null>(null);
  const [undo, setUndo] = useState<Story[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const running = useRef(false);
  const current = useRef<Story | null>(null);
  useEffect(() => {
    current.current = story ?? null;
  }, [story]);

  const write = useCallback(
    async (found: Analysis, themeKey?: string) => {
      if (running.current) return;
      const a = { ...found, facts: completeFacts(found) }; // every fact the readers found, even ones the analyst merged away
      running.current = true;
      setWriting(true);
      setError(null);
      try {
        const res = await fetch("/api/story", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ analysis: a, project: { name: project.name, role: project.role, timeframe: project.timeframe } }),
          signal: AbortSignal.timeout(240_000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Vera couldn’t write the story.");
        setStory(await saveStory(buildStory(project, a, data.plan, themeKey)));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setWriting(false);
        running.current = false;
      }
    },
    [project],
  );

  useEffect(() => {
    let urls: string[] = [];
    Promise.all([getAnalysis(project.id), getStory(project.id), listMaterials(project.id)]).then(async ([a, s, materials]) => {
      setAnalysis(a ?? null);
      // Each screen, by its alias, with its real size (the size decides its frame: phone, window or card)
      const map = new Map<string, Picture>();
      for (const item of a?.items ?? []) {
        const m = materials.find((x) => x.id === item.id);
        if (m?.type !== "image" || !m.file) continue;
        const src = URL.createObjectURL(m.file);
        urls.push(src);
        const size = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => resolve({ w: 1, h: 2 });
          img.src = src;
        });
        map.set(item.alias, { src, width: size.w, height: size.h, name: m.name });
      }
      // Screens added on the page
      for (const x of s?.extras ?? []) {
        const m = materials.find((y) => y.id === x.id);
        if (!m?.file) continue;
        const pic = await pictureOf(m.file, m.name);
        urls.push(pic.src);
        map.set(x.alias, pic);
      }
      setPictures(map);
      setStory(s ?? null);
      if (!s && a) write(a);
    });
    return () => {
      urls.forEach(URL.revokeObjectURL);
      urls = [];
    };
  }, [project.id, write]);

  /* ---------- Editing ---------- */

  // Every change is saved at once, and the version before it can be brought back with Undo
  const change = (fn: (s: Story) => Story, message?: string) => {
    const before = current.current;
    if (!before) return;
    const next = fn(before);
    if (next === before || JSON.stringify(next) === JSON.stringify(before)) return;
    current.current = next;
    setUndo((u) => [...u.slice(-30), before]);
    setStory(next);
    saveStory(next);
    if (message) {
      setToast(message);
      window.setTimeout(() => setToast((t) => (t === message ? null : t)), 5000);
    }
  };

  const stepBack = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo((u) => u.slice(0, -1));
    current.current = last;
    setStory(last);
    saveStory(last);
    setToast(null);
  };

  const editor: StoryEditor = {
    text: (path, value) => change((s) => edits.editText(s, path, value)),
    remove: (path) => change((s) => edits.removeItem(s, path), "Removed."),
    addLine: (section) => {
      const lineId = Math.random().toString(36).slice(2, 10);
      flushSync(() => change((s) => edits.addLine(s, section, lineId)));
      const all = document.querySelectorAll<HTMLElement>(`#s-${section} :is(.vs-body, .vs-statement) .vs-edit`);
      all[all.length - 1]?.focus();
    },
    section: (id, action) => {
      const label = current.current?.sections.find((x) => x.id === id)?.label ?? "Section";
      if (action === "up" || action === "down") change((s) => edits.moveSection(s, id, action === "up" ? -1 : 1));
      else if (action === "hide") change((s) => edits.setHidden(s, id, true), `${label} is hidden. It stays here for you, but not on the page.`);
      else if (action === "show") change((s) => edits.setHidden(s, id, false));
      else change((s) => edits.deleteSection(s, id), `${label} deleted.`);
    },
    addSection: (after) => {
      const id = Math.random().toString(36).slice(2, 10);
      flushSync(() => change((s) => edits.addSection(s, after, id)));
      const h = document.querySelector<HTMLElement>(`#s-${id} h2`);
      h?.scrollIntoView({ behavior: "smooth", block: "center" });
      h?.focus();
    },
    picture: (target, at) => setPicking({ target, at }),
  };

  // Cmd/Ctrl + Z outside a text you're typing in: undo the last change
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.isContentEditable || ["INPUT", "TEXTAREA"].includes((e.target as HTMLElement | null)?.tagName ?? "");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        stepBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function upload(file: File) {
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setToast("Use a PNG or JPG up to 5 MB.");
      return;
    }
    const m = await addMaterial({ projectId: project.id, type: "image", name: file.name.replace(/\.[^.]+$/, ""), caption: "", file });
    const pic = await pictureOf(file, m.name);
    const alias = `U${(current.current?.extras?.length ?? 0) + 1}`;
    setPictures((map) => new Map(map).set(alias, pic));
    const target = picking!.target;
    change((s) => edits.setScreen({ ...s, extras: [...(s.extras ?? []), { alias, id: m.id }] }, target, alias));
    setPicking(null);
  }

  if (story === undefined) return null;

  if (!story || writing) {
    return (
      <section className="mx-auto max-w-2xl" aria-live="polite">
        <Title quiet="from your own work.">Writing your story,</Title>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Vera turns what it found into a story recruiters want to read, and designs the page around your screens.
          Every sentence stays tied to where it came from.
        </p>
        <div className="card mt-10 p-6 sm:p-8">
          {error ? (
            <>
              <p className="text-lg font-medium">The story couldn’t be written</p>
              <p className="mt-2 text-base text-muted">{error}</p>
              <div className="mt-6 flex gap-3">
                <button type="button" className={btnPrimary} onClick={() => analysis && write(analysis)}>
                  Try again
                </button>
                <button type="button" className={btnGhost} onClick={onBack}>
                  Back to findings
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-brand" />
                <p className="text-[15px]">Writing the story and designing the page…</p>
              </div>
              <div className="mt-8 space-y-3" aria-hidden>
                <div className="h-10 w-2/3 animate-pulse rounded-xl bg-surface" />
                <div className="h-4 w-11/12 animate-pulse rounded-full bg-surface" />
                <div className="h-4 w-4/5 animate-pulse rounded-full bg-surface" />
                <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  const look = getTheme(story.theme);
  const gaps = story.sections.filter((s) => s.kind === "gap").length;

  return (
    <section>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnGhost} onClick={onBack}>
            ← What Vera found
          </button>
          {gaps > 0 && (
            <span className="inline-flex h-9 items-center gap-2 rounded-full bg-accent-soft px-4 text-sm">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden /> {gaps} {gaps === 1 ? "part" : "parts"} missing
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-full border border-line bg-white p-1" role="radiogroup" aria-label="Mode">
            {(["edit", "preview"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`h-7 rounded-full px-3.5 text-sm font-medium transition ${focusRing} ${mode === m ? "bg-foreground text-white" : "text-muted hover:text-foreground"}`}
              >
                {m === "edit" ? "Edit" : "Preview"}
              </button>
            ))}
          </div>
          <button type="button" className={btnGhost} onClick={stepBack} disabled={!undo.length} title="Undo (⌘Z)">
            ↶ Undo
          </button>
          <div className="flex items-center gap-1 rounded-full border border-line bg-white p-1" role="radiogroup" aria-label="Look">
            {THEMES.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={look.key === t.key}
                title={t.label}
                onClick={async () => setStory(await saveStory({ ...story, theme: t.key }))}
                className={`flex h-7 w-7 items-center justify-center rounded-full ${focusRing} ${look.key === t.key ? "ring-2 ring-foreground" : ""}`}
              >
                <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${t.bg} 50%, ${t.palette[1]} 50%)` }} />
                <span className="sr-only">{t.label}</span>
              </button>
            ))}
          </div>
          {mode === "edit" && (
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm">
              <input type="checkbox" checked={sources} onChange={(e) => setSources(e.target.checked)} className="accent-foreground" />
              Sources
            </label>
          )}
          <button type="button" className={btnGhost} onClick={() => analysis && write(analysis, story.theme)} disabled={!analysis}>
            Rewrite
          </button>
        </div>
      </div>

      {mode === "edit" && (
        <p className="mt-4 text-sm text-muted">
          Click any text to change it, click a screen to swap it, and hover a section to move, hide or delete it.
        </p>
      )}

      {/* The page */}
      <div className="mt-4 overflow-hidden rounded-[28px] border border-line shadow-lift">
        <StoryPage
          story={story}
          theme={look}
          pictures={pictures}
          showSources={mode === "edit" && sources}
          inApp={mode === "edit"}
          editor={mode === "edit" ? editor : undefined}
        />
      </div>

      {picking && (
        <ScreenPicker
          at={picking.at}
          target={picking.target}
          pictures={pictures}
          onPick={(alias) => {
            change((s) => edits.setScreen(s, picking.target, alias));
            setPicking(null);
          }}
          onCover={
            picking.target.section !== "cover" && picking.target.alias
              ? () => {
                  const a = picking.target.alias!;
                  change((s) => ({ ...s, cover: [a, ...s.cover.filter((x) => x !== a)].slice(0, 3) }), "Moved to the top of the page.");
                  setPicking(null);
                }
              : undefined
          }
          onRemove={
            picking.target.alias
              ? () => {
                  change((s) => edits.setScreen(s, picking.target, null), "Screen removed.");
                  setPicking(null);
                }
              : undefined
          }
          onUpload={upload}
          onClose={() => setPicking(null)}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-foreground py-2.5 pl-5 pr-2.5 text-sm text-white shadow-lift">
          {toast}
          {undo.length > 0 && (
            <button type="button" onClick={stepBack} className={`h-8 rounded-full bg-white/15 px-3.5 font-medium hover:bg-white/25 ${focusRing}`}>
              Undo
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- Choose a screen: swap, add, upload, make cover, remove ---------- */
function ScreenPicker({
  at,
  target,
  pictures,
  onPick,
  onCover,
  onRemove,
  onUpload,
  onClose,
}: {
  at: DOMRect;
  target: { section: string; alias: string | null };
  pictures: Map<string, Picture>;
  onPick: (alias: string) => void;
  onCover?: () => void;
  onRemove?: () => void;
  onUpload: (file: File) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [onClose]);

  // Next to what was clicked, kept inside the window
  const width = 340;
  const left = Math.min(Math.max(12, at.left + at.width / 2 - width / 2), window.innerWidth - width - 12);
  const below = at.bottom + 12 + 420 < window.innerHeight;
  const top = below ? Math.max(12, Math.min(at.top + at.height / 2, window.innerHeight - 440)) : Math.max(12, window.innerHeight - 440);

  return (
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-label={target.alias ? "Change screen" : "Add a screen"}
      className="fixed z-50 rounded-3xl border border-line bg-white p-4 shadow-lift outline-none"
      style={{ left, top, width }}
    >
      <p className="px-1 text-[15px] font-semibold">{target.alias ? "Change this screen" : "Add a screen"}</p>
      <p className="mt-0.5 px-1 text-xs text-muted">Pick one of your screens, or upload a new one.</p>
      <div className="mt-3 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto p-1">
        {[...pictures.entries()].map(([alias, p]) => (
          <button
            key={alias}
            type="button"
            onClick={() => onPick(alias)}
            title={p.name}
            className={`aspect-[3/4] overflow-hidden rounded-xl border bg-surface transition hover:border-foreground ${focusRing} ${alias === target.alias ? "border-foreground ring-1 ring-foreground" : "border-line"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.name} className="h-full w-full object-cover object-top" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => file.current?.click()}
          className={`flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-muted transition hover:border-foreground hover:text-foreground ${focusRing}`}
        >
          <span aria-hidden className="text-lg leading-none">+</span>
          Upload
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
      {(onCover || onRemove) && (
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          {onCover && (
            <button type="button" className={btnGhost} onClick={onCover}>
              Use at the top
            </button>
          )}
          {onRemove && (
            <button type="button" className={`${btnGhost} text-[#c2410c]`} onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A screen as a picture with its real size (the size decides its frame) */
function pictureOf(file: Blob, name: string): Promise<Picture> {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src, width: img.naturalWidth, height: img.naturalHeight, name });
    img.onerror = () => resolve({ src, width: 1, height: 2, name });
    img.src = src;
  });
}
