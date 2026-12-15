import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crosshair,
  Download,
  Flame,
  Gauge,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Minus,
  Move,
  Network,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  User as UserIcon,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { LEVELS } from '../game/levels';
import { WEAPON_LIST } from '../game/weapons';
import { SessionAnalyticsCharts } from './SessionAnalyticsCharts';
import {
  AimStats,
  GlobalPlayerStats,
  LevelConfig,
  MovementTrajectory,
  SavedBestRecord,
  SessionConfig,
  SessionLaunchOptions,
  SessionMode,
  SessionRecordsMap,
  SpeedPreset,
  UserAccountProfile,
  WeaponId,
} from '../types/game';

interface OverlaysProps {
  stats: AimStats;
  selectedLevel: number;
  selectedSessionIndex: number;
  launchOptions: SessionLaunchOptions;
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
  resultRecordStatus: { isNewRecord: boolean; previousBest: number } | null;
  userProfile: UserAccountProfile | null;
  isGuest: boolean;
  sensitivity: number;
  crosshairScale: number;
  fov: number;
  volume: number;
  muted: boolean;
  onSelectLevel: (level: number) => void;
  onSelectSessionIndex: (index: number) => void;
  onLaunchOptionsChange: (next: SessionLaunchOptions) => void;
  onStartSession: (level: number, sessionIndex: number) => void;
  onBeginSession: () => void;
  onNextSession: () => void;
  onReturnToMenu: () => void;
  onResume: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onSensitivityChange: (val: number) => void;
  onCrosshairScaleChange: (val: number) => void;
  onFovChange: (val: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onDownloadReport: () => void;
  onSignOut: () => void;
  onExitGuest: () => void;
  onUpdateNickname: (nickname: string) => Promise<void>;
  onLinkGoogle: () => Promise<void>;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getCategoryModeIcon(mode: SessionMode) {
  switch (mode) {
    case 'static':
      return <Target className="h-4 w-4 shrink-0 text-orange-600" />;
    case 'spider':
      return <Network className="h-4 w-4 shrink-0 text-orange-600" />;
    case 'headshot':
      return <Crosshair className="h-4 w-4 shrink-0 text-orange-600" />;
    case 'reaction':
      return <Timer className="h-4 w-4 shrink-0 text-sky-600" />;
    case 'movement':
      return <Move className="h-4 w-4 shrink-0 text-sky-600" />;
    case 'tracking':
      return <Radar className="h-4 w-4 shrink-0 text-emerald-600" />;
    case 'person_tracking':
      return <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
}

function getReadyHint(mode: SessionMode): string {
  switch (mode) {
    case 'headshot':
      return 'Cilindro redondeado = 1x cuerpo · Esfera superior = 3x Headshot.';
    case 'reaction':
      return 'Impacta los objetivos antes de que desaparezcan de pantalla.';
    case 'tracking':
      return 'Mantén el puntero dentro de la esfera en movimiento para sumar puntos.';
    case 'person_tracking':
      return 'Sigue a la persona en movimiento: solo suma puntos sobre su cabeza.';
    case 'spider':
      return 'Alterna centro y periferia; si fallas un tiro vuelves al centro.';
    default:
      return 'El tiempo y el movimiento comenzarán al pulsar Empezar.';
  }
}

function getLevelTotalScore(
  level: number,
  recordsMap: SessionRecordsMap,
): number {
  const cfg = LEVELS.find((l) => l.level === level);
  if (!cfg) return 0;
  return cfg.sessions.reduce((sum, s) => {
    const rec = recordsMap[`${level}-${s.index}`];
    return sum + (rec?.bestScore ?? 0);
  }, 0);
}

function getLevelProgress(
  levelCfg: LevelConfig,
  recordsMap: SessionRecordsMap,
): { percent: number; stars: number; unlocked: boolean; prevScore: number } {
  const completedCount = levelCfg.sessions.filter((s) => {
    const rec = recordsMap[`${levelCfg.level}-${s.index}`];
    return rec && rec.bestScore > 0;
  }).length;
  const percent = Math.round((completedCount / levelCfg.sessions.length) * 100);
  const stars =
    completedCount >= 6 ? 3 : completedCount >= 4 ? 2 : completedCount >= 2 ? 1 : 0;

  if (levelCfg.level === 1) {
    return { percent, stars, unlocked: true, prevScore: 0 };
  }
  const prevScore = getLevelTotalScore(levelCfg.level - 1, recordsMap);
  return {
    percent,
    stars,
    unlocked: prevScore >= levelCfg.unlockPrevLevelScore,
    prevScore,
  };
}

function getTrend(record?: SavedBestRecord): 'up' | 'down' | 'same' | null {
  if (
    !record ||
    record.lastScore === undefined ||
    record.previousScore === undefined
  ) {
    return null;
  }
  if (record.lastScore > record.previousScore) return 'up';
  if (record.lastScore < record.previousScore) return 'down';
  return 'same';
}

const WeaponSilhouette: React.FC<{ id: WeaponId; active: boolean }> = ({
  id,
  active,
}) => {
  const fillMain = active ? '#ea580c' : '#334155';
  const fillAccent = active ? '#1e293b' : '#64748b';

  if (id === 'pistol') {
    return (
      <svg viewBox="0 0 96 48" className="h-9 w-20 shrink-0" aria-hidden="true">
        {/* Slide */}
        <rect x="14" y="10" width="60" height="11" rx="2" fill={fillMain} />
        {/* Front & Rear Sights */}
        <rect x="17" y="7" width="4" height="3" fill={fillAccent} />
        <rect x="66" y="7" width="4" height="3" fill={fillAccent} />
        {/* Frame & Rail */}
        <rect x="20" y="21" width="48" height="5" rx="1" fill={fillAccent} />
        {/* Trigger Guard */}
        <path
          d="M36 26 L48 26 L46 34 L36 34 Z"
          fill="none"
          stroke={fillAccent}
          strokeWidth="2.4"
        />
        {/* Grip */}
        <polygon points="18,24 33,24 28,44 13,42" fill={fillAccent} />
      </svg>
    );
  }

  if (id === 'revolver') {
    return (
      <svg viewBox="0 0 96 48" className="h-9 w-20 shrink-0" aria-hidden="true">
        {/* Long Vented Barrel */}
        <rect x="44" y="11" width="40" height="8" rx="1.5" fill={fillMain} />
        <rect x="44" y="19" width="32" height="3" fill={fillAccent} />
        {/* Front Sight */}
        <polygon points="79,11 83,7 84,11" fill={fillAccent} />
        {/* Cylinder */}
        <rect x="24" y="12" width="18" height="14" rx="3" fill={fillMain} />
        <line x1="27" y1="15" x2="39" y2="15" stroke="#ffffff" strokeWidth="1.2" opacity="0.5" />
        <line x1="27" y1="22" x2="39" y2="22" stroke="#ffffff" strokeWidth="1.2" opacity="0.5" />
        {/* Hammer & Top Strap */}
        <polygon points="17,11 24,11 22,16 15,15" fill={fillAccent} />
        {/* Swept Grip */}
        <path d="M16 25 L26 25 L20 44 L10 41 Z" fill={fillAccent} />
        {/* Trigger Guard */}
        <circle cx="33" cy="30" r="4.5" fill="none" stroke={fillAccent} strokeWidth="2.2" />
      </svg>
    );
  }

  // SMG silhouette
  return (
    <svg viewBox="0 0 96 48" className="h-9 w-20 shrink-0" aria-hidden="true">
      {/* Compact Stock */}
      <polygon points="6,14 18,14 18,22 8,24" fill={fillAccent} />
      {/* Receiver */}
      <rect x="18" y="12" width="48" height="12" rx="2" fill={fillMain} />
      {/* Top Optic */}
      <rect x="30" y="7" width="16" height="4.5" rx="1" fill={fillAccent} />
      {/* Shroud & Barrel */}
      <rect x="66" y="14" width="22" height="7" rx="1" fill={fillAccent} />
      {/* Extended Magazine */}
      <polygon points="44,24 53,24 56,45 47,45" fill={fillMain} />
      {/* Pistol Grip */}
      <polygon points="22,24 31,24 27,40 19,39" fill={fillAccent} />
    </svg>
  );
};

export const Overlays: React.FC<OverlaysProps> = ({
  stats,
  selectedLevel,
  selectedSessionIndex,
  launchOptions,
  recordsMap,
  globalStats,
  resultRecordStatus,
  userProfile,
  isGuest,
  sensitivity,
  crosshairScale,
  fov,
  volume,
  muted,
  onSelectLevel,
  onSelectSessionIndex,
  onLaunchOptionsChange,
  onStartSession,
  onBeginSession,
  onNextSession,
  onReturnToMenu,
  onResume,
  onSelectWeapon,
  onSensitivityChange,
  onCrosshairScaleChange,
  onFovChange,
  onVolumeChange,
  onToggleMute,
  onDownloadReport,
  onSignOut,
  onExitGuest,
  onUpdateNickname,
  onLinkGoogle,
}) => {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const resultsTotalSessions = LEVELS[0].sessions.length;
  const resultsHasNext =
    stats.level < 5 || stats.sessionIndex < resultsTotalSessions - 1;

  useEffect(() => {
    if (stats.phase !== 'results') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (e.code === 'KeyR') {
        e.preventDefault();
        onStartSession(stats.level, stats.sessionIndex);
      } else if (e.key === 'Enter') {
        if (target && target.tagName === 'BUTTON') return;
        e.preventDefault();
        if (resultsHasNext) {
          onNextSession();
        } else {
          onReturnToMenu();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stats.phase,
    stats.level,
    stats.sessionIndex,
    resultsHasNext,
    onStartSession,
    onNextSession,
    onReturnToMenu,
  ]);

  // =========================================================================
  // 1. MAIN MENU (ONLY MENU SCALED TO 80%, 4 ROWS, ZERO SCROLL, CATEGORIZED)
  // =========================================================================
  if (stats.phase === 'title') {
    const activeLevelCfg =
      LEVELS.find((l) => l.level === selectedLevel) ?? LEVELS[0];
    const selectedSession =
      activeLevelCfg.sessions.find((s) => s.index === selectedSessionIndex) ??
      activeLevelCfg.sessions[0];

    const precisionSessions = activeLevelCfg.sessions.filter(
      (s) => s.category === 'precision',
    );
    const speedSessions = activeLevelCfg.sessions.filter(
      (s) => s.category === 'speed',
    );
    const trackingSessions = activeLevelCfg.sessions.filter(
      (s) => s.category === 'tracking',
    );

    const continueTarget = globalStats.lastSession ?? {
      level: 1,
      sessionIndex: 0,
    };
    const continueLevelCfg =
      LEVELS.find((l) => l.level === continueTarget.level) ?? LEVELS[0];
    const continueSessionCfg =
      continueLevelCfg.sessions.find(
        (s) => s.index === continueTarget.sessionIndex,
      ) ?? continueLevelCfg.sessions[0];

    const globalAvgAccuracy =
      globalStats.totalShots > 0
        ? Math.round((globalStats.totalHits / globalStats.totalShots) * 100)
        : 0;

    const speedPresets: { id: SpeedPreset; label: string }[] = [
      {
        id: 'level',
        label: `Por nivel · ${activeLevelCfg.speedMultiplier.toFixed(2)}x`,
      },
      { id: 'slow', label: 'Lenta' },
      { id: 'medium', label: 'Media' },
      { id: 'fast', label: 'Rápida' },
    ];

    const trajectories: { id: MovementTrajectory; label: string }[] = [
      { id: 'horizontal', label: 'Horizontal' },
      { id: 'vertical', label: 'Vertical' },
      { id: 'random', label: 'Aleatoria' },
    ];

    const durationOptions: { val: number | null; label: string }[] = [
      {
        val: null,
        label: `Por nivel · ${formatSeconds(selectedSession.durationSeconds)}`,
      },
      { val: 30, label: '30s' },
      { val: 60, label: '60s' },
      { val: 120, label: '120s' },
    ];

    const reactionOptions: { val: number | null; label: string }[] = [
      {
        val: null,
        label: `Por nivel · ${activeLevelCfg.reactionLifetimeSeconds.toFixed(2)}s`,
      },
      { val: 0.5, label: '0.5s' },
      { val: 0.8, label: '0.8s' },
      { val: 1.2, label: '1.2s' },
      { val: 1.6, label: '1.6s' },
      { val: 2.0, label: '2.0s' },
    ];

    const renderSessionCard = (session: SessionConfig) => {
      const record = recordsMap[`${activeLevelCfg.level}-${session.index}`];
      const isSelected = selectedSession.index === session.index;
      const effectiveDuration =
        launchOptions.durationOverride ?? session.durationSeconds;
      const isTrackMode =
        session.mode === 'tracking' || session.mode === 'person_tracking';
      const trend = getTrend(record);
      const hasRecord = Boolean(record && (record.playsCount ?? 0) > 0);

      return (
        <div
          key={session.id}
          onClick={() => onSelectSessionIndex(session.index)}
          className={`flex min-w-0 cursor-pointer flex-col justify-between rounded-md border p-3 transition-colors ${
            isSelected
              ? 'border-2 border-orange-600 bg-orange-50/75 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {getCategoryModeIcon(session.mode)}
                <h3 className="truncate text-sm font-extrabold text-slate-900">
                  {session.name}
                </h3>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {isSelected && (
                  <span className="rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide whitespace-nowrap text-white uppercase">
                    Seleccionada
                  </span>
                )}
                <span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-slate-800 tabular-nums">
                  <Clock className="h-3 w-3 text-slate-600" />
                  {formatSeconds(effectiveDuration)}
                </span>
              </div>
            </div>

            <p className="text-xs leading-snug font-medium text-slate-700">
              {session.description}
            </p>
          </div>

          <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/80 pt-2">
            {/* Record + Accuracy + Trend OR "Nueva" badge */}
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold whitespace-nowrap">
              {hasRecord && record ? (
                <div className="flex items-center gap-1 text-slate-900 tabular-nums">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                  <span>{record.bestScore} pts</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-700">
                    {isTrackMode && record.bestTrackingPercent !== undefined
                      ? `${Math.round(record.bestTrackingPercent)}%`
                      : `${Math.round(record.bestAccuracy)}%`}
                  </span>
                  {trend === 'up' && (
                    <span
                      title="Mejoró respecto a la última partida"
                      className="inline-flex items-center rounded bg-emerald-100 px-1 py-0.5 text-[10px] font-extrabold text-emerald-700"
                    >
                      <TrendingUp className="h-3 w-3" />
                    </span>
                  )}
                  {trend === 'down' && (
                    <span
                      title="Empeoró respecto a la última partida"
                      className="inline-flex items-center rounded bg-rose-100 px-1 py-0.5 text-[10px] font-extrabold text-rose-700"
                    >
                      <TrendingDown className="h-3 w-3" />
                    </span>
                  )}
                  {trend === 'same' && (
                    <span
                      title="Igual que la última partida"
                      className="inline-flex items-center rounded bg-slate-100 px-1 py-0.5 text-[10px] font-bold text-slate-500"
                    >
                      <Minus className="h-3 w-3" />
                    </span>
                  )}
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-sky-800">
                  <Sparkles className="h-3 w-3" />
                  Nueva
                </span>
              )}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {isSelected && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCustomizeOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-100"
                >
                  <Wrench className="h-3 w-3 text-slate-700" />
                  Personalizar
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSessionIndex(session.index);
                  onStartSession(activeLevelCfg.level, session.index);
                }}
                className="flex cursor-pointer items-center gap-1 rounded bg-orange-600 px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap text-white transition-colors hover:bg-orange-500"
              >
                <Play className="h-3 w-3 fill-current" />
                Entrar
              </button>
            </div>
          </div>
        </div>
      );
    };

    const showSpeedControl =
      selectedSession.mode === 'movement' ||
      selectedSession.mode === 'tracking' ||
      selectedSession.mode === 'person_tracking';
    const showTrajectoryControl = selectedSession.mode === 'movement';
    const showReactionControl = selectedSession.mode === 'reaction';

    return (
      <>
        <div className="fixed inset-0 z-30 flex items-center justify-center overflow-hidden p-2">
          {/* 80% scaled Menu Shell ONLY — zero scroll, 4 rows visible */}
          <div
            className="flex w-[118%] max-w-[1380px] shrink-0 flex-col gap-3 rounded-xl border border-slate-300/95 p-4 shadow-2xl"
            style={{
              backgroundColor: 'rgba(248, 250, 252, 0.96)',
              transform: 'scale(0.8)',
              transformOrigin: 'center center',
            }}
          >
            {/* ROW 1: Brand + Flow Guide + Continuar + Estadísticas + Ajustes */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-4">
                <svg
                  viewBox="0 0 360 64"
                  className="h-10 w-auto"
                  aria-label="ApexRange 3D"
                >
                  <g fill="none" fillRule="evenodd">
                    <circle cx="24" cy="32" r="18" stroke="#ef4444" strokeWidth="2.8" />
                    <line x1="24" y1="8" x2="24" y2="19" stroke="#ef4444" strokeWidth="2.8" />
                    <line x1="24" y1="45" x2="24" y2="56" stroke="#ef4444" strokeWidth="2.8" />
                    <line x1="0" y1="32" x2="11" y2="32" stroke="#ef4444" strokeWidth="2.8" />
                    <line x1="37" y1="32" x2="48" y2="32" stroke="#ef4444" strokeWidth="2.8" />
                    <circle cx="24" cy="32" r="3.5" fill="#f97316" />
                    <text
                      x="60"
                      y="38"
                      fill="#0f172a"
                      fontFamily="Inter, system-ui, sans-serif"
                      fontSize="30"
                      fontWeight="900"
                      letterSpacing="-0.8"
                    >
                      APEXRANGE
                    </text>
                    <text
                      x="248"
                      y="38"
                      fill="#f97316"
                      fontFamily="Inter, system-ui, sans-serif"
                      fontSize="30"
                      fontWeight="900"
                    >
                      3D
                    </text>
                    <text
                      x="61"
                      y="55"
                      fill="#475569"
                      fontFamily="Inter, system-ui, sans-serif"
                      fontSize="10.5"
                      fontWeight="700"
                      letterSpacing="2.4"
                    >
                      ENTRENADOR DE PUNTERÍA
                    </text>
                  </g>
                </svg>

                <div className="hidden items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 md:flex">
                  <span className="text-orange-600">1. Arma</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-orange-600">2. Nivel</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-orange-600">3. Sesión</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Continuar Card/Button */}
                <button
                  type="button"
                  onClick={() =>
                    onStartSession(
                      continueLevelCfg.level,
                      continueSessionCfg.index,
                    )
                  }
                  className="flex cursor-pointer items-center gap-2.5 rounded-md border border-orange-500 bg-orange-600 px-3.5 py-2 text-left text-white shadow-sm transition-colors hover:bg-orange-500"
                >
                  <Play className="h-4 w-4 shrink-0 fill-current" />
                  <div className="leading-tight">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-90">
                      {globalStats.lastSession ? 'Continuar' : 'Inicio Rápido'}
                    </div>
                    <div className="text-xs font-extrabold">
                      Nv.{continueLevelCfg.level} · {continueSessionCfg.name}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100"
                >
                  <BarChart3 className="h-4 w-4 text-sky-600" />
                  Estadísticas
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100"
                >
                  <SlidersHorizontal className="h-4 w-4 text-slate-700" />
                  Ajustes
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-slate-800 shadow-sm hover:bg-slate-100"
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-red-600" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-slate-800" />
                  )}
                </button>

                {/* Player Account Badge + Dropdown (Perfil, Estadísticas, Cerrar sesión) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-extrabold text-slate-900 shadow-sm hover:bg-slate-100"
                  >
                    {userProfile?.photoUrl ? (
                      <img
                        src={userProfile.photoUrl}
                        alt={userProfile.nickname}
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white uppercase">
                        {isGuest
                          ? 'I'
                          : (userProfile?.nickname?.[0] ?? 'J')}
                      </span>
                    )}
                    <span className="max-w-[110px] truncate">
                      {isGuest ? 'Invitado' : (userProfile?.nickname ?? 'Jugador')}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-lg border border-slate-300 bg-white p-1.5 text-slate-900 shadow-xl">
                      {isGuest ? (
                        <>
                          <div className="border-b border-slate-100 px-2.5 py-2">
                            <div className="text-xs font-extrabold text-slate-900">
                              Modo invitado
                            </div>
                            <div className="text-[11px] font-medium text-slate-500">
                              Los récords no se guardan
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              setStatsOpen(true);
                            }}
                            className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            <BarChart3 className="h-3.5 w-3.5 text-sky-600" />
                            Estadísticas
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onExitGuest();
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-extrabold text-orange-600 hover:bg-orange-50"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            Iniciar sesión / Crear cuenta
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="border-b border-slate-100 px-2.5 py-2">
                            <div className="truncate text-xs font-extrabold text-slate-900">
                              {userProfile?.nickname}
                            </div>
                            <div className="truncate text-[11px] font-medium text-slate-500">
                              {userProfile?.email}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              setNicknameDraft(userProfile?.nickname ?? '');
                              setProfileMsg(null);
                              setProfileOpen(true);
                            }}
                            className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            <UserIcon className="h-3.5 w-3.5 text-orange-600" />
                            Perfil
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              setStatsOpen(true);
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            <BarChart3 className="h-3.5 w-3.5 text-sky-600" />
                            Estadísticas
                          </button>
                          <div className="my-1 h-px bg-slate-100" />
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onSignOut();
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Cerrar sesión
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ROW 2: 1. Weapon Selector (Large + Silhouettes) + 2. Levels 1-5 (Progress & Locks) */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Weapon Selector (5 cols) */}
              <div className="rounded-lg border border-slate-200 bg-white p-3 lg:col-span-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                    1. Arma Activa
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    Teclas 1 · 2 · 3
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {WEAPON_LIST.map((w) => {
                    const active = stats.weaponId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => onSelectWeapon(w.id)}
                        className={`flex cursor-pointer flex-col items-center rounded-md border p-2 text-center transition-colors ${
                          active
                            ? 'border-2 border-orange-600 bg-orange-50 text-slate-900 shadow-sm'
                            : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        <WeaponSilhouette id={w.id} active={active} />
                        <div className="mt-1 text-xs font-extrabold">
                          {w.slot}. {w.name.split(' ')[0]}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600">
                          {w.magSize} balas · {w.fireMode}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Level 1-5 Progress & Lock Selector (7 cols) */}
              <div className="rounded-lg border border-slate-200 bg-white p-3 lg:col-span-7">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                      2. {activeLevelCfg.title}
                    </span>
                    <span className="ml-2 text-xs font-semibold text-slate-600">
                      — {activeLevelCfg.subtitle}
                    </span>
                  </div>
                  {lockedNotice && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      {lockedNotice}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {LEVELS.map((lvl) => {
                    const isActive = lvl.level === selectedLevel;
                    const prog = getLevelProgress(lvl, recordsMap);

                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        onClick={() => {
                          if (!prog.unlocked) {
                            setLockedNotice(
                              `Nivel ${lvl.level} requiere ${lvl.unlockPrevLevelScore} pts en Nivel ${lvl.level - 1} (${prog.prevScore}/${lvl.unlockPrevLevelScore})`,
                            );
                            return;
                          }
                          setLockedNotice(null);
                          onSelectLevel(lvl.level);
                        }}
                        className={`flex cursor-pointer flex-col justify-between rounded-md border p-2 text-left transition-colors ${
                          !prog.unlocked
                            ? 'border-slate-200 bg-slate-100 text-slate-500 hover:border-amber-400'
                            : isActive
                              ? 'border-2 border-orange-600 bg-orange-600 text-white shadow-sm'
                              : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold">
                            Nv. {lvl.level}
                          </span>
                          {!prog.unlocked ? (
                            <Lock className="h-3.5 w-3.5 text-slate-500" />
                          ) : (
                            <span
                              className={`text-[11px] font-extrabold tabular-nums ${
                                isActive ? 'text-orange-100' : 'text-orange-600'
                              }`}
                            >
                              {prog.percent}%
                            </span>
                          )}
                        </div>

                        {prog.unlocked ? (
                          <>
                            <div className="mt-1.5 flex items-center gap-0.5">
                              {[1, 2, 3].map((s) => (
                                <Star
                                  key={s}
                                  className={`h-3.5 w-3.5 ${
                                    s <= prog.stars
                                      ? isActive
                                        ? 'fill-amber-300 text-amber-300'
                                        : 'fill-amber-400 text-amber-500'
                                      : isActive
                                        ? 'text-orange-300/60'
                                        : 'text-slate-300'
                                  }`}
                                />
                              ))}
                            </div>
                            <div
                              className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${
                                isActive ? 'bg-orange-800/60' : 'bg-slate-200'
                              }`}
                            >
                              <div
                                className={`h-full ${
                                  isActive ? 'bg-white' : 'bg-orange-500'
                                }`}
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <div className="mt-2 text-[10px] leading-tight font-bold text-slate-500">
                            Req. {lvl.unlockPrevLevelScore} pts
                            <br />
                            en Nv. {lvl.level - 1}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ROW 3: Category 1 — PRECISIÓN (3 cards, zero gaps) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/75 p-3">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded bg-orange-100">
                    <Crosshair className="h-4 w-4 text-orange-600" />
                  </div>
                  <h2 className="text-sm font-extrabold tracking-wide text-slate-900 uppercase">
                    3. Precisión
                  </h2>
                  <span className="text-xs font-semibold text-slate-600">
                    — Puntería base, flicks radiales y headshots
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {precisionSessions.map(renderSessionCard)}
              </div>
            </div>

            {/* ROW 4: Category 2 — VELOCIDAD (2 cards) + Category 3 — SEGUIMIENTO (2 cards) */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Velocidad */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/75 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded bg-sky-100">
                    <Zap className="h-4 w-4 text-sky-600" />
                  </div>
                  <h2 className="text-sm font-extrabold tracking-wide text-slate-900 uppercase">
                    Velocidad
                  </h2>
                  <span className="text-xs font-semibold text-slate-600">
                    — Reacción y trayectorias
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {speedSessions.map(renderSessionCard)}
                </div>
              </div>

              {/* Seguimiento */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/75 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded bg-emerald-100">
                    <Radar className="h-4 w-4 text-emerald-600" />
                  </div>
                  <h2 className="text-sm font-extrabold tracking-wide text-slate-900 uppercase">
                    Seguimiento
                  </h2>
                  <span className="text-xs font-semibold text-slate-600">
                    — Tracking continuo
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {trackingSessions.map(renderSessionCard)}
                </div>
              </div>
            </div>

            {/* Compact Footer Controls Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Controles: WASD Mover · Clic Izq. Disparar · Clic Der. Apuntar · R Recargar · Esc Pausa
                </span>
                {isGuest && (
                  <button
                    type="button"
                    onClick={onExitGuest}
                    className="cursor-pointer rounded bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-200"
                  >
                    Modo invitado · Iniciar sesión
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
              >
                <Wrench className="h-3.5 w-3.5 text-orange-600" />
                Personalizar · {selectedSession.name}
              </button>
            </div>
          </div>
        </div>

        {/* =============================================================== */}
        {/* SUB-MODAL A: PERSONALIZAR SESIÓN SELECCIONADA (ONLY APPLICABLE) */}
        {/* =============================================================== */}
        {customizeOpen && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="w-full max-w-lg rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
              style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-[11px] font-extrabold tracking-wider text-orange-600 uppercase">
                    Personalizar · Nivel {activeLevelCfg.level}
                  </div>
                  <h3 className="text-lg font-black text-slate-900">
                    {selectedSession.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Duration (Applies to ALL sessions) */}
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 uppercase">
                    <Clock className="h-4 w-4 text-orange-600" />
                    Duración de la Sesión
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {durationOptions.map((d) => {
                      const active = launchOptions.durationOverride === d.val;
                      return (
                        <button
                          key={String(d.val)}
                          type="button"
                          onClick={() =>
                            onLaunchOptionsChange({
                              ...launchOptions,
                              durationOverride: d.val,
                            })
                          }
                          className={`cursor-pointer rounded-md border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                            active
                              ? 'border-orange-600 bg-orange-600 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Speed (Applies to Movement, Tracking, Person Tracking) */}
                {showSpeedControl && (
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 uppercase">
                      <Gauge className="h-4 w-4 text-orange-600" />
                      Velocidad del Objetivo
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {speedPresets.map((sp) => {
                        const active = launchOptions.speedPreset === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() =>
                              onLaunchOptionsChange({
                                ...launchOptions,
                                speedPreset: sp.id,
                              })
                            }
                            className={`cursor-pointer rounded-md border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                              active
                                ? 'border-orange-600 bg-orange-600 text-white'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {sp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Trajectory (Applies ONLY to Movement) */}
                {showTrajectoryControl && (
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 uppercase">
                      <Move className="h-4 w-4 text-orange-600" />
                      Trayectoria
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {trajectories.map((tr) => {
                        const active = launchOptions.trajectory === tr.id;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() =>
                              onLaunchOptionsChange({
                                ...launchOptions,
                                trajectory: tr.id,
                              })
                            }
                            className={`cursor-pointer rounded-md border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                              active
                                ? 'border-orange-600 bg-orange-600 text-white'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {tr.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Reaction Time (Applies ONLY to Reaction) */}
                {showReactionControl && (
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 uppercase">
                      <Timer className="h-4 w-4 text-orange-600" />
                      Tiempo en Pantalla
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {reactionOptions.map((ro) => {
                        const active =
                          launchOptions.reactionLifetimeOverride === ro.val;
                        return (
                          <button
                            key={String(ro.val)}
                            type="button"
                            onClick={() =>
                              onLaunchOptionsChange({
                                ...launchOptions,
                                reactionLifetimeOverride: ro.val,
                              })
                            }
                            className={`cursor-pointer rounded-md border px-3.5 py-2 text-xs font-extrabold tabular-nums transition-colors ${
                              active
                                ? 'border-orange-600 bg-orange-600 text-white'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {ro.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="cursor-pointer rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomizeOpen(false);
                    onStartSession(activeLevelCfg.level, selectedSession.index);
                  }}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md bg-orange-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-orange-500"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Entrar a la Sesión
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* SUB-MODAL B: AJUSTES (SENSIBILIDAD, MIRA, FOV, VOLUMEN)        */}
        {/* =============================================================== */}
        {settingsOpen && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="w-full max-w-md rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
              style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-orange-600" />
                  <h3 className="text-lg font-black">Ajustes del Juego</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-slate-800">
                    <span>Sensibilidad del Ratón</span>
                    <span className="tabular-nums text-orange-600">
                      {(sensitivity * 1000).toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.0006"
                    max="0.005"
                    step="0.0001"
                    value={sensitivity}
                    onChange={(e) => onSensitivityChange(parseFloat(e.target.value))}
                    className="w-full accent-orange-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-slate-800">
                    <span>Tamaño del Puntero Rojo</span>
                    <span className="tabular-nums text-orange-600">
                      {crosshairScale.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.8"
                    step="0.1"
                    value={crosshairScale}
                    onChange={(e) =>
                      onCrosshairScaleChange(parseFloat(e.target.value))
                    }
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-slate-800">
                    <span>Campo de Visión (FOV)</span>
                    <span className="tabular-nums text-orange-600">{fov}°</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="100"
                    step="1"
                    value={fov}
                    onChange={(e) => onFovChange(parseInt(e.target.value, 10))}
                    className="w-full accent-orange-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>Volumen General</span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-orange-600">
                        {muted ? 'Silenciado' : `${Math.round(volume * 100)}%`}
                      </span>
                      <button
                        type="button"
                        onClick={onToggleMute}
                        className="cursor-pointer rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        {muted ? 'Activar' : 'Silenciar'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={volume}
                    onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                    className="w-full accent-orange-600"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="cursor-pointer rounded-md bg-orange-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-orange-500"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* SUB-MODAL C: ESTADÍSTICAS GLOBALES                              */}
        {/* =============================================================== */}
        {statsOpen && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="w-full max-w-md rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
              style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-sky-600" />
                  <h3 className="text-lg font-black">Estadísticas Globales</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStatsOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    Puntos Totales
                  </div>
                  <div className="mt-1 text-2xl font-black tabular-nums text-orange-600">
                    {globalStats.totalScore.toLocaleString('es-ES')}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    Precisión Promedio
                  </div>
                  <div className="mt-1 text-2xl font-black tabular-nums text-sky-600">
                    {globalAvgAccuracy}%
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    Racha de Días
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-2xl font-black tabular-nums text-emerald-600">
                    <Flame className="h-5 w-5 text-orange-500" />
                    {globalStats.dayStreak}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    Sesiones Jugadas
                  </div>
                  <div className="mt-1 text-2xl font-black tabular-nums text-slate-900">
                    {globalStats.totalSessions}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700">
                <span>Headshots Totales</span>
                <span className="tabular-nums text-amber-600">
                  {globalStats.totalHeadshots}
                </span>
              </div>

              <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setStatsOpen(false)}
                  className="cursor-pointer rounded-md bg-slate-900 px-5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* SUB-MODAL D: PERFIL DEL JUGADOR                                 */}
        {/* =============================================================== */}
        {profileOpen && userProfile && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="w-full max-w-md rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
              style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <UserIcon className="h-4 w-4 text-orange-600" />
                  <h3 className="text-lg font-black">Perfil de Jugador</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
                {userProfile.photoUrl ? (
                  <img
                    src={userProfile.photoUrl}
                    alt={userProfile.nickname}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-600 text-lg font-black text-white uppercase">
                    {userProfile.nickname[0] ?? 'J'}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-black text-slate-900">
                    {userProfile.nickname}
                  </div>
                  <div className="truncate text-xs font-medium text-slate-500">
                    {userProfile.email}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {userProfile.providers.includes('password') && (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        <Mail className="h-3 w-3 text-orange-600" />
                        Correo
                      </span>
                    )}
                    {userProfile.providers.includes('google.com') && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <ShieldCheck className="h-3 w-3" />
                        Google vinculado
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {profileMsg && (
                <div
                  className={`mb-3 flex items-start gap-2 rounded-md border px-3 py-2 text-xs font-semibold ${
                    profileMsg.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {profileMsg.type === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  )}
                  <span>{profileMsg.text}</span>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setProfileMsg(null);
                  const trimmed = nicknameDraft.trim();
                  if (trimmed.length < 2 || trimmed.length > 32) {
                    setProfileMsg({
                      type: 'err',
                      text: 'El nickname debe tener entre 2 y 32 caracteres.',
                    });
                    return;
                  }
                  setProfileSaving(true);
                  try {
                    await onUpdateNickname(trimmed);
                    setProfileMsg({
                      type: 'ok',
                      text: 'Nickname actualizado correctamente.',
                    });
                  } catch {
                    setProfileMsg({
                      type: 'err',
                      text: 'No se pudo actualizar el nickname.',
                    });
                  } finally {
                    setProfileSaving(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Nickname visible
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={nicknameDraft}
                      onChange={(e) => setNicknameDraft(e.target.value)}
                      className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="cursor-pointer rounded-md bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-60"
                    >
                      {profileSaving ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              </form>

              {!userProfile.providers.includes('google.com') && (
                <div className="mt-4 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    disabled={linkingGoogle}
                    onClick={async () => {
                      setProfileMsg(null);
                      setLinkingGoogle(true);
                      try {
                        await onLinkGoogle();
                        setProfileMsg({
                          type: 'ok',
                          text: 'Cuenta de Google vinculada correctamente.',
                        });
                      } catch {
                        setProfileMsg({
                          type: 'err',
                          text: 'No se pudo vincular Google (puede que esa cuenta ya esté en uso).',
                        });
                      } finally {
                        setLinkingGoogle(false);
                      }
                    }}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    {linkingGoogle
                      ? 'Vinculando...'
                      : 'Vincular cuenta de Google'}
                  </button>
                </div>
              )}

              <div className="mt-5 flex justify-between border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignOut();
                  }}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Cerrar sesión
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="cursor-pointer rounded-md bg-slate-900 px-5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // 1.5 READY STAGING OVERLAY (UNSCALED — FULL SCREEN)
  // =========================================================================
  if (stats.phase === 'ready') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
        <div
          className="w-full max-w-sm rounded-lg border border-slate-700/90 p-6 text-center text-white shadow-2xl"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          <div className="text-[11px] font-bold tracking-widest text-orange-400 uppercase">
            Nivel {stats.level} · Sesión {stats.sessionIndex + 1}
          </div>
          <h2 className="mt-1 text-xl font-extrabold">{stats.sessionName}</h2>

          <div className="mx-auto mt-2 inline-flex items-center gap-1.5 rounded bg-slate-800 px-3 py-1 text-xs font-bold tabular-nums text-slate-200">
            <Clock className="h-3.5 w-3.5 text-orange-400" />
            {formatSeconds(stats.duration)}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {getReadyHint(stats.sessionMode)}
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={onBeginSession}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded bg-orange-600 px-5 py-3 text-sm font-bold tracking-wide text-white shadow-lg transition-colors hover:bg-orange-500"
            >
              <Play className="h-4 w-4 fill-current" />
              Empezar
            </button>

            <button
              type="button"
              onClick={onReturnToMenu}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Volver a Niveles
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. PAUSE & SETTINGS MODAL (UNSCALED)
  // =========================================================================
  if (stats.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.58)' }}
      >
        <div
          className="w-full max-w-md rounded-lg border border-slate-700 p-6 text-white shadow-2xl"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.97)' }}
        >
          <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider text-orange-400 uppercase">
                Nivel {stats.level} · Sesión {stats.sessionIndex + 1} ({stats.sessionName})
              </div>
              <h2 className="text-lg font-bold tracking-tight">Pausa & Configuración</h2>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-red-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
              {muted ? 'Silenciado' : 'Sonido'}
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Arma Activa
              </label>
              <div className="grid grid-cols-3 gap-2">
                {WEAPON_LIST.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeapon(w.id)}
                    className={`cursor-pointer rounded border px-2.5 py-2 text-left text-xs transition-colors ${
                      stats.weaponId === w.id
                        ? 'border-orange-500 bg-orange-500/20 text-white'
                        : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-bold">{w.name.split(' ')[0]}</div>
                    <div className="text-[10px] text-slate-400">
                      {w.magSize} balas · {w.fireMode}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
                <span>Sensibilidad del Ratón</span>
                <span className="tabular-nums text-orange-400">
                  {(sensitivity * 1000).toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min="0.0006"
                max="0.005"
                step="0.0001"
                value={sensitivity}
                onChange={(e) => onSensitivityChange(parseFloat(e.target.value))}
                className="w-full accent-orange-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Crosshair className="h-3.5 w-3.5 text-red-500" /> Tamaño Puntero Rojo
                </span>
                <span className="tabular-nums text-orange-400">
                  {crosshairScale.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.7"
                max="1.8"
                step="0.1"
                value={crosshairScale}
                onChange={(e) => onCrosshairScaleChange(parseFloat(e.target.value))}
                className="w-full accent-red-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
                <span>Campo de Visión (FOV)</span>
                <span className="tabular-nums text-orange-400">{fov}°</span>
              </div>
              <input
                type="range"
                min="60"
                max="100"
                step="1"
                value={fov}
                onChange={(e) => onFovChange(parseInt(e.target.value, 10))}
                className="w-full accent-orange-500"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onDownloadReport}
            className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded border border-slate-600 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-orange-400" />
            Descargar Informe Completo
          </button>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={onResume}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-500"
            >
              <Play className="h-4 w-4 fill-current" />
              Reanudar
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStartSession(stats.level, stats.sessionIndex)}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar Sesión
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Niveles / Sesiones
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. RESULTS MODAL (UNSCALED — 3-ZONE ZERO-SCROLL DESKTOP LAYOUT)
  // =========================================================================
  if (stats.phase === 'results') {
    const isTracking =
      stats.sessionMode === 'tracking' || stats.sessionMode === 'person_tracking';
    const currentRecord =
      recordsMap[`${stats.level}-${stats.sessionIndex}`]?.bestScore ?? 0;
    const isNewRecord = Boolean(resultRecordStatus?.isNewRecord);

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      >
        <div
          className="flex h-[90vh] max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 p-4 text-white shadow-2xl sm:p-5"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.97)' }}
        >
          {/* ZONE 1: COMPACT FIXED HEADER */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <Trophy
                  className={`h-5 w-5 shrink-0 ${
                    isNewRecord ? 'text-amber-400' : 'text-orange-400'
                  }`}
                />
                <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">
                  Nivel {stats.level} · {stats.sessionName}
                </h2>
              </div>

              <span className="text-xs font-medium text-slate-400">
                Sesión {stats.sessionIndex + 1} completada
              </span>

              {isGuest ? (
                <span className="text-xs font-semibold text-amber-300">
                  · Modo invitado (sin guardar)
                </span>
              ) : isNewRecord ? (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  ¡Nuevo récord!
                  {resultRecordStatus && resultRecordStatus.previousBest > 0
                    ? ` (ant. ${resultRecordStatus.previousBest} pts)`
                    : ''}
                </span>
              ) : currentRecord > 0 ? (
                <span className="text-xs font-semibold text-slate-300 tabular-nums">
                  · Récord: {currentRecord} pts
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onReturnToMenu}
              className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Niveles / Sesiones
            </button>
          </div>

          {/* ZONE 2: FLEXIBLE CENTRAL ZONE (KPI STRIP + ADAPTIVE CHARTS) */}
          <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto lg:overflow-hidden">
            {isTracking ? (
              <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Puntos
                  </div>
                  <div className="mt-0.5 text-xl font-black text-orange-400 tabular-nums">
                    {stats.score}
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    {stats.sessionMode === 'person_tracking'
                      ? '% Sobre Cabeza'
                      : '% Sobre Objetivo'}
                  </div>
                  <div className="mt-0.5 text-xl font-black text-sky-400 tabular-nums">
                    {Math.round(stats.trackingPercent)}%
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Duración
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                    {formatSeconds(stats.duration)}
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Arma
                  </div>
                  <div className="mt-0.5 truncate text-lg font-bold text-slate-200">
                    {WEAPON_LIST.find((w) => w.id === stats.weaponId)?.name.split(' ')[0] ??
                      stats.weaponId}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid shrink-0 grid-cols-3 gap-2 lg:grid-cols-6">
                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Puntos
                  </div>
                  <div className="mt-0.5 text-xl font-black text-orange-400 tabular-nums">
                    {stats.score}
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Precisión
                  </div>
                  <div className="mt-0.5 text-xl font-black text-sky-400 tabular-nums">
                    {Math.round(stats.accuracy)}%
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Aciertos / Fallos
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                    <span className="text-emerald-400">{stats.hits}</span>
                    <span className="text-slate-500"> / </span>
                    <span className="text-rose-400">{stats.misses}</span>
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Reacción prom.
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                    {stats.avgReactionMs > 0 ? `${stats.avgReactionMs} ms` : '—'}
                  </div>
                </div>

                {stats.sessionMode === 'headshot' ? (
                  <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                    <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      Headshots / Cuerpo
                    </div>
                    <div className="mt-0.5 text-lg font-bold text-amber-300 tabular-nums">
                      {stats.headshots}{' '}
                      <span className="text-sm text-slate-400">
                        / {stats.bodyHits}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                    <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      Mejor racha
                    </div>
                    <div className="mt-0.5 text-lg font-bold text-emerald-400 tabular-nums">
                      {stats.bestStreak}
                    </div>
                  </div>
                )}

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Recargas
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-amber-300 tabular-nums">
                    {stats.reloadsCount}
                  </div>
                </div>
              </div>
            )}

            <SessionAnalyticsCharts stats={stats} />
          </div>

          {/* ZONE 3: FIXED SINGLE-ROW ACTION FOOTER */}
          <div className="mt-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onDownloadReport}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-sky-600/60 bg-sky-950/50 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-sky-300 transition-colors hover:bg-sky-900/60 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar informe completo
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onStartSession(stats.level, stats.sessionIndex)}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Repetir sesión
                <span className="hidden text-[10px] font-semibold text-slate-400 sm:inline">
                  (R)
                </span>
              </button>

              {resultsHasNext ? (
                <button
                  type="button"
                  onClick={onNextSession}
                  className="flex cursor-pointer items-center gap-2 rounded-md bg-orange-600 px-5 py-2.5 text-sm font-extrabold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-orange-500"
                >
                  Siguiente sesión
                  <ArrowRight className="h-4 w-4" />
                  <span className="hidden text-[10px] font-semibold text-orange-100 sm:inline">
                    (Enter)
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReturnToMenu}
                  className="flex cursor-pointer items-center gap-2 rounded-md bg-orange-600 px-5 py-2.5 text-sm font-extrabold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-orange-500"
                >
                  Volver a Niveles
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
