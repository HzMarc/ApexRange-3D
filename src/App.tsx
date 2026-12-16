/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import {
  linkWithPopup,
  onAuthStateChanged,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { AuthScreen } from './components/AuthScreen';
import { Crosshair } from './components/Crosshair';
import { GameHUD } from './components/GameHUD';
import { Overlays } from './components/Overlays';
import { auth, googleProvider } from './firebase';
import { AimEngine } from './game/AimEngine';
import { LEVELS } from './game/levels';
import {
  DEFAULT_PLAYER_PROGRESSION,
  evaluateSessionProgression,
  normalizeProgressionForDate,
} from './game/progression';
import {
  loadLocalPlayerSettings,
  sanitizePlayerSettings,
  saveLocalPlayerSettings,
} from './game/sensitivity';
import { WEAPONS } from './game/weapons';
import { downloadCompleteReport } from './services/reportExport';
import {
  DEFAULT_GLOBAL_STATS,
  loadOrCreateUserProfile,
  saveUserProgress,
  saveUserSettings,
  syncLeaderboardProfile,
  updateUserNickname,
} from './services/userAccountService';
import {
  AchievementDef,
  ActivePlaylistState,
  AimStats,
  DailyChallengeStatus,
  GlobalPlayerStats,
  PlayerProgression,
  PlayerSettings,
  SessionLaunchOptions,
  SessionRecordsMap,
  UserAccountProfile,
  WarmupPlaylistDef,
  WeaponId,
} from './types/game';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado en la aplicación.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
          <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-6 text-center shadow-xl">
            <h2 className="text-lg font-black text-slate-900">
              Ocurrió un error inesperado
            </h2>
            <p className="mt-2 text-xs font-medium text-slate-600">
              No se pudo completar la operación con tu sesión. Puedes recargar la
              página para continuar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-md bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-orange-500"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIsoDate(): string {
  const yest = new Date(Date.now() - 86400000);
  const y = yest.getFullYear();
  const m = String(yest.getMonth() + 1).padStart(2, '0');
  const d = String(yest.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function AimTrainerContent() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AimEngine | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccountProfile | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authSyncError, setAuthSyncError] = useState<string | null>(null);
  const pendingNicknameRef = useRef<string>('');

  const [selectedLevel, setSelectedLevel] = useState(1);
  const [selectedSessionIndex, setSelectedSessionIndex] = useState(0);
  const [launchOptions, setLaunchOptions] = useState<SessionLaunchOptions>({
    durationOverride: null,
    speedPreset: 'level',
    trajectory: 'random',
    reactionLifetimeOverride: null,
  });

  const [recordsMap, setRecordsMap] = useState<SessionRecordsMap>({});
  const [globalStats, setGlobalStats] = useState<GlobalPlayerStats>({
    ...DEFAULT_GLOBAL_STATS,
  });
  const [progression, setProgression] = useState<PlayerProgression>(() =>
    normalizeProgressionForDate(DEFAULT_PLAYER_PROGRESSION),
  );
  const [sessionRewards, setSessionRewards] = useState<{
    xpEarned: number;
    unlockedAchievements: AchievementDef[];
    completedDaily: DailyChallengeStatus[];
  } | null>(null);
  const [activePlaylist, setActivePlaylist] =
    useState<ActivePlaylistState | null>(null);
  const [resultRecordStatus, setResultRecordStatus] = useState<{
    isNewRecord: boolean;
    previousBest: number;
  } | null>(null);

  const firebaseUserRef = useRef<User | null>(null);
  const userProfileRef = useRef<UserAccountProfile | null>(null);
  const isGuestRef = useRef(false);
  const recordsMapRef = useRef<SessionRecordsMap>({});
  const globalStatsRef = useRef<GlobalPlayerStats>({ ...DEFAULT_GLOBAL_STATS });
  const progressionRef = useRef<PlayerProgression>(progression);
  const activePlaylistRef = useRef<ActivePlaylistState | null>(null);

  firebaseUserRef.current = firebaseUser;
  userProfileRef.current = userProfile;
  isGuestRef.current = isGuest;
  recordsMapRef.current = recordsMap;
  globalStatsRef.current = globalStats;
  progressionRef.current = progression;
  activePlaylistRef.current = activePlaylist;

  const [stats, setStats] = useState<AimStats>({
    phase: 'title',
    level: 1,
    sessionIndex: 0,
    sessionMode: LEVELS[0].sessions[0].mode,
    sessionName: LEVELS[0].sessions[0].name,
    isCustomSession: false,
    weaponId: 'pistol',
    ammoInMag: WEAPONS.pistol.magSize,
    magSize: WEAPONS.pistol.magSize,
    isReloading: false,
    reloadProgress: 0,
    reloadsCount: 0,
    timeRemaining: LEVELS[0].sessions[0].durationSeconds,
    duration: LEVELS[0].sessions[0].durationSeconds,
    score: 0,
    hits: 0,
    shots: 0,
    misses: 0,
    headshots: 0,
    bodyHits: 0,
    expiredTargets: 0,
    streak: 0,
    bestStreak: 0,
    accuracy: 0,
    avgReactionMs: 0,
    minReactionMs: 0,
    maxReactionMs: 0,
    hitsPerMinute: 0,
    trackingPercent: 0,
    isTrackingOnTarget: false,
    lastHitZone: null,
    lastHitTick: 0,
    isPointerLocked: false,
    timeline: [],
  });

  const [playerSettings, setPlayerSettings] = useState<PlayerSettings>(() =>
    loadLocalPlayerSettings(),
  );
  const playerSettingsRef = useRef<PlayerSettings>(playerSettings);
  playerSettingsRef.current = playerSettings;
  const settingsSyncTimeoutRef = useRef<number>(0);

  const [bloomPx, setBloomPx] = useState(0);
  const [hitActive, setHitActive] = useState(false);
  const [hitZone, setHitZone] = useState<'head' | 'body' | null>(null);
  const [hitToastVisible, setHitToastVisible] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const hitTimeoutRef = useRef<number>(0);
  const toastTimeoutRef = useRef<number>(0);
  const bloomIntervalRef = useRef<number>(0);
  const recordedPhaseEndRef = useRef(false);

  const applySettingsToEngine = useCallback((next: PlayerSettings) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSensitivity(next.sensitivity);
    engine.setAdsMultiplier(next.adsMultiplier);
    engine.setBaseFov(next.fov);
    engine.setVolume(next.volume);
    engine.setMuted(next.muted);
    engine.setMapTheme(next.mapTheme);
    engine.setTargetColor(next.targetColor);
    engine.setShowWeapon(next.showWeapon);
  }, []);

  const updatePlayerSettings = useCallback(
    (patch: Partial<PlayerSettings>) => {
      setPlayerSettings((prev) => {
        const next = sanitizePlayerSettings({ ...prev, ...patch });
        saveLocalPlayerSettings(next);
        applySettingsToEngine(next);

        const activeUser = firebaseUserRef.current;
        const activeProfile = userProfileRef.current;
        if (
          !isGuestRef.current &&
          activeUser &&
          activeUser.emailVerified &&
          activeProfile
        ) {
          window.clearTimeout(settingsSyncTimeoutRef.current);
          settingsSyncTimeoutRef.current = window.setTimeout(() => {
            setUserProfile((p) => (p ? { ...p, settings: next } : p));
            void saveUserSettings(
              activeUser.uid,
              next,
              activeProfile.providers,
            ).catch((err) => {
              console.error('Error guardando ajustes en Firestore:', err);
            });
          }, 1000);
        }

        return next;
      });
    },
    [applySettingsToEngine],
  );

  const syncAuthenticatedProfile = useCallback(
    async (user: User) => {
      setProfileLoading(true);
      setAuthSyncError(null);
      try {
        const hint = pendingNicknameRef.current || undefined;
        pendingNicknameRef.current = '';
        const profile = await loadOrCreateUserProfile(user, hint);
        setUserProfile(profile);
        setRecordsMap(profile.recordsMap);
        setGlobalStats(profile.globalStats);
        setProgression(normalizeProgressionForDate(profile.progression));
        if (profile.settings) {
          const cloudSettings = sanitizePlayerSettings(profile.settings);
          setPlayerSettings(cloudSettings);
          saveLocalPlayerSettings(cloudSettings);
          applySettingsToEngine(cloudSettings);
        }
        if (profile.globalStats.lastSession) {
          setSelectedLevel(profile.globalStats.lastSession.level);
          setSelectedSessionIndex(profile.globalStats.lastSession.sessionIndex);
        }
      } catch {
        setAuthSyncError(
          'No se pudieron cargar tus récords de la nube. Reintenta o vuelve a iniciar sesión.',
        );
      } finally {
        setProfileLoading(false);
      }
    },
    [applySettingsToEngine],
  );

  // Firebase Auth session listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        setIsGuest(false);
        await syncAuthenticatedProfile(user);
      } else {
        setUserProfile(null);
        setRecordsMap({});
        setGlobalStats({ ...DEFAULT_GLOBAL_STATS });
        setProgression(normalizeProgressionForDate(DEFAULT_PLAYER_PROGRESSION));
        setAuthSyncError(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [syncAuthenticatedProfile]);

  // Mount Three.js AimEngine once in isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new AimEngine(container, {
      onStatsChange: (nextStats) => {
        setStats(nextStats);

        if (nextStats.phase !== 'results') {
          recordedPhaseEndRef.current = false;
        } else if (!recordedPhaseEndRef.current) {
          recordedPhaseEndRef.current = true;

          const curPlaylist = activePlaylistRef.current;
          if (curPlaylist) {
            const isTrack =
              nextStats.sessionMode === 'tracking' ||
              nextStats.sessionMode === 'person_tracking';
            const stepAcc = isTrack
              ? nextStats.trackingPercent
              : nextStats.accuracy;
            const nextCompleted = curPlaylist.stepIndex + 1;
            setActivePlaylist({
              ...curPlaylist,
              accumulatedScore: curPlaylist.accumulatedScore + nextStats.score,
              accumulatedAccuracySum:
                curPlaylist.accumulatedAccuracySum + stepAcc,
              completedSteps: Math.max(curPlaylist.completedSteps, nextCompleted),
            });
          }

          const prevRecords = recordsMapRef.current;
          const prevGlobal = globalStatsRef.current;
          const today = getTodayIsoDate();
          const yesterday = getYesterdayIsoDate();
          let nextStreak = prevGlobal.dayStreak;
          if (prevGlobal.lastPlayedDate !== today) {
            nextStreak =
              prevGlobal.lastPlayedDate === yesterday
                ? prevGlobal.dayStreak + 1
                : 1;
          }

          const key = `${nextStats.level}-${nextStats.sessionIndex}`;
          let updatedRecords = prevRecords;
          let updatedGlobal: GlobalPlayerStats;

          if (isGuestRef.current || nextStats.isCustomSession) {
            setResultRecordStatus(null);
            updatedGlobal = {
              ...prevGlobal,
              totalShots: prevGlobal.totalShots + nextStats.shots,
              totalHits: prevGlobal.totalHits + nextStats.hits,
              totalSessions: prevGlobal.totalSessions + 1,
              totalHeadshots: prevGlobal.totalHeadshots + nextStats.headshots,
              dayStreak: nextStreak,
              lastPlayedDate: today,
            };
          } else {
            const existing = prevRecords[key];
            const prevBest = existing?.bestScore ?? 0;
            setResultRecordStatus({
              isNewRecord: nextStats.score > 0 && nextStats.score > prevBest,
              previousBest: prevBest,
            });
            updatedRecords = {
              ...prevRecords,
              [key]: {
                bestScore: Math.max(existing?.bestScore ?? 0, nextStats.score),
                previousScore: existing?.lastScore,
                lastScore: nextStats.score,
                playsCount: (existing?.playsCount ?? 0) + 1,
                bestAccuracy: Math.max(
                  existing?.bestAccuracy ?? 0,
                  nextStats.accuracy,
                ),
                bestHits: Math.max(existing?.bestHits ?? 0, nextStats.hits),
                bestTrackingPercent: Math.max(
                  existing?.bestTrackingPercent ?? 0,
                  nextStats.trackingPercent,
                ),
              },
            };
            updatedGlobal = {
              totalScore: prevGlobal.totalScore + nextStats.score,
              totalShots: prevGlobal.totalShots + nextStats.shots,
              totalHits: prevGlobal.totalHits + nextStats.hits,
              totalSessions: prevGlobal.totalSessions + 1,
              totalHeadshots: prevGlobal.totalHeadshots + nextStats.headshots,
              dayStreak: nextStreak,
              lastPlayedDate: today,
              lastSession: {
                level: nextStats.level,
                sessionIndex: nextStats.sessionIndex,
              },
            };
          }

          const evalResult = evaluateSessionProgression({
            prevProgression: progressionRef.current,
            sessionStats: nextStats,
            updatedRecords,
            updatedGlobal,
            dateKey: today,
          });

          setProgression(evalResult.nextProgression);
          setSessionRewards({
            xpEarned: evalResult.xpEarned,
            unlockedAchievements: evalResult.newlyUnlockedAchievements,
            completedDaily: evalResult.newlyCompletedDaily,
          });

          if (isGuestRef.current) {
            setGlobalStats(updatedGlobal);
            return;
          }

          const activeUser = firebaseUserRef.current;
          const activeProfile = userProfileRef.current;
          if (!activeUser || !activeUser.emailVerified || !activeProfile) {
            setResultRecordStatus(null);
            return;
          }

          setRecordsMap(updatedRecords);
          setGlobalStats(updatedGlobal);
          setUserProfile((prev) =>
            prev
              ? {
                  ...prev,
                  recordsMap: updatedRecords,
                  globalStats: updatedGlobal,
                  progression: evalResult.nextProgression,
                }
              : prev,
          );

          void saveUserProgress(
            activeUser.uid,
            updatedRecords,
            updatedGlobal,
            activeProfile.providers,
            evalResult.nextProgression,
          ).catch((err) => {
            console.error('Error guardando progreso en Firestore:', err);
          });

          void syncLeaderboardProfile({
            uid: activeUser.uid,
            nickname: activeProfile.nickname,
            recordsMap: updatedRecords,
            globalStats: updatedGlobal,
            progression: evalResult.nextProgression,
          }).catch((err) => {
            console.error('Error actualizando clasificación:', err);
          });
        }
      },
      onHitConfirm: (_streak, zone) => {
        setHitZone(zone ?? null);
        setHitActive(true);
        setHitToastVisible(true);
        window.clearTimeout(hitTimeoutRef.current);
        window.clearTimeout(toastTimeoutRef.current);
        hitTimeoutRef.current = window.setTimeout(() => setHitActive(false), 120);
        toastTimeoutRef.current = window.setTimeout(
          () => setHitToastVisible(false),
          520,
        );
      },
      onCrosshairBloom: (amount) => {
        setBloomPx((prev) => Math.min(26, prev + amount));
      },
      onWebglContextLost: (lost) => {
        setWebglLost(lost);
      },
    });

    engineRef.current = engine;
    applySettingsToEngine(playerSettingsRef.current);

    return () => {
      window.clearTimeout(hitTimeoutRef.current);
      window.clearTimeout(toastTimeoutRef.current);
      window.clearTimeout(settingsSyncTimeoutRef.current);
      window.clearInterval(bloomIntervalRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [applySettingsToEngine]);

  // Decay crosshair recoil bloom smoothly
  useEffect(() => {
    bloomIntervalRef.current = window.setInterval(() => {
      setBloomPx((prev) => (prev > 0.2 ? prev * 0.72 : 0));
    }, 24);
    return () => window.clearInterval(bloomIntervalRef.current);
  }, []);

  // Keyboard shortcut for Mute (M) only when active in game or menu (not typing in inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        updatePlayerSettings({ muted: !playerSettingsRef.current.muted });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [updatePlayerSettings]);

  const handleEnterSession = useCallback(
    (level: number, sessionIndex: number) => {
      setActivePlaylist(null);
      setSessionRewards(null);
      setSelectedLevel(level);
      setSelectedSessionIndex(sessionIndex);
      engineRef.current?.enterSession(level, sessionIndex, launchOptions);
    },
    [launchOptions],
  );

  const handleStartPlaylist = useCallback(
    (playlist: WarmupPlaylistDef, level: number) => {
      const firstStep = playlist.steps[0];
      if (!firstStep) return;
      setSessionRewards(null);
      setActivePlaylist({
        playlistId: playlist.id,
        title: playlist.title,
        level,
        stepIndex: 0,
        steps: playlist.steps,
        accumulatedScore: 0,
        accumulatedAccuracySum: 0,
        completedSteps: 0,
      });
      setSelectedLevel(level);
      setSelectedSessionIndex(firstStep.sessionIndex);
      engineRef.current?.enterSession(level, firstStep.sessionIndex, {
        durationOverride: firstStep.durationSeconds,
        speedPreset: 'level',
        trajectory: 'random',
        reactionLifetimeOverride: null,
      });
    },
    [],
  );

  const handleAdvancePlaylist = useCallback(() => {
    const cur = activePlaylistRef.current;
    if (!cur) return;
    const nextIndex = cur.stepIndex + 1;
    const nextStep = cur.steps[nextIndex];
    if (!nextStep) return;
    setSessionRewards(null);
    setActivePlaylist({
      ...cur,
      stepIndex: nextIndex,
    });
    setSelectedLevel(cur.level);
    setSelectedSessionIndex(nextStep.sessionIndex);
    engineRef.current?.enterSession(cur.level, nextStep.sessionIndex, {
      durationOverride: nextStep.durationSeconds,
      speedPreset: 'level',
      trajectory: 'random',
      reactionLifetimeOverride: null,
    });
  }, []);

  const handleBeginSession = useCallback(() => {
    setSessionRewards(null);
    engineRef.current?.beginSession();
  }, []);

  const handleRestartSession = useCallback(
    (level: number, sessionIndex: number) => {
      setSessionRewards(null);
      setSelectedLevel(level);
      setSelectedSessionIndex(sessionIndex);
      const curPlaylist = activePlaylistRef.current;
      const step = curPlaylist?.steps[curPlaylist.stepIndex];
      const opts: SessionLaunchOptions = step
        ? {
            durationOverride: step.durationSeconds,
            speedPreset: 'level',
            trajectory: 'random',
            reactionLifetimeOverride: null,
          }
        : launchOptions;
      engineRef.current?.startSession(level, sessionIndex, opts);
    },
    [launchOptions],
  );

  const handleNextSession = useCallback(() => {
    setActivePlaylist(null);
    setSessionRewards(null);
    const totalSessions = LEVELS[0].sessions.length;
    let nextLevel = stats.level;
    let nextSessionIndex = stats.sessionIndex + 1;
    if (nextSessionIndex >= totalSessions) {
      if (nextLevel < 5) {
        nextLevel += 1;
        nextSessionIndex = 0;
      } else {
        nextSessionIndex = totalSessions - 1;
      }
    }
    setSelectedLevel(nextLevel);
    setSelectedSessionIndex(nextSessionIndex);
    engineRef.current?.enterSession(nextLevel, nextSessionIndex, launchOptions);
  }, [stats.level, stats.sessionIndex, launchOptions]);

  const handleReturnToMenu = useCallback(() => {
    setActivePlaylist(null);
    setSessionRewards(null);
    setSelectedLevel(stats.level);
    setSelectedSessionIndex(stats.sessionIndex);
    engineRef.current?.returnToMenu();
  }, [stats.level, stats.sessionIndex]);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleSelectWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.selectWeapon(id);
  }, []);

  const handleToggleMute = useCallback(() => {
    updatePlayerSettings({ muted: !playerSettingsRef.current.muted });
  }, [updatePlayerSettings]);

  const handleDownloadReport = useCallback(() => {
    downloadCompleteReport(stats, recordsMap);
  }, [stats, recordsMap]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setIsGuest(false);
    setActivePlaylist(null);
    setSessionRewards(null);
    setUserProfile(null);
    setRecordsMap({});
    setGlobalStats({ ...DEFAULT_GLOBAL_STATS });
    setProgression(normalizeProgressionForDate(DEFAULT_PLAYER_PROGRESSION));
    setSelectedLevel(1);
    setSelectedSessionIndex(0);
    engineRef.current?.returnToMenu();
  }, []);

  const handleContinueAsGuest = useCallback(() => {
    setIsGuest(true);
    setActivePlaylist(null);
    setSessionRewards(null);
    setRecordsMap({});
    setGlobalStats({ ...DEFAULT_GLOBAL_STATS });
    setProgression(normalizeProgressionForDate(DEFAULT_PLAYER_PROGRESSION));
    setSelectedLevel(1);
    setSelectedSessionIndex(0);
  }, []);

  const handleExitGuest = useCallback(() => {
    setIsGuest(false);
    setActivePlaylist(null);
    setSessionRewards(null);
    setRecordsMap({});
    setGlobalStats({ ...DEFAULT_GLOBAL_STATS });
    setProgression(normalizeProgressionForDate(DEFAULT_PLAYER_PROGRESSION));
    engineRef.current?.returnToMenu();
  }, []);

  const handleUpdateNickname = useCallback(async (newNickname: string) => {
    const currentUser = auth.currentUser;
    const activeProfile = userProfileRef.current;
    if (!currentUser || !activeProfile) return;
    const saved = await updateUserNickname(
      currentUser.uid,
      newNickname,
      activeProfile.photoUrl,
      activeProfile.providers,
    );
    await updateProfile(currentUser, { displayName: saved });
    setUserProfile((prev) => (prev ? { ...prev, nickname: saved } : prev));
    void syncLeaderboardProfile({
      uid: currentUser.uid,
      nickname: saved,
      recordsMap: recordsMapRef.current,
      globalStats: globalStatsRef.current,
      progression: progressionRef.current,
    }).catch(() => {});
  }, []);

  const handleLinkGoogle = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    await linkWithPopup(currentUser, googleProvider);
    await currentUser.reload();
    await syncAuthenticatedProfile(currentUser);
  }, [syncAuthenticatedProfile]);

  const handleVerificationConfirmed = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      setFirebaseUser(auth.currentUser);
      await syncAuthenticatedProfile(auth.currentUser);
    }
  }, [syncAuthenticatedProfile]);

  const isAuthenticatedVerified = Boolean(
    firebaseUser && firebaseUser.emailVerified,
  );
  const canEnterApp = isAuthenticatedVerified || isGuest;

  const showCrosshair = canEnterApp && stats.phase === 'playing';
  const isTrackingMode =
    stats.sessionMode === 'tracking' || stats.sessionMode === 'person_tracking';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-200 select-none">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        className="fixed inset-0 h-full w-full"
        onContextMenu={(e) => e.preventDefault()}
      />

      {!authReady || (isAuthenticatedVerified && profileLoading && !userProfile) ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div
            className="rounded-xl border border-slate-300 px-6 py-4 text-sm font-extrabold text-slate-900 shadow-xl"
            style={{ backgroundColor: 'rgba(248, 250, 252, 0.96)' }}
          >
            Cargando cuenta de ApexRange 3D...
          </div>
        </div>
      ) : authSyncError && isAuthenticatedVerified ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div
            className="w-full max-w-sm rounded-xl border border-slate-300 p-6 text-center text-slate-900 shadow-2xl"
            style={{ backgroundColor: 'rgba(248, 250, 252, 0.97)' }}
          >
            <h2 className="text-base font-black">Error de sincronización</h2>
            <p className="mt-2 text-xs font-medium text-slate-600">
              {authSyncError}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() =>
                  firebaseUser && void syncAuthenticatedProfile(firebaseUser)
                }
                className="cursor-pointer rounded-md bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-500"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="cursor-pointer rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Volver al inicio de sesión
              </button>
            </div>
          </div>
        </div>
      ) : !canEnterApp ? (
        <AuthScreen
          pendingVerificationUser={
            firebaseUser && !firebaseUser.emailVerified ? firebaseUser : null
          }
          onVerificationConfirmed={handleVerificationConfirmed}
          onContinueAsGuest={handleContinueAsGuest}
          onRegisterNicknameHint={(nick) => {
            pendingNicknameRef.current = nick;
          }}
        />
      ) : (
        <>
          {/* WebGL context loss fallback notice */}
          {webglLost && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 text-center text-white">
              <div className="max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
                <h2 className="text-base font-extrabold">Contexto 3D suspendido</h2>
                <p className="mt-2 text-xs text-slate-300">
                  El navegador liberó temporalmente la GPU. Recarga la vista si no se restaura automáticamente.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-4 cursor-pointer rounded-md bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-500"
                >
                  Recargar escena
                </button>
              </div>
            </div>
          )}

          {/* Centered Custom FPS Crosshair + Tracking Ring + Reload Bar */}
          <Crosshair
            visible={showCrosshair}
            bloomPx={bloomPx}
            hitActive={hitActive}
            hitZone={hitZone}
            isTrackingMode={isTrackingMode}
            isTrackingOnTarget={stats.isTrackingOnTarget}
            sizeScale={playerSettings.crosshairScale}
            style={playerSettings.crosshairStyle}
            color={playerSettings.crosshairColor}
            thickness={playerSettings.crosshairThickness}
            length={playerSettings.crosshairLength}
            gap={playerSettings.crosshairGap}
            centerDot={playerSettings.crosshairCenterDot}
            outline={playerSettings.crosshairOutline}
            dynamicBloom={playerSettings.crosshairDynamic}
            isReloading={stats.isReloading}
            reloadProgress={stats.reloadProgress}
          />

          {/* Clean Minimal HUD */}
          <GameHUD
            stats={stats}
            muted={playerSettings.muted}
            hitToastVisible={hitToastVisible}
            activePlaylist={activePlaylist}
            onToggleMute={handleToggleMute}
            onSelectWeapon={handleSelectWeapon}
          />

          {/* 80%-Scaled Main Menu + Unscaled Ready, Pause & Results Overlays */}
          <Overlays
            stats={stats}
            selectedLevel={selectedLevel}
            selectedSessionIndex={selectedSessionIndex}
            launchOptions={launchOptions}
            recordsMap={recordsMap}
            globalStats={globalStats}
            progression={progression}
            sessionRewards={sessionRewards}
            activePlaylist={activePlaylist}
            resultRecordStatus={resultRecordStatus}
            userProfile={userProfile}
            isGuest={isGuest}
            playerSettings={playerSettings}
            onUpdatePlayerSettings={updatePlayerSettings}
            onSelectLevel={setSelectedLevel}
            onSelectSessionIndex={setSelectedSessionIndex}
            onLaunchOptionsChange={setLaunchOptions}
            onStartSession={
              stats.phase === 'title' ? handleEnterSession : handleRestartSession
            }
            onStartPlaylist={handleStartPlaylist}
            onAdvancePlaylist={handleAdvancePlaylist}
            onBeginSession={handleBeginSession}
            onNextSession={handleNextSession}
            onReturnToMenu={handleReturnToMenu}
            onResume={handleResume}
            onSelectWeapon={handleSelectWeapon}
            onToggleMute={handleToggleMute}
            onDownloadReport={handleDownloadReport}
            onSignOut={handleSignOut}
            onExitGuest={handleExitGuest}
            onUpdateNickname={handleUpdateNickname}
            onLinkGoogle={handleLinkGoogle}
          />
        </>
      )}
    </main>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AimTrainerContent />
    </AppErrorBoundary>
  );
}
