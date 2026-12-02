import type { PlayerRole, PlayerStats } from '@hammerxi/shared';

const battingLabel = { aggressive: 'Aggressive', balanced: 'Balanced', anchor: 'Anchor' } as const;
const approachLabel = {
  'wicket-taker': 'Wicket-taker',
  economical: 'Economical',
  balanced: 'Balanced',
} as const;

// The kind of player: which hand they bat with, how they bat, and how they bowl
export function profileTags(role: PlayerRole, stats: PlayerStats | null): string[] {
  const profile = stats?.profile;
  if (!profile) return [];
  const tags: string[] = [];
  if (role !== 'bowler' && profile.hand) {
    tags.push(profile.hand === 'left' ? 'Left-handed' : 'Right-handed');
  }
  if (role !== 'bowler' && profile.battingStyle) tags.push(battingLabel[profile.battingStyle]);
  if ((role === 'bowler' || role === 'all_rounder') && profile.bowlingType) {
    tags.push(profile.bowlingType);
  }
  if ((role === 'bowler' || role === 'all_rounder') && profile.bowlingApproach) {
    tags.push(approachLabel[profile.bowlingApproach]);
  }
  return tags;
}
