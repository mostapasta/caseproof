"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnPrimary, focusRing } from "@/components/ui";
import { getProject, updateProject } from "@/lib/db";
import { STEPS, type Project, type Step } from "@/lib/types";
import DraftStep from "./DraftStep";
import InterviewStep from "./InterviewStep";
import UploadStep from "./UploadStep";

export default function ProjectView() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [view, setView] = useState<Step>("upload");

  useEffect(() => {
    getProject(id).then((p) => {
      setProject(p ?? null);
      if (p) setView(p.step);
    });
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

  const reached = STEPS.findIndex((s) => s.key === project.step);
  const shown = STEPS.findIndex((s) => s.key === view);

  async function goTo(step: Step) {
    const index = STEPS.findIndex((s) => s.key === step);
    if (index > reached) {
      const next = await updateProject(project!.id, { step });
      if (next) setProject(next);
    }
    setView(step);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <AppHeader>
        <p className="truncate text-sm text-muted">{project.name}</p>
      </AppHeader>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        {/* Step tracker: steps already reached can be revisited */}
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-3" aria-label="Progress">
          {STEPS.map((s, i) => {
            const isShown = i === shown;
            const canOpen = i <= reached;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!canOpen}
                  onClick={() => setView(s.key)}
                  aria-current={isShown ? "step" : undefined}
                  className={`flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm transition ${focusRing} ${
                    canOpen && !isShown ? "hover:bg-surface" : ""
                  } disabled:cursor-default`}
                >
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isShown
                        ? "bg-foreground text-white"
                        : canOpen
                          ? "bg-line text-foreground"
                          : "bg-surface text-muted"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={isShown ? "font-semibold" : canOpen ? "" : "text-muted"}>
                    {s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-12">
          {view === "upload" && (
            <UploadStep project={project} onContinue={() => goTo("interview")} />
          )}
          {view === "interview" && (
            <InterviewStep project={project} onContinue={() => goTo("draft")} />
          )}
          {view === "draft" && (
            <DraftStep project={project} onContinue={() => goTo("export")} />
          )}
          {view === "export" && (
            <section className="rounded-3xl border border-dashed border-line bg-surface/60 px-8 py-20 text-center">
              <h1 className="text-2xl font-semibold tracking-tight">
                {STEPS[shown].label}
              </h1>
              <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
                This screen arrives in the next build. Your material is saved.
              </p>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
