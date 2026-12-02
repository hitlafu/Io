import { useCallback, useEffect, useState } from 'react';
import { LeaderboardEntry } from '../shared/types';

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface EarlyPromptWindow extends Window {
  __chromaloopInstallPrompt?: BeforeInstallPromptEvent | null;
}

const OFFLINE_LEADERBOARD_KEY = 'chromaloop_offline_leaderboard_v1';

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return online;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return (window as EarlyPromptWindow).__chromaloopInstallPrompt || null;
  });

  const [isInstalled, setIsInstalled] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(display-mode: standalone)')?.matches ||
        (window.navigator as { standalone?: boolean }).standalone === true
      : false
  );

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      (window as EarlyPromptWindow).__chromaloopInstallPrompt = evt;
      setDeferredPrompt(evt);
    };

    const readyHandler = () => {
      const captured = (window as EarlyPromptWindow).__chromaloopInstallPrompt;
      if (captured) setDeferredPrompt(captured);
    };

    const installedHandler = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (window as EarlyPromptWindow).__chromaloopInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('chromaloop-install-ready', readyHandler);
    window.addEventListener('appinstalled', installedHandler);

    const media = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) setIsInstalled(true);
    };
    media?.addEventListener?.('change', onDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('chromaloop-install-ready', readyHandler);
      window.removeEventListener('appinstalled', installedHandler);
      media?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    const target =
      deferredPrompt ||
      (typeof window !== 'undefined' ? (window as EarlyPromptWindow).__chromaloopInstallPrompt : null);
    if (!target) return false;
    await target.prompt();
    const { outcome } = await target.userChoice;
    setDeferredPrompt(null);
    if (typeof window !== 'undefined') {
      (window as EarlyPromptWindow).__chromaloopInstallPrompt = null;
    }
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    return outcome === 'accepted';
  }, [deferredPrompt]);

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isInIframe,
    isIos,
    promptInstall,
  };
}

export function loadOfflineLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(OFFLINE_LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineScore(entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>): LeaderboardEntry {
  const full: LeaderboardEntry = {
    ...entry,
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  try {
    const existing = loadOfflineLeaderboard();
    const merged = [full, ...existing]
      .sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score)
      .slice(0, 50);
    localStorage.setItem(OFFLINE_LEADERBOARD_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return full;
}
