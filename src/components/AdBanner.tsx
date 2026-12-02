import React, { useEffect } from 'react';
import { Coins, Tv, Sparkles } from 'lucide-react';
import { ensureAdSenseLoaded, getAdConfig } from '../game/ads';
import { soundEngine } from '../game/audio';

interface AdBannerProps {
  onWatchRewardedAd: () => void;
}

export const AdBanner: React.FC<AdBannerProps> = ({ onWatchRewardedAd }) => {
  const cfg = getAdConfig();

  useEffect(() => {
    if (cfg.isLiveAdSenseConfigured && cfg.bannerSlotId) {
      ensureAdSenseLoaded();
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        // ignore ad push errors
      }
    }
  }, [cfg.bannerSlotId, cfg.isLiveAdSenseConfigured]);

  if (cfg.isLiveAdSenseConfigured && cfg.bannerSlotId) {
    return (
      <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-violet-300/20 bg-[#120732]/90 p-2 text-center">
        <ins
          className="adsbygoogle"
          style={{ display: 'block' }}
          data-ad-client={cfg.adsenseClientId}
          data-ad-slot={cfg.bannerSlotId}
          data-ad-format="horizontal"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-[#15093A]/90 px-3 py-2 text-white shadow-md backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
          <Tv className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <span className="truncate">Sponsor Ad · Earn Points</span>
            <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-violet-200 uppercase">
              AD
            </span>
          </div>
          <p className="truncate text-[11px] text-violet-200/80">
            Watch quick ad for +150 Ranked Points
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          soundEngine.playUiClick();
          onWatchRewardedAd();
        }}
        className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-gradient-to-b from-amber-300 to-orange-500 px-2.5 font-display text-xs font-extrabold text-slate-950 shadow-[0_2px_0_#B45309] transition-all hover:brightness-105 sm:h-9 sm:px-3"
      >
        <Coins className="h-3.5 w-3.5" />
        <span>+150 Pts</span>
        <Sparkles className="h-3 w-3" />
      </button>
    </div>
  );
};
