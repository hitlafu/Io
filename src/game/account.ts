import {
  AccountAchievementId,
  MapId,
  MatchHistoryRecord,
  PlayerAccountSummary,
} from '../shared/types';
import { DEFAULT_STARTER_SKINS, isSkinUnlockedInRanked, SKINS } from '../shared/skins';
import { BadgeMeta, evaluateUnlockedBadges } from '../shared/badges';

export interface GuestStats {
  xp: number;
  coins: number;
  unlockedSkins: string[];
  adRewardsCount: number;
  adCoinsEarned: number;
  gamesPlayed: number;
  wins: number;
  winStreak: number;
  bestWinStreak: number;
  bestPct: number;
  bestScore: number;
  totalKills: number;
  achievements: AccountAchievementId[];
  recentMatches: MatchHistoryRecord[];
}

const GUEST_STATS_KEY = 'chromaloop_guest_stats_v1';

export const XP_PER_LEVEL = 500;

export function getLevelProgress(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  pct: number;
} {
  const safeXp = Math.max(0, Math.round(xp));
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const currentLevelXp = safeXp % XP_PER_LEVEL;
  const pct = Math.min(100, Math.max(4, Math.round((currentLevelXp / XP_PER_LEVEL) * 100)));
  return {
    level,
    currentLevelXp,
    nextLevelXp: XP_PER_LEVEL,
    pct,
  };
}

function normalizeGuestUnlockedSkins(raw: unknown, xp: number): string[] {
  const level = getLevelProgress(xp).level;
  const owned = new Set<string>(DEFAULT_STARTER_SKINS);
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && SKINS.some((s) => s.id === id)) {
        owned.add(id);
      }
    }
  }
  for (const s of SKINS) {
    if (level >= s.unlockLevel) {
      owned.add(s.id);
    }
  }
  return Array.from(owned);
}

export function loadGuestStats(): GuestStats {
  const empty: GuestStats = {
    xp: 0,
    coins: 150,
    unlockedSkins: [...DEFAULT_STARTER_SKINS],
    adRewardsCount: 0,
    adCoinsEarned: 0,
    gamesPlayed: 0,
    wins: 0,
    winStreak: 0,
    bestWinStreak: 0,
    bestPct: 0,
    bestScore: 0,
    totalKills: 0,
    achievements: [],
    recentMatches: [],
  };
  try {
    const raw = localStorage.getItem(GUEST_STATS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const xp = Number(parsed.xp) || 0;
    return {
      xp,
      coins: typeof parsed.coins === 'number' ? parsed.coins : 150,
      unlockedSkins: normalizeGuestUnlockedSkins(parsed.unlockedSkins, xp),
      adRewardsCount: Number(parsed.adRewardsCount) || 0,
      adCoinsEarned: Number(parsed.adCoinsEarned) || 0,
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      wins: Number(parsed.wins) || 0,
      winStreak: Number(parsed.winStreak) || 0,
      bestWinStreak: Number(parsed.bestWinStreak) || 0,
      bestPct: Number(parsed.bestPct) || 0,
      bestScore: Number(parsed.bestScore) || 0,
      totalKills: Number(parsed.totalKills) || 0,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches : [],
    };
  } catch {
    return empty;
  }
}

function saveGuestStats(stats: GuestStats) {
  try {
    localStorage.setItem(GUEST_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
}

export function recordGuestMatch(params: {
  mode: 'solo' | 'multiplayer';
  mapId?: MapId;
  score: number;
  territoryPct: number;
  kills: number;
  won: boolean;
}): {
  stats: GuestStats;
  xpEarned: number;
  coinsEarned: number;
  newBadges: BadgeMeta[];
} {
  const stats = loadGuestStats();
  const xpEarned = Math.max(
    25,
    Math.round(params.territoryPct * 4 + params.kills * 35 + (params.won ? 220 : 40))
  );
  const coinsEarned = Math.max(
    15,
    Math.round(params.territoryPct * 2 + params.kills * 20 + (params.won ? 150 : 20))
  );

  stats.gamesPlayed += 1;
  stats.xp += xpEarned;
  stats.coins += coinsEarned;
  stats.totalKills += Math.max(0, Math.round(params.kills));
  stats.bestPct = Math.max(stats.bestPct, Math.round(params.territoryPct * 100) / 100);
  stats.bestScore = Math.max(stats.bestScore, Math.round(params.score));
  if (params.won) {
    stats.wins += 1;
    stats.winStreak += 1;
    stats.bestWinStreak = Math.max(stats.bestWinStreak, stats.winStreak);
  } else {
    stats.winStreak = 0;
  }

  stats.unlockedSkins = normalizeGuestUnlockedSkins(stats.unlockedSkins, stats.xp);

  const badgeEval = evaluateUnlockedBadges({
    existing: stats.achievements,
    wins: stats.wins,
    bestPct: stats.bestPct,
    latestPct: params.territoryPct,
    bestScore: stats.bestScore,
    bestWinStreak: stats.bestWinStreak,
    gamesPlayed: stats.gamesPlayed,
    totalKills: stats.totalKills,
    unlockedSkinsCount: stats.unlockedSkins.length,
    totalSkinsCount: SKINS.length,
    adRewardsCount: stats.adRewardsCount,
  });
  stats.achievements = badgeEval.badges;
  const badgeBonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
  if (badgeBonus > 0) {
    stats.coins += badgeBonus;
  }

  const totalCoinsEarned = coinsEarned + badgeBonus;
  const rec: MatchHistoryRecord = {
    id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    mode: params.mode,
    mapId: params.mapId,
    score: Math.round(params.score),
    territoryPct: Math.round(params.territoryPct * 100) / 100,
    kills: Math.round(params.kills),
    won: params.won,
    xpEarned,
    coinsEarned: totalCoinsEarned,
    playedAt: new Date().toISOString(),
  };
  stats.recentMatches = [rec, ...stats.recentMatches].slice(0, 15);

  saveGuestStats(stats);
  return { stats, xpEarned, coinsEarned: totalCoinsEarned, newBadges: badgeEval.newlyEarned };
}

export function unlockGuestSkill(skinId: string): {
  stats: GuestStats;
  error?: string;
  newBadges: BadgeMeta[];
} {
  const stats = loadGuestStats();
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin) {
    return { stats, error: 'Skill not found', newBadges: [] };
  }
  const level = getLevelProgress(stats.xp).level;
  if (isSkinUnlockedInRanked(skin, stats.unlockedSkins, level)) {
    return { stats, newBadges: [] };
  }
  if (stats.coins < skin.unlockPoints) {
    return {
      stats,
      error: `Need ${skin.unlockPoints} points to buy ${skin.name}.`,
      newBadges: [],
    };
  }
  stats.coins -= skin.unlockPoints;
  stats.unlockedSkins = Array.from(new Set([...stats.unlockedSkins, skin.id]));

  const badgeEval = evaluateUnlockedBadges({
    existing: stats.achievements,
    wins: stats.wins,
    bestPct: stats.bestPct,
    latestPct: stats.bestPct,
    bestScore: stats.bestScore,
    bestWinStreak: stats.bestWinStreak,
    gamesPlayed: stats.gamesPlayed,
    totalKills: stats.totalKills,
    unlockedSkinsCount: stats.unlockedSkins.length,
    totalSkinsCount: SKINS.length,
    adRewardsCount: stats.adRewardsCount,
  });
  stats.achievements = badgeEval.badges;
  const bonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
  if (bonus > 0) stats.coins += bonus;

  saveGuestStats(stats);
  return { stats, newBadges: badgeEval.newlyEarned };
}

export function claimGuestAdReward(): {
  stats: GuestStats;
  coinsEarned: number;
  newBadges: BadgeMeta[];
} {
  const stats = loadGuestStats();
  const coinsEarned = 150;
  stats.coins += coinsEarned;
  stats.adRewardsCount += 1;
  stats.adCoinsEarned += coinsEarned;

  const badgeEval = evaluateUnlockedBadges({
    existing: stats.achievements,
    wins: stats.wins,
    bestPct: stats.bestPct,
    latestPct: stats.bestPct,
    bestScore: stats.bestScore,
    bestWinStreak: stats.bestWinStreak,
    gamesPlayed: stats.gamesPlayed,
    totalKills: stats.totalKills,
    unlockedSkinsCount: stats.unlockedSkins.length,
    totalSkinsCount: SKINS.length,
    adRewardsCount: stats.adRewardsCount,
  });
  stats.achievements = badgeEval.badges;
  const bonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
  if (bonus > 0) stats.coins += bonus;

  saveGuestStats(stats);
  return { stats, coinsEarned: coinsEarned + bonus, newBadges: badgeEval.newlyEarned };
}

function buildAuthHeaders(token: string | null, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'ChromaLoop',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchCurrentAccount(
  token: string | null
): Promise<PlayerAccountSummary | null> {
  const res = await fetch('/api/auth/me', {
    credentials: 'include',
    headers: buildAuthHeaders(token),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.account || null;
}

export async function registerPlayerAccount(payload: {
  username: string;
  password: string;
  nickname: string;
  countryCode: string;
  skinId: string;
}): Promise<{ token: string; account: PlayerAccountSummary }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not create account');
  }
  return { token: data.token, account: data.account };
}

export async function loginPlayerAccount(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; account: PlayerAccountSummary }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Invalid login credentials');
  }
  return { token: data.token, account: data.account };
}

export async function logoutPlayerAccount(token: string | null): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token),
  }).catch(() => undefined);
}

export async function updateServerProfile(
  token: string | null,
  payload: { nickname: string; countryCode: string; skinId: string }
): Promise<PlayerAccountSummary | null> {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.account || null;
}

export async function recordServerMatch(
  token: string | null,
  payload: {
    mode: 'solo' | 'multiplayer';
    mapId?: MapId;
    score: number;
    territoryPct: number;
    kills: number;
    won: boolean;
  }
): Promise<{
  account: PlayerAccountSummary;
  matchRecord: MatchHistoryRecord;
  newBadges?: BadgeMeta[];
} | null> {
  const res = await fetch('/api/auth/record-match', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function unlockServerSkill(
  token: string | null,
  skinId: string
): Promise<{ account: PlayerAccountSummary; newBadges?: BadgeMeta[] }> {
  const res = await fetch('/api/auth/unlock-skill', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ skinId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not unlock skill');
  }
  return { account: data.account, newBadges: data.newBadges };
}

export async function claimServerAdReward(
  token: string | null
): Promise<{ account: PlayerAccountSummary; coinsEarned: number; newBadges?: BadgeMeta[] }> {
  const res = await fetch('/api/auth/claim-ad-reward', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not claim ad reward');
  }
  return {
    account: data.account,
    coinsEarned: data.coinsEarned || 150,
    newBadges: data.newBadges,
  };
}
