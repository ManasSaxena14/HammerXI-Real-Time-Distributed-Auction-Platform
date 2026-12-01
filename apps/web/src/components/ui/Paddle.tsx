import { type Role, roleLabels } from '@hammerxi/shared/roles';
import { cn } from '../../lib/cn';

// Roles read like the numbered paddles bidders raise in the room
const tone: Record<Role, string> = {
  owner: 'text-brass shadow-[inset_0_0_0_1px_rgb(217_164_65/0.45)]',
  organiser: 'text-chalk shadow-[inset_0_0_0_1px_var(--color-rule-strong)]',
  auctioneer: 'text-chalk shadow-[inset_0_0_0_1px_var(--color-rule-strong)]',
  team_owner: 'text-seam shadow-[inset_0_0_0_1px_var(--color-rule)]',
  viewer: 'text-dusk shadow-[inset_0_0_0_1px_var(--color-rule)]',
};

export function Paddle({ role, className }: { role: Role; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-control px-2 font-mono text-caption tracking-[0.06em] uppercase',
        tone[role],
        className,
      )}
    >
      {roleLabels[role]}
    </span>
  );
}
