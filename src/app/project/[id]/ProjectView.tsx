"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnPrimary } from "@/components/ui";
import { getProject } from "@/lib/db";
import { STEPS, type Project } from "@/lib/types";

export default function ProjectView() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null | undefined>(undefined);

  useEffect(() => {
    getProject(id).then((p) => setProject(p ?? null));
  }, [id]);

  if (project === undefined) return <AppHeader />;

  if (project === null) {
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-xl flex-1 px-6 py-24 text-center">
          <h1 className="text-2xl font-semibold">Project not found</h1>
          <p className="mt-3 text-muted">
            It may have been deleted, or it was saved in another browser.
          </p>
          <Link href="/" className={`${btnPrimary} mt-8`}>
            Back to your projects
          </Link>
        </main>
      </>
    );
  }

  const current = STEPS.findIndex((s) => s.key === project.step);

  return (
    <>
      <AppHeader>
        <p className="truncate text-sm text-muted">{project.name}</p>
      </AppHeader>

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
        <ol className="flex flex-wrap items-center gap-x-6 gap-y-3" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                  i === current ? "bg-foreground text-white" : "bg-surface text-muted"
                }`}
              >
                {i + 1}
              </span>
              <span
                className={`text-sm ${i === current ? "font-semibold" : "text-muted"}`}
                aria-current={i === current ? "step" : undefined}
              >
                {s.label}
              </span>
            </li>
          ))}
        </ol>

        <section className="mt-16 rounded-3xl border border-dashed border-line bg-surface/60 px-8 py-20 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{project.name} is set up</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
            Next you’ll add your screenshots and notes here. Uploading arrives in the
            next build.
          </p>
        </section>
      </main>
    </>
  );
}
