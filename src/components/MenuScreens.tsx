import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  MapPin,
  Move,
  Music,
  Play,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { MISSIONS } from '../data/missions';
import { soundEngine } from '../audio/soundEngine';
import type { GameSettings, HudSnapshot, MissionConfig, MissionProgress } from '../types/game';

interface MainMenuProps {
  settings: GameSettings;
  onPlay: () => void;
  onOpenMissions: () => void;
  onOpenSettings: () => void;
  onToggleAudio: () => void;
}

export function MainMenu({
  settings,
  onPlay,
  onOpenMissions,
  onOpenSettings,
  onToggleAudio,
}: MainMenuProps) {
  const audioOn = settings.sfxEnabled || settings.musicEnabled;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 bg-gradient-to-b from-slate-950/60 via-slate-950/25 to-slate-950/80">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wide text-amber-200/90">
          5 misiones · Juego casual 3D
        </span>
        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={audioOn ? 'Silenciar audio' : 'Activar audio'}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900/85 border border-white/20 text-white flex items-center justify-center hover:bg-slate-800 active:scale-95 transition shadow-lg"
        >
          {audioOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 text-slate-400" />}
        </button>
      </div>

      {/* Center Hero & Action Buttons */}
      <div className="flex flex-col items-center justify-center my-auto w-full max-w-sm mx-auto">
        <div className="text-center mb-6 sm:mb-8">
          <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight leading-none text-amber-400 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
            MINI SNIPER
          </h1>
          <div className="inline-block mt-1 px-5 py-1 bg-red-600 border border-red-400/50 rounded-md shadow-lg -rotate-1">
            <span className="font-display text-xl sm:text-2xl font-bold tracking-widest text-white">
              STICKMAN FPS
            </span>
          </div>
        </div>

        <div className="w-full flex flex-col gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="w-full min-h-[56px] px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border-b-4 border-emerald-800 text-white font-display text-2xl font-bold tracking-wide flex items-center justify-between shadow-xl active:scale-[0.98] transition"
          >
            <span className="flex items-center gap-3">
              <Play className="w-6 h-6 fill-current" />
              <span>¡JUGAR!</span>
            </span>
            <Crosshair className="w-6 h-6 opacity-90" />
          </button>

          <button
            type="button"
            onClick={onOpenMissions}
            className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 border-b-4 border-amber-700 text-slate-950 font-bold text-base flex items-center gap-3 shadow-lg active:scale-[0.98] transition"
          >
            <MapPin className="w-5 h-5 shrink-0" />
            <span>Selección de misiones</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-slate-100 hover:bg-white border-b-4 border-slate-300 text-slate-900 font-bold text-base flex items-center gap-3 shadow-lg active:scale-[0.98] transition"
          >
            <Settings className="w-5 h-5 shrink-0" />
            <span>Configuración</span>
          </button>
        </div>
      </div>

      {/* Bottom Visual-Only Control Strip */}
      <div className="flex items-center justify-center gap-6 sm:gap-10 text-xs font-semibold text-slate-200">
        <span className="flex items-center gap-1.5">
          <Move className="w-4 h-4 text-amber-400" />
          <span>Mover</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Crosshair className="w-4 h-4 text-emerald-400" />
          <span>Apuntar</span>
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-red-400" aria-hidden="true">
            <path d="M12 2L14.5 7V18H9.5V7L12 2ZM9 19.5H15V22H9V19.5Z" />
          </svg>
          <span>Disparar</span>
        </span>
      </div>
    </div>
  );
}

interface MissionSelectScreenProps {
  progress: Record<number, MissionProgress>;
  onSelectMission: (mission: MissionConfig) => void;
  onBack: () => void;
}

const BIOME_GRADIENTS: Record<MissionConfig['biome'], string> = {
  base: 'from-amber-700/80 to-stone-900/95',
  forest: 'from-emerald-800/80 to-slate-950/95',
  facility: 'from-slate-600/80 to-slate-950/95',
  desert: 'from-orange-700/80 to-stone-950/95',
  camp: 'from-indigo-800/80 to-slate-950/95',
};

export function MissionSelectScreen({
  progress,
  onSelectMission,
  onBack,
}: MissionSelectScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-950/90 p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 my-auto">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              onBack();
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-semibold text-sm flex items-center gap-2 active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
            Selección de misiones
          </h2>
          <div className="w-20 hidden sm:block" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MISSIONS.map((m) => {
            const p = progress[m.id];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMission(m)}
                className={`group text-left rounded-2xl bg-gradient-to-br ${BIOME_GRADIENTS[m.biome]} border border-white/15 hover:border-amber-400/70 p-4 flex flex-col justify-between gap-4 shadow-xl active:scale-[0.98] transition`}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300">
                      {m.difficultyLabel}
                    </span>
                    {p?.completed && (
                      <span className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: 3 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < p.stars ? 'fill-amber-400 text-amber-400' : 'text-white/25'
                            }`}
                          />
                        ))}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white leading-tight">
                    {m.shortTitle}
                  </h3>
                  <p className="text-xs text-slate-200/85">{m.subtitle}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs font-mono-num text-slate-300">
                    {p?.bestTime != null ? `Mejor: ${p.bestTime.toFixed(1)}s` : 'Sin completar'}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-600 group-hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Jugar</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsScreenProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onBack: () => void;
}

export function SettingsScreen({
  settings,
  onUpdateSettings,
  onBack,
}: SettingsScreenProps) {
  const sensPresets = [
    { label: 'Baja', value: 0.65 },
    { label: 'Media', value: 1.0 },
    { label: 'Alta', value: 1.55 },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">Configuración</h2>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playClick();
              onBack();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold flex items-center gap-1.5 active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {/* SFX Toggle */}
          <div className="flex items-center justify-between py-2 border-b border-white/10">
            <div className="flex items-center gap-3">
              <Volume2 className="w-5 h-5 text-emerald-400" />
              <span className="text-sm font-semibold text-white">Efectos de sonido</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                const nextSfx = !settings.sfxEnabled;
                onUpdateSettings({ ...settings, sfxEnabled: nextSfx });
                if (nextSfx) {
                  window.setTimeout(() => soundEngine.playClick(), 0);
                }
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition ${
                settings.sfxEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.sfxEnabled ? 'Activado' : 'Desactivado'}
            </button>
          </div>

          {/* Music Toggle */}
          <div className="flex items-center justify-between py-2 border-b border-white/10">
            <div className="flex items-center gap-3">
              <Music className="w-5 h-5 text-amber-400" />
              <span className="text-sm font-semibold text-white">Música del menú</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playClick();
                onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled });
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition ${
                settings.musicEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.musicEnabled ? 'Activado' : 'Desactivado'}
            </button>
          </div>

          {/* Sensitivity */}
          <div className="flex flex-col gap-2.5 pt-1">
            <span className="text-sm font-semibold text-white">Sensibilidad de mira</span>
            <div className="grid grid-cols-3 gap-2">
              {sensPresets.map((preset) => {
                const active = Math.abs(settings.sensitivity - preset.value) < 0.15;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playClick();
                      onUpdateSettings({ ...settings, sensitivity: preset.value });
                    }}
                    className={`min-h-[44px] rounded-xl text-sm font-bold transition ${
                      active
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PauseModalProps {
  mission: MissionConfig;
  settings: GameSettings;
  onToggleAudio: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMissions: () => void;
  onMenu: () => void;
}

export function PauseModal({
  mission,
  settings,
  onToggleAudio,
  onResume,
  onRestart,
  onMissions,
  onMenu,
}: PauseModalProps) {
  const audioOn = settings.sfxEnabled || settings.musicEnabled;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl flex flex-col gap-4">
        <div className="relative text-center">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioOn ? 'Silenciar audio' : 'Activar audio'}
            className="absolute right-0 top-0 min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white flex items-center justify-center active:scale-95 transition"
          >
            {audioOn ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
          </button>
          <div className="text-xs font-semibold text-amber-400">{mission.title}</div>
          <h2 className="font-display text-3xl font-bold text-white mt-0.5">Pausa</h2>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onResume();
            }}
            className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Continuar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onRestart();
            }}
            className="w-full min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reiniciar misión</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onMissions();
            }}
            className="w-full min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <MapPin className="w-4 h-4" />
            <span>Cambiar de misión</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onMenu();
            }}
            className="w-full min-h-[48px] rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <span>Menú principal</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  outcome: 'victory' | 'defeat';
  mission: MissionConfig;
  hasNextMission: boolean;
  hud: HudSnapshot;
  onNextMission: () => void;
  onRestart: () => void;
  onMenu: () => void;
}

export function ResultModal({
  outcome,
  mission,
  hasNextMission,
  hud,
  onNextMission,
  onRestart,
  onMenu,
}: ResultModalProps) {
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;
  const stars =
    outcome === 'victory'
      ? accuracy >= 75 && hud.elapsedSeconds < 45
        ? 3
        : accuracy >= 50
          ? 2
          : 1
      : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          {outcome === 'victory' ? (
            <div className="w-16 h-16 rounded-2xl bg-emerald-600/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
              <Trophy className="w-9 h-9" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-red-600/20 border border-red-400/40 flex items-center justify-center text-red-400">
              <XCircle className="w-9 h-9" />
            </div>
          )}

          <span className="text-xs font-semibold text-slate-400">{mission.title}</span>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            {outcome === 'victory' ? '¡Misión completada!' : 'Misión fallida'}
          </h2>

          {outcome === 'victory' ? (
            <div className="flex items-center gap-1.5 mt-1">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Star
                  key={idx}
                  className={`w-7 h-7 ${
                    idx < stars ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-red-300 font-medium">
              {hud.defeatReason === 'shot'
                ? 'Un enemigo armado te detectó y abrió fuego.'
                : hud.defeatReason === 'ammo'
                  ? 'Te quedaste sin munición antes de completar los objetivos.'
                  : 'El objetivo principal logró escapar de la zona.'}
            </p>
          )}
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-3 gap-2 py-3 border-y border-white/10 text-center">
          <div>
            <div className="text-[11px] text-slate-400">Objetivos</div>
            <div className="font-mono-num text-lg font-bold text-white">
              {hud.targetsEliminated}/{hud.totalTargets}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Precisión</div>
            <div className="font-mono-num text-lg font-bold text-amber-400">{accuracy}%</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Tiempo</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400">
              {hud.elapsedSeconds.toFixed(1)}s
            </div>
          </div>
        </div>

        {outcome === 'victory' && hud.headshots > 0 && (
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>Tiros en la cabeza: {hud.headshots}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {outcome === 'victory' && hasNextMission && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onNextMission();
              }}
              className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition"
            >
              <span>Siguiente misión</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onRestart();
            }}
            className={`w-full min-h-[48px] rounded-xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition ${
              outcome === 'defeat'
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{outcome === 'defeat' ? 'Reintentar misión' : 'Repetir misión'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onMenu();
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 font-semibold flex items-center justify-center active:scale-[0.98] transition"
          >
            <span>Menú principal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
