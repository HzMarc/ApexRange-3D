import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AimStats,
  GamePhase,
  MapThemeId,
  MovementTrajectory,
  SessionLaunchOptions,
  SessionMode,
  SessionTimelinePoint,
  SpeedPreset,
  TargetColorId,
  WeaponId,
} from '../types/game';
import { SoundEngine } from './audio';
import { LEVELS } from './levels';
import { buildShootingRoom, ROOM_BOUNDS } from './models/room';
import {
  createSilhouetteTarget,
  createWalkingPersonTarget,
  SilhouetteTargetRig,
  WalkingPersonRig,
} from './models/targets';
import { buildWeaponRig } from './models/weaponRig';
import { getTargetColorSpec, isCustomPracticeSession } from './sensitivity';
import { WEAPONS } from './weapons';

// Module-scoped scratch math objects (zero GC in render loop)
const _centerNdc = new THREE.Vector2(0, 0);
const _moveDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _tempVec = new THREE.Vector3();
const _tempEuler = new THREE.Euler(0, 0, 0, 'YXZ');

const SPEED_PRESET_MULTIPLIER: Record<SpeedPreset, number> = {
  level: 1.0,
  slow: 0.72,
  medium: 1.0,
  fast: 1.45,
};

const STATIONARY_SPAWN = new THREE.Vector3(0, 1.65, -2.6);

interface SphereTarget {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  ampX: number;
  ampY: number;
  moveSpeed: number;
  phaseOffset: number;
  directionTimer: number;
  scaleProgress: number;
  spawnedAt: number;
  expiresAt: number | null;
  isCenterSpider?: boolean;
}

interface SilhouetteTargetEntry {
  rig: SilhouetteTargetRig;
  spawnedAt: number;
  hp: number;
  maxHp: number;
  firstHitRecorded: boolean;
  bodyFlashTimer: number;
}

interface WalkingPersonEntry {
  rig: WalkingPersonRig;
  vx: number;
  vz: number;
  speed: number;
  state: 'walking' | 'paused';
  stateTimer: number;
  walkPhase: number;
  walkBlend: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface AimEngineCallbacks {
  onStatsChange: (stats: AimStats) => void;
  onHitConfirm: (streak: number, zone?: 'head' | 'body') => void;
  onCrosshairBloom: (amount: number) => void;
  onWebglContextLost?: (lost: boolean) => void;
}

export class AimEngine {
  private container: HTMLElement;
  private callbacks: AimEngineCallbacks;
  private sound = new SoundEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private roomBuild: ReturnType<typeof buildShootingRoom>;
  private weaponRig: ReturnType<typeof buildWeaponRig>;

  private mapTheme: MapThemeId = 'studio';
  private targetColor: TargetColorId = 'orange';
  private showWeapon = true;

  // Targets & Particles
  private targetGroup = new THREE.Group();
  private sphereTargets: SphereTarget[] = [];
  private silhouetteTargets: SilhouetteTargetEntry[] = [];
  private walkingPerson: WalkingPersonEntry | null = null;

  private sphereGeo: THREE.SphereGeometry;
  private sphereMat: THREE.MeshStandardMaterial;

  // Spiderweb visual connector line for 'spider' session
  private spiderLine: THREE.Line;
  private spiderLineGeo: THREE.BufferGeometry;

  private particlePool: BurstParticle[] = [];
  private particleGeo: THREE.IcosahedronGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private impactRingGeo: THREE.RingGeometry;
  private impactRingMat: THREE.MeshBasicMaterial;
  private impactDecals: { mesh: THREE.Mesh; life: number }[] = [];

  private raycaster = new THREE.Raycaster();

  // Session / Level / Config state
  private phase: GamePhase = 'title';
  private activeLevel = 1;
  private activeSessionIndex = 0;
  private activeMode: SessionMode = 'static';
  private activeSessionName = LEVELS[0].sessions[0].name;
  private activeDuration = LEVELS[0].sessions[0].durationSeconds;
  private activeRadius = LEVELS[0].sphereRadius;
  private activeSpeedMult = LEVELS[0].speedMultiplier;
  private activeReactionLifetime = LEVELS[0].reactionLifetimeSeconds;
  private activeReactionCount = LEVELS[0].reactionConcurrent;
  private activeTrajectory: MovementTrajectory = 'random';
  private isCustomSession = false;
  private spiderNextCenter = true;

  // Weapon & Ammo state
  private weaponId: WeaponId = 'pistol';
  private ammoByWeapon: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.magSize,
    revolver: WEAPONS.revolver.magSize,
    smg: WEAPONS.smg.magSize,
  };
  private isReloading = false;
  private reloadTimer = 0;
  private reloadsCount = 0;

  // Performance metrics
  private timeRemaining = 120;
  private score = 0;
  private hits = 0;
  private shots = 0;
  private misses = 0;
  private headshots = 0;
  private bodyHits = 0;
  private expiredTargets = 0;
  private streak = 0;
  private bestStreak = 0;
  private reactionTimesMs: number[] = [];
  private lastHitZone: 'head' | 'body' | null = null;
  private lastHitTick = 0;

  // Tracking metrics
  private trackingOnTime = 0;
  private trackingElapsed = 0;
  private trackingScoreAccum = 0;
  private isTrackingOnTarget = false;
  private trackingTickCooldown = 0;

  // Per-second timeline telemetry
  private sessionTimeline: SessionTimelinePoint[] = [];
  private lastRecordedSecond = 0;
  private secHits = 0;
  private secShots = 0;
  private secMisses = 0;
  private secExpired = 0;
  private secReactionTimesMs: number[] = [];
  private secTrackingOnTime = 0;
  private secTrackingElapsed = 0;

  // Player / Camera kinematics
  private playerPos = STATIONARY_SPAWN.clone();
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.02;
  private camRecoilPitch = 0;
  private camShake = 0;
  private baseFov = 72;
  private currentFov = 72;
  private sensitivity = 0.0021;
  private adsMultiplier = 1.0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;

  // Input state
  private heldKeys = new Set<string>();
  private leftMouseHeld = false;
  private leftMouseJustPressed = false;
  private rightMouseHeld = false;
  private fireCooldownTimer = 0;
  private isPointerLocked = false;
  private pointerLockBlocked = false;
  private lastHudSync = 0;

  private frameId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  constructor(container: HTMLElement, callbacks: AimEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdce1e8);
    this.scene.fog = new THREE.Fog(0xdce1e8, 14, 34);

    this.camera = new THREE.PerspectiveCamera(
      72,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.04,
      60,
    );
    this.scene.add(this.camera);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.9);
    hemiLight.position.set(0, 5.2, -5);
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    keyLight.position.set(4.5, 5.0, 2.5);
    keyLight.target.position.set(0, 1.2, -6);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);
    this.scene.add(keyLight.target);
    this.keyLight = keyLight;

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rimLight.position.set(-5, 4.2, -12);
    this.scene.add(rimLight);
    this.rimLight = rimLight;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.roomBuild = buildShootingRoom(maxAniso, this.mapTheme);
    this.scene.add(this.roomBuild.group);

    this.weaponRig = buildWeaponRig();
    this.camera.add(this.weaponRig.root);
    this.weaponRig.root.visible = false;

    this.scene.add(this.targetGroup);
    this.sphereGeo = new THREE.SphereGeometry(1, 28, 28);
    this.sphereMat = new THREE.MeshStandardMaterial({
      color: 0xff6b00,
      emissive: 0x9a3412,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.08,
    });

    this.spiderLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 2.25, -9.2),
      new THREE.Vector3(0, 2.25, -9.2),
    ]);
    this.spiderLine = new THREE.Line(
      this.spiderLineGeo,
      new THREE.LineBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.45,
      }),
    );
    this.spiderLine.visible = false;
    this.scene.add(this.spiderLine);

    this.particleGeo = new THREE.IcosahedronGeometry(0.042, 0);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xff7a1a,
      transparent: true,
      opacity: 0.95,
    });

    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(this.particleGeo, this.particleMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push({
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
      });
    }

    this.impactRingGeo = new THREE.RingGeometry(0.015, 0.042, 16);
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.syncHud(true);
    this.startLoop();
  }

  // =========================================================================
  // PUBLIC CONTROLS FOR REACT SHELL
  // =========================================================================
  public enterSession(
    levelNumber: number,
    sessionIndex: number,
    options?: SessionLaunchOptions,
  ): void {
    const levelCfg = LEVELS.find((l) => l.level === levelNumber) ?? LEVELS[0];
    const sessionCfg = levelCfg.sessions[sessionIndex] ?? levelCfg.sessions[0];

    const speedMult = options
      ? levelCfg.speedMultiplier * SPEED_PRESET_MULTIPLIER[options.speedPreset]
      : levelCfg.speedMultiplier;

    this.activeLevel = levelCfg.level;
    this.activeSessionIndex = sessionCfg.index;
    this.activeMode = sessionCfg.mode;
    this.activeSessionName = sessionCfg.name;
    this.activeDuration =
      options?.durationOverride ?? sessionCfg.durationSeconds;
    this.activeRadius = levelCfg.sphereRadius;
    this.activeSpeedMult = speedMult;
    this.activeReactionLifetime =
      options?.reactionLifetimeOverride ?? levelCfg.reactionLifetimeSeconds;
    this.activeReactionCount = levelCfg.reactionConcurrent;
    this.activeTrajectory = options?.trajectory ?? 'random';
    this.isCustomSession = isCustomPracticeSession(sessionCfg.mode, options);

    this.phase = 'ready';
    this.resetMetricsForSession();

    this.playerPos.copy(STATIONARY_SPAWN);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0.04;
    this.camRecoilPitch = 0;
    this.camShake = 0;
    this.heldKeys.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
    this.weaponRig.root.visible = this.showWeapon;

    this.clearTargets();
    this.spiderNextCenter = true;

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.syncHud(true);
  }

  public beginSession(): void {
    this.phase = 'playing';
    this.resetMetricsForSession();

    this.playerPos.copy(STATIONARY_SPAWN);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0.04;
    this.weaponRig.root.visible = this.showWeapon;

    this.clearTargets();
    this.spiderNextCenter = true;
    this.spawnInitialTargetsForMode();

    this.sound.playTerminalStart();
    this.requestPointerLockSafe();
    this.syncHud(true);
  }

  public startSession(
    levelNumber: number,
    sessionIndex: number,
    options?: SessionLaunchOptions,
  ): void {
    this.enterSession(levelNumber, sessionIndex, options);
    this.beginSession();
  }

  private resetMetricsForSession(): void {
    this.timeRemaining = this.activeDuration;
    this.score = 0;
    this.hits = 0;
    this.shots = 0;
    this.misses = 0;
    this.headshots = 0;
    this.bodyHits = 0;
    this.expiredTargets = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.reloadsCount = 0;
    this.reactionTimesMs = [];
    this.lastHitZone = null;
    this.lastHitTick = 0;
    this.trackingOnTime = 0;
    this.trackingElapsed = 0;
    this.trackingScoreAccum = 0;
    this.isTrackingOnTarget = false;
    this.trackingTickCooldown = 0;
    this.sessionTimeline = [];
    this.lastRecordedSecond = 0;
    this.secHits = 0;
    this.secShots = 0;
    this.secMisses = 0;
    this.secExpired = 0;
    this.secReactionTimesMs = [];
    this.secTrackingOnTime = 0;
    this.secTrackingElapsed = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.ammoByWeapon = {
      pistol: WEAPONS.pistol.magSize,
      revolver: WEAPONS.revolver.magSize,
      smg: WEAPONS.smg.magSize,
    };
    const colorSpec = getTargetColorSpec(this.targetColor);
    this.sphereMat.color.setHex(colorSpec.colorNum);
    this.sphereMat.emissive.setHex(colorSpec.emissiveNum);
    this.sphereMat.emissiveIntensity = 0.25;
  }

  public returnToMenu(): void {
    this.phase = 'title';
    this.clearTargets();
    this.spiderLine.visible = false;
    this.weaponRig.root.visible = false;
    this.heldKeys.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.syncHud(true);
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.requestPointerLockSafe();
      this.syncHud(true);
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.heldKeys.clear();
      this.leftMouseHeld = false;
      this.rightMouseHeld = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.syncHud(true);
    }
  }

  public selectWeapon(id: WeaponId): void {
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.weaponRig.setWeapon(id);
    this.sound.playWeaponSwitch();
    this.syncHud(true);
  }

  public startReload(): void {
    if (this.isTrackingMode()) return;
    const spec = WEAPONS[this.weaponId];
    if (this.isReloading) return;
    if (this.ammoByWeapon[this.weaponId] >= spec.magSize) return;

    this.isReloading = true;
    this.reloadTimer = 0;
    this.rightMouseHeld = false;
    this.weaponRig.triggerReload(this.weaponId);
    this.sound.playReload(this.weaponId);
    this.syncHud(true);
  }

  public setSensitivity(sens: number): void {
    this.sensitivity = sens;
  }

  public setAdsMultiplier(mult: number): void {
    this.adsMultiplier = THREE.MathUtils.clamp(mult, 0.2, 2.5);
  }

  public setBaseFov(fov: number): void {
    this.baseFov = THREE.MathUtils.clamp(fov, 55, 110);
    if (!this.rightMouseHeld) {
      this.currentFov = this.baseFov;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setVolume(vol: number): void {
    this.sound.setVolume(vol);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setMapTheme(theme: MapThemeId): void {
    if (this.mapTheme === theme) return;
    this.mapTheme = theme;
    const atmo = this.roomBuild.applyTheme(theme);
    this.scene.background = new THREE.Color(atmo.bgHex);
    this.scene.fog = new THREE.Fog(atmo.bgHex, 14, 34);
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);
    this.hemiLight.intensity = atmo.hemiIntensity;
    this.keyLight.intensity = atmo.keyIntensity;
    this.rimLight.intensity = atmo.rimIntensity;
  }

  public setTargetColor(colorId: TargetColorId): void {
    if (this.targetColor === colorId) return;
    this.targetColor = colorId;
    const spec = getTargetColorSpec(colorId);
    this.sphereMat.color.setHex(spec.colorNum);
    this.sphereMat.emissive.setHex(spec.emissiveNum);
    this.silhouetteTargets.forEach((s) => s.rig.setTargetColor(colorId));
    this.walkingPerson?.rig.setTargetColor(colorId);
  }

  public setShowWeapon(show: boolean): void {
    this.showWeapon = show;
    if (this.phase === 'ready' || this.phase === 'playing') {
      this.weaponRig.root.visible = show;
    }
  }

  public requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (document.pointerLockElement !== el && el.requestPointerLock) {
        let res: Promise<void> | undefined;
        try {
          res = el.requestPointerLock({
            unadjustedMovement: true,
          }) as unknown as Promise<void> | undefined;
        } catch {
          res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        }
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            try {
              const fallback =
                el.requestPointerLock() as unknown as Promise<void> | undefined;
              if (fallback && typeof fallback.catch === 'function') {
                fallback.catch(() => {
                  this.pointerLockBlocked = true;
                });
              }
            } catch {
              this.pointerLockBlocked = true;
            }
          });
        }
      }
    } catch {
      this.pointerLockBlocked = true;
    }
  }

  private isPlayerMovementAllowed(): boolean {
    // All current range drills evaluate aim from a calibrated firing line.
    return false;
  }

  private isTrackingMode(): boolean {
    return (
      this.activeMode === 'tracking' || this.activeMode === 'person_tracking'
    );
  }

  // =========================================================================
  // EVENT LISTENERS
  // =========================================================================
  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.heldKeys.add(e.code);

    if (e.code === 'Digit1') this.selectWeapon('pistol');
    else if (e.code === 'Digit2') this.selectWeapon('revolver');
    else if (e.code === 'Digit3') this.selectWeapon('smg');
    else if (e.code === 'KeyR' && this.phase === 'playing') {
      this.startReload();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;

    if (this.isPointerLocked || (e.buttons & 2) === 2) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      let effSens = this.sensitivity;
      if (this.rightMouseHeld && !this.isReloading) {
        const fovRatio =
          Math.tan(THREE.MathUtils.degToRad(this.currentFov * 0.5)) /
          Math.tan(THREE.MathUtils.degToRad(this.baseFov * 0.5));
        effSens *= this.adsMultiplier * fovRatio;
      }
      this.yaw -= dx * effSens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * effSens,
        -1.35,
        1.35,
      );
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;

    if (e.button === 0) {
      if (!this.isPointerLocked && !this.pointerLockBlocked) {
        this.requestPointerLockSafe();
      }
      this.leftMouseHeld = true;
      this.leftMouseJustPressed = true;
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      this.rightMouseHeld = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.leftMouseHeld = false;
    else if (e.button === 2) this.rightMouseHeld = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const order: WeaponId[] = ['pistol', 'revolver', 'smg'];
    const idx = order.indexOf(this.weaponId);
    const nextIdx =
      e.deltaY > 0
        ? (idx + 1) % order.length
        : (idx - 1 + order.length) % order.length;
    this.selectWeapon(order[nextIdx]);
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.isPointerLocked = locked;
    if (!locked && this.phase === 'playing') {
      this.pauseGame();
    } else {
      this.syncHud(true);
    }
  };

  private onPointerLockError = (): void => {
    this.pointerLockBlocked = true;
  };

  private onWebglContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.phase === 'playing') {
      this.pauseGame();
    }
    this.callbacks.onWebglContextLost?.(true);
  };

  private onWebglContextRestored = (): void => {
    this.callbacks.onWebglContextLost?.(false);
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    canvas.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onWebglContextLost);
    canvas.addEventListener('webglcontextrestored', this.onWebglContextRestored);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    canvas.removeEventListener('mousemove', this.onMouseMove);
    canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onWebglContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onWebglContextRestored);
  }

  // =========================================================================
  // TARGET MANAGEMENT ACROSS ALL 7 MODES
  // =========================================================================
  private clearTargets(): void {
    for (const t of this.sphereTargets) {
      this.targetGroup.remove(t.mesh);
    }
    this.sphereTargets = [];

    for (const s of this.silhouetteTargets) {
      this.targetGroup.remove(s.rig.group);
      s.rig.dispose();
    }
    this.silhouetteTargets = [];

    if (this.walkingPerson) {
      this.targetGroup.remove(this.walkingPerson.rig.group);
      this.walkingPerson.rig.dispose();
      this.walkingPerson = null;
    }

    this.spiderLine.visible = false;
  }

  private spawnInitialTargetsForMode(): void {
    if (this.activeMode === 'static') {
      for (let i = 0; i < 4; i++) this.spawnSphereTarget();
    } else if (this.activeMode === 'reaction') {
      for (let i = 0; i < this.activeReactionCount; i++) {
        this.spawnSphereTarget();
      }
    } else if (this.activeMode === 'headshot') {
      for (let i = 0; i < 3; i++) {
        this.spawnSilhouetteTarget();
      }
    } else if (this.activeMode === 'person_tracking') {
      this.spawnWalkingPerson();
    } else {
      this.spawnSphereTarget();
    }
  }

  private spawnSphereTarget(): void {
    const r = this.activeRadius;
    const speedMult = this.activeSpeedMult;

    let baseX = 0;
    let baseY = 2.25;
    let baseZ = -9.2;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let ampX = 0;
    let ampY = 0;
    let moveSpeed = 0;
    let isCenterSpider = false;
    let expiresAt: number | null = null;

    if (this.activeMode === 'static' || this.activeMode === 'reaction') {
      for (let attempt = 0; attempt < 28; attempt++) {
        baseX = THREE.MathUtils.randFloat(-5.1, 5.1);
        baseY = THREE.MathUtils.randFloat(1.15, 3.75);
        baseZ = THREE.MathUtils.randFloat(-13.8, -6.4);
        const tooClose = this.sphereTargets.some(
          (t) =>
            Math.hypot(t.baseX - baseX, t.baseY - baseY, t.baseZ - baseZ) <
            Math.max(1.2, r * 3.8),
        );
        if (!tooClose) break;
      }
      if (this.activeMode === 'reaction') {
        expiresAt = performance.now() + this.activeReactionLifetime * 1000;
      }
      this.spiderLine.visible = false;
    } else if (this.activeMode === 'spider') {
      if (this.spiderNextCenter) {
        baseX = 0;
        baseY = 2.25;
        baseZ = -9.4;
        isCenterSpider = true;
        this.spiderLine.visible = false;
      } else {
        const angle = Math.random() * Math.PI * 2;
        const dist = THREE.MathUtils.randFloat(2.1, 4.3);
        baseX = THREE.MathUtils.clamp(Math.cos(angle) * dist, -5.2, 5.2);
        baseY = THREE.MathUtils.clamp(2.25 + Math.sin(angle) * dist * 0.52, 0.9, 4.15);
        baseZ = THREE.MathUtils.randFloat(-10.8, -8.2);
        isCenterSpider = false;

        const posAttr = this.spiderLineGeo.getAttribute(
          'position',
        ) as THREE.BufferAttribute;
        posAttr.setXYZ(0, 0, 2.25, -9.4);
        posAttr.setXYZ(1, baseX, baseY, baseZ);
        posAttr.needsUpdate = true;
        this.spiderLine.visible = true;
      }
      this.spiderNextCenter = !this.spiderNextCenter;
    } else if (this.activeMode === 'movement') {
      this.spiderLine.visible = false;
      if (this.activeTrajectory === 'horizontal') {
        baseX = 0;
        baseY = THREE.MathUtils.randFloat(1.45, 3.35);
        baseZ = THREE.MathUtils.randFloat(-11.8, -7.2);
        ampX = THREE.MathUtils.randFloat(3.6, 5.0);
        moveSpeed = 1.65 * speedMult;
      } else if (this.activeTrajectory === 'vertical') {
        baseX = THREE.MathUtils.randFloat(-4.4, 4.4);
        baseY = 2.5;
        baseZ = THREE.MathUtils.randFloat(-11.8, -7.2);
        ampY = 1.5;
        moveSpeed = 1.85 * speedMult;
      } else {
        baseX = THREE.MathUtils.randFloat(-2.5, 2.5);
        baseY = THREE.MathUtils.randFloat(1.6, 3.2);
        baseZ = THREE.MathUtils.randFloat(-11.5, -7.8);
        const speed = 2.8 * speedMult;
        const ang = Math.random() * Math.PI * 2;
        vx = Math.cos(ang) * speed;
        vy = Math.sin(ang) * speed * 0.68;
        vz = (Math.random() - 0.5) * speed * 0.5;
      }
    } else if (this.activeMode === 'tracking') {
      this.spiderLine.visible = false;
      baseX = 0;
      baseY = 2.25;
      baseZ = -9.2;
      const speed = 2.65 * speedMult;
      vx = (Math.random() > 0.5 ? 1 : -1) * speed;
      vy = (Math.random() - 0.5) * speed * 0.65;
      vz = (Math.random() - 0.5) * speed * 0.45;
    }

    const mesh = new THREE.Mesh(this.sphereGeo, this.sphereMat);
    mesh.position.set(baseX, baseY, baseZ);
    mesh.scale.setScalar(0.05);
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = true;
    this.targetGroup.add(mesh);

    this.sphereTargets.push({
      mesh,
      baseX,
      baseY,
      baseZ,
      vx,
      vy,
      vz,
      ampX,
      ampY,
      moveSpeed,
      phaseOffset: Math.random() * Math.PI * 2,
      directionTimer: THREE.MathUtils.randFloat(0.9, 2.1),
      scaleProgress: 0.05,
      spawnedAt: performance.now(),
      expiresAt,
      isCenterSpider,
    });
  }

  private spawnSilhouetteTarget(): void {
    const headRadius = THREE.MathUtils.clamp(this.activeRadius * 0.78, 0.14, 0.28);
    const rig = createSilhouetteTarget(
      headRadius,
      this.isSoftwareGl,
      this.targetColor,
    );

    let x = 0;
    let y = 0.35;
    let z = -9.5;
    for (let attempt = 0; attempt < 25; attempt++) {
      x = THREE.MathUtils.randFloat(-4.8, 4.8);
      y = THREE.MathUtils.randFloat(0.15, 1.35);
      z = THREE.MathUtils.randFloat(-13.2, -6.8);
      const tooClose = this.silhouetteTargets.some(
        (s) => Math.hypot(s.rig.group.position.x - x, s.rig.group.position.z - z) < 1.85,
      );
      if (!tooClose) break;
    }

    rig.group.position.set(x, y, z);
    rig.group.lookAt(this.playerPos.x, y, this.playerPos.z);
    this.targetGroup.add(rig.group);

    this.silhouetteTargets.push({
      rig,
      spawnedAt: performance.now(),
      hp: 3,
      maxHp: 3,
      firstHitRecorded: false,
      bodyFlashTimer: 0,
    });
  }

  private spawnWalkingPerson(): void {
    const rig = createWalkingPersonTarget(
      this.activeRadius,
      this.isSoftwareGl,
      this.targetColor,
    );
    rig.group.position.set(0, 0, -8.5);
    this.targetGroup.add(rig.group);

    const baseSpeed = 1.65 * this.activeSpeedMult;
    const angle = Math.random() * Math.PI * 2;
    this.walkingPerson = {
      rig,
      vx: Math.cos(angle) * baseSpeed,
      vz: Math.sin(angle) * baseSpeed * 0.65,
      speed: baseSpeed,
      state: 'walking',
      stateTimer: THREE.MathUtils.randFloat(1.4, 2.6),
      walkPhase: 0,
      walkBlend: 1,
    };
  }

  private spawnBurst(origin: THREE.Vector3, colorHex = 0xff7a1a): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life <= 0) {
        p.mesh.position.copy(origin);
        p.vel.set(
          (Math.random() - 0.5) * 6.5,
          Math.random() * 4.5 + 1.0,
          (Math.random() - 0.5) * 6.5,
        );
        p.life = 0.42;
        p.maxLife = 0.42;
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        p.mesh.scale.setScalar(1);
        p.mesh.visible = true;
        spawned++;
        if (spawned >= 12) break;
      }
    }
  }

  private spawnWallImpact(point: THREE.Vector3, normal?: THREE.Vector3): void {
    const ring = new THREE.Mesh(this.impactRingGeo, this.impactRingMat.clone());
    ring.position.copy(point);
    if (normal) {
      _tempVec.copy(point).add(normal);
      ring.lookAt(_tempVec);
      ring.position.addScaledVector(normal, 0.012);
    }
    this.scene.add(ring);
    this.impactDecals.push({ mesh: ring, life: 1.6 });
    if (this.impactDecals.length > 24) {
      const oldest = this.impactDecals.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
  }

  // =========================================================================
  // FIRING & HITBOX EVALUATION
  // =========================================================================
  private handleFire(): void {
    if (this.isReloading) return;

    // Continuous tracking modes do not require firing/ammo consumption
    if (this.isTrackingMode()) {
      this.fireCooldownTimer = 0.15;
      return;
    }

    const spec = WEAPONS[this.weaponId];

    if (this.ammoByWeapon[this.weaponId] <= 0) {
      this.fireCooldownTimer = 0.25;
      this.sound.playEmptyClick();
      this.startReload();
      return;
    }

    this.ammoByWeapon[this.weaponId]--;
    this.fireCooldownTimer = spec.cooldown;

    const adsFactor = this.rightMouseHeld ? 0.65 : 1.0;
    this.weaponRig.triggerFire(this.weaponId);
    this.sound.playGunshot(this.weaponId);
    this.camRecoilPitch += spec.cameraKickPitch * adsFactor;
    this.camShake = Math.min(
      0.015,
      this.camShake + spec.cameraKickPitch * 0.45 * adsFactor,
    );
    this.callbacks.onCrosshairBloom(
      (this.weaponId === 'revolver' ? 17 : this.weaponId === 'pistol' ? 10 : 7) *
        adsFactor,
    );

    this.raycaster.setFromCamera(_centerNdc, this.camera);
    this.shots++;
    this.secShots++;

    // 1. Headshot Silhouette Targets (Body cylinder vs Head sphere)
    if (this.activeMode === 'headshot') {
      const silhouetteGroups = this.silhouetteTargets.map((s) => s.rig.group);
      const hitsFound = this.raycaster.intersectObjects(silhouetteGroups, true);

      if (hitsFound.length > 0) {
        const hit = hitsFound[0];
        const hitZone =
          hit.object.userData?.hitZone === 'head' ? 'head' : 'body';

        // Locate parent SilhouetteTargetEntry
        let obj: THREE.Object3D | null = hit.object;
        let idx = -1;
        while (obj) {
          idx = this.silhouetteTargets.findIndex((s) => s.rig.group === obj);
          if (idx !== -1) break;
          obj = obj.parent;
        }

        if (idx !== -1) {
          const entry = this.silhouetteTargets[idx];
          if (!entry.firstHitRecorded) {
            entry.firstHitRecorded = true;
            const reactMs = Math.round(performance.now() - entry.spawnedAt);
            this.reactionTimesMs.push(reactMs);
            this.secReactionTimesMs.push(reactMs);
          }

          this.hits++;
          this.secHits++;
          this.streak++;
          if (this.streak > this.bestStreak) this.bestStreak = this.streak;

          let eliminated = false;
          const burstColor = getTargetColorSpec(this.targetColor).colorNum;
          if (hitZone === 'head') {
            eliminated = true;
            this.headshots++;
            this.score += 300 + Math.min(this.streak - 1, 10) * 30;
            this.lastHitZone = 'head';
            this.lastHitTick++;
            this.spawnBurst(hit.point, 0xfbbf24);
            this.sound.playHeadshotHit(this.streak);
            this.callbacks.onHitConfirm(this.streak, 'head');
          } else {
            entry.hp = Math.max(0, entry.hp - 1);
            eliminated = entry.hp <= 0;
            this.bodyHits++;
            this.score += eliminated
              ? 100 + Math.min(this.streak - 1, 10) * 15
              : 40 + Math.min(this.streak - 1, 10) * 5;
            this.lastHitZone = 'body';
            this.lastHitTick++;
            this.spawnBurst(hit.point, burstColor);
            this.sound.playBodyHit(this.streak);
            this.callbacks.onHitConfirm(this.streak, 'body');
            if (!eliminated) {
              entry.rig.setHealth(entry.hp, entry.maxHp);
              entry.bodyFlashTimer = 0.14;
              entry.rig.setBodyFlash(0.75);
            }
          }

          if (eliminated) {
            this.targetGroup.remove(entry.rig.group);
            entry.rig.dispose();
            this.silhouetteTargets.splice(idx, 1);
            this.spawnSilhouetteTarget();
          }
          this.syncHud(true);

          if (this.ammoByWeapon[this.weaponId] === 0) {
            this.startReload();
          }
          return;
        }
      }
    } else {
      // 2. Sphere Targets (Static / Spider / Reaction / Movement)
      const sphereMeshes = this.sphereTargets.map((t) => t.mesh);
      const hitSpheres = this.raycaster.intersectObjects(sphereMeshes, false);

      if (hitSpheres.length > 0) {
        const hitMesh = hitSpheres[0].object as THREE.Mesh;
        const idx = this.sphereTargets.findIndex((t) => t.mesh === hitMesh);
        if (idx !== -1) {
          const target = this.sphereTargets[idx];
          const reactMs = Math.round(performance.now() - target.spawnedAt);
          this.reactionTimesMs.push(reactMs);
          this.secReactionTimesMs.push(reactMs);

          this.hits++;
          this.secHits++;
          this.streak++;
          if (this.streak > this.bestStreak) this.bestStreak = this.streak;
          this.score += 100 + Math.min(this.streak - 1, 10) * 15;

          this.spawnBurst(
            hitMesh.position,
            getTargetColorSpec(this.targetColor).colorNum,
          );
          this.sound.playTargetHit(this.streak);
          this.callbacks.onHitConfirm(this.streak);

          this.targetGroup.remove(hitMesh);
          this.sphereTargets.splice(idx, 1);
          this.spawnSphereTarget();
          this.syncHud(true);

          if (this.ammoByWeapon[this.weaponId] === 0) {
            this.startReload();
          }
          return;
        }
      }
    }

    // 3. Missed shot
    this.misses++;
    this.secMisses++;
    this.streak = 0;
    this.sound.playMiss();

    if (this.activeMode === 'spider') {
      const currentTarget = this.sphereTargets[0];
      if (currentTarget && !currentTarget.isCenterSpider) {
        this.clearTargets();
        this.spiderNextCenter = true;
        this.spawnSphereTarget();
      }
    }

    const roomHits = this.raycaster.intersectObjects(
      this.roomBuild.group.children,
      true,
    );
    if (roomHits.length > 0) {
      const h = roomHits[0];
      const worldNormal = h.face
        ? h.face.normal.clone().transformDirection(h.object.matrixWorld)
        : undefined;
      this.spawnWallImpact(h.point, worldNormal);
    }

    this.syncHud(true);
    if (this.ammoByWeapon[this.weaponId] === 0) {
      this.startReload();
    }
  }

  private recordSecondBucket(second: number): void {
    const isTracking = this.isTrackingMode();
    let intervalAccuracy: number | null = null;
    let cumulativeAccuracy: number | null = null;

    if (isTracking) {
      intervalAccuracy =
        this.secTrackingElapsed > 0.02
          ? Math.round(
              Math.min(100, (this.secTrackingOnTime / this.secTrackingElapsed) * 100) * 10,
            ) / 10
          : null;
      cumulativeAccuracy =
        this.trackingElapsed > 0.05
          ? Math.round(this.getTrackingPercent() * 10) / 10
          : null;
    } else {
      const secAttempts =
        this.activeMode === 'reaction'
          ? this.secShots + this.secExpired
          : this.secShots;
      intervalAccuracy =
        secAttempts > 0
          ? Math.round(Math.min(100, (this.secHits / secAttempts) * 100) * 10) / 10
          : null;
      const totalAttempts =
        this.activeMode === 'reaction'
          ? this.shots + this.expiredTargets
          : this.shots;
      cumulativeAccuracy =
        totalAttempts > 0 ? Math.round(this.getAccuracy() * 10) / 10 : null;
    }

    const secReactionMs =
      this.secReactionTimesMs.length > 0
        ? Math.round(
            this.secReactionTimesMs.reduce((a, b) => a + b, 0) /
              this.secReactionTimesMs.length,
          )
        : null;
    const cumReactionMs =
      this.reactionTimesMs.length > 0 ? this.getAvgReactionMs() : null;

    this.sessionTimeline.push({
      second,
      label: `${second}s`,
      accuracy: cumulativeAccuracy,
      intervalAccuracy,
      reactionMs: secReactionMs,
      cumulativeReactionMs: cumReactionMs,
      hits: this.secHits,
      misses: this.secMisses,
    });

    this.secHits = 0;
    this.secShots = 0;
    this.secMisses = 0;
    this.secExpired = 0;
    this.secReactionTimesMs = [];
    this.secTrackingOnTime = 0;
    this.secTrackingElapsed = 0;
  }

  private advanceTimelineBuckets(forceFinal = false): void {
    const elapsed = Math.max(0, this.activeDuration - this.timeRemaining);
    const targetSec = forceFinal
      ? Math.max(this.lastRecordedSecond, Math.ceil(this.activeDuration))
      : Math.min(Math.floor(elapsed), Math.ceil(this.activeDuration));

    while (this.lastRecordedSecond < targetSec) {
      this.lastRecordedSecond += 1;
      this.recordSecondBucket(this.lastRecordedSecond);
    }
  }

  private finishSession(): void {
    this.advanceTimelineBuckets(true);
    this.phase = 'results';
    this.timeRemaining = 0;
    this.isReloading = false;
    this.isTrackingOnTarget = false;
    this.rightMouseHeld = false;
    this.leftMouseHeld = false;
    this.clearTargets();
    this.sound.playTestFinish();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.syncHud(true);
  }

  private getAccuracy(): number {
    if (this.activeMode === 'reaction') {
      const totalAttempts = this.shots + this.expiredTargets;
      if (totalAttempts === 0) return 0;
      return (this.hits / totalAttempts) * 100;
    }
    if (this.shots === 0) return 0;
    return (this.hits / this.shots) * 100;
  }

  private getAvgReactionMs(): number {
    if (this.reactionTimesMs.length === 0) return 0;
    const sum = this.reactionTimesMs.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.reactionTimesMs.length);
  }

  private getMinReactionMs(): number {
    if (this.reactionTimesMs.length === 0) return 0;
    return Math.min(...this.reactionTimesMs);
  }

  private getMaxReactionMs(): number {
    if (this.reactionTimesMs.length === 0) return 0;
    return Math.max(...this.reactionTimesMs);
  }

  private getHitsPerMinute(): number {
    const elapsed = Math.max(0.5, this.activeDuration - this.timeRemaining);
    if (this.hits === 0) return 0;
    return Math.round((this.hits / elapsed) * 60);
  }

  private getTrackingPercent(): number {
    if (this.trackingElapsed <= 0.05) return 0;
    return Math.min(100, (this.trackingOnTime / this.trackingElapsed) * 100);
  }

  private syncHud(force = false): void {
    const now = performance.now();
    const minInterval = this.isReloading || this.isTrackingMode() ? 32 : 80;
    if (!force && now - this.lastHudSync < minInterval) return;
    this.lastHudSync = now;
    const spec = WEAPONS[this.weaponId];
    const reloadProg = this.isReloading
      ? Math.min(1, this.reloadTimer / spec.reloadDuration)
      : 0;

    this.callbacks.onStatsChange({
      phase: this.phase,
      level: this.activeLevel,
      sessionIndex: this.activeSessionIndex,
      sessionMode: this.activeMode,
      sessionName: this.activeSessionName,
      isCustomSession: this.isCustomSession,
      weaponId: this.weaponId,
      ammoInMag: this.ammoByWeapon[this.weaponId],
      magSize: spec.magSize,
      isReloading: this.isReloading,
      reloadProgress: reloadProg,
      reloadsCount: this.reloadsCount,
      timeRemaining: this.timeRemaining,
      duration: this.activeDuration,
      score: this.score,
      hits: this.hits,
      shots: this.shots,
      misses: this.misses,
      headshots: this.headshots,
      bodyHits: this.bodyHits,
      expiredTargets: this.expiredTargets,
      streak: this.streak,
      bestStreak: this.bestStreak,
      accuracy: this.getAccuracy(),
      avgReactionMs: this.getAvgReactionMs(),
      minReactionMs: this.getMinReactionMs(),
      maxReactionMs: this.getMaxReactionMs(),
      hitsPerMinute: this.getHitsPerMinute(),
      trackingPercent: this.getTrackingPercent(),
      isTrackingOnTarget: this.isTrackingOnTarget,
      lastHitZone: this.lastHitZone,
      lastHitTick: this.lastHitTick,
      isPointerLocked: this.isPointerLocked,
      timeline: this.phase === 'results' ? [...this.sessionTimeline] : [],
    });
  }

  // =========================================================================
  // MAIN SIMULATION LOOP
  // =========================================================================
  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      this.updateSimulation(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number, elapsed: number): void {
    if (this.phase === 'title') {
      this.camera.position.set(
        Math.sin(elapsed * 0.2) * 1.6,
        1.85 + Math.sin(elapsed * 0.35) * 0.06,
        3.1 + Math.cos(elapsed * 0.2) * 0.45,
      );
      this.camera.lookAt(0, 1.5, -8.5);
      return;
    }

    if (this.phase === 'ready') {
      this.camera.position.copy(this.playerPos);
      _tempEuler.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_tempEuler);
      this.weaponRig.update(dt, 0, 0, 0, elapsed, false, 0, false);
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'results') {
      this.weaponRig.update(dt, 0, 0, 0, elapsed, false, 0, false);
      this.updateParticles(dt);
      return;
    }

    // 1. Movement (locked on stationary range drills to preserve calibrated FOV/size)
    if (this.isPlayerMovementAllowed()) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      _right.crossVectors(_forward, _up).normalize();
      _moveDir.set(0, 0, 0);

      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) _moveDir.add(_forward);
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) _moveDir.sub(_forward);
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) _moveDir.add(_right);
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) _moveDir.sub(_right);

      if (_moveDir.lengthSq() > 0) _moveDir.normalize();

      const maxSpeed = this.rightMouseHeld ? 3.1 : 4.6;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _moveDir.x * maxSpeed, 14, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _moveDir.z * maxSpeed, 14, dt);

      this.playerPos.x = THREE.MathUtils.clamp(
        this.playerPos.x + this.playerVel.x * dt,
        ROOM_BOUNDS.minX,
        ROOM_BOUNDS.maxX,
      );
      this.playerPos.z = THREE.MathUtils.clamp(
        this.playerPos.z + this.playerVel.z * dt,
        ROOM_BOUNDS.minZ,
        ROOM_BOUNDS.maxZ,
      );
    } else {
      this.playerVel.set(0, 0, 0);
      this.playerPos.copy(STATIONARY_SPAWN);
    }

    // 2. Reload Timer
    const weaponSpec = WEAPONS[this.weaponId];
    if (this.isReloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= weaponSpec.reloadDuration) {
        this.isReloading = false;
        this.reloadTimer = 0;
        this.ammoByWeapon[this.weaponId] = weaponSpec.magSize;
        this.reloadsCount++;
        this.syncHud(true);
      }
    }

    // 3. Camera Recoil, Shake & ADS FOV
    const targetFov =
      this.rightMouseHeld && !this.isReloading
        ? Math.max(46, this.baseFov - 14)
        : this.baseFov;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camRecoilPitch = THREE.MathUtils.damp(
      this.camRecoilPitch,
      0,
      weaponSpec.recoverySpeed * 0.9,
      dt,
    );
    this.camShake = THREE.MathUtils.damp(this.camShake, 0, 22, dt);

    const shakeX = (Math.random() - 0.5) * this.camShake;
    const shakeY = (Math.random() - 0.5) * this.camShake;

    this.camera.position.copy(this.playerPos);
    _tempEuler.set(
      THREE.MathUtils.clamp(this.pitch + this.camRecoilPitch + shakeY, -1.4, 1.4),
      this.yaw + shakeX,
      0,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_tempEuler);

    // 4. Weapon Rig Update
    const moveSpeedRatio = Math.min(
      1,
      Math.hypot(this.playerVel.x, this.playerVel.z) / 4.6,
    );
    const reloadProgress = this.isReloading
      ? Math.min(1, this.reloadTimer / weaponSpec.reloadDuration)
      : 0;

    this.weaponRig.update(
      dt,
      moveSpeedRatio,
      this.lookDeltaX,
      this.lookDeltaY,
      elapsed,
      this.rightMouseHeld,
      reloadProgress,
      this.isReloading,
    );
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    // 5. Firing
    if (this.fireCooldownTimer > 0) {
      this.fireCooldownTimer = Math.max(0, this.fireCooldownTimer - dt);
    }

    const wantsFire =
      weaponSpec.fireMode === 'AUTO'
        ? this.leftMouseHeld
        : this.leftMouseJustPressed;

    if (wantsFire && this.fireCooldownTimer <= 0) {
      this.handleFire();
    }
    this.leftMouseJustPressed = false;

    // 6. Countdown & Mode-Specific Target Simulation
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    const nowMs = performance.now();

    this.updateSphereTargets(dt, elapsed, nowMs);
    this.updateSilhouetteFlash(dt);
    this.updateWalkingPerson(dt);
    this.updateTrackingEvaluation(dt);

    if (this.timeRemaining <= 0) {
      this.finishSession();
    } else {
      this.advanceTimelineBuckets(false);
      this.syncHud(false);
    }

    this.updateParticles(dt);
  }

  private updateSilhouetteFlash(dt: number): void {
    for (const s of this.silhouetteTargets) {
      if (s.bodyFlashTimer > 0) {
        s.bodyFlashTimer = Math.max(0, s.bodyFlashTimer - dt);
        s.rig.setBodyFlash((s.bodyFlashTimer / 0.14) * 0.75);
      }
    }
  }

  private updateSphereTargets(dt: number, elapsed: number, nowMs: number): void {
    for (let i = this.sphereTargets.length - 1; i >= 0; i--) {
      const t = this.sphereTargets[i];

      // Reaction mode expiration check
      if (this.activeMode === 'reaction' && t.expiresAt !== null) {
        const msLeft = t.expiresAt - nowMs;
        if (msLeft <= 0) {
          this.targetGroup.remove(t.mesh);
          this.sphereTargets.splice(i, 1);
          this.expiredTargets++;
          this.secExpired++;
          this.misses++;
          this.secMisses++;
          this.streak = 0;
          this.sound.playTargetExpire();
          this.spawnSphereTarget();
          continue;
        }
        const urgencyScale = msLeft < 280 ? Math.max(0.25, msLeft / 280) : 1;
        t.scaleProgress = THREE.MathUtils.damp(
          t.scaleProgress,
          this.activeRadius * urgencyScale,
          18,
          dt,
        );
      } else {
        t.scaleProgress = THREE.MathUtils.damp(
          t.scaleProgress,
          this.activeRadius,
          16,
          dt,
        );
      }
      t.mesh.scale.setScalar(t.scaleProgress);

      const ageSec = (nowMs - t.spawnedAt) / 1000;
      if (this.activeMode === 'movement') {
        if (this.activeTrajectory === 'horizontal') {
          t.mesh.position.x =
            t.baseX + Math.sin(ageSec * t.moveSpeed + t.phaseOffset) * t.ampX;
          t.mesh.position.y = t.baseY;
        } else if (this.activeTrajectory === 'vertical') {
          t.mesh.position.x = t.baseX;
          t.mesh.position.y =
            t.baseY + Math.sin(ageSec * t.moveSpeed + t.phaseOffset) * t.ampY;
        } else {
          this.advanceRandomMovingSphere(t, dt, 2.8 * this.activeSpeedMult);
        }
      } else if (this.activeMode === 'tracking') {
        this.advanceRandomMovingSphere(t, dt, 2.65 * this.activeSpeedMult);
      } else if (this.activeMode === 'static') {
        t.mesh.position.y =
          t.baseY + Math.sin(elapsed * 2.2 + t.phaseOffset) * 0.045;
      }
    }
  }

  private advanceRandomMovingSphere(
    t: SphereTarget,
    dt: number,
    baseSpeed: number,
  ): void {
    t.directionTimer -= dt;
    if (t.directionTimer <= 0) {
      const ang = Math.random() * Math.PI * 2;
      const spd = baseSpeed * THREE.MathUtils.randFloat(0.85, 1.2);
      t.vx = Math.cos(ang) * spd;
      t.vy = Math.sin(ang) * spd * 0.65;
      t.vz = (Math.random() - 0.5) * spd * 0.45;
      t.directionTimer = THREE.MathUtils.randFloat(0.85, 2.0) / Math.max(0.8, this.activeSpeedMult * 0.7);
    }

    t.mesh.position.x += t.vx * dt;
    t.mesh.position.y += t.vy * dt;
    t.mesh.position.z += t.vz * dt;

    if (t.mesh.position.x > 5.0) {
      t.mesh.position.x = 5.0;
      t.vx = -Math.abs(t.vx);
    } else if (t.mesh.position.x < -5.0) {
      t.mesh.position.x = -5.0;
      t.vx = Math.abs(t.vx);
    }

    if (t.mesh.position.y > 3.75) {
      t.mesh.position.y = 3.75;
      t.vy = -Math.abs(t.vy);
    } else if (t.mesh.position.y < 1.15) {
      t.mesh.position.y = 1.15;
      t.vy = Math.abs(t.vy);
    }

    if (t.mesh.position.z > -6.5) {
      t.mesh.position.z = -6.5;
      t.vz = -Math.abs(t.vz);
    } else if (t.mesh.position.z < -12.6) {
      t.mesh.position.z = -12.6;
      t.vz = Math.abs(t.vz);
    }
  }

  private updateWalkingPerson(dt: number): void {
    if (this.activeMode !== 'person_tracking' || !this.walkingPerson) return;

    const p = this.walkingPerson;
    p.stateTimer -= dt;

    if (p.state === 'walking') {
      p.rig.group.position.x += p.vx * dt;
      p.rig.group.position.z += p.vz * dt;

      // Gallery floor boundaries
      if (p.rig.group.position.x > 5.0) {
        p.rig.group.position.x = 5.0;
        p.vx = -Math.abs(p.vx);
      } else if (p.rig.group.position.x < -5.0) {
        p.rig.group.position.x = -5.0;
        p.vx = Math.abs(p.vx);
      }

      if (p.rig.group.position.z > -5.6) {
        p.rig.group.position.z = -5.6;
        p.vz = -Math.abs(p.vz);
      } else if (p.rig.group.position.z < -12.2) {
        p.rig.group.position.z = -12.2;
        p.vz = Math.abs(p.vz);
      }

      // Face direction of travel smoothly
      const targetYaw = Math.atan2(p.vx, p.vz);
      let diff = targetYaw - p.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.rig.group.rotation.y += diff * Math.min(1, dt * 8);

      p.walkPhase += dt * Math.hypot(p.vx, p.vz) * 4.4;
      p.walkBlend = THREE.MathUtils.damp(p.walkBlend, 1, 10, dt);
      p.rig.animateWalk(p.walkPhase, p.walkBlend, dt);

      if (p.stateTimer <= 0) {
        if (Math.random() < 0.42) {
          p.state = 'paused';
          p.stateTimer = THREE.MathUtils.randFloat(0.45, 1.05);
        } else {
          const ang = Math.random() * Math.PI * 2;
          const spd = p.speed * THREE.MathUtils.randFloat(0.85, 1.25);
          p.vx = Math.cos(ang) * spd;
          p.vz = Math.sin(ang) * spd * 0.65;
          p.stateTimer =
            THREE.MathUtils.randFloat(1.1, 2.3) /
            Math.max(0.8, this.activeSpeedMult * 0.75);
        }
      }
    } else {
      // Paused standing state
      p.walkBlend = THREE.MathUtils.damp(p.walkBlend, 0, 12, dt);
      p.rig.animateWalk(p.walkPhase, p.walkBlend, dt);

      if (p.stateTimer <= 0) {
        p.state = 'walking';
        const ang = Math.random() * Math.PI * 2;
        const spd = p.speed * THREE.MathUtils.randFloat(0.9, 1.25);
        p.vx = Math.cos(ang) * spd;
        p.vz = Math.sin(ang) * spd * 0.65;
        p.stateTimer =
          THREE.MathUtils.randFloat(1.2, 2.4) /
          Math.max(0.8, this.activeSpeedMult * 0.75);
      }
    }
  }

  private updateTrackingEvaluation(dt: number): void {
    if (!this.isTrackingMode()) {
      this.isTrackingOnTarget = false;
      return;
    }

    this.trackingElapsed += dt;
    this.secTrackingElapsed += dt;
    this.raycaster.setFromCamera(_centerNdc, this.camera);

    let onTarget = false;
    const colorSpec = getTargetColorSpec(this.targetColor);
    if (this.activeMode === 'tracking') {
      const meshes = this.sphereTargets.map((t) => t.mesh);
      const hits = this.raycaster.intersectObjects(meshes, false);
      onTarget = hits.length > 0;
      this.sphereMat.color.setHex(
        onTarget ? colorSpec.activeHexNum : colorSpec.colorNum,
      );
      this.sphereMat.emissive.setHex(
        onTarget ? colorSpec.activeEmissiveNum : colorSpec.emissiveNum,
      );
      this.sphereMat.emissiveIntensity = onTarget ? 0.88 : 0.25;
    } else if (this.activeMode === 'person_tracking' && this.walkingPerson) {
      const hits = this.raycaster.intersectObject(
        this.walkingPerson.rig.group,
        true,
      );
      onTarget =
        hits.length > 0 && hits[0].object.userData?.hitZone === 'head';
      this.walkingPerson.rig.setHeadHighlight(onTarget);
    }

    this.isTrackingOnTarget = onTarget;

    if (onTarget) {
      this.trackingOnTime += dt;
      this.secTrackingOnTime += dt;
      const ptsPerSec =
        (this.activeMode === 'person_tracking' ? 200 : 150) *
        this.activeSpeedMult;
      this.trackingScoreAccum += dt * ptsPerSec;
      if (this.trackingScoreAccum >= 1) {
        const add = Math.floor(this.trackingScoreAccum);
        this.score += add;
        this.trackingScoreAccum -= add;
      }

      this.trackingTickCooldown -= dt;
      if (this.trackingTickCooldown <= 0) {
        this.sound.playTrackingTick();
        this.trackingTickCooldown = 0.18;
      }
    } else {
      this.trackingTickCooldown = 0;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particlePool) {
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 12 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const ratio = Math.max(0, p.life / p.maxLife);
        p.mesh.scale.setScalar(ratio);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
        if (p.life <= 0) p.mesh.visible = false;
      }
    }

    for (let i = this.impactDecals.length - 1; i >= 0; i--) {
      const d = this.impactDecals[i];
      d.life -= dt;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        (d.life / 1.6) * 0.85,
      );
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.impactDecals.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();

    this.clearTargets();
    this.roomBuild.dispose();
    this.weaponRig.dispose();

    this.sphereGeo.dispose();
    this.sphereMat.dispose();
    this.spiderLineGeo.dispose();
    (this.spiderLine.material as THREE.Material).dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.impactRingGeo.dispose();
    this.impactRingMat.dispose();
    this.particlePool.forEach((p) => (p.mesh.material as THREE.Material).dispose());
    this.impactDecals.forEach((d) => (d.mesh.material as THREE.Material).dispose());

    if (this.scene.environment) this.scene.environment.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
