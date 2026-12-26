import { useCallback, useEffect, useRef, useState } from 'react';
import { MISSIONS } from './data/missions';
import { soundEngine } from './audio/soundEngine';
import { SniperViewport, type MoveInput } from './game/SniperViewport';
import { GameHud } from './components/GameHud';
import {
  MainMenu,
  MissionSelectScreen,
  PauseModal,
  ResultModal,
  SettingsScreen,
} from './components/MenuScreens';
import type {
  GameSettings,
  HudSnapshot,
  MissionConfig,
  MissionProgress,
  ScreenMode,
} from './types/game';

const SETTINGS_KEY = 'mini_sniper_settings_v1';
const PROGRESS_KEY = 'mini_sniper_progress_v1';

const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true,
  musicEnabled: true,
  sensitivity: 1.0,
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadProgress(): Record<number, MissionProgress> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function createInitialHud(mission: MissionConfig): HudSnapshot {
  return {
    targetsEliminated: 0,
    totalTargets: mission.enemies.length,
    primaryEliminated: false,
    ammoInMag: mission.magSize,
    reserveAmmo: mission.totalAmmo - mission.magSize,
    magSize: mission.magSize,
    isReloading: false,
    isScoped: false,
    zoomLevel: 1,
    alertTriggered: false,
    escapeSecondsLeft: mission.alertEscapeTime,
    escapeProgress: 1,
    dangerLevel: 0,
    dangerScreenPos: { x: 0.5, y: 0.5, visible: false },
    coverIndex: 0,
    coverCount: mission.coverSpots.length,
    isChangingCover: false,
    repositionCountdown: null,
    investigatingCount: 0,
    alertedCount: 0,
    shotsFired: 0,
    shotsHit: 0,
    headshots: 0,
    elapsedSeconds: 0,
    defeatReason: null,
    hitFeedback: null,
    primaryScreenPos: { x: 0.5, y: 0.5, visible: false },
  };
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [progress, setProgress] = useState<Record<number, MissionProgress>>(() => loadProgress());
  const [mode, setMode] = useState<ScreenMode>('menu');
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [restartToken, setRestartToken] = useState<number>(0);

  const activeMission = MISSIONS[missionIndex] ?? MISSIONS[0];

  const [scopeActive, setScopeActive] = useState(false);
  const [scopeOverlayVisible, setScopeOverlayVisible] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(4);
  const [muzzlePulseKey, setMuzzlePulseKey] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(activeMission));

  const moveInputRef = useRef<MoveInput>({ x: 0, y: 0 });
  const fireCountRef = useRef<number>(0);
  const reloadCountRef = useRef<number>(0);
  const coverChangeCountRef = useRef<number>(0);

  // Sync audio settings
  useEffect(() => {
    soundEngine.setSettings(settings.sfxEnabled, settings.musicEnabled);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota
    }
  }, [settings]);

  const audioStateRef = useRef({
    mode,
    biome: activeMission.biome,
    musicEnabled: settings.musicEnabled,
  });
  audioStateRef.current = {
    mode,
    biome: activeMission.biome,
    musicEnabled: settings.musicEnabled,
  };

  // Unlock AudioContext on the very first touch/tap for Android & iOS browsers
  useEffect(() => {
    const unlockOnGesture = () => {
      soundEngine.unlock();
      const { mode: m, biome, musicEnabled } = audioStateRef.current;
      if (m === 'menu' || m === 'missions' || m === 'settings') {
        if (musicEnabled) soundEngine.startMenuMusic();
      } else if (m === 'playing') {
        soundEngine.startAmbient(biome);
      }
      window.removeEventListener('pointerdown', unlockOnGesture, true);
      window.removeEventListener('touchstart', unlockOnGesture, true);
      window.removeEventListener('keydown', unlockOnGesture, true);
    };
    window.addEventListener('pointerdown', unlockOnGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockOnGesture, { capture: true, passive: true });
    window.addEventListener('keydown', unlockOnGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture, true);
      window.removeEventListener('touchstart', unlockOnGesture, true);
      window.removeEventListener('keydown', unlockOnGesture, true);
    };
  }, []);

  // Manage menu music vs mission ambient soundscape
  useEffect(() => {
    if (mode === 'menu' || mode === 'missions' || mode === 'settings') {
      soundEngine.stopAmbient();
      if (settings.musicEnabled) {
        soundEngine.startMenuMusic();
      }
    } else if (mode === 'playing') {
      soundEngine.stopMenuMusic();
      soundEngine.startAmbient(activeMission.biome);
    } else {
      soundEngine.stopAmbient();
    }
  }, [mode, activeMission.biome, settings.musicEnabled]);

  // Desktop keyboard shortcuts for Aim (Shift/Right-Click) and Shoot (Space) & Reload (R)
  useEffect(() => {
    if (mode !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        fireCountRef.current += 1;
        setMuzzlePulseKey((k) => k + 1);
      } else if (e.code === 'KeyE' || e.code === 'ShiftLeft') {
        setScopeActive((prev) => {
          const next = !prev;
          soundEngine.playScopeToggle(next);
          return next;
        });
      } else if (e.code === 'KeyR') {
        reloadCountRef.current += 1;
      } else if (e.code === 'KeyC') {
        coverChangeCountRef.current += 1;
      } else if (e.code === 'Escape') {
        setScopeActive(false);
        setScopeOverlayVisible(false);
        setMode('paused');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const startMission = useCallback((index: number) => {
    soundEngine.unlock();
    const m = MISSIONS[index] ?? MISSIONS[0];
    setMissionIndex(index);
    setScopeActive(false);
    setScopeOverlayVisible(false);
    setZoomLevel(4);
    setHud(createInitialHud(m));
    moveInputRef.current = { x: 0, y: 0 };
    setRestartToken((t) => t + 1);
    setMode('playing');
  }, []);

  const handlePlayFromMenu = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    // Pick first uncompleted mission, or Mission 1 if all completed
    const nextIdx = MISSIONS.findIndex((m) => !progress[m.id]?.completed);
    startMission(nextIdx >= 0 ? nextIdx : 0);
  };

  const handleToggleScope = () => {
    soundEngine.unlock();
    setScopeActive((prev) => {
      const next = !prev;
      soundEngine.playScopeToggle(next);
      return next;
    });
  };

  const handleCycleZoom = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    setZoomLevel((z) => (z === 4 ? 8 : 4));
  };

  const handleShoot = () => {
    soundEngine.unlock();
    fireCountRef.current += 1;
    setMuzzlePulseKey((k) => k + 1);
  };

  const handleReload = () => {
    soundEngine.unlock();
    reloadCountRef.current += 1;
  };

  const handleChangeCover = () => {
    soundEngine.unlock();
    coverChangeCountRef.current += 1;
  };

  const handleRequestScopeOff = useCallback(() => {
    setScopeActive(false);
    setScopeOverlayVisible(false);
  }, []);

  const handleMissionEnd = useCallback(
    (outcome: 'victory' | 'defeat', finalSnap: HudSnapshot) => {
      setScopeActive(false);
      setScopeOverlayVisible(false);
      moveInputRef.current = { x: 0, y: 0 };
      setHud(finalSnap);

      if (outcome === 'victory') {
        const accuracy =
          finalSnap.shotsFired > 0
            ? Math.round((finalSnap.shotsHit / finalSnap.shotsFired) * 100)
            : 0;
        const earnedStars =
          accuracy >= 75 && finalSnap.elapsedSeconds < 45 ? 3 : accuracy >= 50 ? 2 : 1;

        setProgress((prev) => {
          const existing = prev[activeMission.id];
          const updated: Record<number, MissionProgress> = {
            ...prev,
            [activeMission.id]: {
              completed: true,
              stars: Math.max(existing?.stars ?? 0, earnedStars),
              bestTime:
                existing?.bestTime != null
                  ? Math.min(existing.bestTime, finalSnap.elapsedSeconds)
                  : finalSnap.elapsedSeconds,
              headshots: Math.max(existing?.headshots ?? 0, finalSnap.headshots),
            },
          };
          try {
            localStorage.setItem(PROGRESS_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
      }

      setMode(outcome);
    },
    [activeMission.id]
  );

  const handleToggleAudio = () => {
    soundEngine.unlock();
    const currentlyOn = settings.sfxEnabled || settings.musicEnabled;
    const nextOn = !currentlyOn;
    soundEngine.setSettings(nextOn, nextOn);
    setSettings((prev) => ({
      ...prev,
      sfxEnabled: nextOn,
      musicEnabled: nextOn,
    }));
    if (nextOn) {
      soundEngine.playClick();
      if (mode === 'menu' || mode === 'missions' || mode === 'settings') {
        soundEngine.startMenuMusic();
      }
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Persistent 3D WebGL Viewport */}
      <SniperViewport
        mission={activeMission}
        mode={mode}
        sensitivity={settings.sensitivity}
        moveInputRef={moveInputRef}
        scopeActive={scopeActive}
        zoomLevel={zoomLevel}
        fireCountRef={fireCountRef}
        reloadCountRef={reloadCountRef}
        coverChangeCountRef={coverChangeCountRef}
        restartToken={restartToken}
        onHudUpdate={setHud}
        onScopeVisualChange={setScopeOverlayVisible}
        onRequestScopeOff={handleRequestScopeOff}
        onMissionEnd={handleMissionEnd}
      />

      {/* Screen Layers */}
      {mode === 'menu' && (
        <MainMenu
          settings={settings}
          onPlay={handlePlayFromMenu}
          onOpenMissions={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('missions');
          }}
          onOpenSettings={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('settings');
          }}
          onToggleAudio={handleToggleAudio}
        />
      )}

      {mode === 'missions' && (
        <MissionSelectScreen
          progress={progress}
          onSelectMission={(m) => {
            soundEngine.playClick();
            const idx = MISSIONS.findIndex((item) => item.id === m.id);
            startMission(idx >= 0 ? idx : 0);
          }}
          onBack={() => setMode('menu')}
        />
      )}

      {mode === 'settings' && (
        <SettingsScreen
          settings={settings}
          onUpdateSettings={setSettings}
          onBack={() => setMode('menu')}
        />
      )}

      {mode === 'playing' && (
        <GameHud
          mission={activeMission}
          hud={hud}
          scopeActive={scopeActive}
          scopeOverlayVisible={scopeOverlayVisible}
          zoomLevel={zoomLevel}
          muzzlePulseKey={muzzlePulseKey}
          moveInputRef={moveInputRef}
          onToggleScope={handleToggleScope}
          onCycleZoom={handleCycleZoom}
          onShoot={handleShoot}
          onReload={handleReload}
          onChangeCover={handleChangeCover}
          onPause={() => {
            soundEngine.playClick();
            setScopeActive(false);
            setScopeOverlayVisible(false);
            moveInputRef.current = { x: 0, y: 0 };
            setMode('paused');
          }}
        />
      )}

      {mode === 'paused' && (
        <PauseModal
          mission={activeMission}
          settings={settings}
          onToggleAudio={handleToggleAudio}
          onResume={() => setMode('playing')}
          onRestart={() => startMission(missionIndex)}
          onMissions={() => {
            setMissionIndex(0);
            setMode('missions');
          }}
          onMenu={() => {
            setMissionIndex(0);
            setMode('menu');
          }}
        />
      )}

      {(mode === 'victory' || mode === 'defeat') && (
        <ResultModal
          outcome={mode}
          mission={activeMission}
          hasNextMission={missionIndex < MISSIONS.length - 1}
          hud={hud}
          onNextMission={() => startMission(missionIndex + 1)}
          onRestart={() => startMission(missionIndex)}
          onMenu={() => {
            setMissionIndex(0);
            setMode('menu');
          }}
        />
      )}
    </main>
  );
}
