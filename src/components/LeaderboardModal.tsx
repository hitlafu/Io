import React, { useEffect, useState } from 'react';
import { X, Trophy, RefreshCw } from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { LeaderboardEntry } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

interface LeaderboardModalProps {
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
  const [filter, setFilter] = useState<'all' | 'solo' | 'multiplayer'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = async (mode: 'all' | 'solo' | 'multiplayer') => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/leaderboard?mode=${mode}`);
      if (!res.ok) throw new Error('Failed to load leaderboard');
      const data = await res.json();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setError('Unable to reach leaderboard server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaderboard(filter);
  }, [filter]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                High Score Leaderboard
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Ranked by peak territory captured and total score
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                loadLeaderboard(filter);
              }}
              aria-label="Refresh leaderboard"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close leaderboard"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-4 py-2.5 sm:px-5 sm:py-3 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'All Matches' },
              { id: 'solo', label: 'Solo Arena' },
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
              className={`h-9 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Table Content */}
        <div className="scroll-touch min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {loading && (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading leaderboard records...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && !error && entries.length === 0 && (
            <div className="py-12 text-center">
              <div className="font-display text-base font-bold text-slate-800 dark:text-slate-200">
                No records yet
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Complete a match to claim the top territory spot on the board.
              </p>
            </div>
          )}

          {!loading && !error && entries.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-2.5 pr-3">#</th>
                    <th className="pb-2.5 pr-3">Player</th>
                    <th className="pb-2.5 pr-3">Mode</th>
                    <th className="pb-2.5 pr-3 text-right">Territory</th>
                    <th className="pb-2.5 pr-3 text-right">Cuts</th>
                    <th className="pb-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {entries.map((entry, idx) => (
                    <tr key={entry.id} className="text-slate-800 dark:text-slate-200">
                      <td className="py-2.5 pr-3 font-mono-num text-xs font-bold text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <SkinAvatarSvg skinId={entry.skinId} size={28} />
                          <span title={getCountryByCode(entry.countryCode).name} className="text-sm leading-none">
                            {getCountryByCode(entry.countryCode).flag}
                          </span>
                          <span className="max-w-[140px] truncate font-semibold">
                            {entry.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-500 dark:text-slate-400">
                        {entry.mode === 'multiplayer' ? 'Multiplayer' : 'Solo'}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-blue-600 dark:text-blue-400">
                        {entry.territoryPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-xs">
                        {entry.kills}
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-semibold">
                        {entry.score.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
