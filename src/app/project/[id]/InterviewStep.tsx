"use client";

import Title from "@/components/Title";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnPrimary, btnSecondary, focusRing } from "@/components/ui";
import { addAnswer, listAnswers, listMaterials, saveAnswer } from "@/lib/db";
import { beatOf, phaseLabel, sectionLabel, structureOf, type Phase } from "@/lib/sections";
import {
  interviewLength,
  type Answer,
  type Material,
  type Project,
} from "@/lib/types";

// Screen B · AI interview: one question at a time.
export default function InterviewStep({
  project,
  onContinue,
}: {
  project: Project;
  onContinue: () => void;
}) {
  const [answers, setAnswers] = useState<Answer[] | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [polishing, setPolishing] = useState<string | null>(null); // answer being written up
  const [extra, setExtra] = useState(false); // "ask one more" after the planned length
  const fetching = useRef(false);

  const open = answers?.find((a) => a.status === "open") ?? null;
  const done = (answers ?? []).filter((a) => a.status !== "open");
  const { length: INTERVIEW_LENGTH, max: INTERVIEW_MAX } = interviewLength(project);
  const target = extra ? Math.min(done.length + 1, INTERVIEW_MAX) : INTERVIEW_LENGTH;
  const finished = answers !== null && !open && done.length >= target;

  const askNext = useCallback(
    async (history: Answer[], mats: Material[]) => {
      if (fetching.current) return;
      fetching.current = true;
      setAsking(true);
      setError(null);
      try {
        const res = await fetch("/api/interview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project: { name: project.name, role: project.role, timeframe: project.timeframe },
            structure: project.structure,
            phases: project.phases,
            materials: mats.map(({ id, type, name, caption, text }) => ({
              id,
              type,
              name,
              caption,
              text,
            })),
            answers: history
              .filter((a) => a.status !== "open")
              .map((a) => ({
                question: a.question,
                section: a.section,
                phase: a.phase,
                answer: a.text,
                skipped: a.status === "skipped",
              })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
        const added = await addAnswer({
          projectId: project.id,
          question: data.question,
          section: data.section,
          phase: data.phase ?? undefined,
          materialId: data.materialId,
          options: Array.isArray(data.options) ? data.options : [],
        });
        setAnswers((list) => [...(list ?? []), added]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        fetching.current = false;
        setAsking(false);
      }
    },
    [project],
  );

  // Load what's saved, and ask the first question if there is none.
  useEffect(() => {
    Promise.all([listAnswers(project.id), listMaterials(project.id)]).then(([a, m]) => {
      setAnswers(a);
      setMaterials(m);
      const answered = a.filter((x) => x.status !== "open").length;
      if (!a.some((x) => x.status === "open") && answered < INTERVIEW_LENGTH) askNext(a, m);
    });
  }, [project.id, askNext, INTERVIEW_LENGTH]);

  async function respond(status: "answered" | "skipped") {
    if (!open || !answers) return;
    // The quick answer = the picked options, then the designer's own words.
    const own = draft.trim();
    const quick = [picked.join(", "), own].filter(Boolean).join(". ");
    const saved = await saveAnswer(open.id, {
      status,
      picked: status === "answered" ? picked : [],
      text: status === "answered" ? quick : "",
    });
    if (!saved) return;
    const list = answers.map((a) => (a.id === saved.id ? saved : a));
    setAnswers(list);
    setDraft("");
    setPicked([]);
    if (status === "answered") polish(saved, picked, own);
    const count = list.filter((a) => a.status !== "open").length;
    if (count < (extra ? count : INTERVIEW_LENGTH)) askNext(list, materials);
    else setExtra(false);
  }

  // AI writes the answer up as 1–2 sentences, in the background. The designer can undo it.
  async function polish(answer: Answer, pickedNow: string[], own: string) {
    setPolishing(answer.id);
    try {
      const res = await fetch("/api/polish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: { name: project.name, role: project.role, timeframe: project.timeframe },
          question: answer.question,
          section: answer.section,
          picked: pickedNow,
          own,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.text || data.text === answer.text) return;
      const saved = await saveAnswer(answer.id, { text: data.text, raw: answer.text });
      if (saved) setAnswers((l) => (l ?? []).map((a) => (a.id === saved.id ? saved : a)));
    } catch {
      // Keeping the designer's own words is fine
    } finally {
      setPolishing((cur) => (cur === answer.id ? null : cur));
    }
  }

  async function keepMine(id: string) {
    const a = answers?.find((x) => x.id === id);
    if (!a?.raw) return;
    const saved = await saveAnswer(id, { text: a.raw, raw: undefined });
    if (saved) setAnswers((l) => (l ?? []).map((x) => (x.id === id ? saved : x)));
  }

  function askOneMore() {
    if (!answers) return;
    setExtra(true);
    askNext(answers, materials);
  }

  async function edit(id: string, text: string) {
    const saved = await saveAnswer(id, { text, raw: undefined, status: text.trim() ? "answered" : "skipped" });
    if (saved) setAnswers((list) => (list ?? []).map((a) => (a.id === id ? saved : a)));
  }

  const about = useMemo(
    () => materials.find((m) => m.id === open?.materialId) ?? null,
    [materials, open],
  );

  if (answers === null) return null;

  const number = done.length + 1;
  // The story's beats, in order, for this project's structure
  const storyBeats = [...new Set(structureOf(project.structure).sections.map(beatOf))];
  const lastSection = open?.section ?? done[done.length - 1]?.section;
  const currentBeat = lastSection ? Math.max(0, storyBeats.indexOf(beatOf(lastSection))) : 0;
  const lastAnswered = [...done].reverse().find((a) => a.status === "answered") ?? null;
  const canSend = picked.length > 0 || draft.trim().length > 0;
  const options = open?.options ?? [];

  function toggle(option: string) {
    setPicked((list) =>
      list.includes(option) ? list.filter((o) => o !== option) : [...list, option],
    );
  }

  return (
    <section>
      <Title quiet="one question at a time">Tell your story</Title>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
        Tell it like you’d tell a friend: what happened, what was hard, what you decided. Pick a
        quick answer or use your own words. Don’t know? Skip it: Vera never fills in gaps for you.
      </p>

      {/* Story map: where this question sits in the arc of the story */}
      <ol className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" aria-label="Story map">
        {storyBeats.map((b, i) => {
          const state = finished || i < currentBeat ? "done" : i === currentBeat ? "now" : "next";
          return (
            <li key={b} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden className="text-line">→</span>}
              <span
                aria-current={state === "now" ? "step" : undefined}
                className={
                  state === "now" ? "font-medium text-foreground" : state === "done" ? "text-moss" : "text-quiet"
                }
              >
                {state === "done" && <span aria-hidden>✓ </span>}
                {b}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Progress: one segment per question */}
      <div className="mt-4 flex max-w-md items-center gap-4">
        <div
          className="flex flex-1 gap-1"
          role="progressbar"
          aria-label="Interview progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(target, number)}
          aria-valuenow={done.length}
        >
          {Array.from({ length: Math.max(target, finished ? done.length : number) }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i < done.length
                  ? done[i]?.status === "skipped"
                    ? "bg-foreground/25"
                    : "bg-foreground"
                  : i === done.length && !finished
                    ? "bg-brand"
                    : "bg-line"
              }`}
            />
          ))}
        </div>
        <p className="shrink-0 text-sm font-medium text-muted">
          {finished
            ? `${done.length} answered`
            : `Question ${Math.min(number, INTERVIEW_MAX)} of ${Math.max(target, number)}`}
        </p>
      </div>

      {/* The last answer, written up by AI */}
      {lastAnswered && (lastAnswered.raw || polishing === lastAnswered.id) && !finished && (
        <div className="mt-8 max-w-3xl rounded-2xl bg-surface px-5 py-4" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {polishing === lastAnswered.id ? "Writing up your last answer…" : "Your last answer, written up"}
          </p>
          {lastAnswered.raw && (
            <>
              <p className="mt-2 text-base leading-relaxed">{lastAnswered.text}</p>
              <p className="mt-2 text-sm text-muted">
                Only your words, made clearer. Nothing added.{" "}
                <button
                  type="button"
                  onClick={() => keepMine(lastAnswered.id)}
                  className={`rounded font-medium text-foreground underline underline-offset-4 ${focusRing}`}
                >
                  Keep my words
                </button>
              </p>
            </>
          )}
        </div>
      )}

      {/* Current question */}
      {!finished && (
        <div className={`mt-8 grid gap-6 ${about ? "lg:grid-cols-[1fr_280px]" : "max-w-3xl"}`}>
          <div className="card p-6 sm:p-8">
            {asking && !open && <p className="text-base text-muted">Thinking of a question…</p>}
            {error && !open && (
              <div role="alert">
                <p className="text-base">{error}</p>
                <button
                  className={`${btnSecondary} mt-4`}
                  onClick={() => askNext(answers, materials)}
                >
                  Try again
                </button>
              </div>
            )}
            {open && (
              <>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  <span className="text-brand">{beatOf(open.section)}</span> · {sectionLabel(open.section)}
                  {open.phase && <> · {phaseLabel(open.phase, project.phases)}</>}
                </p>
                <h2 className="mt-2 text-2xl font-semibold leading-snug tracking-tight">
                  {open.question}
                </h2>
                {options.length > 0 && (
                  <div className="mt-6">
                    <p id="options-hint" className="text-sm text-muted">
                      Pick any that fit
                    </p>
                    <div
                      className="mt-3 flex flex-wrap gap-2"
                      role="group"
                      aria-describedby="options-hint"
                    >
                      {options.map((o) => {
                        const on = picked.includes(o);
                        return (
                          <button
                            key={o}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(o)}
                            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-left text-[15px] transition ${focusRing} ${
                              on
                                ? "border-foreground bg-foreground text-white"
                                : "border-line bg-white text-foreground hover:border-foreground"
                            }`}
                          >
                            {on && <span aria-hidden>✓</span>}
                            {o}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <label htmlFor="answer" className="mt-6 block text-sm text-muted">
                  {options.length > 0
                    ? "Add your own answer or details (optional if you picked one)"
                    : "Your answer"}
                </label>
                <textarea
                  id="answer"
                  rows={4}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSend)
                      respond("answered");
                  }}
                  placeholder="In your own words, with what actually happened…"
                  className="mt-2 w-full resize-y rounded-xl border border-line px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10"
                />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    className={btnPrimary}
                    disabled={!canSend}
                    onClick={() => respond("answered")}
                  >
                    Next question →
                  </button>
                  <button className={btnGhost} onClick={() => respond("skipped")}>
                    Skip: I don’t know
                  </button>
                  <span className="hidden text-xs text-muted sm:inline">⌘ + Enter to send</span>
                </div>
              </>
            )}
          </div>

          {about && <AboutCard item={about} />}
        </div>
      )}

      {/* Finished */}
      {finished && (
        <div className="mt-8 card p-8">
          <h2 className="text-2xl font-semibold tracking-tight">That’s your story, for now</h2>
          <p className="mt-2 text-base text-muted">
            You answered {done.filter((a) => a.status === "answered").length} questions
            and skipped {done.filter((a) => a.status === "skipped").length}. Skipped
            topics will show up as gaps in your draft, never as made-up text.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className={btnPrimary} onClick={onContinue}>
              Shape my story →
            </button>
            {done.length < INTERVIEW_MAX && (
              <button className={btnGhost} onClick={askOneMore}>
                Ask me one more
              </button>
            )}
          </div>
        </div>
      )}

      {/* Earlier answers, editable */}
      {done.length > 0 && (
        <div className="mt-12">
          <h2 className="text-lg font-semibold">Your answers</h2>
          <ol className="card mt-4 divide-y divide-line px-6">
            {done.map((a, i) => (
              <EarlierAnswer key={a.id} index={i + 1} answer={a} phases={project.phases} onSave={edit} />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function AboutCard({ item }: { item: Material }) {
  const url = useMemo(() => (item.file ? URL.createObjectURL(item.file) : null), [item.file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <aside className="self-start rounded-3xl bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Asking about</p>
      <div className="mt-3 overflow-hidden rounded-2xl border-4 border-accent bg-white">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={item.caption || item.name} className="h-40 w-full object-cover" />
        ) : (
          <p className="line-clamp-6 h-40 px-3 py-2 text-sm leading-relaxed text-muted">
            {item.text}
          </p>
        )}
      </div>
      <p className="mt-3 text-sm font-semibold">{item.name}</p>
      {item.caption && <p className="mt-1 text-sm text-muted">{item.caption}</p>}
    </aside>
  );
}

function EarlierAnswer({
  index,
  answer,
  phases,
  onSave,
}: {
  index: number;
  answer: Answer;
  phases?: Phase[];
  onSave: (id: string, text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(answer.text);

  return (
    <li className="py-5">
      <p className="text-sm text-muted">
        {index}. {sectionLabel(answer.section)}
        {answer.phase && <> › {phaseLabel(answer.phase, phases)}</>}
      </p>
      <p className="mt-1 text-base font-semibold">{answer.question}</p>
      {editing ? (
        <div className="mt-3">
          <textarea
            aria-label={`Edit answer ${index}`}
            autoFocus
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-xl border border-line px-4 py-3 text-base outline-none focus:border-foreground"
          />
          <div className="mt-2 flex gap-2">
            <button
              className={btnSecondary}
              onClick={() => {
                onSave(answer.id, text);
                setEditing(false);
              }}
            >
              Save
            </button>
            <button
              className={btnGhost}
              onClick={() => {
                setText(answer.text);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-1 flex items-start justify-between gap-4">
          <div>
            <p className={`text-base leading-relaxed ${answer.status === "skipped" ? "text-muted italic" : ""}`}>
              {answer.status === "skipped" ? "Skipped" : answer.text}
            </p>
            {answer.raw && (
              <p className="mt-1 text-sm text-muted">
                Written up by AI from: “{answer.raw}”
              </p>
            )}
          </div>
          <button className={btnGhost} onClick={() => setEditing(true)}>
            Edit
          </button>
        </div>
      )}
    </li>
  );
}
