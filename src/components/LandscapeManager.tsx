import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';
import {
  didRotateToLandscape,
  enterLandscapeFullscreen,
  isFullscreenActive,
  shouldShowLandscapeWarning,
} from '../utils/displayMode';

export const LandscapeManager: React.FC = () => {
  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [dismissed, setDismissed] = useState(false);
  const [pendingFsTap, setPendingFsTap] = useState(false);

  const prevVpRef = useRef<{ w: number; h: number }>(vp);
  const pendingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const armOneTapFullscreen = () => {
      setPendingFsTap(true);
      if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = window.setTimeout(() => {
        setPendingFsTap(false);
      }, 5000);

      const onNextTap = () => {
        setPendingFsTap(false);
        void enterLandscapeFullscreen();
      };
      window.addEventListener('pointerdown', onNextTap, { once: true, capture: true });
    };

    const handleViewportUpdate = () => {
      const next = { w: window.innerWidth, h: window.innerHeight };
      const prev = prevVpRef.current;
      prevVpRef.current = next;
      setVp(next);

      if (didRotateToLandscape(prev.w, prev.h, next.w, next.h)) {
        setDismissed(false);
        if (!isFullscreenActive()) {
          void enterLandscapeFullscreen().then((entered) => {
            if (!entered && !isFullscreenActive()) {
              armOneTapFullscreen();
            }
          });
        }
      }
    };

    const onFullscreenChange = () => {
      if (isFullscreenActive()) {
        setPendingFsTap(false);
      }
    };

    window.addEventListener('resize', handleViewportUpdate);
    window.addEventListener('orientationchange', handleViewportUpdate);
    screen.orientation?.addEventListener?.('change', handleViewportUpdate);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      window.removeEventListener('resize', handleViewportUpdate);
      window.removeEventListener('orientationchange', handleViewportUpdate);
      screen.orientation?.removeEventListener?.('change', handleViewportUpdate);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);
    };
  }, []);

  const showWarning = shouldShowLandscapeWarning(vp.w, vp.h, dismissed);

  const handleEnlargeAndLandscape = async () => {
    const ok = await enterLandscapeFullscreen();
    if (!ok || window.innerHeight > window.innerWidth) {
      // Even if fullscreen or orientation.lock is unavailable in this container/browser, let user proceed cleanly
      setDismissed(true);
    }
  };

  return (
    <>
      {pendingFsTap && !showWarning && (
        <button
          type="button"
          data-testid="auto-fullscreen-pill"
          onClick={() => {
            setPendingFsTap(false);
            void enterLandscapeFullscreen();
          }}
          className="td-panel td-btn fixed left-1/2 top-10 z-50 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap border-emerald-400/70 text-emerald-300 hover:bg-slate-800"
        >
          <Maximize2 className="h-3 w-3" />
          <span>Tap for Fullscreen</span>
        </button>
      )}

      {showWarning && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="landscape-warning-overlay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3"
        >
          <div className="td-panel flex max-h-[76dvh] w-[min(78vw,300px)] flex-col items-center rounded-xl border-amber-400/60 p-3.5 text-center">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 ring-1 ring-amber-400/40">
              <Smartphone className="h-5 w-5 rotate-90 text-amber-300" />
              <RotateCw className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-slate-950 p-0.5 text-emerald-400" />
            </div>

            <span className="mt-2 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
              Landscape Required
            </span>

            <h2 className="mt-1 font-display text-[15px] font-black text-white">
              Rotate to Landscape
            </h2>

            <p className="mt-1 text-[10px] leading-snug text-slate-300">
              This game must be played in landscape for full battlefield &amp; HUD visibility. Rotating to landscape enters fullscreen.
            </p>

            <button
              type="button"
              data-testid="landscape-enlarge-btn"
              onClick={handleEnlargeAndLandscape}
              className="td-btn mt-3 flex w-full items-center justify-center gap-1.5 bg-emerald-500 py-1.5 font-display text-slate-950 hover:bg-emerald-400 active:scale-95"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Enlarge &amp; Landscape</span>
            </button>

            <button
              type="button"
              data-testid="landscape-dismiss-btn"
              onClick={() => setDismissed(true)}
              className="td-btn mt-1.5 text-slate-400 hover:text-slate-200"
            >
              Continue in Portrait Anyway
            </button>
          </div>
        </div>
      )}
    </>
  );
};
