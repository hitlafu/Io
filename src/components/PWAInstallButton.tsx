import React, { useState } from 'react';
import {
  Download,
  X,
  Check,
  Copy,
  Smartphone,
  Monitor,
  Share,
} from 'lucide-react';
import { usePWAInstall } from '../game/usePwa';
import { soundEngine } from '../game/audio';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, isInIframe, isIos, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    soundEngine.playUiClick();
    if (canInstall) {
      const accepted = await promptInstall();
      if (!accepted) {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  const handleCopyUrl = async () => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Download & install ChromaLoop as an app"
        className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-300/40 bg-gradient-to-b from-emerald-400 to-emerald-600 font-display text-xs font-extrabold text-white shadow-[0_3px_0_#047857] transition-all hover:brightness-105 active:translate-y-0.5 ${
          compact ? 'px-2.5' : 'px-3.5'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? 'App' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-violet-400/25 bg-[#190B3D] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                  <Download className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    Download ChromaLoop App
                  </h3>
                  <p className="text-[11px] text-violet-200/80">
                    Play fullscreen & Solo AI offline from your home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowGuide(false);
                }}
                aria-label="Close install instructions"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-violet-200 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs leading-relaxed text-violet-100">
              {canInstall ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await promptInstall();
                    if (ok) setShowGuide(false);
                  }}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 font-display text-sm font-extrabold text-white shadow-[0_4px_0_#047857]"
                >
                  <Download className="h-4 w-4" />
                  <span>Install Now via Chrome</span>
                </button>
              ) : (
                <>
                  {isInIframe && (
                    <div className="rounded-2xl border border-amber-400/35 bg-amber-500/12 p-3.5 text-amber-100">
                      <div className="font-bold text-amber-300">
                        Viewing inside preview frame?
                      </div>
                      <p className="mt-1 text-[11px] text-amber-100/90">
                        Chrome blocks 1-click PWA install popups inside embedded preview frames. Copy this URL into a direct Chrome tab, then tap Install App or Chrome&apos;s address-bar install button.
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-300"
                      >
                        {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedUrl ? 'App URL Copied!' : 'Copy Direct App URL'}</span>
                      </button>
                    </div>
                  )}

                  {isIos ? (
                    <div className="space-y-2 rounded-2xl border border-white/12 bg-white/5 p-3.5">
                      <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                        <Share className="h-4 w-4 text-sky-400" />
                        <span>iPhone / iPad Safari</span>
                      </div>
                      <p className="text-violet-200">
                        1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                      </p>
                      <p className="text-violet-200">
                        2. Tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1.5 rounded-2xl border border-white/12 bg-white/5 p-3.5">
                        <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                          <Monitor className="h-4 w-4 text-sky-400" />
                          <span>Chrome Desktop</span>
                        </div>
                        <p className="text-violet-200">
                          Click Chrome&apos;s <strong>Install</strong> icon on the right side of the address bar, or open <strong>⋮ Menu → Cast, save, and share → Install ChromaLoop</strong>.
                        </p>
                      </div>

                      <div className="space-y-1.5 rounded-2xl border border-white/12 bg-white/5 p-3.5">
                        <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                          <Smartphone className="h-4 w-4 text-emerald-400" />
                          <span>Chrome Android</span>
                        </div>
                        <p className="text-violet-200">
                          Tap <strong>⋮ Menu</strong> in Chrome and choose <strong>Add to Home screen → Install app</strong>.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
