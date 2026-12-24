"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnSmallDark, focusRing } from "@/components/ui";
import { recolor, svgDataUrl, type ArtKind } from "@/lib/art";
import type { Draft, Illustration, Visual } from "@/lib/draft";
import { KIND } from "@/lib/export";
import type { Theme } from "@/lib/themes";
import type { Material } from "@/lib/types";

// The screenshots a section shows automatically: the ones its sentences point to
export function autoImages(draft: Draft, key: string): string[] {
  const ids = (draft.sections[key] ?? [])
    .filter((s) => !s.placeholder)
    .flatMap((s) => s.sources.filter((r) => r.startsWith("material:")).map((r) => r.slice(9)));
  return [...new Set(ids)];
}

export async function drawFor(scene: string, kind: ArtKind): Promise<Illustration> {
  const res = await fetch("/api/illustrate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scene, kind, seed: Math.floor(Math.random() * 1e9) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Couldn’t draw it.");
  return { kind: "svg", svg: data.svg, ai: data.ai, brief: scene };
}

/* ---------- One section's visuals ---------- */
export default function VisualsPanel({
  draft,
  sectionKey,
  label,
  materials,
  look,
  onChange,
  onBack,
}: {
  draft: Draft;
  sectionKey: string;
  label: string;
  materials: Material[];
  look: Theme;
  onChange: (visual: Visual) => Promise<void>;
  onBack: () => void;
}) {
  const visual: Visual = draft.visuals?.[sectionKey] ?? {};
  const kind = (KIND[sectionKey] ?? "intro") as ArtKind;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [describing, setDescribing] = useState(false);
  const [scene, setScene] = useState(visual.illustration?.kind === "svg" ? (visual.illustration.brief ?? "") : "");
  const [headline, setHeadline] = useState(visual.headline ?? "");
  const file = useRef<HTMLInputElement>(null);
  const images = materials.filter((m) => m.type === "image" && m.file);
  const shown = visual.images ?? autoImages(draft, sectionKey);

  const save = (patch: Partial<Visual>) => onChange({ ...visual, ...patch });

  async function draw(brief: string) {
    setBusy("draw");
    setError(null);
    try {
      await save({ illustration: await drawFor(brief, kind) });
      setDescribing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function upload(f: File) {
    if (!["image/png", "image/jpeg"].includes(f.type) || f.size > 5 * 1024 * 1024) {
      setError("Use a PNG or JPG up to 5 MB.");
      return;
    }
    const dataUrl = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.readAsDataURL(f);
    });
    setError(null);
    await save({ illustration: { kind: "image", dataUrl, name: f.name } });
  }

  async function buildSteps() {
    setBusy("steps");
    setError(null);
    try {
      const res = await fetch("/api/visualize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: {},
          sections: [
            {
              key: sectionKey,
              label,
              kind,
              sentences: (draft.sections[sectionKey] ?? []).filter((s) => !s.placeholder).map((s) => s.text),
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const steps = data.sections?.[0]?.steps ?? [];
      if (steps.length < 2) setError("Your process text describes fewer than two steps. Add more in the draft or the chat.");
      else await save({ steps });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const il = visual.illustration;
  const preview = il ? (il.kind === "svg" ? svgDataUrl(recolor(il.svg, look)) : il.dataUrl) : null;
  const steps = visual.steps ?? [];

  return (
    <div className="card p-4">
      <button
        type="button"
        onClick={onBack}
        className={`rounded px-1 text-sm font-medium text-muted transition hover:text-foreground ${focusRing}`}
      >
        ← All sections
      </button>
      <p className="mt-3 px-1 text-lg font-semibold tracking-tight">{label}</p>

      {/* Headline */}
      <Block title="Headline" hint="A short point from this section’s own words.">
        <input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          onBlur={() => headline !== (visual.headline ?? "") && save({ headline })}
          maxLength={80}
          placeholder={label}
          className="h-10 w-full rounded-xl border border-line px-3 text-[15px] outline-none focus:border-foreground"
        />
      </Block>

      {/* Illustration */}
      <Block title="Illustration" hint="Decoration only: no text, data or screens.">
        {preview ? (
          <div className="overflow-hidden rounded-xl border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Section illustration" className="block w-full" />
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-sm text-muted">No illustration</p>
        )}
        {il && (
          <p className="mt-1.5 text-xs text-muted">
            {il.kind === "image" ? `Your illustration · ${il.name}` : il.ai ? "Drawn by AI" : "Generated artwork"}
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className={`${btnSmallDark} w-full px-2`}
            disabled={busy !== null}
            onClick={() => draw(il?.kind === "svg" ? (il.brief ?? "") : "")}
          >
            {busy === "draw" ? "Drawing…" : il ? "Regenerate" : "Generate"}
          </button>
          <button type="button" className={`${btnGhost} w-full px-2`} onClick={() => setDescribing((d) => !d)}>
            Describe…
          </button>
          <button type="button" className={`${btnGhost} w-full px-2`} onClick={() => file.current?.click()}>
            Upload own
          </button>
          <button
            type="button"
            className={`${btnGhost} w-full px-2`}
            disabled={!il}
            onClick={() => save({ illustration: null })}
          >
            Remove
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        {describing && (
          <div className="mt-2">
            <label htmlFor="scene" className="text-xs font-medium">
              What should it show?
            </label>
            <textarea
              id="scene"
              rows={3}
              value={scene}
              onChange={(e) => setScene(e.target.value)}
              placeholder="e.g. a student on a bench, booking a class on her phone"
              className="mt-1 w-full resize-y rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-foreground"
            />
            <button
              type="button"
              className={`${btnSmallDark} mt-1.5 w-full`}
              disabled={!scene.trim() || busy !== null}
              onClick={() => draw(scene)}
            >
              {busy === "draw" ? "Drawing…" : "Draw it"}
            </button>
          </div>
        )}
      </Block>

      {/* Process steps */}
      {kind === "steps" && (
        <Block title="Process steps" hint="Only the steps you described. Shown as numbered columns.">
          {steps.length > 0 ? (
            <ol className="space-y-2">
              {steps.map((st, i) => (
                <li key={i} className="rounded-xl border border-line p-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 text-xs font-semibold tabular-nums text-muted">{String(i + 1).padStart(2, "0")}</span>
                    <input
                      aria-label={`Step ${i + 1} title`}
                      defaultValue={st.title}
                      onBlur={(e) =>
                        e.target.value !== st.title &&
                        save({ steps: steps.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)) })
                      }
                      className="h-8 min-w-0 flex-1 rounded-lg border border-transparent px-1.5 text-sm font-medium outline-none hover:border-line focus:border-foreground"
                    />
                    <button
                      type="button"
                      aria-label={`Remove step ${i + 1}`}
                      onClick={() => save({ steps: steps.filter((_, n) => n !== i) })}
                      className={`h-7 w-7 shrink-0 rounded-lg text-muted hover:bg-surface hover:text-foreground ${focusRing}`}
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    aria-label={`Step ${i + 1} text`}
                    defaultValue={st.text}
                    rows={2}
                    onBlur={(e) =>
                      e.target.value !== st.text &&
                      save({ steps: steps.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)) })
                    }
                    className="mt-1 w-full resize-none rounded-lg border border-transparent px-1.5 py-1 text-sm text-muted outline-none hover:border-line focus:border-foreground"
                  />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Not shown as steps yet.</p>
          )}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button type="button" className={`${btnSmallDark} w-full px-2`} disabled={busy !== null} onClick={buildSteps}>
              {busy === "steps" ? "Reading…" : steps.length ? "Rebuild" : "Show as steps"}
            </button>
            {steps.length > 0 ? (
              <button type="button" className={`${btnGhost} w-full px-2`} onClick={() => save({ steps: [] })}>
                Plain text
              </button>
            ) : (
              <span />
            )}
          </div>
        </Block>
      )}

      {/* Screenshots */}
      {images.length > 0 && (
        <Block title="Screenshots" hint="Pick which of your screenshots appear here.">
          <ImageToggles
            images={images}
            selected={shown}
            hidden={[]}
            onToggle={(id) =>
              save({ images: shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id] })
            }
          />
        </Block>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- The gallery: screenshots not shown in any section ---------- */
export function GalleryPanel({
  draft,
  materials,
  inSections,
  onHidden,
  onBack,
}: {
  draft: Draft;
  materials: Material[];
  inSections: string[];
  onHidden: (hidden: string[]) => Promise<void>;
  onBack: () => void;
}) {
  const images = materials.filter((m) => m.type === "image" && m.file && !inSections.includes(m.id));
  const hidden = draft.hiddenImages ?? [];
  return (
    <div className="card p-4">
      <button
        type="button"
        onClick={onBack}
        className={`rounded px-1 text-sm font-medium text-muted transition hover:text-foreground ${focusRing}`}
      >
        ← All sections
      </button>
      <p className="mt-3 px-1 text-lg font-semibold tracking-tight">Gallery</p>
      <Block title="Screenshots" hint="Screenshots no section shows. Turn off the ones you don’t want.">
        {images.length ? (
          <ImageToggles
            images={images}
            selected={images.filter((m) => !hidden.includes(m.id)).map((m) => m.id)}
            hidden={[]}
            onToggle={(id) => onHidden(hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id])}
          />
        ) : (
          <p className="text-sm text-muted">Every screenshot is already in a section.</p>
        )}
      </Block>
    </div>
  );
}

function ImageToggles({
  images,
  selected,
  hidden,
  onToggle,
}: {
  images: Material[];
  selected: string[];
  hidden: string[];
  onToggle: (id: string) => void;
}) {
  const urls = useMemo(() => images.map((m) => URL.createObjectURL(m.file!)), [images]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="grid grid-cols-2 gap-2">
      {images.map((m, i) => {
        const on = selected.includes(m.id) && !hidden.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(m.id)}
            title={m.caption || m.name}
            className={`relative overflow-hidden rounded-xl border-2 text-left transition ${focusRing} ${
              on ? "border-foreground" : "border-line opacity-60 hover:opacity-100"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[i]} alt="" className="h-20 w-full object-cover" />
            <span
              aria-hidden
              className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                on ? "bg-foreground text-white" : "border border-line bg-white"
              }`}
            >
              {on ? "✓" : ""}
            </span>
            <span className="block truncate px-2 py-1 text-xs">{m.caption || m.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="px-1 text-sm font-semibold">{title}</p>
      <p className="mb-2 px-1 text-xs text-muted">{hint}</p>
      {children}
    </div>
  );
}
