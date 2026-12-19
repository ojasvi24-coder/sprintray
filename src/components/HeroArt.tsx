/** Decorative: a tooth outline that draws itself while a scan beam sweeps across it. CSS only, off for reduced motion. */
export function HeroArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 220 140" className={`float ${className}`} fill="none">
      <defs>
        <linearGradient id="hero-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--progress)" /><stop offset="1" stopColor="var(--primary)" /></linearGradient>
        <clipPath id="hero-clip"><path d="M110 18c-18-12-48-6-52 22-3 20 6 30 8 52 2 20 8 34 16 34 9 0 8-24 14-24s5 24 14 24c8 0 14-14 16-34 2-22 11-32 8-52-4-28-34-34-52-22z" /></clipPath>
      </defs>
      <ellipse cx="110" cy="128" rx="70" ry="6" fill="var(--overlay)" />
      <path className="draw" style={{ ["--len" as string]: 520 }} d="M110 18c-18-12-48-6-52 22-3 20 6 30 8 52 2 20 8 34 16 34 9 0 8-24 14-24s5 24 14 24c8 0 14-14 16-34 2-22 11-32 8-52-4-28-34-34-52-22z" stroke="url(#hero-g)" strokeWidth="3" strokeLinejoin="round" />
      <g clipPath="url(#hero-clip)"><rect className="beam" x="0" y="0" width="26" height="140" fill="url(#hero-g)" opacity="0.35" /></g>
      <g stroke="var(--border)" strokeWidth="1"><path d="M20 30h24M20 50h16M176 40h24M184 60h16M176 90h24" /></g>
      <circle cx="176" cy="40" r="3" fill="var(--done)" /><circle cx="36" cy="50" r="3" fill="var(--warn)" />
    </svg>
  );
}
