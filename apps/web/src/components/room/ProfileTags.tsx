import type { PlayerRole, PlayerStats } from '@hammerxi/shared';
import { cn } from '../../lib/cn';
import { profileTags } from '../../lib/profile';

export function ProfileTags({
  role,
  stats,
  className,
}: {
  role: PlayerRole;
  stats: PlayerStats | null;
  className?: string;
}) {
  const tags = profileTags(role, stats);
  if (tags.length === 0) return null;
  return (
    <ul className={cn('flex flex-wrap gap-2', className)} aria-label="Player type">
      {tags.map((tag) => (
        <li
          key={tag}
          className="tag rounded-full bg-lime/10 px-3 py-1.5 font-bold text-lime shadow-[inset_0_0_0_1px_rgb(212_255_58/0.25)]"
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}
