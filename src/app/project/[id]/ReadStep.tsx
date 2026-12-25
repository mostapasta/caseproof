"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Title from "@/components/Title";
import { btnGhost, btnPrimary, focusRing } from "@/components/ui";
import { getAnalysis, listMaterials, saveAnalysis } from "@/lib/db";
import { completeFacts, type Analysis, type FactTopic, type Findings, type ItemNotes, type Source } from "@/lib/analysis";
import { prepare } from "@/lib/prepare";
import { topicLabel, TOPIC_KEYS } from "@/lib/topics";
import type { Material, Project } from "@/lib/types";

type Progress = Record<string, { line: string; state: "waiting" | "reading" | "done" | "error" }>;

const READ_AT_ONCE = 2;

// Vera reads the designer's work like a senior designer would, then shows what it found.
export default function ReadStep({ project, onContinue }: { project: Project; onContinue: () => void }) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null | undefined>(undefined);
  const [progress, setProgress] = useState<Progress>({});
  const [phase, setPhase] = useState<"reading" | "thinking" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const info = useMemo(() => ({ name: project.name, role: project.role, timeframe: project.timeframe }), [project]);

  const run = useCallback(
    async (items: Material[]) => {
      if (running.current) return;
      running.current = true;
      setError(null);
      setPhase("reading");
      const alias = (m: Material) => `M${items.indexOf(m) + 1}`;
      setProgress(Object.fromEntries(items.map((m) => [m.id, { line: "Waiting", state: "waiting" as const }])));
      const set = (id: string, line: string, state: Progress[string]["state"]) =>
        setProgress((p) => ({ ...p, [id]: { line, state } }));

      // 1. Read every item, two at a time
      const notes: ItemNotes[] = [];
      const queue = [...items];
      const worker = async () => {
        for (let m = queue.shift(); m; m = queue.shift()) {
          const item = m;
          try {
            set(item.id, "Getting ready", "reading");
            const readable = await prepare(item, alias(item), (line) => set(item.id, line, "reading"));
            set(item.id, item.type === "image" ? "Looking closely" : "Reading closely", "reading");
            const data = await post("/api/read", { item: readable, project: info });
            notes.push(data.notes);
            const n = data.notes.facts.length;
            set(item.id, item.type === "image" && n === 0 ? "Seen" : `${n} ${n === 1 ? "fact" : "facts"}`, "done");
          } catch (e) {
            const reason = e instanceof Error ? e.message : "Couldn’t read this";
            notes.push({
              alias: alias(item),
              id: item.id,
              name: item.name,
              type: item.type,
              summary: "",
              kind: "other",
              facts: [],
              screen: { shows: "", platform: "none" },
              error: reason,
            });
            set(item.id, reason, "error");
          }
        }
      };
      await Promise.all(Array.from({ length: READ_AT_ONCE }, worker));
      notes.sort((a, b) => Number(a.alias.slice(1)) - Number(b.alias.slice(1)));

      // 2. Put it together
      setPhase("thinking");
      try {
        const readable = notes.filter((n) => !n.error);
        if (readable.length === 0) throw new Error("Vera couldn’t read any of your items.");
        const data = await post("/api/analyze", { items: readable, project: info });
        const findings: Findings = data.findings;
        const now = Date.now();
        setAnalysis(
          await saveAnalysis({ ...findings, projectId: project.id, status: "done", items: notes, createdAt: now, updatedAt: now }),
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setPhase(null);
        running.current = false;
      }
    },
    [info, project.id],
  );

  useEffect(() => {
    Promise.all([getAnalysis(project.id), listMaterials(project.id)]).then(([a, m]) => {
      setMaterials(m);
      setAnalysis(a ?? null);
      if (!a) run(m);
    });
  }, [project.id, run]);

  // Small previews of the screens, for the list of items
  const previews = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of materials) if (m.type === "image" && m.file) map.set(m.id, URL.createObjectURL(m.file));
    return map;
  }, [materials]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  if (analysis === undefined) return null;

  if (!analysis || phase) {
    return (
      <Reading
        materials={materials}
        previews={previews}
        progress={progress}
        phase={phase}
        error={error}
        onRetry={() => run(materials)}
      />
    );
  }

  return (
    <Found
      analysis={analysis}
      materials={materials}
      previews={previews}
      onReadAgain={() => run(materials)}
      onContinue={onContinue}
    />
  );
}

/* ---------- While Vera reads ---------- */
function Reading({
  materials,
  previews,
  progress,
  phase,
  error,
  onRetry,
}: {
  materials: Material[];
  previews: Map<string, string>;
  progress: Progress;
  phase: "reading" | "thinking" | null;
  error: string | null;
  onRetry: () => void;
}) {
  const done = Object.values(progress).filter((p) => p.state === "done" || p.state === "error").length;
  return (
    <section className="mx-auto max-w-2xl" aria-live="polite">
      <Title quiet="like a senior designer would.">Reading your work,</Title>
      <p className="mt-4 text-base leading-relaxed text-muted">
        Vera looks at every screen, reads every page and link, and notes each fact with where it found it. Nothing
        gets invented.
      </p>

      <div className="card mt-10 p-2">
        <ul>
          {materials.map((m, i) => {
            const p = progress[m.id] ?? { line: "Waiting", state: "waiting" };
            return (
              <li key={m.id} className="flex items-center gap-4 rounded-2xl px-4 py-3">
                <Thumb material={m} preview={previews.get(m.id)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">
                    <span className="text-muted">M{i + 1}</span> {m.type === "link" ? m.url?.replace(/^https?:\/\//, "") : m.name}
                  </p>
                  <p className={`text-sm ${p.state === "error" ? "line-clamp-2 text-foreground" : "truncate text-muted"}`}>{p.line}</p>
                </div>
                <Status state={p.state} />
              </li>
            );
          })}
        </ul>
        <div className="mx-4 mb-3 mt-1 flex items-center gap-3 border-t border-line pt-4">
          <Status state={phase === "thinking" ? "reading" : error ? "error" : done === materials.length ? "done" : "waiting"} />
          <p className="text-[15px]">
            {phase === "thinking"
              ? "Putting it all together: facts, people, numbers, and what’s missing…"
              : error
                ? error
                : `Read ${done} of ${materials.length}`}
          </p>
        </div>
      </div>

      {error && (
        <button type="button" className={`${btnPrimary} mt-6`} onClick={onRetry}>
          Try again
        </button>
      )}
    </section>
  );
}

function Status({ state }: { state: "waiting" | "reading" | "done" | "error" }) {
  if (state === "done")
    return (
      <span aria-label="Done" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-moss-soft text-xs text-moss">
        ✓
      </span>
    );
  if (state === "error")
    return (
      <span aria-label="Couldn’t read" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold">
        !
      </span>
    );
  if (state === "reading")
    return <span aria-label="Reading" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-brand" />;
  return <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-line" />;
}

function Thumb({ material, preview, small }: { material: Material; preview?: string; small?: boolean }) {
  const size = small ? "h-9 w-9 rounded-lg" : "h-12 w-12 rounded-xl";
  if (material.type === "image" && preview)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={preview} alt="" className={`${size} shrink-0 border border-line object-cover object-top`} />;
  const label = material.type === "pdf" ? "PDF" : material.type === "link" ? "Link" : "Notes";
  return (
    <span
      aria-hidden
      className={`${size} flex shrink-0 items-center justify-center text-[10px] font-semibold ${
        material.type === "pdf" ? "bg-brand text-white" : "bg-surface text-muted"
      }`}
    >
      {label}
    </span>
  );
}

/* ---------- What Vera found ---------- */
const STORY_ORDER: FactTopic[] = [...TOPIC_KEYS];

function Found({
  analysis,
  materials,
  previews,
  onReadAgain,
  onContinue,
}: {
  analysis: Analysis;
  materials: Material[];
  previews: Map<string, string>;
  onReadAgain: () => void;
  onContinue: () => void;
}) {
  const byAlias = useMemo(() => {
    const map = new Map<string, Material>();
    analysis.items.forEach((it) => {
      const m = materials.find((x) => x.id === it.id);
      if (m) map.set(it.alias, m);
    });
    return map;
  }, [analysis.items, materials]);

  const allFacts = useMemo(() => completeFacts(analysis), [analysis]);
  const groups = STORY_ORDER.map((t) => ({ topic: t, facts: allFacts.filter((f) => f.topic === t) })).filter(
    (g) => g.facts.length > 0,
  );
  const screens = analysis.items.filter((i) => i.screen.platform !== "none" && i.screen.shows);
  const meta = [
    ["Role", analysis.role],
    ["Team", analysis.team],
    ["Timeline", analysis.timeline],
  ].filter(([, v]) => v);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <Title quiet="in your work.">Here’s what Vera found</Title>
          <p className="mt-4 text-base leading-relaxed text-muted">{analysis.summary}</p>
        </div>
        <button type="button" className={btnGhost} onClick={onReadAgain}>
          Read again
        </button>
      </div>

      {/* At a glance: each count jumps to its part */}
      <nav aria-label="At a glance" className="mt-8 flex flex-wrap gap-2">
        {[
          { n: analysis.items.length, label: analysis.items.length === 1 ? "item read" : "items read", to: "f-read" },
          { n: allFacts.length, label: "facts", to: "f-facts" },
          { n: analysis.metrics.length, label: analysis.metrics.length === 1 ? "number" : "numbers", to: "f-numbers" },
          { n: analysis.issues.length, label: "worth fixing", to: "f-fix", warn: true },
          { n: analysis.gaps.length, label: "missing", to: "f-missing", warn: true },
        ]
          .filter((x) => x.n > 0)
          .map((x) => (
            <a
              key={x.to}
              href={`#${x.to}`}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[15px] transition hover:border-foreground/40 ${focusRing} ${x.warn ? "border-accent/50 bg-accent-soft" : "border-line bg-white"}`}
            >
              <span className="font-semibold">{x.n}</span>
              <span className="text-muted">{x.label}</span>
            </a>
          ))}
      </nav>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Main: the story material */}
        <div className="min-w-0 space-y-6">
          {(meta.length > 0 || analysis.tools.length > 0) && (
            <div className="card grid gap-5 p-6 sm:grid-cols-2">
              {meta.map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">{k}</p>
                  <p className="mt-1 text-[15px] leading-relaxed">{v}</p>
                </div>
              ))}
              {analysis.tools.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Tools</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {analysis.tools.map((t) => (
                      <span key={t} className="rounded-full bg-surface px-2.5 py-0.5 text-sm">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {analysis.metrics.length > 0 && (
            <Block id="f-numbers" title="Numbers" hint="Big numbers make a case study believable. These come straight from your work.">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {analysis.metrics.map((m, i) => (
                  <div key={i} className="rounded-2xl bg-surface p-4">
                    <p className="display text-[32px] leading-none">{m.value}</p>
                    <p className="mt-2 line-clamp-3 text-sm leading-snug text-muted">{tidy(m.label)}</p>
                    <Sources sources={m.sources} byAlias={byAlias} />
                  </div>
                ))}
              </div>
            </Block>
          )}

          {analysis.personas.length > 0 && (
            <Block title="Personas" hint="The people you designed for, as your material describes them.">
              <div className="grid gap-3 sm:grid-cols-2">
                {analysis.personas.map((p) => (
                  <div key={p.name} className="rounded-2xl border border-line p-5">
                    <p className="text-lg font-semibold">{p.name}</p>
                    {p.label && <p className="text-sm text-brand">{p.label}</p>}
                    {p.quote && <p className="mt-3 text-[15px] italic leading-relaxed">“{p.quote}”</p>}
                    {p.about && <p className="mt-3 text-sm leading-relaxed text-muted">{p.about}</p>}
                    <List title="Goals" items={p.goals} />
                    <List title="Frustrations" items={p.frustrations} />
                    <Sources sources={p.sources} byAlias={byAlias} />
                  </div>
                ))}
              </div>
            </Block>
          )}

          {analysis.process.length > 0 && (
            <Block title="Your process" hint="The stages Vera could see in your work, in order.">
              <ol className="grid gap-3 sm:grid-cols-2">
                {analysis.process.map((s, i) => (
                  <li key={i} className="rounded-2xl bg-surface p-4">
                    <p className="text-xs text-muted">{String(i + 1).padStart(2, "0")}</p>
                    <p className="mt-1 font-semibold">{s.name}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{s.what}</p>
                    <Sources sources={s.sources} byAlias={byAlias} />
                  </li>
                ))}
              </ol>
            </Block>
          )}

          {analysis.competitors.length > 0 && (
            <Block title="Competitors" hint="What your work compares against.">
              <ul className="divide-y divide-line">
                {analysis.competitors.map((c) => (
                  <li key={c.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                    <span className="font-semibold">{c.name}</span>
                    <span className="min-w-0 flex-1 text-sm text-muted">{c.note}</span>
                    <Sources sources={c.sources} byAlias={byAlias} inline />
                  </li>
                ))}
              </ul>
            </Block>
          )}

          {groups.length > 0 ? (
            <Block id="f-facts" title="Facts, by part of the story" hint="Open a part to see every line and where Vera found it.">
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                {groups.map((g) => (
                  <details key={g.topic} className="group">
                    <summary className={`flex cursor-pointer list-none items-center gap-4 px-4 py-3.5 transition hover:bg-surface [&::-webkit-details-marker]:hidden ${focusRing}`}>
                      <span className="shrink-0 text-[15px] font-semibold sm:w-40">{g.topic === "metric" ? "Numbers" : topicLabel(g.topic)}</span>
                      <span className="hidden min-w-0 flex-1 truncate text-sm text-muted group-open:invisible sm:block">{tidy(g.facts[0].text)}</span>
                      <span className="ml-auto shrink-0 rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium sm:ml-0">{g.facts.length}</span>
                      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition group-open:rotate-180">
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </summary>
                    <ul className="space-y-2.5 px-4 pb-4 pt-1">
                      {g.facts.map((f) => (
                        <li key={f.id} className="flex gap-3 text-[15px] leading-relaxed">
                          <span aria-hidden className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-quiet" />
                          <span className="min-w-0">
                            {tidy(f.text)} <Sources sources={f.sources} byAlias={byAlias} inline />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </Block>
          ) : (
            <Block title="Facts" hint="">
              <p className="text-[15px] text-muted">
                Vera didn’t find written facts in your material yet. Screens alone don’t tell the story, so Vera will ask
                you a few questions.
              </p>
            </Block>
          )}
        </div>

        {/* Side: what needs attention, and what was read */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {analysis.issues.length > 0 && (
            <div id="f-fix" className="card scroll-mt-24 p-5">
              <p className="flex items-center gap-2 text-[15px] font-semibold">
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px]">{analysis.issues.length}</span> Worth fixing
              </p>
              <p className="mt-0.5 text-sm text-muted">Things a reviewer would notice in your material.</p>
              <ul className="mt-4 space-y-3">
                {analysis.issues.map((x, i) => (
                  <li key={i} className="rounded-xl bg-accent-soft p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/70">{ISSUE[x.kind]}</p>
                    <p className="mt-1 text-sm leading-relaxed">{x.text}</p>
                    {x.fix && <p className="mt-1.5 text-sm leading-relaxed text-muted">→ {x.fix}</p>}
                    <Sources sources={x.sources} byAlias={byAlias} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.gaps.length > 0 && (
            <div id="f-missing" className="card scroll-mt-24 p-5">
              <p className="text-[15px] font-semibold">Still missing</p>
              <p className="mt-0.5 text-sm text-muted">Vera will ask you about these, right on the page.</p>
              <ul className="mt-4 space-y-3">
                {analysis.gaps.map((g, i) => (
                  <li key={i} className="rounded-xl border border-dashed border-line p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{topicLabel(g.topic)}</p>
                    <p className="mt-1 text-sm leading-relaxed">{g.why}</p>
                    <p className="mt-1.5 text-sm font-medium leading-relaxed">“{g.question}”</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div id="f-read" className="card scroll-mt-24 p-5">
            <p className="text-[15px] font-semibold">What Vera read</p>
            <ul className="mt-3 space-y-3">
              {analysis.items.map((it) => {
                const m = byAlias.get(it.alias);
                return (
                  <li key={it.alias} className="flex gap-3">
                    {m ? <Thumb material={m} preview={previews.get(m.id)} small /> : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        <span className="text-muted">{it.alias}</span> {it.name}
                      </p>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                        {it.error ?? (screens.includes(it) ? it.screen.shows : it.summary)}
                        {!it.error && it.facts.length > 0 && ` · ${it.facts.length} facts`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>

      {/* The next step stays in reach */}
      <div className="sticky bottom-4 z-20 mt-10">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-3xl border border-line bg-white/95 p-3 pl-5 shadow-lift backdrop-blur sm:rounded-full sm:py-2 sm:pl-6 sm:pr-2">
          <p className="text-sm text-muted">
            {analysis.gaps.length > 0
              ? `Vera writes from these findings only, and asks you about the ${analysis.gaps.length} missing ${analysis.gaps.length === 1 ? "part" : "parts"} on the page.`
              : "Vera writes the story and designs the page from these findings only."}
          </p>
          <button type="button" className={btnPrimary} onClick={onContinue}>
            <span aria-hidden>✦</span> Write my case study
          </button>
        </div>
      </div>
    </section>
  );
}

const ISSUE: Record<string, string> = { conflict: "Doesn’t match", typo: "Typo", duplicate: "Repeated", unclear: "Unclear" };

function Block({ id, title, hint, children }: { id?: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div id={id} className="card scroll-mt-24 p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      <div className="mt-5">{children}</div>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
      <ul className="mt-1 space-y-1 text-sm leading-relaxed">
        {items.map((x) => (
          <li key={x}>· {x}</li>
        ))}
      </ul>
    </div>
  );
}

/** Small source chips: M2 · page 3. Hovering one names the item. */
function Sources({ sources, byAlias, inline }: { sources: Source[]; byAlias: Map<string, Material>; inline?: boolean }) {
  if (!sources.length) return null;
  return (
    <span className={`${inline ? "inline-flex" : "mt-3 flex"} flex-wrap gap-1 align-middle`}>
      {sources.map((s, i) => {
        const m = byAlias.get(s.item);
        const name = m ? (m.type === "link" ? m.url : m.name) : s.item;
        return (
          <span
            key={i}
            tabIndex={0}
            title={`${s.item}: ${name}${s.where ? ` · ${s.where}` : ""}`}
            className={`inline-flex h-5 items-center rounded-full border border-line bg-white px-1.5 text-[11px] font-medium text-muted ${focusRing}`}
          >
            {s.item}
            {s.where && <span className="ml-1 font-normal text-quiet">· {s.where.replace(/^section: /, "")}</span>}
          </span>
        );
      })}
    </span>
  );
}

/* ---------- Helpers ---------- */

/** Stray bullets from PDFs ("• 31 of 42…") read better without them */
const tidy = (t: string) => t.replace(/^\s*[•·▪◦-]\s+/, "").replace(/\s+[•▪◦]\s+/g, " · ");

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240_000), // never wait forever: an item that takes this long is marked unread
  }).catch((e) => {
    throw new Error(e?.name === "TimeoutError" ? "This took too long. Try again later." : "Vera couldn’t reach its server.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}
