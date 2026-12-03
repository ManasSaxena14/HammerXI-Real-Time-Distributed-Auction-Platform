import { useState } from 'react';
import { cn } from '../../lib/cn';

// A competition's emblem on a light tile, since most league marks are drawn for white
// backgrounds. Renders nothing when there is no logo or it fails to load.
export function CompetitionLogo({
  src,
  name,
  className,
}: {
  src: string | null | undefined;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] bg-white/95 p-[12%] shadow-[0_10px_30px_-14px_rgb(0_0_0/0.6)]',
        className,
      )}
    >
      <img
        src={src}
        alt={`${name} logo`}
        className="size-full object-contain"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
