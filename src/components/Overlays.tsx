import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crosshair,
  Download,
  Gauge,
  LayoutGrid,
  ListChecks,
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
import {
  computeSkillRatings,
  getDailyChallengesStatus,
  getMasteryLevelInfo,
} from '../game/progression';
import {
  CROSSHAIR_COLOR_PRESETS,
  cmPer360ToRad,
  GAME_SENS_LIST,
  GAME_SENS_PRESETS,
  gameSensToRad,
  getTargetColorSpec,
  isCustomPracticeSession,
  MAP_THEME_PRESETS,
  radToCmPer360,
  radToGameSens,
  TARGET_COLOR_PRESETS,
} from '../game/sensitivity';
import { WEAPON_LIST } from '../game/weapons';
import { CrosshairGraphic } from './Crosshair';
import {
  LeaderboardModal,
  ProgressionModal,
  ProgressionTabId,
  RankEmblem,
  WarmupModal,
} from './ProgressionModals';
import { SessionAnalyticsCharts } from './SessionAnalyticsCharts';
import {
  AchievementDef,
  ActivePlaylistState,
  AimStats,
  CrosshairStyle,
  DailyChallengeStatus,
  GameSensPresetId,
  GlobalPlayerStats,
  LevelConfig,
  MovementTrajectory,
  PlayerProgression,
  PlayerSettings,
  SavedBestRecord,
  SessionConfig,
  SessionLaunchOptions,
  SessionMode,
  SessionRecordsMap,
  SpeedPreset,
  UserAccountProfile,
  WarmupPlaylistDef,
  WeaponId,
} from '../types/game';

interface OverlaysProps {
  stats: AimStats;
  selectedLevel: number;
  selectedSessionIndex: number;
  launchOptions: SessionLaunchOptions;
  recordsMap: SessionRecordsMap;
  globalStats: GlobalPlayerStats;
  progression: PlayerProgression;
  sessionRewards: {
    xpEarned: number;
    unlockedAchievements: AchievementDef[];
    completedDaily: DailyChallengeStatus[];
  } | null;
  activePlaylist: ActivePlaylistState | null;
  resultRecordStatus: { isNewRecord: boolean; previousBest: number } | null;
  userProfile: UserAccountProfile | null;
  isGuest: boolean;
  playerSettings: PlayerSettings;
  onUpdatePlayerSettings: (patch: Partial<PlayerSettings>) => void;
  onSelectLevel: (level: number) => void;
  onSelectSessionIndex: (index: number) => void;
  onLaunchOptionsChange: (next: SessionLaunchOptions) => void;
  onStartSession: (level: number, sessionIndex: number) => void;
  onStartPlaylist: (playlist: WarmupPlaylistDef, level: number) => void;
  onAdvancePlaylist: () => void;
  onBeginSession: () => void;
  onNextSession: () => void;
  onReturnToMenu: () => void;
  onResume: () => void;
  onSelectWeapon: (id: WeaponId) => void;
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

type SettingsTabId = 'mouse' | 'crosshair' | 'arena';

const CROSSHAIR_STYLES: { id: CrosshairStyle; label: string }[] = [
  { id: 'cross', label: 'Cruz' },
  { id: 't_cross', label: 'Cruz T' },
  { id: 'dot', label: 'Punto' },
  { id: 'circle_dot', label: 'Círculo' },
];

const PlayerSettingsPanel: React.FC<{
  settings: PlayerSettings;
  onUpdate: (patch: Partial<PlayerSettings>) => void;
  onToggleMute: () => void;
  theme: 'light' | 'dark';
}> = ({ settings, onUpdate, onToggleMute, theme }) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<SettingsTabId>('mouse');
  const preset = GAME_SENS_PRESETS[settings.sensGame];
  const currentGameSens = radToGameSens(settings.sensitivity, settings.sensGame);
  const currentCm360 = radToCmPer360(settings.sensitivity, settings.dpi);

  const [gameSensDraft, setGameSensDraft] = useState(
    currentGameSens.toFixed(preset.decimals),
  );
  const [dpiDraft, setDpiDraft] = useState(String(settings.dpi));

  useEffect(() => {
    setGameSensDraft(
      radToGameSens(settings.sensitivity, settings.sensGame).toFixed(
        GAME_SENS_PRESETS[settings.sensGame].decimals,
      ),
    );
  }, [settings.sensitivity, settings.sensGame]);

  useEffect(() => {
    setDpiDraft(String(settings.dpi));
  }, [settings.dpi]);

  const labelCls = isDark
    ? 'text-xs font-semibold text-slate-300'
    : 'text-xs font-bold text-slate-800';
  const subLabelCls = isDark
    ? 'text-[11px] font-semibold text-slate-400'
    : 'text-[11px] font-bold text-slate-500';
  const inputCls = isDark
    ? 'w-full rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white tabular-nums focus:border-orange-500 focus:outline-none'
    : 'w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 tabular-nums focus:border-orange-500 focus:outline-none';
  const chipInactive = isDark
    ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100';
  const tabBarBg = isDark
    ? 'border-slate-700 bg-slate-800/80'
    : 'border-slate-200 bg-slate-100';
  const tabInactive = isDark
    ? 'text-slate-300 hover:text-white'
    : 'text-slate-600 hover:text-slate-900';

  const sliderCmValue = Math.min(80, Math.max(6, Math.round(currentCm360 * 10) / 10));
  const activeArenaSwatch =
    MAP_THEME_PRESETS.find((m) => m.id === settings.mapTheme)?.swatchBg ??
    '#dce1e8';
  const activeTargetSpec = getTargetColorSpec(settings.targetColor);

  return (
    <div className="space-y-3.5">
      {/* Segmented Settings Tabs */}
      <div className={`grid grid-cols-3 gap-1 rounded-md border p-1 ${tabBarBg}`}>
        {(
          [
            { id: 'mouse', label: 'Ratón y FOV' },
            { id: 'crosshair', label: 'Mira' },
            { id: 'arena', label: 'Arena y Visual' },
          ] as { id: SettingsTabId; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`cursor-pointer rounded px-2 py-1.5 text-xs font-extrabold whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-orange-600 text-white shadow-sm'
                : tabInactive
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'mouse' && (
        <div className="space-y-3.5">
          {/* Game Preset Selector */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className={labelCls}>Conversor de Sensibilidad</span>
              <span className="text-[11px] font-extrabold text-orange-500 tabular-nums">
                {currentCm360.toFixed(1)} cm / 360°
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {GAME_SENS_LIST.map((g) => {
                const active = settings.sensGame === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onUpdate({ sensGame: g.id as GameSensPresetId })}
                    className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : chipInactive
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* DPI + Game Sens Numeric Inputs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className={subLabelCls}>DPI del Ratón</span>
                <div className="flex gap-1">
                  {[400, 800, 1600].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        const currentCm = radToCmPer360(
                          settings.sensitivity,
                          settings.dpi,
                        );
                        onUpdate({
                          dpi: d,
                          sensitivity: cmPer360ToRad(currentCm, d),
                        });
                      }}
                      className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        settings.dpi === d
                          ? 'border-orange-500 bg-orange-600 text-white'
                          : chipInactive
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min={100}
                max={25600}
                step={50}
                value={dpiDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDpiDraft(raw);
                  const parsed = parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 25600) {
                    const currentCm = radToCmPer360(
                      settings.sensitivity,
                      settings.dpi,
                    );
                    onUpdate({
                      dpi: parsed,
                      sensitivity: cmPer360ToRad(currentCm, parsed),
                    });
                  }
                }}
                onBlur={() => setDpiDraft(String(settings.dpi))}
                className={inputCls}
              />
            </div>

            <div>
              <label className={`mb-1 block ${subLabelCls}`}>
                Sensibilidad ({preset.label})
              </label>
              <input
                type="number"
                min={0.01}
                max={50}
                step={preset.step}
                value={gameSensDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setGameSensDraft(raw);
                  const parsed = parseFloat(raw);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    onUpdate({
                      sensitivity: gameSensToRad(parsed, settings.sensGame),
                    });
                  }
                }}
                onBlur={() =>
                  setGameSensDraft(
                    radToGameSens(settings.sensitivity, settings.sensGame).toFixed(
                      preset.decimals,
                    ),
                  )
                }
                className={inputCls}
              />
            </div>
          </div>

          {/* cm/360° Slider */}
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className={labelCls}>Distancia 360° (cm/360)</span>
              <span className="font-bold text-orange-500 tabular-nums">
                {currentCm360.toFixed(1)} cm
              </span>
            </div>
            <input
              type="range"
              min="6"
              max="80"
              step="0.5"
              value={sliderCmValue}
              onChange={(e) =>
                onUpdate({
                  sensitivity: cmPer360ToRad(
                    parseFloat(e.target.value),
                    settings.dpi,
                  ),
                })
              }
              className="w-full accent-orange-600"
            />
            <div className="flex justify-between text-[10px] font-semibold text-slate-400">
              <span>6 cm (muy rápida)</span>
              <span>80 cm (muy baja)</span>
            </div>
          </div>

          {/* ADS Multiplier + FOV */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex justify-between">
                <span className={labelCls}>Multiplicador ADS</span>
                <span className="text-xs font-bold text-orange-500 tabular-nums">
                  {settings.adsMultiplier.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.3"
                max="1.8"
                step="0.05"
                value={settings.adsMultiplier}
                onChange={(e) =>
                  onUpdate({ adsMultiplier: parseFloat(e.target.value) })
                }
                className="w-full accent-orange-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className={labelCls}>FOV</span>
                <span className="text-xs font-bold text-orange-500 tabular-nums">
                  {settings.fov}°
                </span>
              </div>
              <input
                type="range"
                min="60"
                max="100"
                step="1"
                value={settings.fov}
                onChange={(e) =>
                  onUpdate({ fov: parseInt(e.target.value, 10) })
                }
                className="w-full accent-orange-600"
              />
            </div>
          </div>

          <p
            className={`rounded border px-2.5 py-1.5 text-[11px] font-medium ${
              isDark
                ? 'border-slate-700/80 bg-slate-800/60 text-slate-300'
                : 'border-slate-200 bg-slate-100/80 text-slate-600'
            }`}
          >
            Entrada cruda de ratón (Raw Input) activa al bloquear puntero · Guardado automático.
          </p>
        </div>
      )}

      {activeTab === 'crosshair' && (
        <div className="space-y-3">
          {/* Live Crosshair Preview over active arena & target */}
          <div
            className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-md border border-slate-500/40"
            style={{ backgroundColor: activeArenaSwatch }}
          >
            <div
              className="h-9 w-9 rounded-full shadow-md"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${activeTargetSpec.hex}, #0f172a 145%)`,
                opacity: 0.9,
              }}
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <CrosshairGraphic
                style={settings.crosshairStyle}
                color={settings.crosshairColor}
                thickness={settings.crosshairThickness}
                length={settings.crosshairLength}
                gap={settings.crosshairGap}
                centerDot={settings.crosshairCenterDot}
                outline={settings.crosshairOutline}
                scale={settings.crosshairScale}
              />
            </div>
            <span className="absolute right-2 bottom-1.5 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
              Vista previa en vivo
            </span>
          </div>

          {/* Style + Color */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <span className={`mb-1 block ${labelCls}`}>Estilo de Mira</span>
              <div className="grid grid-cols-2 gap-1">
                {CROSSHAIR_STYLES.map((st) => {
                  const active = settings.crosshairStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onUpdate({ crosshairStyle: st.id })}
                      className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                        active
                          ? 'border-orange-600 bg-orange-600 text-white'
                          : chipInactive
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className={`mb-1 block ${labelCls}`}>Color de Mira</span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {CROSSHAIR_COLOR_PRESETS.map((c) => {
                  const active = settings.crosshairColor === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => onUpdate({ crosshairColor: c.hex })}
                      className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded border transition-transform ${
                        active
                          ? 'scale-110 border-2 border-orange-500 ring-2 ring-orange-400/50'
                          : 'border-slate-400/60 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-900" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Geometry sliders */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-0.5 flex justify-between">
                <span className={subLabelCls}>Escala</span>
                <span className="text-[11px] font-bold text-orange-500 tabular-nums">
                  {settings.crosshairScale.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.8"
                step="0.1"
                value={settings.crosshairScale}
                onChange={(e) =>
                  onUpdate({ crosshairScale: parseFloat(e.target.value) })
                }
                className="w-full accent-orange-600"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between">
                <span className={subLabelCls}>Grosor</span>
                <span className="text-[11px] font-bold text-orange-500 tabular-nums">
                  {settings.crosshairThickness} px
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="4"
                step="0.5"
                value={settings.crosshairThickness}
                onChange={(e) =>
                  onUpdate({ crosshairThickness: parseFloat(e.target.value) })
                }
                className="w-full accent-orange-600"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between">
                <span className={subLabelCls}>Longitud</span>
                <span className="text-[11px] font-bold text-orange-500 tabular-nums">
                  {settings.crosshairLength} px
                </span>
              </div>
              <input
                type="range"
                min="3"
                max="14"
                step="1"
                value={settings.crosshairLength}
                onChange={(e) =>
                  onUpdate({ crosshairLength: parseInt(e.target.value, 10) })
                }
                className="w-full accent-orange-600"
              />
            </div>

            <div>
              <div className="mb-0.5 flex justify-between">
                <span className={subLabelCls}>Apertura</span>
                <span className="text-[11px] font-bold text-orange-500 tabular-nums">
                  {settings.crosshairGap} px
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                step="1"
                value={settings.crosshairGap}
                onChange={(e) =>
                  onUpdate({ crosshairGap: parseInt(e.target.value, 10) })
                }
                className="w-full accent-orange-600"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() =>
                onUpdate({ crosshairCenterDot: !settings.crosshairCenterDot })
              }
              className={`cursor-pointer rounded border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                settings.crosshairCenterDot
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : chipInactive
              }`}
            >
              Punto central
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate({ crosshairOutline: !settings.crosshairOutline })
              }
              className={`cursor-pointer rounded border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                settings.crosshairOutline
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : chipInactive
              }`}
            >
              Contorno
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate({ crosshairDynamic: !settings.crosshairDynamic })
              }
              className={`cursor-pointer rounded border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                settings.crosshairDynamic
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : chipInactive
              }`}
            >
              Dinámica
            </button>
          </div>
        </div>
      )}

      {activeTab === 'arena' && (
        <div className="space-y-3.5">
          {/* Map Theme Selector */}
          <div>
            <span className={`mb-1.5 block ${labelCls}`}>Tema de la Arena</span>
            <div className="grid grid-cols-3 gap-2">
              {MAP_THEME_PRESETS.map((m) => {
                const active = settings.mapTheme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdate({ mapTheme: m.id })}
                    className={`flex cursor-pointer flex-col items-start rounded-md border p-2 text-left transition-colors ${
                      active
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : chipInactive
                    }`}
                  >
                    <div className="flex w-full items-center gap-1.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30"
                        style={{ backgroundColor: m.swatchBg }}
                      />
                      <span className="truncate text-[11px] font-extrabold">
                        {m.label}
                      </span>
                    </div>
                    <span
                      className={`mt-1 line-clamp-2 text-[10px] leading-tight ${
                        active
                          ? 'text-orange-100'
                          : isDark
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {m.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Color Accessibility */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className={labelCls}>Color de Objetivos</span>
              <span className={subLabelCls}>Contraste y daltonismo</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {TARGET_COLOR_PRESETS.map((tc) => {
                const active = settings.targetColor === tc.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => onUpdate({ targetColor: tc.id })}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded border px-1.5 py-1.5 text-[10px] font-bold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : chipInactive
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: tc.hex }}
                    />
                    {tc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weapon Viewmodel Visibility */}
          <div className="flex items-center justify-between rounded-md border border-slate-500/25 px-3 py-2">
            <div>
              <div className={labelCls}>Arma en 1ª persona</div>
              <div className={subLabelCls}>
                Ocúltala para despejar la esquina inferior derecha
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ showWeapon: !settings.showWeapon })}
              className={`cursor-pointer rounded border px-3 py-1 text-xs font-extrabold whitespace-nowrap transition-colors ${
                settings.showWeapon
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : chipInactive
              }`}
            >
              {settings.showWeapon ? 'Visible' : 'Oculta'}
            </button>
          </div>

          {/* Volume & Mute */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className={labelCls}>Volumen General</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-orange-500 tabular-nums">
                  {settings.muted
                    ? 'Silenciado'
                    : `${Math.round(settings.volume * 100)}%`}
                </span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-bold ${chipInactive}`}
                >
                  {settings.muted ? 'Activar' : 'Silenciar'}
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.volume}
              onChange={(e) => {
                const vol = parseFloat(e.target.value);
                onUpdate({ volume: vol, muted: vol === 0 ? true : false });
              }}
              className="w-full accent-orange-600"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const Overlays: React.FC<OverlaysProps> = ({
  stats,
  selectedLevel,
  selectedSessionIndex,
  launchOptions,
  recordsMap,
  globalStats,
  progression,
  sessionRewards,
  activePlaylist,
  resultRecordStatus,
  userProfile,
  isGuest,
  playerSettings,
  onUpdatePlayerSettings,
  onSelectLevel,
  onSelectSessionIndex,
  onLaunchOptionsChange,
  onStartSession,
  onStartPlaylist,
  onAdvancePlaylist,
  onBeginSession,
  onNextSession,
  onReturnToMenu,
  onResume,
  onSelectWeapon,
  onToggleMute,
  onDownloadReport,
  onSignOut,
  onExitGuest,
  onUpdateNickname,
  onLinkGoogle,
}) => {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progressionModalTab, setProgressionModalTab] =
    useState<ProgressionTabId | null>(null);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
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
        if (activePlaylist) {
          if (activePlaylist.stepIndex + 1 < activePlaylist.steps.length) {
            onAdvancePlaylist();
          } else {
            onReturnToMenu();
          }
        } else if (resultsHasNext) {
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
    activePlaylist,
    resultsHasNext,
    onAdvancePlaylist,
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

    const ratings = computeSkillRatings(recordsMap);
    const mastery = getMasteryLevelInfo(progression.xp);
    const dailyList = getDailyChallengesStatus(progression);
    const completedDailyCount = dailyList.filter((d) => d.completed).length;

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
                  className="flex cursor-pointer items-center gap-2.5 rounded-md border border-orange-500 bg-orange-600 px-3.5 py-2 text-left text-white shadow-sm transition-colors hover:bg-orange-500 whitespace-nowrap shrink-0"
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
                  onClick={() => setWarmupOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <ListChecks className="h-4 w-4 text-orange-600" />
                  Rutinas
                </button>

                <button
                  type="button"
                  onClick={() => setProgressionModalTab('rank')}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Award className="h-4 w-4 text-sky-600" />
                  Progreso
                </button>

                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Trophy className="h-4 w-4 text-amber-600" />
                  Ranking
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-800 shadow-sm hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="h-4 w-4 text-slate-700" />
                  Ajustes
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  title={playerSettings.muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-slate-800 shadow-sm hover:bg-slate-100 shrink-0"
                >
                  {playerSettings.muted ? (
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
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-extrabold text-slate-900 shadow-sm hover:bg-slate-100 whitespace-nowrap shrink-0"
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
                              setProgressionModalTab('stats');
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
                              setProgressionModalTab('stats');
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

            {/* Compact Single-Line Rank, Mastery & Daily Challenges Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs font-bold text-slate-700">
              <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                <button
                  type="button"
                  onClick={() => setProgressionModalTab('rank')}
                  className="flex cursor-pointer items-center gap-1.5 text-slate-900 hover:text-orange-600"
                >
                  <RankEmblem tierId={ratings.tierId} size="sm" />
                  <span>
                    Rango {ratings.tierLabel} ({ratings.overall} pts)
                  </span>
                </button>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setProgressionModalTab('rank')}
                  className="cursor-pointer text-slate-700 hover:text-orange-600"
                >
                  Maestría Nv. {mastery.level}
                </button>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setProgressionModalTab('daily')}
                  className="cursor-pointer text-slate-700 hover:text-orange-600"
                >
                  Retos diarios: {completedDailyCount}/{dailyList.length}
                </button>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setProgressionModalTab('achievements')}
                  className="cursor-pointer text-slate-700 hover:text-orange-600"
                >
                  Logros: {progression.unlockedAchievements.length}/12
                </button>
              </div>
              <button
                type="button"
                onClick={() => setWarmupOpen(true)}
                className="cursor-pointer text-xs font-extrabold text-orange-600 hover:underline whitespace-nowrap"
              >
                Iniciar rutina guiada →
              </button>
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
                  Controles: Ratón Apuntar · Clic Izq. Disparar · Clic Der. Mira ADS · R Recargar · 1-3 Arma · Esc Pausa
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
        {customizeOpen && (() => {
          const isCustomForSelected = isCustomPracticeSession(
            selectedSession.mode,
            launchOptions,
          );
          return (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="w-full max-w-lg rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
              style={{ backgroundColor: 'rgba(248, 250, 252, 0.99)' }}
            >
              <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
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

              <div
                className={`mb-4 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-bold ${
                  isCustomForSelected
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <span>
                  {isCustomForSelected
                    ? 'Práctica libre: no guarda récords oficiales ni desbloquea niveles.'
                    : 'Sesión oficial: guarda récord y cuenta para desbloquear niveles.'}
                </span>
                {isCustomForSelected && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchOptionsChange({
                        durationOverride: null,
                        speedPreset: 'level',
                        trajectory: 'random',
                        reactionLifetimeOverride: null,
                      })
                    }
                    className="shrink-0 cursor-pointer rounded border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
                  >
                    Por nivel
                  </button>
                )}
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
          );
        })()}

        {/* =============================================================== */}
        {/* SUB-MODAL B: AJUSTES (SENSIBILIDAD, MIRA, FOV, VOLUMEN)        */}
        {/* =============================================================== */}
        {settingsOpen && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-300 p-6 text-slate-900 shadow-2xl"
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

              <PlayerSettingsPanel
                settings={playerSettings}
                onUpdate={onUpdatePlayerSettings}
                onToggleMute={onToggleMute}
                theme="light"
              />

              <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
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

        <ProgressionModal
          open={progressionModalTab !== null}
          initialTab={progressionModalTab ?? 'rank'}
          recordsMap={recordsMap}
          globalStats={globalStats}
          progression={progression}
          isGuest={isGuest}
          onClose={() => setProgressionModalTab(null)}
        />

        <WarmupModal
          open={warmupOpen}
          selectedLevel={selectedLevel}
          onStartPlaylist={onStartPlaylist}
          onClose={() => setWarmupOpen(false)}
        />

        <LeaderboardModal
          open={leaderboardOpen}
          isGuest={isGuest}
          userProfile={userProfile}
          recordsMap={recordsMap}
          globalStats={globalStats}
          progression={progression}
          selectedLevel={selectedLevel}
          selectedSessionIndex={selectedSessionIndex}
          onClose={() => setLeaderboardOpen(false)}
        />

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
          <div className="text-[11px] font-bold tracking-widest text-orange-400 uppercase tabular-nums">
            {activePlaylist
              ? `${activePlaylist.title} · Paso ${activePlaylist.stepIndex + 1}/${activePlaylist.steps.length}`
              : `Nivel ${stats.level} · Sesión ${stats.sessionIndex + 1}`}
          </div>
          <h2 className="mt-1 text-xl font-extrabold">{stats.sessionName}</h2>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded bg-slate-800 px-3 py-1 text-xs font-bold tabular-nums text-slate-200">
              <Clock className="h-3.5 w-3.5 text-orange-400" />
              {formatSeconds(stats.duration)}
            </div>
            <span
              className={`rounded px-2.5 py-1 text-[11px] font-extrabold ${
                activePlaylist
                  ? 'bg-sky-500/20 text-sky-300'
                  : stats.isCustomSession
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {activePlaylist
                ? 'Rutina guiada'
                : stats.isCustomSession
                  ? 'Práctica libre · Sin récord oficial'
                  : 'Sesión oficial'}
            </span>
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
          className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-700 p-6 text-white shadow-2xl"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.97)' }}
        >
          <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider text-orange-400 uppercase">
                Nivel {stats.level} · Sesión {stats.sessionIndex + 1} · {stats.sessionName}
              </div>
              <h2 className="text-lg font-bold tracking-tight">Pausa & Configuración</h2>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {playerSettings.muted ? (
                <VolumeX className="h-4 w-4 text-red-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
              {playerSettings.muted ? 'Silenciado' : 'Sonido'}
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

            <PlayerSettingsPanel
              settings={playerSettings}
              onUpdate={onUpdatePlayerSettings}
              onToggleMute={onToggleMute}
              theme="dark"
            />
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
              ) : stats.isCustomSession ? (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                  Práctica libre · Sin récord oficial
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
                  · Récord: {currentRecord} pts ({stats.score - currentRecord >= 0 ? '+' : ''}
                  {stats.score - currentRecord})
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

          {/* ZONE 1.5: PROGRESSION REWARDS & PLAYLIST PROGRESS STRIP */}
          {(sessionRewards || activePlaylist) && (
            <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {sessionRewards && (
                  <span className="font-extrabold text-sky-400 tabular-nums">
                    +{sessionRewards.xpEarned} XP
                  </span>
                )}
                {sessionRewards?.completedDaily.map((dc) => (
                  <span
                    key={dc.id}
                    className="font-bold text-emerald-400"
                  >
                    · Reto completado: {dc.title}
                  </span>
                ))}
                {sessionRewards?.unlockedAchievements.map((ach) => (
                  <span
                    key={ach.id}
                    className="font-bold text-amber-300"
                  >
                    · Logro desbloqueado: {ach.title}
                  </span>
                ))}
              </div>
              {activePlaylist && (
                <div className="font-bold text-slate-200 tabular-nums">
                  {activePlaylist.stepIndex + 1 >= activePlaylist.steps.length
                    ? `Rutina completada · ${activePlaylist.accumulatedScore} pts totales · ${Math.round(
                        activePlaylist.accumulatedAccuracySum /
                          Math.max(1, activePlaylist.steps.length),
                      )}% media`
                    : `${activePlaylist.title} · Paso ${activePlaylist.stepIndex + 1}/${activePlaylist.steps.length} completado`}
                </div>
              )}
            </div>
          )}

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
                  <div className="mt-0.5 flex items-baseline justify-between gap-1 text-lg font-bold text-white tabular-nums">
                    <span>
                      <span className="text-emerald-400">{stats.hits}</span>
                      <span className="text-slate-500"> / </span>
                      <span className="text-rose-400">{stats.misses}</span>
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {stats.hitsPerMinute}/m
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-900/90 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                    Reacción prom.
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-1 text-lg font-bold text-white tabular-nums">
                    <span>
                      {stats.avgReactionMs > 0 ? `${stats.avgReactionMs} ms` : '—'}
                    </span>
                    {stats.minReactionMs > 0 && (
                      <span className="text-[10px] font-semibold text-slate-400">
                        mín {stats.minReactionMs}
                      </span>
                    )}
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

              {activePlaylist ? (
                activePlaylist.stepIndex + 1 < activePlaylist.steps.length ? (
                  <button
                    type="button"
                    onClick={onAdvancePlaylist}
                    className="flex cursor-pointer items-center gap-2 rounded-md bg-orange-600 px-5 py-2.5 text-sm font-extrabold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-orange-500 tabular-nums"
                  >
                    Siguiente paso ({activePlaylist.stepIndex + 2}/
                    {activePlaylist.steps.length})
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onReturnToMenu}
                    className="flex cursor-pointer items-center gap-2 rounded-md bg-emerald-600 px-5 py-2.5 text-sm font-extrabold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-emerald-500"
                  >
                    Finalizar rutina
                    <CheckCircle2 className="h-4 w-4" />
                  </button>
                )
              ) : resultsHasNext ? (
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
