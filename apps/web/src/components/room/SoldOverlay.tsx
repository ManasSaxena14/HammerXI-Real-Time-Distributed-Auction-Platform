import { useMoney } from '../../lib/money';
import { type FranchiseSummary, type LiveResult } from '@hammerxi/shared';
import gsap from 'gsap';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Crest } from '../ui/Crest';
import { PlayerPhoto } from '../ui/PlayerPhoto';
import { prefersReducedMotion } from '../motion/motion';

// Short, as the next player is already up behind it
const HOLD_MS = 1800;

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

// Confetti in the buyer's colours: a few hundred flat pieces with gravity, drag and a flip
// that fakes their tumbling in 3D. One canvas, one animation frame loop, gone after ~2 seconds.
function burst(canvas: HTMLCanvasElement, colors: string[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const { innerWidth: width, innerHeight: height } = window;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);

  const pieces: Piece[] = Array.from({ length: 220 }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const angle = (fromLeft ? -60 : -120) + (Math.random() - 0.5) * 50;
    const speed = 9 + Math.random() * 11;
    return {
      x: fromLeft ? width * 0.08 : width * 0.92,
      y: height * 0.78,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed,
      spin: (Math.random() - 0.5) * 0.4,
      angle: Math.random() * Math.PI,
      size: 6 + Math.random() * 8,
      color: colors[i % colors.length]!,
      tilt: Math.random() * Math.PI,
    };
  });

  let frame = 0;
  const started = performance.now();
  const draw = (time: number) => {
    const elapsed = time - started;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - 1600) / 600);
    for (const piece of pieces) {
      piece.vx *= 0.985;
      piece.vy = piece.vy * 0.985 + 0.32;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.angle += piece.spin;
      piece.tilt += 0.18;
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.angle);
      ctx.scale(1, Math.cos(piece.tilt));
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
    if (elapsed < 2200) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, width, height);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

export function SoldOverlay({
  result,
  team,
  onDone,
}: {
  result: LiveResult;
  team: FranchiseSummary | null;
  onDone: () => void;
}) {
  const { format: money } = useMoney();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });
  const sold = result.type === 'sold' && team;
  const accent = sold ? team.primaryColor : '#55556a';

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
    const stop =
      sold && canvas.current
        ? burst(canvas.current, [team.primaryColor, team.secondaryColor, '#f2b33d', '#ffffff'])
        : () => undefined;
    const q = gsap.utils.selector(element);
    const timeline = gsap
      .timeline({ defaults: { ease: 'expo.out' } })
      .fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.15 }, 0)
      .fromTo(
        q('[data-flash]'),
        { scale: 0.2, opacity: 1 },
        { scale: 2.4, opacity: 0, duration: 0.9 },
        0,
      )
      .fromTo(
        q('[data-crest]'),
        { rotateY: -540, rotateX: 25, z: -600, scale: 0.3, opacity: 0, transformPerspective: 900 },
        { rotateY: 0, rotateX: 0, z: 0, scale: 1, opacity: 1, duration: 1.1 },
        0.05,
      )
      .fromTo(
        q('[data-stamp]'),
        { scale: 3.2, rotate: -26, opacity: 0, z: 400, transformPerspective: 700 },
        { scale: 1, rotate: -8, opacity: 1, z: 0, duration: 0.42, ease: 'back.out(2.4)' },
        0.32,
      )
      .fromTo(
        q('[data-panel]'),
        { x: 0 },
        { x: 0, duration: 0.35, keyframes: { x: [0, -14, 12, -8, 5, 0] }, ease: 'none' },
        0.7,
      )
      .fromTo(
        q('[data-line]'),
        { y: 40, opacity: 0, rotateX: -60 },
        { y: 0, opacity: 1, rotateX: 0, duration: 0.6, stagger: 0.07 },
        0.6,
      );
    return () => {
      timeline.kill();
      stop();
    };
  }, [sold, team]);

  return (
    <div
      ref={root}
      role="alert"
      onClick={onDone}
      className="fixed inset-0 z-[60] grid cursor-pointer place-items-center overflow-hidden bg-pit/85 backdrop-blur-md"
    >
      <div
        data-flash
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 size-[70vmax] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `radial-gradient(circle, ${accent}aa, transparent 60%)` }}
      />
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />

      <div
        data-panel
        className="relative flex flex-col items-center px-6 text-center [perspective:900px]"
      >
        <div data-crest className="[transform-style:preserve-3d]">
          {sold ? (
            <Crest franchise={team} className="size-40 sm:size-52" />
          ) : (
            <span className="grid size-40 place-items-center rounded-[30%] bg-stand text-haze shadow-[inset_0_0_0_2px_var(--color-rail-strong)] sm:size-52">
              <span className="shout text-h1">—</span>
            </span>
          )}
        </div>

        <span
          data-stamp
          className="shout mt-[-1.75rem] inline-block rounded-2xl px-6 py-2 text-[clamp(3.5rem,11vw,8rem)] leading-none shadow-[0_20px_60px_-10px_rgb(0_0_0/0.8)]"
          style={
            sold
              ? { background: '#f2b33d', color: '#1a1203' }
              : { background: '#1d1d2a', color: '#b4b4c6', boxShadow: 'inset 0 0 0 3px #55556a' }
          }
        >
          {sold ? 'Sold!' : 'Unsold'}
        </span>

        <div className="mt-8 [perspective:600px]">
          <div data-line className="mb-4 flex justify-center">
            <PlayerPhoto
              name={result.name}
              imageUrl={result.imageUrl}
              className="size-24 sm:size-28"
            />
          </div>
          <p data-line className="shout text-[clamp(1.75rem,5vw,3.25rem)] leading-tight">
            {result.name}
          </p>
          {sold && (
            <>
              <p
                data-line
                className="shout mt-3 text-[clamp(2.25rem,6vw,4rem)] leading-none text-gold tabular"
              >
                {money(result.price ?? 0)}
              </p>
              <p data-line className="mt-3 text-lead text-mist">
                to <span className="font-semibold text-chalk">{team.name}</span>
              </p>
            </>
          )}
          {!sold && (
            <p data-line className="mt-3 text-lead text-haze">
              No bids this time.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
