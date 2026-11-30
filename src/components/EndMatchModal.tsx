import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Home, Trophy, Settings, Crown, Banknote } from 'lucide-react';
import { motion } from 'motion/react';
import { getCountryByCode } from '../shared/countries';
import { getSkinById } from '../shared/skins';
import { MatchSummary } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenSettings,
  onExitToMenu,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Game Paused
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Press Esc or Resume to return to the arena
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onResume();
            }}
            className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenSettings();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onExitToMenu();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Home className="h-4 w-4" />
            Leave to Menu
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndMatchModalProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onExitToMenu: () => void;
}

export const EndMatchModal: React.FC<EndMatchModalProps> = ({
  summary,
  onPlayAgain,
  onOpenLeaderboard,
  onExitToMenu,
}) => {
  const confettiRef = useRef<HTMLCanvasElement | null>(null);
  const [animScore, setAnimScore] = useState(0);
  const [animPeak, setAnimPeak] = useState(0);

  const hasWinnerCelebration = summary.won || Boolean(summary.winnerName);
  const spotlightSkin = getSkinById(summary.winnerSkinId || summary.skinId);
  const spotlightCountry = getCountryByCode(summary.winnerCountryCode || summary.countryCode);
  const playerCountry = getCountryByCode(summary.countryCode);
  const payout = summary.payoutSummary;

  // Smooth metric count-up
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAnimScore(summary.score);
      setAnimPeak(summary.peakPct);
      return;
    }

    const start = performance.now();
    const dur = 680;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setAnimScore(Math.round(summary.score * eased));
      setAnimPeak(summary.peakPct * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [summary.score, summary.peakPct]);

  // Winner confetti animation canvas
  useEffect(() => {
    if (!hasWinnerCelebration) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = confettiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = [spotlightSkin.fill, spotlightSkin.accent, '#F59E0B', '#10B981', '#3B82F6', '#EC4899'];
    const count = summary.won ? 110 : 60;
    const pieces = Array.from({ length: count }, (_, idx) => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.42 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 580,
      vy: -240 - Math.random() * 440,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 11,
      color: palette[idx % palette.length],
      alpha: 1,
    }));

    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - prev) / 1000);
      prev = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let aliveCount = 0;
      for (const p of pieces) {
        p.vy += 680 * dt;
        p.vx *= 0.99;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        if (p.y > canvas.height * 0.78) {
          p.alpha = Math.max(0, p.alpha - dt * 1.6);
        }
        if (p.alpha > 0.02 && p.y < canvas.height + 40) {
          aliveCount++;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (aliveCount > 0) {
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [hasWinnerCelebration, summary.won, spotlightSkin.fill, spotlightSkin.accent]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4">
      {hasWinnerCelebration && (
        <canvas
          ref={confettiRef}
          className="pointer-events-none fixed inset-0 z-50 h-full w-full"
        />
      )}

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="scroll-touch relative z-40 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Winner Celebration Banner / Header */}
        <div className="flex items-center gap-4">
          <div className="relative flex shrink-0 items-center justify-center">
            {summary.won && (
              <motion.div
                initial={{ scale: 0.7, opacity: 0.8 }}
                animate={{ scale: [1, 1.32, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full border-2"
                style={{ borderColor: spotlightSkin.fill }}
              />
            )}
            <SkinAvatarSvg skinId={summary.skinId} size={54} />
            {summary.won && (
              <motion.span
                initial={{ y: -14, rotate: -18, scale: 0 }}
                animate={{ y: -4, rotate: [-6, 6, -6], scale: 1 }}
                transition={{
                  scale: { type: 'spring', stiffness: 400, damping: 16, delay: 0.1 },
                  rotate: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
                }}
                className="absolute -top-3.5 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md"
              >
                <Crown className="h-4 w-4 fill-current" />
              </motion.span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {summary.won ? 'Arena Champion!' : 'Match Over'}
            </h2>
            <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {playerCountry.flag} {summary.playerName} · {summary.reason}
            </p>
          </div>
        </div>

        {/* Multiplayer Winner Spotlight if another player won */}
        {!summary.won && summary.winnerName && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 dark:border-amber-800/60 dark:bg-amber-950/40"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Crown className="h-4 w-4 shrink-0 text-amber-500" />
              <SkinAvatarSvg skinId={spotlightSkin.id} size={28} />
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {spotlightCountry.flag} {summary.winnerName}
                </div>
                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                  Match Winner
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Wager & Side-Bet Settlement Summary */}
        {payout && (payout.totalPotKes > 0 || payout.sideBetPotKes > 0) && (
          <div className="mt-4 space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                <Banknote className="h-4 w-4" /> M-Pesa Wager Settlement
              </span>
              {payout.settledByAdmin && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  Admin Settled
                </span>
              )}
            </div>

            {payout.totalPotKes > 0 && (
              <div className="space-y-1 rounded-lg bg-white/90 p-2.5 dark:bg-slate-900/90">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="truncate">
                    1st · {payout.winnerName}
                  </span>
                  <span className="font-mono-num text-emerald-600 dark:text-emerald-400">
                    +KES {payout.winnerPayoutKes.toLocaleString()}
                  </span>
                </div>
                {payout.runnerUpName && (payout.runnerUpPayoutKes || 0) > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="truncate">2nd · {payout.runnerUpName}</span>
                    <span className="font-mono-num font-semibold">
                      +KES {payout.runnerUpPayoutKes?.toLocaleString()}
                    </span>
                  </div>
                )}
                {payout.hostFeeKes > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Admin Room Cut</span>
                    <span className="font-mono-num">KES {payout.hostFeeKes.toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}

            {payout.sideBetWinners.length > 0 && (
              <div className="space-y-1 rounded-lg bg-white/90 p-2.5 dark:bg-slate-900/90">
                <div className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                  Winning Side Bets (Pool: KES {payout.sideBetPotKes.toLocaleString()})
                </div>
                {payout.sideBetWinners.map((w, i) => (
                  <div key={`${w.bettorName}_${i}`} className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {w.bettorName} (staked {w.stakedKes} on {w.targetPlayerName})
                    </span>
                    <span className="shrink-0 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                      +KES {w.wonKes.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Stat Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">Peak Territory</div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-blue-600 dark:text-blue-400">
              {animPeak.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">Final Score</div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
              {animScore.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">Lines Cut</div>
            <div className="mt-0.5 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
              {summary.kills}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">Survived</div>
            <div className="mt-0.5 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
              {summary.survivalSeconds}s
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onPlayAgain();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <RotateCcw className="h-4 w-4" />
            Play Again
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenLeaderboard();
              }}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onExitToMenu();
              }}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Home className="h-3.5 w-3.5" />
              Main Menu
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
