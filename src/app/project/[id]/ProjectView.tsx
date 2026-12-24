"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnPrimary, focusRing } from "@/components/ui";
import { getProject, updateProject } from "@/lib/db";
import { STEPS, type Project, type Step } from "@/lib/types";
import DraftStep from "./DraftStep";
import ExportStep from "./ExportStep";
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
          <h1 className="text-3xl font-semibold tracking-tight">Project not found</h1>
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
      <AppHeader wide={view === "export"}>
        <p className="truncate text-sm text-muted">{project.name}</p>
      </AppHeader>

      <main className={`mx-auto w-full flex-1 px-6 py-10 ${view === "export" ? "max-w-[1400px]" : "max-w-5xl"}`}>
        {/* Step tracker: done steps get a tick, steps already reached can be revisited */}
        <ol className="flex flex-wrap items-center gap-y-3" aria-label="Progress">
          {STEPS.map((s, i) => {
            const isShown = i === shown;
            const canOpen = i <= reached;
            const isDone = i < reached;
            return (
              <li key={s.key} className="flex items-center">
                {i > 0 && (
                  <span
                    aria-hidden
                    className={`mx-2 h-px w-6 sm:w-10 ${i <= reached ? "bg-foreground/40" : "bg-line"}`}
                  />
                )}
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
                        : isDone
                          ? "border border-foreground text-foreground"
                          : canOpen
                            ? "bg-line text-foreground"
                            : "border border-line text-muted"
                    }`}
                  >
                    {isDone && !isShown ? "✓" : i + 1}
                  </span>
                  <span className={isShown ? "font-semibold" : canOpen ? "" : "text-muted"}>
                    {s.label}
                    {isDone && <span className="sr-only"> (done)</span>}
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
          {view === "export" && <ExportStep project={project} onBack={() => setView("draft")} />}
        </div>
      </main>
    </>
  );
}
