import {
  type AuctionDetail,
  can,
  createAuctionRequestSchema,
  createOrganizationRequestSchema,
  type OrganizationDetail,
} from '@hammerxi/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Crest } from '../../components/ui/Crest';
import { SelectField, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { Spinner } from '../../components/ui/Spinner';
import { useFieldErrors } from '../../components/ui/useForm';
import { api, ApiError } from '../../lib/api';
import { auctionPath, usePresetCatalogue } from '../../lib/auctions';
import { useCurrentUser } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { useOrganizations } from '../../lib/organizations';
import { keys } from '../../lib/query';
import { useTitle } from '../../lib/useTitle';
import { CompetitionLogo } from '../../components/ui/CompetitionLogo';

const NEW_LEAGUE = 'new';

// One place to start an auction: from a ready-made one, or from nothing. It sets up the league too
// when there is none yet, so a first-time user never has to learn what a league is before bidding.
export function NewAuctionPage() {
  useTitle('Create an auction');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { data: user } = useCurrentUser();
  const organizations = useOrganizations();
  const catalogue = usePresetCatalogue();
  const { fields, formError, validate, fromError, setFormError } = useFieldErrors();

  const [chosen, setPresetId] = useState<string | null>(params.get('preset'));
  const [name, setName] = useState<string | null>(null);
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const [leagueName, setLeagueName] = useState('');
  const [leagueError, setLeagueError] = useState<string | undefined>();
  // Whether the league already exists by the time the auction is created
  const createdLeague = useRef(true);

  const presets = catalogue.data?.presets ?? [];
  // The first ready-made auction is picked until the user picks another
  const presetId = chosen ?? presets[0]?.id ?? null;
  const leagues = (organizations.data ?? []).filter((org) => can(org.role, 'auctions:manage'));
  const preset = presets.find((item) => item.id === presetId);
  const league = leagueId ?? leagues[0]?.id ?? NEW_LEAGUE;
  const auctionName = name ?? preset?.name ?? '';
  const firstName = user?.displayName.split(' ')[0] ?? 'My';

  const create = useMutation({
    mutationFn: async (input: { league: string; leagueName: string; name: string }) => {
      let orgId = input.league;
      createdLeague.current = orgId !== NEW_LEAGUE;
      if (orgId === NEW_LEAGUE) {
        orgId = (
          await api<{ organization: OrganizationDetail }>('POST', '/api/orgs', {
            name: input.leagueName,
          })
        ).organization.id;
      }
      createdLeague.current = true;
      const { auction } = await api<{ auction: AuctionDetail }>('POST', auctionPath(orgId), {
        name: input.name,
        ...(presetId ? { presetId } : {}),
      });
      return { orgId, auction };
    },
    // Leave first: refreshing the lists re-renders this page and would swallow the navigation
    onSuccess: async ({ orgId, auction }) => {
      await navigate(`/orgs/${orgId}/auctions/${auction.id}`);
      void queryClient.invalidateQueries({ queryKey: keys.organizations });
      void queryClient.invalidateQueries({ queryKey: keys.auctions(orgId) });
    },
    onError: (error) => {
      // A rejected league name and a rejected auction name both come back as "name"
      if (error instanceof ApiError && error.fields.name && createdLeague.current === false) {
        setLeagueError(error.fields.name);
        return;
      }
      fromError(error);
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setLeagueError(undefined);
    const resolvedLeague =
      league === NEW_LEAGUE ? leagueName.trim() || `${firstName}'s league` : '';
    if (league === NEW_LEAGUE) {
      const check = createOrganizationRequestSchema.safeParse({ name: resolvedLeague });
      if (!check.success) {
        setLeagueError(check.error.issues[0]?.message);
        return;
      }
    }
    const parsed = validate(createAuctionRequestSchema, {
      name: auctionName,
      ...(presetId ? { presetId } : {}),
    });
    if (parsed) create.mutate({ league, leagueName: resolvedLeague, name: parsed.name });
  }

  if (organizations.isPending || catalogue.isPending) {
    return (
      <p className="flex items-center gap-3 text-mist">
        <Spinner /> Loading…
      </p>
    );
  }
  if (organizations.isError || catalogue.isError) {
    return <Notice tone="danger">Could not load this page. Refresh to try again.</Notice>;
  }

  const options = [
    ...presets.map((item) => ({
      id: item.id,
      title: item.name,
      meta: `${item.franchiseCount} teams · ${item.playerCount} players`,
      body: item.featured?.tagline ?? item.description,
      crests: item.crests.slice(0, 4),
      accent: item.featured?.accent ?? null,
      logoUrl: item.logoUrl,
    })),
  ];
  // With nothing ready-made installed, an empty auction is the only way to begin
  if (options.length === 0) {
    options.push({
      id: '',
      title: 'Start from scratch',
      meta: 'Blank',
      body: 'Default rules. Add your own teams, import your own players.',
      crests: [],
      accent: null,
      logoUrl: null,
    });
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-small font-semibold text-haze transition-colors hover:text-chalk"
        >
          <ArrowLeft className="size-4" aria-hidden /> All auctions
        </Link>
        <h1 className="shout mt-5 text-[clamp(2rem,6vw,3.5rem)] leading-[0.95]">
          Create your auction
        </h1>
        <p className="mt-4 max-w-xl text-lead text-mist">
          Pick a starting point, name it, and you are in the setup room in a moment.
        </p>
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-10">
        <fieldset>
          <legend className="tag text-mist">1 · Start from</legend>
          <div className="stagger mt-4 grid gap-3 sm:grid-cols-2">
            {options.map((option) => {
              const selected = (presetId ?? '') === option.id;
              return (
                <label
                  key={option.id || 'blank'}
                  className={cn(
                    'spotlight relative flex cursor-pointer flex-col gap-2 rounded-card p-5 transition-[box-shadow,background-color] duration-200 ease-snap',
                    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-lime',
                    selected
                      ? 'bg-lime/10 shadow-[inset_0_0_0_2px_var(--color-lime)]'
                      : 'bg-pit shadow-[inset_0_0_0_1px_var(--color-rail-strong)] hover:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)]',
                  )}
                >
                  <input
                    type="radio"
                    name="preset"
                    checked={selected}
                    onChange={() => {
                      setPresetId(option.id || null);
                      setName(null);
                    }}
                    className="sr-only"
                  />
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <CompetitionLogo
                        src={option.logoUrl}
                        name={option.title}
                        className="size-9"
                      />
                      <span className="shout text-body">{option.title}</span>
                    </span>
                    <span
                      className={cn(
                        'flex size-6 items-center justify-center rounded-full transition-[transform,background-color] duration-200 ease-spring',
                        selected
                          ? 'scale-100 bg-lime text-lime-ink'
                          : 'scale-75 bg-stand text-transparent',
                      )}
                    >
                      <Check className="size-4" aria-hidden />
                    </span>
                  </span>
                  <span className="tag" style={{ color: option.accent ?? 'var(--color-pink)' }}>
                    {option.meta}
                  </span>
                  <span className="text-small text-haze">{option.body}</span>
                  {option.crests.length > 0 && (
                    <span className="mt-1 flex -space-x-2">
                      {option.crests.map((team) => (
                        <Crest
                          key={team.code}
                          franchise={team}
                          className="size-8 ring-2 ring-pit"
                        />
                      ))}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>

        <section className="flex flex-col gap-5">
          <h2 className="tag text-mist">2 · Name it</h2>
          <TextField
            label="Auction name"
            value={auctionName}
            onChange={(event) => setName(event.target.value)}
            placeholder="Season 2026 auction"
            error={fields.name}
          />
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="tag text-mist">3 · Where it lives</h2>
          {leagues.length > 0 && (
            <SelectField
              label="League"
              value={league}
              onChange={(event) => setLeagueId(event.target.value)}
              hint="The group of people who will run and bid in this auction."
            >
              {leagues.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
              <option value={NEW_LEAGUE}>Create a new league…</option>
            </SelectField>
          )}
          {league === NEW_LEAGUE && (
            <TextField
              label="New league name"
              value={leagueName}
              onChange={(event) => setLeagueName(event.target.value)}
              placeholder={`${firstName}'s league`}
              hint="You can rename it later and invite people once the auction exists."
              error={leagueError}
            />
          )}
        </section>

        {formError && <Notice tone="danger">{formError}</Notice>}
        <Button
          type="submit"
          size="lg"
          loading={create.isPending}
          icon={<Plus className="size-5" aria-hidden />}
          className="sm:self-start"
        >
          Create auction
        </Button>
      </form>
    </div>
  );
}
