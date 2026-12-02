import {
  AccountAchievementId,
  MapId,
  MatchHistoryRecord,
  PlayerAccountSummary,
} from '../shared/types';

export interface GuestStats {
  xp: number;
  coins: number;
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

export function loadGuestStats(): GuestStats {
  const empty: GuestStats = {
    xp: 0,
    coins: 100,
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
    return {
      xp: Number(parsed.xp) || 0,
      coins: typeof parsed.coins === 'number' ? parsed.coins : 100,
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

export function recordGuestMatch(params: {
  mode: 'solo' | 'multiplayer';
  mapId?: MapId;
  score: number;
  territoryPct: number;
  kills: number;
  won: boolean;
}): { stats: GuestStats; xpEarned: number; coinsEarned: number } {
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

  const unlocked = new Set<AccountAchievementId>(stats.achievements);
  if (stats.wins >= 1) unlocked.add('first_win');
  if (stats.bestPct >= 50) unlocked.add('territory_50');
  if (params.territoryPct >= 99.9) unlocked.add('arena_sweep');
  if (stats.bestWinStreak >= 3) unlocked.add('streak_3');
  if (stats.gamesPlayed >= 10) unlocked.add('veteran_10');
  if (stats.totalKills >= 10) unlocked.add('blade_10');
  stats.achievements = Array.from(unlocked);

  const rec: MatchHistoryRecord = {
    id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    mode: params.mode,
    mapId: params.mapId,
    score: Math.round(params.score),
    territoryPct: Math.round(params.territoryPct * 100) / 100,
    kills: Math.round(params.kills),
    won: params.won,
    xpEarned,
    coinsEarned,
    playedAt: new Date().toISOString(),
  };
  stats.recentMatches = [rec, ...stats.recentMatches].slice(0, 15);

  try {
    localStorage.setItem(GUEST_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }

  return { stats, xpEarned, coinsEarned };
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
): Promise<{ account: PlayerAccountSummary; matchRecord: MatchHistoryRecord } | null> {
  const res = await fetch('/api/auth/record-match', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return res.json();
}
