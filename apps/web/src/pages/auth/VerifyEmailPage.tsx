import type { CurrentUser } from '@hammerxi/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Notice } from '../../components/ui/Notice';
import { Spinner } from '../../components/ui/Spinner';
import { api, ApiError } from '../../lib/api';
import { useFragmentToken } from '../../lib/auth';
import { keys } from '../../lib/query';
import { useTitle } from '../../lib/useTitle';

export function VerifyEmailPage() {
  useTitle('Confirming email');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = useFragmentToken();
  const [error, setError] = useState<string | null>(
    token ? null : 'This link is incomplete. Open the newest email we sent you.',
  );
  const started = useRef(false);

  useEffect(() => {
    // Strict mode runs effects twice in development; the token works only once
    if (started.current || !token) return;
    started.current = true;
    api<{ user: CurrentUser }>('POST', '/api/auth/verify-email', { token })
      .then(({ user }) => {
        queryClient.setQueryData(keys.me, user);
        void navigate('/', { replace: true });
      })
      .catch((caught: unknown) =>
        setError(caught instanceof ApiError ? caught.message : 'Could not confirm your email.'),
      );
  }, [navigate, queryClient, token]);

  return (
    <AuthLayout title={error ? 'Link not valid' : 'Confirming your email'}>
      {error ? (
        <div className="flex flex-col gap-4">
          <Notice tone="danger">{error}</Notice>
          <Link to="/sign-in" className="text-small text-brass underline-offset-4 hover:underline">
            Go to sign in
          </Link>
        </div>
      ) : (
        <p className="flex items-center gap-3 text-seam">
          <Spinner /> One moment…
        </p>
      )}
    </AuthLayout>
  );
}
