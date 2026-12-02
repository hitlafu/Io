import React, { useEffect, useState } from 'react';
import { Tv, Coins, Sparkles, FastForward, ShieldCheck, CheckCircle2 } from 'lucide-react';
import {
  AdPlacementKind,
  ensureAdSenseLoaded,
  getAdConfig,
  recordAdImpression,
  tryTriggerGoogleAdBreak,
} from '../game/ads';
import { soundEngine } from '../game/audio';

interface AdInterstitialModalProps {
  kind: AdPlacementKind;
  matchWon?: boolean;
  onComplete: (rewarded: boolean) => void;
}

const SPONSOR_CARDS = [
  {
    title: 'Cosmic Boost Energy',
    tagline: 'Power your territory runs & climb Ranked Divisions faster.',
    badge: 'SPONSORED AD',
    accent: '#F59E0B',
  },
  {
    title: 'Neon Arcade Pro',
    tagline: 'Upgrade to Mythic Nova Blast skins with your earned match points.',
    badge: 'PARTNER AD',
    accent: '#38BDF8',
  },
  {
    title: 'Orbit Arena League',
    tagline: 'Challenge friends free in Private Rooms or compete for Ranked Crowns.',
    badge: 'ARENA SPONSOR',
    accent: '#10B981',
  },
];

export const AdInterstitialModal: React.FC<AdInterstitialModalProps> = ({
  kind,
  matchWon,
  onComplete,
}) => {
  const cfg = getAdConfig();
  const totalSeconds = kind === 'rewarded_boost' ? 5 : kind === 'match_end' ? 4 : 3;
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [cardIndex] = useState(() => Math.floor(Math.random() * SPONSOR_CARDS.length));
  const [finished, setFinished] = useState(false);

  const card = SPONSOR_CARDS[cardIndex];
  const slotId = kind === 'rewarded_boost' ? cfg.rewardedSlotId : cfg.interstitialSlotId;

  useEffect(() => {
    ensureAdSenseLoaded();
    recordAdImpression(0);

    if (cfg.isLiveAdSenseConfigured && typeof window !== 'undefined') {
      if (slotId) {
        try {
          window.adsbygoogle = window.adsbygoogle || [];
          window.adsbygoogle.push({});
        } catch {
          // ignore ad push errors
        }
      }
      tryTriggerGoogleAdBreak(
        kind === 'rewarded_boost' ? 'reward' : kind === 'match_start' ? 'start' : 'next',
        kind,
        {
          onReadyReward: (show) => show(),
          onComplete: (granted) => {
            if (kind === 'rewarded_boost' && granted) {
              recordAdImpression(150);
              onComplete(true);
            }
          },
        }
      );
    }
  }, [cfg.isLiveAdSenseConfigured, kind, onComplete, slotId]);

  useEffect(() => {
    if (secondsLeft <= 0) {
      setFinished(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const progressPct = Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100);

  const headerTitle =
    kind === 'match_start'
      ? 'Match Launch Sponsor Break'
      : kind === 'rewarded_boost'
      ? 'Watch Ad for +150 Bonus Points'
      : matchWon
      ? 'Victory Sponsor Break'
      : 'Post-Match Sponsor Break';

  const handleFinish = (claimReward: boolean) => {
    soundEngine.playUiClick();
    if (claimReward) {
      recordAdImpression(150);
    }
    onComplete(claimReward);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#060212]/90 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-violet-300/30 bg-gradient-to-b from-[#231059] via-[#150938] to-[#0D0526] text-white shadow-2xl">
        {/* Top Ad Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
              <Tv className="h-4 w-4" />
            </span>
            <div>
              <div className="font-display text-xs font-extrabold text-white">{headerTitle}</div>
              <div className="text-[10px] font-bold tracking-wider text-violet-300/80 uppercase">
                {cfg.isLiveAdSenseConfigured ? 'Google AdSense Network' : card.badge}
              </div>
            </div>
          </div>

          {kind !== 'rewarded_boost' || finished ? (
            <button
              type="button"
              disabled={!finished}
              onClick={() => handleFinish(kind === 'rewarded_boost')}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-extrabold transition-all ${
                finished
                  ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                  : 'border border-white/15 bg-white/8 text-violet-200 opacity-75'
              }`}
            >
              {finished ? (
                <>
                  {kind === 'rewarded_boost' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <FastForward className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {kind === 'rewarded_boost'
                      ? 'Claim +150 Pts'
                      : kind === 'match_start'
                      ? 'Enter Arena'
                      : 'Continue'}
                  </span>
                </>
              ) : (
                <span className="font-mono-num">Skip in {secondsLeft}s</span>
              )}
            </button>
          ) : (
            <span className="rounded-xl border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 font-mono-num text-xs font-extrabold text-amber-300">
              Reward in {secondsLeft}s
            </span>
          )}
        </div>

        {/* Ad Content Body */}
        <div className="p-5">
          {cfg.isLiveAdSenseConfigured && slotId ? (
            <div className="flex min-h-[200px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#0A031E]">
              <ins
                className="adsbygoogle"
                style={{ display: 'block', width: '100%', minHeight: '200px' }}
                data-ad-client={cfg.adsenseClientId}
                data-ad-slot={slotId}
                data-ad-format="auto"
                data-full-width-responsive="true"
              />
            </div>
          ) : (
            <div
              className="relative overflow-hidden rounded-2xl border border-white/15 p-5"
              style={{
                background:
                  'radial-gradient(circle at 20% 20%, rgba(168,85,247,0.38), rgba(13,5,38,0.95) 75%)',
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase"
                  style={{ backgroundColor: `${card.accent}25`, color: card.accent }}
                >
                  {card.badge}
                </span>
                <Sparkles className="h-4 w-4 text-amber-300" />
              </div>

              <h3 className="mt-3 font-display text-xl font-extrabold text-white">{card.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-violet-100/85">{card.tagline}</p>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0420]/80 px-3 py-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {kind === 'match_start'
                    ? 'Arena paused safely during ad'
                    : 'Ad revenue supports free servers'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
                  <Coins className="h-3.5 w-3.5" />
                  {kind === 'rewarded_boost' ? '+150 Pts' : 'Free Play'}
                </span>
              </div>
            </div>
          )}

          {/* Countdown Bar */}
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#09031C]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-[width] duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-violet-200/75">
              <span>
                {finished
                  ? kind === 'rewarded_boost'
                    ? 'Reward ready! Tap Claim +150 Pts.'
                    : 'Ready to continue.'
                  : 'Supporting ChromaLoop servers...'}
              </span>
              {kind === 'rewarded_boost' && !finished && (
                <button
                  type="button"
                  onClick={() => handleFinish(false)}
                  className="font-semibold text-violet-300 underline hover:text-white"
                >
                  Cancel (No Bonus)
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
