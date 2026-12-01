import { describe, expect, it } from 'vitest';
import { can, canAssignRole, canRemoveMember, roles } from './roles.js';

describe('permissions', () => {
  it('lets every role read members', () => {
    for (const role of roles) expect(can(role, 'members:read')).toBe(true);
  });

  it('keeps management with owners and organisers', () => {
    expect(roles.filter((role) => can(role, 'members:manage'))).toEqual(['owner', 'organiser']);
  });

  it('reserves deletion and transfer for the owner', () => {
    expect(roles.filter((role) => can(role, 'org:delete'))).toEqual(['owner']);
    expect(roles.filter((role) => can(role, 'org:transfer'))).toEqual(['owner']);
  });
});

describe('canAssignRole', () => {
  it('never grants ownership through a role change', () => {
    expect(canAssignRole('owner', 'organiser', 'owner')).toBe(false);
  });

  it('never changes the owner role', () => {
    expect(canAssignRole('owner', 'owner', 'viewer')).toBe(false);
  });

  it('lets an owner promote to organiser', () => {
    expect(canAssignRole('owner', 'viewer', 'organiser')).toBe(true);
  });

  it('stops an organiser from creating or touching peers', () => {
    expect(canAssignRole('organiser', 'viewer', 'organiser')).toBe(false);
    expect(canAssignRole('organiser', 'organiser', 'viewer')).toBe(false);
    expect(canAssignRole('organiser', 'viewer', 'auctioneer')).toBe(true);
  });

  it('gives members without management rights nothing', () => {
    expect(canAssignRole('auctioneer', 'viewer', 'team_owner')).toBe(false);
  });
});

describe('canRemoveMember', () => {
  it('protects the owner and peers', () => {
    expect(canRemoveMember('owner', 'owner')).toBe(false);
    expect(canRemoveMember('organiser', 'organiser')).toBe(false);
    expect(canRemoveMember('organiser', 'team_owner')).toBe(true);
    expect(canRemoveMember('viewer', 'viewer')).toBe(false);
  });
});
