import { loginRequestSchema, type CurrentUser } from '@hammerxi/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useFieldErrors } from '../../components/ui/useForm';
import { api, ApiError } from '../../lib/api';
import { keys } from '../../lib/query';
import { safeNext } from '../../lib/redirect';
import { useTitle } from '../../lib/useTitle';
import { GoogleButton } from './GoogleButton';

export function SignInPage() {
  useTitle('Sign in');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const [pending, setPending] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = validate(loginRequestSchema, {
      email: form.get('email'),
      password: form.get('password'),
    });
    if (!input) return;
    setPending(true);
    setUnverifiedEmail(null);
    try {
      const { user } = await api<{ user: CurrentUser }>('POST', '/api/auth/login', input);
      queryClient.setQueryData(keys.me, user);
      void navigate(safeNext(params.get('next')), { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'email_not_verified')
        setUnverifiedEmail(input.email);
      fromError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Sign in" intro="Welcome back to the room.">
      {params.get('error') === 'google' && (
        <Notice tone="danger" className="mb-6">
          Google sign-in did not complete. Please try again.
        </Notice>
      )}
      {params.get('expired') && (
        <Notice className="mb-6">Your session ended. Sign in again to continue.</Notice>
      )}
      {params.get('reset') && (
        <Notice tone="success" className="mb-6">
          Password updated. Sign in with your new password.
        </Notice>
      )}
      <GoogleButton />
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        {formError && (
          <Notice tone="danger">
            {formError}
            {unverifiedEmail && (
              <>
                {' '}
                <Link
                  className="text-brass underline-offset-4 hover:underline"
                  to={`/check-email?email=${encodeURIComponent(unverifiedEmail)}`}
                >
                  Resend the link
                </Link>
              </>
            )}
          </Notice>
        )}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          error={fields.email}
          autoFocus
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={fields.password}
        />
        <Button type="submit" loading={pending} className="mt-1 w-full">
          Sign in
        </Button>
      </form>
      <div className="mt-8 flex flex-col gap-2 text-small text-dusk">
        <Link
          to="/forgot-password"
          className="w-fit text-seam underline-offset-4 hover:text-chalk hover:underline"
        >
          Forgot your password?
        </Link>
        <p>
          New to HammerXI?{' '}
          <Link
            to={`/sign-up${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`}
            className="text-brass underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
