import { Suspense } from "react";
import AppHeader from "@/components/AppHeader";
import ProjectView from "./ProjectView";

// The project's own screen. It reads the project from this browser's storage.
export default function ProjectPage() {
  return (
    <Suspense fallback={<AppHeader />}>
      <ProjectView />
    </Suspense>
  );
}
