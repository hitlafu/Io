import React from 'react';
import { X, Volume2, VolumeX } from 'lucide-react';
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 overflow-y-auto p-5">
          {/* Audio */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Sound Effects
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Synthesized capture chords, trail cuts, and boost feedback
                </div>
              </div>
              <button
                type="button"
                onClick={() => update('soundEnabled', !settings.soundEnabled)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  settings.soundEnabled
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {settings.soundEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" /> On
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" /> Off
                  </>
                )}
              </button>
            </div>

            {settings.soundEnabled && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Volume
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.volume * 100)}
                  onChange={(e) =>
                    onUpdate({ ...settings, volume: Number(e.target.value) / 100 })
                  }
                  className="h-2 flex-1 cursor-pointer accent-blue-600"
                />
                <span className="w-9 text-right font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
            )}
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Arena Theme */}
          <div>
            <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
              Arena Surface Theme
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'light', label: 'Studio Paper Light' },
                  { id: 'dark', label: 'Midnight Ink Dark' },
                ] as Array<{ id: ArenaTheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('arenaTheme', opt.id)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    settings.arenaTheme === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Control Mode */}
          <div>
            <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
              Steering Controls
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto (All)' },
                  { id: 'pointer', label: 'Mouse / Touch' },
                  { id: 'keyboard', label: 'WASD / Arrows' },
                ] as Array<{ id: ControlScheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('controlScheme', opt.id)}
                  className={`rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                    settings.controlScheme === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Solo Bot Difficulty */}
          <div>
            <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
              Solo Bot Difficulty
            </div>
            <div className="grid grid-cols-3 gap-2">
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
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    settings.botDifficulty === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality & Camera Shake */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                Visual Detail
              </div>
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
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      settings.graphicsQuality === opt.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                Screen Shake
              </div>
              <button
                type="button"
                onClick={() => update('cameraShake', !settings.cameraShake)}
                className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  settings.cameraShake
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {settings.cameraShake ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
};
