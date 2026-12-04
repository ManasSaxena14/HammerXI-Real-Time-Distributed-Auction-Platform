import { describe, expect, it } from 'vitest';
import type { Sport } from './auctions.js';
import { rolesBySport } from './auctions.js';
import { auctionOrder, type OrderablePlayer } from './lot-order.js';

const pool = (sport: Sport, perRole: number): OrderablePlayer[] =>
  rolesBySport[sport].flatMap((role, r) =>
    Array.from({ length: perRole }, (_, i) => ({
      id: `${role}-${i}`,
      role,
      rating: 90 - i - r,
      style: role === 'bowler' ? (i % 2 === 0 ? 'spin' : 'pace') : null,
      basePrice: 100 - i,
    })),
  );

describe('auctionOrder', () => {
  it('opens with two marquee sets of the best players, then rotates the kinds', () => {
    const order = auctionOrder(pool('cricket', 40), 'cricket');
    expect(order).toHaveLength(160);
    expect(order.map((p) => p.lot)).toEqual(order.map((_, i) => i + 1));
    const sets = [...new Set(order.map((p) => p.setName))];
    expect(sets.slice(0, 7)).toEqual([
      'Marquee 1',
      'Marquee 2',
      'Batters 1',
      'Fast bowlers 1',
      'Wicket-keepers 1',
      'Spinners 1',
      'All-rounders 1',
    ]);
    expect(sets[7]).toBe('Batters 2');
    // The marquee holds the top rated of the whole pool
    const rating = new Map(pool('cricket', 40).map((p) => [p.id, p.rating ?? 0]));
    const marquee = order.filter((p) => p.setName.startsWith('Marquee'));
    const lowestMarquee = Math.min(...marquee.map((p) => rating.get(p.id) ?? 0));
    const rest = order.filter((p) => !p.setName.startsWith('Marquee'));
    expect(rest.every((p) => (rating.get(p.id) ?? 0) <= lowestMarquee)).toBe(true);
  });

  it('never calls more than one set of a kind in a row while others are left', () => {
    for (const sport of ['cricket', 'football', 'kabaddi', 'basketball', 'wrestling'] as const) {
      const order = auctionOrder(pool(sport, 20), sport);
      const sets = [...new Set(order.map((p) => p.setName))].filter(
        (s) => !s.startsWith('Marquee'),
      );
      const kinds = sets.map((s) => s.replace(/ \d+$/, ''));
      const distinct = new Set(kinds).size;
      for (let i = 1; i < Math.min(kinds.length, distinct * 2); i++) {
        expect(kinds[i]).not.toBe(kinds[i - 1]);
      }
      expect(new Set(order.map((p) => p.id)).size).toBe(order.length);
    }
  });

  it('keeps coaches out of the marquee', () => {
    const order = auctionOrder(pool('football', 20), 'football');
    const marquee = order.filter((p) => p.setName.startsWith('Marquee'));
    expect(marquee.some((p) => p.id.startsWith('coach'))).toBe(false);
  });
});
