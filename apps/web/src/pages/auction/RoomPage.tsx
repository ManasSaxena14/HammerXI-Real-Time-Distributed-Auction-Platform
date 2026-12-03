import { MoneyContext, useMoney } from '../../lib/money';
import {
  type AuctionDetail,
  formatMoney,
  type LiveResult,
  type LiveSnapshot,
  liveTiming,
  nextBid,
} from '@hammerxi/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BarChart3,
  Flag,
  Lock,
  MonitorPlay,
  Gavel,
  Pause,
  Play,
  SkipForward,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AutoBid } from '../../components/room/AutoBid';
import { Countdown } from '../../components/room/Countdown';
import { SealedBid } from '../../components/room/SealedBid';
import { PlayerStage } from '../../components/room/PlayerStage';
import { RollingPrice } from '../../components/room/RollingPrice';
import { SoldOverlay } from '../../components/room/SoldOverlay';
import { Button } from '../../components/ui/Button';
import { Crest } from '../../components/ui/Crest';
import { Notice } from '../../components/ui/Notice';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/toast-context';
import { api, ApiError } from '../../lib/api';
import { auctionPath, useAuction } from '../../lib/auctions';
import { cn } from '../../lib/cn';
import { type Connection, useLiveRoom } from '../../lib/live';
import { keys } from '../../lib/query';
import { RoomSound } from '../../lib/room-sound';
import { useTitle } from '../../lib/useTitle';

const connectionLabel: Record<Connection, [string, string]> = {
  connecting: ['Connecting', 'bg-stand text-mist'],
  live: ['Live', 'bg-lime text-lime-ink'],
  reconnecting: ['Reconnecting', 'bg-chalk text-void'],
  offline: ['Offline', 'bg-flare-deep text-flare'],
  denied: ['No access', 'bg-flare-deep text-flare'],
};

function ConnectionPill({ connection }: { connection: Connection }) {
  const [label, tone] = connectionLabel[connection];
  return (
    <span
      className={cn('tag inline-flex h-7 items-center gap-2 rounded-full px-3 font-bold', tone)}
    >
      <span
        className={cn('size-1.5 rounded-full bg-current', connection === 'live' && 'animate-pulse')}
      />
      {label}
    </span>
  );
}

function TeamBoard({
  auction,
  snapshot,
  biddable,
}: {
  auction: AuctionDetail;
  snapshot: LiveSnapshot | null;
  biddable: Set<string>;
}) {
  const { format: money } = useMoney();
  const leader = snapshot?.lot?.leaderId;
  return (
    <ol className="flex flex-col gap-2">
      {auction.franchises.map((team) => {
        const live = snapshot?.teams[team.id];
        const purse = live?.purse ?? team.purseRemaining;
        const leading = leader === team.id;
        return (
          <li
            key={team.id}
            className={cn(
              'relative flex items-center gap-3 overflow-hidden rounded-card bg-deck px-3 py-2.5 transition-[box-shadow,transform] duration-300 ease-snap',
              leading ? 'scale-[1.02]' : 'shadow-[inset_0_0_0_1px_var(--color-rail)]',
            )}
            style={
              leading
                ? {
                    boxShadow: `inset 0 0 0 2px ${team.primaryColor}, 0 10px 40px -12px ${team.primaryColor}`,
                  }
                : undefined
            }
          >
            <Crest franchise={team} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-small font-semibold text-chalk">
                <span className="truncate">{team.code}</span>
                {biddable.has(team.id) && biddable.size === 1 && (
                  <span className="tag rounded-full bg-pink px-1.5 text-pink-ink">You</span>
                )}
                {leading && <span className="tag text-lime">Leading</span>}
              </p>
              <p className="text-small text-haze tabular">
                {live?.squad ?? team.squadSize}/{auction.rules.squadMax}
                {/* An overseas cap as large as the squad is no cap at all */}
                {auction.rules.overseasMax < auction.rules.squadMax &&
                  ` · OS ${live?.overseas ?? team.overseasCount}/${auction.rules.overseasMax}`}
              </p>
            </div>
            <span className="shout text-body text-lime tabular">{money(purse)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function RoomPage() {
  const { orgId = '', auctionId = '' } = useParams();
  const auctionQuery = useAuction(orgId, auctionId);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const sound = useRef(new RoomSound());
  const [soundOn, setSoundOn] = useState(false);
  const [result, setResult] = useState<LiveResult | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [bidError, setBidError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [alert, setAlert] = useState('');
  // Sealed bids this screen has put in, by team and lot; the server never repeats the amounts
  const [sealedBids, setSealedBids] = useState<Record<string, number>>({});
  useTitle(auctionQuery.data ? `${auctionQuery.data.name} room` : 'Auction room');

  const onResult = useCallback(
    (outcome: LiveResult) => {
      setResult(outcome);
      if (outcome.type === 'sold') sound.current.sold();
      else sound.current.unsold();
      void queryClient.invalidateQueries({ queryKey: keys.auction(orgId, auctionId) });
    },
    [queryClient, orgId, auctionId],
  );

  const room = useLiveRoom(orgId, auctionId, onResult);
  const { snapshot, biddableTeamIds, canRun, connection, serverNow } = room;
  const auction = auctionQuery.data;
  const currency = auction?.rules.currency ?? 'INR';
  const money = (amount: number) => formatMoney(amount, currency);
  const lot = snapshot?.lot ?? null;
  const biddable = useMemo(() => new Set(biddableTeamIds), [biddableTeamIds]);
  const teamsById = useMemo(
    () => new Map((auction?.franchises ?? []).map((team) => [team.id, team])),
    [auction],
  );
  const leader = lot?.leaderId ? teamsById.get(lot.leaderId) : undefined;
  const bidder = selectedTeam && biddable.has(selectedTeam) ? selectedTeam : biddableTeamIds[0];
  const nextAmount =
    lot && auction ? (lot.leaderId ? nextBid(lot.price, auction.rules.increments) : lot.price) : 0;

  // Sounds and screen-reader announcements follow the price, not our own clicks
  const previous = useRef<{ price: number; leader: string | null } | null>(null);
  useEffect(() => {
    if (!lot) {
      previous.current = null;
      return;
    }
    const before = previous.current;
    previous.current = { price: lot.price, leader: lot.leaderId };
    if (!before || before.leader === lot.leaderId || !lot.leaderId) return;
    sound.current.bid();
    const name = teamsById.get(lot.leaderId)?.name ?? 'A team';
    const price = formatMoney(lot.price, currency);
    setAnnouncement(`${price} from ${name}`);
    if (before.leader && biddable.size === 1 && biddable.has(before.leader)) {
      setAlert(`You have been outbid at ${price}`);
    }
  }, [lot, teamsById, biddable, currency]);

  const sealed = snapshot?.format === 'sealed';
  const placeBid = useCallback(async () => {
    if (!bidder || !lot || pending || sealed) return;
    setPending(true);
    setBidError(null);
    const ack = await room.bid(bidder, nextAmount);
    setPending(false);
    if (!ack.ok) setBidError(ack.message);
  }, [bidder, lot, pending, room, nextAmount, sealed]);

  const placeSealed = async (amount: number) => {
    if (!bidder || !lot) return 'Choose a team first';
    const ack = await room.bid(bidder, amount);
    if (!ack.ok) return ack.message;
    setSealedBids((current) => ({ ...current, [`${bidder}:${lot.playerId}`]: amount }));
    return null;
  };

  const armAutoBid = async (max: number | null) => {
    if (!bidder || !lot) return 'Choose a team first';
    const ack = await room.setAutoBid(bidder, lot.playerId, max);
    return ack.ok ? null : ack.message;
  };

  // Space or B bids, unless someone is typing
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      if (event.key === ' ' || event.key.toLowerCase() === 'b') {
        if (!lot || !bidder) return;
        event.preventDefault();
        void placeBid();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placeBid, lot, bidder]);

  async function command(action: string) {
    setBusy(action);
    try {
      await api('POST', `${auctionPath(orgId, auctionId)}/live/${action}`);
      if (action === 'start' || action === 'end') {
        await queryClient.invalidateQueries({ queryKey: keys.auction(orgId, auctionId) });
      }
    } catch (error) {
      notify(error instanceof ApiError ? error.message : 'That did not work. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleSound() {
    if (soundOn) {
      sound.current.disable();
      setSoundOn(false);
    } else {
      await sound.current.enable(auction?.presetId ?? null);
      setSoundOn(true);
    }
  }

  if (auctionQuery.isPending) {
    return (
      <p className="flex items-center gap-3 text-mist">
        <Spinner /> Opening the room…
      </p>
    );
  }
  if (!auction) {
    return <Notice tone="danger">This auction could not be loaded.</Notice>;
  }

  const bidderTeam = bidder ? teamsById.get(bidder) : undefined;
  const bidderLive = bidder ? snapshot?.teams[bidder] : undefined;
  const leading = Boolean(bidder && lot?.leaderId === bidder);
  const cannotAfford = Boolean(bidderLive && nextAmount > bidderLive.purse);
  const canBid =
    connection === 'live' && snapshot?.phase === 'bidding' && !leading && !cannotAfford && !pending;
  const phase = snapshot?.phase;

  return (
    <MoneyContext value={currency}>
      <div className="flex flex-col gap-6">
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
        <div aria-live="assertive" className="sr-only">
          {alert}
        </div>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <Link
              to={`/orgs/${orgId}/auctions/${auctionId}`}
              className="inline-flex items-center gap-2 text-small font-semibold text-haze transition-colors hover:text-chalk"
            >
              <ArrowLeft className="size-4" aria-hidden /> Setup
            </Link>
            <h1 className="shout mt-2 truncate text-[clamp(1.75rem,4vw,2.75rem)] leading-none">
              {auction.name}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ConnectionPill connection={connection} />
            <Link
              to={`/orgs/${orgId}/auctions/${auctionId}/projector`}
              target="_blank"
              className="inline-flex h-9 items-center gap-2 rounded-control px-3 text-small font-semibold text-haze shadow-[inset_0_0_0_1px_var(--color-rail)] transition-colors hover:text-chalk focus-visible:outline-2 focus-visible:outline-lime"
            >
              <MonitorPlay className="size-4" aria-hidden />
              <span className="max-sm:sr-only">Projector</span>
            </Link>
            <Link
              to={`/orgs/${orgId}/auctions/${auctionId}/results`}
              className="inline-flex h-9 items-center gap-2 rounded-control px-3 text-small font-semibold text-haze shadow-[inset_0_0_0_1px_var(--color-rail)] transition-colors hover:text-chalk focus-visible:outline-2 focus-visible:outline-lime"
            >
              <BarChart3 className="size-4" aria-hidden />
              <span className="max-sm:sr-only">Results</span>
            </Link>
            {snapshot && (
              <span className="tag hidden rounded-full bg-deck px-3 py-1.5 text-haze shadow-[inset_0_0_0_1px_var(--color-rail)] sm:inline">
                {snapshot.remainingLots} left
              </span>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void toggleSound()}
              aria-pressed={soundOn}
              icon={
                soundOn ? (
                  <Volume2 className="size-4" aria-hidden />
                ) : (
                  <VolumeX className="size-4" aria-hidden />
                )
              }
            >
              Sound {soundOn ? 'on' : 'off'}
            </Button>
          </div>
        </header>

        {connection === 'denied' && (
          <Notice tone="danger">{room.message ?? 'You cannot join this auction.'}</Notice>
        )}
        {(connection === 'reconnecting' || connection === 'offline') && (
          <Notice>
            {connection === 'offline'
              ? 'You are offline. Bidding is off until the connection is back.'
              : 'Reconnecting… bidding is paused on this screen until the room is back.'}
          </Notice>
        )}

        {snapshot?.recovered && (
          <Notice tone="danger">
            <span className="flex flex-wrap items-center justify-between gap-3">
              The room was rebuilt from the record after an interruption. Check the price and the
              leader, then resume.
              {canRun && (
                <Button
                  size="sm"
                  loading={busy === 'resume'}
                  onClick={() => void command('resume')}
                  icon={<Play className="size-4" aria-hidden />}
                >
                  Confirm and resume
                </Button>
              )}
            </span>
          </Notice>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label="Auction floor" className="flex min-w-0 flex-col gap-6">
            {!snapshot ? (
              <div className="glass flex flex-col items-start gap-4 rounded-sheet p-8">
                <span className="flex size-14 items-center justify-center rounded-full bg-lime text-lime-ink">
                  <Gavel className="size-7" aria-hidden />
                </span>
                <h2 className="shout text-h2">
                  {auction.status === 'draft'
                    ? 'Still in setup'
                    : auction.status === 'completed'
                      ? 'This auction is over'
                      : 'The room is ready'}
                </h2>
                <p className="max-w-lg text-body text-mist">
                  {auction.status === 'draft'
                    ? 'Mark the auction ready on the setup page, then start it here.'
                    : canRun
                      ? 'Start the auction to open the floor. Everyone in the room sees each lot and bid instantly.'
                      : 'Waiting for the auctioneer to start.'}
                </p>
                {canRun && auction.status === 'ready' && (
                  <Button
                    size="lg"
                    loading={busy === 'start'}
                    onClick={() => void command('start')}
                    icon={<Play className="size-5" aria-hidden />}
                  >
                    Start auction
                  </Button>
                )}
              </div>
            ) : lot ? (
              <>
                <PlayerStage lot={lot} accent={leader?.primaryColor ?? null} />

                <div className="glass grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5 rounded-sheet p-5 sm:gap-6 sm:p-8">
                  <Countdown
                    lot={lot}
                    serverNow={serverNow}
                    windowMs={Math.max(liveTiming.openMs, liveTiming.extendMs)}
                    onTick={() => sound.current.tick()}
                  />
                  {sealed ? (
                    <div className="min-w-0">
                      <p className="tag text-haze">Sealed bids · base {money(lot.basePrice)}</p>
                      <p className="shout mt-1 flex items-center gap-4 text-[clamp(2.75rem,8vw,5.5rem)] leading-none text-lime tabular">
                        <Lock className="size-[0.7em] text-lime/60" aria-hidden />
                        <span
                          key={lot.sealedCount}
                          className="animate-[pop_300ms_var(--ease-spring)]"
                        >
                          {lot.sealedCount ?? 0}
                        </span>
                      </p>
                      <p className="mt-3 text-body text-haze">
                        {lot.sealedCount === 1 ? 'team has bid' : 'teams have bid'}. Amounts stay
                        hidden until the hammer.
                      </p>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="tag text-haze">{leader ? 'Highest bid' : 'Opening at'}</p>
                      <RollingPrice
                        value={lot.price}
                        className="shout mt-1 text-[clamp(2.75rem,8vw,5.5rem)] leading-none text-lime tabular"
                      />
                      <div className="mt-3 flex h-10 items-center gap-3">
                        {leader ? (
                          <>
                            <Crest
                              key={leader.id}
                              franchise={leader}
                              className="size-10 animate-[pop_300ms_var(--ease-spring)]"
                            />
                            <span className="truncate font-semibold text-chalk">{leader.name}</span>
                          </>
                        ) : (
                          <span className="text-body text-haze">No bids yet</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {biddableTeamIds.length > 0 && (
                  // Pinned to the bottom of a phone screen, so a team owner never scrolls to bid
                  <div className="flex flex-col gap-3 max-lg:sticky max-lg:bottom-3 max-lg:z-20 max-lg:rounded-sheet max-lg:bg-void/85 max-lg:p-2 max-lg:backdrop-blur-md">
                    {biddableTeamIds.length > 1 && (
                      <div
                        role="radiogroup"
                        aria-label="Bid for"
                        className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
                      >
                        {biddableTeamIds.map((id) => {
                          const team = teamsById.get(id);
                          if (!team) return null;
                          const active = id === bidder;
                          return (
                            <button
                              key={id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setSelectedTeam(id)}
                              className={cn(
                                'flex shrink-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 text-small font-bold transition-[background-color,box-shadow] duration-200',
                                active
                                  ? 'bg-chalk text-void'
                                  : 'bg-deck text-mist shadow-[inset_0_0_0_1px_var(--color-rail)] hover:text-chalk',
                              )}
                            >
                              <Crest franchise={team} className="size-7" />
                              {team.code}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {sealed ? (
                      <SealedBid
                        key={lot.playerId}
                        basePrice={lot.basePrice}
                        purse={bidderLive?.purse ?? 0}
                        placed={sealedBids[`${bidder}:${lot.playerId}`] ?? null}
                        disabled={connection !== 'live' || snapshot.phase !== 'bidding'}
                        teamCode={biddableTeamIds.length > 1 ? bidderTeam?.code : undefined}
                        onSubmit={placeSealed}
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void placeBid()}
                          disabled={!canBid}
                          className={cn(
                            'sheen shout relative flex min-h-20 w-full items-center justify-center gap-4 rounded-sheet px-6 text-[clamp(1.25rem,3.5vw,2rem)] transition-[transform,box-shadow,background-color,opacity] duration-150 ease-snap',
                            'bg-lime text-lime-ink shadow-[0_8px_0_var(--color-lime-deep)] enabled:hover:bg-lime-bright enabled:active:translate-y-[7px] enabled:active:shadow-[0_1px_0_var(--color-lime-deep)]',
                            'disabled:cursor-not-allowed disabled:bg-stand disabled:text-smoke disabled:shadow-none',
                          )}
                        >
                          {pending ? (
                            <>
                              <Spinner /> Placing…
                            </>
                          ) : leading ? (
                            'You lead'
                          ) : cannotAfford ? (
                            'Purse too low'
                          ) : (
                            <>
                              Bid {money(nextAmount)}
                              {bidderTeam && biddableTeamIds.length > 1 && (
                                <span className="text-body opacity-70">for {bidderTeam.code}</span>
                              )}
                            </>
                          )}
                        </button>
                        <p className="min-h-5 text-center text-small" aria-live="polite">
                          {bidError ? (
                            <span className="text-flare">{bidError}</span>
                          ) : (
                            <span className="hidden text-haze lg:inline">
                              Press <kbd className="rounded bg-stand px-1.5 font-mono">Space</kbd>{' '}
                              to bid
                            </span>
                          )}
                        </p>
                        <AutoBid
                          key={`${bidder}:${lot.playerId}`}
                          current={
                            bidder && room.autoBids[bidder]?.playerId === lot.playerId
                              ? room.autoBids[bidder].max
                              : null
                          }
                          minimum={nextAmount}
                          disabled={connection !== 'live' || snapshot.phase !== 'bidding'}
                          onSet={armAutoBid}
                        />
                      </>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="glass flex flex-col items-start gap-4 rounded-sheet p-8">
                {phase === 'ended' ? (
                  <>
                    <span className="flex size-14 items-center justify-center rounded-full bg-lime text-lime-ink">
                      <Trophy className="size-7" aria-hidden />
                    </span>
                    <h2 className="shout text-h2">That&apos;s a wrap</h2>
                    <p className="text-body text-mist">
                      The auction is complete. Squads are final.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="tag text-pink">Between lots</p>
                    <h2 className="shout text-h2">
                      {snapshot.lastResult
                        ? snapshot.lastResult.type === 'sold'
                          ? `${snapshot.lastResult.name} sold`
                          : `${snapshot.lastResult.name} unsold`
                        : 'Floor is open'}
                    </h2>
                    <p className="text-body text-mist">
                      {canRun
                        ? `${snapshot.remainingLots} players left. Bring the next one up when the room is ready.`
                        : 'The next player is coming up.'}
                    </p>
                  </>
                )}
              </div>
            )}

            {canRun && snapshot && phase !== 'ended' && (
              <div
                role="toolbar"
                aria-label="Auctioneer controls"
                className="flex flex-wrap gap-2 rounded-sheet bg-deck p-3 shadow-[inset_0_0_0_1px_var(--color-rail)]"
              >
                <span className="tag self-center px-2 text-haze">Auctioneer</span>
                <Button
                  size="sm"
                  disabled={phase !== 'idle'}
                  loading={busy === 'next'}
                  onClick={() => void command('next')}
                  icon={<SkipForward className="size-4" aria-hidden />}
                >
                  Next player
                </Button>
                <Button
                  size="sm"
                  variant="pink"
                  disabled={!lot?.leaderId}
                  loading={busy === 'sold'}
                  onClick={() => void command('sold')}
                  icon={<Gavel className="size-4" aria-hidden />}
                >
                  Sold now
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!lot}
                  loading={busy === 'unsold'}
                  onClick={() => void command('unsold')}
                  icon={<X className="size-4" aria-hidden />}
                >
                  Unsold
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={phase !== 'idle' || !snapshot.lastResult}
                  loading={busy === 'undo'}
                  onClick={() => void command('undo')}
                  icon={<Undo2 className="size-4" aria-hidden />}
                >
                  Undo last
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={phase !== 'bidding' && phase !== 'paused'}
                  loading={busy === 'pause' || busy === 'resume'}
                  onClick={() => void command(phase === 'paused' ? 'resume' : 'pause')}
                  icon={
                    phase === 'paused' ? (
                      <Play className="size-4" aria-hidden />
                    ) : (
                      <Pause className="size-4" aria-hidden />
                    )
                  }
                >
                  {phase === 'paused' ? 'Resume' : 'Pause'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={phase !== 'idle'}
                  loading={busy === 'end'}
                  onClick={() => void command('end')}
                  icon={<Flag className="size-4" aria-hidden />}
                  className="ml-auto"
                >
                  End auction
                </Button>
              </div>
            )}
          </section>

          <aside aria-label="Teams" className="flex min-w-0 flex-col gap-3">
            <h2 className="tag text-haze">Purses</h2>
            <TeamBoard auction={auction} snapshot={snapshot} biddable={biddable} />
          </aside>
        </div>

        {result && (
          <SoldOverlay
            key={result.seq}
            result={result}
            team={result.franchiseId ? (teamsById.get(result.franchiseId) ?? null) : null}
            onDone={() => setResult(null)}
          />
        )}
      </div>
    </MoneyContext>
  );
}
