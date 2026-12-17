import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Sparkles,
  Swords,
  UserRound,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { signInWithGooglePopup } from '../services/firebaseClient';
import { isFullscreenActive, toggleLandscapeFullscreen } from '../utils/displayMode';
import { TargetLayerIcon } from './LayerTraitIcons';

interface AuthScreenProps {
  muted: boolean;
  onToggleMute: () => void;
  onPlayGuest?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  muted,
  onToggleMute,
  onPlayGuest,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const busyTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const onFs = () => setIsFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      if (busyTimeoutRef.current !== null) {
        window.clearTimeout(busyTimeoutRef.current);
      }
    };
  }, []);

  const clearBusyTimer = () => {
    if (busyTimeoutRef.current !== null) {
      window.clearTimeout(busyTimeoutRef.current);
      busyTimeoutRef.current = null;
    }
  };

  const handleEnlarge = async () => {
    const res = await toggleLandscapeFullscreen();
    setIsFullscreen(res.active);
  };

  const handleGoogleLogin = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    clearBusyTimer();
    busyTimeoutRef.current = window.setTimeout(() => {
      setBusy(false);
      setErrorMsg(
        'Sign-in timed out or popup was blocked by your browser/iframe. Try again or use Offline Guest Mode.'
      );
    }, 20000);

    try {
      await signInWithGooglePopup();
      clearBusyTimer();
    } catch (err) {
      clearBusyTimer();
      const raw =
        err instanceof Error
          ? err.message
          : 'Google sign-in popup was closed or blocked.';
      const friendly = raw.includes('unauthorized-domain')
        ? 'This preview domain requires Google popup permission or Guest Mode.'
        : raw.includes('popup-closed-by-user')
        ? 'Google sign-in window was closed before completing login. Tap again to retry.'
        : raw;
      setErrorMsg(friendly);
      setBusy(false);
    }
  };

  return (
    <div
      style={{ touchAction: 'manipulation' }}
      className="relative flex h-dvh w-screen items-center justify-center overflow-y-auto bg-slate-950 p-3 sm:p-4"
    >
      <div
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 22% 20%, rgba(16, 185, 129, 0.25), transparent 45%), radial-gradient(circle at 78% 78%, rgba(245, 158, 11, 0.22), transparent 45%)',
        }}
      />

      {/* Top flush square utility controls */}
      <div className="fixed right-2 top-2 z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="td-panel td-icon-28 inline-flex cursor-pointer items-center justify-center text-slate-200 hover:bg-slate-800"
        >
          {muted ? (
            <VolumeX className="h-3.5 w-3.5 text-rose-400" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
          )}
        </button>
        <button
          type="button"
          data-testid="enlarge-fullscreen-btn"
          onClick={handleEnlarge}
          aria-label="Enlarge and switch to landscape"
          title="Enlarge & Landscape"
          className="td-panel td-icon-28 inline-flex cursor-pointer items-center justify-center text-slate-200 hover:bg-slate-800"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5 text-amber-300" />
          )}
        </button>
      </div>

      <div className="td-panel relative z-20 grid max-h-[90dvh] w-[min(92vw,700px)] grid-cols-1 gap-3 overflow-y-auto custom-scroll rounded-xl p-3.5 sm:grid-cols-12 sm:gap-4 sm:p-4 lg:w-[min(86vw,840px)] lg:gap-6 lg:p-6 [@media(max-height:480px)]:grid-cols-12">
        {/* Left Hero Pitch */}
        <div className="flex flex-col justify-between gap-2 sm:col-span-6 [@media(max-height:480px)]:col-span-6">
          <div>
            <div className="flex items-center gap-2">
              <svg width="32" height="32" viewBox="0 0 48 48" className="shrink-0">
                <rect x="4" y="10" width="40" height="32" rx="8" fill="#10B981" stroke="#064E3B" strokeWidth="3" />
                <rect x="11" y="5" width="10" height="6" rx="2" fill="#34D399" />
                <rect x="27" y="5" width="10" height="6" rx="2" fill="#34D399" />
                <path d="M24 15 L33 27 L24 37 L15 27 Z" fill="#FDE047" stroke="#064E3B" strokeWidth="2" />
              </svg>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="ui-title-text font-display font-black tracking-tight text-white">
                    Verdant Clash 3D
                  </h1>
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                    v16
                  </span>
                </div>
                <p className="ui-body-text font-semibold text-emerald-300">
                  Hub Plaza · Sanctuary World
                </p>
              </div>
            </div>

            <p className="ui-body-text mt-2 leading-snug text-slate-300">
              Cultivate Dewdrop Farms, command 3-layer Defenders &amp; Summoners, and challenge live players or Season 1 AI Commanders.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1.5 lg:gap-2">
            <div className="td-subpanel rounded-lg p-1.5 lg:p-2.5">
              <Users className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
              <p className="ui-card-title-text mt-1 font-extrabold text-white">Live 1v1 PvP</p>
              <p className="text-[8.5px] text-slate-400 lg:text-[10.5px]">Online invites</p>
            </div>
            <div className="td-subpanel rounded-lg p-1.5 lg:p-2.5">
              <Layers className="h-3.5 w-3.5 text-sky-400 lg:h-4 lg:w-4" />
              <p className="ui-card-title-text mt-1 font-extrabold text-white">45 Units</p>
              <div className="mt-0.5 flex items-center gap-1" aria-label="Ground, Sky, Underground layers">
                <TargetLayerIcon layer="ground" size={11} />
                <TargetLayerIcon layer="airborne" size={11} />
                <TargetLayerIcon layer="underground" size={11} />
              </div>
            </div>
            <div className="td-subpanel rounded-lg p-1.5 lg:p-2.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400 lg:h-4 lg:w-4" />
              <p className="ui-card-title-text mt-1 font-extrabold text-white">Cloud Save</p>
              <p className="text-[8.5px] text-slate-400 lg:text-[10.5px]">Gacha &amp; Heroes</p>
            </div>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="td-subpanel flex flex-col justify-between gap-2.5 rounded-xl p-3 sm:col-span-6 lg:p-4 [@media(max-height:480px)]:col-span-6">
          <div>
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-300 lg:text-[10.5px]">
              <Swords className="h-2.5 w-2.5 lg:h-3 lg:w-3" /> Enter Sanctuary World
            </span>
            <h2 className="ui-title-text mt-1 font-display font-black text-white">
              Sign In to Play &amp; Sync
            </h2>
            <p className="ui-body-text mt-1 leading-snug text-slate-400">
              Sign in with Google to save your Wardens across devices, join Hub Plaza, and battle online.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              data-testid="google-signin-btn"
              style={{ touchAction: 'manipulation' }}
              disabled={busy}
              onClick={handleGoogleLogin}
              className="td-btn flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 bg-emerald-500 py-2 font-display text-slate-950 transition hover:bg-emerald-400 active:scale-95 disabled:cursor-wait disabled:opacity-65 lg:min-h-[44px]"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{busy ? 'Opening Google Sign-In...' : 'Sign in with Google'}</span>
            </button>

            {onPlayGuest && (
              <button
                type="button"
                data-testid="guest-signin-btn"
                style={{ touchAction: 'manipulation' }}
                onClick={onPlayGuest}
                className="td-btn flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 bg-slate-800 py-1.5 text-slate-200 ring-1 ring-slate-600/60 transition hover:bg-slate-700 active:scale-95 lg:min-h-[40px]"
              >
                <UserRound className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>Play Offline / Guest Mode</span>
              </button>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="rounded-md bg-rose-500/15 px-2 py-1.5 text-[9.5px] font-semibold text-rose-300 ring-1 ring-rose-500/35"
              >
                {errorMsg}
              </p>
            )}
          </div>

          <p className="text-center text-[9px] text-slate-500">
            Powered by Firebase Authentication &amp; Cloud Firestore
          </p>
        </div>
      </div>
    </div>
  );
};
