import { emailOnlyRequestSchema } from '@hammerxi/shared';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useFieldErrors } from '../../components/ui/useForm';
import { api } from '../../lib/api';
import { useTitle } from '../../lib/useTitle';

export function ForgotPasswordPage() {
  useTitle('Reset password');
  const { fields, formError, validate, fromError } = useFieldErrors();
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = validate(emailOnlyRequestSchema, {
      email: new FormData(event.currentTarget).get('email'),
    });
    if (!input) return;
    setPending(true);
    try {
      await api('POST', '/api/auth/forgot-password', input);
      setSentTo(input.email);
    } catch (error) {
      fromError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Reset your password" intro="We will email you a link to choose a new one.">
      {sentTo ? (
        <Notice tone="success">
          If <span className="font-medium">{sentTo}</span> has a HammerXI account, a reset link is
          on its way. It expires in 30 minutes.
        </Notice>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
          {formError && <Notice tone="danger">{formError}</Notice>}
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            error={fields.email}
            autoFocus
          />
          <Button type="submit" loading={pending} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
      <Link
        to="/sign-in"
        className="mt-8 block text-small text-seam underline-offset-4 hover:text-chalk hover:underline"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
