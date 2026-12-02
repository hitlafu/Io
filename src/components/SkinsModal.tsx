import React, { useState } from 'react';
import { X, Check, Sparkles } from 'lucide-react';
import { SKINS } from '../shared/skins';
import { SkinCategory, SkinDefinition } from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

interface SkinsModalProps {
  selectedSkinId: string;
  onSelectSkin: (skinId: string) => void;
  onClose: () => void;
}

const CATEGORIES: SkinCategory[] = ['All', 'Classic', 'Cyber', 'Wild', 'Mythic'];

function getPatternCss(skin: SkinDefinition): React.CSSProperties {
  const base = skin.fill;
  switch (skin.pattern) {
    case 'stripes':
      return {
        backgroundColor: base,
        backgroundImage:
          'repeating-linear-gradient(45deg, rgba(255,255,255,0.16) 0 4px, transparent 4px 12px)',
      };
    case 'dots':
      return {
        backgroundColor: base,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 2px, transparent 2px)',
        backgroundSize: '12px 12px',
      };
    case 'grid':
      return {
        backgroundColor: base,
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.16) 1px, transparent 1px)',
        backgroundSize: '12px 12px',
      };
    case 'checker':
      return {
        backgroundColor: base,
        backgroundImage:
          'conic-gradient(rgba(255,255,255,0.14) 90deg, transparent 90deg 180deg, rgba(255,255,255,0.14) 180deg 270deg, transparent 270deg)',
        backgroundSize: '14px 14px',
      };
    default:
      return { backgroundColor: base };
  }
}

export const SkinsModal: React.FC<SkinsModalProps> = ({
  selectedSkinId,
  onSelectSkin,
  onClose,
}) => {
  const [filter, setFilter] = useState<SkinCategory>('All');
  const filtered = filter === 'All' ? SKINS : SKINS.filter((s) => s.category === filter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-violet-300/25 bg-white shadow-2xl dark:bg-[#170B3D]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
              Skins & Unique Powers
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {SKINS.length} skins · Trigger skill with E, Double-Tap, or Skill button
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close skins gallery"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-4 py-2.5 sm:px-5 sm:py-3 dark:border-slate-800">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(cat);
              }}
              className={`h-9 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                filter === cat
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Skins Grid */}
        <div className="scroll-touch min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((skin) => {
            const active = skin.id === selectedSkinId;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelectSkin(skin.id);
                }}
                className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-transform active:scale-[0.98] ${
                  active
                    ? 'border-blue-600 ring-2 ring-blue-600/30 dark:border-blue-500'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                }`}
              >
                <div
                  className="relative flex h-20 items-center justify-center"
                  style={getPatternCss(skin)}
                >
                  <div
                    className="absolute inset-x-0 bottom-0 h-1.5"
                    style={{ backgroundColor: skin.lip }}
                  />
                  <SkinAvatarSvg skinId={skin.id} size={42} className="drop-shadow-sm" />
                  {active && (
                    <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between bg-white p-3 dark:bg-slate-900">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {skin.name}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        {skin.category}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>{skin.powerName}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {skin.powerDesc}
                    </p>
                  </div>
                  <div className="mt-2 text-[11px] font-medium text-slate-400">
                    Cooldown: <span className="font-mono-num">{skin.powerCooldown}s</span>
                  </div>
                </div>
              </button>
            );
          })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="h-11 whitespace-nowrap rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
