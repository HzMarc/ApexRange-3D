export type GamePhase = 'title' | 'ready' | 'playing' | 'paused' | 'results';

export type WeaponId = 'pistol' | 'revolver' | 'smg';

export type SessionMode =
  | 'static'
  | 'spider'
  | 'reaction'
  | 'movement'
  | 'headshot'
  | 'tracking'
  | 'person_tracking';

export type SessionCategory = 'precision' | 'speed' | 'tracking';

export type SpeedPreset = 'level' | 'slow' | 'medium' | 'fast';

export type MovementTrajectory = 'horizontal' | 'vertical' | 'random';

export interface SessionLaunchOptions {
  durationOverride: number | null;
  speedPreset: SpeedPreset;
  trajectory: MovementTrajectory;
  reactionLifetimeOverride: number | null;
}

export interface SessionConfig {
  id: string;
  index: number;
  mode: SessionMode;
  category: SessionCategory;
  name: string;
  description: string;
  durationSeconds: number;
}

export interface LevelConfig {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  subtitle: string;
  sphereRadius: number;
  speedMultiplier: number;
  reactionLifetimeSeconds: number;
  reactionConcurrent: number;
  unlockPrevLevelScore: number;
  sessions: SessionConfig[];
}

export interface WeaponSoundProfile {
  baseFreq: number;
  punchFreq: number;
  noiseDuration: number;
  noiseFilterFreq: number;
  gain: number;
  mechDelayMs: number;
  mechFreq: number;
}

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3;
  name: string;
  caliber: string;
  fireMode: 'SEMI' | 'AUTO';
  magSize: number;
  reloadDuration: number;
  cooldown: number;
  recoilKickZ: number;
  recoilKickY: number;
  recoilPitch: number;
  cameraKickPitch: number;
  recoilRollJitter: number;
  recoverySpeed: number;
  slideTravel: number;
  sound: WeaponSoundProfile;
}

export interface SessionTimelinePoint {
  second: number;
  label: string;
  accuracy: number | null;
  intervalAccuracy: number | null;
  reactionMs: number | null;
  cumulativeReactionMs: number | null;
  hits: number;
  misses: number;
}

export interface AimStats {
  phase: GamePhase;
  level: number;
  sessionIndex: number;
  sessionMode: SessionMode;
  sessionName: string;
  weaponId: WeaponId;
  ammoInMag: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number;
  reloadsCount: number;
  timeRemaining: number;
  duration: number;
  score: number;
  hits: number;
  shots: number;
  misses: number;
  headshots: number;
  bodyHits: number;
  expiredTargets: number;
  streak: number;
  bestStreak: number;
  accuracy: number;
  avgReactionMs: number;
  trackingPercent: number;
  isTrackingOnTarget: boolean;
  lastHitZone: 'head' | 'body' | null;
  lastHitTick: number;
  isPointerLocked: boolean;
  timeline: SessionTimelinePoint[];
}

export interface SavedBestRecord {
  bestScore: number;
  lastScore?: number;
  previousScore?: number;
  playsCount?: number;
  bestAccuracy: number;
  bestHits: number;
  bestTrackingPercent?: number;
}

export type SessionRecordsMap = Record<string, SavedBestRecord>;

export interface GlobalPlayerStats {
  totalScore: number;
  totalShots: number;
  totalHits: number;
  totalSessions: number;
  totalHeadshots: number;
  dayStreak: number;
  lastPlayedDate: string | null;
  lastSession: { level: number; sessionIndex: number } | null;
}

export interface UserAccountProfile {
  uid: string;
  nickname: string;
  email: string;
  photoUrl: string;
  providers: string[];
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
}
