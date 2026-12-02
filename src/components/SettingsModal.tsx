import React from 'react';
import { Volume2, VolumeX, ChevronLeft, Sliders } from 'lucide-react';
import {
  ArenaTheme,
  BotDifficulty,
  ControlScheme,
  GameSettings,
  GraphicsQuality,
} from '../shared/types';
import { soundEngine } from '../game/audio';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
}) => {
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    soundEngine.playUiClick();
    onUpdate({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/25 text-violet-200">
              <Sliders className="h-4 w-4" />
            </span>
            <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close settings"
            className="inline-flex h-10 items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3 text-xs font-bold text-white transition-colors hover:bg-white/16"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
        </div>

        {/* Body */}
        <div className="scroll-touch min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Audio */}
          <div className="space-y-3 rounded-2xl border border-white/12 bg-white/6 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white">Sound Effects</div>
                <div className="text-[11px] text-violet-200/75">
                  Captures, trail cuts, and boost feedback
                </div>
              </div>
              <button
                type="button"
                onClick={() => update('soundEnabled', !settings.soundEnabled)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition-colors ${
                  settings.soundEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-white/15 bg-white/8 text-violet-200'
                }`}
              >
                {settings.soundEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" /> <span>On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" /> <span>Off</span>
                  </>
                )}
              </button>
            </div>

            {settings.soundEnabled && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs font-semibold text-violet-200">Volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.volume * 100)}
                  onChange={(e) =>
                    onUpdate({ ...settings, volume: Number(e.target.value) / 100 })
                  }
                  className="h-2 flex-1 cursor-pointer accent-violet-400"
                />
                <span className="w-10 text-right font-mono-num text-xs font-bold text-cyan-300">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* Graphics & Screen Shake */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-white/12 bg-white/6 p-3">
              <div className="mb-2 text-xs font-bold text-violet-200">Graphics</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'high', label: 'High' },
                    { id: 'performance', label: 'Fast' },
                  ] as Array<{ id: GraphicsQuality; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update('graphicsQuality', opt.id)}
                    className={`h-10 rounded-xl border text-xs font-bold transition-colors ${
                      settings.graphicsQuality === opt.id
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/12 bg-white/5 text-violet-200 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/6 p-3">
              <div className="mb-2 text-xs font-bold text-violet-200">Screen Shake</div>
              <button
                type="button"
                onClick={() => update('cameraShake', !settings.cameraShake)}
                className={`h-10 w-full rounded-xl border text-xs font-bold transition-colors ${
                  settings.cameraShake
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                    : 'border-white/12 bg-white/5 text-violet-200 hover:bg-white/10'
                }`}
              >
                {settings.cameraShake ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          {/* Arena Surface Theme */}
          <div className="rounded-2xl border border-white/12 bg-white/6 p-3.5">
            <div className="mb-2 text-xs font-bold text-violet-200">Arena Surface Theme</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'light', label: 'Studio Light' },
                  { id: 'dark', label: 'Midnight Dark' },
                ] as Array<{ id: ArenaTheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('arenaTheme', opt.id)}
                  className={`h-10 rounded-xl border text-xs font-bold transition-colors ${
                    settings.arenaTheme === opt.id
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/12 bg-white/5 text-violet-200 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Steering Controls */}
          <div className="rounded-2xl border border-white/12 bg-white/6 p-3.5">
            <div className="mb-2 text-xs font-bold text-violet-200">Steering Controls</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'auto', label: 'Auto (All)' },
                  { id: 'pointer', label: 'Touch/Mouse' },
                  { id: 'keyboard', label: 'Keys/Pad' },
                ] as Array<{ id: ControlScheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('controlScheme', opt.id)}
                  className={`h-10 truncate rounded-xl border px-2 text-xs font-bold transition-colors ${
                    settings.controlScheme === opt.id
                      ? 'border-sky-400 bg-sky-500/25 text-white'
                      : 'border-white/12 bg-white/5 text-violet-200 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Solo Bot Difficulty */}
          <div className="rounded-2xl border border-white/12 bg-white/6 p-3.5">
            <div className="mb-2 text-xs font-bold text-violet-200">Solo AI Difficulty</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'casual', label: 'Casual' },
                  { id: 'competitive', label: 'Competitive' },
                  { id: 'ruthless', label: 'Ruthless' },
                ] as Array<{ id: BotDifficulty; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('botDifficulty', opt.id)}
                  className={`h-10 rounded-xl border px-2 text-xs font-bold transition-colors ${
                    settings.botDifficulty === opt.id
                      ? 'border-violet-400 bg-violet-500/35 text-white'
                      : 'border-white/12 bg-white/5 text-violet-200 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-center border-t border-white/10 px-4 py-3.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="h-11 w-full max-w-xs rounded-2xl border border-violet-300/35 bg-gradient-to-b from-violet-500 to-purple-700 font-display text-sm font-extrabold text-white shadow-[0_3px_0_#4C1D95] transition-all hover:brightness-110 active:translate-y-0.5"
          >
            Back & Save
          </button>
        </div>
      </div>
    </div>
  );
};
