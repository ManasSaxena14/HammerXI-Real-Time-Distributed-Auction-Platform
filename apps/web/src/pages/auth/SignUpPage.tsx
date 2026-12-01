import { PASSWORD_MIN_LENGTH, registerRequestSchema } from '@hammerxi/shared';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useTitle } from '../../lib/useTitle';
import { GoogleButton } from './GoogleButton';

export function SignUpPage() {
  useTitle('Create account');
  const navigate = useNavigate();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = validate(registerRequestSchema, {
      displayName: form.get('displayName'),
      email: form.get('email'),
      password: form.get('password'),
    });
    if (!input) return;
    setPending(true);
    try {
      await api('POST', '/api/auth/register', input);
      void navigate(`/check-email?email=${encodeURIComponent(input.email)}`);
    } catch (error) {
      fromError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      intro="Run auctions for your league, or join one you were invited to."
    >
      <GoogleButton />
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        {formError && <Notice tone="danger">{formError}</Notice>}
        <TextField
          label="Your name"
          name="displayName"
          autoComplete="name"
          error={fields.displayName}
          autoFocus
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          error={fields.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short phrase works well.`}
          error={fields.password}
        />
        <Button type="submit" loading={pending} className="mt-1 w-full">
          Create account
        </Button>
      </form>
      <p className="mt-8 text-small text-dusk">
        Already have an account?{' '}
        <Link to="/sign-in" className="text-brass underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
