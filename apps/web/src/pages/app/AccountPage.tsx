import {
  changePasswordRequestSchema,
  type CurrentUser,
  PASSWORD_MIN_LENGTH,
  type SessionSummary,
  updateProfileRequestSchema,
} from '@hammerxi/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/toast-context';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useCurrentUser } from '../../lib/auth';
import { describeDevice, formatDate, timeAgo } from '../../lib/format';
import { keys } from '../../lib/query';
import { useTitle } from '../../lib/useTitle';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-4 border-b border-rule py-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10">
      <div>
        <h2 className="text-h3 font-semibold">{title}</h2>
        <p className="mt-1 text-small text-dusk">{description}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

function Profile({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const save = useMutation({
    mutationFn: async (displayName: string) =>
      (await api<{ user: CurrentUser }>('PATCH', '/api/me', { displayName })).user,
    onSuccess: (updated) => {
      queryClient.setQueryData(keys.me, updated);
      notify('Name updated');
    },
    onError: fromError,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = validate(updateProfileRequestSchema, {
      displayName: new FormData(event.currentTarget).get('displayName'),
    });
    if (input) save.mutate(input.displayName);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {formError && <Notice tone="danger">{formError}</Notice>}
      <TextField
        label="Name"
        name="displayName"
        defaultValue={user.displayName}
        autoComplete="name"
        error={fields.displayName}
      />
      <TextField
        label="Email"
        value={user.email}
        disabled
        readOnly
        hint="Your sign-in address cannot be changed yet."
      />
      <Button type="submit" variant="secondary" loading={save.isPending} className="w-fit">
        Save name
      </Button>
    </form>
  );
}

function Password({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const change = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api('POST', '/api/me/password', input),
    onSuccess: () => {
      notify('Password changed. Other devices were signed out.');
      void queryClient.invalidateQueries({ queryKey: keys.sessions });
    },
    onError: fromError,
  });

  if (!user.hasPassword) {
    return (
      <p className="text-body text-seam">
        You sign in with Google. To add a password,{' '}
        <Link to="/forgot-password" className="text-brass underline-offset-4 hover:underline">
          request a reset link
        </Link>{' '}
        after signing out.
      </p>
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = validate(changePasswordRequestSchema, {
      currentPassword: data.get('currentPassword'),
      newPassword: data.get('newPassword'),
    });
    if (input) change.mutate(input, { onSuccess: () => form.reset() });
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {formError && <Notice tone="danger">{formError}</Notice>}
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={fields.currentPassword}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={fields.newPassword}
      />
      <Button type="submit" variant="secondary" loading={change.isPending} className="w-fit">
        Change password
      </Button>
    </form>
  );
}

function Devices() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const sessions = useQuery({
    queryKey: keys.sessions,
    queryFn: async () =>
      (await api<{ sessions: SessionSummary[] }>('GET', '/api/me/sessions')).sessions,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: keys.sessions });
  const revoke = useMutation({
    mutationFn: (id: string) => api('DELETE', `/api/me/sessions/${id}`),
    onSuccess: () => {
      notify('Device signed out');
      refresh();
    },
  });
  const revokeOthers = useMutation({
    mutationFn: () => api<{ revoked: number }>('DELETE', '/api/me/sessions'),
    onSuccess: ({ revoked }) => {
      notify(revoked === 1 ? 'Signed out 1 other device' : `Signed out ${revoked} other devices`);
      refresh();
    },
  });

  if (sessions.isPending) {
    return (
      <p className="flex items-center gap-3 text-seam">
        <Spinner /> Loading devices…
      </p>
    );
  }
  if (sessions.isError) return <Notice tone="danger">Could not load your devices.</Notice>;

  const others = sessions.data.filter((session) => !session.current).length;
  return (
    <div>
      <ul className="border-t border-rule">
        {sessions.data.map((session) => (
          <li
            key={session.id}
            className="flex items-center justify-between gap-4 border-b border-rule py-3"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-semibold text-chalk">
                {describeDevice(session.userAgent)}
                {session.current && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-caption font-normal tracking-[0.06em] text-live uppercase">
                    <span aria-hidden className="size-1.5 rounded-full bg-live" /> This device
                  </span>
                )}
              </p>
              <p
                className="truncate text-small text-dusk tabular"
                title={`Signed in ${formatDate(session.createdAt)}`}
              >
                {session.ipAddress ?? 'Unknown address'} · active {timeAgo(session.lastUsedAt)}
              </p>
            </div>
            {!session.current && (
              <Button
                variant="ghost"
                size="sm"
                loading={revoke.isPending && revoke.variables === session.id}
                onClick={() => revoke.mutate(session.id)}
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others > 0 && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          loading={revokeOthers.isPending}
          onClick={() => revokeOthers.mutate()}
        >
          Sign out all other devices
        </Button>
      )}
    </div>
  );
}

export function AccountPage() {
  useTitle('Account');
  const { data: user } = useCurrentUser();
  if (!user) return null;
  return (
    <div className="max-w-4xl">
      <p className="eyebrow">Account</p>
      <h1 className="mt-2 font-display text-h1 font-semibold tracking-[-0.015em]">
        {user.displayName}
      </h1>
      <div className="mt-6">
        <Section title="Profile" description="How you appear to other members.">
          <Profile user={user} />
        </Section>
        <Section title="Password" description="Changing it signs out every other device.">
          <Password user={user} />
        </Section>
        <Section
          title="Devices"
          description="Where your account is signed in. Sign out anything you do not recognise."
        >
          <Devices />
        </Section>
      </div>
    </div>
  );
}
