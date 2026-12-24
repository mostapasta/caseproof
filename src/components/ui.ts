// Shared class names so every screen looks and behaves the same.
export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

export const btnPrimary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-[15px] font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-40 " +
  focusRing;

export const btnSecondary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-[15px] font-medium text-foreground transition hover:border-foreground/30 " +
  focusRing;

export const btnGhost =
  "inline-flex h-9 items-center justify-center rounded-full px-3 text-sm font-medium text-muted transition hover:bg-surface hover:text-foreground " +
  focusRing;

export const btnSmallDark =
  "inline-flex h-9 items-center justify-center rounded-full bg-foreground px-4 text-sm font-medium text-white transition hover:bg-black " +
  focusRing;
