import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion';

// A figure that counts up the first time it comes into view, landing on the exact value
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const format = (n: number) =>
      n.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    element.textContent = format(value);
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;

    let tween: gsap.core.Tween | null = null;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const counter = { n: 0 };
      tween = gsap.to(counter, {
        n: value,
        duration: 1.2,
        ease: 'expo.out',
        onUpdate: () => {
          element.textContent = format(counter.n);
        },
        onComplete: () => {
          element.textContent = format(value);
        },
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      tween?.kill();
      element.textContent = format(value);
    };
  }, [value, decimals]);

  // The text is written by the effect, so React and the tween never fight over the node
  return <span ref={ref} />;
}
