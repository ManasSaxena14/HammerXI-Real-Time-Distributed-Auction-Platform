import { cn } from '../../lib/cn';

// XI rides on a tilted lime sticker
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('shout inline-flex items-center gap-1 leading-none', className)}>
      Hammer
      <span className="inline-block -rotate-6 rounded-[0.3em] bg-lime px-[0.3em] py-[0.12em] text-lime-ink">
        XI
      </span>
    </span>
  );
}
