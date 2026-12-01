import gsap from 'gsap';
import { type ElementType, type ReactNode, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { prefersReducedMotion } from './motion';

// Words rise into place one after another. Mark words with <Accent> to colour them.
export function Headline({
  as: Tag = 'h1',
  children,
  className,
}: {
  as?: ElementType;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || prefersReducedMotion()) return;
    const context = gsap.context(() => {
      gsap.from(element.querySelectorAll('[data-word]'), {
        y: 48,
        rotate: 3,
        opacity: 0,
        duration: 0.9,
        ease: 'expo.out',
        stagger: 0.06,
      });
    }, element);
    return () => context.revert();
  }, []);

  return (
    <Tag ref={ref} className={cn('shout', className)}>
      {children}
    </Tag>
  );
}

export function Word({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span data-word className={cn('mr-[0.24em] inline-block last:mr-0', className)}>
      {children}
    </span>
  );
}
