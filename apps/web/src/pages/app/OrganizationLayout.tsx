import { can } from '@hammerxi/shared';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { Notice } from '../../components/ui/Notice';
import { Paddle } from '../../components/ui/Paddle';
import { Spinner } from '../../components/ui/Spinner';
import { ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useTitle } from '../../lib/useTitle';
import { useOrganization } from './organization';

export function OrganizationLayout() {
  const { orgId = '' } = useParams();
  const organization = useOrganization(orgId);
  useTitle(organization.data?.name ?? 'Organisation');

  if (organization.isPending) {
    return (
      <p className="flex items-center gap-3 text-seam">
        <Spinner /> Loading…
      </p>
    );
  }
  if (organization.isError) {
    const missing = organization.error instanceof ApiError && organization.error.status === 404;
    return (
      <div className="flex max-w-lg flex-col gap-4">
        <Notice tone="danger">
          {missing
            ? 'This organisation does not exist, or you are not a member of it.'
            : 'Could not load this organisation.'}
        </Notice>
        <Link to="/" className="text-small text-brass underline-offset-4 hover:underline">
          Back to your organisations
        </Link>
      </div>
    );
  }

  const org = organization.data;
  const tabs = [
    { to: '', label: 'Members', end: true },
    ...(can(org.role, 'audit:read') ? [{ to: 'activity', label: 'Activity', end: false }] : []),
    { to: 'settings', label: 'Settings', end: false },
  ];

  return (
    <div>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow truncate">Organisation · {org.slug}</p>
          <h1 className="mt-2 font-display text-h1 font-semibold tracking-[-0.015em] sm:text-[2.25rem] sm:leading-[2.625rem]">
            {org.name}
          </h1>
        </div>
        <div className="flex items-center gap-3 text-small text-dusk">
          <span className="tabular">
            {org.memberCount} {org.memberCount === 1 ? 'member' : 'members'}
          </span>
          <span aria-hidden className="h-4 w-px bg-rule-strong" />
          <span className="flex items-center gap-2">
            You are <Paddle role={org.role} />
          </span>
        </div>
      </header>

      <nav
        aria-label="Organisation"
        className="mt-8 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-rule [scrollbar-width:none]"
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-3 pt-1 pb-3 text-body font-medium whitespace-nowrap transition-colors duration-150',
                isActive
                  ? 'border-brass text-chalk'
                  : 'border-transparent text-dusk hover:text-chalk',
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-10">
        <Outlet context={org} />
      </div>
    </div>
  );
}
