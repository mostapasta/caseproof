"use client";

import { useEffect, useMemo, useState } from "react";
import { btnGhost, btnPrimary, focusRing } from "@/components/ui";
import { getDraft, listMaterials } from "@/lib/db";
import { buildCaseStudy, download, slug, toHtml, toMarkdownZip, type CaseStudy } from "@/lib/export";
import type { Project } from "@/lib/types";

// Screen D · Export: preview the finished case study, then download it.
export default function ExportStep({ project, onBack }: { project: Project; onBack: () => void }) {
  const [study, setStudy] = useState<CaseStudy | null | undefined>(undefined);
  const [openFlags, setOpenFlags] = useState(0);
  const [done, setDone] = useState<"html" | "md" | null>(null);
  const [height, setHeight] = useState(800);

  useEffect(() => {
    Promise.all([getDraft(project.id), listMaterials(project.id)]).then(async ([draft, materials]) => {
      if (!draft) return setStudy(null);
      setOpenFlags(draft.flags.filter((f) => f.status === "open").length);
      setStudy(await buildCaseStudy(project, draft, materials));
    });
  }, [project]);

  const html = useMemo(() => (study ? toHtml(study) : ""), [study]);
  const name = slug(project.name) || "case-study";

  if (study === undefined) return <Heading />;

  if (study === null || study.sections.length === 0) {
    return (
      <section className="max-w-2xl">
        <Heading />
        <div className="mt-10 rounded-3xl border border-line p-8">
          <p className="text-lg font-medium">There’s nothing to export yet</p>
          <p className="mt-2 text-base text-muted">Write at least one section in the draft first.</p>
          <button type="button" className={`${btnPrimary} mt-6`} onClick={onBack}>
            ← Back to the draft
          </button>
        </div>
      </section>
    );
  }

  const images = study.sections.reduce((n, s) => n + s.figures.length, 0);

  return (
    <section>
      <Heading />

      {openFlags > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-accent-soft px-5 py-4">
          <p className="text-base">
            <strong>
              {openFlags} {openFlags === 1 ? "flag is" : "flags are"} still open.
            </strong>{" "}
            {openFlags === 1 ? "That sentence is" : "Those sentences are"} exported as written, without
            evidence behind them.
          </p>
          <button type="button" className={btnGhost} onClick={onBack}>
            Fix them first
          </button>
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btnPrimary}
          onClick={() => {
            download(new Blob([html], { type: "text/html" }), `${name}.html`);
            setDone("html");
          }}
        >
          Download web page
        </button>
        <button
          type="button"
          className={btnGhost + " h-11 px-5 text-[15px]"}
          onClick={async () => {
            download(await toMarkdownZip(study), `${name}-markdown.zip`);
            setDone("md");
          }}
        >
          Download Markdown (.zip)
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">
        Web page: one .html file with {images === 1 ? "the image" : `all ${images} images`} inside. Markdown: a
        .md file plus an images folder, for Notion, GitHub or Framer.
      </p>
      {done && (
        <p role="status" className="mt-4 text-sm font-medium">
          ✓ Downloaded. Keep it as your backup: CaseProof only saves projects in this browser.
        </p>
      )}

      <div className="mt-10">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Preview</p>
        <div className="mt-3 overflow-hidden rounded-3xl border border-line">
          <iframe
            title="Case study preview"
            srcDoc={html}
            className={`block w-full ${focusRing}`}
            style={{ height }}
            onLoad={(e) => {
              const doc = e.currentTarget.contentDocument;
              if (doc) setHeight(doc.documentElement.scrollHeight + 4);
            }}
          />
        </div>
      </div>
    </section>
  );
}

function Heading() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold tracking-tight">Export your case study</h1>
      <p className="mt-2 text-base leading-relaxed text-muted">
        This is how it will look. Empty sections are left out, and images appear next to the text they
        prove.
      </p>
    </div>
  );
}
