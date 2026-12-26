export type MissionBiome = 'base' | 'forest' | 'facility' | 'desert' | 'camp';

export type EnemyBehavior = 'idle' | 'walk' | 'run' | 'patrol_change';

export type EnemyAlertState = 'calm' | 'investigating' | 'alert' | 'searching';

export interface Waypoint {
  x: number;
  y?: number;
  z: number;
  pause?: number;
}

export interface CoverSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  shieldSide: 'left' | 'right';
}

export interface EnemyConfig {
  id: string;
  isPrimary: boolean;
  behavior: EnemyBehavior;
  speed: number;
  waypoints: Waypoint[];
  facingAngle?: number;
  hasWeapon?: boolean;
}

export interface MissionConfig {
  id: number;
  title: string;
  shortTitle: string;
  biome: MissionBiome;
  subtitle: string;
  difficultyLabel: string;
  magSize: number;
  totalAmmo: number;
  alertEscapeTime: number;
  detectDuration: number;
  playerSpawn: { x: number; y: number; z: number; yaw: number; pitch: number };
  coverSpots: CoverSpot[];
  moveBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  groundColor: string;
  accentColor: string;
  escapePoint: { x: number; z: number };
  enemies: EnemyConfig[];
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sensitivity: number;
}

export interface MissionProgress {
  completed: boolean;
  stars: number;
  bestTime: number | null;
  headshots: number;
}

export type ScreenMode = 'menu' | 'missions' | 'settings' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface HudSnapshot {
  targetsEliminated: number;
  totalTargets: number;
  primaryEliminated: boolean;
  ammoInMag: number;
  reserveAmmo: number;
  magSize: number;
  isReloading: boolean;
  isScoped: boolean;
  zoomLevel: number;
  alertTriggered: boolean;
  escapeSecondsLeft: number;
  escapeProgress: number;
  dangerLevel: number;
  dangerScreenPos: {
    x: number;
    y: number;
    visible: boolean;
  };
  coverIndex: number;
  coverCount: number;
  isChangingCover: boolean;
  repositionCountdown: number | null; // seconds left (0..5) or null
  investigatingCount: number;
  alertedCount: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  elapsedSeconds: number;
  defeatReason: 'escaped' | 'ammo' | 'shot' | null;
  hitFeedback: {
    id: number;
    isHeadshot: boolean;
    isElimination: boolean;
    isPrimary: boolean;
  } | null;
  primaryScreenPos: {
    x: number;
    y: number;
    visible: boolean;
  };
}
