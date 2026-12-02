import React, { useState } from 'react';
import {
  X,
  Check,
  Sparkles,
  Lock,
  Coins,
  ShieldCheck,
  Tv,
  Zap,
} from 'lucide-react';
import { isSkinUnlockedInRanked, SKINS } from '../shared/skins';
import { SkinCategory, SkinDefinition } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

interface SkinsModalProps {
  mode?: 'ranked' | 'private';
  selectedSkinId: string;
  coins: number;
  playerLevel: number;
  unlockedSkins: string[];
  onSelectSkin: (skinId: string) => void;
  onUnlockSkill: (skinId: string) => Promise<void> | void;
  onWatchAdForCoins?: () => void;
  onClose: () => void;
}

const CATEGORIES: SkinCategory[] = ['All', 'Classic', 'Cyber', 'Wild', 'Mythic'];

const TIER_STYLES: Record<SkinDefinition['powerTier'], string> = {
  1: 'bg-slate-500/25 text-slate-200 border-slate-400/30',
  2: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  3: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
  4: 'bg-purple-500/25 text-purple-200 border-purple-400/40',
  5: 'bg-amber-500/25 text-amber-300 border-amber-400/45',
};

function getPatternCss(skin: SkinDefinition): React.CSSProperties {
  const base = skin.fill;
  switch (skin.pattern) {
    case 'stripes':
      return {
        backgroundColor: base,
        backgroundImage:
          'repeating-linear-gradient(45deg, rgba(255,255,255,0.16) 0 4px, transparent 4px 12px)',
      };
    case 'dots':
      return {
        backgroundColor: base,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 2px, transparent 2px)',
        backgroundSize: '12px 12px',
      };
    case 'grid':
      return {
        backgroundColor: base,
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.16) 1px, transparent 1px)',
        backgroundSize: '12px 12px',
      };
    case 'checker':
      return {
        backgroundColor: base,
        backgroundImage:
          'conic-gradient(rgba(255,255,255,0.14) 90deg, transparent 90deg 180deg, rgba(255,255,255,0.14) 180deg 270deg, transparent 270deg)',
        backgroundSize: '14px 14px',
      };
    default:
      return { backgroundColor: base };
  }
}

export const SkinsModal: React.FC<SkinsModalProps> = ({
  mode = 'ranked',
  selectedSkinId,
  coins,
  playerLevel,
  unlockedSkins,
  onSelectSkin,
  onUnlockSkill,
  onWatchAdForCoins,
  onClose,
}) => {
  const [filter, setFilter] = useState<SkinCategory>('All');
  const [busySkinId, setBusySkinId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isPrivateFree = mode === 'private';
  const filtered = filter === 'All' ? SKINS : SKINS.filter((s) => s.category === filter);

  const handleCardAction = async (skin: SkinDefinition) => {
    soundEngine.playUiClick();
    setFeedback(null);

    if (isPrivateFree || isSkinUnlockedInRanked(skin, unlockedSkins, playerLevel)) {
      onSelectSkin(skin.id);
      return;
    }

    if (coins < skin.unlockPoints) {
      setFeedback(
        `Need ${skin.unlockPoints.toLocaleString()} pts to buy ${skin.name} (or reach Rank Lv.${skin.unlockLevel}). Play Ranked matches or watch an ad!`
      );
      return;
    }

    setBusySkinId(skin.id);
    try {
      await onUnlockSkill(skin.id);
      setFeedback(`Unlocked ${skin.name} (${skin.powerName})!`);
    } catch (err) {
      setFeedback((err as Error)?.message || 'Could not unlock skill');
    } finally {
      setBusySkinId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-violet-300/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
                {isPrivateFree ? 'Private Room Arsenal (All Free)' : 'Ranked Skills & Fighters Store'}
              </h2>
              <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-mono-num text-xs font-extrabold text-amber-300">
                Rank Lv.{playerLevel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-violet-200/80">
              Ordered Weak → Strong · Starter Tier I free, stronger skills unlock by Points or Rank Level
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isPrivateFree && (
              <div className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 font-mono-num text-xs font-extrabold text-amber-300">
                <Coins className="h-4 w-4 text-amber-400" />
                <span>{coins.toLocaleString()} Pts</span>
              </div>
            )}
            {onWatchAdForCoins && !isPrivateFree && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onWatchAdForCoins();
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 px-3 font-display text-xs font-extrabold text-white shadow-[0_2px_0_#047857] hover:brightness-105"
              >
                <Tv className="h-3.5 w-3.5" />
                <span>+150 Pts Ad</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close skins gallery"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-violet-100 transition-colors hover:bg-white/16"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Notice Strip */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-xs sm:px-5 ${
            isPrivateFree
              ? 'bg-emerald-500/15 text-emerald-200'
              : 'bg-sky-500/12 text-sky-100'
          }`}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            {isPrivateFree
              ? 'Private Rooms unlock all 14 fighters & Mythic skills for FREE!'
              : 'Earn Ranked Points in Solo AI or Public Arenas to buy stronger skills — Private rooms unlock everything free!'}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2.5 sm:px-5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(cat);
              }}
              className={`h-9 shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold transition-colors ${
                filter === cat
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-white/10 bg-white/6 text-violet-200 hover:bg-white/12'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="mx-4 mt-3 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 sm:mx-5">
            {feedback}
          </div>
        )}

        {/* Skins Grid (Ordered Weakest -> Strongest) */}
        <div className="scroll-touch min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((skin) => {
              const unlocked = isPrivateFree || isSkinUnlockedInRanked(skin, unlockedSkins, playerLevel);
              const active = skin.id === selectedSkinId && unlocked;
              const canAfford = coins >= skin.unlockPoints;
              const busy = busySkinId === skin.id;

              return (
                <div
                  key={skin.id}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border transition-all ${
                    active
                      ? 'border-amber-400 ring-2 ring-amber-400/40'
                      : unlocked
                      ? 'border-white/15 hover:border-violet-300/45'
                      : 'border-white/10 opacity-90 hover:border-amber-300/35'
                  }`}
                >
                  {/* Visual Preview Header */}
                  <div
                    className="relative flex h-20 items-center justify-center"
                    style={getPatternCss(skin)}
                  >
                    <div
                      className="absolute inset-x-0 bottom-0 h-1.5"
                      style={{ backgroundColor: skin.lip }}
                    />
                    <SkinAvatarSvg skinId={skin.id} size={42} className="drop-shadow-sm" />

                    {/* Tier Pill Top Left */}
                    <span
                      className={`absolute top-2 left-2 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs ${TIER_STYLES[skin.powerTier]}`}
                    >
                      Tier {skin.powerTier} · {skin.powerRankLabel}
                    </span>

                    {/* Equipped / Locked Indicator Top Right */}
                    {active ? (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    ) : !unlocked ? (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#0D0526]/85 text-amber-300 shadow-sm">
                        <Lock className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between bg-[#130835] p-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-extrabold text-white">
                          {skin.name}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-cyan-300">
                          <Zap className="h-3 w-3" /> {skin.strengthRating} PWR
                        </span>
                      </div>

                      {/* Strength Bar */}
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09031C]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-400 to-amber-400"
                          style={{ width: `${skin.strengthRating}%` }}
                        />
                      </div>

                      <div className="mt-2 flex items-center gap-1 text-xs font-bold text-amber-300">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>{skin.powerName}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-violet-200/80">
                        {skin.powerDesc}
                      </p>
                    </div>

                    <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5">
                      <div className="flex items-center justify-between text-[11px] text-violet-200/75">
                        <span>CD {skin.powerCooldown}s</span>
                        <span>
                          {isPrivateFree
                            ? 'Private Free'
                            : skin.unlockPoints === 0
                            ? 'Starter Free'
                            : `Lv.${skin.unlockLevel} or ${skin.unlockPoints} Pts`}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCardAction(skin)}
                        className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl font-display text-xs font-extrabold transition-all ${
                          active
                            ? 'bg-emerald-500 text-slate-950'
                            : unlocked
                            ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                            : canAfford
                            ? 'bg-gradient-to-b from-amber-300 to-orange-500 text-slate-950 shadow-[0_2px_0_#B45309] hover:brightness-105'
                            : 'border border-white/15 bg-white/8 text-violet-200 hover:bg-white/12'
                        }`}
                      >
                        {active ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Equipped</span>
                          </>
                        ) : unlocked ? (
                          <span>{isPrivateFree ? 'Use Free in Private' : 'Equip Fighter'}</span>
                        ) : busy ? (
                          <span>Unlocking...</span>
                        ) : (
                          <>
                            <Coins className="h-3.5 w-3.5" />
                            <span>
                              Buy {skin.unlockPoints.toLocaleString()} Pts
                              {!canAfford ? ` · Lv.${skin.unlockLevel}` : ''}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-white/10 px-4 py-3 sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="h-11 whitespace-nowrap rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 px-6 font-display text-sm font-extrabold text-white shadow-[0_3px_0_#1D4ED8] transition-all hover:brightness-105"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
