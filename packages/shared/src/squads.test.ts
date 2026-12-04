import { describe, expect, it } from 'vitest';
import type { PlayerSummary } from './auctions.js';
import { megaSquadRange, playingSide, squadAdvice } from './squads.js';

type P = Pick<PlayerSummary, 'role' | 'style' | 'stats' | 'rating' | 'overseas'>;
const player = (role: P['role'], extra: Partial<P> = {}): P => ({
  role,
  style: null,
  stats: null,
  rating: 80,
  overseas: false,
  ...extra,
});

describe('megaSquadRange', () => {
  it('offers 20 to 25 for cricket and football', () => {
    expect(megaSquadRange('cricket', 376, 10)).toEqual([20, 21, 22, 23, 24, 25]);
    expect(megaSquadRange('football', 465, 9)).toEqual([20, 21, 22, 23, 24, 25]);
  });

  it('never offers more places than the pool can fill, nor less than a side', () => {
    expect(megaSquadRange('kabaddi', 100, 8)).toEqual([10, 11, 12]);
    expect(megaSquadRange('wrestling', 50, 8)).toEqual([5, 6]);
  });
});

describe('playingSide', () => {
  const sheet = { battingOrder: [...'abcdefghijklm'], formation: null, slots: {} };
  it('takes the top eleven of a cricket order', () => {
    expect([...playingSide('cricket', sheet, 13)!]).toEqual([...'abcdefghijk']);
    expect(playingSide('cricket', sheet, 9)).toBeNull();
  });

  it('takes the placed players of a formation, and nobody before one is chosen', () => {
    expect(playingSide('football', sheet, 15)!.size).toBe(0);
    const placed = playingSide(
      'football',
      { ...sheet, formation: '4-3-3', slots: { gk: 'x', '0-0': 'y', '0-1': null } },
      15,
    );
    expect([...placed!]).toEqual(['x', 'y']);
  });
});

describe('squadAdvice', () => {
  const room = { squadMin: 18, squadMax: 25 };
  it('flags what a cricket squad lacks', () => {
    const squad = [
      ...Array.from({ length: 5 }, () => player('batter')),
      player('bowler', { style: 'pace' }),
      player('bowler', { style: 'pace' }),
    ];
    const needs = squadAdvice('cricket', squad, room)
      .filter((a) => a.tone === 'need')
      .map((a) => a.text);
    expect(needs[0]).toMatch(/11 more players/);
    expect(needs.some((t) => t.startsWith('Only 2 proper bowlers'))).toBe(true);
    expect(needs.some((t) => t.startsWith('No spin options'))).toBe(true);
    expect(needs.some((t) => t.startsWith('No wicket-keepers'))).toBe(true);
    expect(needs.some((t) => t.startsWith('No left-handed batter'))).toBe(true);
    expect(needs.some((t) => t.startsWith('No anchor'))).toBe(true);
  });

  it('asks less of a small squad', () => {
    const advice = squadAdvice('football', [player('goalkeeper'), player('forward')], {
      squadMin: 5,
      squadMax: 5,
    });
    expect(advice.find((a) => a.text.includes('goalkeepers'))?.tone).toBe('good');
  });

  it('gives advice for every sport', () => {
    for (const sport of ['cricket', 'football', 'kabaddi', 'basketball', 'wrestling'] as const) {
      expect(squadAdvice(sport, [], room).length).toBeGreaterThan(2);
    }
  });
});
