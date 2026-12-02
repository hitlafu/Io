export type AdPlacementKind = 'match_start' | 'match_end' | 'rewarded_boost';

export interface AdConfigState {
  adsenseClientId: string;
  bannerSlotId: string;
  interstitialSlotId: string;
  rewardedSlotId: string;
  isLiveAdSenseConfigured: boolean;
}

export interface LocalAdStats {
  impressions: number;
  rewardedWatched: number;
  bonusCoinsEarned: number;
}

const AD_STATS_KEY = 'chromaloop_ad_stats_v1';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
    adBreak?: (opts: Record<string, unknown>) => void;
    adConfig?: (opts: Record<string, unknown>) => void;
  }
}

const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-7782429591716061';

export function getAdConfig(): AdConfigState {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const clientId = (env.VITE_ADSENSE_CLIENT_ID || DEFAULT_ADSENSE_CLIENT_ID).trim();
  const bannerSlotId = (env.VITE_ADSENSE_SLOT_BANNER || '').trim();
  const interstitialSlotId = (env.VITE_ADSENSE_SLOT_INTERSTITIAL || '').trim();
  const rewardedSlotId = (env.VITE_ADSENSE_SLOT_REWARDED || '').trim();
  const validClient = /^ca-pub-\d{10,20}$/.test(clientId);

  return {
    adsenseClientId: validClient ? clientId : '',
    bannerSlotId: /^\d{6,16}$/.test(bannerSlotId) ? bannerSlotId : '',
    interstitialSlotId: /^\d{6,16}$/.test(interstitialSlotId) ? interstitialSlotId : '',
    rewardedSlotId: /^\d{6,16}$/.test(rewardedSlotId) ? rewardedSlotId : '',
    isLiveAdSenseConfigured: validClient,
  };
}

let adsScriptInjected = false;

function initGoogleAdGlobals() {
  try {
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak =
      window.adBreak ||
      function (o: Record<string, unknown>) {
        window.adsbygoogle?.push(o);
      };
    window.adConfig =
      window.adConfig ||
      function (o: Record<string, unknown>) {
        window.adsbygoogle?.push(o);
      };
    window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
  } catch {
    // ignore ad initialization errors
  }
}

export function ensureAdSenseLoaded(): boolean {
  const cfg = getAdConfig();
  if (!cfg.isLiveAdSenseConfigured || typeof document === 'undefined') {
    return false;
  }
  const existingScript = document.querySelector('script[src*="adsbygoogle.js"]');
  if (existingScript) {
    if (!adsScriptInjected) {
      adsScriptInjected = true;
      initGoogleAdGlobals();
    }
    return true;
  }
  if (!adsScriptInjected) {
    adsScriptInjected = true;
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      cfg.adsenseClientId
    )}`;
    script.setAttribute('data-ad-frequency-hint', '30s');
    script.onload = initGoogleAdGlobals;
    document.head.appendChild(script);
  }
  return true;
}

export function tryTriggerGoogleAdBreak(
  type: 'start' | 'next' | 'reward',
  name: string,
  callbacks: {
    onReadyReward?: (showAdFn: () => void) => void;
    onComplete?: (rewardGranted: boolean) => void;
  }
): boolean {
  const cfg = getAdConfig();
  if (!cfg.isLiveAdSenseConfigured || typeof window.adBreak !== 'function') {
    return false;
  }
  try {
    if (type === 'reward') {
      window.adBreak({
        type: 'reward',
        name,
        beforeReward: (showAdFn: () => void) => {
          callbacks.onReadyReward?.(showAdFn);
        },
        adDismissed: () => callbacks.onComplete?.(false),
        adViewed: () => callbacks.onComplete?.(true),
        adBreakDone: () => callbacks.onComplete?.(false),
      });
    } else {
      window.adBreak({
        type,
        name,
        adBreakDone: () => callbacks.onComplete?.(true),
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function loadLocalAdStats(): LocalAdStats {
  try {
    const raw = localStorage.getItem(AD_STATS_KEY);
    if (!raw) return { impressions: 0, rewardedWatched: 0, bonusCoinsEarned: 0 };
    const parsed = JSON.parse(raw);
    return {
      impressions: Number(parsed?.impressions) || 0,
      rewardedWatched: Number(parsed?.rewardedWatched) || 0,
      bonusCoinsEarned: Number(parsed?.bonusCoinsEarned) || 0,
    };
  } catch {
    return { impressions: 0, rewardedWatched: 0, bonusCoinsEarned: 0 };
  }
}

export function recordAdImpression(rewardedCoins = 0): LocalAdStats {
  const cur = loadLocalAdStats();
  cur.impressions += 1;
  if (rewardedCoins > 0) {
    cur.rewardedWatched += 1;
    cur.bonusCoinsEarned += rewardedCoins;
  }
  try {
    localStorage.setItem(AD_STATS_KEY, JSON.stringify(cur));
  } catch {
    // ignore storage errors
  }
  return cur;
}
