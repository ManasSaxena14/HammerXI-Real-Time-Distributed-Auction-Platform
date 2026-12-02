import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

export const keys = {
  me: ['me'] as const,
  organizations: ['orgs'] as const,
  organization: (id: string) => ['orgs', id] as const,
  members: (id: string) => ['orgs', id, 'members'] as const,
  invitations: (id: string) => ['orgs', id, 'invitations'] as const,
  activity: (id: string) => ['orgs', id, 'activity'] as const,
  auctions: (orgId: string) => ['orgs', orgId, 'auctions'] as const,
  auction: (orgId: string, auctionId: string) => ['orgs', orgId, 'auctions', auctionId] as const,
  players: (orgId: string, auctionId: string) =>
    ['orgs', orgId, 'auctions', auctionId, 'players'] as const,
  catalogue: ['auction-presets'] as const,
  presets: (orgId: string) => ['orgs', orgId, 'auction-presets'] as const,
};
