import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  ListChecks,
  Lock,
  Medal,
  Play,
  RefreshCw,
  Shield,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { LEVELS } from '../game/levels';
import {
  ACHIEVEMENTS,
  computeSkillRatings,
  getDailyChallengesStatus,
  getMasteryLevelInfo,
  getRankTierSpec,
  WARMUP_PLAYLISTS,
} from '../game/progression';
import { fetchTopLeaderboardProfiles } from '../services/userAccountService';
import {
  GlobalPlayerStats,
  LeaderboardProfileEntry,
  PlayerProgression,
  RankTierId,
  SessionRecordsMap,
  UserAccountProfile,
  WarmupPlaylistDef,
} from '../types/game';

export type ProgressionTabId = 'rank' | 'daily' | 'achievements' | 'stats';

export const RankEmblem: React.FC<{
  tierId: RankTierId;
  size?: 'sm' | 'md' | 'lg';
}> = ({ tierId, size = 'md' }) => {
  const spec = getRankTierSpec(tierId);
  const dim =
    size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-12 w-12' : 'h-8 w-8';

  return (
    <svg
      viewBox="0 0 36 36"
      className={`${dim} shrink-0`}
      aria-label={`Rango ${spec.label}`}
    >
      <path
        d="M18 3 L31 8.5 V18.5 C31 26.2 25.2 31.4 18 33.5 C10.8 31.4 5 26.2 5 18.5 V8.5 Z"
        fill={spec.color}
        fillOpacity="0.16"
        stroke={spec.color}
        strokeWidth="2.4"
      />
      <path
        d="M12 19 L18 12.5 L24 19 L18 25.5 Z"
        fill={spec.color}
      />
    </svg>
  );
};

interface ProgressionModalProps {
  open: boolean;
  initialTab?: ProgressionTabId;
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
  progression: PlayerProgression;
  isGuest: boolean;
  onClose: () => void;
}

export const ProgressionModal: React.FC<ProgressionModalProps> = ({
  open,
  initialTab = 'rank',
  recordsMap,
  globalStats,
  progression,
  isGuest,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ProgressionTabId>(initialTab);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const ratings = computeSkillRatings(recordsMap);
  const mastery = getMasteryLevelInfo(progression.xp);
  const dailyList = getDailyChallengesStatus(progression);
  const completedDailyCount = dailyList.filter((d) => d.completed).length;
  const unlockedSet = new Set(progression.unlockedAchievements);
  const globalAvgAccuracy =
    globalStats.totalShots > 0
      ? Math.round((globalStats.totalHits / globalStats.totalShots) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.58)' }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-300 p-5 text-slate-900 shadow-2xl"
        style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-lg font-black text-slate-900">
                Progreso del Jugador
              </h3>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 tabular-nums">
                <span>Rango {ratings.tierLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Maestría Nv. {mastery.level}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Retos hoy {completedDailyCount}/{dailyList.length}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-3 grid shrink-0 grid-cols-4 gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
          {(
            [
              { id: 'rank', label: 'Rango y Nivel' },
              {
                id: 'daily',
                label: `Retos (${completedDailyCount}/${dailyList.length})`,
              },
              {
                id: 'achievements',
                label: `Logros (${unlockedSet.size}/${ACHIEVEMENTS.length})`,
              },
              { id: 'stats', label: 'Estadísticas' },
            ] as { id: ProgressionTabId; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer truncate rounded px-2 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isGuest && (
          <div className="mt-2.5 shrink-0 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            Modo invitado: tu progreso de sesión, logros y retos solo se conserva mientras permanezcas en esta vista.
          </div>
        )}

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {activeTab === 'rank' && (
            <div className="space-y-4">
              {/* Primary Rank + Mastery */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-3">
                    <RankEmblem tierId={ratings.tierId} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-500">
                        Rango Competitivo
                      </div>
                      <div className="text-xl font-black text-slate-900">
                        {ratings.tierLabel}
                      </div>
                      <div className="text-xs font-bold text-orange-600 tabular-nums">
                        {ratings.overall} / 1000 pts de habilidad
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                      <span>
                        {ratings.nextTierLabel
                          ? `Hacia ${ratings.nextTierLabel}`
                          : 'Rango máximo alcanzado'}
                      </span>
                      <span>
                        {ratings.nextTierLabel
                          ? `${ratings.pointsToNext} pts restantes`
                          : '100%'}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-orange-600 transition-all"
                        style={{ width: `${ratings.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-500">
                        Nivel de Maestría
                      </div>
                      <div className="text-xl font-black text-slate-900 tabular-nums">
                        Nivel {mastery.level}
                      </div>
                      <div className="text-xs font-bold text-sky-700 tabular-nums">
                        {progression.xp.toLocaleString('es-ES')} XP totales
                      </div>
                    </div>
                    <Shield className="h-9 w-9 text-sky-600" />
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                      <span>Siguiente nivel</span>
                      <span>
                        {mastery.currentXpInLevel} / {mastery.xpForNextLevel} XP
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-sky-600 transition-all"
                        style={{ width: `${mastery.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Category Skill Breakdown */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Desglose por Área de Entrenamiento
                  </h4>
                  <span className="text-xs font-semibold text-slate-500">
                    Basado en tus récords oficiales
                  </span>
                </div>
                <div className="space-y-3">
                  {[
                    {
                      label: 'Precisión (Estático, Araña, Headshots)',
                      val: ratings.precision,
                      barCls: 'bg-orange-600',
                    },
                    {
                      label: 'Velocidad (Reacción y Movimiento)',
                      val: ratings.speed,
                      barCls: 'bg-sky-600',
                    },
                    {
                      label: 'Seguimiento (Tracking Esfera y Personas)',
                      val: ratings.tracking,
                      barCls: 'bg-emerald-600',
                    },
                  ].map((cat) => (
                    <div key={cat.label}>
                      <div className="mb-1 flex justify-between text-xs font-bold text-slate-700 tabular-nums">
                        <span>{cat.label}</span>
                        <span>{cat.val} / 1000</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full ${cat.barCls}`}
                          style={{
                            width: `${Math.min(100, Math.round(cat.val / 10))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'daily' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>
                  Tres objetivos diarios compartidos para ganar XP extra
                </span>
                <span className="tabular-nums">
                  {completedDailyCount} de {dailyList.length} completados
                </span>
              </div>

              {dailyList.map((dc) => (
                <div
                  key={dc.id}
                  className={`rounded-lg border p-3.5 ${
                    dc.completed
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {dc.completed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Target className="h-4 w-4 shrink-0 text-orange-600" />
                        )}
                        <span className="text-sm font-extrabold text-slate-900">
                          {dc.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {dc.description}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-xs font-extrabold text-orange-600">
                        +{dc.rewardXp} XP
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        {dc.id === 'daily_reaction_380'
                          ? dc.currentValue > 0
                            ? `${dc.currentValue} ms`
                            : 'Sin registro'
                          : `${dc.currentValue} / ${dc.targetValue} ${dc.unit}`}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full transition-all ${
                        dc.completed ? 'bg-emerald-600' : 'bg-orange-600'
                      }`}
                      style={{ width: `${dc.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'achievements' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = unlockedSet.has(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-start gap-3 rounded-lg border p-3 ${
                      unlocked
                        ? 'border-orange-300 bg-orange-50/60'
                        : 'border-slate-200 bg-white opacity-80'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                        unlocked
                          ? 'border-orange-400 bg-orange-600 text-white'
                          : 'border-slate-200 bg-slate-100 text-slate-400'
                      }`}
                    >
                      {unlocked ? (
                        <Medal className="h-4 w-4" />
                      ) : (
                        <Lock className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold text-slate-900">
                          {ach.title}
                        </span>
                        <span className="shrink-0 text-[11px] font-bold text-orange-600 tabular-nums">
                          +{ach.xpReward} XP
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug font-medium text-slate-600">
                        {ach.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'stats' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500">
                    Puntos Totales
                  </div>
                  <div className="mt-1 text-2xl font-black text-orange-600 tabular-nums">
                    {globalStats.totalScore.toLocaleString('es-ES')}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500">
                    Precisión Promedio
                  </div>
                  <div className="mt-1 text-2xl font-black text-sky-600 tabular-nums">
                    {globalAvgAccuracy}%
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500">
                    Racha de Días
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-2xl font-black text-emerald-600 tabular-nums">
                    <Flame className="h-5 w-5 text-orange-500" />
                    {globalStats.dayStreak}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500">
                    Sesiones Jugadas
                  </div>
                  <div className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                    {globalStats.totalSessions}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 tabular-nums">
                <span>Headshots Totales</span>
                <span className="text-amber-600">
                  {globalStats.totalHeadshots}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 tabular-nums">
                <span>Disparos Acertados / Realizados</span>
                <span className="text-slate-900">
                  {globalStats.totalHits.toLocaleString('es-ES')} /{' '}
                  {globalStats.totalShots.toLocaleString('es-ES')}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex shrink-0 justify-end border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-slate-900 px-5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

interface WarmupModalProps {
  open: boolean;
  selectedLevel: number;
  onStartPlaylist: (playlist: WarmupPlaylistDef, level: number) => void;
  onClose: () => void;
}

export const WarmupModal: React.FC<WarmupModalProps> = ({
  open,
  selectedLevel,
  onStartPlaylist,
  onClose,
}) => {
  if (!open) return null;

  const levelCfg = LEVELS.find((l) => l.level === selectedLevel) ?? LEVELS[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.58)' }}
    >
      <div
        className="w-full max-w-xl rounded-lg border border-slate-300 p-5 text-slate-900 shadow-2xl"
        style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-lg font-black text-slate-900">
                Rutinas de Calentamiento
              </h3>
              <p className="text-xs font-semibold text-slate-500">
                Secuencias guiadas en {levelCfg.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {WARMUP_PLAYLISTS.map((pl) => (
            <div
              key={pl.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <span>{pl.title}</span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {pl.totalMinutesLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-600">
                  {pl.subtitle}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-700">
                  {pl.steps.map((st, idx) => {
                    const sess = levelCfg.sessions.find(
                      (s) => s.index === st.sessionIndex,
                    );
                    return (
                      <React.Fragment key={`${pl.id}-${idx}`}>
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-slate-400">
                            →
                          </span>
                        )}
                        <span className="tabular-nums">
                          {sess?.name ?? 'Sesión'} ({st.durationSeconds}s)
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartPlaylist(pl, levelCfg.level);
                }}
                className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-orange-600 px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white hover:bg-orange-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Iniciar
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-end border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};

interface LeaderboardModalProps {
  open: boolean;
  isGuest: boolean;
  userProfile: UserAccountProfile | null;
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
  progression: PlayerProgression;
  selectedLevel: number;
  selectedSessionIndex: number;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  isGuest,
  userProfile,
  recordsMap,
  globalStats,
  progression,
  selectedLevel,
  selectedSessionIndex,
  onClose,
}) => {
  const [mode, setMode] = useState<'global' | 'session'>('global');
  const [filterLevel, setFilterLevel] = useState(selectedLevel);
  const [filterSession, setFilterSession] = useState(selectedSessionIndex);
  const [entries, setEntries] = useState<LeaderboardProfileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (isGuest || !userProfile) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchTopLeaderboardProfiles(30);
      setEntries(list);
    } catch {
      setErrorMsg('No se pudo cargar la tabla de clasificación.');
    } finally {
      setLoading(false);
    }
  }, [isGuest, userProfile]);

  useEffect(() => {
    if (open) {
      setFilterLevel(selectedLevel);
      setFilterSession(selectedSessionIndex);
      void loadLeaderboard();
    }
  }, [open, selectedLevel, selectedSessionIndex, loadLeaderboard]);

  if (!open) return null;

  // Merge current user into fetched entries so they always see their own placement
  const mergedEntries: LeaderboardProfileEntry[] = (() => {
    if (!userProfile) return entries;
    const ratings = computeSkillRatings(recordsMap);
    const mastery = getMasteryLevelInfo(progression.xp);
    const avgAcc =
      globalStats.totalShots > 0
        ? Math.round((globalStats.totalHits / globalStats.totalShots) * 100)
        : 0;
    const sessionScores: LeaderboardProfileEntry['sessionScores'] = {};
    for (const [k, rec] of Object.entries(recordsMap)) {
      if (rec.bestScore > 0) {
        sessionScores[k] = {
          score: rec.bestScore,
          accuracy: Math.round(rec.bestAccuracy),
          trackingPercent: Math.round(rec.bestTrackingPercent ?? 0),
        };
      }
    }
    const selfEntry: LeaderboardProfileEntry = {
      uid: userProfile.uid,
      nickname: userProfile.nickname,
      rankId: ratings.tierId,
      rankScore: ratings.overall,
      totalScore: globalStats.totalScore,
      totalSessions: globalStats.totalSessions,
      bestAccuracy: avgAcc,
      playerLevel: mastery.level,
      sessionScores,
      isPublic: true,
    };
    const withoutSelf = entries.filter((e) => e.uid !== userProfile.uid);
    return [...withoutSelf, selfEntry];
  })();

  const sessionKey = `${filterLevel}-${filterSession}`;
  const filterLevelCfg =
    LEVELS.find((l) => l.level === filterLevel) ?? LEVELS[0];
  const filterSessionCfg =
    filterLevelCfg.sessions.find((s) => s.index === filterSession) ??
    filterLevelCfg.sessions[0];
  const isTrackSession =
    filterSessionCfg.mode === 'tracking' ||
    filterSessionCfg.mode === 'person_tracking';

  const sortedRows =
    mode === 'global'
      ? [...mergedEntries].sort(
          (a, b) => b.rankScore - a.rankScore || b.totalScore - a.totalScore,
        )
      : [...mergedEntries]
          .filter((e) => (e.sessionScores[sessionKey]?.score ?? 0) > 0)
          .sort(
            (a, b) =>
              (b.sessionScores[sessionKey]?.score ?? 0) -
              (a.sessionScores[sessionKey]?.score ?? 0),
          );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.58)' }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-300 p-5 text-slate-900 shadow-2xl"
        style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-lg font-black text-slate-900">
                Tabla de Clasificación
              </h3>
              <p className="text-xs font-semibold text-slate-500">
                Mejores jugadores registrados en partidas oficiales
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isGuest && (
              <button
                type="button"
                onClick={() => void loadLeaderboard()}
                disabled={loading}
                title="Actualizar ranking"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="mt-3 grid shrink-0 grid-cols-2 gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('global')}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
              mode === 'global'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ranking Global
          </button>
          <button
            type="button"
            onClick={() => setMode('session')}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
              mode === 'session'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Por Sesión Oficial
          </button>
        </div>

        {mode === 'session' && !isGuest && (
          <div className="mt-2.5 flex shrink-0 flex-wrap items-center gap-2">
            <div className="flex gap-1">
              {LEVELS.map((l) => (
                <button
                  key={l.level}
                  type="button"
                  onClick={() => setFilterLevel(l.level)}
                  className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-extrabold whitespace-nowrap ${
                    filterLevel === l.level
                      ? 'border-orange-600 bg-orange-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Nv.{l.level}
                </button>
              ))}
            </div>
            <select
              value={filterSession}
              onChange={(e) => setFilterSession(parseInt(e.target.value, 10))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              {filterLevelCfg.sessions.map((s) => (
                <option key={s.index} value={s.index}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {isGuest ? (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
              <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
              <div className="mt-2 text-sm font-extrabold text-slate-900">
                Inicia sesión para competir en la tabla global
              </div>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Las cuentas verificadas publican automáticamente su rango y mejores puntuaciones oficiales sin exponer datos privados.
              </p>
            </div>
          ) : loading && entries.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs font-bold text-slate-500">
              Cargando clasificación...
            </div>
          ) : errorMsg ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center text-xs font-bold text-red-700">
              {errorMsg}
            </div>
          ) : sortedRows.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs font-bold text-slate-500">
              Todavía no hay marcas registradas para esta sesión oficial.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Jugador</th>
                  <th className="py-2 pr-2">Rango</th>
                  <th className="py-2 pr-2 text-right">
                    {mode === 'global' ? 'Rating' : 'Puntos'}
                  </th>
                  <th className="py-2 text-right">
                    {mode === 'global'
                      ? 'Precisión'
                      : isTrackSession
                        ? 'Tracking'
                        : 'Precisión'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.slice(0, 25).map((row, idx) => {
                  const isMe = row.uid === userProfile?.uid;
                  const rankSpec = getRankTierSpec(row.rankId);
                  const sessData = row.sessionScores[sessionKey];

                  return (
                    <tr
                      key={row.uid}
                      className={`border-b border-slate-100 ${
                        isMe ? 'bg-orange-50 font-bold' : 'bg-white'
                      }`}
                    >
                      <td className="py-2.5 pr-2 font-black text-slate-700 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="max-w-[160px] truncate font-extrabold text-slate-900">
                            {row.nickname}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-extrabold text-orange-600">
                              (Tú)
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
                          Maestría Nv. {row.playerLevel} · {row.totalSessions} sesiones
                        </div>
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="flex items-center gap-1.5">
                          <RankEmblem tierId={row.rankId} size="sm" />
                          <span className="text-xs font-bold text-slate-800">
                            {rankSpec.label}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 text-right font-black text-orange-600 tabular-nums">
                        {mode === 'global'
                          ? `${row.rankScore} pts`
                          : `${sessData?.score ?? 0} pts`}
                      </td>
                      <td className="py-2.5 text-right font-bold text-slate-700 tabular-nums">
                        {mode === 'global'
                          ? `${row.bestAccuracy}%`
                          : isTrackSession
                            ? `${sessData?.trackingPercent ?? 0}%`
                            : `${sessData?.accuracy ?? 0}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 flex shrink-0 justify-end border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-slate-900 px-5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
