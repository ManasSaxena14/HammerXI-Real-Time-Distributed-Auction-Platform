import type { AuctionReport, FranchiseSummary, LiveResult } from '@hammerxi/shared';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '../../lib/cn';
import { useMoney } from '../../lib/money';
import { Crest } from '../ui/Crest';
import { PlayerPhoto } from '../ui/PlayerPhoto';

const ROTATE_MS = 5000;
// A player this well rated going unsold is news in itself
const BIG_NAME = 80;

interface Story {
  key: string;
  label: string;
  tone: 'gold' | 'coral' | 'mist';
  title: string;
  detail: string;
  player?: { name: string; imageUrl: string | null };
  team?: FranchiseSummary;
}

// The room's running story, one line at a time like a broadcast's lower third: what just went,
// the record buy, a big name nobody wanted, who is spending and how the room stands. Each new
// hammer jumps straight to the news; otherwise the stories turn over every few seconds, and stop
// while someone is reading one.
export function LiveWire({
  report,
  lastResult,
  teams,
  remainingLots,
}: {
  report: AuctionReport | undefined;
  lastResult: LiveResult | null;
  teams: FranchiseSummary[];
  remainingLots: number;
}) {
  const { format: money } = useMoney();
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);

  const stories = useMemo(() => {
    const list: Story[] = [];
    if (lastResult) {
      const buyer = lastResult.franchiseId ? teamsById.get(lastResult.franchiseId) : undefined;
      list.push(
        lastResult.type === 'sold'
          ? {
              key: `last-${lastResult.seq}`,
              label: 'Just sold',
              tone: 'gold',
              title: lastResult.name,
              detail: `${money(lastResult.price ?? 0)} to ${buyer?.name ?? 'a team'}`,
              player: { name: lastResult.name, imageUrl: lastResult.imageUrl ?? null },
            }
          : {
              key: `last-${lastResult.seq}`,
              label: 'Unsold',
              tone: 'coral',
              title: lastResult.name,
              detail: 'No team raised a paddle',
              player: { name: lastResult.name, imageUrl: lastResult.imageUrl ?? null },
            },
      );
    }
    const [record, second] = report?.topBuys ?? [];
    // The sale just announced is not news twice
    if (record && record.id !== lastResult?.playerId) {
      const team = teamsById.get(record.franchiseId);
      list.push({
        key: `record-${record.id}`,
        label: 'Record buy',
        tone: 'gold',
        title: record.name,
        detail: `${money(record.price ?? 0)} · ${team?.name ?? ''}`,
        player: record,
      });
    }
    if (second && second.id !== lastResult?.playerId) {
      list.push({
        key: `second-${second.id}`,
        label: 'Second biggest',
        tone: 'mist',
        title: second.name,
        detail: `${money(second.price ?? 0)} · ${teamsById.get(second.franchiseId)?.name ?? ''}`,
        player: second,
      });
    }
    const bigUnsold = [...(report?.unsold ?? [])].sort(
      (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
    )[0];
    if (bigUnsold && (bigUnsold.rating ?? 0) >= BIG_NAME) {
      list.push({
        key: `unsold-${bigUnsold.id}`,
        label: 'Big name unsold',
        tone: 'coral',
        title: bigUnsold.name,
        detail: `Rated ${bigUnsold.rating} and nobody bid`,
        player: bigUnsold,
      });
    }
    const inRoom = (report?.teams ?? []).filter((team) => teamsById.has(team.id));
    const spender = [...inRoom].sort((a, b) => b.spent - a.spent)[0];
    if (spender && spender.spent > 0) {
      list.push({
        key: `spender-${spender.id}`,
        label: 'Biggest spender',
        tone: 'mist',
        title: spender.name,
        detail: `${money(spender.spent)} on ${spender.squad.length} ${spender.squad.length === 1 ? 'player' : 'players'}`,
        team: teamsById.get(spender.id),
      });
    }
    const richest = [...inRoom].sort((a, b) => b.purseRemaining - a.purseRemaining)[0];
    if (richest && spender && richest.id !== spender.id) {
      list.push({
        key: `richest-${richest.id}`,
        label: 'Deepest pockets',
        tone: 'mist',
        title: richest.name,
        detail: `${money(richest.purseRemaining)} still to spend`,
        team: teamsById.get(richest.id),
      });
    }
    if (report) {
      list.push({
        key: 'totals',
        label: 'The room so far',
        tone: 'mist',
        title: `${report.totals.sold} sold · ${report.totals.unsold} unsold`,
        detail: `${money(report.totals.spent)} spent, ${remainingLots} players to go`,
      });
    }
    return list;
  }, [lastResult, report, teamsById, money, remainingLots]);

  const [index, setIndex] = useState(0);
  const [resting, setResting] = useState(false);
  // News comes first: a new hammer shows straight away
  const [seenSeq, setSeenSeq] = useState(lastResult?.seq);
  if (lastResult?.seq !== seenSeq) {
    setSeenSeq(lastResult?.seq);
    setIndex(0);
  }

  useEffect(() => {
    if (resting || stories.length < 2) return;
    const timer = setTimeout(() => setIndex((value) => (value + 1) % stories.length), ROTATE_MS);
    return () => clearTimeout(timer);
  }, [index, resting, stories.length]);

  const story = stories[index % Math.max(1, stories.length)];

  return (
    <section
      aria-label="Room highlights"
      onMouseEnter={() => setResting(true)}
      onMouseLeave={() => setResting(false)}
      onFocus={() => setResting(true)}
      onBlur={() => setResting(false)}
      className="flex min-h-18 items-center gap-4 overflow-hidden rounded-card bg-deck px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-rail)]"
    >
      <span className="tag flex shrink-0 items-center gap-2 text-coral max-sm:hidden">
        <span aria-hidden className="size-1.5 rounded-full bg-coral motion-safe:animate-pulse" />
        Live wire
      </span>
      <span aria-hidden className="h-8 w-px shrink-0 bg-rail max-sm:hidden" />
      {story ? (
        <div
          key={story.key}
          className="flex min-w-0 flex-1 items-center gap-3 motion-safe:animate-[rise_320ms_var(--ease-snap)]"
        >
          {story.player ? (
            <PlayerPhoto
              name={story.player.name}
              imageUrl={story.player.imageUrl}
              className="size-10 rounded-[28%]"
            />
          ) : story.team ? (
            <Crest franchise={story.team} className="size-10 shrink-0" />
          ) : null}
          <div className="min-w-0">
            <p
              className={cn(
                'tag',
                story.tone === 'gold'
                  ? 'text-gold'
                  : story.tone === 'coral'
                    ? 'text-coral'
                    : 'text-haze',
              )}
            >
              {story.label}
            </p>
            <p className="truncate text-body text-chalk">
              <span className="font-semibold">{story.title}</span>
              <span className="text-mist"> · {story.detail}</span>
            </p>
          </div>
        </div>
      ) : (
        <p className="text-body text-haze">The first hammer will show up here.</p>
      )}
      {stories.length > 1 && (
        <div className="ml-auto flex shrink-0 gap-1.5 max-md:hidden" role="tablist">
          {stories.map((item, i) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={i === index % stories.length}
              aria-label={item.label}
              onClick={() => setIndex(i)}
              className="group flex h-6 items-center px-0.5 focus-visible:outline-2 focus-visible:outline-gold"
            >
              <span
                className={cn(
                  'h-1.5 rounded-full transition-colors duration-300',
                  i === index % stories.length
                    ? 'w-5 bg-chalk'
                    : 'w-1.5 bg-rail group-hover:bg-haze',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
