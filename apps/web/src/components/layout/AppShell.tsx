import type { CurrentUser } from '@hammerxi/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, ChevronsUpDown, LogOut, Plus, UserRound } from 'lucide-react';
import { Link, Outlet, useNavigate, useParams } from 'react-router';
import { api } from '../../lib/api';
import { useOrganizations } from '../../lib/organizations';
import { Crease } from '../ui/Crease';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '../ui/Menu';
import { Paddle } from '../ui/Paddle';
import { Wordmark } from '../ui/Wordmark';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

export function AppShell({ user }: { user: CurrentUser }) {
  const { orgId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const organizations = useOrganizations();
  const current = organizations.data?.find((organization) => organization.id === orgId);

  const signOut = async () => {
    await api('POST', '/api/auth/logout').catch(() => undefined);
    queryClient.clear();
    void navigate('/sign-in', { replace: true });
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-brass focus:px-3 focus:py-2 focus:text-brass-ink"
      >
        Skip to content
      </a>
      <header className="bg-night">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="text-h3" aria-label="HammerXI home">
            <Wordmark />
          </Link>
          <span aria-hidden className="h-5 w-px bg-rule-strong" />

          <Menu>
            <MenuTrigger className="flex h-9 min-w-0 items-center gap-2 rounded-control px-2 text-body text-seam hover:bg-pitch hover:text-chalk data-[state=open]:bg-pitch">
              <span className="truncate">{current?.name ?? 'Organisations'}</span>
              <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-dusk" />
            </MenuTrigger>
            <MenuContent align="start">
              <MenuLabel>Your organisations</MenuLabel>
              {organizations.data?.map((organization) => (
                <MenuItem
                  key={organization.id}
                  onSelect={() => void navigate(`/orgs/${organization.id}`)}
                >
                  <span className="min-w-0 flex-1 truncate">{organization.name}</span>
                  <Paddle role={organization.role} className="h-5" />
                </MenuItem>
              ))}
              {organizations.data?.length === 0 && (
                <p className="px-2.5 py-2 text-small text-dusk">None yet</p>
              )}
              <MenuSeparator />
              <MenuItem onSelect={() => void navigate('/?create=1')}>
                <Plus aria-hidden className="size-4" /> New organisation
              </MenuItem>
            </MenuContent>
          </Menu>

          <div className="ml-auto">
            <Menu>
              <MenuTrigger
                aria-label={`Account menu for ${user.displayName}`}
                className="flex size-9 items-center justify-center rounded-full bg-pitch font-mono text-caption text-chalk shadow-[inset_0_0_0_1px_var(--color-rule-strong)] hover:bg-crease"
              >
                {initials(user.displayName)}
              </MenuTrigger>
              <MenuContent>
                <div className="px-2.5 py-2">
                  <p className="truncate text-body font-semibold text-chalk">{user.displayName}</p>
                  <p className="truncate text-small text-dusk">{user.email}</p>
                </div>
                <MenuSeparator />
                <MenuItem onSelect={() => void navigate('/account')}>
                  <UserRound aria-hidden className="size-4" /> Account and devices
                </MenuItem>
                <MenuItem onSelect={() => void navigate('/status')}>
                  <Activity aria-hidden className="size-4" /> System status
                </MenuItem>
                <MenuSeparator />
                <MenuItem onSelect={() => void signOut()}>
                  <LogOut aria-hidden className="size-4" /> Sign out
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>
        <Crease />
      </header>

      <main id="main" className="mx-auto max-w-5xl px-4 pt-10 pb-24 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
