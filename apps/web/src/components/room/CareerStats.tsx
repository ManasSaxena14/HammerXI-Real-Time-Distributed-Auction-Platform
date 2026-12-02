import { type PlayerRole, type PlayerStats } from '@hammerxi/shared';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="tag text-haze">{label}</dt>
      <dd className="shout mt-1 text-h3 tabular">{value}</dd>
    </div>
  );
}

// The numbers an auctioneer reaches for, picked by the player's profile: batters and keepers show
// batting, bowlers show bowling and all-rounders show both. Figures are IPL career totals.
export function CareerStats({ role, stats }: { role: PlayerRole; stats: PlayerStats | null }) {
  if (!stats) return null;
  const { bat, bowl } = stats;
  const showBat = bat && role !== 'bowler';
  const showBowl = bowl && (role === 'bowler' || role === 'all_rounder');
  const dismissals = stats.catches + stats.stumpings;

  return (
    <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
      {showBat && bat && (
        <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
          <Stat label="Runs" value={bat.runs.toLocaleString('en-IN')} />
          <Stat label="Avg" value={bat.avg.toFixed(1)} />
          <Stat label="SR" value={bat.sr.toFixed(1)} />
          <Stat label="HS" value={`${bat.hs}${bat.hsNotOut ? '*' : ''}`} />
          <Stat label="50s" value={bat.fifties} />
          <Stat label="100s" value={bat.hundreds} />
        </dl>
      )}
      {showBowl && bowl && (
        <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
          <Stat label="Wkts" value={bowl.wkts} />
          <Stat label="Econ" value={bowl.econ.toFixed(2)} />
          <Stat label="Avg" value={bowl.avg === null ? '–' : bowl.avg.toFixed(1)} />
          <Stat label="SR" value={bowl.sr === null ? '–' : bowl.sr.toFixed(1)} />
          <Stat label="Best" value={bowl.best} />
          <Stat label="4w+" value={bowl.w4} />
        </dl>
      )}
      {role === 'wicket_keeper' && dismissals > 0 && (
        <dl className="grid grid-cols-3 gap-4 sm:grid-cols-6">
          <Stat label="Catches" value={stats.catches} />
          <Stat label="Stumpings" value={stats.stumpings} />
        </dl>
      )}
      <p className="tag text-smoke">
        IPL career · {stats.matches} matches · {stats.seasons[0].slice(0, 4)}–
        {stats.seasons[1].slice(0, 4)}
      </p>
    </div>
  );
}
