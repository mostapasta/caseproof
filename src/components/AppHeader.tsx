import Link from "next/link";

// The quiet top bar on every screen: wordmark left, optional context right.
export default function AppHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md text-[17px] font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
        >
          <span aria-hidden className="h-4 w-1.5 rounded-full bg-accent" />
          CaseProof
        </Link>
        {children}
      </div>
    </header>
  );
}
