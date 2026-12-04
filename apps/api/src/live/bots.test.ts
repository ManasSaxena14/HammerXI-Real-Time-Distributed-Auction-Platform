import { describe, expect, it } from 'vitest';
import { botCeiling, taste } from './bots.js';

const CRORE = 10_000_000;
const limits = { teams: [], squadMin: 5, squadMax: 5, overseasMax: 2, floor: 50 * 100_000 };
const fresh = { purse: 60 * CRORE, squad: 0, overseas: 0 };
const star = { playerId: 'star', rating: 99, basePrice: 2 * CRORE, overseas: false };

// A team id whose taste for the player is at least the given value
const keenTeam = (playerId: string, atLeast: number) => {
  for (let i = 0; ; i++) if (taste(playerId, `team-${i}`) >= atLeast) return `team-${i}`;
};

describe('bot valuations', () => {
  it('gives the same taste for the same player and team, and different ones across teams', () => {
    expect(taste('p1', 't1')).toBe(taste('p1', 't1'));
    const tastes = new Set(Array.from({ length: 20 }, (_, i) => taste('p1', `t${i}`)));
    expect(tastes.size).toBe(20);
  });

  it('pays well above the base price for a star, within its purse', () => {
    const ceiling = botCeiling(star, keenTeam('star', 0.5), fresh, limits);
    expect(ceiling).toBeGreaterThan(star.basePrice * 2);
    expect(ceiling).toBeLessThanOrEqual(fresh.purse);
  });

  it('keeps back enough to finish its squad', () => {
    const team = { purse: 6 * CRORE, squad: 1, overseas: 0 };
    // Three more players must still be bought at the cheapest price left after this one
    const ceiling = botCeiling(star, keenTeam('star', 0.9), team, limits);
    expect(ceiling).toBeLessThanOrEqual(6 * CRORE - 3 * limits.floor);
  });

  it('stops buying once its squad is full or its overseas places are used', () => {
    expect(botCeiling(star, 'team-a', { ...fresh, squad: 5 }, limits)).toBe(0);
    expect(
      botCeiling({ ...star, overseas: true }, 'team-a', { ...fresh, overseas: 2 }, limits),
    ).toBe(0);
  });

  it('passes on a lesser player it has no taste for, unless it is short of players', () => {
    const squadPlayer = { playerId: 'squad', rating: 70, basePrice: 50 * 100_000, overseas: false };
    let cold = 'team-0';
    for (let i = 0; taste('squad', cold) >= 0.3; i++) cold = `team-${i}`;
    expect(botCeiling(squadPlayer, cold, { ...fresh, squad: 1 }, { ...limits, squadMin: 3 })).toBe(
      0,
    );
    // Every remaining slot must be filled: it bids whatever its taste
    expect(botCeiling(squadPlayer, cold, { ...fresh, squad: 1 }, limits)).toBeGreaterThanOrEqual(
      squadPlayer.basePrice,
    );
  });
});
