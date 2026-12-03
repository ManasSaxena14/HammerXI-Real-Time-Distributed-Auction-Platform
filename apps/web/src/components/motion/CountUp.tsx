import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion';

// A figure that counts up once when it first appears, landing on the exact value
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const format = (n: number) => Math.round(n).toLocaleString('en-IN');
    if (prefersReducedMotion()) {
      element.textContent = format(value);
      return;
    }
    const counter = { n: 0 };
    const tween = gsap.to(counter, {
      n: value,
      duration: 1.1,
      delay: 0.25,
      ease: 'expo.out',
      onUpdate: () => {
        element.textContent = format(counter.n);
      },
    });
    return () => {
      tween.kill();
      element.textContent = format(value);
    };
  }, [value]);

  // The text is written by the effect, so React and the tween never fight over the node
  return <span ref={ref} />;
}
