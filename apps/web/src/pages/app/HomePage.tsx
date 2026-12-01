import { createOrganizationRequestSchema, type OrganizationDetail } from '@hammerxi/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { type FormEvent, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { Paddle } from '../../components/ui/Paddle';
import { Spinner } from '../../components/ui/Spinner';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useCurrentUser } from '../../lib/auth';
import { lotNumber, timeAgo } from '../../lib/format';
import { useOrganizations } from '../../lib/organizations';
import { keys } from '../../lib/query';
import { useTitle } from '../../lib/useTitle';

function CreateOrganization({ autoFocus }: { autoFocus: boolean }) {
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
    onSuccess: (organization) => {
      void queryClient.invalidateQueries({ queryKey: keys.organizations });
      void navigate(`/orgs/${organization.id}`);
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
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {formError && <Notice tone="danger">{formError}</Notice>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <TextField
            ref={input}
            label="Organisation name"
            name="name"
            placeholder="Koramangala Premier League"
            hint="Your league, club or company. You can rename it later."
            error={fields.name}
          />
        </div>
        <Button type="submit" loading={create.isPending} className="sm:mt-[26px]">
          Create organisation
        </Button>
      </div>
    </form>
  );
}

export function HomePage() {
  useTitle('Organisations');
  const { data: user } = useCurrentUser();
  const organizations = useOrganizations();
  const [params] = useSearchParams();
  const firstName = user?.displayName.split(' ')[0];

  if (organizations.isPending) {
    return (
      <p className="flex items-center gap-3 text-seam">
        <Spinner /> Loading organisations…
      </p>
    );
  }
  if (organizations.isError) {
    return <Notice tone="danger">Could not load your organisations. Refresh to try again.</Notice>;
  }

  const list = organizations.data;
  return (
    <div className="flex flex-col gap-14">
      <header>
        <p className="eyebrow">Signed in as {user?.email}</p>
        <h1 className="mt-3 font-display text-h1 font-semibold tracking-[-0.015em] sm:text-display sm:tracking-[-0.02em]">
          {list.length === 0 ? `Welcome, ${firstName}.` : 'Your organisations'}
        </h1>
        {list.length === 0 && (
          <p className="mt-3 max-w-xl text-lead text-seam">
            An organisation is the league or club that runs auctions. Create one to invite
            organisers, auctioneers and team owners, or open an invitation someone sent you.
          </p>
        )}
      </header>

      {list.length > 0 && (
        <section aria-labelledby="register-heading">
          <h2 id="register-heading" className="sr-only">
            Organisations
          </h2>
          <ol className="border-t border-rule">
            {list.map((organization, index) => (
              <li key={organization.id}>
                <Link
                  to={`/orgs/${organization.id}`}
                  className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-rule py-4 transition-colors duration-150 hover:bg-turf sm:grid-cols-[3rem_minmax(0,1fr)_10rem_8.5rem] sm:px-2"
                >
                  <span className="font-mono text-small text-fog tabular group-hover:text-brass">
                    {lotNumber(index)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-lead font-semibold text-chalk">
                      {organization.name}
                    </span>
                    <span className="block truncate font-mono text-caption text-dusk">
                      {organization.slug}
                    </span>
                  </span>
                  <span className="hidden text-small text-dusk sm:block">
                    Created {timeAgo(organization.createdAt)}
                  </span>
                  <span className="flex items-center justify-end gap-3">
                    <Paddle role={organization.role} />
                    <ArrowUpRight
                      aria-hidden
                      className="size-4 text-fog transition-colors group-hover:text-chalk"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="create-heading" className="max-w-2xl">
        <h2 id="create-heading" className="text-h3 font-semibold">
          {list.length === 0 ? 'Create your first organisation' : 'New organisation'}
        </h2>
        <div className="mt-4">
          <CreateOrganization autoFocus={params.has('create')} />
        </div>
      </section>
    </div>
  );
}
