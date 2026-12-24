"use client";

import Title from "@/components/Title";
import Link from "next/link";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnGhost, btnPrimary, btnSmallDark, focusRing } from "@/components/ui";
import { deleteProject, listProjects } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { STEPS, type Project } from "@/lib/types";
import { structureOf } from "@/lib/sections";

export default function ProjectsHome() {
  const [projects, setProjects] = useState<Project[] | null>(null);

  useEffect(() => {
    listProjects().then(setProjects);
  }, []);

  async function remove(id: string) {
    await deleteProject(id);
    setProjects((list) => (list ?? []).filter((p) => p.id !== id));
  }

  return (
    <>
      <AppHeader>
        {projects && projects.length > 0 && (
          <Link href="/new" className={btnPrimary}>
            New story
          </Link>
        )}
      </AppHeader>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
        {projects === null ? null : projects.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <Title quiet="pick up where you left off">Your stories</Title>
            <p className="mt-4 text-base text-muted">
              Saved in this browser only. Export a case study to keep a copy.
            </p>
            <ul className="mt-10 space-y-3">
              {projects.map((p) => (
                <ProjectRow key={p.id} project={p} onDelete={() => remove(p.id)} />
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}

function EmptyState() {
  return (
    <section className="mx-auto max-w-3xl pt-4 text-center">
      <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] text-muted shadow-soft">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
        UX storytelling for designers
      </p>
      <h1 className="display mt-7 text-[56px] sm:text-[76px]">
        Your design story,
        <span className="block text-quiet">told true.</span>
      </h1>
      <p className="mx-auto mt-7 max-w-xl text-lg leading-relaxed text-muted">
        Vera interviews you about how you really did the work: where you started, what was hard, what
        you decided and how it ended. Then it shapes your story into a case study that sounds like you,
        with every line backed by your own work.
      </p>
      <Link href="/new" className={`${btnPrimary} mt-9`}>
        Tell your first story
        <span aria-hidden>→</span>
      </Link>

      {/* What you get: an honest draft that becomes a finished case study */}
      <figure
        className="relative mx-auto mt-20 grid max-w-2xl gap-4 text-left sm:block sm:h-[380px]"
        aria-label="Example: a draft with sources becomes a finished case study"
      >
        {/* finished case study (editorial layout) */}
        <div className="card overflow-hidden bg-[#fbf8f3] p-5 shadow-lift sm:absolute sm:right-0 sm:top-0 sm:w-[60%] sm:rotate-[1.5deg]">
          <div className="flex justify-between text-[10px] uppercase tracking-[0.12em] text-muted">
            <span>Case study</span>
            <span>Oct – Dec 2026</span>
          </div>
          <p className="mt-4 font-serif text-[30px] leading-none tracking-tight text-[#2a2420]">Booking app redesign</p>
          <div className="mt-4 flex h-36 items-center justify-center gap-3 rounded-2xl bg-gradient-to-br from-[#f1e7d8] to-[#e6d6bf]">
            {[0, 1].map((i) => (
              <div key={i} className={`h-28 w-14 rounded-[14px] bg-[#2a2420] p-[3px] shadow-lg ${i ? "translate-y-3" : ""}`}>
                <div className="flex h-full flex-col gap-1 rounded-[11px] bg-white p-1.5">
                  <div className="h-6 rounded-md bg-[#f08a4b]" />
                  <div className="h-2 rounded bg-[#fde7d6]" />
                  <div className="h-2 rounded bg-[#fde7d6]" />
                  <div className="mt-auto h-2.5 rounded-full bg-[#2a2420]" />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-[1fr_1.4fr] gap-3">
            <p className="font-serif text-lg leading-none text-[#2a2420]">Problem</p>
            <div className="space-y-1.5 pt-1">
              <div className="h-1.5 rounded bg-[#d8cfc3]" />
              <div className="h-1.5 w-4/5 rounded bg-[#d8cfc3]" />
            </div>
          </div>
        </div>

        {/* the draft, with sources and a flag */}
        <div className="card p-5 shadow-lift sm:absolute sm:bottom-0 sm:left-0 sm:w-[58%] sm:-rotate-[1deg]">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your draft · Process</p>
          <p className="mt-3 text-[15px] leading-relaxed">
            I tested the new booking flow with five classmates.
            <Chip>Q3</Chip>
            <Chip>M2</Chip>
          </p>
          <div className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-[15px] leading-relaxed">
            Task success went up 40%.
            <span className="ml-2 inline-flex h-6 items-center rounded-full bg-accent px-2 align-middle text-xs font-medium">
              No source
            </span>
          </div>
        </div>
        <figcaption className="text-center text-sm text-muted sm:hidden">
          Every sentence links to your own material. Claims without proof are flagged, never invented.
        </figcaption>
      </figure>
      <p className="mx-auto mt-6 hidden max-w-md text-sm text-muted sm:block">
        Every line links back to your own material. What you can’t show is flagged, never invented. Then
        your story becomes a case study worth showing.
      </p>

      <ol className="mx-auto mt-20 grid max-w-3xl gap-4 text-left sm:grid-cols-3">
        {[
          ["01", "Gather", "The screenshots and notes behind your work.", "M12 16V4M6 10l6-6 6 6M4 20h16"],
          ["02", "Tell", "Vera asks, you tell the story, one question at a time.", "M4 5h16v11H9l-5 4z"],
          ["03", "Shape & share", "Check every line, make it visual, share it.", "M5 12l4 4 10-10"],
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

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 inline-flex h-6 items-center rounded-full border border-line px-2 align-middle text-xs font-medium">
      {children}
    </span>
  );
}

function ProjectRow({ project, onDelete }: { project: Project; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const next = STEPS.find((s) => s.key === project.step)?.label ?? "";

  if (confirming) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent-soft px-5 py-5">
        <p className="text-base">
          Delete <span className="font-semibold">{project.name}</span>? This can’t be undone.
        </p>
        <div className="flex gap-2">
          <button className={btnGhost} onClick={() => setConfirming(false)} autoFocus>
            Cancel
          </button>
          <button
            className={btnSmallDark}
            onClick={onDelete}
          >
            Delete project
          </button>
        </div>
      </li>
    );
  }

  const index = STEPS.findIndex((s) => s.key === project.step);
  return (
    <li className="group relative">
      <Link
        href={`/project/${project.id}`}
        className={`flex items-center justify-between gap-6 rounded-2xl border border-line bg-white px-5 py-5 pr-28 shadow-soft transition hover:border-foreground/30 hover:shadow-[0_12px_32px_-20px_rgba(22,24,29,0.35)] ${focusRing}`}
      >
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{project.name}</p>
          <p className="mt-1 truncate text-[15px] text-muted">
            {project.role} · {project.timeframe} · {structureOf(project.structure).label}
          </p>
        </div>
        <div className="hidden shrink-0 sm:block">
          <div className="flex gap-1" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s.key}
                className={`h-1.5 w-8 rounded-full ${i < index ? "bg-foreground" : i === index ? "bg-accent" : "bg-line"}`}
              />
            ))}
          </div>
          <p className="mt-2 text-sm">
            <span className="font-medium">Next: {next}</span>
            <span className="text-muted"> · {timeAgo(project.updatedAt)}</span>
          </p>
        </div>
      </Link>
      <button
        className={`${btnGhost} absolute right-4 top-1/2 -translate-y-1/2 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`}
        onClick={() => setConfirming(true)}
        aria-label={`Delete ${project.name}`}
      >
        Delete
      </button>
    </li>
  );
}
