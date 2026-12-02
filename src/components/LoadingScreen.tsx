import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Play,
  Bot,
  BookOpen,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Crown,
  Lightbulb,
  SlidersHorizontal,
} from 'lucide-react';
import { soundEngine } from '../game/audio';

interface LoadingScreenProps {
  onReady: () => void;
  onQuickSoloOffline?: () => void;
  onOpenGuide?: (tab?: 'rules' | 'skills') => void;
  onOpenSettings?: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  isOnline?: boolean;
  arenaTheme: 'light' | 'dark';
}

const LOADING_TIPS = [
  'Tip: Keep expanding your territory and curve back cleanly to seal your loop!',
  'Tip: While inside your own color border, enemies cannot eliminate you.',
  'Tip: Reach 92%+ territory to automatically sweep the remaining 100% map!',
  'Tip: Double-tap or press E to unleash your skin’s unique tactical skill.',
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  onReady,
  onQuickSoloOffline,
  onOpenGuide,
  onOpenSettings,
  soundEnabled = true,
  onToggleSound,
  isOnline = true,
}) => {
  const [progress, setProgress] = useState(22);
  const [tipIndex, setTipIndex] = useState(0);
  const [bootComplete, setBootComplete] = useState(false);
  const [relayOnline, setRelayOnline] = useState<boolean | null>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 2800);
    return () => window.clearInterval(tipTimer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const runBoot = async () => {
      setProgress(52);
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise((r) => setTimeout(r, 450)),
          ]);
        }
      } catch {
        // ignore font API fallback
      }
      if (cancelled) return;

      setProgress(82);
      try {
        const res = await Promise.race([
          fetch('/api/health').catch(() => null),
          new Promise<null>((r) => setTimeout(() => r(null), 500)),
        ]);
        if (!cancelled) {
          setRelayOnline(Boolean(res && 'ok' in res && res.ok));
        }
      } catch {
        if (!cancelled) setRelayOnline(false);
      }
      if (cancelled) return;

      setProgress(100);
      setBootComplete(true);
    };

    runBoot();
    return () => {
      cancelled = true;
    };
  }, []);

  const triggerLaunch = (callback: () => void) => {
    soundEngine.playUiClick();
    setFadingOut(true);
    setTimeout(() => {
      callback();
    }, 170);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!bootComplete) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerLaunch(onReady);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bootComplete, onReady]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: fadingOut ? 0 : 1 }}
      transition={{ duration: 0.17 }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto px-4 py-6 text-white"
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #431896 0%, #1C0C47 52%, #0B0524 100%)',
      }}
    >
      {/* Subtle Cosmic Grid Floor Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(168,85,247,0.35) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          maskImage: 'linear-gradient(to top, black 0%, transparent 100%)',
        }}
      />

      <div className="relative w-full max-w-xl rounded-3xl border border-violet-300/25 bg-[#15093A]/88 p-5 shadow-2xl backdrop-blur-md sm:p-7">
        {/* Top Utility Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-semibold text-violet-100">
            {isOnline && relayOnline !== false ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>
              {!isOnline || relayOnline === false ? 'Offline AI Ready' : 'Live Servers Ready'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onToggleSound && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onToggleSound();
                }}
                aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white transition-colors hover:bg-white/15"
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenSettings();
                }}
                aria-label="Open settings"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white transition-colors hover:bg-white/15"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Crown Logo + Cosmic Arcade Cube Hero */}
        <div className="mt-4 flex flex-col items-center text-center">
          <div className="relative inline-flex flex-col items-center">
            <Crown className="mb-1 h-8 w-8 fill-amber-400 text-amber-300 drop-shadow-[0_2px_10px_rgba(251,191,36,0.65)]" />
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_0_rgba(15,6,48,0.9)] sm:text-5xl">
              ChromaLoop
            </h1>
            <p className="mt-1 text-xs font-bold tracking-wide text-sky-300 sm:text-sm">
              Capture · Grow · Dominate
            </p>
          </div>

          {/* Animated Arcade Cube Chase Scene */}
          <motion.div
            animate={reducedMotion ? undefined : { y: [0, -5, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="my-5 flex items-center justify-center"
          >
            <svg width="240" height="106" viewBox="0 0 240 106" fill="none" aria-hidden="true">
              {/* Neon territory tiles */}
              <polygon points="24,84 68,68 112,84 68,100" fill="#2563EB" fillOpacity="0.6" stroke="#60A5FA" strokeWidth="1.5" />
              <polygon points="72,84 116,68 160,84 116,100" fill="#F59E0B" fillOpacity="0.7" stroke="#FCD34D" strokeWidth="1.5" />
              <polygon points="120,84 164,68 208,84 164,100" fill="#EC4899" fillOpacity="0.65" stroke="#F472B6" strokeWidth="1.5" />

              {/* Speed trail */}
              <path d="M28 60 L96 54" stroke="#FBBF24" strokeWidth="7" strokeLinecap="round" strokeOpacity="0.7" />
              <path d="M40 70 L94 64" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.6" />

              {/* Rival Blue Cube */}
              <rect x="24" y="42" width="30" height="30" rx="8" fill="#1D4ED8" />
              <rect x="24" y="38" width="30" height="30" rx="8" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1.5" />
              <circle cx="34" cy="52" r="2.8" fill="#FFFFFF" />
              <circle cx="44" cy="52" r="2.8" fill="#FFFFFF" />

              {/* Hero Gold Crowned Cube */}
              <rect x="92" y="30" width="46" height="46" rx="11" fill="#D97706" />
              <rect x="92" y="24" width="46" height="46" rx="11" fill="#FBBF24" stroke="#FEF08A" strokeWidth="2" />
              <polygon points="103,23 108,11 115,18 122,11 127,23" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.5" />
              <circle cx="107" cy="45" r="3.8" fill="#1E1B4B" />
              <circle cx="123" cy="45" r="3.8" fill="#1E1B4B" />
              <path d="M107 55 Q115 61 123 55" stroke="#1E1B4B" strokeWidth="2.6" strokeLinecap="round" />

              {/* Rival Pink & Green Cubes */}
              <rect x="164" y="38" width="28" height="28" rx="7" fill="#BE185D" />
              <rect x="164" y="34" width="28" height="28" rx="7" fill="#EC4899" stroke="#F9A8D4" strokeWidth="1.5" />
              <circle cx="174" cy="47" r="2.5" fill="#FFFFFF" />
              <circle cx="183" cy="47" r="2.5" fill="#FFFFFF" />

              <rect x="198" y="46" width="24" height="24" rx="6" fill="#047857" />
              <rect x="198" y="42" width="24" height="24" rx="6" fill="#10B981" stroke="#6EE7B7" strokeWidth="1.5" />
              <circle cx="206" cy="53" r="2.2" fill="#FFFFFF" />
              <circle cx="214" cy="53" r="2.2" fill="#FFFFFF" />
            </svg>
          </motion.div>
        </div>

        {/* Glowing Progress Bar + Tip */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
            <span className="text-violet-200">
              {bootComplete ? 'Arena Console Ready' : 'Loading planetary arenas & offline AI...'}
            </span>
            <span className="font-mono-num text-cyan-300">{progress}%</span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full border border-white/15 bg-[#0C0422] p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 shadow-[0_0_12px_rgba(34,211,238,0.7)] transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-xs text-violet-200/90">
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>{LOADING_TIPS[tipIndex]}</span>
          </div>
        </div>

        {/* Tactile Console Action Buttons */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={!bootComplete}
            onClick={() => triggerLaunch(onReady)}
            className="flex h-13 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-2xl border border-amber-200/40 bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-5 font-display text-base font-extrabold text-slate-950 shadow-[0_4px_0_#B45309] transition-all hover:brightness-105 active:translate-y-0.5 disabled:opacity-55"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Play Now</span>
          </button>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {onQuickSoloOffline && (
              <button
                type="button"
                disabled={!bootComplete}
                onClick={() => triggerLaunch(onQuickSoloOffline)}
                className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400 to-emerald-600 px-3 font-display text-xs font-extrabold text-white shadow-[0_3px_0_#047857] transition-all hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
              >
                <Bot className="h-4 w-4 shrink-0" />
                <span>Quick Solo AI</span>
              </button>
            )}

            {onOpenGuide && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenGuide('rules');
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/18 bg-white/10 px-3 text-xs font-bold text-white transition-colors hover:bg-white/18"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-sky-300" />
                  <span>How to Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenGuide('skills');
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/18 bg-white/10 px-3 text-xs font-bold text-white transition-colors hover:bg-white/18"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>6 Skills</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
