import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'info' | 'success' | 'danger';

const tones: Record<Tone, string> = {
  info: 'border-rule-strong text-seam',
  success: 'border-live/40 text-chalk',
  danger: 'border-leather/45 text-chalk',
};

const markers: Record<Tone, string> = {
  info: 'bg-dusk',
  success: 'bg-live',
  danger: 'bg-leather',
};

export function Notice({
  tone = 'info',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 rounded-panel border bg-turf px-4 py-3 text-body',
        tones[tone],
        className,
      )}
    >
      <span aria-hidden className={cn('mt-2 size-1.5 shrink-0 rounded-full', markers[tone])} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
