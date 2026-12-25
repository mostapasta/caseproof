"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Logo from "@/components/Logo";
import { flushSync } from "react-dom";
import Title from "@/components/Title";
import StoryPage, { type Picture, type StoryEditor, type TextPath } from "@/components/story/StoryPage";
import { btnGhost, btnPrimary, btnSmallDark, focusRing } from "@/components/ui";
import { addAnswer, addMaterial, getAnalysis, getStory, listMaterials, saveAnswer, saveStory } from "@/lib/db";
import * as edits from "@/lib/storyEdits";
import { downloadHtml, downloadMarkdown, printPdf } from "@/lib/share";
import { recruiterCheck } from "@/lib/recruiter";
import { applyActions, describeStory, type Action } from "@/lib/assist";
import { GAP_QUESTIONS, TOPIC_KEYS, type TopicKey } from "@/lib/topics";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/types";
import { completeFacts, type Analysis } from "@/lib/analysis";
import { buildStory, DEVICES, keepDesignerWork, LAYOUTS, type Story, type Visual } from "@/lib/story";
import { THEMES } from "@/lib/themes";
import { composeStudio, fitsStudio } from "@/lib/studio";
import { applyDesign, COLOR_LOOKS, contrast, describeStyle, FONT_KEYS, FONTS, styleOf, TEMPLATES, tidyStyle, type Style } from "@/lib/style";
import { canFormatWords, listKey, pathKey, type TextStyle } from "@/lib/textStyle";
import type { Project } from "@/lib/types";

// The case study page: Vera writes the story from what it found, then shows the finished page.
export default function StoryStep({ project, onBack }: { project: Project; onBack: () => void }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [story, setStory] = useState<Story | null | undefined>(undefined);
  const [pictures, setPictures] = useState<Map<string, Picture>>(new Map());
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState(true);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [picked, setPicked] = useState<TextPath | null>(null); // the text the format bar is styling
  const [picking, setPicking] = useState<{ target: { section: string; alias: string | null }; at: DOMRect } | null>(null);
  const [undo, setUndo] = useState<Story[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [checkOpen, setCheckOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const running = useRef(false);
  const current = useRef<Story | null>(null);
  useEffect(() => {
    current.current = story ?? null;
  }, [story]);

  // Write the case study from what Vera found. A rewrite keeps the design, and Undo brings back the version before.
  const write = useCallback(
    async (found: Analysis, previous?: Story) => {
      if (running.current) return;
      const a = { ...found, facts: completeFacts(found) }; // every fact the readers found, even ones the analyst merged away
      running.current = true;
      setWriting(true);
      setError(null);
      try {
        const res = await fetch("/api/story", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ analysis: a, project: { name: project.name, role: project.role, timeframe: project.timeframe } }),
          signal: AbortSignal.timeout(240_000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "Vera couldn’t write the story.");
        const fresh = buildStory(project, a, data.plan, previous?.theme);
        const kept = previous ? keepDesignerWork(fresh, previous) : fresh; // the designer's own words survive a rewrite
        const next: Story = { ...kept, basedOn: found.updatedAt, ...(previous?.style ? { style: previous.style } : {}) };
        if (previous) {
          setUndo((u) => [...u.slice(-30), previous]);
          const note = "Vera rewrote the case study and kept everything you wrote. Undo brings back the version before.";
          setToast(note);
          window.setTimeout(() => setToast((t) => (t === note ? null : t)), 6000);
        }
        current.current = next;
        setStory(await saveStory(next));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setWriting(false);
        running.current = false;
      }
    },
    [project],
  );

  useEffect(() => {
    let urls: string[] = [];
    Promise.all([getAnalysis(project.id), getStory(project.id), listMaterials(project.id)]).then(async ([a, s, materials]) => {
      setAnalysis(a ?? null);
      // Each screen, by its alias, with its real size (the size decides its frame: phone, window or card)
      const map = new Map<string, Picture>();
      for (const item of a?.items ?? []) {
        const m = materials.find((x) => x.id === item.id);
        if (m?.type !== "image" || !m.file) continue;
        const src = URL.createObjectURL(m.file);
        urls.push(src);
        const size = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => resolve({ w: 1, h: 2 });
          img.src = src;
        });
        map.set(item.alias, { src, width: size.w, height: size.h, name: m.name, focus: item.screen.focus });
      }
      // Screens added on the page
      for (const x of s?.extras ?? []) {
        const m = materials.find((y) => y.id === x.id);
        if (!m?.file) continue;
        const pic = await pictureOf(m.file, m.name);
        urls.push(pic.src);
        map.set(x.alias, pic);
      }
      setPictures(map);
      setStory(s ?? null);
      if (!s && a) write(a);
    });
    return () => {
      urls.forEach(URL.revokeObjectURL);
      urls = [];
    };
  }, [project.id, write]);

  // The format bar goes away when you click somewhere else, press Esc, or switch to Preview
  useEffect(() => {
    if (!picked) return;
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("[data-tkey], .vera-format, .vera-format-menu, aside[aria-label='Ask Vera']")) return;
      setPicked(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(document.activeElement as HTMLElement | null)?.isContentEditable) setPicked(null);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [picked]);
  useEffect(() => {
    if (mode !== "edit") setPicked(null);
  }, [mode]);

  /* ---------- Editing ---------- */

  // Every change is saved at once, and the version before it can be brought back with Undo
  const change = (fn: (s: Story) => Story, message?: string) => {
    const before = current.current;
    if (!before) return;
    const next = fn(before);
    if (next === before || JSON.stringify(next) === JSON.stringify(before)) return;
    current.current = next;
    setUndo((u) => [...u.slice(-30), before]);
    setStory(next);
    saveStory(next);
    if (message) {
      setToast(message);
      window.setTimeout(() => setToast((t) => (t === message ? null : t)), 5000);
    }
  };

  const stepBack = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo((u) => u.slice(0, -1));
    current.current = last;
    setStory(last);
    saveStory(last);
    setToast(null);
  };

  const editor: StoryEditor = {
    text: (path, value, rich) => change((s) => edits.editText(s, path, value, rich)),
    select: (path) => setPicked(path),
    selected: picked ? pathKey(picked) : undefined,
    remove: (path) => change((s) => edits.removeItem(s, path), "Removed."),
    addLine: (section) => {
      const lineId = Math.random().toString(36).slice(2, 10);
      flushSync(() => change((s) => edits.addLine(s, section, lineId)));
      const all = document.querySelectorAll<HTMLElement>(`#s-${section} :is(.vs-body, .vs-statement) .vs-edit`);
      all[all.length - 1]?.focus();
    },
    section: (id, action) => {
      const label = current.current?.sections.find((x) => x.id === id)?.label ?? "Section";
      if (action === "up" || action === "down") change((s) => edits.moveSection(s, id, action === "up" ? -1 : 1));
      else if (action === "hide") change((s) => edits.setHidden(s, id, true), `${label} is hidden. It stays here for you, but not on the page.`);
      else if (action === "show") change((s) => edits.setHidden(s, id, false));
      else change((s) => edits.deleteSection(s, id), `${label} deleted.`);
    },
    addSection: (after) => {
      const id = Math.random().toString(36).slice(2, 10);
      flushSync(() => change((s) => edits.addSection(s, after, id)));
      const h = document.querySelector<HTMLElement>(`#s-${id} h2`);
      h?.scrollIntoView({ behavior: "smooth", block: "center" });
      h?.focus();
    },
    picture: (target, at) => setPicking({ target, at }),
    // "Tell Vera more": the answer is kept as the designer's own statement, and Vera writes the part from it
    fillGap: async (sectionId, picked, own) => {
      const s = current.current;
      const gap = s?.sections.find((x) => x.id === sectionId);
      if (!s || !gap?.gap) return;
      const context = s.sections
        .filter((x) => x.kind === "text")
        .map((x) => `${x.label}: ${x.lines.map((l) => l.text).join(" ")}`)
        .join("\n");
      const res = await fetch("/api/fill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: { name: project.name, role: project.role }, part: gap.label, question: gap.gap.question, picked, own, context }),
        signal: AbortSignal.timeout(90_000),
      }).catch(() => {
        throw new Error("Vera couldn’t reach its server.");
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Vera couldn’t write this part.");
      const answer = await addAnswer({ projectId: project.id, question: gap.gap.question, section: gap.topic, materialId: null, options: [] });
      await saveAnswer(answer.id, { text: [picked.join(", "), own.trim()].filter(Boolean).join(". "), picked, status: "answered" });
      const lines = (data.lines as string[]).map((text) => ({
        id: Math.random().toString(36).slice(2, 10),
        text,
        sources: [{ item: "You", where: "your answer" }],
      }));
      change(
        (st) => ({
          ...st,
          sections: st.sections.map((x) => (x.id === sectionId ? { ...x, kind: "text" as const, headline: data.headline ?? "", lines, gap: undefined } : x)),
        }),
        `${gap.label} added from your answer.`,
      );
    },
  };

  // Cmd/Ctrl + Z outside a text you're typing in: undo the last change
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.isContentEditable || ["INPUT", "TEXTAREA"].includes((e.target as HTMLElement | null)?.tagName ?? "");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        stepBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // From the Recruiter check: go to the missing part and open Vera's question (adding the part back if it was deleted)
  function fillIn(topic: TopicKey) {
    let gap = current.current?.sections.find((x) => x.topic === topic && x.kind === "gap");
    if (!gap) {
      const id = Math.random().toString(36).slice(2, 10);
      const q = GAP_QUESTIONS[topic];
      flushSync(() =>
        change((s) => {
          const list = [...s.sections];
          const order = TOPIC_KEYS as string[];
          let at = list.findIndex((x) => order.indexOf(x.topic) > order.indexOf(topic) && !x.custom);
          if (at < 0) at = list.length;
          list.splice(at, 0, {
            id,
            topic,
            label: TOPIC_LABEL[topic] ?? topic,
            headline: "",
            kind: "gap",
            lines: [],
            metrics: [],
            personas: [],
            competitors: [],
            stages: [],
            screens: [],
            gap: { why: q.why, question: q.question },
          });
          return { ...s, sections: list };
        }),
      );
      gap = current.current?.sections.find((x) => x.id === id);
    }
    if (!gap) return;
    setMode("edit");
    const target = gap.id;
    requestAnimationFrame(() => {
      document.getElementById(`s-${target}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.dispatchEvent(new CustomEvent("vera:open-gap", { detail: target }));
    });
  }

  // Ask Vera: send the request, apply the actions it returns as one change (one Undo brings it all back)
  async function ask(message: string) {
    const s = current.current;
    if (!s || !analysis || asking || !message.trim()) return;
    const history = chat.map((m) => ({ role: m.role, text: m.text }));
    setChat((c) => [...c, { id: Math.random().toString(36).slice(2), role: "user", text: message.trim() }]);
    setAsking(true);
    try {
      const facts = completeFacts(analysis);
      const screens = [
        ...analysis.items.filter((i) => i.type === "image" && !i.error).map((i) => ({ alias: i.alias, shows: i.screen.shows || i.name })),
        ...(s.extras ?? []).map((x) => ({ alias: x.alias, shows: pictures.get(x.alias)?.name ?? "an uploaded screen" })),
      ];
      const res = await fetch("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.trim(),
          history,
          story: describeStory(s),
          facts: facts.map((f) => ({ id: f.id, text: f.text })),
          screens,
          themes: THEMES.map((t) => ({ key: t.key, label: t.label })),
          style: describeStyle(styleOf(s)),
          sections: s.sections.map((x) => ({ id: x.id, label: x.label })),
        }),
        signal: AbortSignal.timeout(120_000),
      }).catch(() => {
        throw new Error("Vera couldn’t reach its server.");
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Vera couldn’t do that just now.");
      const actions: Action[] = data.actions ?? [];
      let changed = false;
      let skipped: string[] = [];
      const restyled = applyDesign(styleOf(current.current!), data.design);
      if (actions.length || restyled) {
        const result = applyActions(current.current!, actions, facts, THEMES.map((t) => t.key), [...pictures.keys()]);
        skipped = result.skipped;
        const next = restyled ? { ...result.story, style: restyled } : result.story;
        const before = JSON.stringify(current.current);
        change(() => next);
        changed = JSON.stringify(current.current) !== before;
      }
      setChat((c) => [...c, { id: Math.random().toString(36).slice(2), role: "vera", text: data.reply || "Done.", changed, skipped }]);
    } catch (e) {
      setChat((c) => [...c, { id: Math.random().toString(36).slice(2), role: "vera", text: e instanceof Error ? e.message : "Something went wrong.", error: true }]);
    } finally {
      setAsking(false);
    }
  }

  async function upload(file: File) {
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setToast("Use a PNG or JPG up to 5 MB.");
      return;
    }
    const m = await addMaterial({ projectId: project.id, type: "image", name: file.name.replace(/\.[^.]+$/, ""), caption: "", file });
    const pic = await pictureOf(file, m.name);
    const alias = `U${(current.current?.extras?.length ?? 0) + 1}`;
    setPictures((map) => new Map(map).set(alias, pic));
    const target = picking!.target;
    change((s) => edits.setScreen({ ...s, extras: [...(s.extras ?? []), { alias, id: m.id }] }, target, alias));
    setPicking(null);
  }

  // Put two phone screens into the studio photo (two floating iPhones) and show it where the picker was opened
  async function studio() {
    const s = current.current;
    const target = picking?.target;
    if (!s || !target) return;
    const here = target.section === "cover" ? s.cover : (s.sections.find((x) => x.id === target.section)?.screens ?? []);
    const phones = [...here, ...[...pictures.keys()].filter((a) => !here.includes(a))]
      .map((a) => ({ alias: a, pic: pictures.get(a) }))
      .filter((x): x is { alias: string; pic: Picture } => Boolean(x.pic && fitsStudio(x.pic.width, x.pic.height) && x.pic.name !== "Studio photo"));
    if (phones.length < 2) {
      setToast("The studio photo needs two phone screens.");
      return;
    }
    setPicking(null);
    setToast("Putting your screens into the studio photo…");
    try {
      const blob = await composeStudio(phones[0].pic.src, phones[1].pic.src);
      const file = new File([blob], "Studio photo.jpg", { type: "image/jpeg" });
      const m = await addMaterial({ projectId: project.id, type: "image", name: "Studio photo", caption: "", file });
      const pic = await pictureOf(file, m.name);
      const alias = `U${(current.current?.extras?.length ?? 0) + 1}`;
      setPictures((map) => new Map(map).set(alias, pic));
      const visual = { layout: "single" as const, device: "plain" as const };
      change((st) => {
        const withPhoto = { ...st, extras: [...(st.extras ?? []), { alias, id: m.id }] };
        if (target.section === "cover") return { ...withPhoto, cover: [alias], coverVisual: visual };
        return { ...withPhoto, sections: withPhoto.sections.map((x) => (x.id === target.section ? { ...x, screens: [alias], visual } : x)) };
      }, "Your screens are in the studio photo. Undo brings back what was there.");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Couldn’t build the studio photo.");
    }
  }

  if (story === undefined) return null;

  if (!story || writing) {
    return (
      <section className="mx-auto max-w-2xl" aria-live="polite">
        <Title quiet="from your own work.">Writing your story,</Title>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Vera turns what it found into a story recruiters want to read, and designs the page around your screens.
          Every sentence stays tied to where it came from.
        </p>
        <div className="card mt-10 p-6 sm:p-8">
          {error ? (
            <>
              <p className="text-lg font-medium">The story couldn’t be written</p>
              <p className="mt-2 text-base text-muted">{error}</p>
              <div className="mt-6 flex gap-3">
                <button type="button" className={btnPrimary} onClick={() => analysis && write(analysis)}>
                  Try again
                </button>
                <button type="button" className={btnGhost} onClick={onBack}>
                  Back to findings
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-brand" />
                <p className="text-[15px]">Writing the story and designing the page…</p>
              </div>
              <div className="mt-8 space-y-3" aria-hidden>
                <div className="h-10 w-2/3 animate-pulse rounded-xl bg-surface" />
                <div className="h-4 w-11/12 animate-pulse rounded-full bg-surface" />
                <div className="h-4 w-4/5 animate-pulse rounded-full bg-surface" />
                <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  const design = styleOf(story);
  const gaps = story.sections.filter((s) => s.kind === "gap").length;

  return (
    <section>
      {askOpen && (
        <AskPanel
          chat={chat}
          busy={asking}
          onAsk={ask}
          onUndo={stepBack}
          canUndo={undo.length > 0}
          onClose={() => setAskOpen(false)}
          practice={Boolean(story.practice)}
        />
      )}
      {/* The editor bar: always at the top. Left: where you are. Middle: Edit / Preview. Right: what you do. */}
      <EditorBar
        name={project.name}
        mode={mode}
        onMode={setMode}
        onBack={onBack}
        story={story}
        gaps={gaps}
        onCheck={() => setCheckOpen(true)}
        onGaps={() => {
          const next = story.sections.find((x) => x.kind === "gap");
          if (mode !== "edit") setMode("edit");
          window.setTimeout(() => document.getElementById(`s-${next?.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
        }}
        canUndo={undo.length > 0}
        onUndo={stepBack}
        design={
          <DesignMenu
            current={design}
            onPick={(style, label) => change((st) => ({ ...st, style }), `Design: ${label}`)}
            onAsk={() => {
              setAskOpen(true);
              window.setTimeout(() => window.dispatchEvent(new CustomEvent("vera:ask-draft", { detail: "Design a new style for my case study: " })), 50);
            }}
          />
        }
        askOpen={askOpen}
        onAsk={() => setAskOpen((o) => !o)}
        share={
          <ShareMenu
            gaps={gaps}
            onPick={async (kind) => {
              try {
                const s = current.current!;
                if (kind === "html") await downloadHtml(s, design, pictures);
                else if (kind === "md") await downloadMarkdown(s, pictures);
                else await printPdf(s, design, pictures);
                setToast(kind === "pdf" ? "Choose “Save as PDF” in the print window." : "Downloaded.");
              } catch (e) {
                setToast(e instanceof Error ? e.message : "Couldn’t share it. Please try again.");
              }
            }}
          />
        }
        sources={sources}
        onSources={setSources}
        onRewrite={analysis ? () => write(analysis, story) : undefined}
      />

      <div className={`mx-auto w-full max-w-[1400px] px-3 pb-16 pt-6 sm:px-6 ${askOpen ? "xl:pr-[464px]" : ""}`}>
      {mode === "edit" && <EditTip />}

      {/* Vera read the work again after this was written: offer to rewrite with the new findings */}
      {analysis && analysis.updatedAt > (story.basedOn ?? story.createdAt) && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent-soft px-5 py-4">
          <p className="text-base">
            <span className="font-semibold">Vera read your work again.</span> Rewrite the case study with what it found? Your design stays, and Undo brings back this version.
          </p>
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => change((st) => ({ ...st, basedOn: analysis.updatedAt }))}>
              Keep this version
            </button>
            <button type="button" className={btnSmallDark} onClick={() => write(analysis, story)}>
              Rewrite
            </button>
          </div>
        </div>
      )}

      {/* The format bar for the selected text */}
      {mode === "edit" && picked && (
        <FormatBar
          key={pathKey(picked)}
          path={picked}
          story={story}
          design={design}
          onStyle={(patch) => change((s) => edits.setTextStyle(s, pathKey(picked), patch))}
          onReset={() => change((s) => edits.setTextStyle(s, pathKey(picked), null), "Back to the design’s style.")}
          onResetAll={() =>
            change(
              (s) => ({ ...s, textStyles: Object.fromEntries(Object.entries(s.textStyles ?? {}).filter(([k]) => k.startsWith("list:"))) }),
              "Every text follows the design again.",
            )
          }
          onAsk={(label, text) => {
            setAskOpen(true);
            const quote = text.length > 90 ? `${text.slice(0, 88).trim()}…` : text;
            window.setTimeout(() => window.dispatchEvent(new CustomEvent("vera:ask-draft", { detail: `About ${label} (“${quote}”): ` })), 60);
          }}
          onList={picked.at === "line" ? () => change((s) => edits.setTextStyle(s, listKey(picked.section), { list: s.textStyles?.[listKey(picked.section)]?.list ? undefined : true })) : undefined}
          onDelete={
            picked.at === "line" || picked.at === "tagline"
              ? () => {
                  change((s) => edits.editText(s, picked, ""), "Deleted.");
                  setPicked(null);
                }
              : picked.at === "metric" || picked.at === "stage" || picked.at === "competitor" || picked.at === "persona"
                ? () => {
                    change((s) => edits.removeItem(s, picked), "Removed.");
                    setPicked(null);
                  }
                : undefined
          }
        />
      )}

      {/* The page */}
      <div className="mt-4 overflow-hidden rounded-[28px] border border-line shadow-lift">
        <StoryPage
          story={story}
          design={design}
          pictures={pictures}
          showSources={mode === "edit" && sources}
          inApp={mode === "edit"}
          editor={mode === "edit" ? editor : undefined}
        />
      </div>
      </div>

      {picking && (
        <ScreenPicker
          at={picking.at}
          target={picking.target}
          pictures={pictures}
          visual={picking.target.section === "cover" ? story.coverVisual : story.sections.find((x) => x.id === picking.target.section)?.visual}
          count={picking.target.section === "cover" ? story.cover.length : (story.sections.find((x) => x.id === picking.target.section)?.screens.length ?? 0)}
          onVisual={(patch) => change((s) => edits.setVisual(s, picking.target.section, patch))}
          onPick={(alias) => {
            change((s) => edits.setScreen(s, picking.target, alias));
            setPicking(null);
          }}
          onCover={
            picking.target.section !== "cover" && picking.target.alias
              ? () => {
                  const a = picking.target.alias!;
                  change((s) => ({ ...s, cover: [a, ...s.cover.filter((x) => x !== a)].slice(0, 3) }), "Moved to the top of the page.");
                  setPicking(null);
                }
              : undefined
          }
          onRemove={
            picking.target.alias
              ? () => {
                  change((s) => edits.setScreen(s, picking.target, null), "Screen removed.");
                  setPicking(null);
                }
              : undefined
          }
          onUpload={upload}
          onStudio={studio}
          onClose={() => setPicking(null)}
        />
      )}

      {checkOpen && (
        <RecruiterPanel
          story={story}
          onClose={() => setCheckOpen(false)}
          onFix={(topic) => {
            setCheckOpen(false);
            fillIn(topic);
          }}
          onRole={() => {
            setCheckOpen(false);
            setMode("edit");
            requestAnimationFrame(() => {
              const dd = document.querySelector<HTMLElement>(".vs-meta dd");
              dd?.scrollIntoView({ behavior: "smooth", block: "center" });
              dd?.focus();
            });
          }}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-foreground py-2.5 pl-5 pr-2.5 text-sm text-white shadow-lift">
          {toast}
          {undo.length > 0 && (
            <button type="button" onClick={stepBack} className={`h-8 rounded-full bg-white/15 px-3.5 font-medium hover:bg-white/25 ${focusRing}`}>
              Undo
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- Choose a screen: swap, add, upload, make cover, remove ---------- */
function ScreenPicker({
  at,
  target,
  pictures,
  visual,
  count,
  onVisual,
  onPick,
  onCover,
  onRemove,
  onUpload,
  onStudio,
  onClose,
}: {
  at: DOMRect;
  target: { section: string; alias: string | null };
  pictures: Map<string, Picture>;
  visual?: Visual;
  count: number;
  onVisual: (patch: Partial<Visual>) => void;
  onPick: (alias: string) => void;
  onCover?: () => void;
  onRemove?: () => void;
  onUpload: (file: File) => void;
  onStudio?: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [onClose]);

  // Next to what was clicked, kept inside the window
  const width = 360;
  const left = Math.min(Math.max(12, at.left + at.width / 2 - width / 2), window.innerWidth - width - 12);
  const tall = count > 0 ? 600 : 440;
  const top = Math.max(12, Math.min(at.top + at.height / 2 - tall / 3, window.innerHeight - tall - 12));

  return (
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-label={target.alias ? "Change screen" : "Add a screen"}
      className="fixed z-50 overflow-y-auto rounded-3xl border border-line bg-white p-4 shadow-lift outline-none"
      style={{ left, top, width, maxHeight: "calc(100vh - 24px)" }}
    >
      {count > 0 && (
        <>
          <p className="px-1 text-[15px] font-semibold">Layout</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Layout">
            {LAYOUTS.filter((l) => target.section !== "cover" || ["auto", "single", "trio", "compare", "grid"].includes(l.key)).map((l) => {
              const on = (visual?.layout ?? "auto") === l.key;
              const off = (l.key === "compare" && count < 2) || ((l.key === "trio" || l.key === "flow") && count < 2);
              return (
                <button
                  key={l.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={off}
                  title={off ? "Needs two or more screens" : l.hint}
                  onClick={() => onVisual({ layout: l.key })}
                  className={`h-8 rounded-full border px-3 text-[13px] transition disabled:cursor-not-allowed disabled:opacity-40 ${focusRing} ${on ? "border-foreground bg-foreground text-white" : "border-line hover:border-foreground/40"}`}
                >
                  {l.label}
                </button>
              );
            })}
          </div>
          <p className="mt-3 px-1 text-[15px] font-semibold">Device</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Device">
            {DEVICES.map((d) => {
              const on = (visual?.device ?? "auto") === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onVisual({ device: d.key })}
                  className={`h-8 rounded-full border px-3 text-[13px] transition ${focusRing} ${on ? "border-foreground bg-foreground text-white" : "border-line hover:border-foreground/40"}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          <div className="my-4 border-t border-line" />
        </>
      )}
      <p className="px-1 text-[15px] font-semibold">{target.alias ? "Swap this screen" : "Add a screen"}</p>
      <p className="mt-0.5 px-1 text-xs text-muted">Pick one of your screens, or upload a new one.</p>
      <div className="mt-3 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto p-1">
        {[...pictures.entries()].map(([alias, p]) => (
          <button
            key={alias}
            type="button"
            onClick={() => onPick(alias)}
            title={p.name}
            className={`aspect-[3/4] overflow-hidden rounded-xl border bg-surface transition hover:border-foreground ${focusRing} ${alias === target.alias ? "border-foreground ring-1 ring-foreground" : "border-line"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.name} className="h-full w-full object-cover object-top" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => file.current?.click()}
          className={`flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-muted transition hover:border-foreground hover:text-foreground ${focusRing}`}
        >
          <span aria-hidden className="text-lg leading-none">+</span>
          Upload
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
      {onStudio && (
        <button
          type="button"
          onClick={onStudio}
          className={`mt-3 flex w-full items-center gap-3 rounded-2xl border border-line p-2 text-left transition hover:border-foreground ${focusRing}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mockups/studio/base.jpg" alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
          <span>
            <span className="block text-sm font-semibold">Studio photo</span>
            <span className="block text-xs text-muted">Two of your phone screens in a real product photo</span>
          </span>
        </button>
      )}
      {(onCover || onRemove) && (
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          {onCover && (
            <button type="button" className={btnGhost} onClick={onCover}>
              Use at the top
            </button>
          )}
          {onRemove && (
            <button type="button" className={`${btnGhost} text-[#c2410c]`} onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A screen as a picture with its real size (the size decides its frame) */
function pictureOf(file: Blob, name: string): Promise<Picture> {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src, width: img.naturalWidth, height: img.naturalHeight, name });
    img.onerror = () => resolve({ src, width: 1, height: 2, name });
    img.src = src;
  });
}

/* ---------- Share: the finished page as a web page, PDF or Markdown ---------- */
function ShareMenu({ gaps, onPick }: { gaps: number; onPick: (kind: "html" | "pdf" | "md") => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const items = [
    { kind: "html" as const, label: "Web page", hint: "One .html file, images inside. Open it anywhere or put it online." },
    { kind: "pdf" as const, label: "PDF", hint: "For applications and email. Uses your browser’s “Save as PDF”." },
    { kind: "md" as const, label: "Markdown + images", hint: "A .zip for Notion, Medium, GitHub or your portfolio builder." },
  ];
  return (
    <div ref={box} className="relative">
      <button type="button" className={`${btnSmallDark} shrink-0 gap-1.5 whitespace-nowrap`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Share <span aria-hidden className="text-xs">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-80 rounded-3xl border border-line bg-white p-2 shadow-lift">
          {items.map((it) => (
            <button
              key={it.kind}
              type="button"
              role="menuitem"
              disabled={busy !== null}
              onClick={async () => {
                setBusy(it.kind);
                await onPick(it.kind);
                setBusy(null);
                setOpen(false);
              }}
              className={`block w-full rounded-2xl px-3.5 py-3 text-left transition hover:bg-surface disabled:opacity-60 ${focusRing}`}
            >
              <span className="block text-[15px] font-medium">{busy === it.kind ? "Preparing…" : it.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">{it.hint}</span>
            </button>
          ))}
          <p className="mx-3.5 mb-2 mt-1 border-t border-line pt-2.5 text-xs leading-relaxed text-muted">
            {gaps > 0
              ? `Missing parts, sources and hidden sections are left out. ${gaps} ${gaps === 1 ? "part is" : "parts are"} still missing.`
              : "Sources and hidden sections are left out."}
          </p>
        </div>
      )}
    </div>
  );
}

const TOPIC_LABEL: Record<string, string> = {
  overview: "Overview",
  problem: "Problem",
  users: "Users & personas",
  research: "Research",
  competitors: "Competitive analysis",
  process: "Design process",
  decisions: "Key decisions",
  testing: "Testing",
  outcome: "Outcome",
  reflection: "Reflection",
};

/* ---------- Recruiter check ---------- */
function scoreColor(score: number) {
  return score >= 85 ? "#3e7a57" : score >= 65 ? "#e0a100" : "#e5603b";
}

function Ring({ score, size = 28, stroke = 3 }: { score: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8e4dc" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={scoreColor(score)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
    </svg>
  );
}

function RecruiterPanel({
  story,
  onClose,
  onFix,
  onRole,
}: {
  story: Story;
  onClose: () => void;
  onFix: (topic: TopicKey) => void;
  onRole: () => void;
}) {
  const { checks, score, verdict } = recruiterCheck(story);
  const todo = checks.filter((c) => !c.ok);
  const done = checks.filter((c) => c.ok);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/10" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-label="Recruiter check" className="flex h-full w-full max-w-[420px] flex-col overflow-y-auto border-l border-line bg-white shadow-lift">
        <div className="flex items-start justify-between gap-4 border-b border-line p-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Ring score={score} size={64} stroke={5} />
              <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold">{score}</span>
            </div>
            <div>
              <p className="text-lg font-semibold">{verdict}</p>
              <p className="text-sm text-muted">What recruiters look for in a UX case study</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-foreground ${focusRing}`}>
            ×
          </button>
        </div>

        <div className="p-6">
          {todo.length > 0 && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">To improve · {todo.length}</p>
              <ul className="mt-3 space-y-2.5">
                {todo.map((c) => (
                  <li key={c.id} className="rounded-2xl border border-line p-4">
                    <div className="flex items-start gap-3">
                      <span aria-hidden className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-dashed" style={{ borderColor: scoreColor(40) }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium">{c.label}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted">{c.why}</p>
                        {c.note && <p className="mt-1 text-xs text-quiet">Now: {c.note}</p>}
                        {c.topic && (
                          <button type="button" className={`${btnSmallDark} mt-3`} onClick={() => onFix(c.topic!)}>
                            ✦ Fill in with Vera
                          </button>
                        )}
                        {c.id === "role" && (
                          <button type="button" className={`${btnSmallDark} mt-3`} onClick={onRole}>
                            Add your role
                          </button>
                        )}
                        {(c.id === "you" || c.id === "numbers" || c.id === "screens" || c.id === "length") && (
                          <p className="mt-2 text-xs leading-relaxed text-muted">
                            {c.id === "you"
                              ? "Tip: click a sentence and say what you did yourself."
                              : c.id === "numbers"
                                ? "Tip: add numbers from your research or testing, like participants or a SUS score, to your files or answers."
                                : c.id === "screens"
                                  ? "Tip: click “+ Screen” on a section to add your screens."
                                  : "Tip: hide or shorten sections that repeat themselves."}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className={`text-xs font-semibold uppercase tracking-wider text-muted ${todo.length ? "mt-7" : ""}`}>Done · {done.length}</p>
          <ul className="mt-3 space-y-1">
            {done.map((c) => (
              <li key={c.id} className="flex items-start gap-3 rounded-xl px-2 py-2">
                <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-moss-soft text-[11px] text-moss">
                  ✓
                </span>
                <div className="min-w-0">
                  <p className="text-[15px]">{c.label}</p>
                  {c.note && <p className="text-xs text-quiet">{c.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

/* ---------- Ask Vera: an AI design assistant for the whole page ---------- */
type ChatMessage = { id: string; role: "user" | "vera"; text: string; changed?: boolean; skipped?: string[]; error?: boolean };

const QUICK = ["Make it shorter", "Make the opening punchier", "Rephrase my sentences to sound clearer", "More “I”, less “we”", "Make it clean, modern and minimal", "Show the process as a flow"];
const EXAMPLES = [
  "Make it dark and modern",
  "Put the deadlines screen in Testing, zoomed in",
  "Add a section called “What I’d build next” about email reminders",
  "Move Testing before Key decisions",
];

function AskPanel({
  chat,
  busy,
  onAsk,
  onUndo,
  canUndo,
  onClose,
  practice,
}: {
  chat: ChatMessage[];
  busy: boolean;
  onAsk: (message: string) => void;
  onUndo: () => void;
  canUndo: boolean;
  onClose: () => void;
  practice: boolean;
}) {
  const [text, setText] = useState("");
  useEffect(() => {
    const draft = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      window.setTimeout(() => {
        const el = input.current;
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      }, 0);
    };
    window.addEventListener("vera:ask-draft", draft);
    return () => window.removeEventListener("vera:ask-draft", draft);
  }, []);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (chat.length || busy) list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); // the greeting stays at the top
  }, [chat.length, busy]);
  useEffect(() => input.current?.focus(), []);
  const send = (m: string) => {
    if (!m.trim() || busy) return;
    onAsk(m);
    setText("");
  };
  const lastVera = [...chat].reverse().find((m) => m.role === "vera");
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (m: ChatMessage) => {
    navigator.clipboard?.writeText(m.text).then(() => {
      setCopied(m.id);
      window.setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
    });
  };

  return (
    <aside
      aria-label="Ask Vera"
      className="vera-slide-in fixed bottom-0 right-0 top-16 z-40 flex w-full flex-col border-l border-line bg-canvas sm:w-[440px]"
    >
      {/* Collapse handle on the panel's edge */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Ask Vera"
        title="Close"
        className={`absolute -left-5 top-1/2 hidden h-16 w-10 -translate-y-1/2 items-center justify-center rounded-2xl border border-line bg-white text-muted shadow-soft transition hover:text-foreground sm:flex ${focusRing}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>

      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold">
          <Logo size={26} /> Ask Vera
        </p>
        <button type="button" onClick={onClose} aria-label="Close Ask Vera" className={`flex h-9 w-9 items-center justify-center rounded-full text-lg text-muted hover:bg-surface hover:text-foreground ${focusRing}`}>
          ×
        </button>
      </div>

      {/* The conversation */}
      <div ref={list} className="flex-1 overflow-y-auto px-6 pb-6 pt-2" aria-live="polite">
        {chat.length === 0 && (
          <div className="pt-4">
            <Logo size={44} />
            <p className="mt-5 font-display text-[26px] leading-tight tracking-[-0.02em]" style={{ fontFamily: "var(--font-display)" }}>
              What should we change?
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Tell me what you’d like, like you’d tell a designer. I change the page right away, and you can undo anything. I only use what’s
              in your work or what you tell me here, so I won’t make things up.
            </p>
            <p className="mt-7 text-xs font-semibold uppercase tracking-wider text-muted">Try</p>
            <div className="mt-2.5 grid gap-2">
              {EXAMPLES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => send(e)}
                  className={`group flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left text-[15px] transition hover:border-foreground/30 ${focusRing}`}
                >
                  {e}
                  <span aria-hidden className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand">→</span>
                </button>
              ))}
            </div>
            {practice && <p className="mt-6 rounded-2xl bg-accent-soft p-3.5 text-sm leading-relaxed">Practice mode: I understand only simple requests until an AI key is added.</p>}
          </div>
        )}

        <div className="space-y-6">
          {chat.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-br-lg bg-white px-4 py-3 text-[15px] leading-relaxed shadow-soft ring-1 ring-line">{m.text}</p>
              </div>
            ) : (
              <div key={m.id}>
                <div className="flex gap-3">
                  <span className="mt-0.5 shrink-0">
                    <Logo size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`whitespace-pre-line text-[16px] leading-[1.7] ${m.error ? "rounded-2xl bg-accent-soft px-3.5 py-2.5" : ""}`}>{m.text}</p>
                    {m.skipped && m.skipped.length > 0 && (
                      <p className="mt-2 text-sm leading-relaxed text-muted">
                        <span className="font-medium text-foreground">Not done:</span> {m.skipped.join("; ")}.
                      </p>
                    )}
                    {/* Actions under the reply */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1 text-muted">
                      <button type="button" onClick={() => copy(m)} title="Copy" aria-label="Copy reply" className={chatIcon}>
                        {copied === m.id ? (
                          <span className="text-xs font-medium text-moss">Copied</span>
                        ) : (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <rect x="9" y="9" width="12" height="12" rx="2.5" />
                            <path d="M5 15V5a2 2 0 012-2h10" />
                          </svg>
                        )}
                      </button>
                      {m.changed && (
                        <span className="ml-1 inline-flex h-7 items-center gap-1.5 rounded-full bg-moss-soft px-2.5 text-xs font-medium text-moss">
                          <span aria-hidden>✓</span> Page updated
                        </span>
                      )}
                      {m.changed && m === lastVera && canUndo && (
                        <button type="button" onClick={onUndo} className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium hover:bg-surface hover:text-foreground ${focusRing}`}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M9 14L4 9l5-5" />
                            <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
                          </svg>
                          Undo this
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ),
          )}
          {busy && (
            <div className="flex items-center gap-3 text-[15px] text-muted">
              <span className="vera-pulse shrink-0">
                <Logo size={22} />
              </span>
              Vera is working on it…
            </div>
          )}
        </div>
      </div>

      {/* Suggestions and the message box */}
      <div className="px-4 pb-4">
        <div className="-mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => send(q)}
              className={`h-8 shrink-0 rounded-full border border-line bg-white px-3 text-[13px] transition hover:border-foreground/40 disabled:opacity-50 ${focusRing}`}
            >
              {q}
            </button>
          ))}
        </div>
        <div className="rounded-[26px] border border-line bg-white p-2 shadow-soft transition focus-within:border-foreground/40 focus-within:shadow-lift">
          <textarea
            ref={input}
            rows={2}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(180, Math.max(56, e.target.scrollHeight))}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            placeholder="Ask Vera to change anything…"
            aria-label="Message to Vera"
            className="block max-h-44 min-h-14 w-full resize-none bg-transparent px-3 pt-2 text-[16px] leading-relaxed outline-none placeholder:text-muted/70"
          />
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            <p className="text-xs text-muted">Enter to send · Shift + Enter for a new line</p>
            <button
              type="button"
              onClick={() => send(text)}
              disabled={!text.trim() || busy}
              aria-label="Send"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition hover:brightness-95 disabled:bg-line disabled:text-muted ${focusRing}`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

const chatIcon = `inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 hover:bg-surface hover:text-foreground ${focusRing}`;

/** The Design menu: whole templates, colour variations, or ask Vera for a custom one */
function DesignMenu({ current, onPick, onAsk }: { current: Style; onPick: (s: Style, label: string) => void; onAsk: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  // Keep the panel inside the window: under the button, moved left when there isn't room, and scrollable when short
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const r = button.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(620, window.innerWidth - 32);
      const left = Math.max(16, Math.min(r.left, window.innerWidth - width - 16));
      const top = r.bottom + 8;
      setPlace({ top, left, width, maxHeight: window.innerHeight - top - 16 });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="relative" ref={box}>
      <button ref={button} type="button" className={`${btnGhost} shrink-0 gap-2 whitespace-nowrap px-3 md:px-4`} aria-label="Design" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${current.colors.bg} 50%, ${current.colors.accent} 50%)` }} />
        <span className="hidden md:inline">Design</span>
      </button>
      {open && place && (
        <div
          className="fixed z-50 overflow-y-auto overscroll-contain rounded-3xl border border-line bg-white p-5 shadow-xl"
          style={{ top: place.top, left: place.left, width: place.width, maxHeight: Math.max(240, place.maxHeight) }}
        >
          <div className="flex items-baseline justify-between">
            <p className="font-semibold">Templates</p>
            <p className="text-sm text-muted">Now: {current.name}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  onPick(t.style, t.label);
                  setOpen(false);
                }}
                className={`rounded-2xl border p-2 text-left transition hover:border-foreground ${focusRing} ${current.template === t.key ? "border-foreground ring-1 ring-foreground" : "border-line"}`}
              >
                <TemplatePreview style={t.style} />
                <p className="mt-2 px-1 text-sm font-semibold">{t.label}</p>
                <p className="px-1 pb-1 text-xs text-muted">{t.hint}</p>
              </button>
            ))}
          </div>
          <p className="mt-5 font-semibold">Colours</p>
          <p className="text-sm text-muted">Keep the layout, change the colours.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {COLOR_LOOKS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => onPick(tidyStyle(current, { colors: c.colors, name: `${current.name.split(" · ")[0]} · ${c.label}` }), c.label)}
                className={`inline-flex h-9 items-center gap-2 rounded-full border border-line px-3 text-sm hover:border-foreground ${focusRing}`}
              >
                <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${c.colors.bg} 50%, ${c.colors.accent} 50%)` }} />
                {c.label}
              </button>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-surface p-4">
            <p className="text-sm">
              <span className="font-semibold">Want something else?</span> Describe it and Vera designs it, e.g. “warm and playful” or “like an Apple page”.
            </p>
            <button
              type="button"
              className={`${btnPrimary} shrink-0 whitespace-nowrap`}
              onClick={() => {
                setOpen(false);
                onAsk();
              }}
            >
              <Logo size={18} /> Ask Vera
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A tiny drawing of a template: hero, headline and a card row, in its own colours, fonts and shape */
function TemplatePreview({ style }: { style: Style }) {
  const c = style.colors;
  const centered = style.hero === "centered";
  const split = style.hero === "split";
  const r = Math.min(style.radius, 18) / 2;
  const card = (k: number) => (
    <span
      key={k}
      className="h-6 flex-1"
      style={{
        borderRadius: r,
        background: style.surfaces === "filled" ? `linear-gradient(160deg, ${c.stage0}, ${c.stage1})` : "transparent",
        border: style.surfaces === "outline" ? `1px solid ${c.line}` : undefined,
        borderTop: style.surfaces === "none" ? `1px solid ${c.line}` : undefined,
      }}
    />
  );
  return (
    <div aria-hidden className="h-28 overflow-hidden p-3" style={{ background: c.bg, color: c.fg, borderRadius: Math.max(6, r) }}>
      <div className={split ? "flex items-center gap-2" : ""}>
        <div className={split ? "flex-1" : centered ? "text-center" : ""}>
          <p
            className="leading-none"
            style={{ fontFamily: FONTS[style.display].css, fontWeight: style.weight, fontSize: 22 * style.scale, letterSpacing: `${style.tracking}em`, textTransform: style.uppercase ? "uppercase" : "none" }}
          >
            Abroadly
          </p>
          <p className="mt-1.5 text-[8px]" style={{ color: c.muted }}>
            A calmer way to plan a semester abroad
          </p>
        </div>
        {split && <span className="h-14 w-16" style={{ borderRadius: r, background: `linear-gradient(160deg, ${c.stage0}, ${c.stage1})` }} />}
      </div>
      <div className="mt-3 flex gap-1.5">{[0, 1, 2].map(card)}</div>
      <span className="mt-2 block h-1 w-6 rounded-full" style={{ background: c.accent }} />
    </div>
  );
}

/* ---------- The editor bar ---------- */

function EditorBar({
  name,
  mode,
  onMode,
  onBack,
  story,
  gaps,
  onCheck,
  onGaps,
  canUndo,
  onUndo,
  design,
  askOpen,
  onAsk,
  share,
  sources,
  onSources,
  onRewrite,
}: {
  name: string;
  mode: "edit" | "preview";
  onMode: (m: "edit" | "preview") => void;
  onBack: () => void;
  story: Story;
  gaps: number;
  onCheck: () => void;
  onGaps: () => void;
  canUndo: boolean;
  onUndo: () => void;
  design: React.ReactNode;
  askOpen: boolean;
  onAsk: () => void;
  share: React.ReactNode;
  sources: boolean;
  onSources: (on: boolean) => void;
  onRewrite?: () => void;
}) {
  const { score } = recruiterCheck(story);
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto grid h-16 max-w-[1400px] grid-cols-[1fr_auto] items-center gap-2 px-3 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 sm:px-6">
        {/* Where you are */}
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Vera, your stories" className={`hidden shrink-0 rounded-lg sm:block ${focusRing}`}>
            <Logo size={28} />
          </Link>
          <span aria-hidden className="hidden h-5 w-px bg-line sm:block" />
          <button type="button" onClick={onBack} title="What Vera found" aria-label="Back to what Vera found" className={iconBtn}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <p className="min-w-0 truncate text-[15px] font-semibold">{name}</p>
          {/* Status: the recruiter score, and what's still missing */}
          <div className="ml-1 hidden shrink-0 items-center rounded-full border border-line bg-white text-[13px] lg:flex">
            <button type="button" onClick={onCheck} title="Recruiter check" className={`inline-flex h-8 items-center gap-1.5 rounded-full pl-1 pr-3 hover:bg-surface ${focusRing}`}>
              <Ring score={score} size={24} />
              <span className="font-semibold">{score}</span>
            </button>
            {gaps > 0 && (
              <button type="button" onClick={onGaps} className={`inline-flex h-8 items-center gap-1.5 rounded-full border-l border-line px-3 hover:bg-surface ${focusRing}`}>
                <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />
                {gaps} missing
              </button>
            )}
          </div>
        </div>

        {/* Edit or look at it */}
        <div className="hidden items-center rounded-full border border-line bg-white p-1 sm:flex" role="radiogroup" aria-label="Mode">
          {(["edit", "preview"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => onMode(m)}
              className={`h-7 rounded-full px-4 text-sm font-medium transition ${focusRing} ${mode === m ? "bg-foreground text-white" : "text-muted hover:text-foreground"}`}
            >
              {m === "edit" ? "Edit" : "Preview"}
            </button>
          ))}
        </div>

        {/* What you do */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2">
          <button type="button" className={`${iconBtn} max-sm:hidden`} onClick={onUndo} disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
            </svg>
          </button>
          {design}
          <button
            type="button"
            onClick={onAsk}
            aria-pressed={askOpen}
            aria-label="Ask Vera"
            className={`inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border pl-2 pr-2 text-sm font-medium transition md:pr-4 ${focusRing} ${askOpen ? "border-brand bg-brand-soft text-foreground" : "border-line bg-white hover:border-foreground/40"}`}
          >
            <Logo size={20} />
            <span className="hidden md:inline">Ask Vera</span>
          </button>
          {share}
          <MoreMenu
            mode={mode}
            onMode={onMode}
            canUndo={canUndo}
            onUndo={onUndo}
            sources={sources}
            onSources={onSources}
            onRewrite={onRewrite}
            onBack={onBack}
            score={score}
            onCheck={onCheck}
          />
        </div>
      </div>
    </header>
  );
}

const iconBtn = `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-foreground transition hover:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;

/** The less-used tools, tucked away */
function MoreMenu({
  mode,
  sources,
  onSources,
  onRewrite,
  onBack,
  score,
  onCheck,
  onMode,
  canUndo,
  onUndo,
}: {
  mode: "edit" | "preview";
  onMode: (m: "edit" | "preview") => void;
  canUndo: boolean;
  onUndo: () => void;
  score: number;
  onCheck: () => void;
  sources: boolean;
  onSources: (on: boolean) => void;
  onRewrite?: () => void;
  onBack: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const item = `flex w-full items-start gap-3 rounded-2xl px-3.5 py-2.5 text-left transition hover:bg-surface disabled:opacity-40 ${focusRing}`;
  return (
    <div className="relative" ref={box}>
      <button type="button" className={iconBtn} aria-label="More" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-72 max-w-[calc(100vw-24px)] rounded-3xl border border-line bg-white p-2 shadow-lift">
          {/* On a phone, the switch and Undo live here */}
          <button
            type="button"
            role="menuitem"
            className={`${item} sm:hidden`}
            onClick={() => {
              setOpen(false);
              onMode(mode === "edit" ? "preview" : "edit");
            }}
          >
            <span aria-hidden className="mt-0.5 w-4 text-center">{mode === "edit" ? "◉" : "✎"}</span>
            <span className="block text-[15px] font-medium">{mode === "edit" ? "Preview" : "Edit"}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canUndo}
            className={`${item} sm:hidden`}
            onClick={() => {
              setOpen(false);
              onUndo();
            }}
          >
            <span aria-hidden className="mt-0.5 w-4 text-center">↶</span>
            <span className="block text-[15px] font-medium">Undo</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} lg:hidden`}
            onClick={() => {
              setOpen(false);
              onCheck();
            }}
          >
            <span aria-hidden className="mt-0.5 w-4 text-center">◔</span>
            <span>
              <span className="block text-[15px] font-medium">Recruiter check · {score}</span>
              <span className="block text-xs text-muted">How ready it is to send, and what to fix.</span>
            </span>
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={sources} disabled={mode !== "edit"} className={item} onClick={() => onSources(!sources)}>
            <span aria-hidden className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${sources ? "border-foreground bg-foreground text-white" : "border-line"}`}>
              {sources && "✓"}
            </span>
            <span>
              <span className="block text-[15px] font-medium">Show sources</span>
              <span className="block text-xs text-muted">Where each line came from. Only you see them.</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!onRewrite}
            className={item}
            onClick={() => {
              setOpen(false);
              onRewrite?.();
            }}
          >
            <span aria-hidden className="mt-0.5 w-4 text-center text-brand">✦</span>
            <span>
              <span className="block text-[15px] font-medium">Rewrite</span>
              <span className="block text-xs text-muted">Vera writes it again. Your design and your own words stay.</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onBack();
            }}
          >
            <span aria-hidden className="mt-0.5 w-4 text-center">←</span>
            <span>
              <span className="block text-[15px] font-medium">What Vera found</span>
              <span className="block text-xs text-muted">The facts, numbers and sources from your work.</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/** A small tip for editing, shown until it's dismissed */
function EditTip() {
  // Only shown in the browser, after the story loads, so reading the saved choice here is safe
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window === "undefined" || localStorage.getItem("vera:tip-edit") === "1";
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 text-sm text-muted">
      <p>
        <span className="font-semibold text-foreground">Tip:</span> click any text to change it, click a screen to swap it, and hover a section to move, hide or
        delete it.
      </p>
      <button
        type="button"
        className={`shrink-0 rounded-full px-2 text-lg leading-none text-muted hover:text-foreground ${focusRing}`}
        aria-label="Hide tip"
        onClick={() => {
          setHidden(true);
          try {
            localStorage.setItem("vera:tip-edit", "1");
          } catch {}
        }}
      >
        ×
      </button>
    </div>
  );
}

/* ---------- The format bar: styling the selected text ---------- */

const SWATCHES = ["#111111", "#4b5563", "#9ca3af", "#e5603b", "#dc2626", "#ca8a04", "#16a34a", "#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ffffff"];
const CASES: { key: TextStyle["case"]; label: string; title: string }[] = [
  { key: undefined, label: "Aa", title: "As written" },
  { key: "upper", label: "AA", title: "UPPERCASE" },
  { key: "lower", label: "aa", title: "lowercase" },
  { key: "capitalize", label: "Ab", title: "Each Word Capitalised" },
];
const ALIGNS = [
  { key: "left" as const, title: "Align left", d: "M4 6h16M4 12h10M4 18h13" },
  { key: "center" as const, title: "Centre", d: "M4 6h16M7 12h10M5.5 18h13" },
  { key: "right" as const, title: "Align right", d: "M4 6h16M10 12h10M7 18h13" },
];

/** What the selected text is, in words (for Ask Vera and screen readers) */
function pathLabel(p: TextPath, story: Story) {
  const sec = "section" in p ? story.sections.find((x) => x.id === p.section)?.label : undefined;
  switch (p.at) {
    case "title":
      return "the title";
    case "tagline":
      return "the intro line";
    case "meta":
      return `the ${p.key}`;
    case "headline":
      return `the ${sec ?? ""} headline`;
    case "label":
      return `the ${sec ?? ""} label`;
    case "line":
      return `this sentence in ${sec ?? "the section"}`;
    case "metric":
      return `this number in ${sec ?? "the section"}`;
    default:
      return `this text in ${sec ?? "the section"}`;
  }
}

/** Is there a word selection inside this element? */
function selectionIn(el: HTMLElement | null) {
  const sel = window.getSelection();
  if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const r = sel.getRangeAt(0);
  return el.contains(r.commonAncestorContainer) ? r : null;
}

/** A selection as character positions in an element's text, and back */
function offsetsOf(el: HTMLElement, r: Range) {
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(r.startContainer, r.startOffset);
  const start = before.toString().length;
  return { start, end: start + r.toString().length };
}
function rangeAt(el: HTMLElement, start: number, end: number) {
  const r = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let node: Node | null;
  let set = false;
  while ((node = walker.nextNode())) {
    const len = node.textContent?.length ?? 0;
    if (!set && start <= seen + len) {
      r.setStart(node, start - seen);
      set = true;
    }
    if (set && end <= seen + len) {
      r.setEnd(node, end - seen);
      return r;
    }
    seen += len;
  }
  r.selectNodeContents(el);
  return r;
}

function FormatBar({
  path,
  story,
  design,
  onStyle,
  onReset,
  onResetAll,
  onAsk,
  onDelete,
  onList,
}: {
  path: TextPath;
  story: Story;
  design: Style;
  onStyle: (patch: Partial<TextStyle>) => void;
  onReset: () => void;
  onResetAll: () => void;
  onAsk: (label: string, text: string) => void;
  onDelete?: () => void;
  onList?: () => void;
}) {
  const key = pathKey(path);
  const look = story.textStyles?.[key] ?? {};
  const words = canFormatWords(path);
  const bar = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean; h: number } | null>(null);
  const [menu, setMenu] = useState<"font" | "color" | "more" | "link" | null>(null);
  const [, tick] = useState(0); // re-read the word formatting under the cursor
  const savedRange = useRef<{ start: number; end: number } | null>(null); // as character positions: the text is redrawn when it saves
  const [link, setLink] = useState("https://");
  const el = () => document.querySelector<HTMLElement>(`[data-tkey="${CSS.escape(key)}"]`);

  // Stay just above the selected text (or below it when there's no room), inside the window
  useEffect(() => {
    let frame = 0;
    const place = () => {
      const target = el();
      const b = bar.current;
      if (!target || !b) return setPos(null);
      const r = target.getBoundingClientRect();
      const w = b.offsetWidth;
      const h = b.offsetHeight;
      const below = r.top - h - 12 < 72;
      const next = { top: below ? r.bottom + 12 : r.top - h - 12, left: Math.min(Math.max(12, r.left), window.innerWidth - w - 12), below, h };
      setPos((p) => (p && p.top === next.top && p.left === next.left && p.h === next.h ? p : next));
    };
    const loop = () => {
      place();
      frame = requestAnimationFrame(loop);
    };
    loop();
    const onSel = () => tick((n) => n + 1);
    document.addEventListener("selectionchange", onSel);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", onSel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const keep = (e: React.MouseEvent) => e.preventDefault(); // keep the text focused and its words selected
  const size = (() => {
    const t = el();
    return t ? Math.round(parseFloat(getComputedStyle(t).fontSize)) : look.size ?? 16;
  })();
  const color = look.color ?? (() => {
    const t = el();
    if (!t) return design.colors.fg;
    const m = getComputedStyle(t).color.match(/\d+/g);
    return m ? `#${m.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, "0")).join("")}` : design.colors.fg;
  })();

  // B / I / U / S: on the selected words of a sentence, else on the whole text
  const toggle = (which: "bold" | "italic" | "underline" | "strike") => {
    const range = words ? selectionIn(el()) : null;
    if (range) {
      document.execCommand(which === "strike" ? "strikeThrough" : which);
      tick((n) => n + 1);
      return;
    }
    onStyle({ [which]: look[which] ? undefined : true });
  };
  const on = (which: "bold" | "italic" | "underline" | "strike") => {
    if (words && selectionIn(el())) {
      try {
        return document.queryCommandState(which === "strike" ? "strikeThrough" : which);
      } catch {
        return false;
      }
    }
    return Boolean(look[which]);
  };
  const inLink = () => {
    const n = window.getSelection()?.anchorNode;
    return Boolean(n && el()?.contains(n) && (n instanceof HTMLElement ? n : n.parentElement)?.closest("a"));
  };
  const caseNow = CASES.findIndex((c) => c.key === look.case);
  const alignNow = look.align ?? "left";
  const sectionId = "section" in path ? path.section : undefined;
  const listOn = Boolean(sectionId && story.textStyles?.[listKey(sectionId)]?.list);
  const readable = contrast(color, design.colors.bg) >= 3;

  const btn = (active = false) =>
    `inline-flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-[15px] transition ${focusRing} ${active ? "bg-brand-soft text-foreground ring-1 ring-brand/40" : "text-foreground hover:bg-surface"} disabled:cursor-not-allowed disabled:opacity-35`;
  const sep = <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />;

  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={`Format ${pathLabel(path, story)}`}
      className="vera-format fixed z-[45] flex max-w-[calc(100vw-24px)] items-center gap-0.5 overflow-x-auto rounded-2xl border border-line bg-white p-1.5 shadow-lift"
      style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }}
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest("input")) keep(e);
      }}
    >
      {/* Ask Vera about this text */}
      <button type="button" className={`${btn()} gap-2 pl-1.5 pr-3 font-medium`} onClick={() => onAsk(pathLabel(path, story), el()?.textContent ?? "")}>
        <Logo size={22} /> Ask Vera
      </button>
      {sep}

      {/* Font */}
      <div className="relative shrink-0">
        <button type="button" aria-expanded={menu === "font"} className={`${btn(menu === "font")} w-40 justify-between gap-2 border border-line px-3`} onClick={() => setMenu(menu === "font" ? null : "font")}>
          <span className="truncate" style={{ fontFamily: look.font ? FONTS[look.font].css : undefined }}>
            {look.font ? FONTS[look.font].label : "Design font"}
          </span>
          <span aria-hidden className="text-xs text-muted">▾</span>
        </button>
      </div>

      {/* Size */}
      <div className="flex shrink-0 items-center rounded-xl border border-line">
        <button type="button" aria-label="Smaller" className={btn()} onClick={() => onStyle({ size: Math.max(10, size - (size > 40 ? 4 : 1)) })}>
          −
        </button>
        <button type="button" title="Back to the design's size" className="w-10 text-center text-[15px] tabular-nums" onClick={() => onStyle({ size: undefined })}>
          {size}
        </button>
        <button type="button" aria-label="Bigger" className={btn()} onClick={() => onStyle({ size: Math.min(200, size + (size >= 40 ? 4 : 1)) })}>
          +
        </button>
      </div>
      {sep}

      {/* Colour */}
      <div className="relative shrink-0">
        <button type="button" aria-label="Text colour" aria-expanded={menu === "color"} className={`${btn(menu === "color")} flex-col gap-0.5`} onClick={() => setMenu(menu === "color" ? null : "color")}>
          <span className="text-[15px] font-semibold leading-none">A</span>
          <span className="h-1 w-5 rounded-full" style={{ background: color }} />
        </button>
      </div>

      <button type="button" aria-label="Bold" aria-pressed={on("bold")} className={`${btn(on("bold"))} font-bold`} onClick={() => toggle("bold")}>
        B
      </button>
      <button type="button" aria-label="Italic" aria-pressed={on("italic")} className={`${btn(on("italic"))} font-serif italic`} onClick={() => toggle("italic")}>
        I
      </button>
      <button type="button" aria-label="Underline" aria-pressed={on("underline")} className={`${btn(on("underline"))} underline underline-offset-2`} onClick={() => toggle("underline")}>
        U
      </button>
      <button type="button" aria-label="Strikethrough" aria-pressed={on("strike")} className={`${btn(on("strike"))} line-through`} onClick={() => toggle("strike")}>
        S
      </button>
      <button
        type="button"
        title={`Case: ${CASES[(caseNow + 1) % CASES.length].title}`}
        aria-label="Change case"
        className={btn(caseNow > 0)}
        onClick={() => onStyle({ case: CASES[(caseNow + 1) % CASES.length].key })}
      >
        {CASES[caseNow < 0 ? 0 : caseNow].label}
      </button>
      {sep}

      {/* Alignment */}
      {ALIGNS.map((a) => (
        <button key={a.key} type="button" aria-label={a.title} aria-pressed={alignNow === a.key && Boolean(look.align)} className={btn(look.align === a.key)} onClick={() => onStyle({ align: look.align === a.key ? undefined : a.key })}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d={a.d} />
          </svg>
        </button>
      ))}

      {/* List and link: for sentences */}
      <button type="button" aria-label="Show as bullets" aria-pressed={listOn} disabled={!onList} className={btn(listOn)} onClick={onList}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M9 6h11M9 12h11M9 18h11" />
          <circle cx="4.5" cy="6" r="1" fill="currentColor" />
          <circle cx="4.5" cy="12" r="1" fill="currentColor" />
          <circle cx="4.5" cy="18" r="1" fill="currentColor" />
        </svg>
      </button>
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={inLink() ? "Remove link" : "Add a link"}
          title={words ? (inLink() ? "Remove link" : "Select words, then add a link") : "Links work in sentences"}
          disabled={!words}
          className={btn(menu === "link" || inLink())}
          onClick={() => {
            if (inLink()) {
              document.execCommand("unlink");
              tick((n) => n + 1);
              return;
            }
            const target = el();
            const r = selectionIn(target);
            if (!r || !target) return;
            savedRange.current = offsetsOf(target, r);
            setLink("https://");
            setMenu("link");
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
            <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </svg>
        </button>
      </div>
      <button type="button" aria-label="Delete" title={onDelete ? "Delete" : "This text can’t be deleted"} disabled={!onDelete} className={`${btn()} hover:text-[#c2410c]`} onClick={onDelete}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" />
        </svg>
      </button>
      <button type="button" aria-label="More" aria-expanded={menu === "more"} className={btn(menu === "more")} onClick={() => setMenu(menu === "more" ? null : "more")}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* Menus, opening under (or above) the bar */}
      {menu && pos && (
        <div
          className="vera-format-menu fixed z-[46] w-72 rounded-2xl border border-line bg-white p-2 shadow-lift"
          style={{
            left: Math.min(pos.left, window.innerWidth - 300),
            top: pos.below ? pos.top + pos.h + 8 : undefined,
            bottom: pos.below ? undefined : window.innerHeight - pos.top + 8,
          }}
          onMouseDown={(e) => {
            if (!(e.target as HTMLElement).closest("input")) keep(e);
          }}
        >
          {menu === "font" && (
            <div className="max-h-80 overflow-y-auto">
              <style>{`@import url("https://fonts.googleapis.com/css2?${FONT_KEYS.map((k) => `family=${FONTS[k].google}`).join("&")}&display=swap");`}</style>
              <button type="button" className={`${menuItem} ${!look.font ? "bg-surface" : ""}`} onClick={() => onStyle({ font: undefined })}>
                Design font <span className="text-xs text-muted">· from the template</span>
              </button>
              {FONT_KEYS.map((k) => (
                <button key={k} type="button" className={`${menuItem} text-[17px] ${look.font === k ? "bg-surface" : ""}`} style={{ fontFamily: FONTS[k].css }} onClick={() => onStyle({ font: k })}>
                  {FONTS[k].label}
                </button>
              ))}
            </div>
          )}
          {menu === "color" && (
            <div className="p-1">
              <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">Your design</p>
              <div className="mt-2 flex gap-2 px-1">
                {[design.colors.fg, design.colors.muted, design.colors.accent, design.colors.frame].map((c, i) => (
                  <button key={`${c}${i}`} type="button" aria-label={`Use ${c}`} className={`h-8 w-8 rounded-full ring-1 ring-black/10 ${color === c ? "ring-2 ring-foreground ring-offset-2" : ""}`} style={{ background: c }} onClick={() => onStyle({ color: c })} />
                ))}
              </div>
              <p className="mt-3 px-1 text-xs font-semibold uppercase tracking-wider text-muted">More</p>
              <div className="mt-2 grid grid-cols-6 gap-2 px-1">
                {SWATCHES.map((c) => (
                  <button key={c} type="button" aria-label={`Use ${c}`} className={`h-8 w-8 rounded-full ring-1 ring-black/10 ${color === c ? "ring-2 ring-foreground ring-offset-2" : ""}`} style={{ background: c }} onClick={() => onStyle({ color: c })} />
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line px-1 pt-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="color" value={color} onChange={(e) => onStyle({ color: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-white" />
                  Custom
                </label>
                <button type="button" className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-surface hover:text-foreground" onClick={() => onStyle({ color: undefined })}>
                  Reset
                </button>
              </div>
              {!readable && <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-xs leading-relaxed">This colour is hard to read on your page’s background.</p>}
            </div>
          )}
          {menu === "link" && (
            <form
              className="p-1"
              onSubmit={(e) => {
                e.preventDefault();
                const url = link.trim();
                if (!/^(https?:\/\/|mailto:)\S+\.\S+/.test(url) && !/^mailto:\S+@\S+/.test(url)) return;
                const target = el();
                const at = savedRange.current;
                if (target && at) {
                  target.focus();
                  const sel = window.getSelection();
                  sel?.removeAllRanges();
                  sel?.addRange(rangeAt(target, at.start, at.end));
                  document.execCommand("createLink", false, url);
                  target.blur(); // saves the sentence with its link
                }
                setMenu(null);
              }}
            >
              <label htmlFor="vera-link" className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Link the selected words
              </label>
              <input id="vera-link" autoFocus value={link} onChange={(e) => setLink(e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-line px-3 text-[15px] outline-none focus:border-foreground" />
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" className={btnGhost} onClick={() => setMenu(null)}>
                  Cancel
                </button>
                <button type="submit" className={btnSmallDark}>
                  Add link
                </button>
              </div>
            </form>
          )}
          {menu === "more" && (
            <div className="space-y-1 p-1">
              {(
                [
                  ["Line height", "leading", look.leading, 0.1, (v: number) => v.toFixed(1), 1.6, 0.9, 2.4],
                  ["Letter spacing", "tracking", look.tracking, 0.01, (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(0)}`, 0, -0.08, 0.2],
                ] as const
              ).map(([label, prop, value, step, show, start, min, max]) => (
                <div key={prop} className="flex items-center justify-between rounded-xl px-2 py-1.5">
                  <span className="text-sm">{label}</span>
                  <div className="flex items-center rounded-xl border border-line">
                    <button type="button" aria-label={`Less ${label.toLowerCase()}`} className={btn()} onClick={() => onStyle({ [prop]: Math.max(min, Number(((value ?? start) - step).toFixed(2))) })}>
                      −
                    </button>
                    <span className="w-12 text-center text-sm tabular-nums">{value === undefined ? "Auto" : show(value)}</span>
                    <button type="button" aria-label={`More ${label.toLowerCase()}`} className={btn()} onClick={() => onStyle({ [prop]: Math.min(max, Number(((value ?? start) + step).toFixed(2))) })}>
                      +
                    </button>
                  </div>
                </div>
              ))}
              <div className="my-1 border-t border-line" />
              <button type="button" className={menuItem} disabled={!story.textStyles?.[key]} onClick={onReset}>
                Reset to design <span className="block text-xs text-muted">Undo your styling of this text</span>
              </button>
              <button type="button" className={menuItem} disabled={!Object.keys(story.textStyles ?? {}).length} onClick={onResetAll}>
                Reset all text styles <span className="block text-xs text-muted">Every text follows the template again</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const menuItem = `block w-full rounded-xl px-3 py-2 text-left text-[15px] transition hover:bg-surface disabled:opacity-40 ${focusRing}`;
