"use client";

import Title from "@/components/Title";
import { useEffect, useMemo, useRef, useState } from "react";
import { btnGhost, btnPrimary, btnSecondary, focusRing } from "@/components/ui";
import { addMaterial, deleteMaterial, listMaterials, updateMaterial } from "@/lib/db";
import {
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_ITEMS,
  type Material,
  type Project,
} from "@/lib/types";

// Screen A · Upload material
export default function UploadStep({
  project,
  onContinue,
}: {
  project: Project;
  onContinue: () => void;
}) {
  const [items, setItems] = useState<Material[]>([]);
  const [note, setNote] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listMaterials(project.id).then(setItems);
  }, [project.id]);

  const roomLeft = MAX_ITEMS - items.length;

  async function addFiles(files: FileList | File[]) {
    const found: string[] = [];
    const added: Material[] = [];
    let room = roomLeft;
    for (const file of Array.from(files)) {
      if (!IMAGE_TYPES.includes(file.type)) {
        found.push(`${file.name}: only PNG and JPG images for now`);
      } else if (file.size > MAX_IMAGE_BYTES) {
        found.push(`${file.name}: larger than 5 MB`);
      } else if (room <= 0) {
        found.push(`${file.name}: you’ve reached ${MAX_ITEMS} items`);
      } else {
        room -= 1;
        added.push(
          await addMaterial({
            projectId: project.id,
            type: "image",
            name: file.name.replace(/\.[^.]+$/, ""),
            caption: "",
            file,
          }),
        );
      }
    }
    setProblems(found);
    setItems((list) => [...list, ...added]);
  }

  async function addNote() {
    const text = note.trim();
    if (!text || roomLeft <= 0) return;
    const firstLine = text.split("\n")[0].slice(0, 48);
    const item = await addMaterial({
      projectId: project.id,
      type: "text",
      name: firstLine,
      caption: "",
      text,
    });
    setItems((list) => [...list, item]);
    setNote("");
  }

  async function change(id: string, patch: Partial<Pick<Material, "name" | "caption">>) {
    setItems((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    await updateMaterial(id, patch);
  }

  async function remove(id: string) {
    setItems((list) => list.filter((m) => m.id !== id));
    await deleteMaterial(id);
  }

  return (
    <section>
      <Title quiet="the scenes behind your story">Gather your material</Title>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
        Everything you add becomes evidence the case study can point to. Add a short
        caption so the AI knows what each item shows.
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {/* Images */}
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
          className={`flex min-h-48 flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-white px-6 py-10 text-center transition ${
            dragging ? "border-foreground bg-surface" : "border-line"
          }`}
        >
          <span aria-hidden className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
            </svg>
          </span>
          <p className="text-base font-semibold">Drop screenshots here</p>
          <p className="mt-1 text-sm text-muted">PNG or JPG, up to 5 MB each</p>
          <button
            type="button"
            className={`${btnSecondary} mt-5`}
            onClick={() => fileInput.current?.click()}
            disabled={roomLeft <= 0}
          >
            Choose images
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {/* Notes */}
        <div className="card flex flex-col p-5">
          <label htmlFor="note" className="text-base font-semibold">
            Paste a note
          </label>
          <p className="mt-1 text-sm text-muted">
            Research findings, test notes, a decision you made
          </p>
          <textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            placeholder="5 of 6 testers couldn’t find the date picker…"
            className="mt-3 w-full flex-1 resize-none rounded-xl border border-line px-4 py-3 text-base outline-none placeholder:text-muted/60 focus:border-foreground focus:ring-2 focus:ring-foreground/10"
          />
          <button
            type="button"
            className={`${btnSecondary} mt-3 self-start`}
            onClick={addNote}
            disabled={!note.trim() || roomLeft <= 0}
          >
            Add note
          </button>
        </div>
      </div>

      {problems.length > 0 && (
        <ul className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm" role="alert">
          {problems.map((p) => (
            <li key={p}>Not added: {p}</li>
          ))}
        </ul>
      )}

      {/* Items */}
      <div className="mt-12 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">
          Your material <span className="font-normal text-muted">· {items.length}</span>
        </h2>
        <p className="text-sm text-muted">{roomLeft} of {MAX_ITEMS} left</p>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-surface px-6 py-10 text-center text-base text-muted">
          Nothing added yet. Start with the screenshots you’re proudest of.
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((m) => (
            <MaterialCard key={m.id} item={m} onChange={change} onRemove={remove} />
          ))}
        </ul>
      )}

      <div className="mt-12 flex items-center gap-4 border-t border-line pt-8">
        <button className={btnPrimary} disabled={items.length === 0} onClick={onContinue}>
          Start telling →
        </button>
        {items.length === 0 && (
          <p className="text-sm text-muted">Add at least one item to continue</p>
        )}
      </div>
    </section>
  );
}

function MaterialCard({
  item,
  onChange,
  onRemove,
}: {
  item: Material;
  onChange: (id: string, patch: Partial<Pick<Material, "name" | "caption">>) => void;
  onRemove: (id: string) => void;
}) {
  // A temporary link to the image stored in the browser, released when the card goes away.
  const url = useMemo(() => (item.file ? URL.createObjectURL(item.file) : null), [item.file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
      <div className="h-36 bg-surface">
        {item.type === "image" && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={item.caption || item.name} className="h-full w-full object-cover" />
        ) : (
          <p className="line-clamp-5 h-full overflow-hidden px-4 py-3 text-sm leading-relaxed text-muted">
            {item.text}
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <input
          aria-label="Name"
          value={item.name}
          onChange={(e) => onChange(item.id, { name: e.target.value })}
          className={`w-full rounded-md px-1 text-[15px] font-semibold outline-none hover:bg-surface ${focusRing}`}
        />
        <input
          aria-label="Caption"
          value={item.caption}
          placeholder="What does this show?"
          onChange={(e) => onChange(item.id, { caption: e.target.value })}
          className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none placeholder:text-muted/70 focus:border-foreground"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">{item.type === "image" ? "Image" : "Note"}</span>
          <button className={btnGhost} onClick={() => onRemove(item.id)}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
