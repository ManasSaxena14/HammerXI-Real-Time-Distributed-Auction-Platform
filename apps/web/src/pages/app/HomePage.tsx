import { createOrganizationRequestSchema, type OrganizationDetail } from '@hammerxi/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Plus } from 'lucide-react';
import { type FormEvent, lazy, Suspense, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Headline, Word } from '../../components/motion/Headline';
import { Tilt } from '../../components/motion/Tilt';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { Paddle } from '../../components/ui/Paddle';
import { Spinner } from '../../components/ui/Spinner';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useCurrentUser } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { lotNumber, timeAgo } from '../../lib/format';
import { useOrganizations } from '../../lib/organizations';
import { keys } from '../../lib/query';
import { useTitle } from '../../lib/useTitle';

const StadiumBall = lazy(() => import('../../components/motion/StadiumBall'));

// Cards cycle through three looks so a grid of leagues never reads as one repeated tile
const finishes = [
  'bg-lime text-lime-ink [--muted:rgb(13_18_0/0.62)]',
  'bg-pink text-pink-ink [--muted:rgb(31_0_17/0.6)]',
  'glass text-chalk [--muted:var(--color-haze)]',
];

function CreateLeague({ autoFocus }: { autoFocus: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  const create = useMutation({
    mutationFn: async (name: string) =>
      (await api<{ organization: OrganizationDetail }>('POST', '/api/orgs', { name })).organization,
    // Leave first: refreshing the list re-renders this page and would swallow the navigation
    onSuccess: async (organization) => {
      await navigate(`/orgs/${organization.id}`);
      void queryClient.invalidateQueries({ queryKey: keys.organizations });
    },
    onError: fromError,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = validate(createOrganizationRequestSchema, {
      name: new FormData(event.currentTarget).get('name'),
    });
    if (parsed) create.mutate(parsed.name);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {formError && <Notice tone="danger">{formError}</Notice>}
      <TextField
        ref={input}
        label="League name"
        name="name"
        placeholder="Koramangala Premier League"
        hint="Your league, club or office tournament. Rename it any time."
        error={fields.name}
      />
      <Button
        type="submit"
        size="lg"
        loading={create.isPending}
        icon={<Plus aria-hidden className="size-5" />}
      >
        Create league
      </Button>
    </form>
  );
}

export function HomePage() {
  useTitle('Your leagues');
  const { data: user } = useCurrentUser();
  const organizations = useOrganizations();
  const [params] = useSearchParams();
  const firstName = user?.displayName.split(' ')[0] ?? 'there';

  if (organizations.isPending) {
    return (
      <p className="flex items-center gap-3 text-mist">
        <Spinner /> Loading your leagues…
      </p>
    );
  }
  if (organizations.isError)
    return <Notice tone="danger">Could not load your leagues. Refresh to try again.</Notice>;

  const list = organizations.data;
  const empty = list.length === 0;

  return (
    <div className="flex flex-col gap-14">
      <header className="relative">
        <div className="pointer-events-none absolute -top-10 right-0 size-40 sm:size-56 lg:-top-16 lg:size-72">
          <Suspense fallback={null}>
            <StadiumBall />
          </Suspense>
        </div>
        <p className="tag text-pink">Hey {firstName}</p>
        <Headline className="relative z-10 mt-4 max-w-3xl text-[clamp(2.5rem,7vw,5.5rem)] leading-[0.9] sm:max-lg:pr-52">
          {empty ? (
            <>
              <Word>Start</Word> <Word>your</Word> <Word className="text-lime">league.</Word>
            </>
          ) : (
            <>
              <Word>Your</Word> <Word className="text-lime">leagues.</Word>
            </>
          )}
        </Headline>
        <p className="relative mt-5 max-w-xl text-lead text-mist">
          {empty
            ? 'A league is the group that runs auctions together. Create one, then invite organisers, auctioneers and team owners.'
            : 'Jump back into a room, or spin up a new league for the next auction.'}
        </p>
      </header>

      <section aria-label="Leagues" className="stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((organization, index) => (
          <Tilt key={organization.id}>
            <Link
              to={`/orgs/${organization.id}`}
              className={cn(
                'spotlight group relative flex min-h-56 flex-col justify-between overflow-hidden rounded-card p-6 transition-transform duration-200 ease-snap active:scale-[0.98]',
                finishes[index % finishes.length],
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="shout text-mega leading-none opacity-25 tabular">
                  {lotNumber(index)}
                </span>
                <span className="flex size-11 items-center justify-center rounded-full bg-void/15 transition-transform duration-200 ease-spring group-hover:rotate-45">
                  <ArrowUpRight aria-hidden className="size-5" />
                </span>
              </div>
              <div>
                <h2 className="shout text-h3 break-words">{organization.name}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-small text-[var(--muted)]">
                  <Paddle role={organization.role} inverse={index % finishes.length !== 2} />
                  <span>Created {timeAgo(organization.createdAt)}</span>
                </div>
              </div>
            </Link>
          </Tilt>
        ))}

        <div
          className={cn(
            'glass spotlight relative rounded-card p-6',
            empty && 'sm:col-span-2 lg:col-span-2',
          )}
        >
          <h2 className="shout text-h3">{empty ? 'Create your first league' : 'New league'}</h2>
          <div className="mt-5">
            <CreateLeague autoFocus={params.has('create')} />
          </div>
        </div>
      </section>
    </div>
  );
}
