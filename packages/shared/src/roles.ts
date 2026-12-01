// Highest authority first
export const roles = ['owner', 'organiser', 'auctioneer', 'team_owner', 'viewer'] as const;
export type Role = (typeof roles)[number];

export const invitableRoles = ['organiser', 'auctioneer', 'team_owner', 'viewer'] as const;
export type InvitableRole = (typeof invitableRoles)[number];

export const roleLabels: Record<Role, string> = {
  owner: 'Owner',
  organiser: 'Organiser',
  auctioneer: 'Auctioneer',
  team_owner: 'Team owner',
  viewer: 'Viewer',
};

const rank: Record<Role, number> = {
  owner: 5,
  organiser: 4,
  auctioneer: 3,
  team_owner: 2,
  viewer: 1,
};

const permissionRoles = {
  'org:update': ['owner', 'organiser'],
  'org:delete': ['owner'],
  'org:transfer': ['owner'],
  'members:read': roles,
  'members:manage': ['owner', 'organiser'],
  'invitations:manage': ['owner', 'organiser'],
  'audit:read': ['owner', 'organiser'],
  'auctions:read': roles,
  'auctions:manage': ['owner', 'organiser'],
  'auctions:run': ['owner', 'organiser', 'auctioneer'],
  'auctions:bid': ['team_owner'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof permissionRoles;

export function can(role: Role, permission: Permission): boolean {
  return (permissionRoles[permission] as readonly Role[]).includes(role);
}

// A manager may only act on members ranked below them, and only grant roles below their own.
// Ownership moves through an explicit transfer, never a role change.
export function canAssignRole(actor: Role, currentRole: Role | null, nextRole: Role): boolean {
  if (!can(actor, 'members:manage') || nextRole === 'owner') return false;
  if (currentRole === 'owner') return false;
  const outranks = (role: Role) => rank[actor] > rank[role];
  return outranks(nextRole) && (currentRole === null || outranks(currentRole));
}

export function canRemoveMember(actor: Role, target: Role): boolean {
  return can(actor, 'members:manage') && target !== 'owner' && rank[actor] > rank[target];
}
