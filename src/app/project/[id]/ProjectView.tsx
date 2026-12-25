"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnPrimary } from "@/components/ui";
import { getProject, updateProject } from "@/lib/db";
import type { Project, Step } from "@/lib/types";
import ReadStep from "./ReadStep";
import StoryStep from "./StoryStep";

// Two screens: what Vera found in the work, then the case study page
export default function ProjectView() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null | undefined>(undefined);

  useEffect(() => {
    getProject(id).then(async (p) => {
      // Projects from the older step-by-step version: Vera reads their work once, then it works like any other
      if (p && p.flow !== "read") p = (await updateProject(p.id, { flow: "read", step: "upload" })) ?? p;
      setProject(p ?? null);
    });
  }, [id]);

  if (project === undefined) return <AppHeader />;

  if (project === null) {
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-xl flex-1 px-6 py-24 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">Case study not found</h1>
          <p className="mt-3 text-muted">It may have been deleted, or it was saved in another browser.</p>
          <Link href="/" className={`${btnPrimary} mt-8`}>
            Back to your stories
          </Link>
        </main>
      </>
    );
  }

  const move = async (step: Step) => {
    const next = await updateProject(project.id, { step });
    if (next) setProject(next);
    window.scrollTo({ top: 0 });
  };
  const onPage = project.step !== "upload";
  // The case study page has its own top bar (logo, tools, share), so it skips the usual header
  if (onPage) return <StoryStep project={project} onBack={() => move("upload")} />;
  return (
    <>
      <AppHeader wide>
        <p className="truncate text-sm text-muted">{project.name}</p>
      </AppHeader>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-14">
        <ReadStep project={project} onContinue={() => move("draft")} />
      </main>
    </>
  );
}
