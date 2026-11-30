import React, { useEffect, useState } from 'react';

interface LoadingScreenProps {
  onReady: () => void;
  arenaTheme: 'light' | 'dark';
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onReady, arenaTheme }) => {
  const [progress, setProgress] = useState(14);
  const [stageText, setStageText] = useState('Initializing territory grid');

  useEffect(() => {
    let cancelled = false;

    const runBoot = async () => {
      // Stage 1: Wait for fonts if available
      setProgress(35);
      setStageText('Loading typography & skins');
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise((r) => setTimeout(r, 600)),
          ]);
        }
      } catch {
        // ignore font API fallback
      }
      if (cancelled) return;

      // Stage 2: Check server & leaderboard health
      setProgress(70);
      setStageText('Connecting multiplayer relay');
      try {
        await Promise.race([
          fetch('/api/health').catch(() => null),
          new Promise((r) => setTimeout(r, 500)),
        ]);
      } catch {
        // offline solo fallback still ready
      }
      if (cancelled) return;

      setProgress(100);
      setStageText('Arena ready');
      setTimeout(() => {
        if (!cancelled) onReady();
      }, 280);
    };

    runBoot();
    return () => {
      cancelled = true;
    };
  }, [onReady]);

  const isDark = arenaTheme === 'dark';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 ${
        isDark ? 'bg-[#0B1120] text-slate-100' : 'bg-[#F3F5F9] text-slate-900'
      }`}
    >
      {/* Animated geometric territory capture emblem */}
      <div className="animate-float-slow mb-6">
        <svg width="88" height="88" viewBox="0 0 88 88" fill="none" aria-hidden="true">
          <rect x="8" y="14" width="32" height="32" rx="8" fill="#B91C1C" />
          <rect x="8" y="8" width="32" height="32" rx="8" fill="#EF4444" />
          <rect x="48" y="14" width="32" height="32" rx="8" fill="#1D4ED8" />
          <rect x="48" y="8" width="32" height="32" rx="8" fill="#2563EB" />
          <rect x="8" y="54" width="32" height="28" rx="8" fill="#047857" />
          <rect x="8" y="48" width="32" height="28" rx="8" fill="#10B981" />
          <rect x="48" y="54" width="32" height="28" rx="8" fill="#B45309" />
          <rect x="48" y="48" width="32" height="28" rx="8" fill="#F59E0B" />
          <circle cx="44" cy="44" r="10" fill={isDark ? '#0B1120' : '#FFFFFF'} />
          <circle cx="44" cy="44" r="5" fill="#2563EB" />
        </svg>
      </div>

      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
        ChromaLoop
      </h1>
      <p className={`mt-1.5 text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        {stageText}
      </p>

      <div
        className={`mt-6 h-2 w-60 overflow-hidden rounded-full ${
          isDark ? 'bg-slate-800' : 'bg-slate-200'
        }`}
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-[width] duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
