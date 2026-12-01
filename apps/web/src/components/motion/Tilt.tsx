import gsap from 'gsap';
import { type ReactNode, useEffect, useRef } from 'react';
import { hasFinePointer, prefersReducedMotion } from './motion';

// Leans the card toward the pointer. Touch screens and reduced motion get a flat card.
export function Tilt({
  children,
  className,
  max = 8,
}: {
  children: ReactNode;
  className?: string;
  max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || prefersReducedMotion() || !hasFinePointer()) return;
    gsap.set(element, { transformPerspective: 900 });
    const rotateX = gsap.quickTo(element, 'rotateX', { duration: 0.5, ease: 'power3.out' });
    const rotateY = gsap.quickTo(element, 'rotateY', { duration: 0.5, ease: 'power3.out' });

    const move = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      rotateY(((event.clientX - rect.left) / rect.width - 0.5) * max * 2);
      rotateX(-((event.clientY - rect.top) / rect.height - 0.5) * max * 2);
    };
    const leave = () => {
      rotateX(0);
      rotateY(0);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    return () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
    };
  }, [max]);

  return (
    <div ref={ref} className={className} style={{ transformStyle: 'preserve-3d' }}>
      {children}
    </div>
  );
}
