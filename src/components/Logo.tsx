// The Vera mark: an Ember tile whose "V" is also a tick – the work, verified.
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9.5" fill="#e5603b" />
      <path d="M9.2 12.2l5.3 9.6c.6 1.1 2.1 1.1 2.7 0L23 11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// The wordmark: lowercase, set in Sora, next to the mark
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo size={size} />
      <span className="font-display text-[21px] font-medium tracking-[-0.03em]" style={{ fontFamily: "var(--font-display)" }}>
        vera
      </span>
    </span>
  );
}
