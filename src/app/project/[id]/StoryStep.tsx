"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Title from "@/components/Title";
import StoryPage, { type Picture } from "@/components/story/StoryPage";
import { btnGhost, btnPrimary, focusRing } from "@/components/ui";
import { getAnalysis, getStory, listMaterials, saveStory } from "@/lib/db";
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
  const running = useRef(false);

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
      setPictures(map);
      setStory(s ?? null);
      if (!s && a) write(a);
    });
    return () => {
      urls.forEach(URL.revokeObjectURL);
      urls = [];
    };
  }, [project.id, write]);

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
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm">
            <input type="checkbox" checked={sources} onChange={(e) => setSources(e.target.checked)} className="accent-foreground" />
            Sources
          </label>
          <button type="button" className={btnGhost} onClick={() => analysis && write(analysis, story.theme)} disabled={!analysis}>
            Rewrite
          </button>
        </div>
      </div>

      {/* The page */}
      <div className="mt-6 overflow-hidden rounded-[28px] border border-line shadow-lift">
        <StoryPage story={story} theme={look} pictures={pictures} showSources={sources} inApp />
      </div>
    </section>
  );
}
