"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnGhost, btnPrimary, btnSmallDark, focusRing } from "@/components/ui";
import { deleteProject, listProjects } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { STEPS, type Project } from "@/lib/types";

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
            New project
          </Link>
        )}
      </AppHeader>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
        {projects === null ? null : projects.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">Your projects</h1>
            <p className="mt-2 text-base text-muted">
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
    <section className="mx-auto max-w-2xl pt-6 text-center">
      <p className="text-sm font-medium text-muted">For UX students and junior designers</p>
      <h1 className="mt-3 text-[44px] font-semibold leading-[1.1] tracking-tight">
        Turn your project into an honest case study
      </h1>
      <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted">
        Upload your screenshots and notes, answer a few questions, and get a structured draft where
        every claim is backed by your own material.
      </p>
      <Link href="/new" className={`${btnPrimary} mt-9`}>
        Start your first project
      </Link>

      {/* A small preview of what the draft looks like */}
      <figure className="mx-auto mt-16 max-w-xl text-left" aria-label="Example of a CaseProof draft">
        <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_48px_-28px_rgba(22,24,29,0.28)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Process</p>
          <p className="mt-3 text-[16px] leading-relaxed">
            I tested the new booking flow with five classmates.
            <Chip>Q3</Chip>
            <Chip>M2</Chip>
          </p>
          <div className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-[16px] leading-relaxed">
            Task success went up 40%.
            <span className="ml-2 inline-flex h-6 items-center rounded-full bg-accent px-2 align-middle text-xs font-medium">
              No source
            </span>
          </div>
        </div>
        <figcaption className="mt-4 text-center text-sm text-muted">
          Every sentence links to your own material. Claims without proof are flagged, never invented.
        </figcaption>
      </figure>

      <ol className="mx-auto mt-16 grid max-w-xl gap-3 text-left sm:grid-cols-3">
        {[
          ["1", "Upload", "Images and notes you already have"],
          ["2", "Answer", "One question at a time, skip anything"],
          ["3", "Review", "Fix the gaps, then export"],
        ].map(([n, title, text]) => (
          <li key={n} className="rounded-2xl bg-surface p-4">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-semibold">
              {n}
            </span>
            <p className="mt-3 text-[15px] font-semibold">{title}</p>
            <p className="mt-1 text-sm leading-snug text-muted">{text}</p>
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
        className={`flex items-center justify-between gap-6 rounded-2xl border border-line px-5 py-5 pr-28 transition hover:border-foreground/40 hover:shadow-[0_12px_32px_-20px_rgba(22,24,29,0.35)] ${focusRing}`}
      >
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{project.name}</p>
          <p className="mt-1 truncate text-[15px] text-muted">
            {project.role} · {project.timeframe}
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
