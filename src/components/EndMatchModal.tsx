import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Home,
  Trophy,
  Settings,
  Crown,
  Banknote,
  Coins,
  Sparkles,
  Tv,
  Award,
} from 'lucide-react';
import { motion } from 'motion/react';
import { getCountryByCode } from '../shared/countries';
import { getSkinById } from '../shared/skins';
import { BadgeMeta } from '../shared/badges';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl border border-violet-400/30 bg-gradient-to-b from-[#231156] to-[#120732] p-6 text-center text-white shadow-2xl">
        <h2 className="font-display text-2xl font-extrabold text-white">Game Paused</h2>
        <p className="mt-1 text-xs text-violet-200/80">
          Press Esc or Resume to return to the arena
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onResume();
            }}
            className="w-full rounded-2xl border border-amber-200/40 bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-4 py-3 font-display text-sm font-extrabold text-slate-950 shadow-[0_3px_0_#B45309] transition-all hover:brightness-105"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenSettings();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/15"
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-red-400/30 bg-red-500/15 px-4 py-2.5 text-sm font-bold text-red-200 transition-colors hover:bg-red-500/25"
          >
            <Home className="h-4 w-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndMatchModalProps {
  summary: MatchSummary;
  lastRewards?: { xpEarned: number; coinsEarned: number; newBadges?: BadgeMeta[] } | null;
  adBoostClaimed?: boolean;
  onWatchRewardedAd?: () => void;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onExitToMenu: () => void;
}

export const EndMatchModal: React.FC<EndMatchModalProps> = ({
  summary,
  lastRewards = null,
  adBoostClaimed = false,
  onWatchRewardedAd,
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

  const fallbackXp = Math.max(
    25,
    Math.round(summary.peakPct * 4 + summary.kills * 35 + (summary.won ? 220 : 40))
  );
  const fallbackCoins = Math.max(
    15,
    Math.round(summary.peakPct * 2 + summary.kills * 20 + (summary.won ? 150 : 20))
  );
  const xpEarned = lastRewards?.xpEarned ?? fallbackXp;
  const coinsEarned = lastRewards?.coinsEarned ?? fallbackCoins;
  const newBadges = lastRewards?.newBadges || [];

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

    const palette = [spotlightSkin.fill, spotlightSkin.accent, '#FACC15', '#10B981', '#38BDF8', '#EC4899'];
    const count = summary.won ? 110 : 55;
    const pieces = Array.from({ length: count }, (_, idx) => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.4 + (Math.random() - 0.5) * 60,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-4 backdrop-blur-xs">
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
        className="scroll-touch relative z-40 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-violet-300/25 bg-gradient-to-b from-[#2A1365] via-[#170B3D] to-[#11072F] p-5 text-white shadow-2xl sm:p-6"
      >
        {/* Crown + Victory Ribbon Banner */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-2 flex items-center justify-center">
            <Crown
              className={`h-11 w-11 drop-shadow-[0_4px_14px_rgba(250,204,21,0.7)] ${
                summary.won ? 'fill-amber-400 text-amber-200' : 'fill-violet-400 text-violet-200'
              }`}
            />
          </div>

          <div
            className={`w-full rounded-2xl px-4 py-2 font-display text-2xl font-extrabold tracking-wider uppercase shadow-lg ${
              summary.won
                ? 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-rose-500 text-white'
                : 'bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-700 text-white'
            }`}
          >
            {summary.won ? 'VICTORY!' : 'MATCH OVER'}
          </div>

          <p className="mt-2.5 text-sm font-bold text-white">
            You captured <span className="font-mono-num text-cyan-300">{animPeak.toFixed(1)}%</span> of the map
          </p>
          <p className="mt-0.5 text-xs text-violet-200/80">
            {playerCountry.flag} {summary.playerName} · {summary.reason}
          </p>

          {/* Reward Coins & XP Chips */}
          <div className="mt-3 flex items-center justify-center gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 font-mono-num text-xs font-extrabold text-amber-300">
              <Coins className="h-4 w-4 text-amber-400" />
              <span>+{coinsEarned} Pts</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300/35 bg-violet-500/20 px-3 py-1.5 font-mono-num text-xs font-extrabold text-violet-200">
              <Sparkles className="h-4 w-4 text-cyan-300" />
              <span>+{xpEarned} XP</span>
            </div>
          </div>

          {/* Newly Unlocked Badges Strip */}
          {newBadges.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {newBadges.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                >
                  <Award className="h-3.5 w-3.5 text-amber-300" />
                  <span>Badge: {b.label} (+{b.rewardCoins})</span>
                </span>
              ))}
            </div>
          )}

          {/* Rewarded Ad Bonus Button */}
          {onWatchRewardedAd && !adBoostClaimed && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onWatchRewardedAd();
              }}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/40 bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 font-display text-xs font-extrabold text-white shadow-[0_3px_0_#047857] transition-all hover:brightness-105"
            >
              <Tv className="h-4 w-4" />
              <span>Watch Quick Ad → +150 Bonus Points</span>
            </button>
          )}
          {adBoostClaimed && (
            <div className="mt-2.5 text-xs font-bold text-emerald-300">
              +150 Ad Bonus Points added to your account!
            </div>
          )}
        </div>

        {/* Multiplayer Winner Spotlight if another player won */}
        {!summary.won && summary.winnerName && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Crown className="h-4 w-4 shrink-0 text-amber-400" />
              <SkinAvatarSvg skinId={spotlightSkin.id} size={28} />
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">
                  {spotlightCountry.flag} {summary.winnerName}
                </div>
                <div className="text-[11px] text-amber-200">Match Winner</div>
              </div>
            </div>
          </div>
        )}

        {/* Wager Settlement */}
        {payout && (payout.totalPotKes > 0 || payout.sideBetPotKes > 0) && (
          <div className="mt-4 space-y-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                <Banknote className="h-4 w-4" /> M-Pesa Wager Settlement
              </span>
              {payout.settledByAdmin && (
                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  Admin Settled
                </span>
              )}
            </div>

            {payout.totalPotKes > 0 && (
              <div className="space-y-1 rounded-xl bg-[#0F0729]/80 p-2.5">
                <div className="flex items-center justify-between font-bold text-white">
                  <span className="truncate">1st · {payout.winnerName}</span>
                  <span className="font-mono-num text-emerald-300">
                    +KES {payout.winnerPayoutKes.toLocaleString()}
                  </span>
                </div>
                {payout.runnerUpName && (payout.runnerUpPayoutKes || 0) > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-violet-200">
                    <span className="truncate">2nd · {payout.runnerUpName}</span>
                    <span className="font-mono-num font-semibold">
                      +KES {payout.runnerUpPayoutKes?.toLocaleString()}
                    </span>
                  </div>
                )}
                {payout.hostFeeKes > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-violet-300/75">
                    <span>Admin Room Cut</span>
                    <span className="font-mono-num">KES {payout.hostFeeKes.toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}

            {payout.sideBetWinners.length > 0 && (
              <div className="space-y-1 rounded-xl bg-[#0F0729]/80 p-2.5">
                <div className="text-[11px] font-bold text-sky-300">
                  Winning Side Bets (Pool: KES {payout.sideBetPotKes.toLocaleString()})
                </div>
                {payout.sideBetWinners.map((w, i) => (
                  <div key={`${w.bettorName}_${i}`} className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-violet-100">
                      {w.bettorName} (staked {w.stakedKes} on {w.targetPlayerName})
                    </span>
                    <span className="shrink-0 font-mono-num font-bold text-emerald-300">
                      +KES {w.wonKes.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Stats */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/6 p-2.5 text-center">
            <div className="text-[10px] text-violet-200/75">Score</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-white">
              {animScore.toLocaleString()}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/6 p-2.5 text-center">
            <div className="text-[10px] text-violet-200/75">Cuts</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-white">
              {summary.kills}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/6 p-2.5 text-center">
            <div className="text-[10px] text-violet-200/75">Time</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-white">
              {summary.survivalSeconds}s
            </div>
          </div>
        </div>

        {/* Arcade Action Buttons */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onPlayAgain();
            }}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/40 bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-5 font-display text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#B45309] transition-all hover:brightness-105 active:translate-y-0.5"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenLeaderboard();
              }}
              className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/15 bg-white/10 px-3 font-display text-xs font-bold text-white transition-colors hover:bg-white/16"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onExitToMenu();
              }}
              className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-violet-300/30 bg-gradient-to-b from-violet-500 to-purple-700 px-3 font-display text-xs font-bold text-white shadow-[0_3px_0_#4C1D95] transition-all hover:brightness-110"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
