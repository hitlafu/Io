import React, { useEffect, useState } from 'react';
import { ChevronLeft, Trophy, RefreshCw, Crown } from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { LeaderboardEntry, PlayerAccountSummary } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';
import { loadOfflineLeaderboard } from '../game/usePwa';
import { GuestStats } from '../game/account';

interface LeaderboardModalProps {
  playerName: string;
  playerSkinId: string;
  playerCountryCode: string;
  account: PlayerAccountSummary | null;
  guestStats: GuestStats;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  playerName,
  playerSkinId,
  playerCountryCode,
  account,
  guestStats,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'solo' | 'multiplayer'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offlineNote, setOfflineNote] = useState(false);

  const loadLeaderboard = async (mode: 'all' | 'solo' | 'multiplayer') => {
    setLoading(true);
    setError(null);
    setOfflineNote(false);
    const localEntries = loadOfflineLeaderboard().filter((e) =>
      mode === 'all' ? true : e.mode === mode
    );

    try {
      const res = await fetch(`/api/leaderboard?mode=${mode}`);
      if (!res.ok) throw new Error('Failed to load leaderboard');
      const data = await res.json();
      const serverList: LeaderboardEntry[] = Array.isArray(data.entries) ? data.entries : [];
      const seen = new Set(serverList.map((s) => `${s.name}_${s.score}_${s.createdAt}`));
      const combined = [
        ...serverList,
        ...localEntries.filter((l) => !seen.has(`${l.name}_${l.score}_${l.createdAt}`)),
      ]
        .sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score)
        .slice(0, 50);
      setEntries(combined);
    } catch {
      if (localEntries.length > 0 || !navigator.onLine) {
        setEntries(localEntries);
        setOfflineNote(true);
      } else {
        setError('Unable to reach leaderboard server.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaderboard(filter);
  }, [filter]);

  const activeBestPct = account ? account.bestPct : guestStats.bestPct;
  const activeBestScore = account ? account.bestScore : guestStats.bestScore;
  const displayName = account?.nickname || playerName || 'You';
  const myCountry = getCountryByCode(account?.countryCode || playerCountryCode);
  const matchingIndex = entries.findIndex(
    (e) => e.name.toLowerCase() === displayName.toLowerCase()
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5 sm:px-5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="inline-flex h-10 items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3 text-xs font-bold text-white transition-colors hover:bg-white/16"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-extrabold text-white">Leaderboard</h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              loadLeaderboard(filter);
            }}
            aria-label="Refresh leaderboard"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-violet-100 transition-colors hover:bg-white/16"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-white/10 bg-[#120732]/70 p-2 sm:px-5">
          {(
            [
              { id: 'all', label: 'Global' },
              { id: 'solo', label: 'Solo AI' },
              { id: 'multiplayer', label: 'Multiplayer' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(tab.id);
              }}
              className={`h-9 whitespace-nowrap rounded-xl text-xs font-bold transition-all ${
                filter === tab.id
                  ? 'bg-gradient-to-b from-violet-500 to-purple-700 text-white shadow-sm'
                  : 'bg-white/6 text-violet-200/80 hover:bg-white/12 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="scroll-touch min-h-0 flex-1 space-y-2 overflow-y-auto p-4 sm:p-5">
          {offlineNote && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/12 px-3 py-2 text-center text-xs font-semibold text-amber-200">
              Showing locally cached scores while offline
            </div>
          )}

          {loading && (
            <div className="py-12 text-center text-sm text-violet-200/80">
              Loading leaderboard records...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-red-400/35 bg-red-500/15 p-4 text-center text-sm text-red-200">
              {error}
            </div>
          )}

          {!loading && !error && entries.length === 0 && (
            <div className="py-12 text-center">
              <div className="font-display text-base font-bold text-white">No scores yet</div>
              <p className="mt-1 text-xs text-violet-200/75">
                Complete a match to claim the #1 crown on the board.
              </p>
            </div>
          )}

          {!loading &&
            !error &&
            entries.map((entry, idx) => {
              const rank = idx + 1;
              const isSelf = entry.name.toLowerCase() === displayName.toLowerCase();
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                    isSelf
                      ? 'border-amber-400/50 bg-amber-500/15'
                      : rank === 1
                      ? 'border-amber-300/30 bg-white/10'
                      : 'border-white/10 bg-white/6'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex w-6 shrink-0 items-center justify-center font-mono-num text-xs font-extrabold">
                      {rank === 1 ? (
                        <Crown className="h-4 w-4 fill-amber-400 text-amber-300" />
                      ) : (
                        <span
                          className={
                            rank === 2
                              ? 'text-slate-200'
                              : rank === 3
                              ? 'text-orange-300'
                              : 'text-violet-300/75'
                          }
                        >
                          {rank}
                        </span>
                      )}
                    </div>
                    <SkinAvatarSvg skinId={entry.skinId} size={30} className="shrink-0" />
                    <span className="shrink-0 text-sm leading-none">
                      {getCountryByCode(entry.countryCode).flag}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">
                        {entry.name}
                      </div>
                      <div className="text-[11px] text-violet-200/70">
                        {entry.mode === 'multiplayer' ? 'Multiplayer' : 'Solo AI'} · {entry.kills} cuts
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono-num">
                    <div className="text-sm font-extrabold text-cyan-300">
                      {entry.territoryPct.toFixed(1)}%
                    </div>
                    <div className="text-[11px] font-semibold text-violet-200/75">
                      {entry.score.toLocaleString()} pts
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        {/* Pinned Personal Best Row */}
        <div className="shrink-0 border-t border-amber-400/30 bg-gradient-to-r from-amber-500/20 via-amber-400/15 to-orange-500/20 px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="w-7 text-center font-mono-num text-xs font-extrabold text-amber-300">
                {matchingIndex >= 0 ? `#${matchingIndex + 1}` : 'YOU'}
              </span>
              <SkinAvatarSvg skinId={account?.skinId || playerSkinId} size={28} />
              <span className="text-sm leading-none">{myCountry.flag}</span>
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold text-white">
                  {displayName} {account ? `(@${account.username})` : ''}
                </div>
                <div className="text-[10px] text-amber-200/90">Your Personal Best</div>
              </div>
            </div>
            <div className="shrink-0 text-right font-mono-num">
              <div className="text-sm font-extrabold text-amber-300">
                {activeBestPct.toFixed(1)}%
              </div>
              <div className="text-[10px] font-bold text-amber-100/80">
                {activeBestScore.toLocaleString()} pts
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
