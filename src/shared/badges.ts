import { AccountAchievementId } from './types';

export interface BadgeMeta {
  id: AccountAchievementId;
  label: string;
  desc: string;
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Diamond';
  color: string;
  rewardCoins: number;
}

export const BADGES_META: BadgeMeta[] = [
  {
    id: 'first_win',
    label: 'First Crown',
    desc: 'Win your first match',
    tier: 'Bronze',
    color: '#F59E0B',
    rewardCoins: 50,
  },
  {
    id: 'territory_50',
    label: 'Half-World',
    desc: 'Capture 50%+ arena territory',
    tier: 'Bronze',
    color: '#10B981',
    rewardCoins: 60,
  },
  {
    id: 'territory_75',
    label: 'Dominator',
    desc: 'Capture 75%+ arena territory',
    tier: 'Silver',
    color: '#22D3EE',
    rewardCoins: 100,
  },
  {
    id: 'arena_sweep',
    label: '100% Sweep',
    desc: 'Conquer 100% of any world',
    tier: 'Diamond',
    color: '#38BDF8',
    rewardCoins: 200,
  },
  {
    id: 'streak_3',
    label: 'On Fire',
    desc: 'Achieve 3 wins in a row',
    tier: 'Silver',
    color: '#F97316',
    rewardCoins: 90,
  },
  {
    id: 'streak_5',
    label: 'Unstoppable',
    desc: 'Achieve 5 wins in a row',
    tier: 'Gold',
    color: '#FB7185',
    rewardCoins: 180,
  },
  {
    id: 'veteran_10',
    label: 'Veteran',
    desc: 'Complete 10 matches',
    tier: 'Bronze',
    color: '#A855F7',
    rewardCoins: 75,
  },
  {
    id: 'veteran_25',
    label: 'Legend',
    desc: 'Complete 25 matches',
    tier: 'Gold',
    color: '#C084FC',
    rewardCoins: 200,
  },
  {
    id: 'blade_10',
    label: 'Trail Cutter',
    desc: 'Eliminate 10 rivals total',
    tier: 'Bronze',
    color: '#EC4899',
    rewardCoins: 60,
  },
  {
    id: 'blade_50',
    label: 'Reaper',
    desc: 'Eliminate 50 rivals total',
    tier: 'Gold',
    color: '#F43F5E',
    rewardCoins: 220,
  },
  {
    id: 'high_scorer',
    label: 'Score Titan',
    desc: 'Reach 25,000+ score in one game',
    tier: 'Silver',
    color: '#FACC15',
    rewardCoins: 120,
  },
  {
    id: 'skill_collector',
    label: 'Armory Pro',
    desc: 'Unlock 4+ Ranked fighters',
    tier: 'Silver',
    color: '#34D399',
    rewardCoins: 100,
  },
  {
    id: 'master_arsenal',
    label: 'Mythic Master',
    desc: 'Unlock all 14 Ranked fighters',
    tier: 'Diamond',
    color: '#FDE047',
    rewardCoins: 350,
  },
  {
    id: 'ad_supporter',
    label: 'Arena Patron',
    desc: 'Claim a Sponsor Ad Reward',
    tier: 'Bronze',
    color: '#60A5FA',
    rewardCoins: 50,
  },
];

export function evaluateUnlockedBadges(params: {
  existing: AccountAchievementId[];
  wins: number;
  bestPct: number;
  latestPct: number;
  bestScore: number;
  bestWinStreak: number;
  gamesPlayed: number;
  totalKills: number;
  unlockedSkinsCount: number;
  totalSkinsCount: number;
  adRewardsCount: number;
}): {
  badges: AccountAchievementId[];
  newlyEarned: BadgeMeta[];
} {
  const current = new Set<AccountAchievementId>(params.existing);
  const checks: Array<[AccountAchievementId, boolean]> = [
    ['first_win', params.wins >= 1],
    ['territory_50', params.bestPct >= 50 || params.latestPct >= 50],
    ['territory_75', params.bestPct >= 75 || params.latestPct >= 75],
    ['arena_sweep', params.latestPct >= 99.9 || params.bestPct >= 99.9],
    ['streak_3', params.bestWinStreak >= 3],
    ['streak_5', params.bestWinStreak >= 5],
    ['veteran_10', params.gamesPlayed >= 10],
    ['veteran_25', params.gamesPlayed >= 25],
    ['blade_10', params.totalKills >= 10],
    ['blade_50', params.totalKills >= 50],
    ['high_scorer', params.bestScore >= 25000],
    ['skill_collector', params.unlockedSkinsCount >= 4],
    ['master_arsenal', params.unlockedSkinsCount >= params.totalSkinsCount],
    ['ad_supporter', params.adRewardsCount >= 1],
  ];

  const newlyEarned: BadgeMeta[] = [];
  for (const [id, met] of checks) {
    if (met && !current.has(id)) {
      current.add(id);
      const meta = BADGES_META.find((b) => b.id === id);
      if (meta) newlyEarned.push(meta);
    }
  }

  return {
    badges: Array.from(current),
    newlyEarned,
  };
}
