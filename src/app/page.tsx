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

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
        {projects === null ? null : projects.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">Your projects</h1>
            <p className="mt-2 text-base text-muted">
              Saved in this browser. Export a case study to keep a copy.
            </p>
            <ul className="mt-10 divide-y divide-line border-y border-line">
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
    <section className="mx-auto max-w-xl pt-10 text-center">
      <h1 className="text-4xl font-semibold leading-tight tracking-tight">
        Turn your project into an honest case study
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        Upload your screenshots and notes, answer a few questions, and get a
        structured draft where every claim is backed by your own material.
      </p>
      <Link href="/new" className={`${btnPrimary} mt-10`}>
        Start your first project
      </Link>
      <ol className="mx-auto mt-16 grid max-w-lg grid-cols-3 gap-6 text-left">
        {[
          ["1", "Upload", "Images and notes you already have"],
          ["2", "Answer", "One question at a time, skip anything"],
          ["3", "Review", "Fix the gaps, then export"],
        ].map(([n, title, text]) => (
          <li key={n}>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-sm font-semibold">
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

function ProjectRow({ project, onDelete }: { project: Project; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const next = STEPS.find((s) => s.key === project.step)?.label ?? "";

  if (confirming) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-4 bg-accent-soft px-4 py-5">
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

  return (
    <li className="group flex items-center gap-4">
      <Link
        href={`/project/${project.id}`}
        className={`flex min-w-0 flex-1 items-center justify-between gap-6 rounded-lg px-4 py-5 transition hover:bg-surface ${focusRing}`}
      >
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{project.name}</p>
          <p className="mt-1 truncate text-[15px] text-muted">
            {project.role} · {project.timeframe}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-medium">Next: {next}</p>
          <p className="mt-1 text-sm text-muted">Edited {timeAgo(project.updatedAt)}</p>
        </div>
      </Link>
      <button
        className={`${btnGhost} opacity-60 group-hover:opacity-100 focus-visible:opacity-100`}
        onClick={() => setConfirming(true)}
        aria-label={`Delete ${project.name}`}
      >
        Delete
      </button>
    </li>
  );
}
