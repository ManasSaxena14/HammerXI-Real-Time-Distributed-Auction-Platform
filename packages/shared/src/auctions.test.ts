import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  auctionRulesSchema,
  CRORE,
  defaultAuctionRules,
  formatMoney,
  formatRupees,
  rolesBySport,
  sportOfRole,
  LAKH,
  nextBid,
} from './auctions.js';
import { formationLabel, formationSlots, formationSport, formationsFor } from './teamsheets.js';

describe('nextBid', () => {
  const bands = defaultAuctionRules.increments;

  it('uses the band the current price falls in', () => {
    expect(nextBid(20 * LAKH, bands)).toBe(25 * LAKH);
    expect(nextBid(95 * LAKH, bands)).toBe(1 * CRORE);
    expect(nextBid(1 * CRORE, bands)).toBe(1.1 * CRORE);
    expect(nextBid(4.9 * CRORE, bands)).toBe(5.1 * CRORE);
    expect(nextBid(18 * CRORE, bands)).toBe(18.25 * CRORE);
  });

  it('always rises, and never by less than the smallest step', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 * CRORE }), (price) => {
        const next = nextBid(price, bands);
        expect(next).toBeGreaterThan(price);
        expect(next - price).toBeGreaterThanOrEqual(5 * LAKH);
      }),
    );
  });

  it('never lets a higher price produce a smaller step', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 * CRORE }),
        fc.integer({ min: 1, max: 100 * CRORE }),
        (a, b) => {
          const [low, high] = a < b ? [a, b] : [b, a];
          expect(nextBid(high, bands) - high).toBeGreaterThanOrEqual(nextBid(low, bands) - low);
        },
      ),
    );
  });
});

describe('auction rules', () => {
  it('accepts the defaults', () => {
    expect(auctionRulesSchema.safeParse(defaultAuctionRules).success).toBe(true);
  });

  it('rejects contradictory squad limits', () => {
    const result = auctionRulesSchema.safeParse({
      ...defaultAuctionRules,
      squadMin: 20,
      squadMax: 18,
      overseasMax: 25,
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['squadMax', 'overseasMax']));
  });

  it('requires bands that rise and end without a ceiling', () => {
    const bad = [
      [{ upTo: 2 * CRORE, step: LAKH }],
      [
        { upTo: null, step: LAKH },
        { upTo: 2 * CRORE, step: LAKH },
      ],
      [
        { upTo: 2 * CRORE, step: LAKH },
        { upTo: CRORE, step: LAKH },
        { upTo: null, step: LAKH },
      ],
    ];
    for (const increments of bad) {
      expect(auctionRulesSchema.safeParse({ ...defaultAuctionRules, increments }).success).toBe(
        false,
      );
    }
  });
});

describe('formatRupees', () => {
  it('speaks in lakhs and crores', () => {
    expect(formatRupees(30 * LAKH)).toBe('₹30 L');
    expect(formatRupees(2 * CRORE)).toBe('₹2 Cr');
    expect(formatRupees(1.25 * CRORE)).toBe('₹1.25 Cr');
    expect(formatRupees(120 * CRORE)).toBe('₹120 Cr');
    expect(formatRupees(5_000)).toBe('₹5,000');
    expect(formatRupees(-50 * LAKH)).toBe('-₹50 L');
  });
});

describe('formatMoney', () => {
  it('keeps crores and lakhs for rupees', () => {
    expect(formatMoney(2 * CRORE, 'INR')).toBe('₹2 Cr');
    expect(formatMoney(75 * LAKH, 'INR')).toBe('₹75 L');
  });

  it('uses millions, thousands and billions elsewhere', () => {
    expect(formatMoney(12_500_000, 'EUR')).toBe('€12.5M');
    expect(formatMoney(750_000, 'EUR')).toBe('€750K');
    expect(formatMoney(1_000_000_000, 'EUR')).toBe('€1bn');
    expect(formatMoney(3_000_000, 'GBP')).toBe('£3M');
  });
});

describe('sports', () => {
  it('gives every position exactly one sport', () => {
    expect(sportOfRole('goalkeeper')).toBe('football');
    expect(sportOfRole('wicket_keeper')).toBe('cricket');
    const all = [...rolesBySport.cricket, ...rolesBySport.football];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('kabaddi line-ups', () => {
  it('puts seven on the mat with no goalkeeper, and reads out its shape', () => {
    const slots = formationSlots('K 4-1-2');
    expect(slots).toHaveLength(7);
    expect(slots.some((slot) => slot.key === 'gk')).toBe(false);
    expect(slots.filter((slot) => slot.group === 'kabaddi_defender')).toHaveLength(4);
    expect(formationLabel('K 4-1-2')).toBe('4 defenders, 1 all-rounder, 2 raiders');
    expect(formationLabel('K 4-0-3')).toBe('4 defenders, 3 raiders');
    expect(formationsFor('kabaddi').every((id) => formationSport(id) === 'kabaddi')).toBe(true);
    expect(formationSlots('4-3-3')).toHaveLength(11);
  });
});
