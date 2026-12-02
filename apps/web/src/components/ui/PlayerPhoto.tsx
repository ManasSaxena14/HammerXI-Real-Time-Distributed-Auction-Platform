import { useState } from 'react';
import { cn } from '../../lib/cn';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

// A player's photo, or an initials badge when there is none or it fails to load
export function PlayerPhoto({
  name,
  imageUrl,
  className,
  accent,
}: {
  name: string;
  imageUrl: string | null | undefined;
  className?: string;
  accent?: string | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = imageUrl && failed !== imageUrl;

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] bg-stand [container-type:inline-size] shadow-[inset_0_0_0_1px_var(--color-rail-strong)]',
        className,
      )}
      style={
        accent
          ? { backgroundImage: `linear-gradient(160deg, ${accent}55, transparent 70%)` }
          : undefined
      }
    >
      {show ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(imageUrl)}
          className="size-full object-cover object-top"
        />
      ) : (
        <span aria-hidden className="shout text-[36cqw] leading-none text-mist">
          {initials(name)}
        </span>
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}
