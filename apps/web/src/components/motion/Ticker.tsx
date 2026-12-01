import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { prefersReducedMotion } from './motion';

// A tilted marquee strip, like the LED boards that ring a stadium
export function Ticker({ items, className }: { items: string[]; className?: string }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!track.current || prefersReducedMotion()) return;
    const tween = gsap.to(track.current, { xPercent: -50, duration: 28, ease: 'none', repeat: -1 });
    return () => {
      tween.kill();
    };
  }, []);

  const run = items.map((item) => `${item}  ★  `).join('');
  return (
    <div aria-hidden className={cn('overflow-hidden bg-lime py-3 text-lime-ink', className)}>
      <div ref={track} className="shout flex w-max text-body whitespace-pre">
        <span>{run}</span>
        <span>{run}</span>
      </div>
    </div>
  );
}
