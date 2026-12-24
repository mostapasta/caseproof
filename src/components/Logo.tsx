// The CaseProof mark: a dark tile with a yellow tick – "proven".
export default function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect width="28" height="28" rx="8" fill="#16181d" />
      <path d="M8 9.5h8M8 13.5h5" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
      <path d="M11.5 19l3 3 6-7" fill="none" stroke="#fcd430" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
