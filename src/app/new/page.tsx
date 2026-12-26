"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import AppHeader from "@/components/AppHeader";
import Title from "@/components/Title";
import { btnGhost, btnPrimary, focusRing } from "@/components/ui";
import { addMaterial, createProject } from "@/lib/db";
import { headingOf, TOPICS } from "@/lib/topics";
import { figmaLinkKind, lookAtPdf, pagesAsImages } from "@/lib/figma";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_ITEMS, MAX_LINKS, MAX_PDF_BYTES, PDF_TYPE } from "@/lib/types";

type Screen = { id: string; file: File; url: string; pdf: boolean; from?: string }; // from: the Figma PDF these frames came from

/** A link the designer pasted, made tidy: https added, and only web addresses. */
function tidyLink(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Which parts the notes already cover: a heading with text under it. Notes written without any headings
 *  are matched by each topic's own words instead (with headings, words like "students" would mislead). */
function covered(notes: string) {
  const done = new Set<string>();
  const lines = notes.split("\n");
  const usesHeadings = lines.some((l) => TOPICS.some((x) => l.trim().toLowerCase().startsWith(headingOf(x.label).toLowerCase())));
  for (const t of TOPICS) {
    const at = lines.findIndex((l) => l.trim().toLowerCase().startsWith(headingOf(t.label).toLowerCase()));
    if (at >= 0) {
      const after = lines[at].trim().slice(headingOf(t.label).length).trim();
      const below: string[] = [];
      for (const l of lines.slice(at + 1)) {
        if (TOPICS.some((x) => l.trim().toLowerCase().startsWith(headingOf(x.label).toLowerCase()))) break;
        below.push(l);
      }
      if ((after + below.join(" ")).trim().length >= 3) done.add(t.label);
    } else if (!usesHeadings && t.words.test(notes)) done.add(t.label);
  }
  return done;
}

/** Headings nobody wrote anything under are dropped before Vera reads the notes. */
function cleanNotes(notes: string) {
  const lines = notes.split("\n");
  const isHeading = (l: string) => TOPICS.some((t) => l.trim().toLowerCase() === headingOf(t.label).toLowerCase());
  const startsPart = (l: string) => TOPICS.some((t) => l.trim().toLowerCase().startsWith(headingOf(t.label).toLowerCase()));
  const out: string[] = [];
  lines.forEach((l, i) => {
    if (isHeading(l)) {
      const rest = [];
      for (const x of lines.slice(i + 1)) {
        if (startsPart(x)) break;
        rest.push(x);
      }
      if (!rest.join("").trim()) return;
    }
    out.push(l);
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const field =
  "h-12 w-full rounded-xl border border-line bg-white px-4 text-base outline-none transition placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10";

// Start: one screen. Name the project, drop your screens, paste what you know. Vera does the rest.
export default function Start() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [timeframe, setTimeframe] = useState("");
  const [screens, setScreens] = useState<Screen[]>([]);
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  // A Figma link can't be opened without the owner's sign-in: Vera shows how to export a PDF instead
  const [figmaTip, setFigmaTip] = useState<"design" | "board" | null>(null);
  // A Figma PDF whose frames became screens (so it can be undone)
  const [fromFigma, setFromFigma] = useState<{ id: string; pdf: File; count: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const notesBox = useRef<HTMLTextAreaElement>(null);
  const done = covered(notes);

  // Add a part's heading at the end of the notes, and put the cursor under it
  function addTopic(label: string) {
    const lines = notes.split("\n");
    const at = lines.findIndex((l) => l.trim().toLowerCase().startsWith(headingOf(label).toLowerCase()));
    const box = notesBox.current;
    if (at >= 0) {
      // Already there: put the cursor on the line under the heading
      const below = lines.slice(0, at + 1).join("\n").length + 1;
      const place = () => {
        box?.focus();
        box?.setSelectionRange(below, below);
      };
      if (at === lines.length - 1) flushSync(() => setNotes(`${notes}\n`));
      place();
      return;
    }
    const base = notes.replace(/\s+$/, "");
    const next = `${base}${base ? "\n\n" : ""}${headingOf(label)}\n`;
    flushSync(() => setNotes(next));
    box?.focus();
    box?.setSelectionRange(next.length, next.length);
    if (box) box.scrollTop = box.scrollHeight;
  }

  function useOutline() {
    const next = TOPICS.map((t) => `${headingOf(t.label)}\n\n`).join("\n");
    flushSync(() => setNotes(next));
    const box = notesBox.current;
    const pos = headingOf(TOPICS[0].label).length + 1; // the empty line under the first heading
    box?.focus();
    box?.setSelectionRange(pos, pos);
    if (box) box.scrollTop = 0;
  }

  // Free the preview images when leaving the page
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);
  // Which AI reads the work: the start screen says where files go before anything is uploaded
  const [reader, setReader] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((x: { practice: boolean; provider: string }) => setReader(x.practice ? null : x.provider === "gemini" ? "Google Gemini" : "Anthropic’s Claude"))
      .catch(() => setReader(null));
  }, []);

  const hasWork = screens.length > 0 || links.length > 0 || cleanNotes(notes).length >= 20;
  const ready = name.trim().length > 0 && hasWork;

  function addFiles(files: FileList | File[]) {
    const found: string[] = [];
    const added: Screen[] = [];
    let room = MAX_ITEMS - screens.length;
    for (const file of Array.from(files)) {
      const pdf = file.type === PDF_TYPE;
      if (!pdf && !IMAGE_TYPES.includes(file.type)) found.push(`${file.name}: only PNG, JPG and PDF for now`);
      else if (!pdf && file.size > MAX_IMAGE_BYTES) found.push(`${file.name}: images can be up to 5 MB`);
      else if (pdf && file.size > MAX_PDF_BYTES) found.push(`${file.name}: PDFs can be up to 20 MB`);
      else if (room <= 0) found.push(`${file.name}: ${MAX_ITEMS} files is the limit`);
      else {
        room -= 1;
        const url = pdf ? "" : URL.createObjectURL(file);
        if (url) urls.current.push(url);
        added.push({ id: crypto.randomUUID(), file, url, pdf });
      }
    }
    setProblems(found);
    setScreens((list) => [...list, ...added]);
    // the room left once these are in; a PDF's own place counts too when its frames replace it
    const left = MAX_ITEMS - screens.length - added.length;
    for (const s of added) if (s.pdf) void framesFromFigma(s, left + 1);
  }

  /** A PDF exported from Figma: its frames become screens, shown in mockups like any uploaded screen */
  async function framesFromFigma(s: Screen, room: number) {
    const look = await lookAtPdf(s.file);
    if (!look.screens) return;
    const name = s.file.name.replace(/\.pdf$/i, "");
    const files = await pagesAsImages(s.file, name, Math.min(room, 12));
    if (!files.length) return;
    const frames: Screen[] = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { id: crypto.randomUUID(), file, url, pdf: false, from: s.id };
    });
    setScreens((list) => {
      const at = list.findIndex((x) => x.id === s.id);
      if (at < 0) return list; // removed while Vera was looking
      return [...list.slice(0, at), ...frames, ...list.slice(at + 1)];
    });
    setFromFigma({ id: s.id, pdf: s.file, count: frames.length, total: look.pages });
  }

  /** Undo: the frames go back to being one PDF */
  function keepAsPdf() {
    if (!fromFigma) return;
    const { id, pdf } = fromFigma;
    setScreens((list) => {
      const at = list.findIndex((x) => x.from === id);
      const rest = list.filter((x) => x.from !== id);
      const back: Screen = { id, file: pdf as File, url: "", pdf: true };
      return at < 0 ? [...rest, back] : [...rest.slice(0, at), back, ...rest.slice(at)];
    });
    setFromFigma(null);
  }

  function addLink() {
    const url = tidyLink(link);
    if (!url) return setLinkProblem("That doesn’t look like a web address.");
    const figma = figmaLinkKind(url);
    if (figma) {
      setFigmaTip(figma);
      setLink("");
      setLinkProblem(null);
      return;
    }
    if (links.includes(url)) return setLinkProblem("You’ve added that link already.");
    if (links.length >= MAX_LINKS) return setLinkProblem(`${MAX_LINKS} links is the limit.`);
    setLinks((list) => [...list, url]);
    setLink("");
    setLinkProblem(null);
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    const project = await createProject({ name, role, timeframe });
    for (const s of screens) {
      await addMaterial({
        projectId: project.id,
        type: s.pdf ? "pdf" : "image",
        name: s.file.name.replace(/\.[^.]+$/, ""),
        caption: "",
        file: s.file,
      });
    }
    for (const url of links) {
      await addMaterial({ projectId: project.id, type: "link", name: hostOf(url), caption: "", url });
    }
    const text = cleanNotes(notes);
    if (text) {
      await addMaterial({ projectId: project.id, type: "text", name: "Notes", caption: "", text });
    }
    router.push(`/project/${project.id}`);
  }

  return (
    <>
      <AppHeader>
        <Link href="/" className={btnGhost}>
          Cancel
        </Link>
      </AppHeader>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-24 pt-14">
        <p className="text-sm font-medium text-muted">New case study</p>
        <Title className="mt-2" quiet="Vera tells the story.">Drop your work.</Title>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
          Give Vera your files, links and notes. It reads everything, writes the case study, designs the page,
          and asks you only about what’s missing.
        </p>

        <form id="start" onSubmit={start} className="mt-10 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
          {/* 1. Your work */}
          <section className="card p-6 sm:p-8" aria-labelledby="h-work">
          <StepTitle n={1} id="h-work" title="Your work" hint="Screens, research reports, slides, or Figma and FigJam exported as PDF. Vera reads everything and turns your screens into mockups exactly as you made them." />
          {/* Files */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`mt-5 rounded-2xl border-2 border-dashed transition ${
              dragging ? "border-foreground bg-surface" : "border-line bg-canvas/60"
            }`}
          >
            {screens.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className={`flex w-full flex-col items-center justify-center rounded-2xl px-6 py-16 text-center ${focusRing}`}
              >
                <span aria-hidden className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white text-brand shadow-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
                  </svg>
                </span>
                <span className="text-lg font-semibold">Drop files here, or click to choose</span>
                <span className="mt-1 text-sm text-muted">PNG or JPG up to 5 MB · PDF up to 20 MB</span>
              </button>
            ) : (
              <div className="p-3">
                <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Files added">
                  {screens.map((s) => (
                    <li key={s.id} className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-white">
                      {s.pdf ? (
                        <div className="flex h-full flex-col justify-between bg-surface p-3">
                          <span className="w-fit rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-semibold text-white">PDF</span>
                          <span className="line-clamp-3 break-words text-xs font-medium leading-snug">
                            {s.file.name.replace(/\.pdf$/i, "")}
                          </span>
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.url} alt={s.file.name} className="h-full w-full object-cover object-top" />
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${s.file.name}`}
                        onClick={() => setScreens((list) => list.filter((x) => x.id !== s.id))}
                        className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-foreground/80 text-sm text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 ${focusRing}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                  {screens.length < MAX_ITEMS && (
                    <li>
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        className={`flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line bg-white text-sm text-muted transition hover:border-foreground/40 hover:text-foreground ${focusRing}`}
                      >
                        <span aria-hidden className="text-xl leading-none">+</span>
                        Add more
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept={[...IMAGE_TYPES, PDF_TYPE].join(",")}
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          {fromFigma && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-surface px-4 py-3 text-sm" role="status">
              <span>
                <span className="font-semibold">From Figma:</span> {fromFigma.count} {fromFigma.count === 1 ? "frame" : "frames"} added as screens
                {fromFigma.count < fromFigma.total ? ` (the first ${fromFigma.count} of ${fromFigma.total})` : ""}, ready for mockups.
              </span>
              <button type="button" onClick={keepAsPdf} className={`font-medium underline underline-offset-2 hover:text-brand ${focusRing}`}>
                Keep it as one PDF
              </button>
            </p>
          )}
          {problems.length > 0 && (
            <ul className="mt-3 rounded-xl bg-accent-soft px-4 py-3 text-sm" role="alert">
              {problems.map((p) => (
                <li key={p}>Not added: {p}</li>
              ))}
            </ul>
          )}

          {/* Links */}
          <label htmlFor="link" className="mt-7 block text-[15px] font-semibold">
            Links <span className="font-normal text-quiet">· optional</span>
          </label>
          <p id="link-hint" className="mt-1 text-sm text-muted">
            Your Framer or Behance page, a Google Doc, a live site. Make sure they’re public.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              id="link"
              type="url"
              inputMode="url"
              aria-describedby="link-hint"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setLinkProblem(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
              placeholder="mostafizur.framer.website/works/text-bridge"
              className={field}
            />
            <button
              type="button"
              onClick={addLink}
              disabled={!link.trim()}
              className="inline-flex h-12 shrink-0 items-center rounded-xl bg-foreground px-5 text-[15px] font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-line disabled:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Add
            </button>
          </div>
          {linkProblem && (
            <p role="alert" className="mt-2 text-sm text-foreground">
              {linkProblem}
            </p>
          )}
          {figmaTip && <FigmaTip kind={figmaTip} onChoose={() => fileInput.current?.click()} onClose={() => setFigmaTip(null)} />}
          {links.length > 0 && (
            <ul className="mt-3 space-y-2" aria-label="Links added">
              {links.map((url) => (
                <li key={url} className="flex items-center gap-3 rounded-xl border border-line bg-white py-2 pl-3 pr-1.5">
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{hostOf(url)}</span>
                    <span className="block truncate text-xs text-muted">{url.replace(/^https?:\/\//, "")}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${url}`}
                    onClick={() => setLinks((list) => list.filter((x) => x !== url))}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground ${focusRing}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          </section>

          {/* 2. The project */}
          <section className="card p-6 sm:p-8" aria-labelledby="h-project">
            <StepTitle n={2} id="h-project" title="The project" />
            <label htmlFor="name" className="mt-5 block text-[15px] font-semibold">
              Project name
            </label>
            <input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Booking app redesign"
              className={`${field} mt-2.5 h-14 text-lg`}
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="role" className="block text-sm text-muted">
                  Your role <span className="text-quiet">· optional</span>
                </label>
                <input id="role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="UX designer" className={`${field} mt-1.5`} />
              </div>
              <div>
                <label htmlFor="timeframe" className="block text-sm text-muted">
                  When <span className="text-quiet">· optional</span>
                </label>
                <input id="timeframe" value={timeframe} onChange={(e) => setTimeframe(e.target.value)} placeholder="Oct – Dec 2026" className={`${field} mt-1.5`} />
              </div>
            </div>
          </section>

          {/* 3. Notes, with the parts of a strong case study as a guide */}
          <section className="card p-6 sm:p-8" aria-labelledby="h-notes">
          <StepTitle n={3} id="h-notes" title="What should Vera know?" hint="Write it rough, in any order. The more parts you cover, the fewer questions Vera asks later." />
          <p className="mt-3 text-sm text-muted lg:hidden" aria-live="polite">
            {done.size} of {TOPICS.length} parts covered
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5 lg:hidden" role="group" aria-label="Parts of a case study">
            {TOPICS.map((t) => {
              const on = done.has(t.label);
              return (
                <button
                  key={t.label}
                  type="button"
                  title={t.hint}
                  onClick={() => addTopic(t.label)}
                  className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] transition ${focusRing} ${
                    on
                      ? "border-moss/30 bg-moss-soft text-moss"
                      : "border-line bg-white text-foreground hover:border-foreground/40"
                  }`}
                >
                  <span aria-hidden className="w-3 text-center">{on ? "✓" : "+"}</span>
                  {t.label}
                  <span className="sr-only">{on ? " (covered)" : ` (add heading: ${t.hint})`}</span>
                </button>
              );
            })}
          </div>

          <textarea
            id="notes"
            ref={notesBox}
            aria-labelledby="h-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={notes.split("\n").length > 8 ? 14 : 7}
            placeholder={"Problem:\nStudents kept giving up on planning a semester abroad.\n\nResearch:\nI interviewed 8 students and mapped where they dropped off…"}
            className="mt-3 w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-base leading-relaxed outline-none transition placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10"
          />
          {!notes.trim() && (
            <button
              type="button"
              onClick={useOutline}
              className={`mt-2 rounded text-sm lg:hidden font-medium text-foreground underline underline-offset-4 decoration-line hover:decoration-foreground ${focusRing}`}
            >
              Use the full outline
            </button>
          )}

          </section>
          </div>

          {/* Side: the parts checklist, and the next step */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100vh-13.5rem)] lg:flex-col lg:space-y-0 lg:gap-4">
            <div className="card shrink-0 p-5">
              <button type="submit" className={`${btnPrimary} w-full`} disabled={!ready || saving}>
                <span aria-hidden>✦</span> {saving ? "Starting…" : "Write my case study"}
              </button>
              <ul className="mt-4 space-y-1.5 text-sm">
                {[
                  { ok: hasWork, text: "A file, a link or a few lines of notes" },
                  { ok: Boolean(name.trim()), text: "A project name" },
                ].map((x) => (
                  <li key={x.text} className={`flex items-center gap-2 ${x.ok ? "text-muted" : ""}`}>
                    <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${x.ok ? "bg-moss text-white" : "border border-line"}`}>
                      {x.ok ? "✓" : ""}
                    </span>
                    {x.text}
                    <span className="sr-only">{x.ok ? " (done)" : " (needed)"}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                <span aria-hidden className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-moss-soft text-[10px] text-moss">✓</span>
                Vera only uses what you give it. Every line can show where it came from.
              </p>
              {reader && (
                <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-muted">
                  <span aria-hidden className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-foreground">!</span>
                  Your files are sent to {reader} to be read. Don’t upload confidential or NDA work.
                </p>
              )}
            </div>
            <div className="card hidden min-h-0 overflow-y-auto overscroll-contain p-5 lg:block">
              <div className="flex items-baseline justify-between">
                <p className="text-[15px] font-semibold">Parts of your story</p>
                <p className="text-sm text-muted" aria-live="polite">
                  {done.size} of {TOPICS.length}
                </p>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden>
                <div className="h-full rounded-full bg-moss transition-all" style={{ width: `${(done.size / TOPICS.length) * 100}%` }} />
              </div>
              <ul className="mt-3 space-y-0.5" aria-label="Parts of a case study">
                {TOPICS.map((t) => {
                  const on = done.has(t.label);
                  return (
                    <li key={t.label}>
                      <button
                        type="button"
                        onClick={() => addTopic(t.label)}
                        className={`flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface ${focusRing}`}
                      >
                        <span
                          aria-hidden
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${on ? "bg-moss text-white" : "border border-line text-muted"}`}
                        >
                          {on ? "✓" : "+"}
                        </span>
                        <span className="min-w-0">
                          <span className={`block text-sm font-medium ${on ? "text-muted line-through decoration-moss/40" : ""}`}>{t.label}</span>
                          {!on && <span className="block text-xs leading-snug text-muted">{t.hint}</span>}
                          <span className="sr-only">{on ? " (covered)" : " (add its heading to your notes)"}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!notes.trim() && (
                <button
                  type="button"
                  onClick={useOutline}
                  className={`mt-3 w-full rounded-xl border border-dashed border-line px-3 py-2 text-sm font-medium transition hover:border-foreground/40 ${focusRing}`}
                >
                  Use the full outline
                </button>
              )}
            </div>

          </aside>
        </form>

      </main>
    </>
  );
}

/** A numbered step title: 1 Your work, 2 The project, 3 Your notes */
function StepTitle({ n, id, title, hint }: { n: number; id: string; title: string; hint?: string }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-white">
        {n}
      </span>
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {hint && <p className="mt-0.5 text-sm leading-relaxed text-muted">{hint}</p>}
      </div>
    </div>
  );
}

/** How to bring Figma work in without a sign-in: export a PDF (frames become screens, boards are read as research) */
function FigmaTip({ kind, onChoose, onClose }: { kind: "design" | "board"; onChoose: () => void; onClose: () => void }) {
  return (
    <div className="mt-3 rounded-2xl border border-line bg-white p-5" role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[15px] font-semibold">{kind === "board" ? "Bring your FigJam board in as a PDF" : "Bring your Figma frames in as a PDF"}</p>
        <button type="button" onClick={onClose} aria-label="Close" className={`-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-foreground ${focusRing}`}>
          ×
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">Figma links only open for people signed in to the file, so Vera can’t read them. A PDF takes 10 seconds:</p>
      <ol className="mt-3 space-y-1.5 text-sm">
        {kind === "board" ? (
          <>
            <li>1. In FigJam, open the <span className="font-medium">main menu</span> (top left) → <span className="font-medium">File</span> → <span className="font-medium">Export…</span></li>
            <li>2. Choose <span className="font-medium">PDF</span> and export the whole board, or select sections first.</li>
            <li>3. Drop the PDF here. Vera reads every sticky note and uses your section titles to place it in the story.</li>
          </>
        ) : (
          <>
            <li>1. In Figma, put the frames you want on one page.</li>
            <li>2. <span className="font-medium">Main menu</span> (top left) → <span className="font-medium">File</span> → <span className="font-medium">Export frames to PDF…</span></li>
            <li>3. Drop the PDF here. Each frame becomes a screen, ready for mockups.</li>
          </>
        )}
      </ol>
      <button type="button" onClick={onChoose} className={`mt-4 inline-flex h-10 items-center rounded-xl bg-foreground px-4 text-sm font-medium text-white hover:bg-black ${focusRing}`}>
        Choose the PDF
      </button>
    </div>
  );
}
