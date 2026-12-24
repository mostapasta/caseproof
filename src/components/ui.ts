// Shared class names so every screen looks and behaves the same.
// Rule: a button you can use is dark. A button that isn't ready yet is light grey.
export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

const disabledLight =
  "disabled:cursor-not-allowed disabled:bg-line disabled:text-muted disabled:hover:bg-line";

export const btnPrimary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-[15px] font-medium text-white shadow-[0_1px_2px_rgba(22,24,29,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-black active:translate-y-px disabled:shadow-none " +
  disabledLight +
  " " +
  focusRing;

// Same dark look, slightly smaller, for actions inside a section (Choose images, Add note).
export const btnSecondary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-medium text-white transition hover:bg-black " +
  disabledLight +
  " " +
  focusRing;

// Small actions that repeat on every item (Remove, Delete, Cancel): outlined so they still read as buttons.
export const btnGhost =
  "inline-flex h-9 items-center justify-center rounded-full border border-line bg-white px-3.5 text-sm font-medium text-foreground transition hover:border-foreground/50 hover:bg-surface " +
  focusRing;

export const btnSmallDark =
  "inline-flex h-9 items-center justify-center rounded-full bg-foreground px-4 text-sm font-medium text-white transition hover:bg-black " +
  focusRing;
