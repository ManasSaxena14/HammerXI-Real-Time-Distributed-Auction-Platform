import { cn } from '../../lib/cn';

// The gavel coming down on its block: the moment a lot is sold. Hovering a link that holds
// the mark lifts the gavel, ready to strike. Kept in step with public/favicon.svg.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn('size-[1.35em] shrink-0', className)}>
      <rect width="64" height="64" rx="15" fill="var(--color-lime)" />
      <g fill="var(--color-lime-ink)">
        <g className="origin-[46px_49px] transition-transform duration-200 ease-spring group-hover/logo:-rotate-[14deg] motion-reduce:transition-none">
          <g transform="rotate(20 26 38)">
            <rect x="23.5" y="7" width="5" height="26" rx="2.5" />
            <rect x="14" y="30" width="27" height="12" rx="3" />
            <rect x="12" y="31.5" width="3" height="9" rx="1.5" />
            <rect x="40" y="31.5" width="3" height="9" rx="1.5" />
          </g>
        </g>
        <rect x="10" y="49" width="36" height="6" rx="3" />
      </g>
      <path
        d="M50 51h6M49.5 44l5.5-3.5M47 37.5l3.5-5"
        stroke="var(--color-pink)"
        strokeWidth="3.2"
        strokeLinecap="round"
        className="transition-opacity duration-150 group-hover/logo:opacity-0"
      />
    </svg>
  );
}

// The mark, then the name with XI riding on a tilted lime sticker
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'group/logo shout inline-flex items-center gap-[0.35em] leading-none',
        className,
      )}
    >
      <LogoMark />
      <span className="inline-flex items-center gap-1">
        Hammer
        <span className="inline-block -rotate-6 rounded-[0.3em] bg-lime px-[0.3em] py-[0.12em] text-lime-ink">
          XI
        </span>
      </span>
    </span>
  );
}
