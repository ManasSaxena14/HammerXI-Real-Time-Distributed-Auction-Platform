import type { PlayerRole, PlayerStats } from '@hammerxi/shared';

const battingLabel = { aggressive: 'Aggressive', balanced: 'Balanced', anchor: 'Anchor' } as const;
const approachLabel = {
  'wicket-taker': 'Wicket-taker',
  economical: 'Economical',
  balanced: 'Balanced',
} as const;

// The kind of player: which hand they bat with, how they bat, and how they bowl
export function profileTags(role: PlayerRole, stats: PlayerStats | null): string[] {
  const kabaddi = stats?.kabaddi;
  if (kabaddi && stats) {
    const tags: string[] = [];
    if (kabaddi.position) tags.push(kabaddi.position);
    const perMatch = stats.matches > 0 ? kabaddi.totalPoints / stats.matches : 0;
    if (role !== 'kabaddi_defender' && perMatch >= 9) tags.push('Match-winner');
    if (role !== 'raider' && kabaddi.high5s >= 15) tags.push('Wall');
    if (stats.matches >= 120) tags.push('Veteran');
    return tags;
  }
  const wrestling = stats?.wrestling;
  if (wrestling && stats) {
    const tags: string[] = [];
    if (wrestling.nickname) tags.push(wrestling.nickname);
    return tags;
  }
  const basketball = stats?.basketball;
  if (basketball) {
    const tags: string[] = [];
    if (basketball.championships > 0) {
      tags.push(
        basketball.championships === 1 ? 'Champion' : `${basketball.championships}× champion`,
      );
    }
    if (basketball.mvps > 0) tags.push(basketball.mvps === 1 ? 'MVP' : `${basketball.mvps}× MVP`);
    if ((basketball.ppg ?? 0) >= 25) tags.push('Scorer');
    if ((basketball.rpg ?? 0) >= 12) tags.push('Glass cleaner');
    if ((basketball.apg ?? 0) >= 8) tags.push('Floor general');
    if (basketball.allStars >= 12) tags.push('Perennial All-Star');
    return tags;
  }
  const football = stats?.football;
  if (football) {
    const tags: string[] = [];
    if (football.foot) {
      tags.push(
        football.foot === 'both'
          ? 'Two-footed'
          : football.foot === 'left'
            ? 'Left-footed'
            : 'Right-footed',
      );
    }
    if (role === 'coach') {
      const cups = football.coaching?.europeanCups ?? 0;
      if (cups > 0) tags.push(cups > 1 ? `${cups} European Cups` : 'European Cup winner');
      if ((football.coaching?.teams.length ?? 0) >= 6) tags.push('Well travelled');
      return tags;
    }
    if (football.honours.ballonDor > 0) tags.push("Ballon d'Or winner");
    else if (football.honours.majorAwards >= 3) tags.push('Decorated');
    if (role !== 'goalkeeper' && football.leagueApps >= 100) {
      const rate = football.leagueGoals / football.leagueApps;
      if (rate >= 0.6) tags.push('Prolific');
      else if (role === 'forward' && rate < 0.3) tags.push('Creator');
    }
    if (football.caps >= 100) tags.push('Centurion');
    return tags;
  }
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
