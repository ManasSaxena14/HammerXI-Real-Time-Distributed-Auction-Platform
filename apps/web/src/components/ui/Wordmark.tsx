import { cn } from '../../lib/cn';

// The XI sits on a brass plate, like the lot number on an auction board
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-baseline font-display font-semibold tracking-tight',
        className,
      )}
    >
      Hammer
      <span className="ml-0.5 rounded-[3px] bg-brass px-1 text-brass-ink">XI</span>
    </span>
  );
}
