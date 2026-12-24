// The page title style: a light display headline in two tones – ink, then a quieter second line.
export default function Title({ children, quiet, className = "" }: { children: React.ReactNode; quiet?: string; className?: string }) {
  return (
    <h1 className={`display text-[40px] sm:text-[46px] ${className}`}>
      {children}
      {quiet && <span className="block text-quiet">{quiet}</span>}
    </h1>
  );
}
