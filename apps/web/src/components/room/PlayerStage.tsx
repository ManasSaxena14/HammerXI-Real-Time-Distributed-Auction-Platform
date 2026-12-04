import { useMoney } from '../../lib/money';
import { type LiveLot, playerRoleLabels } from '@hammerxi/shared';
import gsap from 'gsap';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { PlayerPhoto } from '../ui/PlayerPhoto';
import { RatingBadge } from '../ui/RatingBadge';
import { CareerStats } from './CareerStats';
import { ProfileTags } from './ProfileTags';
import { prefersReducedMotion } from '../motion/motion';

// The player under the hammer, as one broadcast panel: the price desk across the top, then a tall
// portrait, the name and one line about them. It swings in on its own axis when a new lot opens.
export function PlayerStage({
  lot,
  accent,
  children,
}: {
  lot: LiveLot;
  accent: string | null;
  children?: ReactNode;
}) {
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

  const facts = [playerRoleLabels[lot.role], lot.country, lot.overseas ? 'Overseas' : null].filter(
    Boolean,
  );

  return (
    <div className="[perspective:1100px]">
      <div
        ref={card}
        className="relative overflow-hidden rounded-sheet bg-deck shadow-[inset_0_0_0_1px_var(--color-rail-strong),0_40px_80px_-40px_rgb(0_0_0/0.9)] [transform-style:preserve-3d]"
        style={{
          backgroundImage: `radial-gradient(90% 120% at 100% 0%, ${accent ?? '#f2b33d'}24, transparent 55%)`,
        }}
      >
        {/* The price and the clock lead the panel: they are what the whole room is watching */}
        {children && <div className="relative border-b border-rail bg-pit/40">{children}</div>}
        <div className="relative grid md:grid-cols-[clamp(11rem,19vw,15rem)_minmax(0,1fr)]">
          {/* The portrait runs the full height of the panel on tablets and up */}
          <div className="relative max-md:hidden">
            <PlayerPhoto
              name={lot.name}
              imageUrl={lot.imageUrl}
              accent={accent}
              className="absolute inset-0 size-full rounded-none shadow-none"
            />
            <span
              aria-hidden
              className="absolute inset-y-0 right-0 w-16 bg-gradient-to-r from-transparent to-deck/80"
            />
          </div>

          <div className="relative min-w-0 p-5 sm:p-7">
            <span
              aria-hidden
              className="shout pointer-events-none absolute -right-3 -bottom-8 text-[8rem] leading-none text-white/[0.035] tabular sm:text-[11rem]"
            >
              {String(lot.lot).padStart(3, '0')}
            </span>
            <PlayerPhoto
              name={lot.name}
              imageUrl={lot.imageUrl}
              accent={accent}
              className="absolute top-5 right-5 size-20 sm:size-24 md:hidden"
            />
            <div className="relative flex flex-wrap items-center gap-3">
              <span className="tag rounded-full bg-coral px-3 py-1 font-bold text-coral-ink">
                Lot {lot.lot}
              </span>
              {lot.setName && <span className="tag text-haze">{lot.setName}</span>}
            </div>
            <h2
              className={cn(
                'shout relative mt-4 leading-[0.92] text-balance max-md:max-w-[calc(100%-6.5rem)]',
                // A long surname steps down a size rather than crowding the panel
                lot.name.split(' ').some((word) => word.length > 9)
                  ? 'text-[clamp(1.5rem,2.6vw,2.4rem)]'
                  : 'text-[clamp(1.75rem,3.2vw,3rem)]',
              )}
            >
              {lot.name}
            </h2>
            <p className="relative mt-3 text-body text-mist">{facts.join(' · ')}</p>
            <ProfileTags role={lot.role} stats={lot.stats} className="relative mt-4" />
            <div className="relative mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 text-small text-haze">
              {lot.rating != null && (
                <span className="flex items-center gap-3">
                  <RatingBadge rating={lot.rating} className="size-11 text-h3" />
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
              <span className="leading-tight">
                <span className="tag block text-haze">Base price</span>
                <span className="text-body font-semibold text-chalk tabular">
                  {money(lot.basePrice)}
                </span>
              </span>
            </div>
            <CareerStats role={lot.role} stats={lot.stats} />
          </div>
        </div>
      </div>
    </div>
  );
}
