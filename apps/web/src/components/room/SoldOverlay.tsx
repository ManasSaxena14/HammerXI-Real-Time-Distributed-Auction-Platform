import { type FranchiseSummary, type LiveResult } from '@hammerxi/shared';
import gsap from 'gsap';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useMoney } from '../../lib/money';
import { prefersReducedMotion } from '../motion/motion';
import { Crest } from '../ui/Crest';
import { PlayerPhoto } from '../ui/PlayerPhoto';

// Short, as the next player is already up behind it
const HOLD_MS = 1900;
// When the gavel meets the block; everything else is timed from it
const STRIKE = 0.22;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  size: number;
  color: string;
  tilt: number;
}

// Confetti in the buyer's colours, thrown up from where the gavel lands: flat pieces with
// gravity, drag and a flip that fakes their tumbling. One canvas, gone in about two seconds.
function burst(canvas: HTMLCanvasElement, colors: string[], delayMs: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const { innerWidth: width, innerHeight: height } = window;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);

  const pieces: Piece[] = Array.from({ length: 140 }, (_, i) => {
    const angle = -90 + (Math.random() - 0.5) * 140;
    const speed = 7 + Math.random() * 12;
    return {
      x: width / 2 + (Math.random() - 0.5) * 80,
      y: height * 0.42,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed,
      spin: (Math.random() - 0.5) * 0.4,
      angle: Math.random() * Math.PI,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length]!,
      tilt: Math.random() * Math.PI,
    };
  });

  let frame = 0;
  let started = 0;
  const draw = (time: number) => {
    started ||= time;
    const elapsed = time - started;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - 1200) / 500);
    for (const piece of pieces) {
      piece.vx *= 0.982;
      piece.vy = piece.vy * 0.982 + 0.34;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.angle += piece.spin;
      piece.tilt += 0.2;
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.angle);
      ctx.scale(1, Math.cos(piece.tilt));
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
    if (elapsed < 1800) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, width, height);
  };
  const wait = setTimeout(() => (frame = requestAnimationFrame(draw)), delayMs);
  return () => {
    clearTimeout(wait);
    cancelAnimationFrame(frame);
  };
}

// An auctioneer's gavel, drawn so it pivots at the end of its handle
function Gavel({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className}>
      <rect x="54" y="40" width="10" height="74" rx="5" fill="#6b4a2b" />
      <rect x="54" y="40" width="4" height="74" rx="2" fill="#8a6440" />
      <rect x="26" y="14" width="66" height="34" rx="9" fill="#7a5532" />
      <rect x="26" y="14" width="66" height="12" rx="6" fill="#9c7148" />
      <rect x="20" y="18" width="10" height="26" rx="4" fill="var(--color-gold)" />
      <rect x="88" y="18" width="10" height="26" rx="4" fill="var(--color-gold)" />
    </svg>
  );
}

export interface BuyerStanding {
  squad: number;
  squadMax: number;
  purse: number;
}

// The hammer moment. A sale: the gavel comes down, a shockwave in the buyer's colours, player
// and crest slide together under a SOLD stamp and the price counts up to what was paid. Unsold:
// no gavel, no colour; the photo dims, a line strikes through it and the stamp drops quietly.
export function SoldOverlay({
  result,
  team,
  standing,
  returns,
  onDone,
}: {
  result: LiveResult;
  team: FranchiseSummary | null;
  standing?: BuyerStanding | undefined;
  // Unsold players come back for another round in this room
  returns?: boolean;
  onDone: () => void;
}) {
  const { format: money } = useMoney();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const price = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });
  const sold = result.type === 'sold' && team;
  const accent = sold ? team.primaryColor : '#566175';
  const paid = result.price ?? 0;

  useEffect(() => {
    const timer = setTimeout(() => done.current(), HOLD_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') done.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    if (prefersReducedMotion()) {
      gsap.fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.2 });
      return;
    }
    const q = gsap.utils.selector(element);
    const timeline = gsap.timeline({ defaults: { ease: 'expo.out' } });
    timeline.fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0);

    if (sold) {
      const stop = canvas.current
        ? burst(
            canvas.current,
            [team.primaryColor, team.secondaryColor, '#f2b33d', '#ffffff'],
            STRIKE * 1000,
          )
        : () => undefined;
      // The price runs up from three-quarters of the way, so the final figure lands with the stamp
      const shown = { value: paid * 0.75 };
      timeline
        .fromTo(
          q('[data-gavel]'),
          { rotate: -58, opacity: 0 },
          { rotate: 6, opacity: 1, duration: STRIKE, ease: 'power4.in' },
          0,
        )
        .to(q('[data-gavel]'), { rotate: -14, duration: 0.3, ease: 'back.out(3)' }, STRIKE)
        .to(q('[data-gavel]'), { opacity: 0, y: -20, duration: 0.25, ease: 'power2.in' }, 0.75)
        .fromTo(
          q('[data-wave]'),
          { scale: 0.1, opacity: 0.9 },
          { scale: 1, opacity: 0, duration: 0.8, stagger: 0.12 },
          STRIKE,
        )
        .fromTo(
          q('[data-stage]'),
          { y: 0 },
          { keyframes: { y: [0, 10, -6, 3, 0] }, duration: 0.32, ease: 'none' },
          STRIKE,
        )
        .fromTo(
          q('[data-from-left]'),
          { x: -140, opacity: 0, rotate: -6 },
          { x: 0, opacity: 1, rotate: 0, duration: 0.6 },
          STRIKE + 0.02,
        )
        .fromTo(
          q('[data-from-right]'),
          { x: 140, opacity: 0, rotate: 6 },
          { x: 0, opacity: 1, rotate: 0, duration: 0.6 },
          STRIKE + 0.02,
        )
        .fromTo(
          q('[data-band]'),
          { scaleX: 0 },
          { scaleX: 1, duration: 0.5, ease: 'power3.out' },
          STRIKE + 0.05,
        )
        .fromTo(
          q('[data-stamp]'),
          { scale: 2.6, rotate: -18, opacity: 0 },
          { scale: 1, rotate: -6, opacity: 1, duration: 0.38, ease: 'back.out(2.2)' },
          STRIKE + 0.12,
        )
        .to(
          shown,
          {
            value: paid,
            duration: 0.55,
            ease: 'power2.out',
            onUpdate: () => {
              if (price.current) price.current.textContent = money(Math.round(shown.value));
            },
          },
          STRIKE + 0.15,
        )
        .fromTo(
          q('[data-line]'),
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, stagger: 0.06 },
          STRIKE + 0.3,
        );
      return () => {
        timeline.kill();
        stop();
      };
    }

    timeline
      .fromTo(
        q('[data-photo]'),
        { scale: 1.08, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.5 },
        0,
      )
      .fromTo(q('[data-dim]'), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 0.25)
      .fromTo(
        q('[data-strike]'),
        { scaleX: 0 },
        { scaleX: 1, duration: 0.35, ease: 'power3.inOut' },
        0.3,
      )
      .fromTo(
        q('[data-stamp]'),
        { y: -60, rotate: 0, opacity: 0 },
        { y: 0, rotate: -4, opacity: 1, duration: 0.5, ease: 'bounce.out' },
        0.45,
      )
      .fromTo(
        q('[data-line]'),
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.4, stagger: 0.06 },
        0.6,
      );
    return () => {
      timeline.kill();
    };
  }, [sold, team, paid, money]);

  return (
    <div
      ref={root}
      role="alert"
      onClick={onDone}
      className="fixed inset-0 z-[60] grid cursor-pointer place-items-center overflow-hidden bg-pit/90 backdrop-blur-md"
    >
      {sold && (
        <>
          {[0, 1].map((ring) => (
            <span
              key={ring}
              data-wave
              aria-hidden
              className="pointer-events-none absolute top-[42%] left-1/2 size-[90vmax] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                background: `radial-gradient(circle, transparent 38%, ${accent}66 46%, transparent 56%)`,
              }}
            />
          ))}
          <canvas
            ref={canvas}
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full"
          />
        </>
      )}

      <div
        data-stage
        className="relative flex w-full max-w-3xl flex-col items-center px-6 text-center"
      >
        {sold ? (
          <>
            <div className="relative flex items-center justify-center gap-4 sm:gap-8">
              <div data-from-left>
                <PlayerPhoto
                  name={result.name}
                  imageUrl={result.imageUrl}
                  className="size-28 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)] sm:size-40"
                />
              </div>
              <span
                data-gavel
                aria-hidden
                className="pointer-events-none absolute -top-16 left-[calc(50%-1rem)] block size-24 origin-[54%_95%] sm:-top-20 sm:size-28"
              >
                <Gavel className="size-full" />
              </span>
              <div data-from-right>
                <Crest
                  franchise={team}
                  className="size-28 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)] sm:size-40"
                />
              </div>
            </div>

            <div className="relative mt-[-1.25rem]">
              <span
                data-band
                aria-hidden
                className="absolute inset-x-[-12%] top-1/2 h-[62%] origin-left -translate-y-1/2 -skew-x-12"
                style={{
                  background: `linear-gradient(90deg, ${team.primaryColor}, ${team.secondaryColor})`,
                }}
              />
              <span
                data-stamp
                className="shout relative inline-block rounded-2xl bg-gold px-7 py-2 text-[clamp(3.5rem,11vw,7.5rem)] leading-none text-gold-ink shadow-[0_24px_60px_-12px_rgb(0_0_0/0.85)]"
              >
                Sold
              </span>
            </div>

            <p data-line className="shout mt-7 text-[clamp(1.6rem,4.6vw,3rem)] leading-tight">
              {result.name}
            </p>
            <p data-line className="mt-2 text-lead text-mist">
              goes to <span className="font-semibold text-chalk">{team.name}</span> for
            </p>
            <p
              data-line
              className="shout mt-2 text-[clamp(2.5rem,7vw,4.5rem)] leading-none text-gold tabular"
            >
              <span ref={price}>{money(paid)}</span>
            </p>
            {standing && (
              <p data-line className="tag mt-5 text-haze tabular">
                Squad {standing.squad} of {standing.squadMax} · {money(standing.purse)} left
              </p>
            )}
          </>
        ) : (
          <>
            <div data-photo className="relative">
              <PlayerPhoto
                name={result.name}
                imageUrl={result.imageUrl}
                className="size-32 sm:size-40"
              />
              <span data-dim aria-hidden className="absolute inset-0 rounded-[28%] bg-pit/65" />
              <span
                data-strike
                aria-hidden
                className="absolute top-1/2 left-[-10%] h-1.5 w-[120%] origin-left -rotate-12 rounded-full bg-coral"
              />
            </div>
            <span
              data-stamp
              className="shout mt-[-1rem] inline-block rounded-2xl bg-tier px-6 py-2 text-[clamp(3rem,9vw,6rem)] leading-none text-mist shadow-[inset_0_0_0_3px_var(--color-smoke),0_24px_60px_-12px_rgb(0_0_0/0.85)]"
            >
              Unsold
            </span>
            <p data-line className="shout mt-7 text-[clamp(1.5rem,4.2vw,2.75rem)] leading-tight">
              {result.name}
            </p>
            <p data-line className="mt-2 text-lead text-haze">
              {returns
                ? 'No paddle went up. Back in the pool for another round.'
                : 'No paddle went up this time.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
