import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { onSessionEnded } from '../../lib/api';
import { useCurrentUser } from '../../lib/auth';
import { authConfigured } from '../../lib/neon';
import { keys } from '../../lib/query';
import { safeNext } from '../../lib/redirect';
import { Spinner } from '../ui/Spinner';
import { AppShell } from './AppShell';
import { NeonSetup } from './NeonSetup';

function FullPageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-lime">
      <Spinner label="Loading" />
    </div>
  );
}

// Signed-in pages that fill the screen on their own, such as the projector view
export function RequireUser({ bare = false }: { bare?: boolean } = {}) {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // A session ended elsewhere (signed out on another device, expired) lands here
  useEffect(
    () =>
      onSessionEnded(() => {
        queryClient.setQueryData(keys.me, null);
        void navigate('/sign-in?expired=1', { replace: true });
      }),
    [navigate, queryClient],
  );

  if (!authConfigured) return <NeonSetup />;
  if (isPending) return <FullPageLoader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  return bare ? <Outlet /> : <AppShell user={user} />;
}

export function GuestOnly() {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();
  if (!authConfigured) return <NeonSetup />;
  if (isPending) return <FullPageLoader />;
  if (user)
    return <Navigate to={safeNext(new URLSearchParams(location.search).get('next'))} replace />;
  return <Outlet />;
}
