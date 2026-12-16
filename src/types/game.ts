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

export type GameSensPresetId =
  | 'apexrange'
  | 'valorant'
  | 'cs2'
  | 'apex'
  | 'ow2';

export type CrosshairStyle = 'cross' | 'dot' | 't_cross' | 'circle_dot';

export type MapThemeId = 'studio' | 'tactical_dark' | 'grid_blueprint';

export type TargetColorId = 'orange' | 'cyan' | 'lime' | 'magenta' | 'red';

export interface PlayerSettings {
  sensitivity: number;
  dpi: number;
  adsMultiplier: number;
  sensGame: GameSensPresetId;
  crosshairScale: number;
  crosshairStyle: CrosshairStyle;
  crosshairColor: string;
  crosshairThickness: number;
  crosshairLength: number;
  crosshairGap: number;
  crosshairCenterDot: boolean;
  crosshairOutline: boolean;
  crosshairDynamic: boolean;
  mapTheme: MapThemeId;
  targetColor: TargetColorId;
  showWeapon: boolean;
  fov: number;
  volume: number;
  muted: boolean;
}

export interface AimStats {
  phase: GamePhase;
  level: number;
  sessionIndex: number;
  sessionMode: SessionMode;
  sessionName: string;
  isCustomSession: boolean;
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
  minReactionMs: number;
  maxReactionMs: number;
  hitsPerMinute: number;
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

export type RankTierId =
  | 'hierro'
  | 'bronce'
  | 'plata'
  | 'oro'
  | 'platino'
  | 'diamante'
  | 'maestro'
  | 'apex';

export interface SkillRatings {
  overall: number;
  precision: number;
  speed: number;
  tracking: number;
  tierId: RankTierId;
  tierLabel: string;
  tierColor: string;
  nextTierLabel: string | null;
  progressPercent: number;
  pointsToNext: number;
}

export interface DailyMetrics {
  sessionsToday: number;
  hitsToday: number;
  headshotsToday: number;
  bestAccuracyToday: number;
  bestScoreToday: number;
  bestStreakToday: number;
  bestTrackingToday: number;
  bestReactionMsToday: number;
}

export interface PlayerProgression {
  xp: number;
  unlockedAchievements: string[];
  dailyDate: string | null;
  dailyMetrics: DailyMetrics;
  completedDailyIds: string[];
}

export type DailyChallengeId =
  | 'daily_sessions_3'
  | 'daily_accuracy_75'
  | 'daily_headshots_15'
  | 'daily_score_1200'
  | 'daily_reaction_380'
  | 'daily_tracking_55'
  | 'daily_streak_12'
  | 'daily_hits_120'
  | 'daily_sessions_5';

export interface DailyChallengeStatus {
  id: DailyChallengeId;
  title: string;
  description: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  rewardXp: number;
  completed: boolean;
  progressPercent: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  category: 'precision' | 'speed' | 'tracking' | 'habit';
}

export interface WarmupPlaylistStep {
  sessionIndex: number;
  durationSeconds: number;
}

export interface WarmupPlaylistDef {
  id: string;
  title: string;
  subtitle: string;
  totalMinutesLabel: string;
  steps: WarmupPlaylistStep[];
}

export interface ActivePlaylistState {
  playlistId: string;
  title: string;
  level: number;
  stepIndex: number;
  steps: WarmupPlaylistStep[];
  accumulatedScore: number;
  accumulatedAccuracySum: number;
  completedSteps: number;
}

export interface LeaderboardSessionBest {
  score: number;
  accuracy: number;
  trackingPercent: number;
}

export interface LeaderboardProfileEntry {
  uid: string;
  nickname: string;
  rankId: RankTierId;
  rankScore: number;
  totalScore: number;
  totalSessions: number;
  bestAccuracy: number;
  playerLevel: number;
  sessionScores: Record<string, LeaderboardSessionBest>;
  isPublic: boolean;
}

export interface UserAccountProfile {
  uid: string;
  nickname: string;
  email: string;
  photoUrl: string;
  providers: string[];
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
  settings?: PlayerSettings;
  progression?: PlayerProgression;
}

