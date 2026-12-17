import React, { useState } from 'react';
import {
  Bug,
  Coins,
  Droplets,
  HeartPulse,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AdminSettings, VfxIntensity } from '../types/game';

interface AdminPanelDrawerProps {
  open: boolean;
  onClose: () => void;
  inMatch: boolean;
  settings: AdminSettings;
  onUpdateSettings: (next: AdminSettings) => void;
  onGrantNectar: (amount: number) => void;
  onUnlockAllUnits: () => void;
  onUnlockAllHeroes: () => void;
  onResetAccount?: () => void;
  onMatchAddDew?: () => void;
  onMatchHealTree?: () => void;
  onMatchKillBugs?: () => void;
  onMatchSpawnBoss?: () => void;
}

export const AdminPanelDrawer: React.FC<AdminPanelDrawerProps> = ({
  open,
  onClose,
  inMatch,
  settings,
  onUpdateSettings,
  onGrantNectar,
  onUnlockAllUnits,
  onUnlockAllHeroes,
  onResetAccount,
  onMatchAddDew,
  onMatchHealTree,
  onMatchKillBugs,
  onMatchSpawnBoss,
}) => {
  const [adminTab, setAdminTab] = useState<'grants' | 'sim' | 'match'>('grants');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 p-1.5">
      <div className="td-panel flex max-h-[76dvh] w-[min(78vw,340px)] flex-col justify-between overflow-hidden rounded-xl border-amber-400/70 p-2.5 text-slate-100 sm:p-3">
        <div className="min-h-0 flex-1 overflow-y-auto custom-scroll">
          <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
            <div className="flex items-center gap-1.5 text-amber-400">
              <ShieldAlert className="h-4 w-4" />
              <h2 className="font-display text-[14px] font-black">
                Admin Control Panel v16
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
            {(
              [
                ['grants', 'Grants'],
                ['sim', 'Sim Speed'],
                ['match', 'Live Match'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAdminTab(id)}
                className={`td-btn ${
                  adminTab === id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="mt-2">
            {adminTab === 'grants' && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onGrantNectar(50000)}
                  className="td-btn flex h-9 items-center justify-center gap-1 bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                >
                  <Coins className="h-3 w-3" /> +50,000 Nectar
                </button>
                <button
                  type="button"
                  onClick={onUnlockAllHeroes}
                  className="td-btn h-9 bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
                >
                  Unlock All Heroes
                </button>
                <button
                  type="button"
                  onClick={onUnlockAllUnits}
                  className="td-btn col-span-2 flex h-9 items-center justify-center gap-1 bg-purple-500/20 text-purple-300 ring-1 ring-purple-400/40 hover:bg-purple-500/30"
                >
                  <Sparkles className="h-3 w-3" /> Unlock All 45 Units + Traits (5★)
                </button>
              </div>
            )}

            {adminTab === 'sim' && (
              <div className="td-subpanel space-y-1.5 rounded-lg p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-200">Game Speed</span>
                  <div className="flex gap-1">
                    {([1, 2, 4] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, gameSpeed: spd })}
                        className={`td-btn font-mono-num ${
                          settings.gameSpeed === spd
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-200">Dew Multiplier</span>
                  <div className="flex gap-1">
                    {[1, 3, 10].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, dewMultiplier: m })}
                        className={`td-btn font-mono-num ${
                          settings.dewMultiplier === m
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {m}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-200">VFX Intensity</span>
                  <div className="flex gap-1">
                    {(['low', 'high', 'overdrive'] as VfxIntensity[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, vfxIntensity: lvl })}
                        className={`td-btn capitalize ${
                          settings.vfxIntensity === lvl
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-200">
                    <Zap className="h-3 w-3 text-amber-400" /> Zero Card Cooldown
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        instantCooldowns: !settings.instantCooldowns,
                      })
                    }
                    className={`td-btn ${
                      settings.instantCooldowns
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {settings.instantCooldowns ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            )}

            {adminTab === 'match' && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!inMatch}
                  onClick={onMatchAddDew}
                  className="td-btn flex h-9 items-center justify-center gap-1 bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <Droplets className="h-3 w-3" /> +10,000 Dew
                </button>
                <button
                  type="button"
                  disabled={!inMatch}
                  onClick={onMatchHealTree}
                  className="td-btn flex h-9 items-center justify-center gap-1 bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30 disabled:opacity-40"
                >
                  <HeartPulse className="h-3 w-3" /> Heal Tree
                </button>
                <button
                  type="button"
                  disabled={!inMatch}
                  onClick={onMatchKillBugs}
                  className="td-btn flex h-9 items-center justify-center gap-1 bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40 hover:bg-rose-500/30 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" /> Clear Bugs
                </button>
                <button
                  type="button"
                  disabled={!inMatch}
                  onClick={onMatchSpawnBoss}
                  className="td-btn flex h-9 items-center justify-center gap-1 bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-400/40 hover:bg-fuchsia-500/30 disabled:opacity-40"
                >
                  <Bug className="h-3 w-3" /> Twin Boss
                </button>
              </div>
            )}
          </div>
        </div>

        {onResetAccount && (
          <button
            type="button"
            onClick={onResetAccount}
            className="td-btn mt-2 flex w-full items-center justify-center gap-1 bg-rose-500/20 py-1.5 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
          >
            <RotateCcw className="h-3 w-3" /> Reset Account Data
          </button>
        )}
      </div>
    </div>
  );
};
