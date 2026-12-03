import type { CurrentUser } from '@hammerxi/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, ChevronsUpDown, LogOut, MailWarning, Plus, UserRound } from 'lucide-react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate, useParams } from 'react-router';
import { auth, endGuestSession } from '../../lib/neon';
import { useOrganizations } from '../../lib/organizations';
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
  const section = useLocation().pathname.split('/').slice(0, 3).join('/');
  const queryClient = useQueryClient();
  const organizations = useOrganizations();
  const current = organizations.data?.find((organization) => organization.id === orgId);

  const signOut = async () => {
    endGuestSession();
    if (!user.guest) await auth.signOut().catch(() => undefined);
    queryClient.clear();
    void navigate('/', { replace: true });
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2 focus:font-bold focus:text-lime-ink"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5 print:hidden">
        <div className="glass mx-auto flex h-16 max-w-6xl items-center gap-2 rounded-full pr-2 pl-5 sm:gap-3">
          <Link to="/" className="text-small sm:text-body" aria-label="HammerXI home">
            <Wordmark />
          </Link>

          <Menu>
            <MenuTrigger className="ml-1 flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-small font-semibold text-mist hover:bg-stand hover:text-chalk data-[state=open]:bg-stand data-[state=open]:text-chalk sm:ml-3 sm:text-body">
              <span className="truncate">{current?.name ?? 'Leagues'}</span>
              <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-haze" />
            </MenuTrigger>
            <MenuContent align="start">
              <MenuLabel>Your leagues</MenuLabel>
              {organizations.data?.map((organization) => (
                <MenuItem
                  key={organization.id}
                  onSelect={() => void navigate(`/orgs/${organization.id}`)}
                >
                  <span className="min-w-0 flex-1 truncate">{organization.name}</span>
                  <Paddle role={organization.role} className="h-6 px-2" />
                </MenuItem>
              ))}
              {organizations.data?.length === 0 && (
                <p className="px-3 py-2 text-small text-haze">None yet</p>
              )}
              <MenuSeparator />
              <MenuItem onSelect={() => void navigate('/?create=1')}>
                <Plus aria-hidden className="size-4" /> New league
              </MenuItem>
            </MenuContent>
          </Menu>

          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/auctions/new"
              className="sheen shout inline-flex h-11 items-center gap-2 rounded-full bg-lime px-4 text-small text-lime-ink shadow-[0_4px_0_var(--color-lime-deep)] transition-[transform,box-shadow,background-color] duration-150 ease-snap hover:bg-lime-bright active:translate-y-[3px] active:shadow-[0_1px_0_var(--color-lime-deep)] sm:px-5"
            >
              <Plus aria-hidden className="size-4" />
              <span className="max-sm:sr-only">Create auction</span>
            </Link>
            {!user.emailVerified && !user.guest && (
              <Link
                to={`/verify-email?email=${encodeURIComponent(user.email)}&optional=1`}
                className="tag hidden h-9 items-center gap-1.5 rounded-full bg-pink px-3 font-bold text-pink-ink sm:inline-flex"
              >
                <MailWarning aria-hidden className="size-3.5" /> Verify email
              </Link>
            )}
            <Menu>
              <MenuTrigger
                aria-label={`Account menu for ${user.displayName}`}
                className="shout flex size-11 items-center justify-center rounded-full bg-lime text-small text-lime-ink transition-transform duration-150 ease-spring hover:scale-105 data-[state=open]:scale-95"
              >
                {initials(user.displayName)}
              </MenuTrigger>
              <MenuContent>
                <div className="px-3 py-2.5">
                  <p className="truncate font-bold text-chalk">{user.displayName}</p>
                  <p className="truncate text-small text-haze">
                    {user.guest ? 'Guest for today, nothing is emailed' : user.email}
                  </p>
                </div>
                <MenuSeparator />
                {user.guest && (
                  <MenuItem
                    onSelect={() => {
                      endGuestSession();
                      queryClient.clear();
                      void navigate('/sign-up');
                    }}
                  >
                    <UserRound aria-hidden className="size-4" /> Create an account
                  </MenuItem>
                )}
                <MenuItem onSelect={() => void navigate('/account')}>
                  <UserRound aria-hidden className="size-4" /> Account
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
      </header>

      <ScrollRestoration />
      <main id="main" className="mx-auto max-w-6xl px-5 pt-12 pb-24 sm:px-8">
        {/* Keyed by section, so moving between leagues animates but switching a league's tabs does not */}
        <div key={section} className="animate-[rise_380ms_var(--ease-snap)]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
