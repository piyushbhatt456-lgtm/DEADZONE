import type { DominationZoneState } from "@/db/schema";

export type SurfaceMaterial =
  | "concrete"
  | "metal"
  | "container_red"
  | "container_blue"
  | "container_rust"
  | "sand"
  | "sandstone"
  | "wood_crate"
  | "hazard_barrel"
  | "neon_asphalt"
  | "neon_wall"
  | "neon_cyan"
  | "neon_magenta"
  | "glass_tech"
  | "steel_grate";

export type AudioSurfaceType = "concrete" | "metal" | "sand" | "wood" | "neon";

export interface MapBlock {
  id: string;
  x: number; // center X
  y: number; // center Y
  z: number; // center Z
  w: number; // width X
  h: number; // height Y
  d: number; // depth Z
  material: SurfaceMaterial;
  audioSurface: AudioSurfaceType;
  destructible?: boolean;
  explosive?: boolean;
  maxHp?: number;
  emissiveHex?: string;
  emissiveIntensity?: number;
  collidable?: boolean; // default true
}

export interface InteractiveStation {
  id: string;
  label: string;
  kind: "ammo_armor" | "cover_shutter";
  x: number;
  y: number;
  z: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team: "alpha" | "bravo" | "any";
}

export interface PracticeTargetSpec {
  id: string;
  kind: "bullseye_disc" | "tactical_silhouette" | "armored_heavy";
  label: string;
  x: number;
  y: number;
  z: number;
  strafeX?: number;
  strafeZ?: number;
  strafeSpeed?: number;
  maxHp: number;
  points: number;
}

export interface MapSpec {
  id: "industrial_chaos" | "desert_outpost" | "neon_district";
  name: string;
  subtitle: string;
  location: string;
  thumbnail: string;
  description: string;
  boundsHalfX: number;
  boundsHalfZ: number;
  floorMaterial: SurfaceMaterial;
  floorAudio: AudioSurfaceType;
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  sunColorHex: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  ambientHex: string;
  ambientIntensity: number;
  weatherType: "embers" | "dust" | "rain";
  accentLights: Array<{
    x: number;
    y: number;
    z: number;
    color: string;
    intensity: number;
    distance: number;
  }>;
  blocks: MapBlock[];
  stations: InteractiveStation[];
  zones: DominationZoneState[];
  spawns: SpawnPoint[];
  practiceSpawn: SpawnPoint;
  practiceTargets: PracticeTargetSpec[];
  botWaypoints: Array<{ x: number; z: number }>;
}

function buildSteps(
  prefix: string,
  startX: number,
  startZ: number,
  dirX: number,
  dirZ: number,
  stepCount: number,
  stepWidth: number,
  stepDepth: number,
  totalHeight: number,
  material: SurfaceMaterial,
  audioSurface: AudioSurfaceType
): MapBlock[] {
  const steps: MapBlock[] = [];
  const stepH = totalHeight / stepCount;
  for (let i = 0; i < stepCount; i++) {
    const h = stepH * (i + 1);
    const offset = i * stepDepth;
    const x = startX + dirX * offset;
    const z = startZ + dirZ * offset;
    steps.push({
      id: `${prefix}_step_${i}`,
      x,
      y: h / 2,
      z,
      w: dirX !== 0 ? stepDepth : stepWidth,
      h,
      d: dirZ !== 0 ? stepDepth : stepWidth,
      material,
      audioSurface,
    });
  }
  return steps;
}

function buildPerimeterWalls(
  prefix: string,
  halfX: number,
  halfZ: number,
  height: number,
  material: SurfaceMaterial,
  audio: AudioSurfaceType
): MapBlock[] {
  const t = 1.5;
  return [
    {
      id: `${prefix}_wall_n`,
      x: 0,
      y: height / 2,
      z: -halfZ - t / 2,
      w: halfX * 2 + t * 2,
      h: height,
      d: t,
      material,
      audioSurface: audio,
    },
    {
      id: `${prefix}_wall_s`,
      x: 0,
      y: height / 2,
      z: halfZ + t / 2,
      w: halfX * 2 + t * 2,
      h: height,
      d: t,
      material,
      audioSurface: audio,
    },
    {
      id: `${prefix}_wall_w`,
      x: -halfX - t / 2,
      y: height / 2,
      z: 0,
      w: t,
      h: height,
      d: halfZ * 2,
      material,
      audioSurface: audio,
    },
    {
      id: `${prefix}_wall_e`,
      x: halfX + t / 2,
      y: height / 2,
      z: 0,
      w: t,
      h: height,
      d: halfZ * 2,
      material,
      audioSurface: audio,
    },
  ];
}

// ============================================================================
// MAP 1: INDUSTRIAL CHAOS
// Abandoned industrial complex with central warehouse, shipping containers,
// elevated catwalks, multi-lane flank routes, destructible crates & barrels
// ============================================================================
const industrialBlocks: MapBlock[] = [
  ...buildPerimeterWalls("ind", 42, 42, 9, "concrete", "concrete"),

  // Central Warehouse Interior Structure (open N/S/E/W bay doorways + overhead roof)
  {
    id: "ind_wh_nw",
    x: -7.5,
    y: 2.6,
    z: -7.5,
    w: 5,
    h: 5.2,
    d: 5,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "ind_wh_ne",
    x: 7.5,
    y: 2.6,
    z: -7.5,
    w: 5,
    h: 5.2,
    d: 5,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "ind_wh_sw",
    x: -7.5,
    y: 2.6,
    z: 7.5,
    w: 5,
    h: 5.2,
    d: 5,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "ind_wh_se",
    x: 7.5,
    y: 2.6,
    z: 7.5,
    w: 5,
    h: 5.2,
    d: 5,
    material: "concrete",
    audioSurface: "concrete",
  },
  // Warehouse Roof Deck (walkable via side catwalks!)
  {
    id: "ind_wh_roof",
    x: 0,
    y: 5.4,
    z: 0,
    w: 20,
    h: 0.5,
    d: 20,
    material: "metal",
    audioSurface: "metal",
  },
  // Interior Warehouse Tactical Cover Blocks
  {
    id: "ind_wh_core_w",
    x: -3.2,
    y: 0.75,
    z: 0,
    w: 1.4,
    h: 1.5,
    d: 4.2,
    material: "steel_grate",
    audioSurface: "metal",
  },
  {
    id: "ind_wh_core_e",
    x: 3.2,
    y: 0.75,
    z: 0,
    w: 1.4,
    h: 1.5,
    d: 4.2,
    material: "steel_grate",
    audioSurface: "metal",
  },

  // West Elevated Steel Catwalk + Stairs (North & South access)
  {
    id: "ind_catwalk_w",
    x: -24,
    y: 3.0,
    z: 0,
    w: 6,
    h: 0.4,
    d: 26,
    material: "steel_grate",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_w_pillar1",
    x: -24,
    y: 1.4,
    z: -10,
    w: 1.2,
    h: 2.8,
    d: 1.2,
    material: "metal",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_w_pillar2",
    x: -24,
    y: 1.4,
    z: 10,
    w: 1.2,
    h: 2.8,
    d: 1.2,
    material: "metal",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_w_cover",
    x: -21.3,
    y: 3.75,
    z: 0,
    w: 0.4,
    h: 1.1,
    d: 10,
    material: "metal",
    audioSurface: "metal",
  },
  ...buildSteps(
    "ind_stairs_wn",
    -24,
    -20.5,
    0,
    1,
    9,
    4.2,
    0.85,
    3.0,
    "steel_grate",
    "metal"
  ),
  ...buildSteps(
    "ind_stairs_ws",
    -24,
    20.5,
    0,
    -1,
    9,
    4.2,
    0.85,
    3.0,
    "steel_grate",
    "metal"
  ),

  // East Elevated Steel Catwalk + Bridge toward Warehouse
  {
    id: "ind_catwalk_e",
    x: 24,
    y: 3.0,
    z: 0,
    w: 6,
    h: 0.4,
    d: 26,
    material: "steel_grate",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_e_pillar1",
    x: 24,
    y: 1.4,
    z: -10,
    w: 1.2,
    h: 2.8,
    d: 1.2,
    material: "metal",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_e_pillar2",
    x: 24,
    y: 1.4,
    z: 10,
    w: 1.2,
    h: 2.8,
    d: 1.2,
    material: "metal",
    audioSurface: "metal",
  },
  {
    id: "ind_catwalk_e_cover",
    x: 21.3,
    y: 3.75,
    z: 0,
    w: 0.4,
    h: 1.1,
    d: 10,
    material: "metal",
    audioSurface: "metal",
  },
  ...buildSteps(
    "ind_stairs_en",
    24,
    -20.5,
    0,
    1,
    9,
    4.2,
    0.85,
    3.0,
    "steel_grate",
    "metal"
  ),
  ...buildSteps(
    "ind_stairs_es",
    24,
    20.5,
    0,
    -1,
    9,
    4.2,
    0.85,
    3.0,
    "steel_grate",
    "metal"
  ),

  // Shipping Containers (North & South Yards)
  {
    id: "ind_cont_n1",
    x: -11,
    y: 1.5,
    z: -22,
    w: 3.2,
    h: 3.0,
    d: 7.5,
    material: "container_red",
    audioSurface: "metal",
  },
  {
    id: "ind_cont_n2",
    x: 11,
    y: 1.5,
    z: -22,
    w: 3.2,
    h: 3.0,
    d: 7.5,
    material: "container_blue",
    audioSurface: "metal",
  },
  {
    id: "ind_cont_n_mid",
    x: 0,
    y: 1.4,
    z: -29,
    w: 8.0,
    h: 2.8,
    d: 3.2,
    material: "container_rust",
    audioSurface: "metal",
  },
  {
    id: "ind_cont_s1",
    x: -11,
    y: 1.5,
    z: 22,
    w: 3.2,
    h: 3.0,
    d: 7.5,
    material: "container_blue",
    audioSurface: "metal",
  },
  {
    id: "ind_cont_s2",
    x: 11,
    y: 1.5,
    z: 22,
    w: 3.2,
    h: 3.0,
    d: 7.5,
    material: "container_red",
    audioSurface: "metal",
  },
  {
    id: "ind_cont_s_mid",
    x: 0,
    y: 1.4,
    z: 29,
    w: 8.0,
    h: 2.8,
    d: 3.2,
    material: "container_rust",
    audioSurface: "metal",
  },

  // Tactical Jersey Barriers
  {
    id: "ind_cov_1",
    x: -15,
    y: 0.65,
    z: -8,
    w: 3.6,
    h: 1.3,
    d: 1.0,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "ind_cov_2",
    x: 15,
    y: 0.65,
    z: 8,
    w: 3.6,
    h: 1.3,
    d: 1.0,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "ind_cov_3",
    x: -33,
    y: 1.3,
    z: 0,
    w: 3.4,
    h: 2.6,
    d: 6.5,
    material: "container_rust",
    audioSurface: "metal",
  },
  {
    id: "ind_cov_4",
    x: 33,
    y: 1.3,
    z: 0,
    w: 3.4,
    h: 2.6,
    d: 6.5,
    material: "container_red",
    audioSurface: "metal",
  },

  // Destructible Crates & Explosive Hazard Barrels
  {
    id: "ind_crate_1",
    x: -5.2,
    y: 0.65,
    z: -14.5,
    w: 1.3,
    h: 1.3,
    d: 1.3,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "ind_crate_2",
    x: 5.2,
    y: 0.65,
    z: 14.5,
    w: 1.3,
    h: 1.3,
    d: 1.3,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "ind_crate_3",
    x: 0,
    y: 0.65,
    z: -4.8,
    w: 1.3,
    h: 1.3,
    d: 1.3,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "ind_barrel_1",
    x: -14.5,
    y: 0.7,
    z: 14,
    w: 0.95,
    h: 1.4,
    d: 0.95,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
  {
    id: "ind_barrel_2",
    x: 14.5,
    y: 0.7,
    z: -14,
    w: 0.95,
    h: 1.4,
    d: 0.95,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
  {
    id: "ind_barrel_3",
    x: 0,
    y: 0.7,
    z: 4.8,
    w: 0.95,
    h: 1.4,
    d: 0.95,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
];

// ============================================================================
// MAP 2: DESERT OUTPOST
// Military desert installation with North/South Watchtowers, Central Command
// Bunker, Hesco sandbag barricades, open sniper lanes & strategic flanks
// ============================================================================
const desertBlocks: MapBlock[] = [
  ...buildPerimeterWalls("des", 44, 44, 8, "sandstone", "sand"),

  // Central Command Bunker (open doors on all 4 sides)
  {
    id: "des_bunk_nw",
    x: -6.5,
    y: 2.2,
    z: -6.5,
    w: 5.5,
    h: 4.4,
    d: 5.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_bunk_ne",
    x: 6.5,
    y: 2.2,
    z: -6.5,
    w: 5.5,
    h: 4.4,
    d: 5.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_bunk_sw",
    x: -6.5,
    y: 2.2,
    z: 6.5,
    w: 5.5,
    h: 4.4,
    d: 5.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_bunk_se",
    x: 6.5,
    y: 2.2,
    z: 6.5,
    w: 5.5,
    h: 4.4,
    d: 5.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_bunk_roof",
    x: 0,
    y: 4.6,
    z: 0,
    w: 18.5,
    h: 0.5,
    d: 18.5,
    material: "concrete",
    audioSurface: "concrete",
  },

  // North Watchtower + Walkable Stairs
  {
    id: "des_tower_n_deck",
    x: 0,
    y: 3.4,
    z: -28,
    w: 9,
    h: 0.5,
    d: 8,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_n_leg1",
    x: -3.8,
    y: 1.6,
    z: -31.2,
    w: 1.2,
    h: 3.2,
    d: 1.2,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_n_leg2",
    x: 3.8,
    y: 1.6,
    z: -31.2,
    w: 1.2,
    h: 3.2,
    d: 1.2,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_n_parapet",
    x: 0,
    y: 4.2,
    z: -24.3,
    w: 7.5,
    h: 1.1,
    d: 0.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  ...buildSteps(
    "des_stairs_n",
    -11.2,
    -28,
    1,
    0,
    10,
    4.0,
    0.72,
    3.4,
    "sandstone",
    "concrete"
  ),

  // South Watchtower + Walkable Stairs
  {
    id: "des_tower_s_deck",
    x: 0,
    y: 3.4,
    z: 28,
    w: 9,
    h: 0.5,
    d: 8,
    material: "concrete",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_s_leg1",
    x: -3.8,
    y: 1.6,
    z: 31.2,
    w: 1.2,
    h: 3.2,
    d: 1.2,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_s_leg2",
    x: 3.8,
    y: 1.6,
    z: 31.2,
    w: 1.2,
    h: 3.2,
    d: 1.2,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_tower_s_parapet",
    x: 0,
    y: 4.2,
    z: 24.3,
    w: 7.5,
    h: 1.1,
    d: 0.5,
    material: "sandstone",
    audioSurface: "concrete",
  },
  ...buildSteps(
    "des_stairs_s",
    11.2,
    28,
    -1,
    0,
    10,
    4.0,
    0.72,
    3.4,
    "sandstone",
    "concrete"
  ),

  // West Barracks Building & East Comms Compound
  {
    id: "des_west_bldg_n",
    x: -26,
    y: 2.0,
    z: -8,
    w: 8,
    h: 4.0,
    d: 8,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_west_bldg_s",
    x: -26,
    y: 2.0,
    z: 8,
    w: 8,
    h: 4.0,
    d: 8,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_east_bldg_n",
    x: 26,
    y: 2.0,
    z: -8,
    w: 8,
    h: 4.0,
    d: 8,
    material: "sandstone",
    audioSurface: "concrete",
  },
  {
    id: "des_east_bldg_s",
    x: 26,
    y: 2.0,
    z: 8,
    w: 8,
    h: 4.0,
    d: 8,
    material: "sandstone",
    audioSurface: "concrete",
  },

  // Strategic Hesco Sandbag Walls
  {
    id: "des_hes_1",
    x: -14,
    y: 0.7,
    z: -16,
    w: 4.6,
    h: 1.4,
    d: 1.3,
    material: "sand",
    audioSurface: "sand",
  },
  {
    id: "des_hes_2",
    x: 14,
    y: 0.7,
    z: -16,
    w: 4.6,
    h: 1.4,
    d: 1.3,
    material: "sand",
    audioSurface: "sand",
  },
  {
    id: "des_hes_3",
    x: -14,
    y: 0.7,
    z: 16,
    w: 4.6,
    h: 1.4,
    d: 1.3,
    material: "sand",
    audioSurface: "sand",
  },
  {
    id: "des_hes_4",
    x: 14,
    y: 0.7,
    z: 16,
    w: 4.6,
    h: 1.4,
    d: 1.3,
    material: "sand",
    audioSurface: "sand",
  },
  {
    id: "des_hes_mid_w",
    x: -16,
    y: 0.75,
    z: 0,
    w: 1.4,
    h: 1.5,
    d: 5.0,
    material: "sand",
    audioSurface: "sand",
  },
  {
    id: "des_hes_mid_e",
    x: 16,
    y: 0.75,
    z: 0,
    w: 1.4,
    h: 1.5,
    d: 5.0,
    material: "sand",
    audioSurface: "sand",
  },

  // Destructible Desert Crates & Fuel Barrels
  {
    id: "des_crate_1",
    x: 0,
    y: 0.65,
    z: -14,
    w: 1.4,
    h: 1.3,
    d: 1.4,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "des_crate_2",
    x: 0,
    y: 0.65,
    z: 14,
    w: 1.4,
    h: 1.3,
    d: 1.4,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "des_barrel_1",
    x: -20,
    y: 0.7,
    z: 0,
    w: 0.95,
    h: 1.4,
    d: 0.95,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
  {
    id: "des_barrel_2",
    x: 20,
    y: 0.7,
    z: 0,
    w: 0.95,
    h: 1.4,
    d: 0.95,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
];

// ============================================================================
// MAP 3: NEON DISTRICT
// Futuristic rain-slicked cyberpunk urban arena with glowing neon pillars,
// narrow alleyways, elevated rooftop skybridge, and interior cyber-arcade
// ============================================================================
const neonBlocks: MapBlock[] = [
  ...buildPerimeterWalls("neo", 40, 40, 10, "neon_wall", "neon"),

  // Elevated Central Neon Skybridge + Dual Stairways
  {
    id: "neo_skybridge",
    x: 0,
    y: 3.2,
    z: 0,
    w: 26,
    h: 0.45,
    d: 6.5,
    material: "glass_tech",
    audioSurface: "neon",
    emissiveHex: "#00E5FF",
    emissiveIntensity: 0.25,
  },
  {
    id: "neo_sky_rail_n",
    x: 0,
    y: 3.9,
    z: -3.05,
    w: 14,
    h: 0.95,
    d: 0.35,
    material: "neon_cyan",
    audioSurface: "neon",
    emissiveHex: "#00E5FF",
    emissiveIntensity: 0.7,
  },
  {
    id: "neo_sky_rail_s",
    x: 0,
    y: 3.9,
    z: 3.05,
    w: 14,
    h: 0.95,
    d: 0.35,
    material: "neon_magenta",
    audioSurface: "neon",
    emissiveHex: "#EC4899",
    emissiveIntensity: 0.7,
  },

  // West Rooftop Terrace & Interior Arcade Below
  {
    id: "neo_west_deck",
    x: -20,
    y: 3.2,
    z: 0,
    w: 14,
    h: 0.5,
    d: 22,
    material: "neon_wall",
    audioSurface: "neon",
  },
  {
    id: "neo_west_wall_nw",
    x: -24,
    y: 1.5,
    z: -8,
    w: 5,
    h: 3.0,
    d: 5,
    material: "neon_wall",
    audioSurface: "neon",
  },
  {
    id: "neo_west_wall_sw",
    x: -24,
    y: 1.5,
    z: 8,
    w: 5,
    h: 3.0,
    d: 5,
    material: "neon_wall",
    audioSurface: "neon",
  },
  ...buildSteps(
    "neo_stairs_wn",
    -20,
    -17.8,
    0,
    1,
    10,
    4.4,
    0.75,
    3.2,
    "neon_cyan",
    "neon"
  ),
  ...buildSteps(
    "neo_stairs_ws",
    -20,
    17.8,
    0,
    -1,
    10,
    4.4,
    0.75,
    3.2,
    "neon_cyan",
    "neon"
  ),

  // East Rooftop Terrace & Interior Cyber Lounge Below
  {
    id: "neo_east_deck",
    x: 20,
    y: 3.2,
    z: 0,
    w: 14,
    h: 0.5,
    d: 22,
    material: "neon_wall",
    audioSurface: "neon",
  },
  {
    id: "neo_east_wall_ne",
    x: 24,
    y: 1.5,
    z: -8,
    w: 5,
    h: 3.0,
    d: 5,
    material: "neon_wall",
    audioSurface: "neon",
  },
  {
    id: "neo_east_wall_se",
    x: 24,
    y: 1.5,
    z: 8,
    w: 5,
    h: 3.0,
    d: 5,
    material: "neon_wall",
    audioSurface: "neon",
  },
  ...buildSteps(
    "neo_stairs_en",
    20,
    -17.8,
    0,
    1,
    10,
    4.4,
    0.75,
    3.2,
    "neon_magenta",
    "neon"
  ),
  ...buildSteps(
    "neo_stairs_es",
    20,
    17.8,
    0,
    -1,
    10,
    4.4,
    0.75,
    3.2,
    "neon_magenta",
    "neon"
  ),

  // Street-level Cyber Kiosks & Neon Alley Walls
  {
    id: "neo_kiosk_n1",
    x: -7,
    y: 1.4,
    z: -16,
    w: 3.4,
    h: 2.8,
    d: 3.4,
    material: "neon_cyan",
    audioSurface: "neon",
    emissiveHex: "#00E5FF",
    emissiveIntensity: 0.45,
  },
  {
    id: "neo_kiosk_n2",
    x: 7,
    y: 1.4,
    z: -16,
    w: 3.4,
    h: 2.8,
    d: 3.4,
    material: "neon_magenta",
    audioSurface: "neon",
    emissiveHex: "#EC4899",
    emissiveIntensity: 0.45,
  },
  {
    id: "neo_kiosk_s1",
    x: -7,
    y: 1.4,
    z: 16,
    w: 3.4,
    h: 2.8,
    d: 3.4,
    material: "neon_magenta",
    audioSurface: "neon",
    emissiveHex: "#EC4899",
    emissiveIntensity: 0.45,
  },
  {
    id: "neo_kiosk_s2",
    x: 7,
    y: 1.4,
    z: 16,
    w: 3.4,
    h: 2.8,
    d: 3.4,
    material: "neon_cyan",
    audioSurface: "neon",
    emissiveHex: "#00E5FF",
    emissiveIntensity: 0.45,
  },
  {
    id: "neo_plaza_n",
    x: 0,
    y: 1.3,
    z: -27,
    w: 9.0,
    h: 2.6,
    d: 2.4,
    material: "neon_wall",
    audioSurface: "neon",
  },
  {
    id: "neo_plaza_s",
    x: 0,
    y: 1.3,
    z: 27,
    w: 9.0,
    h: 2.6,
    d: 2.4,
    material: "neon_wall",
    audioSurface: "neon",
  },

  // Ground Plaza Cover Pods
  {
    id: "neo_pod_1",
    x: -5.5,
    y: 0.7,
    z: -7,
    w: 2.8,
    h: 1.4,
    d: 1.2,
    material: "glass_tech",
    audioSurface: "neon",
  },
  {
    id: "neo_pod_2",
    x: 5.5,
    y: 0.7,
    z: 7,
    w: 2.8,
    h: 1.4,
    d: 1.2,
    material: "glass_tech",
    audioSurface: "neon",
  },

  // Destructible Cyber Cells & Cargo Crates
  {
    id: "neo_cell_1",
    x: 0,
    y: 0.7,
    z: -11,
    w: 1.0,
    h: 1.4,
    d: 1.0,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
  {
    id: "neo_cell_2",
    x: 0,
    y: 0.7,
    z: 11,
    w: 1.0,
    h: 1.4,
    d: 1.0,
    material: "hazard_barrel",
    audioSurface: "metal",
    destructible: true,
    explosive: true,
    maxHp: 45,
  },
  {
    id: "neo_crate_1",
    x: -14,
    y: 0.65,
    z: 0,
    w: 1.3,
    h: 1.3,
    d: 1.3,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
  {
    id: "neo_crate_2",
    x: 14,
    y: 0.65,
    z: 0,
    w: 1.3,
    h: 1.3,
    d: 1.3,
    material: "wood_crate",
    audioSurface: "wood",
    destructible: true,
    maxHp: 65,
  },
];

export const MAPS: Record<string, MapSpec> = {
  industrial_chaos: {
    id: "industrial_chaos",
    name: "INDUSTRIAL CHAOS",
    subtitle: "Sector 04 Smelting & Logistics Complex",
    location: "Ural Heavy Foundry",
    thumbnail: "/images/map-industrial.jpg",
    description:
      "Abandoned steel refinery featuring a central breach warehouse, rusted freight container yards, and dual elevated catwalks.",
    boundsHalfX: 42,
    boundsHalfZ: 42,
    floorMaterial: "concrete",
    floorAudio: "concrete",
    skyTopHex: "#2E7CD6",
    skyHorizonHex: "#BFD9EE",
    fogHex: "#C3D6E5",
    fogDensity: 0.0055,
    sunColorHex: "#FFF4DE",
    sunIntensity: 3.1,
    sunPos: [32, 58, -24],
    ambientHex: "#9FB6CC",
    ambientIntensity: 1.25,
    weatherType: "dust",
    accentLights: [
      { x: 0, y: 4.6, z: 0, color: "#FFE9C4", intensity: 10, distance: 22 },
      { x: -24, y: 5.0, z: 0, color: "#BFE3FF", intensity: 8, distance: 18 },
      { x: 24, y: 5.0, z: 0, color: "#FFE9C4", intensity: 8, distance: 18 },
    ],
    blocks: industrialBlocks,
    stations: [
      {
        id: "ind_supply_w",
        label: "ARMORY RESUPPLY [E]",
        kind: "ammo_armor",
        x: -24,
        y: 3.2,
        z: 0,
      },
      {
        id: "ind_supply_e",
        label: "ARMORY RESUPPLY [E]",
        kind: "ammo_armor",
        x: 24,
        y: 3.2,
        z: 0,
      },
    ],
    zones: [
      {
        id: "A",
        label: "NORTH FREIGHT YARD",
        x: 0,
        y: 0,
        z: -21,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "B",
        label: "CENTRAL FOUNDRY",
        x: 0,
        y: 0,
        z: 0,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "C",
        label: "SOUTH LOADING DOCK",
        x: 0,
        y: 0,
        z: 21,
        owner: "neutral",
        progress: 0,
      },
    ],
    spawns: [
      { x: -18, y: 0.05, z: -34, yaw: 0, team: "alpha" },
      { x: 18, y: 0.05, z: -34, yaw: 0, team: "alpha" },
      { x: 0, y: 0.05, z: -36, yaw: 0, team: "alpha" },
      { x: -34, y: 0.05, z: -24, yaw: -Math.PI / 2, team: "alpha" },
      { x: -18, y: 0.05, z: 34, yaw: Math.PI, team: "bravo" },
      { x: 18, y: 0.05, z: 34, yaw: Math.PI, team: "bravo" },
      { x: 0, y: 0.05, z: 36, yaw: Math.PI, team: "bravo" },
      { x: 34, y: 0.05, z: 24, yaw: Math.PI / 2, team: "bravo" },
    ],
    practiceSpawn: { x: 0, y: 0.05, z: 22.5, yaw: 0, team: "any" },
    practiceTargets: [
      {
        id: "ind_tgt_1",
        kind: "bullseye_disc",
        label: "5M FLICK / MELEE",
        x: 0,
        y: 0.05,
        z: 17.8,
        strafeX: 1.8,
        strafeSpeed: 2.2,
        maxHp: 55,
        points: 100,
      },
      {
        id: "ind_tgt_2",
        kind: "bullseye_disc",
        label: "7M REFLEX L",
        x: -3.4,
        y: 0.05,
        z: 15.8,
        maxHp: 55,
        points: 100,
      },
      {
        id: "ind_tgt_3",
        kind: "bullseye_disc",
        label: "7M REFLEX R",
        x: 3.4,
        y: 0.05,
        z: 15.8,
        maxHp: 55,
        points: 100,
      },
      {
        id: "ind_tgt_4",
        kind: "tactical_silhouette",
        label: "11M RAIL L",
        x: -5.4,
        y: 0.05,
        z: 11.6,
        strafeX: 2.1,
        strafeSpeed: 1.5,
        maxHp: 100,
        points: 125,
      },
      {
        id: "ind_tgt_5",
        kind: "tactical_silhouette",
        label: "11M BREACH MID",
        x: 0,
        y: 0.05,
        z: 11.8,
        strafeX: 2.3,
        strafeSpeed: 1.7,
        maxHp: 100,
        points: 125,
      },
      {
        id: "ind_tgt_6",
        kind: "tactical_silhouette",
        label: "11M RAIL R",
        x: 5.4,
        y: 0.05,
        z: 11.6,
        strafeX: 2.1,
        strafeSpeed: 1.5,
        maxHp: 100,
        points: 125,
      },
      {
        id: "ind_tgt_7",
        kind: "armored_heavy",
        label: "HEAVY ARMOR L",
        x: -7.2,
        y: 0.05,
        z: 14.2,
        maxHp: 240,
        points: 200,
      },
      {
        id: "ind_tgt_8",
        kind: "armored_heavy",
        label: "HEAVY ARMOR R",
        x: 7.2,
        y: 0.05,
        z: 14.2,
        maxHp: 240,
        points: 200,
      },
      {
        id: "ind_tgt_9",
        kind: "tactical_silhouette",
        label: "ROOF SNIPER W",
        x: -4.2,
        y: 5.65,
        z: 9.2,
        strafeX: 2.4,
        strafeSpeed: 1.2,
        maxHp: 100,
        points: 175,
      },
      {
        id: "ind_tgt_10",
        kind: "tactical_silhouette",
        label: "ROOF SNIPER E",
        x: 4.2,
        y: 5.65,
        z: 9.2,
        strafeX: 2.4,
        strafeSpeed: 1.3,
        maxHp: 100,
        points: 175,
      },
      {
        id: "ind_tgt_11",
        kind: "tactical_silhouette",
        label: "25M FOUNDRY",
        x: 0,
        y: 0.05,
        z: -2.4,
        strafeX: 1.6,
        strafeSpeed: 1.4,
        maxHp: 100,
        points: 150,
      },
      {
        id: "ind_tgt_12",
        kind: "bullseye_disc",
        label: "42M LONG SNIPER",
        x: 0,
        y: 0.35,
        z: -19.5,
        strafeX: 2.8,
        strafeSpeed: 1.1,
        maxHp: 75,
        points: 225,
      },
    ],
    botWaypoints: [
      { x: 0, z: 0 },
      { x: 0, z: -18 },
      { x: 0, z: 18 },
      { x: -16, z: -16 },
      { x: 16, z: -16 },
      { x: -16, z: 16 },
      { x: 16, z: 16 },
      { x: -17, z: 0 },
      { x: 17, z: 0 },
    ],
  },

  desert_outpost: {
    id: "desert_outpost",
    name: "DESERT OUTPOST",
    subtitle: "Forward Operating Base Helios",
    location: "Rub' al Khali Sector",
    thumbnail: "/images/map-desert.jpg",
    description:
      "Sun-scorched military garrison combining twin sniper watchtowers, a fortified command bunker, and Hesco tactical cover.",
    boundsHalfX: 44,
    boundsHalfZ: 44,
    floorMaterial: "sand",
    floorAudio: "sand",
    skyTopHex: "#2B7BD4",
    skyHorizonHex: "#BFE0F5",
    fogHex: "#C9DCEC",
    fogDensity: 0.005,
    sunColorHex: "#FFFFFF",
    sunIntensity: 3.3,
    sunPos: [-30, 62, 22],
    ambientHex: "#A8C0D8",
    ambientIntensity: 1.3,
    weatherType: "dust",
    accentLights: [
      { x: 0, y: 3.8, z: 0, color: "#FFF3D6", intensity: 9, distance: 20 },
      { x: 0, y: 5.2, z: -28, color: "#FFE9BE", intensity: 7, distance: 16 },
      { x: 0, y: 5.2, z: 28, color: "#FFE9BE", intensity: 7, distance: 16 },
    ],
    blocks: desertBlocks,
    stations: [
      {
        id: "des_supply_mid",
        label: "BUNKER TACTICAL CACHE [E]",
        kind: "ammo_armor",
        x: 0,
        y: 0.1,
        z: 0,
      },
      {
        id: "des_supply_w",
        label: "OUTPOST SUPPLY CRATE [E]",
        kind: "ammo_armor",
        x: -32,
        y: 0.1,
        z: 0,
      },
    ],
    zones: [
      {
        id: "A",
        label: "NORTH WATCHTOWER",
        x: 0,
        y: 0,
        z: -20,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "B",
        label: "COMMAND BUNKER",
        x: 0,
        y: 0,
        z: 0,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "C",
        label: "SOUTH GARRISON",
        x: 0,
        y: 0,
        z: 20,
        owner: "neutral",
        progress: 0,
      },
    ],
    spawns: [
      { x: -22, y: 0.05, z: -36, yaw: 0, team: "alpha" },
      { x: 22, y: 0.05, z: -36, yaw: 0, team: "alpha" },
      { x: -36, y: 0.05, z: -22, yaw: -Math.PI / 3, team: "alpha" },
      { x: 36, y: 0.05, z: -22, yaw: Math.PI / 3, team: "alpha" },
      { x: -22, y: 0.05, z: 36, yaw: Math.PI, team: "bravo" },
      { x: 22, y: 0.05, z: 36, yaw: Math.PI, team: "bravo" },
      { x: -36, y: 0.05, z: 22, yaw: -Math.PI * 0.7, team: "bravo" },
      { x: 36, y: 0.05, z: 22, yaw: Math.PI * 0.7, team: "bravo" },
    ],
    practiceSpawn: { x: 0, y: 0.05, z: 22.0, yaw: 0, team: "any" },
    practiceTargets: [
      {
        id: "des_tgt_1",
        kind: "bullseye_disc",
        label: "5M QUICKDRAW",
        x: 0,
        y: 0.05,
        z: 17.5,
        strafeX: 2.0,
        strafeSpeed: 2.2,
        maxHp: 55,
        points: 100,
      },
      {
        id: "des_tgt_2",
        kind: "bullseye_disc",
        label: "7M REFLEX L",
        x: -4.2,
        y: 0.05,
        z: 15.8,
        maxHp: 55,
        points: 100,
      },
      {
        id: "des_tgt_3",
        kind: "bullseye_disc",
        label: "7M REFLEX R",
        x: 4.2,
        y: 0.05,
        z: 15.8,
        maxHp: 55,
        points: 100,
      },
      {
        id: "des_tgt_4",
        kind: "tactical_silhouette",
        label: "11M COURTYARD L",
        x: -6.2,
        y: 0.05,
        z: 11.2,
        strafeX: 2.3,
        strafeSpeed: 1.6,
        maxHp: 100,
        points: 125,
      },
      {
        id: "des_tgt_5",
        kind: "tactical_silhouette",
        label: "11M BUNKER GATE",
        x: 0,
        y: 0.05,
        z: 11.0,
        strafeX: 2.0,
        strafeSpeed: 1.7,
        maxHp: 100,
        points: 125,
      },
      {
        id: "des_tgt_6",
        kind: "tactical_silhouette",
        label: "11M COURTYARD R",
        x: 6.2,
        y: 0.05,
        z: 11.2,
        strafeX: 2.3,
        strafeSpeed: 1.6,
        maxHp: 100,
        points: 125,
      },
      {
        id: "des_tgt_7",
        kind: "armored_heavy",
        label: "HEAVY ARMOR L",
        x: -9.5,
        y: 0.05,
        z: 13.5,
        maxHp: 240,
        points: 200,
      },
      {
        id: "des_tgt_8",
        kind: "armored_heavy",
        label: "HEAVY ARMOR R",
        x: 9.5,
        y: 0.05,
        z: 13.5,
        maxHp: 240,
        points: 200,
      },
      {
        id: "des_tgt_9",
        kind: "tactical_silhouette",
        label: "BUNKER ROOF W",
        x: -4.5,
        y: 4.85,
        z: 8.6,
        strafeX: 2.4,
        strafeSpeed: 1.3,
        maxHp: 100,
        points: 175,
      },
      {
        id: "des_tgt_10",
        kind: "tactical_silhouette",
        label: "BUNKER ROOF E",
        x: 4.5,
        y: 4.85,
        z: 8.6,
        strafeX: 2.4,
        strafeSpeed: 1.3,
        maxHp: 100,
        points: 175,
      },
      {
        id: "des_tgt_11",
        kind: "tactical_silhouette",
        label: "24M BUNKER CORE",
        x: 0,
        y: 0.05,
        z: -2.0,
        strafeX: 1.8,
        strafeSpeed: 1.5,
        maxHp: 100,
        points: 150,
      },
      {
        id: "des_tgt_12",
        kind: "tactical_silhouette",
        label: "48M WATCHTOWER",
        x: 0,
        y: 3.85,
        z: -25.2,
        strafeX: 2.6,
        strafeSpeed: 1.1,
        maxHp: 100,
        points: 225,
      },
    ],
    botWaypoints: [
      { x: 0, z: 0 },
      { x: 0, z: -20 },
      { x: 0, z: 20 },
      { x: -18, z: -18 },
      { x: 18, z: -18 },
      { x: -18, z: 18 },
      { x: 18, z: 18 },
      { x: -19, z: 0 },
      { x: 19, z: 0 },
    ],
  },

  neon_district: {
    id: "neon_district",
    name: "NEON DISTRICT",
    subtitle: "Kowloon Hyper-Grid Ward 9",
    location: "Neo-Pacifica Metro",
    thumbnail: "/images/map-neon.jpg",
    description:
      "Sunlit futuristic metro arena featuring glowing holographic kiosks, rooftop terraces, and a central glass skybridge.",
    boundsHalfX: 40,
    boundsHalfZ: 40,
    floorMaterial: "neon_asphalt",
    floorAudio: "neon",
    skyTopHex: "#2F80D2",
    skyHorizonHex: "#C2DCF2",
    fogHex: "#B9CFE4",
    fogDensity: 0.006,
    sunColorHex: "#FFF6E8",
    sunIntensity: 2.9,
    sunPos: [18, 58, 20],
    ambientHex: "#8FA9C8",
    ambientIntensity: 1.25,
    weatherType: "dust",
    accentLights: [
      { x: 0, y: 5.2, z: 0, color: "#00E5FF", intensity: 10, distance: 26 },
      { x: -16, y: 4.5, z: -12, color: "#EC4899", intensity: 8, distance: 22 },
      { x: 16, y: 4.5, z: 12, color: "#00E5FF", intensity: 8, distance: 22 },
      { x: -16, y: 4.5, z: 12, color: "#A855F7", intensity: 7, distance: 20 },
      { x: 16, y: 4.5, z: -12, color: "#EC4899", intensity: 7, distance: 20 },
    ],
    blocks: neonBlocks,
    stations: [
      {
        id: "neo_supply_sky",
        label: "SKYBRIDGE NANO-CACHE [E]",
        kind: "ammo_armor",
        x: 0,
        y: 3.45,
        z: 0,
      },
      {
        id: "neo_supply_plaza",
        label: "STREET TECH TERMINAL [E]",
        kind: "ammo_armor",
        x: 0,
        y: 0.1,
        z: -22,
      },
    ],
    zones: [
      {
        id: "A",
        label: "NORTH CYBER PLAZA",
        x: 0,
        y: 0,
        z: -20,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "B",
        label: "SKYBRIDGE NEXUS",
        x: 0,
        y: 3.4,
        z: 0,
        owner: "neutral",
        progress: 0,
      },
      {
        id: "C",
        label: "SOUTH METRO ALLEY",
        x: 0,
        y: 0,
        z: 20,
        owner: "neutral",
        progress: 0,
      },
    ],
    spawns: [
      { x: -16, y: 0.05, z: -33, yaw: 0, team: "alpha" },
      { x: 16, y: 0.05, z: -33, yaw: 0, team: "alpha" },
      { x: -33, y: 0.05, z: -22, yaw: -Math.PI / 2, team: "alpha" },
      { x: 33, y: 0.05, z: -22, yaw: Math.PI / 2, team: "alpha" },
      { x: -16, y: 0.05, z: 33, yaw: Math.PI, team: "bravo" },
      { x: 16, y: 0.05, z: 33, yaw: Math.PI, team: "bravo" },
      { x: -33, y: 0.05, z: 22, yaw: -Math.PI / 2, team: "bravo" },
      { x: 33, y: 0.05, z: 22, yaw: Math.PI / 2, team: "bravo" },
    ],
    practiceSpawn: { x: 0, y: 0.05, z: 22.0, yaw: 0, team: "any" },
    practiceTargets: [
      {
        id: "neo_tgt_1",
        kind: "bullseye_disc",
        label: "5M CYBER FLICK",
        x: 0,
        y: 0.05,
        z: 17.2,
        strafeX: 2.2,
        strafeSpeed: 2.3,
        maxHp: 55,
        points: 100,
      },
      {
        id: "neo_tgt_2",
        kind: "bullseye_disc",
        label: "7M REFLEX L",
        x: -3.4,
        y: 0.05,
        z: 15.2,
        maxHp: 55,
        points: 100,
      },
      {
        id: "neo_tgt_3",
        kind: "bullseye_disc",
        label: "7M REFLEX R",
        x: 3.4,
        y: 0.05,
        z: 15.2,
        maxHp: 55,
        points: 100,
      },
      {
        id: "neo_tgt_4",
        kind: "tactical_silhouette",
        label: "11M ALLEY L",
        x: -10.8,
        y: 0.05,
        z: 11.5,
        strafeX: 1.8,
        strafeSpeed: 1.6,
        maxHp: 100,
        points: 125,
      },
      {
        id: "neo_tgt_5",
        kind: "tactical_silhouette",
        label: "10M PLAZA W",
        x: -2.4,
        y: 0.05,
        z: 12.2,
        strafeX: 1.5,
        strafeSpeed: 1.8,
        maxHp: 100,
        points: 125,
      },
      {
        id: "neo_tgt_6",
        kind: "tactical_silhouette",
        label: "10M PLAZA E",
        x: 2.4,
        y: 0.05,
        z: 12.2,
        strafeX: 1.5,
        strafeSpeed: 1.8,
        maxHp: 100,
        points: 125,
      },
      {
        id: "neo_tgt_7",
        kind: "tactical_silhouette",
        label: "11M ALLEY R",
        x: 10.8,
        y: 0.05,
        z: 11.5,
        strafeX: 1.8,
        strafeSpeed: 1.6,
        maxHp: 100,
        points: 125,
      },
      {
        id: "neo_tgt_8",
        kind: "armored_heavy",
        label: "ARMORED MECH W",
        x: -3.8,
        y: 0.05,
        z: 9.0,
        maxHp: 240,
        points: 200,
      },
      {
        id: "neo_tgt_9",
        kind: "armored_heavy",
        label: "ARMORED MECH E",
        x: 3.8,
        y: 0.05,
        z: 9.0,
        maxHp: 240,
        points: 200,
      },
      {
        id: "neo_tgt_10",
        kind: "tactical_silhouette",
        label: "SKYBRIDGE W",
        x: -9.2,
        y: 3.45,
        z: 1.8,
        strafeX: 2.0,
        strafeSpeed: 1.4,
        maxHp: 100,
        points: 175,
      },
      {
        id: "neo_tgt_11",
        kind: "tactical_silhouette",
        label: "SKYBRIDGE E",
        x: 9.2,
        y: 3.45,
        z: 1.8,
        strafeX: 2.0,
        strafeSpeed: 1.4,
        maxHp: 100,
        points: 175,
      },
      {
        id: "neo_tgt_12",
        kind: "bullseye_disc",
        label: "40M NEON SNIPER",
        x: 0,
        y: 0.35,
        z: -18.5,
        strafeX: 2.8,
        strafeSpeed: 1.2,
        maxHp: 75,
        points: 225,
      },
    ],
    botWaypoints: [
      { x: 0, z: 0 },
      { x: 0, z: -20 },
      { x: 0, z: 20 },
      { x: -12, z: -14 },
      { x: 12, z: -14 },
      { x: -12, z: 14 },
      { x: 12, z: 14 },
      { x: -11, z: 0 },
      { x: 11, z: 0 },
    ],
  },
};

// ============================================================================
// SHARED DETERMINISTIC RAYCAST & CAPSULE COLLISION HELPERS
// Used identically on Client Engine and Authoritative Server Hit Validator
// ============================================================================

export function intersectRayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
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
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (const [origin, dir, bmin, bmax] of axes) {
    if (Math.abs(dir) < 1e-8) {
      if (origin < bmin || origin > bmax) return null;
    } else {
      let t1 = (bmin - origin) / dir;
      let t2 = (bmax - origin) / dir;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin >= 0 ? tmin : tmax >= 0 ? 0 : null;
}

export function raycastMapBlocks(
  map: MapSpec,
  destroyedIds: Set<string>,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): { distance: number; block: MapBlock } | null {
  let bestDist = maxDist;
  let bestBlock: MapBlock | null = null;

  for (const b of map.blocks) {
    if (b.collidable === false) continue;
    if (b.destructible && destroyedIds.has(b.id)) continue;
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minY = b.y - b.h / 2;
    const maxY = b.y + b.h / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;

    const dist = intersectRayAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ
    );
    if (dist !== null && dist < bestDist) {
      bestDist = dist;
      bestBlock = b;
    }
  }

  return bestBlock ? { distance: bestDist, block: bestBlock } : null;
}

export function hasLineOfSight(
  map: MapSpec,
  destroyedIds: Set<string>,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): boolean {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const dist = Math.hypot(vx, vy, vz);
  if (dist < 0.05) return true;
  const hit = raycastMapBlocks(
    map,
    destroyedIds,
    ax,
    ay,
    az,
    vx / dist,
    vy / dist,
    vz / dist,
    dist - 0.15
  );
  return hit === null;
}

export function pickSafeSpawn(
  map: MapSpec,
  team: "alpha" | "bravo" | "solo",
  enemies: Array<{ x: number; z: number }>
): SpawnPoint {
  const candidates =
    team === "solo"
      ? map.spawns
      : map.spawns.filter((s) => s.team === team || s.team === "any");

  const pool = candidates.length > 0 ? candidates : map.spawns;
  if (enemies.length === 0) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  let bestSpawn = pool[0];
  let bestScore = -1;

  for (const sp of pool) {
    let minEnemyDist = 9999;
    for (const en of enemies) {
      const d = Math.hypot(sp.x - en.x, sp.z - en.z);
      if (d < minEnemyDist) minEnemyDist = d;
    }
    const jitter = Math.random() * 4;
    const score = minEnemyDist + jitter;
    if (score > bestScore) {
      bestScore = score;
      bestSpawn = sp;
    }
  }
  return bestSpawn;
}
