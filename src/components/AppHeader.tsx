import Link from "next/link";
import PracticeBadge from "./PracticeBadge";

// The quiet top bar on every screen: wordmark left, optional context right.
export default function AppHeader({ children, wide }: { children?: React.ReactNode; wide?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div className={`mx-auto flex h-16 items-center justify-between gap-6 px-6 ${wide ? "max-w-[1400px]" : "max-w-5xl"}`}>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md text-[17px] font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          >
            <span aria-hidden className="h-4 w-1.5 rounded-full bg-accent" />
            CaseProof
          </Link>
          <PracticeBadge />
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </header>
  );
}
