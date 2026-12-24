import Link from "next/link";
import { Wordmark } from "./Logo";
import PracticeBadge from "./PracticeBadge";

// The quiet top bar on every screen: wordmark left, optional context right.
export default function AppHeader({ children, wide }: { children?: React.ReactNode; wide?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas">
      <div className={`mx-auto flex h-[72px] items-center justify-between gap-6 px-6 ${wide ? "max-w-[1400px]" : "max-w-5xl"}`}>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            aria-label="Vera, home" className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
          >
            <Wordmark />
          </Link>
          <PracticeBadge />
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </header>
  );
}
