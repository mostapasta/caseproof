"use client";

import Title from "@/components/Title";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnGhost, btnPrimary } from "@/components/ui";
import { createProject } from "@/lib/db";
import { METHODS, questionPlan, sectionLabel, STRUCTURES, type MethodKey, type Phase, type StructureKey } from "@/lib/sections";

const fields = [
  {
    key: "name",
    label: "Project name",
    hint: "What you’d call it in your portfolio",
    placeholder: "Booking app redesign",
  },
  {
    key: "role",
    label: "Your role",
    hint: "What you did, in a few words",
    placeholder: "UX researcher and designer",
  },
  {
    key: "timeframe",
    label: "Timeframe",
    hint: "When it happened and for how long",
    placeholder: "Oct – Dec 2026, 10 weeks",
  },
] as const;

type Values = Record<(typeof fields)[number]["key"], string>;

export default function NewProject() {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ name: "", role: "", timeframe: "" });
  const [saving, setSaving] = useState(false);
  const [structure, setStructure] = useState<StructureKey>("classic");
  const [method, setMethod] = useState<MethodKey>("four");
  const [custom, setCustom] = useState<string[]>(["", "", ""]);
  const customPhases: Phase[] = custom
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, i) => ({ key: `p${i + 1}`, label, hint: "" }));
  const phases: Phase[] =
    method === "custom" ? customPhases : METHODS.find((m) => m.key === method)!.phases;
  const processReady = structure !== "process" || phases.length >= 2;
  const complete = fields.every((f) => values[f.key].trim().length > 0) && processReady;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete || saving) return;
    setSaving(true);
    const project = await createProject({ ...values, structure, method, phases });
    router.push(`/project/${project.id}`);
  }

  return (
    <>
      <AppHeader>
        <Link href="/" className={btnGhost}>
          Cancel
        </Link>
      </AppHeader>

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
        <p className="text-sm font-medium text-muted">New story</p>
        <Title className="mt-2" quiet="are you telling?">Which story</Title>
        <p className="mt-3 text-base leading-relaxed text-muted">
          The project behind it, and the shape you want the story to take.
        </p>

        <form onSubmit={submit} className="card mt-10 space-y-7 p-6 sm:p-8">
          {fields.map((f, i) => (
            <div key={f.key}>
              <label htmlFor={f.key} className="block text-[15px] font-semibold">
                {f.label}
              </label>
              <p id={`${f.key}-hint`} className="mt-1 text-sm text-muted">
                {f.hint}
              </p>
              <input
                id={f.key}
                name={f.key}
                required
                autoFocus={i === 0}
                aria-describedby={`${f.key}-hint`}
                value={values[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className="mt-3 h-12 w-full rounded-xl border border-line bg-white px-4 text-base outline-none transition placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10"
              />
            </div>
          ))}

          {/* Story structure */}
          <fieldset>
            <legend className="block text-[15px] font-semibold">Story structure</legend>
            <p className="mt-1 text-sm text-muted">
              The chapters of your story. Vera’s interview walks you through each one.
            </p>
            <div className="mt-3 space-y-2.5">
              {STRUCTURES.map((st) => {
                const on = st.key === structure;
                return (
                  <label
                    key={st.key}
                    className={`flex cursor-pointer gap-3.5 rounded-2xl border p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
                      on ? "border-foreground bg-white ring-1 ring-foreground" : "border-line bg-white hover:border-foreground/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name="structure"
                      value={st.key}
                      checked={on}
                      onChange={() => setStructure(st.key)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                        on ? "border-foreground" : "border-line"
                      }`}
                    >
                      {on && <span className="h-2.5 w-2.5 rounded-full bg-foreground" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-[16px] font-semibold">{st.label}</span>
                        <span className="text-xs text-muted">
                          {st.sections.length} sections · ~{st.key === "process" ? questionPlan(st.key, phases).length : st.length} questions
                        </span>
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">
                        {st.hint} Best for {st.best.toLowerCase()}.
                      </span>
                      <span className="mt-2.5 flex flex-wrap gap-1.5" aria-label={`Sections: ${st.sections.map(sectionLabel).join(", ")}`}>
                        {st.sections.map((k, i) => (
                          <span key={k} className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-foreground/80">
                            <span className="text-muted">{String(i + 1).padStart(2, "0")}</span> {sectionLabel(k)}
                          </span>
                        ))}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Which design process: decides the phases inside the Design process section */}
          {structure === "process" && (
            <ProcessPicker method={method} setMethod={setMethod} custom={custom} setCustom={setCustom} />
          )}

          <div className="flex items-center gap-4 pt-4">
            <button type="submit" className={btnPrimary} disabled={!complete || saving}>
              {saving ? "Starting…" : "Start the story"}
            </button>
            {!complete && (
              <p className="text-sm text-muted">
                {processReady ? "Fill in all three to continue" : "Name at least two phases to continue"}
              </p>
            )}
          </div>
        </form>
      </main>
    </>
  );
}

/* "Which design process did you follow?" Each one is a ready-made set of phases. */
function ProcessPicker({
  method,
  setMethod,
  custom,
  setCustom,
}: {
  method: MethodKey;
  setMethod: (m: MethodKey) => void;
  custom: string[];
  setCustom: (c: string[]) => void;
}) {
  const field =
    "h-11 w-full rounded-xl border border-line bg-white px-4 text-base outline-none transition placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10";
  return (
    <fieldset>
      <legend className="block text-[15px] font-semibold">Which design process did you follow?</legend>
      <p className="mt-1 text-sm text-muted">
        Its phases become your Design process. Skip any you didn’t do; they won’t show.
      </p>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {METHODS.map((m) => {
          const on = m.key === method;
          return (
            <label
              key={m.key}
              className={`flex cursor-pointer flex-col rounded-2xl border bg-white p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
                on ? "border-foreground ring-1 ring-foreground" : "border-line hover:border-foreground/30"
              }`}
            >
              <input
                type="radio"
                name="method"
                value={m.key}
                checked={on}
                onChange={() => setMethod(m.key)}
                className="sr-only"
              />
              <span className="text-[15px] font-semibold">{m.label}</span>
              <span className="mt-0.5 text-sm text-muted">{m.hint}</span>
              {m.phases.length > 0 && (
                <span className="mt-3 flex flex-wrap items-center gap-1 text-xs text-foreground/80">
                  {m.phases.map((p, i) => (
                    <span key={p.key} className="flex items-center gap-1">
                      {i > 0 && <span aria-hidden className="text-quiet">→</span>}
                      <span className="rounded-full bg-surface px-2 py-0.5">{p.label}</span>
                    </span>
                  ))}
                </span>
              )}
            </label>
          );
        })}
      </div>

      {method === "custom" && (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-line bg-white p-4">
          <p className="text-sm text-muted">Your phases, in order (2 to 6)</p>
          {custom.map((value, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <span className="w-6 shrink-0 text-sm text-muted">{String(i + 1).padStart(2, "0")}</span>
              <input
                aria-label={`Phase ${i + 1}`}
                value={value}
                placeholder={["Discover", "Explore", "Build", "Launch", "Learn", "Grow"][i]}
                onChange={(e) => setCustom(custom.map((c, j) => (j === i ? e.target.value : c)))}
                className={field}
              />
              {custom.length > 2 && (
                <button
                  type="button"
                  aria-label={`Remove phase ${i + 1}`}
                  onClick={() => setCustom(custom.filter((_, j) => j !== i))}
                  className="h-9 w-9 shrink-0 rounded-full text-muted transition hover:bg-surface hover:text-foreground"
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {custom.length < 6 && (
            <button
              type="button"
              onClick={() => setCustom([...custom, ""])}
              className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
            >
              + Add a phase
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
