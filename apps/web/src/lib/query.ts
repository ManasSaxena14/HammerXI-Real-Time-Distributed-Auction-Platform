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
  providers: ['providers'] as const,
  sessions: ['me', 'sessions'] as const,
  organizations: ['orgs'] as const,
  organization: (id: string) => ['orgs', id] as const,
  members: (id: string) => ['orgs', id, 'members'] as const,
  invitations: (id: string) => ['orgs', id, 'invitations'] as const,
  activity: (id: string) => ['orgs', id, 'activity'] as const,
};
