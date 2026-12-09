import * as THREE from "three";
import type {
  BotDifficulty,
  DominationZoneState,
  LoadoutConfig,
  PlayerSettingsConfig,
} from "@/db/schema";
import { GUN_GAME_LADDER, WEAPONS, type WeaponSpec } from "./catalog";
import {
  MAPS,
  raycastMapBlocks,
  type AudioSurfaceType,
  type InteractiveStation,
  type MapBlock,
  type MapSpec,
  type PracticeTargetSpec,
} from "./maps";
import {
  animateOperatorCharacter,
  animatePracticeTarget3D,
  buildFirstPersonViewModel,
  buildOperatorCharacter3D,
  buildPracticeTarget3D,
  buildWeaponModel3D,
  getMapBlockMaterial,
  type FirstPersonRig,
  type OperatorRig3D,
  type PracticeTargetRig3D,
} from "./models3d";
import { soundEngine } from "./audio";
import { SquadVoiceManager, type VoicePeerState } from "./voiceChat";

export interface SyncedPlayerDTO {
  id: number;
  playerId: number;
  callsign: string;
  avatarId: string;
  operatorId: string;
  skinId: string;
  team: string;
  isBot: boolean;
  posX: number;
  posY: number;
  posZ: number;
  yaw: number;
  pitch: number;
  stance: string;
  activeWeaponId: string;
  health: number;
  armor: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  streak: number;
  gunGameTier: number;
  respawnAtMs: number;
}

export interface KillFeedItem {
  id: number;
  killerName: string;
  victimName: string;
  killerTeam: string;
  victimTeam: string;
  weaponName: string;
  headshot: boolean;
  timestamp: number;
}

export interface FloatingPopupDTO {
  id: number;
  text: string;
  subtext?: string;
  xPct: number;
  yPct: number;
  isCrit: boolean;
}

export interface PracticeTelemetryDTO {
  active: boolean;
  rangeScore: number;
  targetsDestroyed: number;
  bullseyes: number;
  shotsFired: number;
  shotsHit: number;
  accuracyPct: number;
  lastHitDamage: number;
  comboStreak: number;
  trialActive: boolean;
  trialRemainingSec: number;
  trialScore: number;
  bestTrialScore: number;
  standingTargetsCount: number;
  totalTargetsCount: number;
}

export interface ChatHudMessage {
  id: number;
  callsign: string;
  team: string;
  text: string;
  emoji?: string;
  scope: "all" | "team";
  at: number;
  mine: boolean;
  kind: "chat" | "emoji";
}

export interface VoiceHudState {
  enabled: boolean;
  muted: boolean;
  speaking: boolean;
  level: number;
  peers: import("./voiceChat").VoicePeerState[];
}

export interface LootDropDTO {
  id: string;
  x: number;
  y: number;
  z: number;
  primaryWeaponId: string;
  secondaryWeaponId?: string;
  meleeWeaponId?: string;
  throwableId?: string;
  armor: number;
  victimName: string;
  expiresAt: number;
}

export interface HudTelemetry {
  health: number;
  armor: number;
  ammoInMag: number;
  reserveAmmo: number;
  grenadesCount: number;
  activeSlot: 1 | 2 | 3 | 4;
  weapon: WeaponSpec;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  thirdPerson: boolean;
  crosshairSpread: number;
  crosshairPx: number;
  hitmarker: { active: boolean; headshot: boolean; kill: boolean };
  damageFlash: number;
  flashbangWhiteout: number;
  interactPrompt: string | null;
  respawnRemainingSec: number;
  pointerLocked: boolean;
  fps: number;
  roomStatus: string;
  roomCode: string;
  roomName: string;
  mapId: string;
  gameMode: string;
  isPracticeRange: boolean;
  isLan: boolean;
  lanName: string | null;
  network: "online" | "lan";
  voiceEnabled: boolean;
  allowPracticeBots: boolean;
  botDifficulty: BotDifficulty;
  botCount: number;
  chatMessages: ChatHudMessage[];
  voice: VoiceHudState;
  alphaScore: number;
  bravoScore: number;
  scoreLimit: number;
  remainingSec: number;
  gunGameTier: number;
  zones: DominationZoneState[];
  players: SyncedPlayerDTO[];
  myPlayerId: number;
  myTeam: string;
  myStreak: number;
  killFeed: KillFeedItem[];
  eliminationBanner: string | null;
  matchShareCode: string | null;
  localPos: { x: number; z: number; yaw: number };
  radarPings: Array<{ x: number; z: number; expiresAt: number }>;
  targetCoords: Array<{ x: number; z: number; knockedDown: boolean }>;
  practice: PracticeTelemetryDTO;
  floatingPopups: FloatingPopupDTO[];
  lootDrops: LootDropDTO[];
  lootToast: string | null;
}

interface ActiveGrenade {
  mesh: THREE.Group;
  weaponId: string;
  effect: "frag" | "smoke" | "flash" | "decoy";
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuseLeft: number;
  isLocalOwner: boolean;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  gravity: number;
  life: number;
  maxLife: number;
  growRate?: number;
}

interface PracticeTargetEntity {
  spec: PracticeTargetSpec;
  rig: PracticeTargetRig3D;
  hp: number;
  knockedDown: boolean;
  popUpAtMs: number;
  phase: number;
}

interface FloatingWorldPopup {
  id: number;
  worldPos: THREE.Vector3;
  text: string;
  subtext?: string;
  isCrit: boolean;
  life: number;
  maxLife: number;
}

export class DeadzoneGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fpScene: THREE.Scene;
  private fpCamera: THREE.PerspectiveCamera;

  private mapSpec: MapSpec;
  private roomCode: string;
  private loadout: LoadoutConfig;
  private settings: PlayerSettingsConfig;
  private operatorId: string;
  private skinId: string;
  private myPlayerId: number;
  private myTeam = "solo";
  private onHudUpdate: (hud: HudTelemetry) => void;

  // Player physical state
  private pos = new THREE.Vector3(0, 0.05, 28);
  private vel = new THREE.Vector3(0, 0, 0);
  private yaw = 0;
  private pitch = 0;
  private grounded = true;
  private currentSurface: AudioSurfaceType = "concrete";
  private crouchAmount = 0;
  private slideTimer = 0;
  private slideDir = new THREE.Vector3();
  private thirdPerson = false;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
  private semiAutoReleased = true;

  // Weapon & Combat state
  private activeSlot: 1 | 2 | 3 | 4 = 1;
  private slotWeaponIds: [string, string, string, string];
  private magAmmo: Record<string, number> = {};
  private reserveAmmo: Record<string, number> = {};
  private grenadesRemaining = 2;

  private isReloading = false;
  private reloadElapsed = 0;
  private reloadStagePlayed = 0;
  private switchTimer = 0;
  private inspectTimer = 0;
  private quickMeleeTimer = 0;
  private fireCooldown = 0;
  private recoilKickPitch = 0;
  private recoilKickYaw = 0;
  private viewKickZ = 0;
  private boltKickZ = 0;
  private spreadCurrent = 0.02;
  private adsBlend = 0;
  private bobTimer = 0;
  private footstepDist = 0;

  // Feedback overlays
  private health = 100;
  private armor = 50;
  private respawnAtMs = 0;
  private cameraShake = 0;
  private damageFlash = 0;
  private flashbangWhiteout = 0;
  private hitmarkerTimer = 0;
  private hitmarkerHead = false;
  private hitmarkerKill = false;
  private eliminationBanner: string | null = null;
  private eliminationBannerTimer = 0;

  // 3D Scene Graphs
  private fpRig: FirstPersonRig | null = null;
  private localTpRig: OperatorRig3D | null = null;
  private muzzleLight: THREE.PointLight;
  private sunLight: THREE.DirectionalLight | null = null;
  private accentLights: THREE.PointLight[] = [];
  private weatherPoints: THREE.Points | null = null;
  private stationsList: InteractiveStation[] = [];

  private blockMeshes = new Map<string, THREE.Mesh>();
  private propHealth = new Map<string, number>();
  private destroyedProps = new Set<string>();
  private zoneRings = new Map<string, THREE.Mesh>();
  private remoteRigs = new Map<
    number,
    {
      rig: OperatorRig3D;
      targetPos: THREE.Vector3;
      targetYaw: number;
      targetPitch: number;
      stance: string;
      health: number;
      lastSpeed: number;
    }
  >();

  // Practice Range Targets & Telemetry
  private isPracticeRange = false;
  private practiceTargets: PracticeTargetEntity[] = [];
  private rangeScore = 0;
  private targetsDestroyed = 0;
  private practiceBullseyes = 0;
  private practiceShotsFired = 0;
  private practiceShotsHit = 0;
  private lastHitDamage = 0;
  private targetComboStreak = 0;
  private lastTargetHitAtMs = 0;
  private trialActive = false;
  private trialEndsAtMs = 0;
  private trialScore = 0;
  private trialBullseyes = 0;
  private bestTrialScore = 0;
  private popupSeq = 1;
  private worldPopups: FloatingWorldPopup[] = [];

  private activeGrenades: ActiveGrenade[] = [];
  private activeParticles: ActiveParticle[] = [];
  private activeTracers: Array<{ line: THREE.Line; life: number }> = [];
  private decoyEmitters: Array<{
    pos: THREE.Vector3;
    nextBurst: number;
    expiresAt: number;
  }> = [];
  private radarPings: Array<{ x: number; z: number; expiresAt: number }> = [];

  // Networking queues
  private pendingHits: Array<{
    targetPlayerId: number;
    weaponId: string;
    headshot: boolean;
  }> = [];
  private pendingShotsFired: Array<{
    weaponId: string;
    tx: number;
    ty: number;
    tz: number;
  }> = [];
  private pendingGrenadesThrown: Array<{
    weaponId: string;
    ox: number;
    oy: number;
    oz: number;
    vx: number;
    vy: number;
    vz: number;
  }> = [];
  private pendingExplosions: Array<{
    weaponId: string;
    x: number;
    y: number;
    z: number;
  }> = [];
  private pendingDestroyedProps: string[] = [];
  private pendingInteractStation: string | null = null;
  private pendingBotControl: {
    action: "add_bot" | "remove_bot" | "set_difficulty";
    difficulty?: BotDifficulty;
  } | null = null;
  private pendingTrialCompleted: {
    score: number;
    bullseyes: number;
  } | null = null;

  private syncedPlayers: SyncedPlayerDTO[] = [];
  private killFeed: KillFeedItem[] = [];
  private zones: DominationZoneState[] = [];
  private roomStatus = "active";
  private roomName = "DEADZONE ARENA";
  private gameMode = "ffa";
  private allowPracticeBots = false;
  private botDifficulty: BotDifficulty = "regular";
  private isLan = false;
  private lanName: string | null = null;
  private network: "online" | "lan" = "online";
  private voiceEnabled = true;

  // Battlefield loot drops (eliminated opponents drop their kit)
  private lootDrops: LootDropDTO[] = [];
  private lootMeshes = new Map<string, THREE.Group>();
  private pendingPickupLootId: string | null = null;
  private lootToast: string | null = null;
  private lootToastTimer = 0;

  // Squad chat + emoji + voice
  private myCallsign = "OPERATOR";
  private pendingChat: Array<{ text: string; emoji?: string; scope: "all" | "team" }> = [];
  private chatMessages: ChatHudMessage[] = [];
  private chatSeq = 100000;
  private voiceManager: SquadVoiceManager | null = null;
  private voicePeers: VoicePeerState[] = [];
  private voiceMic = { enabled: false, muted: true, speaking: false, level: 0 };
  private lastVoiceHeartbeatAt = 0;
  private lastVoiceSpeakingSent = false;
  private alphaScore = 0;
  private bravoScore = 0;
  private scoreLimit = 25;
  private remainingSec = 420;
  private gunGameTier = 0;
  private myStreak = 0;
  private matchShareCode: string | null = null;
  private latestEventId = 0;

  // Loop & lifecycle
  private rafId = 0;
  private syncIntervalId: ReturnType<typeof setInterval> | null = null;
  private syncInFlight = false;
  private disposed = false;
  private lastFrameMs = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private lastHudEmitMs = 0;

  constructor(opts: {
    container: HTMLElement;
    roomCode: string;
    mapId: string;
    gameMode: string;
    isPracticeRange?: boolean;
    allowPracticeBots: boolean;
    botDifficulty?: BotDifficulty;
    myPlayerId: number;
    myCallsign?: string;
    initialSpawn?: { x: number; y: number; z: number; yaw: number; team: string };
    operatorId: string;
    skinId: string;
    loadout: LoadoutConfig;
    settings: PlayerSettingsConfig;
    onHudUpdate: (hud: HudTelemetry) => void;
  }) {
    this.container = opts.container;
    this.roomCode = opts.roomCode;
    this.mapSpec = MAPS[opts.mapId] ?? MAPS.industrial_chaos;
    this.gameMode = opts.gameMode;
    this.isPracticeRange =
      opts.gameMode === "practice" || Boolean(opts.isPracticeRange);
    this.allowPracticeBots = opts.allowPracticeBots;
    this.botDifficulty = opts.botDifficulty ?? "regular";
    this.myPlayerId = opts.myPlayerId;
    this.myCallsign =
      typeof opts.myCallsign === "string" && opts.myCallsign.trim().length > 0
        ? opts.myCallsign.trim().slice(0, 16)
        : "OPERATOR";
    this.operatorId = opts.operatorId;
    this.skinId = opts.skinId;
    this.loadout = opts.loadout;
    this.settings = opts.settings;
    this.thirdPerson = false;
    this.onHudUpdate = opts.onHudUpdate;

    if (this.isPracticeRange) {
      const pSp = this.mapSpec.practiceSpawn;
      this.pos.set(pSp.x, pSp.y, pSp.z);
      this.yaw = pSp.yaw;
      this.myTeam = opts.initialSpawn?.team ?? "solo";
    } else if (opts.initialSpawn) {
      this.pos.set(
        opts.initialSpawn.x,
        opts.initialSpawn.y,
        opts.initialSpawn.z
      );
      this.yaw = opts.initialSpawn.yaw;
      this.myTeam = opts.initialSpawn.team;
    } else {
      const sp = this.mapSpec.spawns[0];
      this.pos.set(sp.x, sp.y, sp.z);
      this.yaw = sp.yaw;
    }

    this.zones = this.mapSpec.zones.map((z) => ({ ...z }));

    this.slotWeaponIds = [
      opts.gameMode === "gun_game"
        ? GUN_GAME_LADDER[0]
        : opts.loadout.primaryWeaponId || "ar_vanguard",
      opts.loadout.secondaryWeaponId || "pi_talon",
      opts.loadout.meleeWeaponId || "melee_knife",
      opts.loadout.throwableId || "nade_frag",
    ];
    this.resetAllAmmo();

    // Initialize WebGL Renderer — bright DAY MODE cinematic pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: opts.settings.graphicsPreset !== "Low",
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = opts.settings.graphicsPreset !== "Low";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.container.innerHTML = "";
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      opts.settings.fov,
      this.container.clientWidth / Math.max(1, this.container.clientHeight),
      0.1,
      260
    );

    // Overlay First-Person Viewmodel Scene
    this.fpScene = new THREE.Scene();
    this.fpCamera = new THREE.PerspectiveCamera(
      68,
      this.container.clientWidth / Math.max(1, this.container.clientHeight),
      0.02,
      10
    );
    const fpAmbient = new THREE.HemisphereLight("#DCE3EA", "#111820", 0.9);
    const fpDir = new THREE.DirectionalLight("#FFFFFF", 1.25);
    fpDir.position.set(1.5, 3, 2);
    this.muzzleLight = new THREE.PointLight("#FFB74D", 0, 6);
    this.scene.add(this.muzzleLight);
    this.fpScene.add(fpAmbient, fpDir);

    this.buildArenaEnvironment();
    this.rebuildFirstPersonWeapon();
    this.rebuildLocalThirdPersonCharacter();
    this.applySettings(opts.settings);

    soundEngine.setVolumes(
      opts.settings.masterVolume,
      opts.settings.sfxVolume,
      opts.settings.ambientVolume
    );

    this.bindEvents();
    this.handleResize();

    this.lastFrameMs = performance.now();
    this.loop();

    // Start authoritative multiplayer sync loop (~10 Hz)
    this.syncWithServer();
    this.syncIntervalId = setInterval(() => {
      this.syncWithServer();
    }, 110);
  }

  private resetAllAmmo() {
    for (const wId of this.slotWeaponIds) {
      const spec = WEAPONS[wId];
      if (spec) {
        this.magAmmo[wId] = spec.magazineSize;
        this.reserveAmmo[wId] = spec.reserveAmmo;
      }
    }
    this.grenadesRemaining = this.isPracticeRange ? 4 : 2;
  }

  private getActiveWeaponId(): string {
    return this.slotWeaponIds[this.activeSlot - 1] || "ar_vanguard";
  }

  private getActiveWeaponSpec(): WeaponSpec {
    return WEAPONS[this.getActiveWeaponId()] ?? WEAPONS.ar_vanguard;
  }

  private buildArenaEnvironment() {
    // Realistic gradient sky dome (top → horizon) + matched fog
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext("2d")!;
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, this.mapSpec.skyTopHex);
    grad.addColorStop(0.62, this.mapSpec.skyHorizonHex);
    grad.addColorStop(1, this.mapSpec.fogHex);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(skyDome);
    this.scene.background = new THREE.Color(this.mapSpec.skyTopHex);
    this.scene.fog = new THREE.FogExp2(
      this.mapSpec.fogHex,
      this.mapSpec.fogDensity
    );

    // DAY MODE 3-point lighting: bright sky bounce + midday sun + cool fill
    const hemi = new THREE.HemisphereLight(
      this.mapSpec.skyHorizonHex,
      this.mapSpec.ambientHex,
      this.mapSpec.ambientIntensity * 1.25
    );
    this.scene.add(hemi);
    const fill = new THREE.DirectionalLight("#CFE4FF", 0.65);
    fill.position.set(-28, 26, 30);
    this.scene.add(fill);

    // Visible midday sun disc + soft halo for day-mode realism
    {
      const sunCanvas = document.createElement("canvas");
      sunCanvas.width = 128;
      sunCanvas.height = 128;
      const sc = sunCanvas.getContext("2d")!;
      const halo = sc.createRadialGradient(64, 64, 4, 64, 64, 64);
      halo.addColorStop(0, "rgba(255,252,240,1)");
      halo.addColorStop(0.25, "rgba(255,244,214,0.9)");
      halo.addColorStop(0.6, "rgba(255,236,190,0.25)");
      halo.addColorStop(1, "rgba(255,236,190,0)");
      sc.fillStyle = halo;
      sc.fillRect(0, 0, 128, 128);
      const sunTex = new THREE.CanvasTexture(sunCanvas);
      sunTex.colorSpace = THREE.SRGBColorSpace;
      const sunSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sunTex,
          transparent: true,
          depthWrite: false,
          fog: false,
        })
      );
      const sd = new THREE.Vector3(...this.mapSpec.sunPos).normalize().multiplyScalar(195);
      sunSprite.position.copy(sd);
      sunSprite.scale.set(46, 46, 1);
      this.scene.add(sunSprite);
    }

    const sun = new THREE.DirectionalLight(
      this.mapSpec.sunColorHex,
      this.mapSpec.sunIntensity * 1.08
    );
    sun.position.set(...this.mapSpec.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 150;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.sunLight = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);

    for (const al of this.mapSpec.accentLights) {
      const pl = new THREE.PointLight(al.color, al.intensity, al.distance);
      pl.position.set(al.x, al.y, al.z);
      this.accentLights.push(pl);
      this.scene.add(pl);
    }

    // Realistic ground: tiled PBR + roughness variation + subtle detail overlay
    const floorMat = getMapBlockMaterial(this.mapSpec.floorMaterial).clone();
    if (floorMat.map) {
      floorMat.map = floorMat.map.clone();
      floorMat.map.needsUpdate = true;
      floorMat.map.repeat.set(26, 26);
      floorMat.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      if (floorMat.roughnessMap) {
        floorMat.roughnessMap = floorMat.roughnessMap.clone();
        floorMat.roughnessMap.repeat.set(26, 26);
        floorMat.roughnessMap.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      }
      if (floorMat.bumpMap) {
        floorMat.bumpMap = floorMat.bumpMap.clone();
        floorMat.bumpMap.repeat.set(26, 26);
        floorMat.bumpMap.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      }
    }
    floorMat.roughness = Math.min(1, floorMat.roughness + 0.08);
    // Slight color variation per map for photographic feel
    if (this.mapSpec.id === "desert_outpost") floorMat.color = new THREE.Color("#C9A77A");
    else if (this.mapSpec.id === "neon_district") floorMat.color = new THREE.Color("#858A9B");
    else floorMat.color = new THREE.Color("#92979B");
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(
        this.mapSpec.boundsHalfX * 2 + 6,
        this.mapSpec.boundsHalfZ * 2 + 6
      ),
      floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Sun-bleed dust motes floating in light shafts (cheap realism)
    {
      const moteCount = 140;
      const mPos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        mPos[i * 3] = (Math.random() - 0.5) * 70;
        mPos[i * 3 + 1] = 0.4 + Math.random() * 7;
        mPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
      }
      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3));
      const mMat = new THREE.PointsMaterial({
        color: "#FFF7E0",
        size: 0.06,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      const motes = new THREE.Points(mGeo, mMat);
      motes.name = "dust-motes";
      this.scene.add(motes);
    }

    // Map Architectural Blocks & Destructible Props
    for (const b of this.mapSpec.blocks) {
      const baseMat = getMapBlockMaterial(
        b.material,
        b.emissiveHex,
        b.emissiveIntensity ?? 0
      );
      const geo = b.explosive
        ? new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h, 16)
        : new THREE.BoxGeometry(b.w, b.h, b.d);
      const mesh = new THREE.Mesh(geo, baseMat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.blockMeshes.set(b.id, mesh);
      if (b.destructible) {
        this.propHealth.set(b.id, b.maxHp ?? 60);
      }
    }

    // Interactive Armory Supply Stations (+ dedicated Firing Line Supply Crate in Practice Mode)
    this.stationsList = [...this.mapSpec.stations];
    if (this.isPracticeRange) {
      this.stationsList.push({
        id: "practice_firing_line_supply",
        label: "FIRING RANGE AMMO & GRENADE REFILL [E]",
        kind: "ammo_armor",
        x: this.mapSpec.practiceSpawn.x - 2.6,
        y: 0.05,
        z: this.mapSpec.practiceSpawn.z - 0.6,
      });
    }

    for (const st of this.stationsList) {
      const crateGroup = new THREE.Group();
      crateGroup.position.set(st.x, st.y, st.z);

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.75, 0.8),
        new THREE.MeshStandardMaterial({
          color: "#0F172A",
          metalness: 0.75,
          roughness: 0.25,
        })
      );
      base.position.y = 0.38;
      crateGroup.add(base);

      const holoRing = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.78, 24),
        new THREE.MeshBasicMaterial({
          color: "#00E5FF",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        })
      );
      holoRing.rotation.x = -Math.PI / 2;
      holoRing.position.y = 0.05;
      crateGroup.add(holoRing);

      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.12, 0.84),
        new THREE.MeshBasicMaterial({ color: "#00E5FF" })
      );
      beacon.position.y = 0.72;
      crateGroup.add(beacon);

      this.scene.add(crateGroup);
    }

    // Domination Capture Rings
    for (const z of this.mapSpec.zones) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.9, 5.4, 40),
        new THREE.MeshBasicMaterial({
          color: "#94A3B8",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: this.gameMode === "domination" ? 0.75 : 0.12,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(z.x, z.y + 0.07, z.z);
      this.scene.add(ring);
      this.zoneRings.set(z.id, ring);
    }

    // Atmospheric Weather Particles
    const pCount = 320;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 80;
      positions[i * 3 + 1] = Math.random() * 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pColor =
      this.mapSpec.weatherType === "embers"
        ? "#FF7A1A"
        : this.mapSpec.weatherType === "rain"
          ? "#38BDF8"
          : "#EAB308";
    const pMat = new THREE.PointsMaterial({
      color: pColor,
      size: this.mapSpec.weatherType === "rain" ? 0.14 : 0.11,
      transparent: true,
      opacity: 0.65,
    });
    this.weatherPoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.weatherPoints);

    // 3D Interactive Target Range Course in Practice Mode
    if (this.isPracticeRange) {
      // Glowing Firing Line Deck Marker in front of spawn
      const firingStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(9.5, 0.22),
        new THREE.MeshBasicMaterial({
          color: "#00E5FF",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      firingStrip.rotation.x = -Math.PI / 2;
      firingStrip.position.set(
        this.mapSpec.practiceSpawn.x,
        0.04,
        this.mapSpec.practiceSpawn.z - 1.5
      );
      this.scene.add(firingStrip);

      // Range Spotlight illuminating the close/mid target gallery
      const rangeLight = new THREE.PointLight("#E0F2FE", 18, 28);
      rangeLight.position.set(0, 6.5, 13.5);
      this.scene.add(rangeLight);

      this.mapSpec.practiceTargets.forEach((tSpec, idx) => {
        const rig = buildPracticeTarget3D(tSpec.kind, tSpec.label);
        rig.root.position.set(tSpec.x, tSpec.y, tSpec.z);
        this.scene.add(rig.root);
        this.practiceTargets.push({
          spec: tSpec,
          rig,
          hp: tSpec.maxHp,
          knockedDown: false,
          popUpAtMs: 0,
          phase: idx * 0.85,
        });
      });
    }
  }

  private rebuildFirstPersonWeapon() {
    if (this.fpRig) {
      this.fpScene.remove(this.fpRig.container);
    }
    const wId = this.getActiveWeaponId();
    const wSkin = this.loadout.weaponSkins?.[wId] || this.skinId;
    this.fpRig = buildFirstPersonViewModel(wId, this.operatorId, wSkin);
    this.fpScene.add(this.fpRig.container);
  }

  private rebuildLocalThirdPersonCharacter() {
    if (this.localTpRig) {
      this.scene.remove(this.localTpRig.root);
    }
    const wId = this.getActiveWeaponId();
    this.localTpRig = buildOperatorCharacter3D(
      this.operatorId,
      this.skinId,
      wId,
      "YOU",
      this.myTeam,
      false
    );
    this.localTpRig.healthFillMesh.parent!.visible = false;
    this.localTpRig.root.visible = this.thirdPerson;
    this.scene.add(this.localTpRig.root);
  }

  public applySettings(next: PlayerSettingsConfig) {
    this.settings = next;
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();
    soundEngine.setVolumes(
      next.masterVolume,
      next.sfxVolume,
      next.ambientVolume
    );

    const preset = next.graphicsPreset;
    const dpr =
      preset === "Low"
        ? 0.85
        : preset === "Medium"
          ? 1.0
          : preset === "High"
            ? Math.min(1.5, window.devicePixelRatio || 1)
            : Math.min(2.0, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(dpr);

    const shadowsOn = preset !== "Low";
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type =
      preset === "Ultra" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    if (this.sunLight) {
      this.sunLight.castShadow = shadowsOn;
      const mapSize =
        preset === "Ultra" ? 2048 : preset === "High" ? 1024 : 512;
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    for (const al of this.accentLights) {
      al.visible = preset !== "Low";
    }
    if (this.weatherPoints) {
      this.weatherPoints.visible = preset === "High" || preset === "Ultra";
    }
  }

  public updateLoadoutLive(loadout: LoadoutConfig, skinId: string) {
    this.loadout = loadout;
    this.skinId = skinId;
    if (this.gameMode !== "gun_game") {
      this.slotWeaponIds[0] = loadout.primaryWeaponId || "ar_vanguard";
    }
    this.slotWeaponIds[1] = loadout.secondaryWeaponId || "pi_talon";
    this.slotWeaponIds[2] = loadout.meleeWeaponId || "melee_knife";
    this.slotWeaponIds[3] = loadout.throwableId || "nade_frag";
    this.resetAllAmmo();
    this.rebuildFirstPersonWeapon();
    this.rebuildLocalThirdPersonCharacter();
  }

  public manageBots(
    action: "add_bot" | "remove_bot" | "set_difficulty",
    difficulty?: BotDifficulty
  ) {
    soundEngine.playUiClick(true);
    if (action === "set_difficulty" && difficulty) {
      this.botDifficulty = difficulty;
    }
    this.pendingBotControl = { action, difficulty };
    this.syncWithServer();
  }

  public startTargetTrial() {
    if (!this.isPracticeRange) return;
    this.trialActive = true;
    this.trialEndsAtMs = performance.now() + 30_000;
    this.trialScore = 0;
    this.trialBullseyes = 0;
    this.practiceShotsFired = 0;
    this.practiceShotsHit = 0;
    this.targetComboStreak = 0;

    // Pop all targets upright with full HP for a clean 30s run
    for (const t of this.practiceTargets) {
      t.hp = t.spec.maxHp;
      t.knockedDown = false;
      t.popUpAtMs = 0;
    }
    this.resetAllAmmo();
    this.isReloading = false;
    this.eliminationBanner = "30s TARGET TRIAL STARTED — HIT BULLSEYES!";
    this.eliminationBannerTimer = 2.5;
    soundEngine.playTrialCue(false);
  }

  public resetPracticeTargets() {
    for (const t of this.practiceTargets) {
      t.hp = t.spec.maxHp;
      t.knockedDown = false;
      t.popUpAtMs = 0;
    }
    this.rangeScore = 0;
    this.targetsDestroyed = 0;
    this.practiceBullseyes = 0;
    this.practiceShotsFired = 0;
    this.practiceShotsHit = 0;
    this.targetComboStreak = 0;
    this.trialActive = false;
    this.resetAllAmmo();
    soundEngine.playReloadStage("bolt");
  }

  public requestPointerLock() {
    soundEngine.ensureInit();
    soundEngine.startAmbient(this.mapSpec.id);
    this.renderer.domElement.requestPointerLock?.();
  }

  public requestRematch() {
    fetch(`/api/rooms/${this.roomCode}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestRematch: true,
        sinceEventId: this.latestEventId,
      }),
    }).catch(() => {});
  }

  // ---------- Squad chat + emoji ----------
  public sendChat(text: string, opts?: { emoji?: string; scope?: "all" | "team" }) {
    const clean = text.trim().slice(0, 140);
    const emoji = opts?.emoji?.trim().slice(0, 8);
    if (!clean && !emoji) return;
    this.pendingChat.push({ text: clean, emoji, scope: opts?.scope ?? "all" });
    // Optimistic local echo so LAN players see it instantly
    this.chatSeq += 1;
    this.chatMessages.push({
      id: this.chatSeq,
      callsign: this.myCallsign,
      team: this.myTeam,
      text: clean,
      emoji,
      scope: opts?.scope ?? "all",
      at: Date.now(),
      mine: true,
      kind: emoji && !clean ? "emoji" : "chat",
    });
    if (this.chatMessages.length > 40) {
      this.chatMessages = this.chatMessages.slice(-40);
    }
    soundEngine.playUiClick(false);
    this.syncWithServer();
  }

  public sendQuickEmote(emoji: string) {
    this.sendChat("", { emoji });
  }

  // ---------- Squad voice (distant players) ----------
  public async enableVoice(): Promise<{ ok: boolean; error?: string }> {
    if (!this.voiceManager) {
      this.voiceManager = new SquadVoiceManager(
        this.roomCode,
        this.myPlayerId,
        this.myCallsign
      );
      this.voiceManager.onUpdate((peers, mic) => {
        this.voicePeers = peers;
        this.voiceMic = mic;
      });
    }
    const res = await this.voiceManager.enableMic();
    if (res.ok) {
      // Dial current roster immediately
      const remotes = this.syncedPlayers
        .filter((p) => !p.isBot && p.playerId !== this.myPlayerId)
        .map((p) => ({ playerId: p.playerId, callsign: p.callsign }));
      this.voiceManager.reconcileRoster(remotes);
    }
    return res;
  }

  public setVoiceMuted(muted: boolean) {
    if (!this.voiceManager) return;
    this.voiceManager.setMuted(muted);
    this.syncWithServer();
  }

  public async toggleVoice(): Promise<{ ok: boolean; error?: string }> {
    if (!this.voiceManager || !this.voiceManager.isEnabled()) {
      return this.enableVoice();
    }
    const next = !this.voiceManager.getMuted();
    this.setVoiceMuted(next);
    return { ok: true };
  }

  public setPeerVolume(playerId: number, vol: number) {
    this.voiceManager?.setPeerVolume(playerId, vol);
  }

  public getVoiceSnapshot() {
    return (
      this.voiceManager?.getSnapshot() ?? {
        enabled: false,
        muted: true,
        speaking: false,
        level: 0,
      }
    );
  }

  private bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
    window.addEventListener("mousemove", this.handleMouseMove);
    window.addEventListener("wheel", this.handleWheel, { passive: true });
    window.addEventListener("contextmenu", this.preventContext);
    document.addEventListener("pointerlockchange", this.handlePointerLock);
  }

  private unbindEvents() {
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("mouseup", this.handleMouseUp);
    window.removeEventListener("mousemove", this.handleMouseMove);
    window.removeEventListener("wheel", this.handleWheel);
    window.removeEventListener("contextmenu", this.preventContext);
    document.removeEventListener("pointerlockchange", this.handlePointerLock);
  }

  private preventContext = (e: MouseEvent) => {
    if (this.pointerLocked) e.preventDefault();
  };

  private handlePointerLock = () => {
    this.pointerLocked =
      document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.keys.clear();
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fpCamera.aspect = w / h;
    this.fpCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.pointerLocked) return;
    const code = e.code;
    this.keys.add(code);

    if (code === "Digit1") this.switchSlot(1);
    else if (code === "Digit2" && this.gameMode !== "gun_game")
      this.switchSlot(2);
    else if (code === "Digit3") this.switchSlot(3);
    else if (code === "Digit4") this.switchSlot(4);
    else if (code === "KeyQ") {
      this.switchSlot(this.activeSlot === 1 ? 3 : 1);
    } else if (code === "KeyR") {
      this.startReload();
    } else if (code === "KeyI") {
      this.inspectTimer = 2.0;
    } else if (code === "KeyT" && this.isPracticeRange) {
      this.startTargetTrial();
    } else if (code === "KeyF") {
      this.triggerQuickMelee();
    } else if (code === "KeyG") {
      this.throwEquippedGrenade();
    } else if (code === "KeyE") {
      this.tryInteractWithStation();
    } else if (
      (code === "KeyC" || code === "ControlLeft") &&
      this.keys.has("ShiftLeft") &&
      this.grounded &&
      this.slideTimer <= 0
    ) {
      const forward = new THREE.Vector3(
        -Math.sin(this.yaw),
        0,
        -Math.cos(this.yaw)
      );
      this.slideDir.copy(forward);
      this.slideTimer = 0.62;
      soundEngine.playSlide();
    } else if (code === "Space" && this.grounded && this.health > 0) {
      this.vel.y = 7.5;
      this.grounded = false;
      this.slideTimer = 0;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (!this.pointerLocked) return;
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryFireOrUseWeapon();
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.semiAutoReleased = true;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.pointerLocked) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    let next = (((this.activeSlot - 1 + dir) % 4) + 4) % 4 + 1;
    if (this.gameMode === "gun_game" && next === 2) {
      next = dir > 0 ? 3 : 1;
    }
    this.switchSlot(next as 1 | 2 | 3 | 4);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked || this.health <= 0) return;
    const baseSens = 0.0021 * this.settings.sensitivity;
    const sens =
      this.adsBlend > 0.5
        ? baseSens * this.settings.adsSensitivityMultiplier
        : baseSens;
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(
      -1.48,
      Math.min(1.48, this.pitch - e.movementY * sens)
    );
  };

  private switchSlot(slot: 1 | 2 | 3 | 4) {
    if (this.activeSlot === slot || this.health <= 0) return;
    this.activeSlot = slot;
    this.isReloading = false;
    this.inspectTimer = 0;
    const spec = this.getActiveWeaponSpec();
    this.switchTimer = spec.switchSec;
    this.rebuildFirstPersonWeapon();
    this.rebuildLocalThirdPersonCharacter();
    soundEngine.playUiClick(false);
  }

  private startReload() {
    if (this.isReloading || this.health <= 0) return;
    const spec = this.getActiveWeaponSpec();
    if (
      spec.category === "melee" ||
      spec.category === "throwable" ||
      spec.reloadSec <= 0
    ) {
      return;
    }
    const cur = this.magAmmo[spec.id] ?? spec.magazineSize;
    const res = this.reserveAmmo[spec.id] ?? 0;
    if (cur >= spec.magazineSize || res <= 0) return;

    this.isReloading = true;
    this.reloadElapsed = 0;
    this.reloadStagePlayed = 0;
    this.inspectTimer = 0;
    soundEngine.playReloadStage("out");
  }

  private triggerQuickMelee() {
    if (this.quickMeleeTimer > 0 || this.health <= 0) return;
    const meleeSpec = WEAPONS[this.slotWeaponIds[2]] ?? WEAPONS.melee_knife;
    this.quickMeleeTimer = 0.36;
    this.fireCooldown = 0.36;
    soundEngine.playWeaponSound(meleeSpec.soundProfile);
    this.performMeleeHitCheck(meleeSpec);
  }

  private nearestLoot(): LootDropDTO | null {
    if (this.health <= 0) return null;
    let best: LootDropDTO | null = null;
    let bestD = 3.2;
    for (const l of this.lootDrops) {
      const d = Math.hypot(this.pos.x - l.x, this.pos.z - l.z);
      if (d <= bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  private makeLootLabel(text: string): THREE.Sprite {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(7, 10, 18, 0.85)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.font = "bold 25px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#FDE68A";
    ctx.fillText(text.slice(0, 16), 128, 41);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
    );
    sp.scale.set(1.6, 0.4, 1);
    return sp;
  }

  private reconcileLootMeshes() {
    const seen = new Set<string>();
    for (const drop of this.lootDrops) {
      const spec = WEAPONS[drop.primaryWeaponId];
      if (!spec) continue;
      seen.add(drop.id);
      let g = this.lootMeshes.get(drop.id);
      if (!g) {
        g = new THREE.Group();
        const rig = buildWeaponModel3D(drop.primaryWeaponId, this.skinId);
        rig.root.rotation.z = Math.PI / 2.3;
        rig.root.rotation.y = 0.5;
        rig.root.position.y = 0.14;
        g.add(rig.root);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.74, 28),
          new THREE.MeshBasicMaterial({
            color: "#F59E0B",
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        g.add(ring);
        const label = this.makeLootLabel(
          `${spec.codeName}${drop.armor > 0 ? " +ARMOR" : ""}`
        );
        label.position.y = 1.1;
        g.add(label);
        g.position.set(drop.x, drop.y + 0.05, drop.z);
        g.userData.phase = Math.random() * Math.PI * 2;
        this.scene.add(g);
        this.lootMeshes.set(drop.id, g);
      }
    }
    for (const [id, g] of [...this.lootMeshes.entries()]) {
      if (!seen.has(id)) {
        this.scene.remove(g);
        this.lootMeshes.delete(id);
      }
    }
  }

  private updateLootVisuals(dt: number, nowMs: number) {
    for (const [, g] of this.lootMeshes.entries()) {
      g.userData.phase += dt * 2.2;
      g.rotation.y += dt * 1.1;
      g.position.y += Math.sin(g.userData.phase) * dt * 0.08;
    }
    if (this.lootToastTimer > 0) {
      this.lootToastTimer -= dt;
      if (this.lootToastTimer <= 0) this.lootToast = null;
    }
    void nowMs;
  }

  private tryInteractWithStation() {
    // Battlefield loot takes priority over resupply stations.
    const loot = this.nearestLoot();
    if (loot) {
      this.pendingPickupLootId = loot.id;
      // Optimistic removal so the prompt clears instantly; the server
      // re-adds the drop on the next sync if the pickup was invalid.
      this.lootDrops = this.lootDrops.filter((l) => l.id !== loot.id);
      this.reconcileLootMeshes();
      soundEngine.playUiClick(true);
      this.syncWithServer();
      return;
    }
    for (const st of this.stationsList) {
      const d = Math.hypot(this.pos.x - st.x, this.pos.z - st.z);
      if (d <= 4.4) {
        this.resetAllAmmo();
        this.armor = Math.min(100, Math.max(this.armor, 75));
        this.health = Math.min(100, this.health + 25);
        if (st.id !== "practice_firing_line_supply") {
          this.pendingInteractStation = st.id;
        }
        soundEngine.playReloadStage("bolt");
        return;
      }
    }
  }

  private throwEquippedGrenade() {
    if (this.grenadesRemaining <= 0 || this.fireCooldown > 0 || this.health <= 0)
      return;
    const nadeSpec = WEAPONS[this.slotWeaponIds[3]] ?? WEAPONS.nade_frag;
    this.grenadesRemaining -= 1;
    this.fireCooldown = 0.65;
    soundEngine.playWeaponSound("grenade");

    const eye = this.getEyePosition();
    const dir = this.getFireDirection(0);
    const speed = nadeSpec.throwVelocity ?? 20;
    const vel = dir.multiplyScalar(speed);
    vel.y += 2.6;

    this.spawnGrenadeEntity(
      nadeSpec.id,
      nadeSpec.throwableEffect ?? "frag",
      eye.clone().addScaledVector(dir.normalize(), 0.5),
      vel,
      nadeSpec.fuseSec ?? 2.2,
      true
    );

    this.pendingGrenadesThrown.push({
      weaponId: nadeSpec.id,
      ox: eye.x,
      oy: eye.y,
      oz: eye.z,
      vx: vel.x,
      vy: vel.y,
      vz: vel.z,
    });
  }

  private spawnGrenadeEntity(
    weaponId: string,
    effect: "frag" | "smoke" | "flash" | "decoy",
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    fuseLeft: number,
    isLocalOwner: boolean
  ) {
    const model = buildWeaponModel3D(weaponId, this.skinId);
    model.root.scale.setScalar(1.35);
    model.root.position.copy(origin);
    this.scene.add(model.root);
    this.activeGrenades.push({
      mesh: model.root,
      weaponId,
      effect,
      pos: origin.clone(),
      vel: vel.clone(),
      fuseLeft,
      isLocalOwner,
    });
  }

  private tryFireOrUseWeapon() {
    if (
      this.health <= 0 ||
      this.roomStatus !== "active" ||
      this.switchTimer > 0 ||
      this.fireCooldown > 0
    ) {
      return;
    }

    const spec = this.getActiveWeaponSpec();

    if (spec.category === "throwable") {
      this.throwEquippedGrenade();
      return;
    }

    if (spec.category === "melee") {
      if (!this.semiAutoReleased) return;
      this.semiAutoReleased = false;
      this.fireCooldown = 60 / spec.fireRateRpm;
      this.quickMeleeTimer = 0.34;
      soundEngine.playWeaponSound(spec.soundProfile);
      this.performMeleeHitCheck(spec);
      return;
    }

    if (!spec.automatic && !this.semiAutoReleased) return;

    if (this.isReloading) return;
    const curMag = this.magAmmo[spec.id] ?? spec.magazineSize;
    if (curMag <= 0) {
      this.startReload();
      return;
    }

    this.semiAutoReleased = false;
    this.inspectTimer = 0;
    this.magAmmo[spec.id] = curMag - 1;
    this.fireCooldown = 60 / spec.fireRateRpm;

    soundEngine.playWeaponSound(spec.soundProfile);
    this.muzzleLight.intensity = 9;
    const eye = this.getEyePosition();
    this.muzzleLight.position.copy(eye);

    this.recoilKickPitch += spec.recoilVertical;
    this.recoilKickYaw += (Math.random() - 0.5) * 2 * spec.recoilHorizontal;
    this.viewKickZ = Math.min(0.08, this.viewKickZ + 0.036);
    this.boltKickZ = 0.065;
    this.cameraShake = Math.min(0.04, this.cameraShake + spec.recoilVertical * 0.45);

    const baseSpread =
      this.adsBlend > 0.65 ? spec.spreadAds : spec.spreadHip;
    const movePenalty = Math.min(0.025, this.vel.length() * 0.0025);
    // Bloom lives in spreadCurrent (base + heat). Include it so fired
    // bullets match exactly what the crosshair displays.
    const bloom = Math.max(0, this.spreadCurrent - baseSpread);
    const totalSpread = baseSpread + movePenalty + bloom;
    this.spreadCurrent = Math.min(0.11, this.spreadCurrent + 0.014);

    if (this.isPracticeRange) {
      this.practiceShotsFired += 1;
    }

    let lastEnd = eye.clone();
    let anyPelletHit = false;
    for (let p = 0; p < spec.pellets; p++) {
      const dir = this.getFireDirection(totalSpread);
      const res = this.executeBulletRay(spec, eye, dir);
      lastEnd = res.impactPoint;
      if (res.didHitTargetOrPlayer) anyPelletHit = true;
    }

    if (this.isPracticeRange && anyPelletHit) {
      this.practiceShotsHit += 1;
    }

    this.pendingShotsFired.push({
      weaponId: spec.id,
      tx: lastEnd.x,
      ty: lastEnd.y,
      tz: lastEnd.z,
    });

    if (this.magAmmo[spec.id] <= 0 && (this.reserveAmmo[spec.id] ?? 0) > 0) {
      this.startReload();
    }
  }

  private getEyePosition(): THREE.Vector3 {
    const standEye = 1.62;
    const crouchEye = 1.06;
    const slideEye = 0.76;
    let h = THREE.MathUtils.lerp(standEye, crouchEye, this.crouchAmount);
    if (this.slideTimer > 0) h = slideEye;
    return new THREE.Vector3(this.pos.x, this.pos.y + h, this.pos.z);
  }

  private getAimDirection(spread: number): THREE.Vector3 {
    // Single source of truth for where the crosshair points: player yaw/pitch
    // plus recoil climb. The render camera uses these EXACT same angles
    // (impact shake is positional-only), so center-screen == bullet path.
    const effPitch = Math.max(
      -1.5,
      Math.min(1.5, this.pitch + this.recoilKickPitch)
    );
    const effYaw = this.yaw + this.recoilKickYaw;

    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(effPitch, effYaw, 0, "YXZ"));

    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * 2 * spread;
      dir.y += (Math.random() - 0.5) * 2 * spread;
      dir.z += (Math.random() - 0.5) * 2 * spread;
      dir.normalize();
    }
    return dir;
  }

  /**
   * Fire direction synced to the crosshair in BOTH cameras.
   * First-person: identical to the aim direction (camera sits at the eye).
   * Third-person: converge the eye-origin ray onto whatever the
   * crosshair-centered camera ray hits, removing shoulder-cam parallax
   * while keeping the server-validated eye origin.
   */
  private getFireDirection(spread: number): THREE.Vector3 {
    if (!this.thirdPerson) return this.getAimDirection(spread);
    const eye = this.getEyePosition();
    const aimPoint = this.findCameraAimPoint();
    const dir = aimPoint.clone().sub(eye);
    if (dir.lengthSq() < 1e-6) return this.getAimDirection(spread);
    dir.normalize();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * 2 * spread;
      dir.y += (Math.random() - 0.5) * 2 * spread;
      dir.z += (Math.random() - 0.5) * 2 * spread;
      dir.normalize();
    }
    return dir;
  }

  /**
   * Pixel gap for the crosshair ticks, derived from the SAME effective
   * spread the bullets use (base + movement penalty + bloom) projected
   * through the CURRENT camera FOV — so the reticle breathes exactly
   * with fire, movement, and ADS zoom.
   */
  private computeCrosshairPx(): number {
    const spec = this.getActiveWeaponSpec();
    const baseSpread =
      this.adsBlend > 0.65 ? spec.spreadAds : spec.spreadHip;
    const movePenalty = Math.min(0.025, this.vel.length() * 0.0025);
    const bloom = Math.max(0, this.spreadCurrent - baseSpread);
    const totalSpread = baseSpread + movePenalty + bloom;
    const viewportH = Math.max(1, this.container.clientHeight || 720);
    const fovRad = THREE.MathUtils.degToRad(Math.max(20, this.camera.fov));
    const px =
      (Math.tan(Math.min(0.2, totalSpread)) / Math.tan(fovRad / 2)) *
      (viewportH / 2);
    return Math.max(6, Math.min(52, Math.round(px)));
  }

  /** Point in the world currently under the crosshair (camera-center ray). */
  private findCameraAimPoint(): THREE.Vector3 {
    const camPos = this.camera.position.clone();
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(
      this.camera.quaternion
    );
    const maxDist = 120;
    let bestDist = maxDist;

    const mapHit = raycastMapBlocks(
      this.mapSpec,
      this.destroyedProps,
      camPos.x,
      camPos.y,
      camPos.z,
      camDir.x,
      camDir.y,
      camDir.z,
      maxDist
    );
    if (mapHit) bestDist = mapHit.distance;

    // Enemies / bots currently under the crosshair take priority.
    for (const [, entry] of this.remoteRigs.entries()) {
      if (entry.health <= 0) continue;
      const base = entry.rig.root.position;
      const head = this.rayBoxDist(
        camPos,
        camDir,
        base.x - 0.22,
        base.y + 1.42,
        base.z - 0.22,
        base.x + 0.22,
        base.y + 1.88,
        base.z + 0.22
      );
      if (head !== null && head < bestDist) bestDist = head;
      const body = this.rayBoxDist(
        camPos,
        camDir,
        base.x - 0.36,
        base.y,
        base.z - 0.32,
        base.x + 0.36,
        base.y + 1.44,
        base.z + 0.32
      );
      if (body !== null && body < bestDist) bestDist = body;
    }

    // Practice targets under the crosshair.
    for (const tgt of this.practiceTargets) {
      if (tgt.knockedDown) continue;
      const base = tgt.rig.root.position;
      const d = this.rayBoxDist(
        camPos,
        camDir,
        base.x - 0.5,
        base.y + 0.5,
        base.z - 0.2,
        base.x + 0.5,
        base.y + 1.95,
        base.z + 0.2
      );
      if (d !== null && d < bestDist) bestDist = d;
    }

    return camPos.addScaledVector(camDir, bestDist);
  }

  private applyPracticeTargetDamage(
    target: PracticeTargetEntity,
    rawDamage: number,
    isBullseye: boolean,
    impactPos: THREE.Vector3
  ) {
    if (target.knockedDown) return;

    const nowMs = performance.now();
    if (nowMs - this.lastTargetHitAtMs < 3800) {
      this.targetComboStreak += 1;
    } else {
      this.targetComboStreak = 1;
    }
    this.lastTargetHitAtMs = nowMs;

    const dmg = Math.max(1, Math.round(rawDamage));
    this.lastHitDamage = dmg;
    target.hp = Math.max(0, target.hp - dmg);
    target.rig.recoilOsc = isBullseye ? 0.34 : 0.22;

    const knockedDown = target.hp <= 0;
    if (isBullseye) {
      this.practiceBullseyes += 1;
      if (this.trialActive) this.trialBullseyes += 1;
    }

    let ptsAwarded = 0;
    if (knockedDown) {
      target.knockedDown = true;
      target.popUpAtMs = nowMs + 2100;
      this.targetsDestroyed += 1;
      const mult = isBullseye ? 1.5 : 1.0;
      const comboBonus = Math.min(100, (this.targetComboStreak - 1) * 15);
      ptsAwarded = Math.round(target.spec.points * mult + comboBonus);
      this.rangeScore += ptsAwarded;
      if (this.trialActive) {
        this.trialScore += ptsAwarded;
      }
    } else if (isBullseye) {
      ptsAwarded = 35;
      this.rangeScore += ptsAwarded;
      if (this.trialActive) this.trialScore += ptsAwarded;
    }

    soundEngine.playTargetDing(isBullseye, knockedDown);
    this.hitmarkerTimer = 0.18;
    this.hitmarkerHead = isBullseye;
    this.hitmarkerKill = knockedDown;

    this.spawnImpactSparks(
      impactPos,
      isBullseye ? "#FF4655" : "#00F5D4",
      isBullseye ? 12 : 6
    );

    const popupLabel = knockedDown
      ? isBullseye
        ? `BULLSEYE! +${ptsAwarded}`
        : `TARGET DOWN +${ptsAwarded}`
      : isBullseye
        ? `CRIT ${dmg}`
        : `${dmg}`;

    this.worldPopups.push({
      id: this.popupSeq++,
      worldPos: impactPos.clone().add(new THREE.Vector3(0, 0.22, 0)),
      text: popupLabel,
      subtext:
        knockedDown && this.targetComboStreak >= 2
          ? `${this.targetComboStreak}x STREAK`
          : undefined,
      isCrit: isBullseye || knockedDown,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.worldPopups.length > 12) {
      this.worldPopups.shift();
    }
  }

  private performMeleeHitCheck(spec: WeaponSpec) {
    const eye = this.getEyePosition();
    const dir = this.getFireDirection(0);

    // Check enemy players / bots within melee arc & range
    for (const [playerId, entry] of this.remoteRigs.entries()) {
      if (entry.health <= 0) continue;
      const enemyInfo = this.syncedPlayers.find((p) => p.playerId === playerId);
      if (
        enemyInfo &&
        (this.gameMode === "tdm" || this.gameMode === "domination") &&
        enemyInfo.team === this.myTeam
      ) {
        continue;
      }

      const toEnemy = entry.rig.root.position
        .clone()
        .add(new THREE.Vector3(0, 1.1, 0))
        .sub(eye);
      const dist = toEnemy.length();
      if (dist <= spec.rangeMeters) {
        const angle = dir.angleTo(toEnemy.normalize());
        if (angle < 0.72) {
          this.pendingHits.push({
            targetPlayerId: playerId,
            weaponId: spec.id,
            headshot: false,
          });
          this.triggerLocalHitFeedback(false, false, entry.rig.root.position);
          return;
        }
      }
    }

    // Check Practice Range 3D Targets within melee reach
    for (const tgt of this.practiceTargets) {
      if (tgt.knockedDown) continue;
      const center = tgt.rig.root.position
        .clone()
        .add(new THREE.Vector3(0, 1.2, 0));
      const toTgt = center.clone().sub(eye);
      const dist = toTgt.length();
      if (dist <= spec.rangeMeters + 0.45) {
        const angle = dir.angleTo(toTgt.normalize());
        if (angle < 0.8) {
          this.practiceShotsFired += 1;
          this.practiceShotsHit += 1;
          this.applyPracticeTargetDamage(tgt, spec.damage, true, center);
          return;
        }
      }
    }

    // Check destructible crates/barrels in melee reach
    const wallHit = raycastMapBlocks(
      this.mapSpec,
      this.destroyedProps,
      eye.x,
      eye.y,
      eye.z,
      dir.x,
      dir.y,
      dir.z,
      spec.rangeMeters
    );
    if (wallHit && wallHit.block.destructible) {
      this.damageDestructibleBlock(wallHit.block, spec.damage);
    }
  }

  private executeBulletRay(
    spec: WeaponSpec,
    origin: THREE.Vector3,
    dir: THREE.Vector3
  ): { impactPoint: THREE.Vector3; didHitTargetOrPlayer: boolean } {
    const maxDist = spec.rangeMeters;
    const blockHit = raycastMapBlocks(
      this.mapSpec,
      this.destroyedProps,
      origin.x,
      origin.y,
      origin.z,
      dir.x,
      dir.y,
      dir.z,
      maxDist
    );

    let closestDist = blockHit ? blockHit.distance : maxDist;
    let hitPlayerId: number | null = null;
    let hitHeadshot = false;
    let hitTarget: PracticeTargetEntity | null = null;
    let hitTargetBullseye = false;

    // 1. Check ray against remote player / AI bot head & body hitboxes
    for (const [playerId, entry] of this.remoteRigs.entries()) {
      if (entry.health <= 0) continue;
      const pInfo = this.syncedPlayers.find((p) => p.playerId === playerId);
      if (
        pInfo &&
        (this.gameMode === "tdm" || this.gameMode === "domination") &&
        pInfo.team === this.myTeam
      ) {
        continue;
      }

      const base = entry.rig.root.position;
      const headDist = this.rayBoxDist(
        origin,
        dir,
        base.x - 0.22,
        base.y + 1.42,
        base.z - 0.22,
        base.x + 0.22,
        base.y + 1.88,
        base.z + 0.22
      );
      if (headDist !== null && headDist < closestDist) {
        closestDist = headDist;
        hitPlayerId = playerId;
        hitHeadshot = true;
        hitTarget = null;
        continue;
      }

      const bodyDist = this.rayBoxDist(
        origin,
        dir,
        base.x - 0.36,
        base.y,
        base.z - 0.32,
        base.x + 0.36,
        base.y + 1.44,
        base.z + 0.32
      );
      if (bodyDist !== null && bodyDist < closestDist) {
        closestDist = bodyDist;
        hitPlayerId = playerId;
        hitHeadshot = false;
        hitTarget = null;
      }
    }

    // 2. Check ray against 3D Practice Range Targets
    for (const tgt of this.practiceTargets) {
      if (tgt.knockedDown) continue;
      const base = tgt.rig.root.position;

      if (tgt.spec.kind === "bullseye_disc") {
        const d = this.rayBoxDist(
          origin,
          dir,
          base.x - 0.46,
          base.y + 0.8,
          base.z - 0.16,
          base.x + 0.46,
          base.y + 1.72,
          base.z + 0.16
        );
        if (d !== null && d < closestDist) {
          const pt = origin.clone().addScaledVector(dir, d);
          const radial = Math.hypot(pt.x - base.x, pt.y - (base.y + 1.26));
          if (radial <= 0.48) {
            closestDist = d;
            hitPlayerId = null;
            hitTarget = tgt;
            hitTargetBullseye = radial <= 0.2;
          }
        }
      } else {
        // Headshot Bullseye Disc on Silhouette / Armored Target
        const hd = this.rayBoxDist(
          origin,
          dir,
          base.x - 0.23,
          base.y + 1.44,
          base.z - 0.14,
          base.x + 0.23,
          base.y + 1.9,
          base.z + 0.14
        );
        if (hd !== null && hd < closestDist) {
          closestDist = hd;
          hitPlayerId = null;
          hitTarget = tgt;
          hitTargetBullseye = true;
          continue;
        }

        // Torso Plate on Silhouette / Armored Target
        const halfW = tgt.spec.kind === "armored_heavy" ? 0.44 : 0.34;
        const bd = this.rayBoxDist(
          origin,
          dir,
          base.x - halfW,
          base.y + 0.52,
          base.z - 0.15,
          base.x + halfW,
          base.y + 1.44,
          base.z + 0.15
        );
        if (bd !== null && bd < closestDist) {
          const pt = origin.clone().addScaledVector(dir, bd);
          const chestCoreDist = Math.hypot(
            pt.x - base.x,
            pt.y - (base.y + 1.03)
          );
          closestDist = bd;
          hitPlayerId = null;
          hitTarget = tgt;
          hitTargetBullseye = chestCoreDist <= 0.13;
        }
      }
    }

    const impactPoint = origin.clone().addScaledVector(dir, closestDist);
    // Tracer starts on the bullet path itself (just off the near plane) so
    // the beam visually leaves the crosshair center — no Y drop offset.
    const tracerStart = origin.clone().addScaledVector(dir, 0.35);
    this.spawnBulletTracer(tracerStart, impactPoint, "#FFE082");

    if (hitPlayerId !== null) {
      this.pendingHits.push({
        targetPlayerId: hitPlayerId,
        weaponId: spec.id,
        headshot: hitHeadshot,
      });
      this.triggerLocalHitFeedback(hitHeadshot, false, impactPoint);
      return { impactPoint, didHitTargetOrPlayer: true };
    }

    if (hitTarget) {
      const falloffStart = spec.rangeMeters * 0.55;
      const falloffFactor =
        closestDist <= falloffStart
          ? 1.0
          : Math.max(
              0.52,
              1 - ((closestDist - falloffStart) / spec.rangeMeters) * 0.65
            );
      const armorMit =
        hitTarget.spec.kind === "armored_heavy"
          ? 0.55 + spec.armorPenetration * 0.45
          : 1.0;
      const dmg =
        spec.damage *
        (hitTargetBullseye ? spec.headshotMult : 1.0) *
        falloffFactor *
        armorMit;

      this.applyPracticeTargetDamage(
        hitTarget,
        dmg,
        hitTargetBullseye,
        impactPoint
      );
      return { impactPoint, didHitTargetOrPlayer: true };
    }

    if (blockHit) {
      this.spawnImpactSparks(impactPoint, "#FBBF24", 5);
      if (blockHit.block.destructible) {
        this.damageDestructibleBlock(blockHit.block, spec.damage);
      }
    }

    return { impactPoint, didHitTargetOrPlayer: false };
  }

  private rayBoxDist(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number
  ): number | null {
    let tmin = 0;
    let tmax = 1e9;
    const axes: Array<[number, number, number, number]> = [
      [origin.x, dir.x, minX, maxX],
      [origin.y, dir.y, minY, maxY],
      [origin.z, dir.z, minZ, maxZ],
    ];
    for (const [o, d, bmin, bmax] of axes) {
      if (Math.abs(d) < 1e-8) {
        if (o < bmin || o > bmax) return null;
      } else {
        let t1 = (bmin - o) / d;
        let t2 = (bmax - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin >= 0 ? tmin : null;
  }

  private damageDestructibleBlock(block: MapBlock, damage: number) {
    if (this.destroyedProps.has(block.id)) return;
    const prev = this.propHealth.get(block.id) ?? 60;
    const next = prev - damage;
    this.propHealth.set(block.id, next);
    if (next <= 0) {
      this.destroyPropVisual(block.id, Boolean(block.explosive), {
        x: block.x,
        y: block.y,
        z: block.z,
      });
      this.pendingDestroyedProps.push(block.id);
    }
  }

  private destroyPropVisual(
    propId: string,
    explosive: boolean,
    pos: { x: number; y: number; z: number }
  ) {
    if (this.destroyedProps.has(propId)) return;
    this.destroyedProps.add(propId);
    const mesh = this.blockMeshes.get(propId);
    if (mesh) mesh.visible = false;

    const origin = new THREE.Vector3(pos.x, pos.y, pos.z);
    if (explosive) {
      this.spawnExplosionVisual("frag", origin);
      soundEngine.playExplosion("frag", pos, 0);
    } else {
      this.spawnImpactSparks(origin, "#A16207", 14);
    }
  }

  private triggerLocalHitFeedback(
    headshot: boolean,
    eliminated: boolean,
    worldPos: THREE.Vector3
  ) {
    this.hitmarkerTimer = 0.16;
    this.hitmarkerHead = headshot;
    this.hitmarkerKill = eliminated;
    soundEngine.playHitmarker(headshot, eliminated);
    this.spawnImpactSparks(
      worldPos,
      headshot ? "#FF4655" : "#F8FAFC",
      headshot ? 10 : 6
    );
  }

  private spawnBulletTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: string
  ) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.activeTracers.push({ line, life: 0.065 });
  }

  private spawnImpactSparks(
    pos: THREE.Vector3,
    colorHex: string,
    count: number
  ) {
    const maxBudget = this.settings.graphicsPreset === "Low" ? 3 : count;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const geo = new THREE.BoxGeometry(0.055, 0.055, 0.055);

    for (let i = 0; i < maxBudget; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.activeParticles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          Math.random() * 5 + 1,
          (Math.random() - 0.5) * 7
        ),
        gravity: -16,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  private spawnExplosionVisual(
    kind: "frag" | "smoke" | "flash" | "decoy",
    pos: THREE.Vector3
  ) {
    if (kind === "smoke") {
      const puffMat = new THREE.MeshStandardMaterial({
        color: "#CBD5E1",
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: 0.72,
      });
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(1.4, 12, 12),
          puffMat.clone()
        );
        puff.position.set(
          pos.x + (Math.random() - 0.5) * 3.8,
          pos.y + 1.1 + Math.random() * 1.4,
          pos.z + (Math.random() - 0.5) * 3.8
        );
        this.scene.add(puff);
        this.activeParticles.push({
          mesh: puff,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 0.5,
            0.22,
            (Math.random() - 0.5) * 0.5
          ),
          gravity: 0,
          life: 10.5,
          maxLife: 10.5,
          growRate: 0.32,
        });
      }
      return;
    }

    if (kind === "decoy") {
      this.decoyEmitters.push({
        pos: pos.clone(),
        nextBurst: 0.2,
        expiresAt: performance.now() + 9000,
      });
      return;
    }

    if (kind === "flash") {
      const eye = this.getEyePosition();
      const dist = eye.distanceTo(pos);
      let blind = 0;
      if (dist < 14) {
        const toFlash = pos.clone().sub(eye).normalize();
        const look = this.getAimDirection(0);
        const facing = Math.max(0.25, (look.dot(toFlash) + 1) / 2);
        blind = Math.min(1, (1 - dist / 14) * 1.35 * facing);
        this.flashbangWhiteout = Math.max(this.flashbangWhiteout, blind);
      }
      soundEngine.playExplosion("flash", pos, blind);
      this.spawnImpactSparks(pos, "#E0F2FE", 16);
      return;
    }

    const fireball = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 16, 16),
      new THREE.MeshBasicMaterial({
        color: "#FB923C",
        transparent: true,
        opacity: 0.9,
      })
    );
    fireball.position.copy(pos);
    this.scene.add(fireball);
    this.activeParticles.push({
      mesh: fireball,
      vel: new THREE.Vector3(0, 1.2, 0),
      gravity: 0,
      life: 0.36,
      maxLife: 0.36,
      growRate: 9.5,
    });

    this.spawnImpactSparks(pos, "#F97316", 18);
    const distToPlayer = this.pos.distanceTo(pos);
    if (distToPlayer < 16) {
      this.cameraShake = Math.max(
        this.cameraShake,
        (1 - distToPlayer / 16) * 0.14
      );
    }
  }

  private updatePlayerPhysics(dt: number) {
    if (this.health <= 0) return;

    const wantsCrouch =
      this.keys.has("KeyC") || this.keys.has("ControlLeft");
    this.crouchAmount = THREE.MathUtils.lerp(
      this.crouchAmount,
      wantsCrouch ? 1 : 0,
      dt * 12
    );

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) moveForward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) moveForward -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) moveRight += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) moveRight -= 1;

    const spec = this.getActiveWeaponSpec();
    const isSprinting =
      this.keys.has("ShiftLeft") &&
      moveForward > 0 &&
      !wantsCrouch &&
      this.adsBlend < 0.25 &&
      this.slideTimer <= 0;

    let maxSpeed = 5.1 * spec.moveSpeedMult;
    if (isSprinting) maxSpeed = 7.6 * spec.moveSpeedMult;
    else if (wantsCrouch) maxSpeed = 3.1 * spec.moveSpeedMult;
    else if (this.adsBlend > 0.5) maxSpeed = 3.5 * spec.moveSpeedMult;

    const wishDir = new THREE.Vector3();
    if (this.slideTimer > 0) {
      wishDir.copy(this.slideDir);
      maxSpeed = 9.8 * (0.45 + (this.slideTimer / 0.62) * 0.65);
    } else if (moveForward !== 0 || moveRight !== 0) {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const rgt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      wishDir
        .addScaledVector(fwd, moveForward)
        .addScaledVector(rgt, moveRight)
        .normalize();
    }

    const accel = this.grounded ? 14.5 : 4.2;
    this.vel.x = THREE.MathUtils.lerp(
      this.vel.x,
      wishDir.x * maxSpeed,
      Math.min(1, dt * accel)
    );
    this.vel.z = THREE.MathUtils.lerp(
      this.vel.z,
      wishDir.z * maxSpeed,
      Math.min(1, dt * accel)
    );

    this.vel.y -= 19.6 * dt;

    const radius = 0.42;
    const playerHeight = this.crouchAmount > 0.5 ? 1.25 : 1.78;
    const stepHeight = 0.48;

    let nextX = this.pos.x + this.vel.x * dt;
    let nextZ = this.pos.z + this.vel.z * dt;
    let nextY = this.pos.y + this.vel.y * dt;

    nextX = Math.max(
      -this.mapSpec.boundsHalfX + radius,
      Math.min(this.mapSpec.boundsHalfX - radius, nextX)
    );
    nextZ = Math.max(
      -this.mapSpec.boundsHalfZ + radius,
      Math.min(this.mapSpec.boundsHalfZ - radius, nextZ)
    );

    let floorY = 0;
    let detectedSurface: AudioSurfaceType = this.mapSpec.floorAudio;

    for (const b of this.mapSpec.blocks) {
      if (b.collidable === false) continue;
      if (b.destructible && this.destroyedProps.has(b.id)) continue;

      const minX = b.x - b.w / 2 - radius;
      const maxX = b.x + b.w / 2 + radius;
      const minZ = b.z - b.d / 2 - radius;
      const maxZ = b.z + b.d / 2 + radius;
      const blockBottom = b.y - b.h / 2;
      const blockTop = b.y + b.h / 2;

      const insideXZ =
        nextX > minX && nextX < maxX && nextZ > minZ && nextZ < maxZ;

      if (insideXZ) {
        if (
          this.pos.y >= blockTop - stepHeight &&
          nextY <= blockTop + 0.06 &&
          this.vel.y <= 0.5
        ) {
          if (blockTop > floorY) {
            floorY = blockTop;
            detectedSurface = b.audioSurface;
          }
          continue;
        }

        if (
          this.pos.y + playerHeight <= blockBottom + 0.15 &&
          nextY + playerHeight > blockBottom
        ) {
          nextY = blockBottom - playerHeight;
          this.vel.y = Math.min(0, this.vel.y);
          continue;
        }

        if (nextY < blockTop - 0.05 && nextY + playerHeight > blockBottom + 0.05) {
          const penLeft = Math.abs(nextX - minX);
          const penRight = Math.abs(maxX - nextX);
          const penFront = Math.abs(nextZ - minZ);
          const penBack = Math.abs(maxZ - nextZ);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);

          if (minPen === penLeft) {
            nextX = minX;
            this.vel.x = 0;
          } else if (minPen === penRight) {
            nextX = maxX;
            this.vel.x = 0;
          } else if (minPen === penFront) {
            nextZ = minZ;
            this.vel.z = 0;
          } else {
            nextZ = maxZ;
            this.vel.z = 0;
          }
        }
      }
    }

    if (nextY <= floorY + 0.02) {
      nextY = floorY;
      this.vel.y = 0;
      this.grounded = true;
      this.currentSurface = detectedSurface;
    } else {
      this.grounded = false;
    }

    const movedDist = Math.hypot(nextX - this.pos.x, nextZ - this.pos.z);
    this.pos.set(nextX, nextY, nextZ);

    if (this.grounded && movedDist > 0.001 && this.slideTimer <= 0) {
      this.footstepDist += movedDist;
      const strideLen = isSprinting ? 2.15 : 1.75;
      if (this.footstepDist >= strideLen) {
        this.footstepDist = 0;
        soundEngine.playFootstep(this.currentSurface, isSprinting);
      }
    }
  }

  private updateWeaponsAndAnimations(dt: number) {
    const spec = this.getActiveWeaponSpec();

    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }
    if (this.switchTimer > 0) {
      this.switchTimer = Math.max(0, this.switchTimer - dt);
    }
    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    }
    if (this.quickMeleeTimer > 0) {
      this.quickMeleeTimer = Math.max(0, this.quickMeleeTimer - dt);
    }

    if (this.mouseDownLeft && spec.automatic && !this.isReloading) {
      this.tryFireOrUseWeapon();
    }

    if (this.isReloading) {
      this.reloadElapsed += dt;
      const frac = this.reloadElapsed / Math.max(0.2, spec.reloadSec);
      if (frac >= 0.5 && this.reloadStagePlayed === 0) {
        this.reloadStagePlayed = 1;
        soundEngine.playReloadStage("in");
      } else if (frac >= 0.85 && this.reloadStagePlayed === 1) {
        this.reloadStagePlayed = 2;
        soundEngine.playReloadStage("bolt");
      }
      if (this.reloadElapsed >= spec.reloadSec) {
        const cur = this.magAmmo[spec.id] ?? 0;
        const res = this.reserveAmmo[spec.id] ?? 0;
        const needed = spec.magazineSize - cur;
        const transfer = Math.min(needed, res);
        this.magAmmo[spec.id] = cur + transfer;
        this.reserveAmmo[spec.id] = this.isPracticeRange
          ? spec.reserveAmmo
          : res - transfer;
        this.isReloading = false;
      }
    }

    const canAds =
      this.mouseDownRight &&
      !this.isReloading &&
      this.switchTimer <= 0 &&
      spec.category !== "melee" &&
      spec.category !== "throwable" &&
      this.health > 0;
    this.adsBlend = THREE.MathUtils.lerp(
      this.adsBlend,
      canAds ? 1 : 0,
      dt * 14
    );

    const targetFov = THREE.MathUtils.lerp(
      this.settings.fov,
      spec.adsFov,
      this.adsBlend
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.recoilKickPitch = THREE.MathUtils.lerp(this.recoilKickPitch, 0, dt * 11);
    this.recoilKickYaw = THREE.MathUtils.lerp(this.recoilKickYaw, 0, dt * 11);
    this.viewKickZ = THREE.MathUtils.lerp(this.viewKickZ, 0, dt * 16);
    this.boltKickZ = THREE.MathUtils.lerp(this.boltKickZ, 0, dt * 20);
    this.spreadCurrent = THREE.MathUtils.lerp(
      this.spreadCurrent,
      this.adsBlend > 0.5 ? spec.spreadAds : spec.spreadHip,
      dt * 10
    );
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 110);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 0.28);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    this.flashbangWhiteout = Math.max(0, this.flashbangWhiteout - dt * 0.42);
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.eliminationBannerTimer > 0) {
      this.eliminationBannerTimer -= dt;
      if (this.eliminationBannerTimer <= 0) this.eliminationBanner = null;
    }

    if (this.fpRig) {
      this.fpRig.container.visible = !this.thirdPerson && this.health > 0;
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      this.bobTimer += dt * (horizSpeed > 0.3 ? horizSpeed * 1.65 : 1.8);

      const bobAmp =
        horizSpeed > 0.3
          ? (1 - this.adsBlend * 0.85) * 0.011
          : 0.0025 * (1 - this.adsBlend * 0.8);
      const bobX = Math.cos(this.bobTimer) * bobAmp;
      const bobY = Math.abs(Math.sin(this.bobTimer)) * bobAmp;

      const hipPos = new THREE.Vector3(0.22, -0.2, -0.38);
      const adsPos = this.fpRig.weaponRig.adsAnchor;
      const basePos = new THREE.Vector3().lerpVectors(
        hipPos,
        adsPos,
        this.adsBlend
      );

      const switchDrop =
        this.switchTimer > 0
          ? -Math.sin((this.switchTimer / Math.max(0.2, spec.switchSec)) * Math.PI) *
            0.26
          : 0;

      this.fpRig.swayGroup.position.set(
        basePos.x + bobX,
        basePos.y - bobY + switchDrop,
        basePos.z + this.viewKickZ
      );

      let rotX = this.recoilKickPitch * 0.45;
      let rotY = 0;
      let rotZ = this.slideTimer > 0 ? -0.22 : 0;

      const magGroup = this.fpRig.weaponRig.magazine;
      const boltGroup = this.fpRig.weaponRig.bolt;
      boltGroup.position.z = this.boltKickZ;

      if (this.isReloading) {
        const p = this.reloadElapsed / Math.max(0.2, spec.reloadSec);
        rotZ = 0.42;
        rotX = 0.18;
        if (p < 0.45) {
          magGroup.position.y = -THREE.MathUtils.smoothstep(p, 0.1, 0.42) * 0.26;
        } else if (p < 0.78) {
          magGroup.position.y =
            -(1 - THREE.MathUtils.smoothstep(p, 0.45, 0.75)) * 0.26;
        } else {
          magGroup.position.y = 0;
          boltGroup.position.z =
            Math.sin(((p - 0.78) / 0.22) * Math.PI) * 0.065;
        }
      } else {
        magGroup.position.y = 0;
      }

      if (this.inspectTimer > 0) {
        const ip = 1 - this.inspectTimer / 2.0;
        rotY = Math.sin(ip * Math.PI * 2) * 0.58;
        rotZ += Math.sin(ip * Math.PI) * 0.35;
      }

      if (this.quickMeleeTimer > 0) {
        const mp = 1 - this.quickMeleeTimer / 0.36;
        this.fpRig.swayGroup.position.z -= Math.sin(mp * Math.PI) * 0.24;
        rotY -= Math.sin(mp * Math.PI) * 0.85;
        rotX -= Math.sin(mp * Math.PI) * 0.35;
      }

      this.fpRig.swayGroup.rotation.set(rotX, rotY, rotZ);
    }
  }

  private updateCameraAndCharacters(dt: number) {
    const eye = this.getEyePosition();
    // Impact shake is POSITIONAL + ROLL only — orientation must equal the
    // aim direction exactly or bullets would land off-crosshair.
    const shakePos = (Math.random() - 0.5) * this.cameraShake * 0.35;
    const shakeUp = (Math.random() - 0.5) * this.cameraShake * 0.35;
    const shakeRoll = (Math.random() - 0.5) * this.cameraShake * 0.6;
    const effPitch = Math.max(
      -1.5,
      Math.min(1.5, this.pitch + this.recoilKickPitch)
    );
    const effYaw = this.yaw + this.recoilKickYaw;
    const roll = (this.slideTimer > 0 ? -0.065 : 0) + shakeRoll;

    if (!this.thirdPerson) {
      this.camera.position.set(
        eye.x + shakePos,
        eye.y + shakeUp,
        eye.z
      );
      this.camera.rotation.set(effPitch, effYaw, roll, "YXZ");
    } else {
      const shoulderOffset = new THREE.Vector3(0.55, 0.22, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        effYaw
      );
      const pivot = eye.clone().add(shoulderOffset);
      const camBack = new THREE.Vector3(0, 0, 1)
        .applyEuler(new THREE.Euler(effPitch, effYaw, 0, "YXZ"))
        .normalize();

      let armDist = this.adsBlend > 0.5 ? 1.65 : 2.85;
      const wallCheck = raycastMapBlocks(
        this.mapSpec,
        this.destroyedProps,
        pivot.x,
        pivot.y,
        pivot.z,
        camBack.x,
        camBack.y,
        camBack.z,
        armDist
      );
      if (wallCheck) {
        armDist = Math.max(0.5, wallCheck.distance - 0.25);
      }
      this.camera.position.copy(pivot).addScaledVector(camBack, armDist);
      this.camera.position.x += shakePos;
      this.camera.position.y += shakeUp;
      this.camera.rotation.set(effPitch, effYaw, roll, "YXZ");

      if (this.localTpRig) {
        this.localTpRig.root.visible = true;
        this.localTpRig.root.position.copy(this.pos);
        this.localTpRig.root.rotation.y = this.yaw;
        animateOperatorCharacter(this.localTpRig, {
          speed: Math.hypot(this.vel.x, this.vel.z),
          stance: this.getLocalStance(),
          pitch: this.pitch,
          health: this.health,
          dt,
          cameraPos: this.camera.position,
        });
      }
    }

    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(
      this.camera.quaternion
    );
    soundEngine.updateListener(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      fwd.x,
      fwd.y,
      fwd.z
    );

    // Smoothly interpolate & animate remote players & AI bots
    for (const [, entry] of this.remoteRigs.entries()) {
      const prevPos = entry.rig.root.position.clone();
      entry.rig.root.position.lerp(entry.targetPos, Math.min(1, dt * 13));
      const moved =
        entry.rig.root.position.distanceTo(prevPos) / Math.max(0.001, dt);
      entry.lastSpeed = THREE.MathUtils.lerp(entry.lastSpeed, moved, dt * 8);

      let diff = entry.targetYaw - entry.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.rig.root.rotation.y += diff * Math.min(1, dt * 12);

      animateOperatorCharacter(entry.rig, {
        speed: entry.lastSpeed,
        stance: entry.stance,
        pitch: entry.targetPitch,
        health: entry.health,
        dt,
        cameraPos: this.camera.position,
      });
    }

    // Animate 3D Practice Range Targets + Timed Target Trial check
    const nowMs = performance.now();
    if (this.trialActive && nowMs >= this.trialEndsAtMs) {
      this.trialActive = false;
      if (this.trialScore > this.bestTrialScore) {
        this.bestTrialScore = this.trialScore;
      }
      this.eliminationBanner = `TRIAL COMPLETE // SCORE: ${this.trialScore} PTS (${this.trialBullseyes} BULLSEYES)`;
      this.eliminationBannerTimer = 4.2;
      soundEngine.playTrialCue(true);
      this.pendingTrialCompleted = {
        score: this.trialScore,
        bullseyes: this.trialBullseyes,
      };
    }

    for (const tgt of this.practiceTargets) {
      if (tgt.knockedDown && tgt.popUpAtMs > 0 && nowMs >= tgt.popUpAtMs) {
        tgt.knockedDown = false;
        tgt.popUpAtMs = 0;
        tgt.hp = tgt.spec.maxHp;
      }

      if (!tgt.knockedDown && tgt.spec.strafeSpeed) {
        tgt.phase += dt * tgt.spec.strafeSpeed;
        if (tgt.spec.strafeX) {
          tgt.rig.root.position.x =
            tgt.spec.x + Math.sin(tgt.phase) * tgt.spec.strafeX;
        }
        if (tgt.spec.strafeZ) {
          tgt.rig.root.position.z =
            tgt.spec.z + Math.cos(tgt.phase) * tgt.spec.strafeZ;
        }
      }

      animatePracticeTarget3D(tgt.rig, {
        hp: tgt.hp,
        maxHp: tgt.spec.maxHp,
        knockedDown: tgt.knockedDown,
        dt,
        cameraPos: this.camera.position,
      });
    }

    // Update floating 3D world popups
    for (let i = this.worldPopups.length - 1; i >= 0; i--) {
      const wp = this.worldPopups[i];
      wp.life -= dt;
      wp.worldPos.y += dt * 0.65;
      if (wp.life <= 0) {
        this.worldPopups.splice(i, 1);
      }
    }
  }

  private updateProjectilesAndEffects(dt: number) {
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.vel.y -= 18.0 * dt;

      const step = g.vel.clone().multiplyScalar(dt);
      const dist = step.length();
      if (dist > 0.0001) {
        const dir = step.clone().normalize();
        const hit = raycastMapBlocks(
          this.mapSpec,
          this.destroyedProps,
          g.pos.x,
          g.pos.y,
          g.pos.z,
          dir.x,
          dir.y,
          dir.z,
          dist + 0.12
        );
        if (hit) {
          g.vel.multiplyScalar(-0.45);
          g.vel.y = Math.abs(g.vel.y) * 0.6;
        } else {
          g.pos.add(step);
        }
      }

      if (g.pos.y <= 0.1) {
        g.pos.y = 0.1;
        g.vel.y = Math.abs(g.vel.y) * 0.42;
        g.vel.x *= 0.78;
        g.vel.z *= 0.78;
      }

      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;

      g.fuseLeft -= dt;
      if (g.fuseLeft <= 0) {
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
        this.spawnExplosionVisual(g.effect, g.pos);
        if (g.effect !== "flash") {
          soundEngine.playExplosion(g.effect, g.pos, 0);
        }

        // Apply grenade radial blast damage to Practice Range Targets
        if (g.isLocalOwner) {
          const wSpec = WEAPONS[g.weaponId];
          if (wSpec && wSpec.damage > 0) {
            const radius = wSpec.blastRadius ?? 8.5;
            for (const tgt of this.practiceTargets) {
              if (tgt.knockedDown) continue;
              const tPos = tgt.rig.root.position
                .clone()
                .add(new THREE.Vector3(0, 1.0, 0));
              const d = tPos.distanceTo(g.pos);
              if (d <= radius) {
                const blastDmg = (1 - d / radius) * wSpec.damage * 1.15;
                this.applyPracticeTargetDamage(tgt, blastDmg, false, tPos);
              }
            }
          }

          this.pendingExplosions.push({
            weaponId: g.weaponId,
            x: g.pos.x,
            y: g.pos.y,
            z: g.pos.z,
          });
        }
      }
    }

    const now = performance.now();
    for (let i = this.decoyEmitters.length - 1; i >= 0; i--) {
      const dec = this.decoyEmitters[i];
      if (now >= dec.expiresAt) {
        this.decoyEmitters.splice(i, 1);
        continue;
      }
      dec.nextBurst -= dt;
      if (dec.nextBurst <= 0) {
        dec.nextBurst = 0.16 + Math.random() * 0.35;
        soundEngine.playWeaponSound("ar_heavy", dec.pos, false);
        this.spawnImpactSparks(dec.pos, "#A855F7", 3);
        this.radarPings.push({
          x: dec.pos.x,
          z: dec.pos.z,
          expiresAt: now + 1100,
        });
      }
    }
    this.radarPings = this.radarPings.filter((p) => p.expiresAt > now);

    for (let i = this.activeTracers.length - 1; i >= 0; i--) {
      const tr = this.activeTracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        this.activeTracers.splice(i, 1);
      }
    }

    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const pt = this.activeParticles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.activeParticles.splice(i, 1);
        continue;
      }
      pt.vel.y += pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      if (pt.mesh.position.y < 0.04 && pt.gravity < 0) {
        pt.mesh.position.y = 0.04;
        pt.vel.y = Math.abs(pt.vel.y) * 0.35;
        pt.vel.x *= 0.7;
        pt.vel.z *= 0.7;
      }
      if (pt.growRate) {
        pt.mesh.scale.addScalar(pt.growRate * dt);
        const mat = pt.mesh.material as THREE.MeshBasicMaterial;
        if (mat.transparent) {
          mat.opacity = Math.max(0, (pt.life / pt.maxLife) * 0.65);
        }
      }
    }

    if (this.weatherPoints && this.weatherPoints.visible) {
      const attr = this.weatherPoints.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      const fallSpeed =
        this.mapSpec.weatherType === "rain"
          ? -18
          : this.mapSpec.weatherType === "embers"
            ? 1.8
            : -0.9;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + fallSpeed * dt;
        if (y < 0) y = 18;
        if (y > 18) y = 0.2;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  private getLocalStance(): string {
    if (this.health <= 0) return "dead";
    if (this.slideTimer > 0) return "slide";
    if (this.crouchAmount > 0.5) return "crouch";
    if (this.adsBlend > 0.5) return "ads";
    if (this.keys.has("ShiftLeft") && Math.hypot(this.vel.x, this.vel.z) > 5.8) {
      return "sprint";
    }
    return "stand";
  }

  private async syncWithServer() {
    if (this.disposed || this.syncInFlight) return;
    this.syncInFlight = true;

    const hitsToSend = this.pendingHits.splice(0);
    const shotsToSend = this.pendingShotsFired.splice(0);
    const grenadesToSend = this.pendingGrenadesThrown.splice(0);
    const explosionsToSend = this.pendingExplosions.splice(0);
    const propsToSend = this.pendingDestroyedProps.splice(0);
    const interactStationId = this.pendingInteractStation;
    this.pendingInteractStation = null;
    const pickupLootId = this.pendingPickupLootId;
    this.pendingPickupLootId = null;
    const botControl = this.pendingBotControl;
    this.pendingBotControl = null;
    const practiceTrialCompleted = this.pendingTrialCompleted;
    this.pendingTrialCompleted = null;
    const chatToSend = this.pendingChat.splice(0, 3);
    const voiceOutgoing = this.voiceManager ? this.voiceManager.drainOutgoing() : [];
    // Throttled voice presence heartbeat (every ~2.5s or on mute/speaking flip)
    let voiceHeartbeat: { muted: boolean; speaking: boolean; enabled: boolean } | null = null;
    if (this.voiceManager?.isEnabled()) {
      const snap = this.voiceManager.getSnapshot();
      const now = performance.now();
      if (
        now - this.lastVoiceHeartbeatAt > 2500 ||
        snap.speaking !== this.lastVoiceSpeakingSent
      ) {
        voiceHeartbeat = { muted: snap.muted, speaking: snap.speaking, enabled: true };
        this.lastVoiceHeartbeatAt = now;
        this.lastVoiceSpeakingSent = snap.speaking;
      }
    }

    try {
      const res = await fetch(`/api/rooms/${this.roomCode}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sinceEventId: this.latestEventId,
          state: {
            x: this.pos.x,
            y: this.pos.y,
            z: this.pos.z,
            yaw: this.yaw,
            pitch: this.pitch,
            stance: this.getLocalStance(),
            weaponId: this.getActiveWeaponId(),
          },
          hits: hitsToSend,
          shotsFired: shotsToSend,
          grenadesThrown: grenadesToSend,
          explosions: explosionsToSend,
          propDestroyedIds: propsToSend,
          interactStationId,
          pickupLootId,
          botControl,
          practiceTrialCompleted,
          chatMessages: chatToSend,
          voiceSignals: voiceOutgoing,
          voice: voiceHeartbeat,
        }),
      });

      if (!res.ok) return;
      const data = await res.json();

      if (data.room) {
        this.roomStatus = data.room.status;
        this.roomName = data.room.name;
        this.alphaScore = data.room.alphaScore;
        this.bravoScore = data.room.bravoScore;
        this.scoreLimit = data.room.scoreLimit;
        this.remainingSec = data.room.remainingSec;
        this.matchShareCode = data.room.matchShareCode ?? null;

        if (data.room.worldState?.botDifficulty) {
          this.botDifficulty = data.room.worldState.botDifficulty;
        }
        this.isLan = Boolean(data.room.worldState?.isLan);
        this.lanName =
          typeof data.room.worldState?.lanName === "string"
            ? data.room.worldState.lanName
            : null;
        this.network = data.room.worldState?.network === "lan" ? "lan" : "online";
        if (typeof data.room.worldState?.voiceEnabled === "boolean") {
          this.voiceEnabled = data.room.worldState.voiceEnabled;
        }

        // Authoritative battlefield loot state.
        if (Array.isArray(data.room.worldState?.lootDrops)) {
          this.lootDrops = (
            data.room.worldState.lootDrops as LootDropDTO[]
          ).filter((l) => l && typeof l.id === "string" && WEAPONS[l.primaryWeaponId]);
          this.reconcileLootMeshes();
        }

        // Server-confirmed weapon swap from a loot pickup.
        if (data.pickupConfirmed && typeof data.pickupConfirmed === "object") {
          const pc = data.pickupConfirmed as {
            lootId: string;
            weaponId: string;
            slot: "primary" | "secondary" | "melee" | "throwable";
            armorGranted: number;
          };
          const spec = WEAPONS[pc.weaponId];
          if (spec) {
            const ladderLocked =
              this.gameMode === "gun_game" &&
              (pc.slot === "primary" || pc.slot === "secondary");
            if (!ladderLocked) {
              const idx = { primary: 0, secondary: 1, melee: 2, throwable: 3 }[pc.slot];
              this.slotWeaponIds[idx] = pc.weaponId;
              if (pc.slot === "throwable") {
                this.grenadesRemaining = spec.magazineSize;
              } else {
                this.magAmmo[pc.weaponId] = spec.magazineSize;
                this.reserveAmmo[pc.weaponId] = Math.max(
                  spec.magazineSize,
                  Math.ceil(spec.reserveAmmo / 2)
                );
              }
              this.activeSlot = (idx + 1) as 1 | 2 | 3 | 4;
              this.isReloading = false;
              this.switchTimer = 0;
              this.rebuildFirstPersonWeapon();
              this.rebuildLocalThirdPersonCharacter();
            }
            this.lootToast =
              (ladderLocked ? "SALVAGED ARMOR" : `PICKED UP ${spec.name}`) +
              (pc.armorGranted > 0 ? `  •  +${pc.armorGranted} ARMOR` : "");
            this.lootToastTimer = 3.2;
            soundEngine.playReloadStage("bolt");
          }
        }

        // Server chat history (covers join + LAN context)
        if (Array.isArray(data.chatMessages)) {
          const serverChats = (data.chatMessages as Array<{
            id: number;
            type?: string;
            actorId: number;
            callsign: string;
            team: string;
            text: string;
            emoji?: string;
            scope?: "all" | "team";
            at: number;
          }>).map((c) => ({
            id: c.id,
            callsign: c.callsign,
            team: c.team,
            text: c.text,
            emoji: c.emoji,
            scope: c.scope ?? ("all" as const),
            at: c.at,
            mine: c.actorId === this.myPlayerId,
            kind: (c.type === "emoji" ? "emoji" : "chat") as "chat" | "emoji",
          }));
          // merge with optimistic local echo (dedupe by text+at proximity)
          const known = new Set(this.chatMessages.map((m) => m.id));
          for (const sc of serverChats) {
            if (!known.has(sc.id)) {
              this.chatMessages.push(sc);
            }
          }
          this.chatMessages = this.chatMessages.slice(-40);
        }

        // Incoming WebRTC voice signaling
        if (Array.isArray(data.voiceSignals) && this.voiceManager) {
          this.voiceManager.ingestSignals(
            data.voiceSignals as Array<{
              id: number;
              actorId: number;
              fromPlayerId?: number;
              fromCallsign?: string;
              toPlayerId?: number | null;
              kind: "offer" | "answer" | "ice" | "bye";
              sdp?: string;
              sdpType?: string;
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ice?: any;
            }>
          );
        }

        if (data.room.worldState?.zones) {
          this.zones = data.room.worldState.zones;
          for (const z of this.zones) {
            const ring = this.zoneRings.get(z.id);
            if (ring) {
              const mat = ring.material as THREE.MeshBasicMaterial;
              mat.color.set(
                z.owner === "alpha"
                  ? "#00E5FF"
                  : z.owner === "bravo"
                    ? "#FF4655"
                    : "#94A3B8"
              );
            }
          }
        }

        if (Array.isArray(data.room.worldState?.destroyedProps)) {
          for (const pid of data.room.worldState.destroyedProps) {
            if (!this.destroyedProps.has(pid)) {
              const blk = this.mapSpec.blocks.find((b) => b.id === pid);
              if (blk) {
                this.destroyPropVisual(pid, Boolean(blk.explosive), blk);
              }
            }
          }
        }
      }

      if (data.me) {
        const prevHp = this.health;
        this.health = data.me.health;
        this.armor = data.me.armor;
        this.myTeam = data.me.team;
        this.myStreak = data.me.streak;
        this.respawnAtMs = data.me.respawnAtMs || 0;

        if (this.health < prevHp) {
          this.damageFlash = Math.min(1, this.damageFlash + 0.65);
          this.cameraShake = Math.max(this.cameraShake, 0.045);
        }

        if (data.justRespawned) {
          this.pos.set(data.me.posX, data.me.posY, data.me.posZ);
          this.vel.set(0, 0, 0);
          this.yaw = data.me.yaw;
          this.resetAllAmmo();
        }

        if (
          this.gameMode === "gun_game" &&
          data.me.gunGameTier !== this.gunGameTier
        ) {
          this.gunGameTier = data.me.gunGameTier;
          const nextWpn =
            GUN_GAME_LADDER[
              Math.min(GUN_GAME_LADDER.length - 1, this.gunGameTier)
            ];
          this.slotWeaponIds[0] = nextWpn;
          this.activeSlot = 1;
          this.resetAllAmmo();
          this.rebuildFirstPersonWeapon();
          this.rebuildLocalThirdPersonCharacter();
        }
      }

      if (Array.isArray(data.confirmedHits)) {
        for (const ch of data.confirmedHits) {
          if (ch.eliminated) {
            this.hitmarkerTimer = 0.28;
            this.hitmarkerKill = true;
            soundEngine.playHitmarker(Boolean(ch.headshot), true);
          }
        }
      }

      if (Array.isArray(data.players)) {
        this.syncedPlayers = data.players;
        const activeIds = new Set<number>();

        for (const p of data.players as SyncedPlayerDTO[]) {
          if (p.playerId === this.myPlayerId) continue;
          activeIds.add(p.playerId);

          let entry = this.remoteRigs.get(p.playerId);
          if (!entry || entry.rig.equippedWeaponId !== p.activeWeaponId) {
            if (entry) this.scene.remove(entry.rig.root);
            const rig = buildOperatorCharacter3D(
              p.operatorId,
              p.skinId,
              p.activeWeaponId,
              p.callsign,
              p.team,
              p.isBot
            );
            rig.root.position.set(p.posX, p.posY, p.posZ);
            rig.root.rotation.y = p.yaw;
            this.scene.add(rig.root);
            entry = {
              rig,
              targetPos: new THREE.Vector3(p.posX, p.posY, p.posZ),
              targetYaw: p.yaw,
              targetPitch: p.pitch,
              stance: p.stance,
              health: p.health,
              lastSpeed: 0,
            };
            this.remoteRigs.set(p.playerId, entry);
          } else {
            const jumpDist = entry.targetPos.distanceTo(
              new THREE.Vector3(p.posX, p.posY, p.posZ)
            );
            entry.targetPos.set(p.posX, p.posY, p.posZ);
            if (jumpDist > 12) {
              entry.rig.root.position.copy(entry.targetPos);
            }
            entry.targetYaw = p.yaw;
            entry.targetPitch = p.pitch;
            entry.stance = p.stance;
            entry.health = p.health;
          }
        }

        for (const [pid, entry] of this.remoteRigs.entries()) {
          if (!activeIds.has(pid)) {
            this.scene.remove(entry.rig.root);
            this.remoteRigs.delete(pid);
          }
        }
      }

      if (Array.isArray(data.events)) {
        const voiceStatuses: Array<{ actorId: number; muted?: boolean; speaking?: boolean }> = [];
        for (const ev of data.events) {
          if (ev.id > this.latestEventId) this.latestEventId = ev.id;

          if (ev.eventType === "chat" || ev.eventType === "emoji") {
            const pl = (ev.payloadJson || {}) as {
              callsign?: string;
              team?: string;
              text?: string;
              emoji?: string;
              scope?: string;
              at?: number;
            };
            if (pl.scope === "team" && pl.team !== this.myTeam) continue;
            if (ev.actorId === this.myPlayerId) continue; // already echoed
            this.chatMessages.push({
              id: ev.id,
              callsign: String(pl.callsign ?? "OPERATOR"),
              team: String(pl.team ?? "solo"),
              text: String(pl.text ?? ""),
              emoji: typeof pl.emoji === "string" ? pl.emoji : undefined,
              scope: pl.scope === "team" ? "team" : "all",
              at: Number(pl.at ?? Date.now()),
              mine: false,
              kind: ev.eventType === "emoji" ? "emoji" : "chat",
            });
            this.chatMessages = this.chatMessages.slice(-40);
            soundEngine.playUiClick(false);
          } else if (ev.eventType === "voice_status") {
            const pl = (ev.payloadJson || {}) as { muted?: boolean; speaking?: boolean };
            voiceStatuses.push({ actorId: ev.actorId, muted: pl.muted, speaking: pl.speaking });
          } else if (ev.eventType === "kill") {
            const pl = ev.payloadJson || {};
            this.killFeed.unshift({
              id: ev.id,
              killerName: String(pl.killerName || "OPERATOR"),
              victimName: String(pl.victimName || "TARGET"),
              killerTeam: String(pl.killerTeam || "solo"),
              victimTeam: String(pl.victimTeam || "solo"),
              weaponName: String(pl.weaponName || "WEAPON"),
              headshot: Boolean(ev.headshot),
              timestamp: Date.now(),
            });
            this.killFeed = this.killFeed.slice(0, 6);

            if (ev.actorId === this.myPlayerId) {
              this.eliminationBanner = `ELIMINATED ${pl.victimName}${ev.headshot ? " // HEADSHOT" : ""}`;
              this.eliminationBannerTimer = 2.6;
            }
          } else if (
            ev.eventType === "fire" &&
            ev.actorId !== this.myPlayerId
          ) {
            const pl = ev.payloadJson || {};
            const start = new THREE.Vector3(
              Number(pl.ox ?? 0),
              Number(pl.oy ?? 1.4),
              Number(pl.oz ?? 0)
            );
            const end = new THREE.Vector3(
              Number(pl.tx ?? 0),
              Number(pl.ty ?? 1.4),
              Number(pl.tz ?? 0)
            );
            this.spawnBulletTracer(start, end, "#FF6B6B");
            const wSpec = WEAPONS[String(ev.weaponId)] ?? WEAPONS.ar_vanguard;
            soundEngine.playWeaponSound(wSpec.soundProfile, start, false);
            this.radarPings.push({
              x: start.x,
              z: start.z,
              expiresAt: performance.now() + 1400,
            });
          } else if (
            ev.eventType === "grenade" &&
            ev.actorId !== this.myPlayerId
          ) {
            const pl = ev.payloadJson || {};
            const wSpec = WEAPONS[String(ev.weaponId)] ?? WEAPONS.nade_frag;
            this.spawnGrenadeEntity(
              wSpec.id,
              wSpec.throwableEffect ?? "frag",
              new THREE.Vector3(
                Number(pl.ox ?? 0),
                Number(pl.oy ?? 1.5),
                Number(pl.oz ?? 0)
              ),
              new THREE.Vector3(
                Number(pl.vx ?? 0),
                Number(pl.vy ?? 4),
                Number(pl.vz ?? 0)
              ),
              wSpec.fuseSec ?? 2.0,
              false
            );
          } else if (ev.eventType === "loot_spawn") {
            // Fresh battlefield loot pings the radar so fighters can contest it.
            const pl = (ev.payloadJson || {}) as { x?: unknown; z?: unknown };
            const lx = Number(pl.x);
            const lz = Number(pl.z);
            if (Number.isFinite(lx) && Number.isFinite(lz)) {
              this.radarPings.push({
                x: lx,
                z: lz,
                expiresAt: performance.now() + 4000,
              });
            }
          } else if (ev.eventType === "loot_pickup") {
            const pl = (ev.payloadJson || {}) as {
              callsign?: unknown;
              weaponName?: unknown;
            };
            if (ev.actorId !== this.myPlayerId) {
              this.killFeed.unshift({
                id: ev.id,
                killerName: String(pl.callsign ?? "OPERATOR"),
                victimName: `+${String(pl.weaponName ?? "LOOT")}`,
                killerTeam: "alpha",
                victimTeam: "solo",
                weaponName: "📦 LOOT",
                headshot: false,
                timestamp: Date.now(),
              });
              this.killFeed = this.killFeed.slice(0, 6);
            }
          }
        }
        if (voiceStatuses.length > 0 && this.voiceManager) {
          this.voiceManager.applyVoiceStatuses(voiceStatuses);
        }
        // Keep WebRTC roster fresh so distant players can hear each other
        if (this.voiceManager?.isEnabled()) {
          const remotes = this.syncedPlayers
            .filter((p) => !p.isBot && p.playerId !== this.myPlayerId)
            .map((p) => ({ playerId: p.playerId, callsign: p.callsign }));
          this.voiceManager.reconcileRoster(remotes);
        }
      }
    } catch {
      // Continues local prediction seamlessly
    } finally {
      this.syncInFlight = false;
    }
  }

  private getInteractPrompt(): string | null {
    if (this.health <= 0) return null;
    const loot = this.nearestLoot();
    if (loot) {
      const spec = WEAPONS[loot.primaryWeaponId];
      return `PICK UP ${spec ? spec.name : "LOOT"}${loot.armor > 0 ? ` +${loot.armor} ARMOR` : ""} [E]`;
    }
    for (const st of this.stationsList) {
      if (Math.hypot(this.pos.x - st.x, this.pos.z - st.z) <= 4.4) {
        return st.label;
      }
    }
    return null;
  }

  private emitHudState(nowMs: number) {
    const spec = this.getActiveWeaponSpec();
    const respawnRem =
      this.health <= 0 && this.respawnAtMs > Date.now()
        ? Math.max(0, (this.respawnAtMs - Date.now()) / 1000)
        : 0;

    // Project 3D Floating Popups to 2D Screen Percentages
    const floatingPopups: FloatingPopupDTO[] = [];
    for (const wp of this.worldPopups) {
      const projected = wp.worldPos.clone().project(this.camera);
      if (projected.z > -1 && projected.z < 1) {
        const xPct = (projected.x * 0.5 + 0.5) * 100;
        const yPct = (-projected.y * 0.5 + 0.5) * 100;
        if (xPct >= 4 && xPct <= 96 && yPct >= 4 && yPct <= 96) {
          floatingPopups.push({
            id: wp.id,
            text: wp.text,
            subtext: wp.subtext,
            xPct,
            yPct,
            isCrit: wp.isCrit,
          });
        }
      }
    }

    const accuracyPct =
      this.practiceShotsFired > 0
        ? Math.min(
            100,
            Math.round((this.practiceShotsHit / this.practiceShotsFired) * 100)
          )
        : 100;

    const botCount = this.syncedPlayers.filter((p) => p.isBot).length;

    this.onHudUpdate({
      health: this.health,
      armor: this.armor,
      ammoInMag: this.magAmmo[spec.id] ?? 0,
      reserveAmmo: this.reserveAmmo[spec.id] ?? 0,
      grenadesCount: this.grenadesRemaining,
      activeSlot: this.activeSlot,
      weapon: spec,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? Math.min(1, this.reloadElapsed / Math.max(0.2, spec.reloadSec))
        : 0,
      isAds: this.adsBlend > 0.5,
      thirdPerson: this.thirdPerson,
      crosshairSpread: this.spreadCurrent,
      crosshairPx: this.computeCrosshairPx(),
      hitmarker: {
        active: this.hitmarkerTimer > 0,
        headshot: this.hitmarkerHead,
        kill: this.hitmarkerKill,
      },
      damageFlash: this.damageFlash,
      flashbangWhiteout: this.flashbangWhiteout,
      interactPrompt: this.getInteractPrompt(),
      respawnRemainingSec: respawnRem,
      pointerLocked: this.pointerLocked,
      fps: this.currentFps,
      roomStatus: this.roomStatus,
      roomCode: this.roomCode,
      roomName: this.roomName,
      mapId: this.mapSpec.id,
      gameMode: this.gameMode,
      isPracticeRange: this.isPracticeRange,
      isLan: this.isLan,
      lanName: this.lanName,
      network: this.network,
      voiceEnabled: this.voiceEnabled,
      allowPracticeBots: this.allowPracticeBots,
      botDifficulty: this.botDifficulty,
      botCount,
      chatMessages: [...this.chatMessages],
      voice: {
        enabled: this.voiceMic.enabled,
        muted: this.voiceMic.muted,
        speaking: this.voiceMic.speaking,
        level: this.voiceMic.level,
        peers: [...this.voicePeers],
      },
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      scoreLimit: this.scoreLimit,
      remainingSec: this.remainingSec,
      gunGameTier: this.gunGameTier,
      zones: this.zones,
      players: this.syncedPlayers,
      myPlayerId: this.myPlayerId,
      myTeam: this.myTeam,
      myStreak: this.myStreak,
      killFeed: this.killFeed.filter((k) => Date.now() - k.timestamp < 7500),
      eliminationBanner: this.eliminationBanner,
      matchShareCode: this.matchShareCode,
      localPos: { x: this.pos.x, z: this.pos.z, yaw: this.yaw },
      radarPings: this.radarPings.filter((p) => p.expiresAt > nowMs),
      targetCoords: this.practiceTargets.map((t) => ({
        x: t.rig.root.position.x,
        z: t.rig.root.position.z,
        knockedDown: t.knockedDown,
      })),
      practice: {
        active: this.isPracticeRange,
        rangeScore: this.rangeScore,
        targetsDestroyed: this.targetsDestroyed,
        bullseyes: this.practiceBullseyes,
        shotsFired: this.practiceShotsFired,
        shotsHit: this.practiceShotsHit,
        accuracyPct,
        lastHitDamage: this.lastHitDamage,
        comboStreak:
          nowMs - this.lastTargetHitAtMs < 3800 ? this.targetComboStreak : 0,
        trialActive: this.trialActive,
        trialRemainingSec: this.trialActive
          ? Math.max(0, (this.trialEndsAtMs - nowMs) / 1000)
          : 0,
        trialScore: this.trialScore,
        bestTrialScore: this.bestTrialScore,
        standingTargetsCount: this.practiceTargets.filter((t) => !t.knockedDown)
          .length,
        totalTargetsCount: this.practiceTargets.length,
      },
      floatingPopups,
      lootDrops: [...this.lootDrops],
      lootToast: this.lootToast,
    });
  }

  private loop = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.updatePlayerPhysics(dt);
    this.updateWeaponsAndAnimations(dt);
    this.updateCameraAndCharacters(dt);
    this.updateProjectilesAndEffects(dt);
    this.updateLootVisuals(dt, now);

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (!this.thirdPerson && this.health > 0) {
      this.renderer.clearDepth();
      this.renderer.render(this.fpScene, this.fpCamera);
    }

    if (now - this.lastHudEmitMs >= 45) {
      this.lastHudEmitMs = now;
      this.emitHudState(now);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.syncIntervalId) clearInterval(this.syncIntervalId);
    try {
      this.voiceManager?.destroy();
    } catch {
      // ignore
    }
    this.voiceManager = null;
    this.unbindEvents();
    soundEngine.stopAmbient();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.renderer.dispose();
  }
}
