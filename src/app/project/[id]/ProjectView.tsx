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
import ReadStep from "./ReadStep";
import StoryStep from "./StoryStep";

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

  // Started on the one-screen Start: Vera reads the work first, on its own screen
  if (project.flow === "read") {
    // Two screens: what Vera found, then the case study page
    const move = async (step: Step) => {
      const next = await updateProject(project.id, { step });
      if (next) setProject(next);
      window.scrollTo({ top: 0 });
    };
    const onPage = project.step !== "upload";
    return (
      <>
        <AppHeader wide>
          <p className="truncate text-sm text-muted">{project.name}</p>
        </AppHeader>
        <main className={`mx-auto w-full flex-1 px-6 ${onPage ? "max-w-[1400px] py-8" : "max-w-[1200px] py-14"}`}>
          {onPage ? (
            <StoryStep project={project} onBack={() => move("upload")} />
          ) : (
            <ReadStep project={project} onContinue={() => move("draft")} />
          )}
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
        {/* Step tracker: a segmented control. Done steps get a tick, reached steps can be revisited */}
        <ol
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-line bg-white p-1 shadow-soft"
          aria-label="Progress"
        >
          {STEPS.map((s, i) => {
            const isShown = i === shown;
            const canOpen = i <= reached;
            const isDone = i < reached;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!canOpen}
                  onClick={() => setView(s.key)}
                  aria-current={isShown ? "step" : undefined}
                  className={`flex h-10 items-center gap-2 rounded-full pl-2 pr-4 text-sm transition ${focusRing} ${
                    isShown
                      ? "bg-foreground text-white shadow-sm"
                      : canOpen
                        ? "text-foreground hover:bg-surface"
                        : "cursor-default text-quiet"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                      isShown
                        ? "bg-white/15 text-white"
                        : isDone
                          ? "bg-moss-soft text-moss"
                          : canOpen
                            ? "bg-surface text-foreground"
                            : "bg-surface text-quiet"
                    }`}
                  >
                    {isDone && !isShown ? "✓" : i + 1}
                  </span>
                  <span className={isShown ? "font-medium" : ""}>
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
