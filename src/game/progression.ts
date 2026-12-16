import {
  AchievementDef,
  AimStats,
  DailyChallengeId,
  DailyChallengeStatus,
  DailyMetrics,
  GlobalPlayerStats,
  LeaderboardSessionBest,
  PlayerProgression,
  RankTierId,
  SessionRecordsMap,
  SkillRatings,
  WarmupPlaylistDef,
} from '../types/game';
import { LEVELS } from './levels';

export interface RankTierSpec {
  id: RankTierId;
  label: string;
  minRating: number;
  color: string;
}

export const RANK_TIERS: RankTierSpec[] = [
  { id: 'hierro', label: 'Hierro', minRating: 0, color: '#64748b' },
  { id: 'bronce', label: 'Bronce', minRating: 150, color: '#b45309' },
  { id: 'plata', label: 'Plata', minRating: 300, color: '#475569' },
  { id: 'oro', label: 'Oro', minRating: 450, color: '#d97706' },
  { id: 'platino', label: 'Platino', minRating: 600, color: '#0891b2' },
  { id: 'diamante', label: 'Diamante', minRating: 750, color: '#2563eb' },
  { id: 'maestro', label: 'Maestro', minRating: 875, color: '#7c3aed' },
  { id: 'apex', label: 'Apex', minRating: 950, color: '#ea580c' },
];

export const EMPTY_DAILY_METRICS: DailyMetrics = {
  sessionsToday: 0,
  hitsToday: 0,
  headshotsToday: 0,
  bestAccuracyToday: 0,
  bestScoreToday: 0,
  bestStreakToday: 0,
  bestTrackingToday: 0,
  bestReactionMsToday: 0,
};

export const DEFAULT_PLAYER_PROGRESSION: PlayerProgression = {
  xp: 0,
  unlockedAchievements: [],
  dailyDate: null,
  dailyMetrics: { ...EMPTY_DAILY_METRICS },
  completedDailyIds: [],
};

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeProgressionForDate(
  raw: PlayerProgression | undefined | null,
  dateKey: string = getTodayDateKey(),
): PlayerProgression {
  const safe = raw ?? DEFAULT_PLAYER_PROGRESSION;
  const unlocked = Array.isArray(safe.unlockedAchievements)
    ? Array.from(
        new Set(
          safe.unlockedAchievements.filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          ),
        ),
      ).slice(0, 24)
    : [];

  const isSameDay = safe.dailyDate === dateKey;
  const dm = safe.dailyMetrics ?? EMPTY_DAILY_METRICS;

  return {
    xp: Math.max(0, Math.round(safe.xp ?? 0)),
    unlockedAchievements: unlocked,
    dailyDate: dateKey,
    dailyMetrics: isSameDay
      ? {
          sessionsToday: Math.max(0, Math.round(dm.sessionsToday ?? 0)),
          hitsToday: Math.max(0, Math.round(dm.hitsToday ?? 0)),
          headshotsToday: Math.max(0, Math.round(dm.headshotsToday ?? 0)),
          bestAccuracyToday: Math.max(
            0,
            Math.min(100, Math.round(dm.bestAccuracyToday ?? 0)),
          ),
          bestScoreToday: Math.max(0, Math.round(dm.bestScoreToday ?? 0)),
          bestStreakToday: Math.max(0, Math.round(dm.bestStreakToday ?? 0)),
          bestTrackingToday: Math.max(
            0,
            Math.min(100, Math.round(dm.bestTrackingToday ?? 0)),
          ),
          bestReactionMsToday: Math.max(
            0,
            Math.round(dm.bestReactionMsToday ?? 0),
          ),
        }
      : { ...EMPTY_DAILY_METRICS },
    completedDailyIds: isSameDay
      ? Array.from(
          new Set(
            (safe.completedDailyIds ?? []).filter(
              (id): id is string => typeof id === 'string' && id.length > 0,
            ),
          ),
        ).slice(0, 6)
      : [],
  };
}

export function getMasteryLevelInfo(xp: number): {
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, Math.round(xp));
  const step = 250;
  const level = Math.floor(safeXp / step) + 1;
  const currentXpInLevel = safeXp % step;
  return {
    level: Math.min(999, level),
    currentXpInLevel,
    xpForNextLevel: step,
    progressPercent: Math.round((currentXpInLevel / step) * 100),
  };
}

export function getRankTierSpec(tierId: RankTierId): RankTierSpec {
  return RANK_TIERS.find((t) => t.id === tierId) ?? RANK_TIERS[0];
}

export function computeSkillRatings(recordsMap: SessionRecordsMap): SkillRatings {
  const categoryBest: Record<'precision' | 'speed' | 'tracking', number[]> = {
    precision: [],
    speed: [],
    tracking: [],
  };

  for (const lvlCfg of LEVELS) {
    const levelMult = 1 + (lvlCfg.level - 1) * 0.16;
    const scoreBenchmark = 900 + lvlCfg.level * 360;

    for (const sess of lvlCfg.sessions) {
      const rec = recordsMap[`${lvlCfg.level}-${sess.index}`];
      if (!rec || rec.bestScore <= 0) continue;

      const isTracking =
        sess.mode === 'tracking' || sess.mode === 'person_tracking';
      const scoreNorm = Math.min(1, rec.bestScore / scoreBenchmark);
      const qualityNorm = isTracking
        ? Math.min(1, (rec.bestTrackingPercent ?? rec.bestAccuracy) / 88)
        : Math.min(1, rec.bestAccuracy / 94);

      const sessionRating = Math.min(
        1000,
        Math.round((scoreNorm * 0.58 + qualityNorm * 0.42) * 760 * levelMult),
      );
      categoryBest[sess.category].push(sessionRating);
    }
  }

  const avgTopTwo = (list: number[]): number => {
    if (list.length === 0) return 0;
    const sorted = [...list].sort((a, b) => b - a).slice(0, 3);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    return Math.min(1000, Math.round(sum / sorted.length));
  };

  const precision = avgTopTwo(categoryBest.precision);
  const speed = avgTopTwo(categoryBest.speed);
  const tracking = avgTopTwo(categoryBest.tracking);

  const activeCategories = [precision, speed, tracking].filter((v) => v > 0);
  const overall =
    activeCategories.length > 0
      ? Math.min(
          1000,
          Math.round(
            (precision * 0.36 + speed * 0.32 + tracking * 0.32) *
              (activeCategories.length === 3
                ? 1
                : activeCategories.length === 2
                  ? 0.9
                  : 0.78),
          ),
        )
      : 0;

  let currentTier = RANK_TIERS[0];
  let nextTier: RankTierSpec | null = RANK_TIERS[1];

  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (overall >= RANK_TIERS[i].minRating) {
      currentTier = RANK_TIERS[i];
      nextTier = RANK_TIERS[i + 1] ?? null;
    }
  }

  const progressPercent = nextTier
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((overall - currentTier.minRating) /
              Math.max(1, nextTier.minRating - currentTier.minRating)) *
              100,
          ),
        ),
      )
    : 100;

  return {
    overall,
    precision,
    speed,
    tracking,
    tierId: currentTier.id,
    tierLabel: currentTier.label,
    tierColor: currentTier.color,
    nextTierLabel: nextTier ? nextTier.label : null,
    progressPercent,
    pointsToNext: nextTier ? Math.max(0, nextTier.minRating - overall) : 0,
  };
}

interface DailyChallengePoolItem {
  id: DailyChallengeId;
  group: 'habit' | 'precision' | 'action';
  title: string;
  description: string;
  targetValue: number;
  unit: string;
  rewardXp: number;
  evaluate: (m: DailyMetrics) => { currentValue: number; completed: boolean };
}

const DAILY_POOL: DailyChallengePoolItem[] = [
  {
    id: 'daily_sessions_3',
    group: 'habit',
    title: 'Sesión Constante',
    description: 'Completa 3 sesiones de entrenamiento hoy.',
    targetValue: 3,
    unit: 'sesiones',
    rewardXp: 120,
    evaluate: (m) => ({
      currentValue: Math.min(3, m.sessionsToday),
      completed: m.sessionsToday >= 3,
    }),
  },
  {
    id: 'daily_hits_120',
    group: 'habit',
    title: 'Volumen de Fuego',
    description: 'Consigue 120 aciertos acumulados hoy.',
    targetValue: 120,
    unit: 'aciertos',
    rewardXp: 130,
    evaluate: (m) => ({
      currentValue: Math.min(120, m.hitsToday),
      completed: m.hitsToday >= 120,
    }),
  },
  {
    id: 'daily_sessions_5',
    group: 'habit',
    title: 'Maratón Táctica',
    description: 'Completa 5 sesiones de entrenamiento hoy.',
    targetValue: 5,
    unit: 'sesiones',
    rewardXp: 180,
    evaluate: (m) => ({
      currentValue: Math.min(5, m.sessionsToday),
      completed: m.sessionsToday >= 5,
    }),
  },
  {
    id: 'daily_accuracy_75',
    group: 'precision',
    title: 'Control Limpio',
    description: 'Termina una sesión con al menos 75% de precisión.',
    targetValue: 75,
    unit: '%',
    rewardXp: 140,
    evaluate: (m) => ({
      currentValue: Math.min(75, m.bestAccuracyToday),
      completed: m.bestAccuracyToday >= 75,
    }),
  },
  {
    id: 'daily_streak_12',
    group: 'precision',
    title: 'Racha Certera',
    description: 'Alcanza una racha de 12 aciertos seguidos hoy.',
    targetValue: 12,
    unit: 'racha',
    rewardXp: 140,
    evaluate: (m) => ({
      currentValue: Math.min(12, m.bestStreakToday),
      completed: m.bestStreakToday >= 12,
    }),
  },
  {
    id: 'daily_score_1200',
    group: 'precision',
    title: 'Marca Sólida',
    description: 'Supera 1.200 pts en una sola sesión hoy.',
    targetValue: 1200,
    unit: 'pts',
    rewardXp: 160,
    evaluate: (m) => ({
      currentValue: Math.min(1200, m.bestScoreToday),
      completed: m.bestScoreToday >= 1200,
    }),
  },
  {
    id: 'daily_headshots_15',
    group: 'action',
    title: 'Foco en la Cabeza',
    description: 'Suma 15 headshots durante el día de hoy.',
    targetValue: 15,
    unit: 'HS',
    rewardXp: 150,
    evaluate: (m) => ({
      currentValue: Math.min(15, m.headshotsToday),
      completed: m.headshotsToday >= 15,
    }),
  },
  {
    id: 'daily_reaction_380',
    group: 'action',
    title: 'Disparo Rápido',
    description: 'Logra reacción promedio de 380 ms o menos en una sesión.',
    targetValue: 380,
    unit: 'ms',
    rewardXp: 170,
    evaluate: (m) => ({
      currentValue: m.bestReactionMsToday,
      completed: m.bestReactionMsToday > 0 && m.bestReactionMsToday <= 380,
    }),
  },
  {
    id: 'daily_tracking_55',
    group: 'action',
    title: 'Seguimiento Firme',
    description: 'Supera 55% sobre objetivo en Tracking o Personas.',
    targetValue: 55,
    unit: '%',
    rewardXp: 150,
    evaluate: (m) => ({
      currentValue: Math.min(55, m.bestTrackingToday),
      completed: m.bestTrackingToday >= 55,
    }),
  },
];

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDailyChallengesStatus(
  progression: PlayerProgression,
  dateKey: string = getTodayDateKey(),
): DailyChallengeStatus[] {
  const norm = normalizeProgressionForDate(progression, dateKey);
  const seed = hashDateKey(dateKey);

  const habitPool = DAILY_POOL.filter((d) => d.group === 'habit');
  const precisionPool = DAILY_POOL.filter((d) => d.group === 'precision');
  const actionPool = DAILY_POOL.filter((d) => d.group === 'action');

  const picked = [
    habitPool[seed % habitPool.length],
    precisionPool[(seed >> 2) % precisionPool.length],
    actionPool[(seed >> 4) % actionPool.length],
  ];

  return picked.map((item) => {
    const res = item.evaluate(norm.dailyMetrics);
    const alreadySaved = norm.completedDailyIds.includes(item.id);
    const completed = alreadySaved || res.completed;
    const progressPercent =
      item.id === 'daily_reaction_380'
        ? completed
          ? 100
          : res.currentValue > 0
            ? Math.max(15, Math.min(95, Math.round((380 / res.currentValue) * 100)))
            : 0
        : Math.min(100, Math.round((res.currentValue / item.targetValue) * 100));

    return {
      id: item.id,
      title: item.title,
      description: item.description,
      currentValue: res.currentValue,
      targetValue: item.targetValue,
      unit: item.unit,
      rewardXp: item.rewardXp,
      completed,
      progressPercent,
    };
  });
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_session',
    title: 'Primer Despliegue',
    description: 'Completa tu primera sesión de entrenamiento.',
    xpReward: 100,
    category: 'habit',
  },
  {
    id: 'sharpshooter_80',
    title: 'Puntería Quirúrgica',
    description: 'Logra al menos 80% de precisión (mín. 15 disparos).',
    xpReward: 150,
    category: 'precision',
  },
  {
    id: 'sharpshooter_92',
    title: 'Precisión Absoluta',
    description: 'Logra al menos 92% de precisión (mín. 20 disparos).',
    xpReward: 250,
    category: 'precision',
  },
  {
    id: 'headhunter_50',
    title: 'Cazador de Cabezas',
    description: 'Acumula 50 headshots en sesiones.',
    xpReward: 150,
    category: 'precision',
  },
  {
    id: 'headhunter_250',
    title: 'Cirujano Táctico',
    description: 'Acumula 250 headshots en sesiones.',
    xpReward: 300,
    category: 'precision',
  },
  {
    id: 'lightning_320',
    title: 'Reflejos Eléctricos',
    description: 'Consigue reacción promedio de 320 ms o menos.',
    xpReward: 220,
    category: 'speed',
  },
  {
    id: 'streak_15',
    title: 'Mano Firme',
    description: 'Alcanza una racha de 15 aciertos consecutivos.',
    xpReward: 150,
    category: 'precision',
  },
  {
    id: 'streak_30',
    title: 'Imparable',
    description: 'Alcanza una racha de 30 aciertos consecutivos.',
    xpReward: 260,
    category: 'precision',
  },
  {
    id: 'tracker_70',
    title: 'Imán Visual',
    description: 'Mantén 70% o más sobre objetivo en Tracking.',
    xpReward: 200,
    category: 'tracking',
  },
  {
    id: 'daily_habit_3',
    title: 'Constancia',
    description: 'Entrena durante 3 días consecutivos.',
    xpReward: 180,
    category: 'habit',
  },
  {
    id: 'veteran_25',
    title: 'Veterano del Campo',
    description: 'Completa 25 sesiones de entrenamiento.',
    xpReward: 250,
    category: 'habit',
  },
  {
    id: 'level_3_unlock',
    title: 'Ascenso Táctico',
    description: 'Desbloquea el Nivel 3 de dificultad.',
    xpReward: 220,
    category: 'habit',
  },
];

export const WARMUP_PLAYLISTS: WarmupPlaylistDef[] = [
  {
    id: 'warmup_express',
    title: 'Calentamiento Express',
    subtitle: 'Activa muñeca, reflejos y seguimiento en 3 pasos rápidos.',
    totalMinutesLabel: '1m 30s',
    steps: [
      { sessionIndex: 0, durationSeconds: 30 }, // Estático
      { sessionIndex: 2, durationSeconds: 30 }, // Reacción
      { sessionIndex: 5, durationSeconds: 30 }, // Tracking Esfera
    ],
  },
  {
    id: 'flick_master',
    title: 'Maestría de Flicks y Headshots',
    subtitle: 'Secuencia enfocada en precisión pura y puntería a la cabeza.',
    totalMinutesLabel: '2m 15s',
    steps: [
      { sessionIndex: 0, durationSeconds: 45 }, // Estático
      { sessionIndex: 1, durationSeconds: 45 }, // Tela de Araña
      { sessionIndex: 4, durationSeconds: 45 }, // Headshots
    ],
  },
  {
    id: 'pro_complete',
    title: 'Circuito Completo',
    subtitle: 'Recorrido integral por las 3 áreas: precisión, velocidad y tracking.',
    totalMinutesLabel: '2m 30s',
    steps: [
      { sessionIndex: 0, durationSeconds: 30 }, // Estático
      { sessionIndex: 1, durationSeconds: 30 }, // Tela de Araña
      { sessionIndex: 2, durationSeconds: 30 }, // Reacción
      { sessionIndex: 3, durationSeconds: 30 }, // Movimiento
      { sessionIndex: 6, durationSeconds: 30 }, // Tracking Personas
    ],
  },
];

export function evaluateSessionProgression(params: {
  prevProgression: PlayerProgression;
  sessionStats: AimStats;
  updatedRecords: SessionRecordsMap;
  updatedGlobal: GlobalPlayerStats;
  dateKey?: string;
}): {
  nextProgression: PlayerProgression;
  newlyUnlockedAchievements: AchievementDef[];
  newlyCompletedDaily: DailyChallengeStatus[];
  xpEarned: number;
} {
  const dateKey = params.dateKey ?? getTodayDateKey();
  const base = normalizeProgressionForDate(params.prevProgression, dateKey);
  const { sessionStats, updatedRecords, updatedGlobal } = params;

  const isTracking =
    sessionStats.sessionMode === 'tracking' ||
    sessionStats.sessionMode === 'person_tracking';

  const prevDaily = base.dailyMetrics;
  const nextDailyMetrics: DailyMetrics = {
    sessionsToday: prevDaily.sessionsToday + 1,
    hitsToday: prevDaily.hitsToday + sessionStats.hits,
    headshotsToday: prevDaily.headshotsToday + sessionStats.headshots,
    bestAccuracyToday: !isTracking
      ? Math.max(prevDaily.bestAccuracyToday, Math.round(sessionStats.accuracy))
      : prevDaily.bestAccuracyToday,
    bestScoreToday: Math.max(prevDaily.bestScoreToday, sessionStats.score),
    bestStreakToday: Math.max(prevDaily.bestStreakToday, sessionStats.bestStreak),
    bestTrackingToday: isTracking
      ? Math.max(
          prevDaily.bestTrackingToday,
          Math.round(sessionStats.trackingPercent),
        )
      : prevDaily.bestTrackingToday,
    bestReactionMsToday:
      sessionStats.avgReactionMs > 0
        ? prevDaily.bestReactionMsToday > 0
          ? Math.min(prevDaily.bestReactionMsToday, sessionStats.avgReactionMs)
          : sessionStats.avgReactionMs
        : prevDaily.bestReactionMsToday,
  };

  let tempProg: PlayerProgression = {
    ...base,
    dailyDate: dateKey,
    dailyMetrics: nextDailyMetrics,
  };

  // Evaluate daily challenges
  const dailyStatuses = getDailyChallengesStatus(tempProg, dateKey);
  const newlyCompletedDaily: DailyChallengeStatus[] = [];
  const nextCompletedDailyIds = [...base.completedDailyIds];
  let dailyXp = 0;

  for (const dc of dailyStatuses) {
    if (dc.completed && !nextCompletedDailyIds.includes(dc.id)) {
      nextCompletedDailyIds.push(dc.id);
      newlyCompletedDaily.push(dc);
      dailyXp += dc.rewardXp;
    }
  }

  // Evaluate achievements
  const lvl1Score = LEVELS[0].sessions.reduce(
    (s, cfg) => s + (updatedRecords[`1-${cfg.index}`]?.bestScore ?? 0),
    0,
  );
  const lvl2Score = LEVELS[1].sessions.reduce(
    (s, cfg) => s + (updatedRecords[`2-${cfg.index}`]?.bestScore ?? 0),
    0,
  );
  const lvl3Unlocked =
    lvl1Score >= LEVELS[1].unlockPrevLevelScore &&
    lvl2Score >= LEVELS[2].unlockPrevLevelScore;

  const unlockedSet = new Set(base.unlockedAchievements);
  const newlyUnlockedAchievements: AchievementDef[] = [];
  let achievementXp = 0;

  const checkUnlock = (id: string, condition: boolean) => {
    if (!condition || unlockedSet.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    unlockedSet.add(id);
    newlyUnlockedAchievements.push(def);
    achievementXp += def.xpReward;
  };

  checkUnlock('first_session', updatedGlobal.totalSessions >= 1);
  checkUnlock(
    'sharpshooter_80',
    !isTracking && sessionStats.shots >= 15 && sessionStats.accuracy >= 80,
  );
  checkUnlock(
    'sharpshooter_92',
    !isTracking && sessionStats.shots >= 20 && sessionStats.accuracy >= 92,
  );
  checkUnlock('headhunter_50', updatedGlobal.totalHeadshots >= 50);
  checkUnlock('headhunter_250', updatedGlobal.totalHeadshots >= 250);
  checkUnlock(
    'lightning_320',
    sessionStats.avgReactionMs > 0 && sessionStats.avgReactionMs <= 320,
  );
  checkUnlock('streak_15', sessionStats.bestStreak >= 15);
  checkUnlock('streak_30', sessionStats.bestStreak >= 30);
  checkUnlock('tracker_70', isTracking && sessionStats.trackingPercent >= 70);
  checkUnlock('daily_habit_3', updatedGlobal.dayStreak >= 3);
  checkUnlock('veteran_25', updatedGlobal.totalSessions >= 25);
  checkUnlock('level_3_unlock', lvl3Unlocked);

  const sessionBaseXp =
    40 + Math.min(80, Math.round(sessionStats.score / 25));
  const xpEarned = sessionBaseXp + dailyXp + achievementXp;

  tempProg = {
    xp: base.xp + xpEarned,
    unlockedAchievements: Array.from(unlockedSet).slice(0, 24),
    dailyDate: dateKey,
    dailyMetrics: nextDailyMetrics,
    completedDailyIds: Array.from(new Set(nextCompletedDailyIds)).slice(0, 6),
  };

  return {
    nextProgression: tempProg,
    newlyUnlockedAchievements,
    newlyCompletedDaily,
    xpEarned,
  };
}

export function buildCompactSessionScores(
  recordsMap: SessionRecordsMap,
): Record<string, LeaderboardSessionBest> {
  const out: Record<string, LeaderboardSessionBest> = {};
  const entries = Object.entries(recordsMap).slice(0, 40);
  for (const [key, rec] of entries) {
    if (!rec || rec.bestScore <= 0) continue;
    out[key] = {
      score: Math.max(0, Math.round(rec.bestScore)),
      accuracy: Math.max(0, Math.min(100, Math.round(rec.bestAccuracy ?? 0))),
      trackingPercent: Math.max(
        0,
        Math.min(100, Math.round(rec.bestTrackingPercent ?? 0)),
      ),
    };
  }
  return out;
}
