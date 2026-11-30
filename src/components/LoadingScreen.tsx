import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface LoadingScreenProps {
  onReady: () => void;
  arenaTheme: 'light' | 'dark';
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onReady }) => {
  const [progress, setProgress] = useState(14);
  const [stageText, setStageText] = useState('Mapping planetary orbits');
  const [fadingOut, setFadingOut] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    let cancelled = false;

    const runBoot = async () => {
      setProgress(38);
      setStageText('Loading 3D worlds & skins');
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

      setProgress(74);
      setStageText('Syncing live multiplayer relay');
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
      setStageText('Ready for launch');
      setTimeout(() => {
        if (cancelled) return;
        setFadingOut(true);
        setTimeout(() => {
          if (!cancelled) onReady();
        }, 260);
      }, 240);
    };

    runBoot();
    return () => {
      cancelled = true;
    };
  }, [onReady]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: fadingOut ? 0 : 1 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 text-slate-100"
      style={{
        background:
          'radial-gradient(circle at 50% 40%, #172554 0%, #090E1C 52%, #04060E 100%)',
      }}
    >
      {/* Subtle orbital ring backdrop */}
      <div className="relative mb-7 flex h-36 w-36 items-center justify-center">
        <motion.div
          aria-hidden="true"
          animate={reducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0 rounded-full border border-sky-400/25 border-t-sky-400/80"
        />
        <motion.div
          aria-hidden="true"
          animate={reducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-3.5 rounded-full border border-amber-400/20 border-b-amber-400/75"
        />
        <motion.div
          initial={reducedMotion ? undefined : { scale: 0.9, opacity: 0 }}
          animate={reducedMotion ? undefined : { scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-white/15 bg-slate-900/90 shadow-2xl"
        >
          <svg width="52" height="52" viewBox="0 0 88 88" fill="none" aria-hidden="true">
            <rect x="8" y="14" width="32" height="32" rx="8" fill="#B91C1C" />
            <rect x="8" y="8" width="32" height="32" rx="8" fill="#EF4444" />
            <rect x="48" y="14" width="32" height="32" rx="8" fill="#1D4ED8" />
            <rect x="48" y="8" width="32" height="32" rx="8" fill="#2563EB" />
            <rect x="8" y="54" width="32" height="28" rx="8" fill="#047857" />
            <rect x="8" y="48" width="32" height="28" rx="8" fill="#10B981" />
            <rect x="48" y="54" width="32" height="28" rx="8" fill="#B45309" />
            <rect x="48" y="48" width="32" height="28" rx="8" fill="#F59E0B" />
            <circle cx="44" cy="44" r="10" fill="#0B1120" />
            <circle cx="44" cy="44" r="5" fill="#38BDF8" />
          </svg>
        </motion.div>
      </div>

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        ChromaLoop
      </h1>
      <p className="mt-1.5 text-xs font-medium tracking-wide text-sky-200/80 sm:text-sm">
        {stageText}
      </p>

      <div className="mt-6 w-64 max-w-full">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-400">
          <span>3D Solar Arena</span>
          <span className="font-mono-num text-sky-300">{progress}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full border border-white/10 bg-slate-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-emerald-400 transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </motion.div>
  );
};
