"use client";

import { useEffect, useRef, useState } from "react";
import { focusRing } from "./ui";

// A small badge in the header when no AI key (Claude or Gemini) is set. Click it to see what that means.
let cached: Promise<boolean> | null = null;
const isPractice = () =>
  (cached ??= fetch("/api/status")
    .then((r) => r.json())
    .then((d) => Boolean(d.practice))
    .catch(() => false));

export default function PracticeBadge() {
  const [practice, setPractice] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isPractice().then(setPractice);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!practice) return null;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-medium text-muted transition hover:text-foreground ${focusRing}`}
      >
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
        Practice mode
      </button>
      {open && (
        <div className="absolute left-0 top-9 z-20 w-72 rounded-2xl border border-line bg-white p-4 text-sm leading-relaxed shadow-[0_12px_32px_-12px_rgba(22,24,29,0.25)]">
          <p className="font-semibold">No AI connected yet</p>
          <p className="mt-1 text-muted">
            Simple rules read your work and write the draft, so Vera can’t look at screens yet. Add a free
            Gemini key or a Claude key to <code className="text-foreground">.env.local</code> and restart the
            app for real AI.
          </p>
        </div>
      )}
    </div>
  );
}
