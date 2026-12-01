import { hasFinePointer, prefersReducedMotion } from './motion';

// One delegated listener feeds every `.spotlight` element its pointer position, instead of a
// listener per card. Writes are batched into a single frame.
export function installSpotlight() {
  if (!hasFinePointer() || prefersReducedMotion()) return;

  let frame = 0;
  let event: PointerEvent | null = null;

  document.addEventListener(
    'pointermove',
    (next) => {
      event = next;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const target = event?.target;
        if (!event || !(target instanceof Element)) return;
        const card = target.closest<HTMLElement>('.spotlight');
        if (!card) return;
        const box = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${event.clientX - box.left}px`);
        card.style.setProperty('--my', `${event.clientY - box.top}px`);
      });
    },
    { passive: true },
  );
}
