import { type AuctionDetail, can, formatMoney } from '@hammerxi/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Gavel, Lock, LockOpen } from 'lucide-react';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { PillTabs } from '../../components/ui/PillTabs';
import { Spinner } from '../../components/ui/Spinner';
import { StatusPill } from '../../components/ui/StatusPill';
import { useToast } from '../../components/ui/toast-context';
import { api, ApiError } from '../../lib/api';
import { type AuctionContext, auctionPath, storeAuction, useAuction } from '../../lib/auctions';
import { keys } from '../../lib/query';
import { MoneyContext } from '../../lib/money';
import { useTitle } from '../../lib/useTitle';
import { useOrganization } from '../app/organization';
import { CompetitionLogo } from '../../components/ui/CompetitionLogo';

function StatusAction({ orgId, auction }: { orgId: string; auction: AuctionDetail }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const next = auction.status === 'draft' ? 'ready' : 'draft';
  const change = useMutation({
    mutationFn: () =>
      api<{ auction: AuctionDetail }>('POST', `${auctionPath(orgId, auction.id)}/status`, {
        status: next,
        expectedVersion: auction.version,
      }),
    onSuccess: ({ auction: updated }) => {
      storeAuction(queryClient, orgId, updated);
      notify(next === 'ready' ? 'Setup locked. The auction is ready.' : 'Back in draft');
    },
    onError: (error) => {
      notify(error instanceof ApiError ? error.message : 'Could not change the status');
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: keys.auction(orgId, auction.id) });
      }
    },
  });

  if (auction.status !== 'draft' && auction.status !== 'ready') return null;
  return (
    <Button
      variant={next === 'ready' ? 'primary' : 'secondary'}
      loading={change.isPending}
      onClick={() => change.mutate()}
      icon={
        next === 'ready' ? (
          <Lock className="size-4" aria-hidden />
        ) : (
          <LockOpen className="size-4" aria-hidden />
        )
      }
    >
      {next === 'ready' ? 'Mark ready' : 'Back to draft'}
    </Button>
  );
}

export function AuctionLayout() {
  const { orgId = '', auctionId = '' } = useParams();
  const { pathname } = useLocation();
  const organization = useOrganization(orgId);
  const auction = useAuction(orgId, auctionId);
  useTitle(auction.data?.name ?? 'Auction');

  if (auction.isPending || organization.isPending) {
    return (
      <p className="flex items-center gap-3 text-mist">
        <Spinner /> Loading auction…
      </p>
    );
  }
  if (auction.isError || organization.isError) {
    const missing = auction.error instanceof ApiError && auction.error.status === 404;
    return (
      <div className="flex max-w-lg flex-col gap-4">
        <Notice tone="danger">
          {missing ? 'This auction does not exist.' : 'Could not load this auction.'}
        </Notice>
        <Link to={`/orgs/${orgId}/auctions`} className="text-small text-lime hover:underline">
          Back to auctions
        </Link>
      </div>
    );
  }

  const data = auction.data;
  const canManage = can(organization.data.role, 'auctions:manage');
  const context: AuctionContext = { orgId, auction: data, canManage };
  const stats = [
    ['Purse', formatMoney(data.rules.purse, data.rules.currency)],
    ['Teams', data.franchises.length],
    ['Pool', data.pool.total],
    data.rules.overseasMax < data.rules.squadMax
      ? ['Overseas', `${data.rules.overseasMax} max`]
      : ['Squad', `${data.rules.squadMin} to ${data.rules.squadMax}`],
  ] as const;

  return (
    <div>
      <Link
        to={`/orgs/${orgId}/auctions`}
        className="inline-flex items-center gap-2 text-small font-semibold text-haze transition-colors hover:text-chalk"
      >
        <ArrowLeft className="size-4" aria-hidden /> {organization.data.name}
      </Link>

      <header className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <StatusPill status={data.status} />
            <span className="tag text-pink">
              Squads {data.rules.squadMin}–{data.rules.squadMax}
            </span>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <CompetitionLogo
              src={data.competitionLogoUrl}
              name={data.name}
              className="size-14 sm:size-18"
            />
            <h1 className="shout min-w-0 text-[clamp(2rem,6.5vw,4.25rem)] leading-[0.92] break-words">
              {data.name}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && <StatusAction orgId={orgId} auction={data} />}
          {data.status !== 'draft' && (
            <Link
              to="room"
              className="sheen shout inline-flex h-11 items-center gap-2 rounded-control bg-pink px-5 text-small text-pink-ink shadow-[0_6px_0_var(--color-pink-deep)] transition-[transform,box-shadow] duration-150 ease-snap hover:brightness-110 active:translate-y-[5px] active:shadow-[0_1px_0_var(--color-pink-deep)]"
            >
              <Gavel className="size-4" aria-hidden />
              {data.status === 'live' ? 'Enter live room' : 'Open room'}
            </Link>
          )}
        </div>
      </header>

      <dl className="stagger mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="glass spotlight relative rounded-card px-5 py-4">
            <dt className="tag text-haze">{label}</dt>
            <dd className="shout mt-2 text-h3 whitespace-nowrap text-lime tabular sm:text-h2">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-10">
        <PillTabs
          label="Auction"
          tabs={[
            { to: '', label: 'Teams', end: true },
            { to: 'players', label: 'Players' },
            { to: 'rules', label: 'Rules' },
            ...(data.status === 'draft' ? [] : [{ to: 'results', label: 'Results' }]),
          ]}
        />
      </div>

      <div key={pathname} className="mt-8 animate-[rise_320ms_var(--ease-snap)]">
        <MoneyContext value={data.rules.currency}>
          <Outlet context={context} />
        </MoneyContext>
      </div>
    </div>
  );
}
