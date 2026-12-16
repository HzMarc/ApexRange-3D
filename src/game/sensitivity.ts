import {
  CrosshairStyle,
  GameSensPresetId,
  MapThemeId,
  PlayerSettings,
  SessionLaunchOptions,
  SessionMode,
  TargetColorId,
} from '../types/game';

const CM_PER_INCH = 2.54;
const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;

export const CROSSHAIR_COLOR_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'red', label: 'Rojo', hex: '#ef4444' },
  { id: 'green', label: 'Verde', hex: '#22c55e' },
  { id: 'cyan', label: 'Cian', hex: '#06b6d4' },
  { id: 'yellow', label: 'Amarillo', hex: '#eab308' },
  { id: 'white', label: 'Blanco', hex: '#ffffff' },
  { id: 'magenta', label: 'Magenta', hex: '#ec4899' },
];

export const MAP_THEME_PRESETS: {
  id: MapThemeId;
  label: string;
  description: string;
  swatchBg: string;
}[] = [
  {
    id: 'studio',
    label: 'Galería Clara',
    description: 'Iluminación de estudio neutra',
    swatchBg: '#dce1e8',
  },
  {
    id: 'tactical_dark',
    label: 'Arena Nocturna',
    description: 'Baja fatiga visual y alto contraste',
    swatchBg: '#1e293b',
  },
  {
    id: 'grid_blueprint',
    label: 'Cuadrícula Técnica',
    description: 'Rejilla espacial de referencia',
    swatchBg: '#2b394d',
  },
];

export const TARGET_COLOR_PRESETS: {
  id: TargetColorId;
  label: string;
  hex: string;
  colorNum: number;
  emissiveNum: number;
  activeHexNum: number;
  activeEmissiveNum: number;
}[] = [
  {
    id: 'orange',
    label: 'Naranja',
    hex: '#ff6b00',
    colorNum: 0xff6b00,
    emissiveNum: 0x9a3412,
    activeHexNum: 0xff9a2e,
    activeEmissiveNum: 0xfbbf24,
  },
  {
    id: 'cyan',
    label: 'Cian',
    hex: '#06b6d4',
    colorNum: 0x06b6d4,
    emissiveNum: 0x0e7490,
    activeHexNum: 0x38bdf8,
    activeEmissiveNum: 0x67e8f9,
  },
  {
    id: 'lime',
    label: 'Lima',
    hex: '#22c55e',
    colorNum: 0x22c55e,
    emissiveNum: 0x15803d,
    activeHexNum: 0x4ade80,
    activeEmissiveNum: 0x86efac,
  },
  {
    id: 'magenta',
    label: 'Magenta',
    hex: '#ec4899',
    colorNum: 0xec4899,
    emissiveNum: 0x9d174d,
    activeHexNum: 0xf472b6,
    activeEmissiveNum: 0xf9a8d4,
  },
  {
    id: 'red',
    label: 'Rojo',
    hex: '#ef4444',
    colorNum: 0xef4444,
    emissiveNum: 0x991b1b,
    activeHexNum: 0xf87171,
    activeEmissiveNum: 0xfca5a5,
  },
];

export function getTargetColorSpec(id: TargetColorId) {
  return (
    TARGET_COLOR_PRESETS.find((c) => c.id === id) ?? TARGET_COLOR_PRESETS[0]
  );
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  sensitivity: 0.0021,
  dpi: 800,
  adsMultiplier: 1.0,
  sensGame: 'valorant',
  crosshairScale: 1.0,
  crosshairStyle: 'cross',
  crosshairColor: '#ef4444',
  crosshairThickness: 2,
  crosshairLength: 7,
  crosshairGap: 4,
  crosshairCenterDot: true,
  crosshairOutline: true,
  crosshairDynamic: true,
  mapTheme: 'studio',
  targetColor: 'orange',
  showWeapon: true,
  fov: 72,
  volume: 0.85,
  muted: false,
};

export interface GameSensInfo {
  id: GameSensPresetId;
  label: string;
  /** Degrees rotated per mouse count when in-game sensitivity = 1.0 */
  degYawPerSens1: number;
  step: number;
  decimals: number;
}

export const GAME_SENS_PRESETS: Record<GameSensPresetId, GameSensInfo> = {
  valorant: {
    id: 'valorant',
    label: 'Valorant',
    degYawPerSens1: 0.07,
    step: 0.01,
    decimals: 3,
  },
  cs2: {
    id: 'cs2',
    label: 'CS2',
    degYawPerSens1: 0.022,
    step: 0.05,
    decimals: 2,
  },
  apex: {
    id: 'apex',
    label: 'Apex Legends',
    degYawPerSens1: 0.022,
    step: 0.05,
    decimals: 2,
  },
  ow2: {
    id: 'ow2',
    label: 'Overwatch 2',
    degYawPerSens1: 0.0066,
    step: 0.1,
    decimals: 2,
  },
  apexrange: {
    id: 'apexrange',
    label: 'ApexRange (×1000)',
    degYawPerSens1: (0.001 / DEG_TO_RAD),
    step: 0.1,
    decimals: 2,
  },
};

export const GAME_SENS_LIST: GameSensInfo[] = [
  GAME_SENS_PRESETS.valorant,
  GAME_SENS_PRESETS.cs2,
  GAME_SENS_PRESETS.apex,
  GAME_SENS_PRESETS.ow2,
  GAME_SENS_PRESETS.apexrange,
];

export function clampSensitivity(radPerCount: number): number {
  if (!Number.isFinite(radPerCount)) return DEFAULT_PLAYER_SETTINGS.sensitivity;
  return Math.min(0.012, Math.max(0.0001, radPerCount));
}

export function radToCmPer360(radPerCount: number, dpi: number): number {
  const safeRad = clampSensitivity(radPerCount);
  const safeDpi = Math.min(25600, Math.max(100, dpi || 800));
  return (TWO_PI * CM_PER_INCH) / (safeRad * safeDpi);
}

export function cmPer360ToRad(cm: number, dpi: number): number {
  const safeCm = Math.min(180, Math.max(2, cm || 30));
  const safeDpi = Math.min(25600, Math.max(100, dpi || 800));
  return clampSensitivity((TWO_PI * CM_PER_INCH) / (safeCm * safeDpi));
}

export function radToGameSens(
  radPerCount: number,
  game: GameSensPresetId,
): number {
  const safeRad = clampSensitivity(radPerCount);
  if (game === 'apexrange') {
    return safeRad * 1000;
  }
  const radPerUnit1 = GAME_SENS_PRESETS[game].degYawPerSens1 * DEG_TO_RAD;
  return safeRad / radPerUnit1;
}

export function gameSensToRad(
  gameSens: number,
  game: GameSensPresetId,
): number {
  const safeVal = Math.max(0.01, gameSens || 0.01);
  if (game === 'apexrange') {
    return clampSensitivity(safeVal / 1000);
  }
  const radPerUnit1 = GAME_SENS_PRESETS[game].degYawPerSens1 * DEG_TO_RAD;
  return clampSensitivity(safeVal * radPerUnit1);
}

export function sanitizePlayerSettings(
  raw?: Partial<PlayerSettings> | null,
): PlayerSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLAYER_SETTINGS };
  }
  const validGames: GameSensPresetId[] = [
    'apexrange',
    'valorant',
    'cs2',
    'apex',
    'ow2',
  ];
  const sensGame =
    raw.sensGame && validGames.includes(raw.sensGame)
      ? raw.sensGame
      : DEFAULT_PLAYER_SETTINGS.sensGame;

  const validStyles: CrosshairStyle[] = [
    'cross',
    'dot',
    't_cross',
    'circle_dot',
  ];
  const crosshairStyle =
    raw.crosshairStyle && validStyles.includes(raw.crosshairStyle)
      ? raw.crosshairStyle
      : DEFAULT_PLAYER_SETTINGS.crosshairStyle;

  const validColors = CROSSHAIR_COLOR_PRESETS.map((c) => c.hex);
  const crosshairColor =
    typeof raw.crosshairColor === 'string' &&
    validColors.includes(raw.crosshairColor)
      ? raw.crosshairColor
      : DEFAULT_PLAYER_SETTINGS.crosshairColor;

  const validThemes: MapThemeId[] = [
    'studio',
    'tactical_dark',
    'grid_blueprint',
  ];
  const mapTheme =
    raw.mapTheme && validThemes.includes(raw.mapTheme)
      ? raw.mapTheme
      : DEFAULT_PLAYER_SETTINGS.mapTheme;

  const validTargetColors: TargetColorId[] = [
    'orange',
    'cyan',
    'lime',
    'magenta',
    'red',
  ];
  const targetColor =
    raw.targetColor && validTargetColors.includes(raw.targetColor)
      ? raw.targetColor
      : DEFAULT_PLAYER_SETTINGS.targetColor;

  return {
    sensitivity:
      typeof raw.sensitivity === 'number' && Number.isFinite(raw.sensitivity)
        ? clampSensitivity(raw.sensitivity)
        : DEFAULT_PLAYER_SETTINGS.sensitivity,
    dpi:
      typeof raw.dpi === 'number' && Number.isFinite(raw.dpi)
        ? Math.round(Math.min(25600, Math.max(100, raw.dpi)))
        : DEFAULT_PLAYER_SETTINGS.dpi,
    adsMultiplier:
      typeof raw.adsMultiplier === 'number' && Number.isFinite(raw.adsMultiplier)
        ? Math.round(Math.min(2.5, Math.max(0.2, raw.adsMultiplier)) * 100) /
          100
        : DEFAULT_PLAYER_SETTINGS.adsMultiplier,
    sensGame,
    crosshairScale:
      typeof raw.crosshairScale === 'number' &&
      Number.isFinite(raw.crosshairScale)
        ? Math.round(Math.min(2.2, Math.max(0.5, raw.crosshairScale)) * 10) / 10
        : DEFAULT_PLAYER_SETTINGS.crosshairScale,
    crosshairStyle,
    crosshairColor,
    crosshairThickness:
      typeof raw.crosshairThickness === 'number' &&
      Number.isFinite(raw.crosshairThickness)
        ? Math.round(Math.min(4, Math.max(1, raw.crosshairThickness)) * 2) / 2
        : DEFAULT_PLAYER_SETTINGS.crosshairThickness,
    crosshairLength:
      typeof raw.crosshairLength === 'number' &&
      Number.isFinite(raw.crosshairLength)
        ? Math.round(Math.min(14, Math.max(3, raw.crosshairLength)))
        : DEFAULT_PLAYER_SETTINGS.crosshairLength,
    crosshairGap:
      typeof raw.crosshairGap === 'number' && Number.isFinite(raw.crosshairGap)
        ? Math.round(Math.min(10, Math.max(0, raw.crosshairGap)))
        : DEFAULT_PLAYER_SETTINGS.crosshairGap,
    crosshairCenterDot:
      typeof raw.crosshairCenterDot === 'boolean'
        ? raw.crosshairCenterDot
        : DEFAULT_PLAYER_SETTINGS.crosshairCenterDot,
    crosshairOutline:
      typeof raw.crosshairOutline === 'boolean'
        ? raw.crosshairOutline
        : DEFAULT_PLAYER_SETTINGS.crosshairOutline,
    crosshairDynamic:
      typeof raw.crosshairDynamic === 'boolean'
        ? raw.crosshairDynamic
        : DEFAULT_PLAYER_SETTINGS.crosshairDynamic,
    mapTheme,
    targetColor,
    showWeapon:
      typeof raw.showWeapon === 'boolean'
        ? raw.showWeapon
        : DEFAULT_PLAYER_SETTINGS.showWeapon,
    fov:
      typeof raw.fov === 'number' && Number.isFinite(raw.fov)
        ? Math.round(Math.min(110, Math.max(55, raw.fov)))
        : DEFAULT_PLAYER_SETTINGS.fov,
    volume:
      typeof raw.volume === 'number' && Number.isFinite(raw.volume)
        ? Math.round(Math.min(1, Math.max(0, raw.volume)) * 100) / 100
        : DEFAULT_PLAYER_SETTINGS.volume,
    muted:
      typeof raw.muted === 'boolean'
        ? raw.muted
        : DEFAULT_PLAYER_SETTINGS.muted,
  };
}

const LOCAL_SETTINGS_STORAGE_KEY = 'apexrange3d_player_settings_v1';

export function loadLocalPlayerSettings(): PlayerSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PLAYER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    return sanitizePlayerSettings(parsed);
  } catch {
    return { ...DEFAULT_PLAYER_SETTINGS };
  }
}

export function saveLocalPlayerSettings(settings: PlayerSettings): void {
  try {
    window.localStorage.setItem(
      LOCAL_SETTINGS_STORAGE_KEY,
      JSON.stringify(sanitizePlayerSettings(settings)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Returns true when launch options alter official level difficulty or duration
 * for the given session mode. Only official runs record official session bests.
 */
export function isCustomPracticeSession(
  mode: SessionMode,
  options?: SessionLaunchOptions,
): boolean {
  if (!options) return false;
  if (options.durationOverride !== null) return true;
  if (
    (mode === 'movement' ||
      mode === 'tracking' ||
      mode === 'person_tracking') &&
    options.speedPreset !== 'level'
  ) {
    return true;
  }
  if (mode === 'reaction' && options.reactionLifetimeOverride !== null) {
    return true;
  }
  if (mode === 'movement' && options.trajectory !== 'random') {
    return true;
  }
  return false;
}
