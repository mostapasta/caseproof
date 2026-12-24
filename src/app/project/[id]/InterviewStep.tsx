"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnPrimary, btnSecondary, focusRing } from "@/components/ui";
import { addAnswer, listAnswers, listMaterials, saveAnswer } from "@/lib/db";
import { sectionLabel } from "@/lib/sections";
import {
  INTERVIEW_LENGTH,
  INTERVIEW_MAX,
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
  const [practice, setPractice] = useState(false);
  const [extra, setExtra] = useState(false); // "ask one more" after the planned length
  const fetching = useRef(false);

  const open = answers?.find((a) => a.status === "open") ?? null;
  const done = (answers ?? []).filter((a) => a.status !== "open");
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
                answer: a.text,
                skipped: a.status === "skipped",
              })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
        setPractice(Boolean(data.practice));
        const added = await addAnswer({
          projectId: project.id,
          question: data.question,
          section: data.section,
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
  }, [project.id, askNext]);

  async function respond(status: "answered" | "skipped") {
    if (!open || !answers) return;
    // The full answer = the picked options, then the designer's own words.
    const own = draft.trim();
    const text = [picked.join(", "), own].filter(Boolean).join(". ");
    const saved = await saveAnswer(open.id, {
      status,
      picked: status === "answered" ? picked : [],
      text: status === "answered" ? text : "",
    });
    if (!saved) return;
    const list = answers.map((a) => (a.id === saved.id ? saved : a));
    setAnswers(list);
    setDraft("");
    setPicked([]);
    const count = list.filter((a) => a.status !== "open").length;
    if (count < (extra ? count : INTERVIEW_LENGTH)) askNext(list, materials);
    else setExtra(false);
  }

  function askOneMore() {
    if (!answers) return;
    setExtra(true);
    askNext(answers, materials);
  }

  async function edit(id: string, text: string) {
    const saved = await saveAnswer(id, { text, status: text.trim() ? "answered" : "skipped" });
    if (saved) setAnswers((list) => (list ?? []).map((a) => (a.id === id ? saved : a)));
  }

  const about = useMemo(
    () => materials.find((m) => m.id === open?.materialId) ?? null,
    [materials, open],
  );

  if (answers === null) return null;

  const number = done.length + 1;
  const canSend = picked.length > 0 || draft.trim().length > 0;
  const options = open?.options ?? [];

  function toggle(option: string) {
    setPicked((list) =>
      list.includes(option) ? list.filter((o) => o !== option) : [...list, option],
    );
  }

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Tell the story behind it</h1>
        <p className="text-sm font-medium text-muted">
          {finished
            ? `${done.length} questions answered`
            : `Question ${Math.min(number, INTERVIEW_MAX)} of ${Math.max(target, number)}`}
        </p>
      </div>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted">
        Answer in your own words. If you don’t know, skip it: CaseProof never fills
        in gaps for you.
      </p>

      {practice && (
        <p className="mt-6 rounded-xl bg-accent-soft px-4 py-3 text-sm">
          <span className="font-semibold">Practice mode:</span> these are sample
          questions. Add your Claude API key to <code>.env.local</code> for real AI questions.
        </p>
      )}

      {/* Current question */}
      {!finished && (
        <div className={`mt-8 grid gap-6 ${about ? "lg:grid-cols-[1fr_280px]" : "max-w-3xl"}`}>
          <div className="rounded-3xl border border-line p-6 sm:p-8">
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
                  {sectionLabel(open.section)}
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
        <div className="mt-8 rounded-3xl border border-line p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Interview done</h2>
          <p className="mt-2 text-base text-muted">
            You answered {done.filter((a) => a.status === "answered").length} questions
            and skipped {done.filter((a) => a.status === "skipped").length}. Skipped
            topics will show up as gaps in your draft, never as made-up text.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className={btnPrimary} onClick={onContinue}>
              Build my draft →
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
          <ol className="mt-4 divide-y divide-line border-y border-line">
            {done.map((a, i) => (
              <EarlierAnswer key={a.id} index={i + 1} answer={a} onSave={edit} />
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
  onSave,
}: {
  index: number;
  answer: Answer;
  onSave: (id: string, text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(answer.text);

  return (
    <li className="py-5">
      <p className="text-sm text-muted">
        {index}. {sectionLabel(answer.section)}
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
          <p className={`text-base leading-relaxed ${answer.status === "skipped" ? "text-muted italic" : ""}`}>
            {answer.status === "skipped" ? "Skipped" : answer.text}
          </p>
          <button className={btnGhost} onClick={() => setEditing(true)}>
            Edit
          </button>
        </div>
      )}
    </li>
  );
}
