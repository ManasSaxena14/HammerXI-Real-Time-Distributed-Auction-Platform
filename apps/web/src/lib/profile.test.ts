import type { PlayerStats } from '@hammerxi/shared';
import { describe, expect, it } from 'vitest';
import { profileTags } from './profile';

const stats = (profile: PlayerStats['profile']): PlayerStats => ({
  matches: 10,
  seasons: ['2020', '2024'],
  catches: 0,
  stumpings: 0,
  ...(profile ? { profile } : {}),
});

describe('profileTags', () => {
  it('describes a batter by hand and style', () => {
    expect(
      profileTags(
        'batter',
        stats({ hand: 'left', battingStyle: 'aggressive', bowlingType: 'Right-arm medium' }),
      ),
    ).toEqual(['Left-handed', 'Aggressive']);
  });

  it('describes a bowler by how they bowl, not how they bat', () => {
    expect(
      profileTags(
        'bowler',
        stats({
          hand: 'right',
          battingStyle: 'balanced',
          bowlingType: 'Slow left-arm orthodox',
          bowlingApproach: 'economical',
        }),
      ),
    ).toEqual(['Slow left-arm orthodox', 'Economical']);
  });

  it('gives an all-rounder both sides', () => {
    expect(
      profileTags(
        'all_rounder',
        stats({
          hand: 'left',
          battingStyle: 'anchor',
          bowlingType: 'Right-arm fast',
          bowlingApproach: 'wicket-taker',
        }),
      ),
    ).toEqual(['Left-handed', 'Anchor', 'Right-arm fast', 'Wicket-taker']);
  });

  it('says nothing when there is nothing recorded', () => {
    expect(profileTags('batter', null)).toEqual([]);
    expect(profileTags('batter', stats(undefined))).toEqual([]);
  });
});
