"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AppHeader from "@/components/AppHeader";
import { btnGhost, btnPrimary } from "@/components/ui";
import { createProject } from "@/lib/db";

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
  const complete = fields.every((f) => values[f.key].trim().length > 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete || saving) return;
    setSaving(true);
    const project = await createProject(values);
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
        <p className="text-sm font-medium text-muted">New project</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Which project are we writing up?
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          Three basics so the case study starts with the right context. You can
          change them later.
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

          <div className="flex items-center gap-4 pt-4">
            <button type="submit" className={btnPrimary} disabled={!complete || saving}>
              {saving ? "Creating…" : "Create project"}
            </button>
            {!complete && (
              <p className="text-sm text-muted">Fill in all three to continue</p>
            )}
          </div>
        </form>
      </main>
    </>
  );
}
