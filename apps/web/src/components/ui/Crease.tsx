import { cn } from '../../lib/cn';

// Two chalk lines a few pixels apart, like the popping crease on a pitch
export function Crease({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('flex flex-col gap-[3px]', className)}>
      <span className="h-px bg-rule-strong" />
      <span className="h-px bg-rule" />
    </div>
  );
}
