import { PASSWORD_MIN_LENGTH, passwordSchema } from '@hammerxi/shared';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useFragmentToken } from '../../lib/auth';
import { useTitle } from '../../lib/useTitle';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((value) => value.password === value.confirm, {
    path: ['confirm'],
    message: 'The passwords do not match',
  });

export function ResetPasswordPage() {
  useTitle('Choose a new password');
  const navigate = useNavigate();
  const token = useFragmentToken();
  const { fields, formError, validate, fromError } = useFieldErrors();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = validate(schema, {
      password: form.get('password'),
      confirm: form.get('confirm'),
    });
    if (!input || !token) return;
    setPending(true);
    try {
      await api('POST', '/api/auth/reset-password', { token, password: input.password });
      void navigate('/sign-in?reset=1', { replace: true });
    } catch (error) {
      fromError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      intro="Every device signed in to your account will be signed out."
    >
      {!token ? (
        <div className="flex flex-col gap-4">
          <Notice tone="danger">This link is incomplete. Request a new one.</Notice>
          <Link
            to="/forgot-password"
            className="text-small text-brass underline-offset-4 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
          {formError && <Notice tone="danger">{formError}</Notice>}
          <TextField
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            error={fields.password}
            autoFocus
          />
          <TextField
            label="Confirm new password"
            name="confirm"
            type="password"
            autoComplete="new-password"
            error={fields.confirm}
          />
          <Button type="submit" loading={pending} className="w-full">
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
