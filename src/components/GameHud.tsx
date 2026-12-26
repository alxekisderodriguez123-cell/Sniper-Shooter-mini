import { AlertTriangle, Crosshair, HelpCircle, Pause, RotateCw, Shield, ZoomIn } from 'lucide-react';
import type { HudSnapshot, MissionConfig } from '../types/game';
import type { MoveInput } from '../game/SniperViewport';
import { MoveJoystick } from './MoveJoystick';
import { ScopeOverlay } from './ScopeOverlay';

interface GameHudProps {
  mission: MissionConfig;
  hud: HudSnapshot;
  scopeActive: boolean;
  scopeOverlayVisible: boolean;
  zoomLevel: number;
  muzzlePulseKey: number;
  moveInputRef: React.MutableRefObject<MoveInput>;
  onToggleScope: () => void;
  onCycleZoom: () => void;
  onShoot: () => void;
  onReload: () => void;
  onChangeCover: () => void;
  onPause: () => void;
}

export function GameHud({
  mission,
  hud,
  scopeActive,
  scopeOverlayVisible,
  zoomLevel,
  muzzlePulseKey,
  moveInputRef,
  onToggleScope,
  onCycleZoom,
  onShoot,
  onReload,
  onChangeCover,
  onPause,
}: GameHudProps) {
  const countdownRatio =
    hud.repositionCountdown !== null ? Math.max(0, Math.min(1, hud.repositionCountdown / 5)) : 0;
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - countdownRatio);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Subtle muzzle flash edge pulse */}
      {muzzlePulseKey > 0 && !scopeOverlayVisible && (
        <div
          key={muzzlePulseKey}
          className="animate-muzzle-flash fixed inset-0 pointer-events-none bg-amber-300/20"
        />
      )}

      {/* Danger vignette when an armed guard has line-of-sight */}
      {hud.dangerLevel > 0.25 && (
        <div
          style={{
            opacity: Math.min(0.55, hud.dangerLevel * 0.55),
            boxShadow: 'inset 0 0 90px 28px rgba(220, 38, 38, 0.95)',
          }}
          className="fixed inset-0 pointer-events-none transition-opacity duration-100"
        />
      )}

      {/* Directional danger indicator over spotting enemy */}
      {hud.dangerLevel > 0.25 && hud.dangerScreenPos.visible && (
        <div
          style={{
            left: `${hud.dangerScreenPos.x * 100}%`,
            top: `${hud.dangerScreenPos.y * 100}%`,
          }}
          className="fixed -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center z-20"
        >
          <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-extrabold tracking-wide shadow">
            ¡TE APUNTA!
          </span>
        </div>
      )}

      {/* Primary target 3D screen indicator when hip-firing */}
      {!scopeOverlayVisible && !hud.primaryEliminated && hud.primaryScreenPos.visible && (
        <div
          style={{
            left: `${hud.primaryScreenPos.x * 100}%`,
            top: `${hud.primaryScreenPos.y * 100}%`,
          }}
          className="fixed -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center"
        >
          <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-[10px] font-bold text-white tracking-wide whitespace-nowrap shadow">
            OBJETIVO
          </span>
        </div>
      )}

      {/* Telescopic Scope & Hit Marker */}
      <ScopeOverlay
        visible={scopeOverlayVisible}
        zoomLevel={zoomLevel}
        hitFeedback={hud.hitFeedback}
      />

      {/* Top HUD Bar (Solid/rgba without backdrop-blur over WebGL) */}
      <div className="relative z-30 flex items-start justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
        {/* Top-Left: Mission name + Ammo */}
        <div className="pointer-events-auto flex flex-col gap-1 bg-slate-950/80 border border-white/15 rounded-xl px-3 py-2 shadow-lg">
          <div className="text-xs sm:text-sm font-bold text-white leading-tight whitespace-nowrap">
            {mission.title}
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1" aria-label="Cargador">
              {Array.from({ length: hud.magSize }).map((_, i) => (
                <span
                  key={i}
                  className={`w-1.5 h-3.5 rounded-t-sm transition-colors ${
                    i < hud.ammoInMag ? 'bg-amber-400' : 'bg-white/20'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono-num text-xs font-bold text-slate-200">
              {hud.isReloading
                ? 'RECARGANDO...'
                : `${hud.ammoInMag} / ${hud.reserveAmmo}`}
            </span>
            {hud.ammoInMag < hud.magSize && hud.reserveAmmo > 0 && !hud.isReloading && (
              <button
                type="button"
                onClick={onReload}
                className="p-1 rounded bg-white/10 hover:bg-white/20 text-amber-300 active:scale-95 transition"
                aria-label="Recargar"
                title="Recargar"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Top-Center: Mission Objective Progress & Local Perception Indicator */}
        <div className="flex flex-col items-center gap-1 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 py-2 shadow-lg">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white whitespace-nowrap">
            <Crosshair className="w-4 h-4 text-red-400 shrink-0" />
            <span>Objetivos:</span>
            <span className="font-mono-num text-emerald-400">
              {hud.targetsEliminated}/{hud.totalTargets}
            </span>
          </div>
          <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={`inline-block w-2 h-2 rounded-sm ${
                hud.primaryEliminated ? 'bg-emerald-400' : 'bg-red-500'
              }`}
            />
            <span>
              {hud.primaryEliminated
                ? 'Objetivo principal eliminado'
                : 'Elimina al objetivo rojo'}
            </span>
          </div>

          {/* Local enemy awareness icons (only shown when enemies react locally) */}
          {(hud.investigatingCount > 0 || hud.alertedCount > 0) && (
            <div className="flex items-center gap-2.5 mt-0.5 text-[11px] font-bold">
              {hud.investigatingCount > 0 && (
                <span className="flex items-center gap-1 text-yellow-300">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span className="font-mono-num">{hud.investigatingCount}</span>
                </span>
              )}
              {hud.alertedCount > 0 && (
                <span className="flex items-center gap-1 text-orange-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="font-mono-num">{hud.alertedCount}</span>
                </span>
              )}
            </div>
          )}

          {hud.alertTriggered && !hud.primaryEliminated && (
            <div className="w-full mt-0.5 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  style={{ width: `${Math.round(hud.escapeProgress * 100)}%` }}
                  className="h-full bg-red-500 transition-all duration-150"
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-red-400 whitespace-nowrap">
                Huyendo {Math.ceil(hud.escapeSecondsLeft)}s
              </span>
            </div>
          )}
          {hud.dangerLevel > 0.25 && (
            <div className="w-full mt-0.5 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  style={{ width: `${Math.round(hud.dangerLevel * 100)}%` }}
                  className="h-full bg-amber-400 transition-all duration-75"
                />
              </div>
              <span className="text-[10px] font-extrabold text-amber-300 whitespace-nowrap">
                ¡PELIGRO!
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Pause Button */}
        <button
          type="button"
          onClick={onPause}
          className="pointer-events-auto min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/15 hover:bg-slate-900 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg active:scale-95 transition whitespace-nowrap"
        >
          <Pause className="w-4 h-4" />
          <span className="hidden sm:inline">Pausa</span>
        </button>
      </div>

      {/* Bottom Touch Controls */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-4 sm:px-7 sm:pb-6 pointer-events-none">
        {/* 1. MOVERSE (Left side lateral touch joystick) */}
        <div className="pointer-events-auto">
          <MoveJoystick moveInputRef={moveInputRef} />
        </div>

        {/* 2. CAMBIAR COBERTURA, 3. APUNTAR & 4. DISPARAR (Right side thumb zone) */}
        <div className="pointer-events-auto flex items-end gap-3 sm:gap-4">
          {/* Zoom level toggle chip (only when scoped) */}
          {scopeActive && !hud.isChangingCover && (
            <button
              type="button"
              onClick={onCycleZoom}
              className="mb-2 min-h-[44px] px-3 py-2 rounded-xl bg-slate-950/85 border border-emerald-400/50 text-emerald-300 font-mono-num text-xs font-bold flex items-center gap-1 shadow-lg active:scale-95 transition"
              aria-label="Cambiar zoom"
            >
              <ZoomIn className="w-4 h-4" />
              <span>x{zoomLevel}</span>
            </button>
          )}

          {/* Icon-only Change Cover tactile button with 5s visual countdown ring */}
          {hud.coverCount > 1 && (
            <button
              type="button"
              disabled={hud.isChangingCover}
              onPointerDown={(e) => {
                e.stopPropagation();
                onChangeCover();
              }}
              aria-label="Cambiar de cobertura"
              title="Cambiar de cobertura"
              className={`relative w-15 h-15 sm:w-16 sm:h-16 mb-1 rounded-full border-2 flex items-center justify-center shadow-xl active:scale-95 transition touch-none-canvas ${
                hud.isChangingCover
                  ? 'bg-sky-700/80 border-sky-300 text-white opacity-80'
                  : hud.repositionCountdown !== null
                    ? 'bg-slate-950/90 border-sky-400 text-sky-300 hover:bg-slate-900'
                    : 'bg-slate-950/80 border-white/30 text-slate-100 hover:bg-slate-900/95'
              }`}
            >
              {/* Circular countdown ring for 5s auto-reposition */}
              {hud.repositionCountdown !== null && !hud.isChangingCover && (
                <svg
                  viewBox="0 0 60 60"
                  className="absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] -rotate-90 pointer-events-none"
                  aria-hidden="true"
                >
                  <circle
                    cx="30"
                    cy="30"
                    r="26"
                    fill="none"
                    stroke="rgba(56, 189, 248, 0.25)"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="30"
                    cy="30"
                    r="26"
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
              )}

              {/* Recognizable Shield + Move Arrow visual icon (no text dependency) */}
              <div className="relative flex items-center justify-center">
                <Shield className="w-6 h-6" />
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="absolute -bottom-1 -right-2 bg-slate-950 rounded-full p-0.5"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </div>

              {/* Cover slot dots indicator (e.g., 1 of 3) */}
              <div
                className="absolute -bottom-2.5 flex items-center gap-1 pointer-events-none"
                aria-hidden="true"
              >
                {Array.from({ length: hud.coverCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 h-1.5 rounded-full ${
                      idx === hud.coverIndex ? 'bg-sky-400' : 'bg-white/35'
                    }`}
                  />
                ))}
              </div>
            </button>
          )}

          {/* APUNTAR Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleScope();
            }}
            aria-label="Apuntar"
            className={`w-20 h-20 sm:w-22 sm:h-22 rounded-full border-2 flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 transition touch-none-canvas ${
              scopeActive
                ? 'bg-emerald-600/90 border-emerald-300 text-white'
                : 'bg-slate-950/75 border-white/30 text-white hover:bg-slate-900/90'
            }`}
          >
            <Crosshair className="w-7 h-7" />
            <span className="text-[11px] font-bold tracking-wider uppercase">
              APUNTAR
            </span>
          </button>

          {/* DISPARAR Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onShoot();
            }}
            aria-label="Disparar"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-red-600/90 hover:bg-red-500 border-3 border-white/70 text-white flex flex-col items-center justify-center gap-1 shadow-2xl active:scale-92 transition touch-none-canvas"
          >
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2L14.5 7V18H9.5V7L12 2ZM9 19.5H15V22H9V19.5Z" />
            </svg>
            <span className="text-xs font-extrabold tracking-wider uppercase">
              DISPARAR
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
