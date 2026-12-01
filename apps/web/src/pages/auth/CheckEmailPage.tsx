import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { Notice } from '../../components/ui/Notice';
import { api, ApiError } from '../../lib/api';
import { useTitle } from '../../lib/useTitle';

export function CheckEmailPage() {
  useTitle('Check your email');
  const [params] = useSearchParams();
  const email = params.get('email');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function resend() {
    if (!email) return;
    setState('sending');
    try {
      await api('POST', '/api/auth/resend-verification', { email });
      setState('sent');
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : 'Could not resend the link.');
      setState('error');
    }
  }

  return (
    <AuthLayout
      title="Check your email"
      intro={
        <>
          We sent a confirmation link to{' '}
          <span className="font-medium text-chalk">{email ?? 'your inbox'}</span>. Open it on this
          device to finish signing up. It expires in 24 hours.
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {state === 'sent' && <Notice tone="success">A new link is on its way.</Notice>}
        {state === 'error' && <Notice tone="danger">{message}</Notice>}
        {email && (
          <Button
            variant="secondary"
            loading={state === 'sending'}
            onClick={() => void resend()}
            className="w-full"
          >
            Resend the link
          </Button>
        )}
        <Link
          to="/sign-in"
          className="text-small text-seam underline-offset-4 hover:text-chalk hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
