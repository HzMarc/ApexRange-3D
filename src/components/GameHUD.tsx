import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ActivePlaylistState, AimStats, WeaponId } from '../types/game';
import { WEAPON_LIST, WEAPONS } from '../game/weapons';

interface GameHUDProps {
  stats: AimStats;
  muted: boolean;
  hitToastVisible: boolean;
  activePlaylist?: ActivePlaylistState | null;
  onToggleMute: () => void;
  onSelectWeapon: (id: WeaponId) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  stats,
  muted,
  hitToastVisible,
  activePlaylist,
  onToggleMute,
  onSelectWeapon,
}) => {
  if (stats.phase !== 'playing') return null;

  const mins = Math.floor(Math.max(0, stats.timeRemaining) / 60);
  const secs = Math.floor(Math.max(0, stats.timeRemaining) % 60);
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isUrgent = stats.timeRemaining <= 10;
  const activeWeapon = WEAPONS[stats.weaponId];
  const isLowAmmo = stats.ammoInMag <= Math.ceil(stats.magSize * 0.25);
  const isTracking =
    stats.sessionMode === 'tracking' || stats.sessionMode === 'person_tracking';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5">
      {/* Top Bar: Level/Session Tag + Timer & Score + Mute */}
      <div className="flex items-start justify-between">
        <div className="w-9" />

        <div className="flex flex-col items-center gap-2">
          <div
            className="flex items-center gap-4 rounded border border-slate-700/80 px-5 py-1.5 text-white shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            <div className="hidden text-left sm:block">
              <div className="text-[10px] font-bold tracking-wider text-orange-400 uppercase tabular-nums">
                {activePlaylist
                  ? `Rutina · Paso ${activePlaylist.stepIndex + 1}/${activePlaylist.steps.length}`
                  : `Nivel ${stats.level} · S${stats.sessionIndex + 1}`}
              </div>
              <div className="text-xs font-semibold text-slate-200">
                {stats.sessionName}
              </div>
            </div>
            <div className="hidden h-6 w-px bg-slate-700 sm:block" />
            <div className="tabular-nums text-2xl font-bold leading-none">
              <span className={isUrgent ? 'text-orange-400' : 'text-white'}>
                {timeFormatted}
              </span>
            </div>
            <div className="h-5 w-px bg-slate-700" />
            <div className="tabular-nums text-sm font-bold text-orange-400">
              {stats.score} <span className="text-[10px] text-slate-400">PTS</span>
            </div>
            {isTracking ? (
              <div
                className={`tabular-nums text-sm font-bold ${
                  stats.isTrackingOnTarget ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {Math.round(stats.trackingPercent)}%{' '}
                <span className="text-[10px] uppercase">
                  {stats.sessionMode === 'person_tracking' ? 'Cabeza' : 'Obj.'}
                </span>
              </div>
            ) : (
              <div className="tabular-nums text-sm font-bold text-sky-400">
                {Math.round(stats.accuracy)}%
              </div>
            )}
          </div>

          {hitToastVisible && stats.sessionMode === 'headshot' && stats.lastHitZone && (
            <div
              className="rounded px-3 py-0.5 text-[11px] font-extrabold tracking-widest uppercase shadow"
              style={{
                backgroundColor:
                  stats.lastHitZone === 'head'
                    ? 'rgba(217, 119, 6, 0.92)'
                    : 'rgba(30, 41, 59, 0.88)',
                color: '#ffffff',
              }}
            >
              {stats.lastHitZone === 'head' ? 'HEADSHOT x3' : 'CUERPO x1'}
            </div>
          )}

          {isTracking && (
            <div
              className="rounded px-3 py-0.5 text-[10px] font-bold tracking-wider uppercase"
              style={{
                backgroundColor: stats.isTrackingOnTarget
                  ? 'rgba(22, 163, 74, 0.86)'
                  : 'rgba(15, 23, 42, 0.72)',
                color: '#ffffff',
              }}
            >
              {stats.isTrackingOnTarget
                ? stats.sessionMode === 'person_tracking'
                  ? 'Sumando (En Cabeza)'
                  : 'Sumando (En Objetivo)'
                : stats.sessionMode === 'person_tracking'
                  ? 'Apunta a la cabeza para sumar'
                  : 'Mantén el puntero en la esfera'}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
          className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-slate-300/70 text-slate-800 shadow-sm transition-colors hover:bg-white"
          style={{ backgroundColor: 'rgba(248, 250, 252, 0.85)' }}
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-red-500" />
          ) : (
            <Volume2 className="h-4 w-4 text-slate-700" />
          )}
        </button>
      </div>

      {/* Bottom Row: Minimal Ammo & Weapon Slots (hidden/simplified in pure tracking) */}
      <div className="flex items-end justify-end">
        {isTracking ? (
          <div
            className="rounded border border-slate-700/80 px-3.5 py-2 text-xs font-semibold text-slate-300 shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.84)' }}
          >
            Seguimiento continuo · Esc Pausa
          </div>
        ) : (
          <div
            className="pointer-events-auto flex items-center gap-3 rounded border border-slate-700/80 px-3.5 py-2 text-white shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            <div className="min-w-[82px] text-right">
              {stats.isReloading ? (
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-orange-400 uppercase">
                    Recargando
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
                    <div
                      className="h-full bg-orange-500 transition-all duration-75"
                      style={{ width: `${Math.round(stats.reloadProgress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-baseline justify-end gap-1">
                    <span
                      className={`tabular-nums text-2xl font-black leading-none ${
                        isLowAmmo ? 'text-red-400' : 'text-white'
                      }`}
                    >
                      {stats.ammoInMag}
                    </span>
                    <span className="tabular-nums text-xs font-semibold text-slate-400">
                      / {stats.magSize}
                    </span>
                  </div>
                  {isLowAmmo && (
                    <div className="text-[10px] font-bold text-amber-400">
                      [R] Recargar
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="h-7 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              {WEAPON_LIST.map((w) => {
                const active = w.id === activeWeapon.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeapon(w.id)}
                    className={`cursor-pointer rounded px-2 py-1 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {w.slot}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
