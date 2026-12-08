export type WeaponCategory =
  | "assault_rifle"
  | "smg"
  | "sniper"
  | "shotgun"
  | "pistol"
  | "lmg"
  | "melee"
  | "throwable";

export type WeaponSlot = "primary" | "secondary" | "melee" | "throwable";

export interface WeaponSpec {
  id: string;
  name: string;
  codeName: string;
  category: WeaponCategory;
  slot: WeaponSlot;
  description: string;
  damage: number;
  headshotMult: number;
  armorPenetration: number; // 0..1 fraction of damage bypassing armor
  fireRateRpm: number;
  automatic: boolean;
  magazineSize: number;
  reserveAmmo: number;
  reloadSec: number;
  switchSec: number;
  rangeMeters: number;
  pellets: number;
  spreadHip: number;
  spreadAds: number;
  adsFov: number;
  recoilVertical: number;
  recoilHorizontal: number;
  moveSpeedMult: number;
  throwVelocity?: number;
  blastRadius?: number;
  fuseSec?: number;
  throwableEffect?: "frag" | "smoke" | "flash" | "decoy";
  meleeStyle?: "knife" | "baton" | "katana" | "sledge" | "axe" | "karambit";
  soundProfile:
    | "ar_heavy"
    | "ar_tac"
    | "smg_fast"
    | "sniper_bolt"
    | "dmr"
    | "shotgun"
    | "pistol"
    | "magnum"
    | "lmg"
    | "blade"
    | "blunt"
    | "grenade";
  unlockLevel: number;
}

export const WEAPONS: Record<string, WeaponSpec> = {
  // ASSAULT RIFLES
  ar_vanguard: {
    id: "ar_vanguard",
    name: "VXR-47 VANGUARD",
    codeName: "VXR-47",
    category: "assault_rifle",
    slot: "primary",
    description:
      "Hard-hitting 7.62mm modular assault rifle engineered for mid-range lethality and controllable vertical climb.",
    damage: 28,
    headshotMult: 1.65,
    armorPenetration: 0.65,
    fireRateRpm: 640,
    automatic: true,
    magazineSize: 30,
    reserveAmmo: 150,
    reloadSec: 2.1,
    switchSec: 0.45,
    rangeMeters: 85,
    pellets: 1,
    spreadHip: 0.032,
    spreadAds: 0.0045,
    adsFov: 56,
    recoilVertical: 0.021,
    recoilHorizontal: 0.008,
    moveSpeedMult: 0.95,
    soundProfile: "ar_heavy",
    unlockLevel: 1,
  },
  ar_phantom: {
    id: "ar_phantom",
    name: "KINETIC M4-S",
    codeName: "M4-S",
    category: "assault_rifle",
    slot: "primary",
    description:
      "Suppressed tactical carbine with superior fire rate, crisp ADS handling, and low horizontal drift.",
    damage: 24,
    headshotMult: 1.6,
    armorPenetration: 0.6,
    fireRateRpm: 760,
    automatic: true,
    magazineSize: 32,
    reserveAmmo: 160,
    reloadSec: 1.9,
    switchSec: 0.4,
    rangeMeters: 78,
    pellets: 1,
    spreadHip: 0.028,
    spreadAds: 0.0035,
    adsFov: 58,
    recoilVertical: 0.017,
    recoilHorizontal: 0.006,
    moveSpeedMult: 0.97,
    soundProfile: "ar_tac",
    unlockLevel: 1,
  },

  // SUBMACHINE GUNS
  smg_vector: {
    id: "smg_vector",
    name: "VIPER-9 PDW",
    codeName: "VIPER-9",
    category: "smg",
    slot: "primary",
    description:
      "Blistering 1,000 RPM recoil-mitigated submachine gun built to dominate tight corridors and aggressive slides.",
    damage: 19,
    headshotMult: 1.45,
    armorPenetration: 0.48,
    fireRateRpm: 980,
    automatic: true,
    magazineSize: 34,
    reserveAmmo: 170,
    reloadSec: 1.65,
    switchSec: 0.32,
    rangeMeters: 42,
    pellets: 1,
    spreadHip: 0.02,
    spreadAds: 0.006,
    adsFov: 64,
    recoilVertical: 0.015,
    recoilHorizontal: 0.011,
    moveSpeedMult: 1.04,
    soundProfile: "smg_fast",
    unlockLevel: 1,
  },
  smg_stinger: {
    id: "smg_stinger",
    name: "MPX-7 STINGER",
    codeName: "MPX-7",
    category: "smg",
    slot: "primary",
    description:
      "Armor-piercing 5.7mm personal defense SMG bridging close-quarters agility with mid-lane accuracy.",
    damage: 22,
    headshotMult: 1.5,
    armorPenetration: 0.62,
    fireRateRpm: 830,
    automatic: true,
    magazineSize: 30,
    reserveAmmo: 150,
    reloadSec: 1.75,
    switchSec: 0.34,
    rangeMeters: 52,
    pellets: 1,
    spreadHip: 0.022,
    spreadAds: 0.005,
    adsFov: 62,
    recoilVertical: 0.016,
    recoilHorizontal: 0.008,
    moveSpeedMult: 1.03,
    soundProfile: "smg_fast",
    unlockLevel: 2,
  },

  // SNIPER RIFLES
  sr_titan: {
    id: "sr_titan",
    name: "TITAN .50 AMR",
    codeName: "TITAN .50",
    category: "sniper",
    slot: "primary",
    description:
      "High-caliber bolt-action anti-materiel sniper rifle delivering devastating upper-torso and headshot eliminations.",
    damage: 102,
    headshotMult: 2.2,
    armorPenetration: 0.92,
    fireRateRpm: 48,
    automatic: false,
    magazineSize: 6,
    reserveAmmo: 36,
    reloadSec: 2.85,
    switchSec: 0.62,
    rangeMeters: 180,
    pellets: 1,
    spreadHip: 0.085,
    spreadAds: 0.0005,
    adsFov: 26,
    recoilVertical: 0.085,
    recoilHorizontal: 0.014,
    moveSpeedMult: 0.88,
    soundProfile: "sniper_bolt",
    unlockLevel: 1,
  },
  sr_lynx: {
    id: "sr_lynx",
    name: "LYNX DMR-14",
    codeName: "LYNX-14",
    category: "sniper",
    slot: "primary",
    description:
      "Semi-automatic precision marksman rifle rewarding rapid two-tap pacing across long sightlines.",
    damage: 54,
    headshotMult: 1.85,
    armorPenetration: 0.78,
    fireRateRpm: 210,
    automatic: false,
    magazineSize: 12,
    reserveAmmo: 72,
    reloadSec: 2.25,
    switchSec: 0.5,
    rangeMeters: 140,
    pellets: 1,
    spreadHip: 0.055,
    spreadAds: 0.0012,
    adsFov: 36,
    recoilVertical: 0.042,
    recoilHorizontal: 0.009,
    moveSpeedMult: 0.92,
    soundProfile: "dmr",
    unlockLevel: 3,
  },

  // SHOTGUNS
  sg_breacher: {
    id: "sg_breacher",
    name: "CERBERUS-12",
    codeName: "CERBERUS",
    category: "shotgun",
    slot: "primary",
    description:
      "Tactical 12-gauge pump combat shotgun firing 8 high-velocity tungsten pellets for decisive breach control.",
    damage: 15, // x8 pellets = 120 max close-range
    headshotMult: 1.35,
    armorPenetration: 0.52,
    fireRateRpm: 78,
    automatic: false,
    magazineSize: 8,
    reserveAmmo: 48,
    reloadSec: 2.4,
    switchSec: 0.45,
    rangeMeters: 26,
    pellets: 8,
    spreadHip: 0.062,
    spreadAds: 0.038,
    adsFov: 64,
    recoilVertical: 0.065,
    recoilHorizontal: 0.018,
    moveSpeedMult: 0.98,
    soundProfile: "shotgun",
    unlockLevel: 1,
  },
  sg_auto: {
    id: "sg_auto",
    name: "HAVOC AA-8",
    codeName: "HAVOC-8",
    category: "shotgun",
    slot: "primary",
    description:
      "Drum-fed automatic room-clearing shotgun built for relentless multi-target pressure inside hardpoints.",
    damage: 11, // x7 pellets = 77 per shell
    headshotMult: 1.3,
    armorPenetration: 0.45,
    fireRateRpm: 240,
    automatic: true,
    magazineSize: 12,
    reserveAmmo: 60,
    reloadSec: 2.65,
    switchSec: 0.5,
    rangeMeters: 22,
    pellets: 7,
    spreadHip: 0.072,
    spreadAds: 0.048,
    adsFov: 65,
    recoilVertical: 0.045,
    recoilHorizontal: 0.016,
    moveSpeedMult: 0.94,
    soundProfile: "shotgun",
    unlockLevel: 4,
  },

  // LIGHT MACHINE GUNS
  lmg_vulcan: {
    id: "lmg_vulcan",
    name: "VULCAN MG-88",
    codeName: "VULCAN-88",
    category: "lmg",
    slot: "primary",
    description:
      "Belt-fed 80-round squad automatic LMG engineered for sustained lane suppression and cover destruction.",
    damage: 30,
    headshotMult: 1.55,
    armorPenetration: 0.72,
    fireRateRpm: 600,
    automatic: true,
    magazineSize: 80,
    reserveAmmo: 240,
    reloadSec: 3.4,
    switchSec: 0.65,
    rangeMeters: 95,
    pellets: 1,
    spreadHip: 0.048,
    spreadAds: 0.006,
    adsFov: 56,
    recoilVertical: 0.023,
    recoilHorizontal: 0.012,
    moveSpeedMult: 0.86,
    soundProfile: "lmg",
    unlockLevel: 1,
  },

  // PISTOLS (SECONDARY)
  pi_talon: {
    id: "pi_talon",
    name: "TALON P22",
    codeName: "TALON",
    category: "pistol",
    slot: "secondary",
    description:
      "Lightning-fast match-grade 9mm sidearm with instant draw speed for clutch finishes.",
    damage: 26,
    headshotMult: 1.75,
    armorPenetration: 0.5,
    fireRateRpm: 420,
    automatic: false,
    magazineSize: 15,
    reserveAmmo: 90,
    reloadSec: 1.35,
    switchSec: 0.22,
    rangeMeters: 48,
    pellets: 1,
    spreadHip: 0.02,
    spreadAds: 0.004,
    adsFov: 66,
    recoilVertical: 0.022,
    recoilHorizontal: 0.006,
    moveSpeedMult: 1.05,
    soundProfile: "pistol",
    unlockLevel: 1,
  },
  pi_judge: {
    id: "pi_judge",
    name: "EXECUTIONER .44",
    codeName: "EXEC .44",
    category: "pistol",
    slot: "secondary",
    description:
      "Heavy six-shot magnum revolver rewarding pinpoint precision with devastating stopping power.",
    damage: 62,
    headshotMult: 2.1,
    armorPenetration: 0.8,
    fireRateRpm: 165,
    automatic: false,
    magazineSize: 6,
    reserveAmmo: 42,
    reloadSec: 2.0,
    switchSec: 0.3,
    rangeMeters: 65,
    pellets: 1,
    spreadHip: 0.032,
    spreadAds: 0.0025,
    adsFov: 62,
    recoilVertical: 0.062,
    recoilHorizontal: 0.012,
    moveSpeedMult: 1.02,
    soundProfile: "magnum",
    unlockLevel: 2,
  },

  // MELEE WEAPONS
  melee_knife: {
    id: "melee_knife",
    name: "SPECTER K-9 KNIFE",
    codeName: "K-9 KNIFE",
    category: "melee",
    slot: "melee",
    description:
      "Reverse-grip titanium combat knife offering maximum sprint agility and rapid close-quarters slashes.",
    damage: 68,
    headshotMult: 1.5,
    armorPenetration: 0.85,
    fireRateRpm: 135,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.2,
    rangeMeters: 2.7,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.01,
    recoilHorizontal: 0.01,
    moveSpeedMult: 1.1,
    meleeStyle: "knife",
    soundProfile: "blade",
    unlockLevel: 1,
  },
  melee_baton: {
    id: "melee_baton",
    name: "SHOCK-BATON X2",
    codeName: "X2 BATON",
    category: "melee",
    slot: "melee",
    description:
      "Collapsible arc-charged tactical baton delivering high-voltage kinetic strikes through heavy armor.",
    damage: 78,
    headshotMult: 1.4,
    armorPenetration: 0.92,
    fireRateRpm: 112,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 3.0,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.015,
    recoilHorizontal: 0.012,
    moveSpeedMult: 1.07,
    meleeStyle: "baton",
    soundProfile: "blunt",
    unlockLevel: 1,
  },
  melee_katana: {
    id: "melee_katana",
    name: "KURO-BLADE ZERO",
    codeName: "KURO-ZERO",
    category: "melee",
    slot: "melee",
    description:
      "Forged carbon-crystalline katana blade with extended lunge reach and lethal sweeping arc.",
    damage: 96,
    headshotMult: 1.5,
    armorPenetration: 0.9,
    fireRateRpm: 88,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.32,
    rangeMeters: 3.55,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.018,
    recoilHorizontal: 0.02,
    moveSpeedMult: 1.06,
    meleeStyle: "katana",
    soundProfile: "blade",
    unlockLevel: 2,
  },
  melee_sledge: {
    id: "melee_sledge",
    name: "BREACHER MAUL",
    codeName: "MAUL",
    category: "melee",
    slot: "melee",
    description:
      "Two-handed kinetic warhammer capable of one-hit crushing eliminations and instant prop destruction.",
    damage: 135,
    headshotMult: 1.3,
    armorPenetration: 0.98,
    fireRateRpm: 56,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.42,
    rangeMeters: 3.3,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.03,
    recoilHorizontal: 0.02,
    moveSpeedMult: 0.98,
    meleeStyle: "sledge",
    soundProfile: "blunt",
    unlockLevel: 3,
  },
  melee_axe: {
    id: "melee_axe",
    name: "RAZOR-6 TOMAHAWK",
    codeName: "RAZOR-6",
    category: "melee",
    slot: "melee",
    description:
      "Balanced breaching tomahawk with a honed beard axe head — fast chops that bleed through light armor.",
    damage: 88,
    headshotMult: 1.55,
    armorPenetration: 0.88,
    fireRateRpm: 95,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.28,
    rangeMeters: 3.1,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.016,
    recoilHorizontal: 0.014,
    moveSpeedMult: 1.08,
    meleeStyle: "axe",
    soundProfile: "blade",
    unlockLevel: 2,
  },
  melee_karambit: {
    id: "melee_karambit",
    name: "WIDOWMAKER KARAMBIT",
    codeName: "WIDOW",
    category: "melee",
    slot: "melee",
    description:
      "Curved quick-draw karambit with finger ring — the fastest melee in the arsenal for relentless close-quarters shredding.",
    damage: 58,
    headshotMult: 1.7,
    armorPenetration: 0.82,
    fireRateRpm: 170,
    automatic: false,
    magazineSize: 1,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.18,
    rangeMeters: 2.4,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0.008,
    recoilHorizontal: 0.008,
    moveSpeedMult: 1.12,
    meleeStyle: "karambit",
    soundProfile: "blade",
    unlockLevel: 3,
  },

  // THROWABLES
  nade_frag: {
    id: "nade_frag",
    name: "M67 FRAG GRENADE",
    codeName: "FRAG",
    category: "throwable",
    slot: "throwable",
    description:
      "Physics-bouncing fragmentation grenade delivering lethal radial blast damage and shrapnel shockwaves.",
    damage: 135,
    headshotMult: 1.0,
    armorPenetration: 0.75,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 8.5,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 21,
    blastRadius: 8.5,
    fuseSec: 2.4,
    throwableEffect: "frag",
    soundProfile: "grenade",
    unlockLevel: 1,
  },
  nade_smoke: {
    id: "nade_smoke",
    name: "VORTEX SMOKE",
    codeName: "SMOKE",
    category: "throwable",
    slot: "throwable",
    description:
      "Deploys a dense volumetric aerosol smoke screen to block sniper sightlines and cover objective captures.",
    damage: 0,
    headshotMult: 1.0,
    armorPenetration: 0,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 7.5,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 20,
    blastRadius: 7.5,
    fuseSec: 1.6,
    throwableEffect: "smoke",
    soundProfile: "grenade",
    unlockLevel: 1,
  },
  nade_flash: {
    id: "nade_flash",
    name: "NOVA FLASHBANG",
    codeName: "FLASH",
    category: "throwable",
    slot: "throwable",
    description:
      "Detonates a 7-million-candela magnesium flash and acoustic concussive wave that blinds nearby opponents.",
    damage: 12,
    headshotMult: 1.0,
    armorPenetration: 1.0,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 11,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 22,
    blastRadius: 11,
    fuseSec: 1.5,
    throwableEffect: "flash",
    soundProfile: "grenade",
    unlockLevel: 1,
  },
  nade_decoy: {
    id: "nade_decoy",
    name: "ECHO DECOY",
    codeName: "DECOY",
    category: "throwable",
    slot: "throwable",
    description:
      "Acoustic hologram emitter simulating realistic spatial gunfire bursts and false enemy signatures on radar.",
    damage: 5,
    headshotMult: 1.0,
    armorPenetration: 0.5,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 12,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 21,
    blastRadius: 12,
    fuseSec: 1.2,
    throwableEffect: "decoy",
    soundProfile: "grenade",
    unlockLevel: 2,
  },
  nade_incendiary: {
    id: "nade_incendiary",
    name: "DRAGONBREATH INCENDIARY",
    codeName: "DRAGON",
    category: "throwable",
    slot: "throwable",
    description:
      "Thermite-charged incendiary canister that erupts in a searing fireball — slightly smaller blast than a frag, but it cooks off faster.",
    damage: 95,
    headshotMult: 1.0,
    armorPenetration: 0.85,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 7.5,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 21,
    blastRadius: 7.0,
    fuseSec: 1.8,
    throwableEffect: "frag",
    soundProfile: "grenade",
    unlockLevel: 2,
  },
  nade_concussion: {
    id: "nade_concussion",
    name: "THUMPER CONCUSSION",
    codeName: "THUMPER",
    category: "throwable",
    slot: "throwable",
    description:
      "Dual-charge concussion device — a blinding flash plus a bone-rattling pressure wave that wounds anyone caught in the open.",
    damage: 40,
    headshotMult: 1.0,
    armorPenetration: 1.0,
    fireRateRpm: 45,
    automatic: false,
    magazineSize: 2,
    reserveAmmo: 0,
    reloadSec: 0,
    switchSec: 0.25,
    rangeMeters: 10,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 75,
    recoilVertical: 0,
    recoilHorizontal: 0,
    moveSpeedMult: 1.02,
    throwVelocity: 22,
    blastRadius: 9.0,
    fuseSec: 1.3,
    throwableEffect: "flash",
    soundProfile: "grenade",
    unlockLevel: 3,
  },
};

export const GUN_GAME_LADDER: string[] = [
  "ar_vanguard",
  "smg_vector",
  "sg_breacher",
  "ar_phantom",
  "lmg_vulcan",
  "smg_stinger",
  "sr_lynx",
  "sg_auto",
  "sr_titan",
  "pi_judge",
  "pi_talon",
  "melee_katana",
];

export interface OperatorSpec {
  id: string;
  name: string;
  role: string;
  division: string;
  bio: string;
  visorColor: string;
  armorBuild: "agile" | "heavy" | "balanced" | "stealth";
  creditCost: number;
}

export const OPERATORS: OperatorSpec[] = [
  {
    id: "specter",
    name: "SPECTER",
    role: "Recon Infiltrator",
    division: "Task Force Nightfall",
    bio: "Former black-site pathfinder equipped with quad-spectrum tactical optics and low-signature composite weave.",
    visorColor: "#00E5FF",
    armorBuild: "stealth",
    creditCost: 0,
  },
  {
    id: "bastion",
    name: "BASTION",
    role: "Heavy Breacher",
    division: "Ironclad Vanguard",
    bio: "Frontline urban siege specialist clad in layered ceramic-titanium pauldrons and ballistic blast visor.",
    visorColor: "#F59E0B",
    armorBuild: "heavy",
    creditCost: 0,
  },
  {
    id: "valkyrie",
    name: "VALKYRIE",
    role: "Assault Tactician",
    division: "Aegis Rapid Response",
    bio: "High-tempo entry leader balancing lightweight carbon chest plating with encrypted squad telemetry.",
    visorColor: "#FF4655",
    armorBuild: "balanced",
    creditCost: 600,
  },
  {
    id: "wraith",
    name: "WRAITH",
    role: "Cyber-Ops Marksman",
    division: "Sector Zero",
    bio: "Precision counter-sniper specialist wearing an angular stealth mantle and neural rangefinder monocle.",
    visorColor: "#A855F7",
    armorBuild: "agile",
    creditCost: 900,
  },
];

export interface SkinSpec {
  id: string;
  name: string;
  rarity: "STANDARD" | "RARE" | "EPIC" | "LEGENDARY";
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  metallic: number;
  roughness: number;
  creditCost: number;
}

export const SKINS: SkinSpec[] = [
  {
    id: "obsidian",
    name: "OBSIDIAN SPEC-OPS",
    rarity: "STANDARD",
    primaryHex: "#1E2430",
    secondaryHex: "#0F131A",
    accentHex: "#FF4655",
    metallic: 0.55,
    roughness: 0.42,
    creditCost: 0,
  },
  {
    id: "arctic_ghost",
    name: "ARCTIC TUNDRA",
    rarity: "STANDARD",
    primaryHex: "#D8E2EC",
    secondaryHex: "#627D98",
    accentHex: "#00E5FF",
    metallic: 0.35,
    roughness: 0.5,
    creditCost: 0,
  },
  {
    id: "crimson_vanguard",
    name: "CRIMSON VANGUARD",
    rarity: "RARE",
    primaryHex: "#7F1D1D",
    secondaryHex: "#18181B",
    accentHex: "#FB7185",
    metallic: 0.65,
    roughness: 0.32,
    creditCost: 450,
  },
  {
    id: "desert_viper",
    name: "DESERT VIPER",
    rarity: "RARE",
    primaryHex: "#B48A5A",
    secondaryHex: "#4A3B2C",
    accentHex: "#F59E0B",
    metallic: 0.3,
    roughness: 0.62,
    creditCost: 450,
  },
  {
    id: "cobalt_strike",
    name: "COBALT INTERCEPTOR",
    rarity: "EPIC",
    primaryHex: "#1D4ED8",
    secondaryHex: "#0F172A",
    accentHex: "#38BDF8",
    metallic: 0.72,
    roughness: 0.26,
    creditCost: 750,
  },
  {
    id: "emerald_warden",
    name: "VENOM CARBON",
    rarity: "EPIC",
    primaryHex: "#065F46",
    secondaryHex: "#111827",
    accentHex: "#34D399",
    metallic: 0.68,
    roughness: 0.28,
    creditCost: 750,
  },
  {
    id: "neon_overdrive",
    name: "NEON OVERDRIVE",
    rarity: "LEGENDARY",
    primaryHex: "#2E1065",
    secondaryHex: "#090D16",
    accentHex: "#00F5D4",
    metallic: 0.82,
    roughness: 0.2,
    creditCost: 1200,
  },
  {
    id: "titanium_gold",
    name: "APEX AURUM",
    rarity: "LEGENDARY",
    primaryHex: "#D4AF37",
    secondaryHex: "#171717",
    accentHex: "#FEF08A",
    metallic: 0.92,
    roughness: 0.16,
    creditCost: 1500,
  },
];

export interface AvatarSpec {
  id: string;
  label: string;
  bgGradient: string;
  accent: string;
  code: string;
}

export const AVATARS: AvatarSpec[] = [
  {
    id: "vanguard",
    label: "Vanguard Skull",
    bgGradient: "from-rose-600 to-slate-950",
    accent: "#FF4655",
    code: "VG",
  },
  {
    id: "cyber",
    label: "Neon Lynx",
    bgGradient: "from-cyan-500 to-indigo-950",
    accent: "#00E5FF",
    code: "NX",
  },
  {
    id: "falcon",
    label: "Solar Raptor",
    bgGradient: "from-amber-500 to-stone-950",
    accent: "#F59E0B",
    code: "SR",
  },
  {
    id: "phantom",
    label: "Omega Wraith",
    bgGradient: "from-purple-600 to-slate-950",
    accent: "#C084FC",
    code: "OW",
  },
  {
    id: "warden",
    label: "Emerald Viper",
    bgGradient: "from-emerald-500 to-zinc-950",
    accent: "#34D399",
    code: "EV",
  },
];

export interface GameModeSpec {
  id: "ffa" | "tdm" | "domination" | "gun_game" | "private" | "practice";
  name: string;
  shortName: string;
  description: string;
  defaultScoreLimit: number;
  defaultDurationSec: number;
  teamBased: boolean;
}

export const GAME_MODES: GameModeSpec[] = [
  {
    id: "ffa",
    name: "FREE FOR ALL",
    shortName: "FFA",
    description:
      "Every operator and AI combatant fights solo. Pure mechanical aim, movement mastery, and map awareness decide the victor.",
    defaultScoreLimit: 20,
    defaultDurationSec: 420,
    teamBased: false,
  },
  {
    id: "tdm",
    name: "TEAM DEATHMATCH",
    shortName: "TDM",
    description:
      "Alpha Squad vs. Bravo Squad with tactical AI bots & human players. Coordinate crossfires and reach the score limit first.",
    defaultScoreLimit: 35,
    defaultDurationSec: 480,
    teamBased: true,
  },
  {
    id: "domination",
    name: "DOMINATION",
    shortName: "DOM",
    description:
      "Capture and fortify Sectors A, B, and C alongside squadmates and AI bots to generate continuous control points.",
    defaultScoreLimit: 150,
    defaultDurationSec: 540,
    teamBased: true,
  },
  {
    id: "gun_game",
    name: "GUN GAME",
    shortName: "GUN",
    description:
      "Advance through all 12 weapon tiers on every elimination—finishing with a lethal Kuro-Blade Katana strike.",
    defaultScoreLimit: 12,
    defaultDurationSec: 480,
    teamBased: false,
  },
  {
    id: "practice",
    name: "TARGET PRACTICE",
    shortName: "RANGE",
    description:
      "Dedicated 3D firing range with pop-up bullseye plates, motorized rail silhouettes, armored & sniper targets, timed trials, and optional sparring bots.",
    defaultScoreLimit: 100,
    defaultDurationSec: 1800,
    teamBased: false,
  },
  {
    id: "private",
    name: "PRIVATE MATCH",
    shortName: "CUSTOM",
    description:
      "Create an invite-only custom arena room with shareable room code, custom score rules, and configurable AI combat bots.",
    defaultScoreLimit: 25,
    defaultDurationSec: 480,
    teamBased: false,
  },
];

export interface AchievementSpec {
  id: string;
  title: string;
  description: string;
  xpReward: number;
}

export const ACHIEVEMENTS: AchievementSpec[] = [
  {
    id: "first_blood",
    title: "FIRST CONTACT",
    description: "Secure your first combat elimination in DEADZONE.",
    xpReward: 250,
  },
  {
    id: "headhunter",
    title: "PRECISION NEURAL LINK",
    description: "Land 10 career headshot eliminations.",
    xpReward: 500,
  },
  {
    id: "unstoppable_5",
    title: "RELENTLESS STREAK",
    description: "Achieve a 5-elimination streak in a single life.",
    xpReward: 750,
  },
  {
    id: "victor",
    title: "APEX SURVIVOR",
    description: "Win an official arena match.",
    xpReward: 600,
  },
  {
    id: "veteran_25",
    title: "DEADZONE CENTURION",
    description: "Reach 25 total career eliminations.",
    xpReward: 1000,
  },
  {
    id: "arsenal_collector",
    title: "ARMORY CURATOR",
    description: "Unlock at least 4 custom skins or operators.",
    xpReward: 650,
  },
];

export const DEFAULT_CHALLENGE_TEMPLATES = [
  {
    challengeKey: "daily_eliminations_8",
    category: "daily",
    title: "COMBAT SWEEP",
    description: "Earn 8 eliminations across any multiplayer or practice match.",
    target: 8,
    rewardXp: 450,
    rewardCredits: 250,
  },
  {
    challengeKey: "daily_headshots_3",
    category: "daily",
    title: "SURGICAL PRECISION",
    description: "Score 3 headshot eliminations with any firearm.",
    target: 3,
    rewardXp: 500,
    rewardCredits: 300,
  },
  {
    challengeKey: "daily_matches_2",
    category: "daily",
    title: "ACTIVE DEPLOYMENT",
    description: "Complete 2 full combat deployments.",
    target: 2,
    rewardXp: 400,
    rewardCredits: 200,
  },
  {
    challengeKey: "weekly_damage_2500",
    category: "weekly",
    title: "SUPPRESSIVE FIREPOWER",
    description: "Inflict 2,500 total combat damage to enemy targets.",
    target: 2500,
    rewardXp: 1200,
    rewardCredits: 650,
  },
  {
    challengeKey: "weekly_wins_3",
    category: "weekly",
    title: "SECTOR DOMINANCE",
    description: "Secure 3 match victories across any competitive playlist.",
    target: 3,
    rewardXp: 1500,
    rewardCredits: 800,
  },
  {
    challengeKey: "season_blackout_25",
    category: "seasonal",
    title: "OPERATION: NEON ECLIPSE",
    description:
      "Seasonal Event — Eliminate 25 opponents to claim exclusive Neon Overdrive prestige bonus.",
    target: 25,
    rewardXp: 2500,
    rewardCredits: 1200,
    rewardCosmetic: "neon_overdrive",
  },
];

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  // Smooth competitive curve: Level 1 = 0, Level 2 = 1000, +250 per level
  let level = 1;
  let remaining = Math.max(0, xp);
  let needed = 1000;
  while (remaining >= needed && level < 100) {
    remaining -= needed;
    level += 1;
    needed = 1000 + (level - 1) * 250;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
  };
}
