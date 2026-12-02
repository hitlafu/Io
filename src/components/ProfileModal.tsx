import React, { useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Edit3,
  Trophy,
  Flame,
  Percent,
  ShieldCheck,
  LogOut,
  LogIn,
  UserPlus,
  Coins,
  Award,
  Sparkles,
  Check,
  Palette,
  Tv,
} from 'lucide-react';
import { COUNTRIES, getCountryByCode } from '../shared/countries';
import { getSkinById, SKINS } from '../shared/skins';
import { BADGES_META } from '../shared/badges';
import { PlayerAccountSummary } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';
import {
  getLevelProgress,
  GuestStats,
  loginPlayerAccount,
  logoutPlayerAccount,
  registerPlayerAccount,
} from '../game/account';
import { getAdConfig, loadLocalAdStats } from '../game/ads';

interface ProfileModalProps {
  profile: { name: string; countryCode: string; skinId: string };
  account: PlayerAccountSummary | null;
  guestStats: GuestStats;
  authToken: string | null;
  isOnline: boolean;
  onUpdateLocalProfile: (name: string, countryCode: string, skinId: string) => void;
  onAuthSuccess: (token: string, account: PlayerAccountSummary) => void;
  onSignedOut: () => void;
  onOpenSkins: () => void;
  onWatchRewardedAd: () => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  account,
  guestStats,
  authToken,
  isOnline,
  onUpdateLocalProfile,
  onAuthSuccess,
  onSignedOut,
  onOpenSkins,
  onWatchRewardedAd,
  onClose,
}) => {
  const [editing, setEditing] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const activeStats = account || guestStats;
  const xpInfo = getLevelProgress(activeStats.xp);
  const winRate =
    activeStats.gamesPlayed > 0
      ? Math.round((activeStats.wins / activeStats.gamesPlayed) * 100)
      : 0;
  const activeSkin = getSkinById(profile.skinId);
  const activeCountry = getCountryByCode(profile.countryCode);
  const adConfig = getAdConfig();
  const localAdStats = loadLocalAdStats();

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playUiClick();
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      if (authTab === 'register') {
        const res = await registerPlayerAccount({
          username: usernameInput,
          password: passwordInput,
          nickname: profile.name || usernameInput,
          countryCode: profile.countryCode,
          skinId: profile.skinId,
        });
        onAuthSuccess(res.token, res.account);
        setPasswordInput('');
        setAuthInfo('Account created! Your high scores, badges & unlocked skills are now saved.');
      } else {
        const res = await loginPlayerAccount({
          username: usernameInput,
          password: passwordInput,
        });
        onAuthSuccess(res.token, res.account);
        setPasswordInput('');
        setAuthInfo(`Welcome back, ${res.account.nickname}!`);
      }
    } catch (err) {
      setAuthError((err as Error).message || 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    soundEngine.playUiClick();
    await logoutPlayerAccount(authToken);
    onSignedOut();
    setAuthInfo('Signed out. You can log back in anytime.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 text-xs font-bold text-white transition-colors hover:bg-white/15"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <h2 className="font-display text-lg font-extrabold tracking-tight text-white">
            My Profile & Badges
          </h2>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setEditing((v) => !v);
            }}
            aria-label="Edit profile"
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              editing
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-white/15 bg-white/8 text-violet-100 hover:bg-white/15'
            }`}
          >
            {editing ? <Check className="h-4 w-4" /> : <Edit3 className="h-4 w-4" />}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="scroll-touch min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Player Identity Card */}
          <div className="flex flex-col gap-4 rounded-2xl border border-violet-300/20 bg-white/7 p-4 sm:flex-row sm:items-center">
            <div className="relative mx-auto flex shrink-0 items-center justify-center sm:mx-0">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-amber-400 shadow-lg"
                style={{
                  background:
                    'radial-gradient(circle at 30% 30%, #4C1D95 0%, #1E104E 100%)',
                }}
              >
                <SkinAvatarSvg skinId={profile.skinId} size={46} />
              </div>
              <span className="absolute -top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md">
                <Crown className="h-4 w-4 fill-current" />
              </span>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="text-base leading-none">{activeCountry.flag}</span>
                <span className="font-display truncate text-xl font-extrabold text-white">
                  {profile.name || 'Player'}
                </span>
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-mono-num text-xs font-extrabold text-amber-300">
                  Lv.{xpInfo.level}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-violet-200/85 sm:justify-start">
                <span>
                  {account ? `@${account.username} · Saved Account` : 'Guest Profile (Local Only)'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
                  <Coins className="h-3.5 w-3.5" />
                  {activeStats.coins.toLocaleString()} Pts
                </span>
                <span>·</span>
                <span className="font-mono-num text-cyan-300">
                  {activeStats.unlockedSkins.length}/{SKINS.length} Fighters
                </span>
              </div>

              {/* XP Bar */}
              <div className="mt-2.5">
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-white/10 bg-[#0D0526]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 transition-[width] duration-300"
                    style={{ width: `${xpInfo.pct}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between font-mono-num text-[11px] font-semibold text-violet-200/80">
                  <span>Rank Level {xpInfo.level}</span>
                  <span>
                    {xpInfo.currentLevelXp.toLocaleString()} / {xpInfo.nextLevelXp.toLocaleString()} XP
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Inline Edit Profile Fields */}
          {editing && (
            <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-[#120732] p-4">
              <div className="text-xs font-bold text-amber-300">Edit Player Details</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-violet-200">Nickname</label>
                  <input
                    type="text"
                    maxLength={16}
                    value={profile.name}
                    onChange={(e) =>
                      onUpdateLocalProfile(e.target.value, profile.countryCode, profile.skinId)
                    }
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#1E104E] px-3 text-sm font-semibold text-white outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-violet-200">Country</label>
                  <select
                    value={profile.countryCode}
                    onChange={(e) =>
                      onUpdateLocalProfile(profile.name, e.target.value, profile.skinId)
                    }
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#1E104E] px-3 text-xs font-semibold text-white outline-none focus:border-amber-400"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code} className="bg-[#170B3D] text-white">
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenSkins();
                }}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/8 text-xs font-bold text-white hover:bg-white/14"
              >
                <Palette className="h-4 w-4" style={{ color: activeSkin.fill }} />
                <span>Ranked Skills Store ({activeSkin.name})</span>
              </button>
            </div>
          )}

          {/* 3 Primary Arcade Stat Tiles + Peak High Score Row */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-white/12 bg-white/6 p-3 text-center">
              <Trophy className="mx-auto h-5 w-5 text-amber-400" />
              <div className="mt-1 font-mono-num text-xl font-extrabold text-white">
                {activeStats.gamesPlayed}
              </div>
              <div className="text-[11px] font-medium text-violet-200/80">Games</div>
            </div>
            <div className="rounded-2xl border border-white/12 bg-white/6 p-3 text-center">
              <Percent className="mx-auto h-5 w-5 text-emerald-400" />
              <div className="mt-1 font-mono-num text-xl font-extrabold text-white">
                {winRate}%
              </div>
              <div className="text-[11px] font-medium text-violet-200/80">Win Rate</div>
            </div>
            <div className="rounded-2xl border border-white/12 bg-white/6 p-3 text-center">
              <Flame className="mx-auto h-5 w-5 text-orange-400" />
              <div className="mt-1 font-mono-num text-xl font-extrabold text-white">
                {activeStats.bestWinStreak}
              </div>
              <div className="text-[11px] font-medium text-violet-200/80">Best Streak</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex items-center justify-between rounded-2xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-sky-200">Best Area</span>
              <span className="font-mono-num text-base font-extrabold text-sky-300">
                {activeStats.bestPct.toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-amber-200">High Score</span>
              <span className="font-mono-num text-base font-extrabold text-amber-300">
                {activeStats.bestScore.toLocaleString()}
              </span>
            </div>
          </div>

          {/* 14 Rank & Skill Badges Collection */}
          <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                <Award className="h-4 w-4 text-amber-400" />
                Rank Badges ({activeStats.achievements.length}/{BADGES_META.length})
              </span>
              <span className="text-[11px] text-violet-200/75">Earn bonus Points per badge!</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {BADGES_META.map((badge) => {
                const earned = activeStats.achievements.includes(badge.id);
                return (
                  <div
                    key={badge.id}
                    title={`${badge.desc} (+${badge.rewardCoins} Pts)`}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center transition-all ${
                      earned
                        ? 'border-amber-400/50 bg-amber-400/15 opacity-100 shadow-sm'
                        : 'border-white/10 bg-[#120732]/70 opacity-50'
                    }`}
                  >
                    <Sparkles
                      className="h-4 w-4"
                      style={{ color: earned ? badge.color : '#94A3B8' }}
                    />
                    <span className="mt-1 truncate text-[10px] font-extrabold text-white">
                      {badge.label}
                    </span>
                    <span className="mt-0.5 text-[9px] text-violet-200/75">{badge.desc}</span>
                    <span className="mt-1 rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-amber-300">
                      +{badge.rewardCoins} Pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ad Rewards & Monetization Card */}
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                  <Tv className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-display text-xs font-extrabold text-white">
                    Ad Rewards & Monetization
                  </div>
                  <div className="text-[11px] text-emerald-200/85">
                    Watched {activeStats.adRewardsCount} reward ads (+
                    {activeStats.adCoinsEarned.toLocaleString()} Pts) · {localAdStats.impressions} ad views
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onWatchRewardedAd();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-400 px-3 font-display text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Coins className="h-3.5 w-3.5" />
                <span>Watch Ad (+150 Pts)</span>
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-violet-200/80">
              {adConfig.isLiveAdSenseConfigured
                ? `Connected to Google AdSense (${adConfig.adsenseClientId}) — live ad revenue active on match launch, post-match, and banner placements.`
                : 'To earn real money from ads when hosting, add your Google AdSense Publisher ID (VITE_ADSENSE_CLIENT_ID) and slot IDs in your deployment environment variables.'}
            </p>
          </div>

          {/* Account Save / Log In Section */}
          <div className="rounded-2xl border border-violet-300/20 bg-[#130835] p-4">
            {account ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Signed in as @{account.username} · High Scores & Skills Saved</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 px-3 text-xs font-bold text-red-200 transition-colors hover:bg-red-500/25"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Log Out</span>
                  </button>
                </div>

                {account.recentMatches.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-violet-200/80">
                      Recent Saved Matches
                    </div>
                    <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                      {account.recentMatches.slice(0, 5).map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-xl border border-white/8 bg-white/5 px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                m.won ? 'bg-emerald-400' : 'bg-violet-400'
                              }`}
                            />
                            <span className="font-semibold capitalize text-white">
                              {m.mode} {m.won ? 'Win' : ''}
                            </span>
                            <span className="font-mono-num text-[11px] text-violet-200/80">
                              {m.kills} cuts
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono-num">
                            <span className="font-bold text-sky-300">
                              {m.territoryPct.toFixed(1)}%
                            </span>
                            <span className="font-bold text-amber-300">
                              {m.score.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      Save High Scores, Badges & Unlocked Skills
                    </div>
                    <p className="text-[11px] text-violet-200/80">
                      Create an account or log in to keep your Ranked progress across devices.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0C0424] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setAuthTab('login');
                      setAuthError(null);
                    }}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                      authTab === 'login'
                        ? 'bg-violet-600 text-white'
                        : 'text-violet-200/75 hover:text-white'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Log In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setAuthTab('register');
                      setAuthError(null);
                    }}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                      authTab === 'register'
                        ? 'bg-emerald-600 text-white'
                        : 'text-violet-200/75 hover:text-white'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Create Account</span>
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      maxLength={20}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Username (e.g. cyber_ace)"
                      className="h-10 rounded-xl border border-white/15 bg-[#1E104E] px-3 text-xs font-semibold text-white outline-none placeholder:text-violet-300/50 focus:border-sky-400"
                    />
                    <input
                      type="password"
                      required
                      maxLength={100}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Password (min 4 chars)"
                      className="h-10 rounded-xl border border-white/15 bg-[#1E104E] px-3 text-xs font-semibold text-white outline-none placeholder:text-violet-300/50 focus:border-sky-400"
                    />
                  </div>

                  {authError && (
                    <p className="text-xs font-semibold text-red-300">{authError}</p>
                  )}
                  {authInfo && (
                    <p className="text-xs font-semibold text-emerald-300">{authInfo}</p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading || !isOnline}
                    className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl font-display text-sm font-extrabold text-white transition-all disabled:opacity-50 ${
                      authTab === 'register'
                        ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 shadow-[0_3px_0_#047857]'
                        : 'bg-gradient-to-b from-sky-400 to-blue-600 shadow-[0_3px_0_#1D4ED8]'
                    }`}
                  >
                    {authTab === 'register' ? (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>{authLoading ? 'Creating Account...' : 'Create & Save Profile'}</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="h-4 w-4" />
                        <span>{authLoading ? 'Signing In...' : 'Log In to Saved Profile'}</span>
                      </>
                    )}
                  </button>
                  {!isOnline && (
                    <p className="text-center text-[11px] text-amber-300">
                      Offline right now — Solo scores & skills save locally until back online.
                    </p>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
