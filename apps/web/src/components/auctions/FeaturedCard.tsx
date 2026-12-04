import type { AuctionPreset, UpcomingAuction } from '@hammerxi/shared';
import { ArrowUpRight, Lock } from 'lucide-react';
import { Link } from 'react-router';
import { Tilt } from '../motion/Tilt';
import { Crest } from '../ui/Crest';
import { CompetitionLogo } from '../ui/CompetitionLogo';

// A ready-made auction on the home page: its teams, its size and one click to start it
export function FeaturedCard({ preset }: { preset: AuctionPreset }) {
  const accent = preset.featured?.accent ?? '#f2b33d';
  return (
    <Tilt max={5} className="h-full">
      <Link
        to={`/auctions/new?preset=${preset.id}`}
        className="spotlight group relative flex h-full min-h-72 flex-col gap-8 overflow-hidden rounded-sheet bg-deck p-6 transition-transform duration-200 ease-snap active:scale-[0.99] sm:p-7"
        style={{
          backgroundImage: `radial-gradient(110% 90% at 100% 0%, ${accent}38, transparent 60%)`,
          boxShadow: `inset 0 0 0 1px ${accent}40`,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <CompetitionLogo src={preset.logoUrl} name={preset.name} className="size-14" />
            <span
              className="tag rounded-full px-3 py-1.5 font-bold text-void"
              style={{ background: accent }}
            >
              {preset.featured?.sport ?? 'Auction'}
            </span>
          </div>
          <span className="flex size-11 items-center justify-center rounded-full bg-stand transition-transform duration-200 ease-spring group-hover:rotate-45">
            <ArrowUpRight aria-hidden className="size-5" />
          </span>
        </div>

        <div className="flex-1">
          <h3 className="shout text-[clamp(1.75rem,4vw,2.5rem)] leading-[0.95] text-balance break-words">
            {preset.name}
          </h3>
          <p className="mt-3 max-w-md text-body text-mist">
            {preset.featured?.tagline ?? preset.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex -space-x-2">
            {preset.crests.map((team) => (
              <Crest
                key={team.code}
                franchise={team}
                className="size-10 ring-2 ring-deck transition-transform duration-200 ease-spring group-hover:-translate-y-1"
              />
            ))}
          </div>
          <p className="tag text-haze tabular">
            {preset.franchiseCount} teams · {preset.playerCount} players
          </p>
        </div>
      </Link>
    </Tilt>
  );
}

// A league that has been announced but cannot be started yet
export function UpcomingCard({ league }: { league: UpcomingAuction }) {
  return (
    <div
      className="relative flex min-h-40 flex-col justify-between gap-4 overflow-hidden rounded-card p-5 opacity-80"
      style={{ boxShadow: `inset 0 0 0 1.5px ${league.accent}55` }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="tag font-bold" style={{ color: league.accent }}>
          {league.sport}
        </span>
        <span className="tag inline-flex items-center gap-1.5 rounded-full bg-stand px-2.5 py-1 text-haze">
          <Lock aria-hidden className="size-3" /> Coming soon
        </span>
      </div>
      <div>
        <h3 className="shout text-h2">{league.name}</h3>
        <p className="mt-2 text-small text-haze">{league.tagline}</p>
      </div>
    </div>
  );
}
