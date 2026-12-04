import { useMoney } from '../../lib/money';
import { type LiveLot, playerRoleLabels } from '@hammerxi/shared';
import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { PlayerPhoto } from '../ui/PlayerPhoto';
import { RatingBadge } from '../ui/RatingBadge';
import { CareerStats } from './CareerStats';
import { ProfileTags } from './ProfileTags';
import { prefersReducedMotion } from '../motion/motion';

// The player under the hammer, as a card that swings in on its own axis when a new lot opens
export function PlayerStage({ lot, accent }: { lot: LiveLot; accent: string | null }) {
  const { format: money } = useMoney();
  const card = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = card.current;
    if (!element || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      element,
      { rotateY: -70, rotateX: 8, z: -260, opacity: 0, transformPerspective: 1100 },
      { rotateY: 0, rotateX: 0, z: 0, opacity: 1, duration: 0.7, ease: 'expo.out' },
    );
    return () => {
      tween.kill();
    };
  }, [lot.playerId]);

  return (
    <div className="[perspective:1100px]">
      <div
        ref={card}
        className="relative overflow-hidden rounded-sheet bg-deck p-5 shadow-[inset_0_0_0_1px_var(--color-rail-strong),0_40px_80px_-40px_rgb(0_0_0/0.9)] [transform-style:preserve-3d] sm:p-7"
        style={{
          backgroundImage: `radial-gradient(90% 120% at 100% 0%, ${accent ?? '#d4ff3a'}26, transparent 55%)`,
        }}
      >
        <span
          aria-hidden
          className="shout pointer-events-none absolute -right-4 -bottom-10 text-[9rem] leading-none text-white/[0.04] tabular sm:text-[13rem]"
        >
          {String(lot.lot).padStart(3, '0')}
        </span>
        <PlayerPhoto
          name={lot.name}
          imageUrl={lot.imageUrl}
          accent={accent}
          className="absolute top-5 right-5 size-24 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)] sm:top-6 sm:right-6 sm:size-32"
        />
        <div className="relative flex flex-wrap items-center gap-2">
          <span className="tag rounded-full bg-pink px-3 py-1 font-bold text-pink-ink">
            Lot {lot.lot}
          </span>
          {lot.setName && <span className="tag text-haze">{lot.setName}</span>}
        </div>
        <h2
          className={cn(
            'shout relative mt-4 max-w-[calc(100%-7rem)] leading-[0.92] text-balance sm:max-w-[calc(100%-10rem)]',
            // A long surname steps down a size rather than running under the photo
            lot.name.split(' ').some((word) => word.length > 9)
              ? 'text-[clamp(1.5rem,3.4vw,2.75rem)]'
              : 'text-[clamp(1.75rem,4vw,3.25rem)]',
          )}
        >
          {lot.name}
        </h2>
        <div className="relative mt-4 flex flex-wrap gap-2">
          {[
            playerRoleLabels[lot.role],
            lot.country,
            lot.overseas ? 'Overseas' : null,
            lot.capped ? 'Capped' : 'Uncapped',
          ]
            .filter(Boolean)
            .map((label) => (
              <span
                key={label}
                className={cn(
                  'tag rounded-full px-3 py-1.5 font-bold',
                  label === 'Overseas'
                    ? 'bg-pink/15 text-pink'
                    : 'bg-stand text-mist shadow-[inset_0_0_0_1px_var(--color-rail)]',
                )}
              >
                {label}
              </span>
            ))}
        </div>
        <ProfileTags role={lot.role} stats={lot.stats} className="relative mt-3" />
        <div className="relative mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-small text-haze">
          {lot.rating != null && (
            <span className="flex items-center gap-3">
              <RatingBadge rating={lot.rating} className="size-12 text-h3" />
              <span className="leading-tight">
                <span className="tag block text-haze">Rating</span>
                <span className="text-chalk">
                  {lot.style === 'spin'
                    ? 'Spinners'
                    : lot.style === 'pace'
                      ? 'Fast bowlers'
                      : lot.role === 'coach'
                        ? 'Head coaches'
                        : `${playerRoleLabels[lot.role]}s`}
                </span>
              </span>
            </span>
          )}
          <span>
            Base price <span className="font-semibold text-chalk">{money(lot.basePrice)}</span>
          </span>
        </div>
        <CareerStats role={lot.role} stats={lot.stats} />
      </div>
    </div>
  );
}
