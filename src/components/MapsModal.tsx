import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X, ChevronLeft, ChevronRight, Globe2, Check } from 'lucide-react';
import { ARENA_SHAPES, getMapById, MAPS } from '../shared/maps';
import { ArenaShape, MapId } from '../shared/types';
import { soundEngine } from '../game/audio';
import { PlanetWorld3D } from './PlanetWorld3D';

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
  const reducedMotion = useReducedMotion();
  const activeMap = getMapById(selectedMapId);
  const currentIndex = Math.max(0, MAPS.findIndex((m) => m.id === selectedMapId));

  const stepPlanet = (delta: number) => {
    soundEngine.playUiClick();
    const nextIdx = (currentIndex + delta + MAPS.length) % MAPS.length;
    const next = MAPS[nextIdx];
    onSelectMap(next.id, next.defaultShape);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-2 sm:p-4">
      <motion.div
        initial={reducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 10 }}
        animate={reducedMotion ? undefined : { opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="relative flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl"
      >
        {/* Top Overlay Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/95 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900"
              style={{ color: activeMap.planetVisual.atmosphere }}
            >
              <Globe2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold text-white sm:text-lg">
                3D Planetary Worlds
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                Drag to orbit · Tap any 3D planet or pick below
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepPlanet(-1)}
              aria-label="Previous planet"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepPlanet(1)}
              aria-label="Next planet"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close maps modal"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-900 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Center Interactive 3D Solar Viewport */}
        <div className="relative min-h-[210px] flex-1">
          <PlanetWorld3D
            mode="solar-picker"
            selectedMapId={selectedMapId}
            onSelectMap={(id) => {
              soundEngine.playUiClick();
              const target = getMapById(id);
              onSelectMap(id, target.defaultShape);
            }}
          />

          {/* Compact Corner World Readout (zero backdrop-blur over WebGL) */}
          <div className="pointer-events-none absolute top-3 left-3 max-w-xs rounded-xl border border-white/10 bg-slate-950/90 px-3 py-2 shadow-lg sm:top-4 sm:left-4">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: activeMap.planetVisual.atmosphere }}
              />
              <span className="font-display truncate text-xs font-bold text-white sm:text-sm">
                {activeMap.planetName}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {activeMap.planetType} · {activeMap.planetGravity} · {activeMap.planetTemp}
            </div>
          </div>
        </div>

        {/* Bottom Dock: Planet Strip + Lore Description + Boundary Shape + Confirm */}
        <div className="scroll-touch max-h-[48dvh] shrink-0 overflow-y-auto border-t border-white/10 bg-slate-950/95 p-3.5 sm:p-4">
          {/* 8 Planets Quick Strip */}
          <div className="flex gap-2 overflow-x-auto pb-2">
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
                  className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span
                    className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${m.planetVisual.accent}, ${m.planetVisual.primary} 65%, ${m.planetVisual.secondary})`,
                    }}
                  >
                    {m.planetVisual.hasRings && (
                      <span
                        aria-hidden="true"
                        className="absolute h-1.5 w-6 -rotate-12 rounded-full border border-amber-200/80"
                      />
                    )}
                  </span>
                  <span>{m.name}</span>
                  {active && <Check className="h-3.5 w-3.5 text-sky-400" />}
                </button>
              );
            })}
          </div>

          {/* Planet Description & Shape Controls */}
          <div className="mt-2.5 grid gap-3 lg:grid-cols-12 lg:items-center">
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 lg:col-span-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold text-white">
                  {activeMap.name} ({activeMap.planetName})
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {activeMap.planetGravity} · {activeMap.planetTemp}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {activeMap.planetDescription}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 lg:col-span-6">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                  Arena Boundary Shape (Safe gliding edges)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ARENA_SHAPES.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onSelectShape(sh.id);
                      }}
                      className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                        selectedShape === sh.id
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <ShapeIcon shape={sh.id} />
                      <span>{sh.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <span className="truncate text-xs text-slate-400">
                  Active: <strong className="text-white">{activeMap.name}</strong> ·{' '}
                  <span className="capitalize">{selectedShape}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onClose();
                  }}
                  className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-500"
                >
                  Confirm World
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
