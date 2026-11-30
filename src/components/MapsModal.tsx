import React from 'react';
import { X, Check } from 'lucide-react';
import { ARENA_SHAPES, MAPS } from '../shared/maps';
import { ArenaShape, MapId } from '../shared/types';
import { soundEngine } from '../game/audio';

interface MapsModalProps {
  selectedMapId: MapId;
  selectedShape: ArenaShape;
  onSelectMap: (mapId: MapId, defaultShape: ArenaShape) => void;
  onSelectShape: (shape: ArenaShape) => void;
  onClose: () => void;
}

const ShapeIcon: React.FC<{ shape: ArenaShape }> = ({ shape }) => {
  switch (shape) {
    case 'circle':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="7" />
        </svg>
      );
    case 'hexagon':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="10,2 18,10 10,18 2,10" />
        </svg>
      );
    case 'stadium':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="16" height="10" rx="5" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
          <polygon points="10,2 12.5,7 18,7.8 14,11.6 15,17 10,14.3 5,17 6,11.6 2,7.8 7.5,7" />
        </svg>
      );
    case 'random':
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M5,4 C9,2 16,4 17,9 C18,14 13,18 8,17 C4,16 2,12 3,8 C3.5,6 4,4.5 5,4 Z" />
        </svg>
      );
    case 'square':
    default:
      return (
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="14" height="14" rx="2" />
        </svg>
      );
  }
};

export const MapsModal: React.FC<MapsModalProps> = ({
  selectedMapId,
  selectedShape,
  onSelectMap,
  onSelectShape,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
              Arena Maps & Shapes
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {MAPS.length} obstacle-free arenas · Safe gliding edges that never eliminate you
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close maps modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body (Shape Selector + Map Grid together so nothing squashes) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {/* Arena Shape Selector */}
          <div className="mb-5">
            <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              Arena Boundary Shape
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {ARENA_SHAPES.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectShape(sh.id);
                  }}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    selectedShape === sh.id
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <ShapeIcon shape={sh.id} />
                  <span>{sh.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Map Cards Grid: 8 balanced maps */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              Select Arena Surface
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {MAPS.map((m) => {
                const active = m.id === selectedMapId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSelectMap(m.id, m.defaultShape);
                    }}
                    className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-transform active:scale-[0.98] ${
                      active
                        ? 'border-blue-600 ring-2 ring-blue-600/30 dark:border-blue-500'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                    }`}
                  >
                    <div
                      className="relative h-24 w-full shrink-0 overflow-hidden"
                      style={{ backgroundColor: m.isDarkDefault ? m.baseBgDark : m.baseBgLight }}
                    >
                      {m.photoUrl ? (
                        <img
                          src={m.photoUrl}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{
                            backgroundColor: m.isDarkDefault ? m.baseBgDark : m.baseBgLight,
                            backgroundImage: `linear-gradient(to right, ${
                              m.isDarkDefault ? m.gridColorDark : m.gridColorLight
                            } 1px, transparent 1px), linear-gradient(to bottom, ${
                              m.isDarkDefault ? m.gridColorDark : m.gridColorLight
                            } 1px, transparent 1px)`,
                            backgroundSize: '18px 18px',
                          }}
                        />
                      )}

                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-1"
                        style={{ backgroundColor: m.borderColor }}
                      />

                      {active && (
                        <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between bg-white p-3 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                          {m.name}
                        </span>
                        <span className="shrink-0 text-[11px] font-medium capitalize text-slate-400">
                          {m.defaultShape}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {m.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Selected: <strong className="text-slate-900 dark:text-white">{MAPS.find((m) => m.id === selectedMapId)?.name}</strong> · <span className="capitalize">{selectedShape}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
