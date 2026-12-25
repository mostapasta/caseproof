"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import Title from "@/components/Title";
import { btnGhost, btnPrimary, btnSmallDark, focusRing } from "@/components/ui";
import { deleteProject, getStory, listProjects } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { recruiterCheck } from "@/lib/recruiter";
import type { Story } from "@/lib/story";
import { FONTS, fontsUrl, styleOf } from "@/lib/style";
import type { Project } from "@/lib/types";

type Item = { project: Project; story?: Story };

export default function Home() {
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    listProjects().then(async (projects) => setItems(await Promise.all(projects.map(async (project) => ({ project, story: await getStory(project.id) })))));
  }, []);

  async function remove(id: string) {
    await deleteProject(id);
    setItems((list) => (list ?? []).filter((i) => i.project.id !== id));
  }

  return (
    <>
      <AppHeader>
        {items && items.length > 0 && (
          <Link href="/new" className={btnPrimary}>
            New case study
          </Link>
        )}
      </AppHeader>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
        {items === null ? null : items.length === 0 ? (
          <Welcome />
        ) : (
          <>
            <Title quiet="pick up where you left off">Your stories</Title>
            <p className="mt-4 text-base text-muted">Saved in this browser only. Use Share on a case study to keep a copy.</p>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((i) => (
                <StoryCard key={i.project.id} item={i} onDelete={() => remove(i.project.id)} />
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}

/* ---------- First visit ---------- */

function Welcome() {
  return (
    <section className="mx-auto max-w-3xl pt-4 text-center">
      <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] text-muted shadow-soft">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
        Case studies for UX designers
      </p>
      <h1 className="display mt-7 text-[56px] sm:text-[76px]">
        Your design story,
        <span className="block text-quiet">told true.</span>
      </h1>
      <p className="mx-auto mt-7 max-w-xl text-lg leading-relaxed text-muted">
        Drop your screens, reports, links and notes. Vera reads all of it and writes a beautiful case study
        you can edit on the page, with every line backed by your own work.
      </p>
      <Link href="/new" className={`${btnPrimary} mt-9`}>
        Make your first case study
        <span aria-hidden>→</span>
      </Link>

      <ol className="mx-auto mt-20 grid max-w-3xl gap-4 text-left sm:grid-cols-3">
        {[
          ["01", "Drop your work", "Screens, PDFs, links and a few notes.", "M12 16V4M6 10l6-6 6 6M4 20h16"],
          ["02", "Vera reads it", "Facts, numbers, personas and your process, each with its source.", "M4 6h16M4 12h10M4 18h7"],
          ["03", "Edit, design, share", "Change anything on the page, pick a design, download it.", "M5 12l4 4 10-10"],
        ].map(([n, title, text, icon]) => (
          <li key={n} className="card p-6">
            <div className="flex items-start justify-between">
              <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
              </span>
              <span className="display text-[34px] text-line">{n}</span>
            </div>
            <h2 className="mt-6 text-[17px]">{title}</h2>
            <p className="mt-1.5 text-[15px] leading-snug text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- One saved case study ---------- */

function StoryCard({ item, onDelete }: { item: Item; onDelete: () => void }) {
  const { project, story } = item;
  const [confirming, setConfirming] = useState(false);
  const design = styleOf(story ?? {});
  const c = design.colors;
  const check = story ? recruiterCheck(story) : null;
  const meta = [project.role, project.timeframe].filter(Boolean).join(" · ");

  return (
    <li className="group relative min-w-0">
      <Link
        href={`/project/${project.id}`}
        className={`flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-soft transition hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-[0_18px_40px_-24px_rgba(22,24,29,0.4)] ${focusRing}`}
      >
        <style>{`@import url("${fontsUrl(design)}");`}</style>
        {/* A small cover in the case study's own design */}
        <div aria-hidden className="flex h-40 flex-col justify-end p-5" style={{ background: c.bg, color: c.fg }}>
          <p
            className="truncate leading-none"
            style={{
              fontFamily: FONTS[design.display].css,
              fontWeight: design.weight,
              fontSize: 34 * design.scale,
              letterSpacing: `${design.tracking}em`,
              textTransform: design.uppercase ? "uppercase" : "none",
            }}
          >
            {story?.title || project.name}
          </p>
          <p className="mt-2 line-clamp-1 text-[13px]" style={{ color: c.muted }}>
            {story?.tagline?.text || "Vera hasn’t written this one yet"}
          </p>
          <span className="mt-3 block h-1 w-8 rounded-full" style={{ background: c.accent }} />
        </div>
        <div className="flex-1 border-t border-line px-5 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-[17px] font-semibold">{project.name}</p>
            <span className="shrink-0 text-[13px] text-muted">{timeAgo(project.updatedAt)}</span>
          </div>
          {meta && <p className="mt-0.5 truncate text-sm text-muted">{meta}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            {story ? (
              <>
                <span className="rounded-full bg-surface px-2.5 py-1">{design.name}</span>
                {check && (
                  <span className="rounded-full bg-surface px-2.5 py-1">
                    Recruiter check <span className="font-semibold">{check.score}</span>
                  </span>
                )}
              </>
            ) : (
              <span className="rounded-full bg-accent-soft px-2.5 py-1">Not written yet</span>
            )}
          </div>
        </div>
      </Link>

      {confirming ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-3xl bg-white/95 p-6 text-center backdrop-blur-sm">
          <p className="text-base">
            Delete <span className="font-semibold">{project.name}</span>? This can’t be undone.
          </p>
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => setConfirming(false)} autoFocus>
              Cancel
            </button>
            <button type="button" className={btnSmallDark} onClick={onDelete}>
              Delete
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`${btnGhost} absolute right-3 top-3 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
          onClick={() => setConfirming(true)}
          aria-label={`Delete ${project.name}`}
        >
          Delete
        </button>
      )}
    </li>
  );
}
