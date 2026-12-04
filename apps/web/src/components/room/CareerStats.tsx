import { type PlayerRole, type PlayerStats } from '@hammerxi/shared';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="tag text-haze">{label}</dt>
      <dd className="shout mt-1 text-h3 tabular">{value}</dd>
    </div>
  );
}

// The numbers an auctioneer reaches for, picked by the player's sport and position. In cricket,
// batters and keepers show batting, bowlers show bowling and all-rounders show both; in football,
// league and international records, with goals leading for outfield players.
export function CareerStats({ role, stats }: { role: PlayerRole; stats: PlayerStats | null }) {
  if (!stats) return null;
  if (stats.football) return <FootballCareer role={role} stats={stats} />;
  if (stats.kabaddi) return <KabaddiCareer role={role} stats={stats} />;
  if (stats.basketball) return <BasketballCareer stats={stats} />;
  if (stats.wrestling) return <WrestlingCareer stats={stats} />;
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
        {stats.competition ?? 'League'} career · {stats.matches} matches ·{' '}
        {stats.seasons[0].slice(0, 4)}–{stats.seasons[1].slice(0, 4)}
      </p>
    </div>
  );
}

function FootballCareer({ role, stats }: { role: PlayerRole; stats: PlayerStats }) {
  const career = stats.football!;
  const coaching = career.coaching;
  if (role === 'coach' && coaching) {
    const years = Number(coaching.to.slice(0, 4)) - Number(coaching.from.slice(0, 4));
    return (
      <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
        <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
          <Stat label="European Cups" value={coaching.europeanCups} />
          <Stat label="Teams" value={coaching.teams.length} />
          <Stat label="Years" value={years} />
          {career.caps > 0 && <Stat label="Caps" value={career.caps} />}
        </dl>
        <p className="tag text-smoke">
          Coaching {coaching.from.slice(0, 4)}–{coaching.to.slice(0, 4)} ·{' '}
          {coaching.teams.slice(0, 4).join(', ')}
        </p>
      </div>
    );
  }
  const keeper = role === 'goalkeeper';
  const perGame = career.leagueApps > 0 ? career.leagueGoals / career.leagueApps : 0;
  return (
    <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
      <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
        <Stat label="Club apps" value={career.leagueApps.toLocaleString('en-GB')} />
        {!keeper && <Stat label="Club goals" value={career.leagueGoals.toLocaleString('en-GB')} />}
        {!keeper && <Stat label="Goals/game" value={perGame.toFixed(2)} />}
        <Stat label="Caps" value={career.caps} />
        {!keeper && <Stat label="Intl goals" value={career.intGoals} />}
        {career.honours.ballonDor > 0 && (
          <Stat label="Ballon d'Or" value={career.honours.ballonDor} />
        )}
      </dl>
      <p className="tag text-smoke">
        Career {stats.seasons[0].slice(0, 4)}–{stats.seasons[1].slice(0, 4)}
        {career.clubs.length > 0 && ` · ${career.clubs.slice(0, 3).join(', ')}`}
      </p>
    </div>
  );
}

// Raiders lead with raid points, defenders with tackles, all-rounders show both
function KabaddiCareer({ role, stats }: { role: PlayerRole; stats: PlayerStats }) {
  const k = stats.kabaddi!;
  const perMatch = stats.matches > 0 ? k.totalPoints / stats.matches : 0;
  const raids = role !== 'kabaddi_defender';
  const tackles = role !== 'raider';
  return (
    <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
      <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
        <Stat label="Matches" value={stats.matches} />
        <Stat label="Points" value={k.totalPoints.toLocaleString('en-IN')} />
        <Stat label="Per match" value={perMatch.toFixed(2)} />
        {raids && <Stat label="Raid pts" value={k.raidPoints.toLocaleString('en-IN')} />}
        {raids && <Stat label="Super 10s" value={k.super10s} />}
        {tackles && <Stat label="Tackle pts" value={k.tacklePoints} />}
        {tackles && <Stat label="High 5s" value={k.high5s} />}
        {tackles && role === 'kabaddi_defender' && (
          <Stat label="Super tackles" value={k.superTackles} />
        )}
      </dl>
      <p className="tag text-smoke">
        {stats.competition ?? 'League'} career, all seasons to {stats.seasons[1].slice(0, 4)}
      </p>
    </div>
  );
}

// Averages where the record has them, then the honours that decide where a player stands
function BasketballCareer({ stats }: { stats: PlayerStats }) {
  const b = stats.basketball!;
  const averages = [
    ['PPG', b.ppg],
    ['RPG', b.rpg],
    ['APG', b.apg],
  ] as const;
  return (
    <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
      <dl className="grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
        {averages.map(
          ([label, value]) =>
            value !== undefined && <Stat key={label} label={label} value={value.toFixed(1)} />,
        )}
        <Stat label="Titles" value={b.championships} />
        <Stat label="MVPs" value={b.mvps} />
        <Stat label="All-Star" value={b.allStars} />
      </dl>
      <p className="tag text-smoke">
        {stats.competition ?? 'League'} career
        {stats.matches > 0 && ` · ${stats.matches.toLocaleString('en-US')} games`} ·{' '}
        {stats.seasons[0].slice(0, 4)}–
        {stats.seasons[1] === 'present' ? 'now' : stats.seasons[1].slice(0, 4)}
      </p>
    </div>
  );
}

// No box score in wrestling: the move that ends it and the years in the ring; the nickname is
// already on the panel as a tag
function WrestlingCareer({ stats }: { stats: PlayerStats }) {
  const w = stats.wrestling!;
  return (
    <div className="relative mt-6 flex flex-col gap-5 border-t border-rail pt-5">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        <div className="min-w-0">
          <dt className="tag text-haze">Finisher</dt>
          <dd className="shout mt-1 text-h3">{w.finisher}</dd>
        </div>
        <Stat
          label="In the ring"
          value={`${stats.seasons[0]}–${stats.seasons[1] === 'present' ? 'now' : stats.seasons[1]}`}
        />
      </dl>
    </div>
  );
}
