import { CRORE, LAKH } from '@hammerxi/shared';
import { describe, expect, it } from 'vitest';
import { parseCsv, parsePlayers, parsePrice } from './player-csv.js';

describe('parseCsv', () => {
  it('handles quotes, commas, doubled quotes and both line endings', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n\nlast,')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['last', ''],
    ]);
  });
});

describe('parsePrice', () => {
  it('reads rupees, lakhs and crores', () => {
    expect(parsePrice('20000000')).toBe(2 * CRORE);
    expect(parsePrice('2 Cr')).toBe(2 * CRORE);
    expect(parsePrice('1.5cr')).toBe(1.5 * CRORE);
    expect(parsePrice('75 L')).toBe(75 * LAKH);
    expect(parsePrice('₹30 lakh')).toBe(30 * LAKH);
    expect(parsePrice('1,00,000')).toBe(LAKH);
    expect(parsePrice('cheap')).toBeUndefined();
    expect(parsePrice('0')).toBeUndefined();
  });
});

describe('parsePlayers', () => {
  const header = 'Name,Role,Country,Capped,Base Price,Set\n';

  it('maps aliases and infers overseas from the home country', () => {
    const { rows, errors } = parsePlayers(
      `${header}Asha Rao,WK,India,yes,2 Cr,Marquee\nLiam Hart,AR,England,capped,75 L,`,
      'India',
    );
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.ref, r.input.role, r.input.overseas, r.input.basePrice])).toEqual([
      ['asha-rao-india', 'wicket_keeper', false, 2 * CRORE],
      ['liam-hart-england', 'all_rounder', true, 75 * LAKH],
    ]);
    expect(rows[1]?.input.setName).toBeNull();
  });

  it('reports bad rows by line number and keeps the good ones', () => {
    const { rows, errors } = parsePlayers(
      `${header}Asha Rao,WK,India,yes,2 Cr,\nNo Role,Keeper-ish,India,no,50 L,\nCheap,BAT,India,no,free,\nAsha Rao,BAT,India,no,50 L,`,
      'India',
    );
    expect(rows).toHaveLength(1);
    expect(errors).toEqual([
      { row: 3, message: 'Unknown role "Keeper-ish"' },
      { row: 4, message: 'Unreadable base price "free"' },
      { row: 5, message: 'Same player as row 2' },
    ]);
  });

  it('rejects a file without the required columns', () => {
    expect(parsePlayers('Name,Country\nA,India', 'India').errors[0]?.message).toBe(
      'Missing a "role" column',
    );
  });
});
