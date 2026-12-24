"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnPrimary, btnSecondary, focusRing } from "@/components/ui";
import { addAnswer, getDraft, listAnswers, listMaterials, saveAnswer, saveDraft } from "@/lib/db";
import type { Draft, Flag, Sentence, SourcePayload, SourceRef } from "@/lib/draft";
import { SECTIONS, sectionLabel, type SectionKey } from "@/lib/sections";
import type { Answer, Material, Project } from "@/lib/types";

// Screen C · Draft editor with evidence check.
// Left: the six sections. Middle: the selected section. Right: the evidence check.
type Tool = "edit" | "evidence" | "rephrase" | "more";
type Active = { sentenceId: string; tool: Tool } | null;

export default function DraftStep({
  project,
  onContinue,
}: {
  project: Project;
  onContinue: () => void;
}) {
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [writing, setWriting] = useState(false);
  const [checking, setChecking] = useState<SectionKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [practice, setPractice] = useState(false);
  const [section, setSection] = useState<SectionKey>("context");
  const [active, setActive] = useState<Active>(null); // which sentence has a fix open
  const [peek, setPeek] = useState<{ sentenceId: string; ref: SourceRef } | null>(null);
  const [glow, setGlow] = useState<string | null>(null); // sentence just opened from the panel
  const busy = useRef(false);

  /* ---------- Writing the whole draft ---------- */
  const write = useCallback(
    async (a: Answer[], m: Material[]) => {
      if (busy.current) return;
      busy.current = true;
      setWriting(true);
      setError(null);
      try {
        const data = await post("/api/draft", { project: projectInfo(project), sources: toPayload(a, m) });
        setPractice(Boolean(data.practice));
        const now = Date.now();
        setDraft(
          await saveDraft({
            projectId: project.id,
            sections: data.sections,
            flags: data.flags,
            createdAt: now,
            updatedAt: now,
          }),
        );
        setActive(null);
      } catch (e) {
        setError(message(e));
      } finally {
        busy.current = false;
        setWriting(false);
      }
    },
    [project],
  );

  useEffect(() => {
    Promise.all([getDraft(project.id), listAnswers(project.id), listMaterials(project.id)]).then(
      ([d, a, m]) => {
        const usable = a.filter((x) => x.status !== "open");
        setAnswers(usable);
        setMaterials(m);
        setDraft(d ?? null);
        if (!d) write(usable, m);
      },
    );
  }, [project.id, write]);

  /* ---------- Change one section, then re-check it ---------- */
  async function applySection(
    key: SectionKey,
    input: Sentence[],
    opts: { recheck?: boolean; flags?: Flag[]; sources?: SourcePayload } = {},
  ) {
    if (!draft) return;
    let sentences = input.filter((s) => !s.placeholder);
    let fresh: Flag[];
    if (opts.flags) {
      fresh = opts.flags;
    } else if (opts.recheck) {
      setChecking(key);
      try {
        const data = await post("/api/check", {
          sections: { [key]: sentences },
          sources: opts.sources ?? toPayload(answers, materials),
        });
        fresh = data.flags;
      } catch (e) {
        setError(message(e));
        setChecking(null);
        return;
      }
    } else {
      // No AI needed (a sentence was removed): keep the other flags, and flag the section if it's now empty
      fresh = draft.flags.filter(
        (f) => f.section === key && f.status === "open" && sentences.some((s) => s.id === f.sentenceId),
      );
      if (sentences.length === 0) fresh.push(emptyFlag(key));
    }
    if (sentences.length === 0) sentences = input.some((s) => s.placeholder) ? input : [placeholder(key)];

    // A flag this section had before that isn't found again counts as fixed
    const same = (a: Flag, b: Flag) => a.sentenceId === b.sentenceId && a.kind === b.kind;
    const fixed = draft.flags
      .filter((f) => f.section === key && !fresh.some((n) => same(n, f)))
      .map((f) => ({ ...f, status: "fixed" as const }));

    setDraft(
      await saveDraft({
        ...draft,
        sections: { ...draft.sections, [key]: sentences },
        flags: [...draft.flags.filter((f) => f.section !== key), ...fixed, ...fresh],
      }),
    );
    setChecking(null);
    setActive(null);
  }

  // Chip numbers: Q1, Q2… in interview order, M1, M2… in upload order
  const labels = useMemo(() => {
    const map = new Map<string, string>();
    answers.forEach((a, i) => map.set(`answer:${a.id}`, `Q${i + 1}`));
    materials.forEach((m, i) => map.set(`material:${m.id}`, `M${i + 1}`));
    return map;
  }, [answers, materials]);

  /* ---------- Loading and errors ---------- */
  if (draft === undefined || (draft === null && !error)) {
    return (
      <section aria-live="polite" className="max-w-2xl">
        <Heading />
        <div className="mt-10 rounded-3xl border border-line p-8">
          <p className="text-lg font-medium">Writing your draft…</p>
          <p className="mt-2 text-base leading-relaxed text-muted">
            CaseProof is turning your answers into six sections, then checking every sentence
            against your material. This takes about a minute.
          </p>
          <div className="mt-6 space-y-3" aria-hidden>
            {[90, 75, 82, 60].map((w) => (
              <div key={w} className="h-3 animate-pulse rounded-full bg-surface" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </section>
    );
  }
  if (draft === null) {
    return (
      <section className="max-w-2xl">
        <Heading />
        <div className="mt-10 rounded-3xl border border-line p-8">
          <p className="text-lg font-medium">The draft couldn’t be written</p>
          <p className="mt-2 text-base text-muted">{error}</p>
          <button type="button" className={`${btnPrimary} mt-6`} onClick={() => write(answers, materials)}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const order = SECTIONS.map((x) => x.key as SectionKey);
  const openFlags = draft.flags
    .filter((f) => f.status === "open")
    .sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));
  const fixedCount = draft.flags.filter((f) => f.status === "fixed").length;
  const newerAnswers = !writing && answers.some((a) => a.createdAt > draft.createdAt && !a.fromDraft);
  const sentences = draft.sections[section] ?? [];
  const index = order.indexOf(section);

  function pick(key: SectionKey) {
    setSection(key);
    setActive(null);
    setPeek(null);
  }

  function openFlag(f: Flag) {
    pick(f.section);
    const target = f.sentenceId ?? draft!.sections[f.section].find((s) => s.placeholder)?.id;
    if (!target) return;
    setGlow(target);
    setTimeout(() => {
      document.getElementById(`s-${target}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
    setTimeout(() => setGlow((g) => (g === target ? null : g)), 2000);
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Heading />
        <button type="button" className={btnGhost} disabled={writing} onClick={() => write(answers, materials)}>
          {writing ? "Rewriting…" : "Rewrite draft"}
        </button>
      </div>

      {practice && (
        <p className="mt-6 rounded-2xl bg-accent-soft px-4 py-3 text-sm">
          <strong>Practice mode:</strong> each answer becomes a sentence as it is. Add your Claude API key to{" "}
          <code>.env.local</code> for a real draft.
        </p>
      )}
      {newerAnswers && (
        <p className="mt-6 rounded-2xl border border-line px-4 py-3 text-sm">
          You answered more interview questions after this draft was written. <strong>Rewrite draft</strong>{" "}
          includes them, but replaces your edits.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-2xl border border-line px-4 py-3 text-sm">
          {error}
        </p>
      )}

      <div
        className={`mt-10 grid gap-8 lg:grid-cols-[160px_minmax(0,1fr)_280px] ${
          writing ? "pointer-events-none opacity-50" : ""
        }`}
      >
        {/* Left: sections */}
        <nav aria-label="Sections" className="lg:sticky lg:top-8 lg:self-start">
          <ol className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTIONS.map((s) => {
              const count = openFlags.filter((f) => f.section === s.key).length;
              const on = s.key === section;
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => pick(s.key)}
                    aria-current={on ? "true" : undefined}
                    className={`flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-left text-[15px] transition ${focusRing} ${
                      on ? "bg-foreground font-medium text-white" : "hover:bg-surface"
                    }`}
                  >
                    {s.label}
                    {count > 0 && (
                      <span
                        aria-label={`${count} open`}
                        className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-foreground"
                      >
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Middle: the selected section */}
        <article className="min-w-0" aria-busy={checking === section}>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">{sectionLabel(section)}</h2>
            {checking === section && (
              <p className="text-sm text-muted" aria-live="polite">
                Checking evidence…
              </p>
            )}
          </div>

          <div className={`mt-6 space-y-3 ${checking === section ? "opacity-60" : ""}`}>
            {sentences.map((s) => (
              <SentenceBlock
                key={s.id}
                sentence={s}
                section={section}
                flag={openFlags.find((f) =>
                  s.placeholder ? f.section === section && f.kind === "empty" : f.sentenceId === s.id,
                )}
                glow={glow === s.id}
                active={active?.sentenceId === s.id ? active.tool : null}
                onTool={(tool) => setActive(tool ? { sentenceId: s.id, tool } : null)}
                labels={labels}
                peekRef={peek?.sentenceId === s.id ? peek.ref : null}
                onChip={(ref) =>
                  setPeek((cur) => (cur?.sentenceId === s.id && cur.ref === ref ? null : { sentenceId: s.id, ref }))
                }
                answers={answers}
                materials={materials}
                project={project}
                busy={checking !== null}
                onSave={(text, sources) =>
                  applySection(
                    section,
                    sentences.map((x) => (x.id === s.id ? { ...x, text, sources, placeholder: undefined } : x)),
                    { recheck: true },
                  )
                }
                onRemove={() => applySection(section, sentences.filter((x) => x.id !== s.id))}
                onAnswered={async (answer) => {
                  // The new answer becomes evidence
                  const all = [...answers, answer];
                  setAnswers(all);
                  const sources = toPayload(all, materials);
                  if (s.placeholder) {
                    // Empty section: write just this section from the answers
                    setChecking(section);
                    try {
                      const data = await post("/api/draft", { project: projectInfo(project), sources, section });
                      await applySection(section, data.sections[section], { flags: data.flags });
                    } catch (e) {
                      setError(message(e));
                      setChecking(null);
                    }
                  } else {
                    const list = sentences.map((x) =>
                      x.id === s.id ? { ...x, sources: [...x.sources, `answer:${answer.id}` as SourceRef] } : x,
                    );
                    await applySection(section, list, { recheck: true, sources });
                  }
                }}
              />
            ))}
          </div>

          <AddSentence
            key={section}
            disabled={checking !== null}
            labels={labels}
            answers={answers}
            materials={materials}
            onAdd={(text, sources) =>
              applySection(section, [...sentences, { id: crypto.randomUUID(), text, sources }], { recheck: true })
            }
          />

          <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-5">
            {index > 0 ? (
              <button type="button" className={btnGhost} onClick={() => pick(order[index - 1])}>
                ← {sectionLabel(order[index - 1])}
              </button>
            ) : (
              <span />
            )}
            {index < order.length - 1 && (
              <button type="button" className={btnGhost} onClick={() => pick(order[index + 1])}>
                {sectionLabel(order[index + 1])} →
              </button>
            )}
          </div>
        </article>

        {/* Right: evidence check */}
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-3xl border border-line p-6">
            <h2 className="text-base font-semibold">Evidence check</h2>
            <p className="mt-1 text-sm text-muted" aria-live="polite">
              {openFlags.length === 0
                ? "Every sentence is backed by your answers or material."
                : `${openFlags.length} ${openFlags.length === 1 ? "thing" : "things"} your sources don’t back up yet`}
            </p>
            {fixedCount > 0 && <p className="mt-2 text-sm font-medium">✓ {fixedCount} fixed</p>}
            {openFlags.length > 0 && (
              <ul className="mt-5 space-y-3">
                {openFlags.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => openFlag(f)}
                      className={`w-full rounded-2xl bg-accent-soft p-4 text-left transition hover:bg-accent/40 ${focusRing}`}
                    >
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                        {sectionLabel(f.section)}
                      </span>
                      {f.kind === "unsupported" && (
                        <span className="mt-1.5 line-clamp-2 block text-sm font-medium">“{f.claim}”</span>
                      )}
                      <span className="mt-1.5 block text-sm leading-relaxed">{f.reason}</span>
                      <span className="mt-2 block text-sm font-medium underline underline-offset-4">Fix it</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      <div className="mt-14 flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <button type="button" className={btnPrimary} onClick={onContinue} disabled={writing || checking !== null}>
          Continue to export →
        </button>
        {openFlags.length > 0 && (
          <p className="text-sm text-muted">
            {openFlags.length} still open. You can export anyway, and you’ll see them before you download.
          </p>
        )}
      </div>
    </section>
  );
}

function Heading() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold tracking-tight">Review your draft</h1>
      <p className="mt-2 text-base leading-relaxed text-muted">
        Every sentence shows where it comes from. Yellow marks what your material doesn’t back up yet.
      </p>
    </div>
  );
}

/* ---------- One sentence: text, source chips and its fixes ---------- */
function SentenceBlock({
  sentence,
  section,
  flag,
  glow,
  active,
  onTool,
  labels,
  peekRef,
  onChip,
  answers,
  materials,
  project,
  busy,
  onSave,
  onRemove,
  onAnswered,
}: {
  sentence: Sentence;
  section: SectionKey;
  flag?: Flag;
  glow: boolean;
  active: Tool | null;
  onTool: (tool: Tool | null) => void;
  labels: Map<string, string>;
  peekRef: SourceRef | null;
  onChip: (ref: SourceRef) => void;
  answers: Answer[];
  materials: Material[];
  project: Project;
  busy: boolean;
  onSave: (text: string, sources: SourceRef[]) => void;
  onRemove: () => void;
  onAnswered: (answer: Answer) => void;
}) {
  const fix = (tool: Tool, label: string, disabled = false, hint?: string) => (
    <button
      type="button"
      disabled={busy || disabled}
      title={hint}
      onClick={() => onTool(active === tool ? null : tool)}
      aria-pressed={active === tool}
      className={`inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition ${focusRing} disabled:cursor-not-allowed disabled:border-line disabled:bg-line disabled:text-muted ${
        active === tool ? "bg-foreground text-white" : "border border-foreground/25 bg-white hover:border-foreground"
      }`}
    >
      {label}
    </button>
  );
  const answerMore = active === "more" && (
    <AnswerMore
      project={project}
      answers={answers}
      materials={materials}
      section={section}
      flag={flag}
      onCancel={() => onTool(null)}
      onDone={onAnswered}
    />
  );
  const ring = glow ? "ring-2 ring-foreground" : "";

  /* Empty section */
  if (sentence.placeholder) {
    return (
      <div id={`s-${sentence.id}`} className={`rounded-2xl border border-dashed border-line p-5 transition ${ring}`}>
        <p className="flex flex-wrap items-center gap-2 text-base">
          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold">Missing</span>
          <span className="text-muted">Nothing in your answers covers {sectionLabel(section).toLowerCase()} yet.</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {fix("more", "Answer more")}
          {fix("edit", "Write it yourself")}
        </div>
        {answerMore}
        {active === "edit" && (
          <SentenceEditor
            initialText=""
            initialSources={[]}
            labels={labels}
            answers={answers}
            materials={materials}
            focus="text"
            onCancel={() => onTool(null)}
            onSave={onSave}
          />
        )}
      </div>
    );
  }

  return (
    <div
      id={`s-${sentence.id}`}
      className={`group rounded-2xl px-4 py-3 transition ${flag ? "bg-accent-soft" : "hover:bg-surface/60"} ${ring}`}
    >
      <p className="text-[17px] leading-relaxed">
        {sentence.text}
        <span className="ml-2 inline-flex flex-wrap gap-1.5 align-middle">
          {sentence.sources.map((ref) => (
            <button
              key={ref}
              type="button"
              onClick={() => onChip(ref)}
              aria-expanded={peekRef === ref}
              title="Show source"
              className={`inline-flex h-6 items-center rounded-full border px-2 text-xs font-medium transition ${focusRing} ${
                peekRef === ref
                  ? "border-foreground bg-foreground text-white"
                  : "border-line bg-white text-foreground hover:border-foreground"
              }`}
            >
              {labels.get(ref) ?? "?"}
            </button>
          ))}
          {sentence.sources.length === 0 && (
            <span className="inline-flex h-6 items-center rounded-full bg-accent px-2 text-xs font-medium">No source</span>
          )}
        </span>
      </p>

      {peekRef && <SourcePeek refId={peekRef} answers={answers} materials={materials} label={labels.get(peekRef)} />}

      {flag ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted">{flag.reason}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {fix("evidence", "Add evidence")}
            {fix("rephrase", "Rephrase", !flag.rewrite, flag.rewrite ? undefined : "Nothing here can be kept as it is")}
            {fix("more", "Answer more")}
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className="mx-1 h-5 w-px bg-line" aria-hidden />
              <TextButton onClick={() => onTool(active === "edit" ? null : "edit")} disabled={busy}>
                Edit
              </TextButton>
              <TextButton onClick={onRemove} disabled={busy}>
                Remove
              </TextButton>
            </span>
          </div>
        </>
      ) : (
        active === null && (
          <div className="mt-1 flex gap-3 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
            <TextButton onClick={() => onTool("edit")} disabled={busy}>
              Edit
            </TextButton>
            <TextButton onClick={onRemove} disabled={busy}>
              Remove
            </TextButton>
          </div>
        )
      )}

      {(active === "edit" || active === "evidence") && (
        <SentenceEditor
          initialText={sentence.text}
          initialSources={sentence.sources}
          labels={labels}
          answers={answers}
          materials={materials}
          focus={active === "edit" ? "text" : "sources"}
          onCancel={() => onTool(null)}
          onSave={onSave}
        />
      )}
      {active === "rephrase" && flag?.rewrite && (
        <div className="mt-3 rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">A softer, honest version</p>
          <p className="mt-2 text-[17px] leading-relaxed">{flag.rewrite}</p>
          <p className="mt-1 text-sm text-muted">It only says what your sources show. You decide.</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className={btnSecondary} onClick={() => onSave(flag.rewrite!, sentence.sources)}>
              Use this
            </button>
            <button type="button" className={btnGhost} onClick={() => onTool(null)}>
              Keep mine
            </button>
          </div>
        </div>
      )}
      {answerMore}
    </div>
  );
}

function TextButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded px-1 text-sm text-muted underline-offset-4 transition hover:text-foreground hover:underline disabled:opacity-40 ${focusRing}`}
    >
      {children}
    </button>
  );
}

/* ---------- Edit the text and pick its evidence ---------- */
function SentenceEditor({
  initialText,
  initialSources,
  labels,
  answers,
  materials,
  focus,
  onCancel,
  onSave,
}: {
  initialText: string;
  initialSources: SourceRef[];
  labels: Map<string, string>;
  answers: Answer[];
  materials: Material[];
  focus: "text" | "sources";
  onCancel: () => void;
  onSave: (text: string, sources: SourceRef[]) => void;
}) {
  const [text, setText] = useState(initialText);
  const [sources, setSources] = useState<SourceRef[]>(initialSources);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const sourcesRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (focus === "text") textRef.current?.focus();
    else sourcesRef.current?.querySelector("button")?.focus();
  }, [focus]);

  const toggle = (ref: SourceRef) =>
    setSources((list) => (list.includes(ref) ? list.filter((r) => r !== ref) : [...list, ref]));
  const items: { ref: SourceRef; title: string }[] = [
    ...answers
      .filter((a) => a.status === "answered")
      .map((a) => ({ ref: `answer:${a.id}` as SourceRef, title: a.text || a.question })),
    ...materials.map((m) => ({ ref: `material:${m.id}` as SourceRef, title: m.caption || m.name })),
  ];
  const canSave = text.trim().length > 0;

  return (
    <div className="mt-3 rounded-xl border border-line bg-white p-4">
      <label htmlFor="sentence-text" className="text-sm font-medium">
        Sentence
      </label>
      <textarea
        id="sentence-text"
        ref={textRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="Write what actually happened…"
        className={`mt-2 w-full resize-y rounded-xl border border-line px-3 py-2.5 text-base leading-relaxed ${focusRing}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSave) onSave(text.trim(), sources);
        }}
      />

      <fieldset ref={sourcesRef} className="mt-4">
        <legend className="text-sm font-medium">Evidence</legend>
        <p className="text-sm text-muted">Pick the answers and items that show this is true.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {items.map(({ ref, title }) => {
            const on = sources.includes(ref);
            return (
              <button
                key={ref}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(ref)}
                title={title}
                className={`inline-flex h-9 max-w-[260px] items-center gap-1.5 rounded-full border px-3 text-sm transition ${focusRing} ${
                  on ? "border-foreground bg-foreground text-white" : "border-line hover:border-foreground"
                }`}
              >
                <span className="font-semibold">
                  {on ? "✓ " : ""}
                  {labels.get(ref)}
                </span>
                <span className={`truncate ${on ? "text-white/80" : "text-muted"}`}>{title}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} disabled={!canSave} onClick={() => onSave(text.trim(), sources)}>
          Save and check
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Cancel
        </button>
        {sources.length === 0 && canSave && <p className="text-sm text-muted">Without evidence it stays flagged.</p>}
      </div>
    </div>
  );
}

/* ---------- One follow-up question about the gap ---------- */
function AnswerMore({
  project,
  answers,
  materials,
  section,
  flag,
  onCancel,
  onDone,
}: {
  project: Project;
  answers: Answer[];
  materials: Material[];
  section: SectionKey;
  flag?: Flag;
  onCancel: () => void;
  onDone: (answer: Answer) => void;
}) {
  const [question, setQuestion] = useState<{ question: string; options: string[]; materialId: string | null } | null>(
    null,
  );
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    post("/api/interview", {
      project: projectInfo(project),
      materials: materials.map(({ id, type, name, caption, text }) => ({ id, type, name, caption, text })),
      answers: answers.map((a) => ({
        question: a.question,
        section: a.section,
        answer: a.text,
        skipped: a.status === "skipped",
      })),
      focus: {
        section,
        claim: flag?.kind === "unsupported" ? flag.claim : null,
        reason: flag?.reason ?? `${sectionLabel(section)} is empty.`,
      },
    })
      .then((d) => setQuestion({ question: d.question, options: d.options ?? [], materialId: d.materialId }))
      .catch((e) => setError(message(e)));
  }, [project, answers, materials, section, flag]);

  const canSend = picked.length > 0 || own.trim().length > 0;

  async function send() {
    if (!question || !canSend) return;
    setSaving(true);
    const added = await addAnswer({
      projectId: project.id,
      question: question.question,
      section,
      materialId: question.materialId,
      options: question.options,
      fromDraft: true,
    });
    const text = [picked.join(", "), own.trim()].filter(Boolean).join(". ");
    const saved = await saveAnswer(added.id, { text, picked, status: "answered" });
    onDone(saved ?? { ...added, text, picked, status: "answered" });
  }

  return (
    <div className="mt-3 rounded-xl border border-line bg-white p-4" aria-live="polite">
      {error && <p className="text-sm">{error}</p>}
      {!question && !error && <p className="text-sm text-muted">Thinking of a question…</p>}
      {question && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Follow-up question</p>
          <p className="mt-2 text-lg font-medium leading-snug">{question.question}</p>
          {question.options.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {question.options.map((o) => {
                const on = picked.includes(o);
                return (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== o) : [...p, o]))}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition ${focusRing} ${
                      on ? "border-foreground bg-foreground text-white" : "border-line hover:border-foreground"
                    }`}
                  >
                    {on && <span aria-hidden>✓</span>}
                    {o}
                  </button>
                );
              })}
            </div>
          )}
          <label htmlFor="more-answer" className="mt-4 block text-sm text-muted">
            Add your own answer or details
          </label>
          <textarea
            id="more-answer"
            value={own}
            onChange={(e) => setOwn(e.target.value)}
            rows={3}
            placeholder="In your own words, with what actually happened…"
            className={`mt-2 w-full resize-y rounded-xl border border-line px-3 py-2.5 text-base leading-relaxed ${focusRing}`}
          />
          <div className="mt-4 flex gap-2">
            <button type="button" className={btnSecondary} disabled={!canSend || saving} onClick={send}>
              {saving ? "Saving…" : "Save answer"}
            </button>
            <button type="button" className={btnGhost} onClick={onCancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Add a new sentence to the section ---------- */
function AddSentence({
  disabled,
  labels,
  answers,
  materials,
  onAdd,
}: {
  disabled: boolean;
  labels: Map<string, string>;
  answers: Answer[];
  materials: Material[];
  onAdd: (text: string, sources: SourceRef[]) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`mt-4 rounded px-4 text-sm font-medium text-muted transition hover:text-foreground disabled:opacity-40 ${focusRing}`}
      >
        + Add a sentence
      </button>
    );
  }
  return (
    <SentenceEditor
      initialText=""
      initialSources={[]}
      labels={labels}
      answers={answers}
      materials={materials}
      focus="text"
      onCancel={() => setOpen(false)}
      onSave={(t, s) => {
        setOpen(false);
        onAdd(t, s);
      }}
    />
  );
}

/* ---------- Show the source behind a chip ---------- */
function SourcePeek({
  refId,
  answers,
  materials,
  label,
}: {
  refId: SourceRef;
  answers: Answer[];
  materials: Material[];
  label?: string;
}) {
  const [kind, id] = refId.split(":");
  const material = kind === "material" ? materials.find((m) => m.id === id) : undefined;
  const answer = kind === "answer" ? answers.find((a) => a.id === id) : undefined;
  const url = useMemo(() => (material?.file ? URL.createObjectURL(material.file) : null), [material]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  return (
    <div className="mt-3 rounded-xl border border-line bg-white p-4 text-sm">
      {answer && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label} · Interview answer</p>
          <p className="mt-2 font-medium">{answer.question}</p>
          <p className="mt-1 leading-relaxed text-muted">{answer.status === "skipped" ? "Skipped" : answer.text}</p>
        </>
      )}
      {material && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {label} · {material.type === "image" ? "Image" : "Note"}
          </p>
          <p className="mt-2 font-medium">{material.name}</p>
          {material.caption && <p className="mt-1 text-muted">{material.caption}</p>}
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={material.caption || material.name} className="mt-3 max-h-48 rounded-lg border border-line" />
          )}
          {material.text && (
            <p className="mt-2 line-clamp-6 whitespace-pre-line leading-relaxed text-muted">{material.text}</p>
          )}
        </>
      )}
      {!answer && !material && <p className="text-muted">This source was removed.</p>}
    </div>
  );
}

/* ---------- Helpers ---------- */
async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

const projectInfo = (p: Project) => ({ name: p.name, role: p.role, timeframe: p.timeframe });

function placeholder(key: SectionKey): Sentence {
  return {
    id: crypto.randomUUID(),
    text: `[Add something about ${sectionLabel(key).toLowerCase()}]`,
    sources: [],
    placeholder: true,
  };
}

function emptyFlag(key: SectionKey): Flag {
  return {
    id: crypto.randomUUID(),
    section: key,
    sentenceId: null,
    kind: "empty",
    claim: sectionLabel(key),
    reason: `${sectionLabel(key)} is empty.`,
    suggestion: "Answer a question about it, or write it yourself.",
    rewrite: "",
    status: "open",
  };
}

function toPayload(answers: Answer[], materials: Material[]): SourcePayload {
  return {
    answers: answers.map((a) => ({
      id: a.id,
      question: a.question,
      section: a.section,
      text: a.text,
      skipped: a.status === "skipped",
      materialId: a.materialId,
    })),
    materials: materials.map(({ id, type, name, caption, text }) => ({ id, type, name, caption, text })),
  };
}
