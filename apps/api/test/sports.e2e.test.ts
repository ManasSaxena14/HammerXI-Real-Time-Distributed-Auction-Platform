import type { AuctionDetail, ImportResult, PlayerSummary } from '@hammerxi/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signUp, startTestApp, type TestApp } from './support/app.js';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});

afterAll(async () => {
  await t?.close();
});

async function footballAuction() {
  const owner = await signUp(t);
  const org = await owner.browser.post('/api/orgs', { name: 'Football League' });
  const orgId = org.json<{ organization: { id: string } }>().organization.id;
  const created = await owner.browser.post(`/api/orgs/${orgId}/auctions`, {
    name: 'Club draft',
    sport: 'football',
  });
  expect(created.statusCode, created.body).toBe(201);
  const auction = created.json<{ auction: AuctionDetail }>().auction;
  return { owner, orgId, auction, base: `/api/orgs/${orgId}/auctions/${auction.id}` };
}

describe('auctions for any sport', () => {
  it('creates a football auction and counts it in euros once the rules say so', async () => {
    const { owner, auction, base } = await footballAuction();
    expect(auction.sport).toBe('football');
    expect(auction.currency).toBe('INR');

    const patched = await owner.browser.patch(base, {
      expectedVersion: auction.version,
      rules: { ...auction.rules, purse: 500_000_000, currency: 'EUR' },
    });
    expect(patched.statusCode, patched.body).toBe(200);
    const updated = patched.json<{ auction: AuctionDetail }>().auction;
    expect(updated.rules.currency).toBe('EUR');
    expect(updated.currency).toBe('EUR');
  });

  it('accepts football positions and refuses cricket ones', async () => {
    const { owner, base } = await footballAuction();
    const keeper = await owner.browser.post(`${base}/players`, {
      name: 'Test Keeper',
      role: 'goalkeeper',
      country: 'Italy',
      capped: true,
      basePrice: 2_000_000,
    });
    expect(keeper.statusCode, keeper.body).toBe(201);
    expect(keeper.json<{ player: PlayerSummary }>().player.role).toBe('goalkeeper');

    const bowler = await owner.browser.post(`${base}/players`, {
      name: 'Test Bowler',
      role: 'bowler',
      country: 'India',
      capped: true,
      basePrice: 2_000_000,
    });
    expect(bowler.statusCode).toBe(400);
    expect(bowler.body).toContain('football position');
  });

  it('imports football positions from their usual short names', async () => {
    const { owner, base } = await footballAuction();
    const csv = [
      'Name,Role,Country,Capped,Base Price',
      'Ana Costa,GK,Portugal,yes,5000000',
      'Tom Reyes,DF,Spain,yes,3000000',
      'Rui Lopes,MF,Portugal,no,2000000',
      'Noah Berg,FW,Sweden,no,1500000',
      'Ravi Kumar,BOWL,India,yes,1000000',
    ].join('\n');
    const result = (
      await owner.browser.post(`${base}/players/import`, { csv })
    ).json<ImportResult>();
    expect(result.created).toBe(4);
    expect(result.errors).toEqual([
      { row: 6, message: expect.stringContaining('football position') },
    ]);
  });

  it('reads defenders and all-rounders as kabaddi positions in a kabaddi auction', async () => {
    const owner = await signUp(t);
    const org = await owner.browser.post('/api/orgs', { name: 'Kabaddi League' });
    const orgId = org.json<{ organization: { id: string } }>().organization.id;
    const created = await owner.browser.post(`/api/orgs/${orgId}/auctions`, {
      name: 'Mat draft',
      sport: 'kabaddi',
    });
    const auction = created.json<{ auction: AuctionDetail }>().auction;
    expect(auction.sport).toBe('kabaddi');
    const base = `/api/orgs/${orgId}/auctions/${auction.id}`;
    const csv = [
      'Name,Role,Country,Capped,Base Price',
      'Asha Raider,Raider,India,yes,20 L',
      'Reza Wall,Defender,Iran,yes,13 L',
      'Vikas Both,All-rounder,India,no,9 L',
      'Wrong Sport,Bowler,India,no,9 L',
    ].join('\n');
    const result = (
      await owner.browser.post(`${base}/players/import`, { csv })
    ).json<ImportResult>();
    expect(result.created).toBe(3);
    expect(result.errors).toHaveLength(1);
    const listed = (await owner.browser.get(`${base}/players`)).json<{
      players: PlayerSummary[];
    }>();
    expect(listed.players.map((p) => p.role).sort()).toEqual([
      'kabaddi_all_rounder',
      'kabaddi_defender',
      'raider',
    ]);
  });

  it('keeps cricket as the default for an auction created without a sport', async () => {
    const owner = await signUp(t);
    const org = await owner.browser.post('/api/orgs', { name: 'Cricket League' });
    const orgId = org.json<{ organization: { id: string } }>().organization.id;
    const created = await owner.browser.post(`/api/orgs/${orgId}/auctions`, { name: 'Plain' });
    expect(created.json<{ auction: AuctionDetail }>().auction.sport).toBe('cricket');
  });
});
