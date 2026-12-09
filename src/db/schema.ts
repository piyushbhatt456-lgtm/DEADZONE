import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

export interface LoadoutConfig {
  primaryWeaponId: string;
  secondaryWeaponId: string;
  meleeWeaponId: string;
  throwableId: string;
  weaponSkins: Record<string, string>;
}

export interface PlayerSettingsConfig {
  sensitivity: number;
  adsSensitivityMultiplier: number;
  fov: number;
  graphicsPreset: "Low" | "Medium" | "High" | "Ultra";
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  thirdPersonDefault: boolean;
  showMinimap: boolean;
  showFps: boolean;
}

export interface WeaponProgressEntry {
  xp: number;
  kills: number;
  headshots: number;
  level: number;
}

export interface DominationZoneState {
  id: "A" | "B" | "C";
  label: string;
  x: number;
  y: number;
  z: number;
  owner: "neutral" | "alpha" | "bravo";
  progress: number; // -100 (bravo) to +100 (alpha)
}

export type BotDifficulty = "recruit" | "regular" | "veteran" | "apex";

export interface LootDrop {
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
  createdAt: number;
  expiresAt: number;
}

export interface RoomWorldState {
  zones: DominationZoneState[];
  destroyedProps: string[];
  botDifficulty?: BotDifficulty;
  isPracticeRange?: boolean;
  // LAN / nearby-play metadata (stored in JSON so no migration needed)
  isLan?: boolean;
  lanName?: string;
  lanRegion?: string;
  network?: "online" | "lan";
  voiceEnabled?: boolean;
  // Battlefield loot dropped by eliminated opponents (JSON so no migration needed)
  lootDrops?: LootDrop[];
}

export interface ChatMessagePayload {
  callsign: string;
  team: string;
  text: string;
  emoji?: string;
  isBot?: boolean;
  at: number;
}

export interface VoiceSignalPayload {
  fromPlayerId: number;
  fromCallsign: string;
  toPlayerId: number | null; // null = broadcast
  kind: "offer" | "answer" | "ice" | "bye";
  sdp?: string;
  sdpType?: string;
  ice?: unknown;
  at: number;
}

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  playerToken: text("player_token").notNull().unique(),
  callsign: text("callsign").notNull(),
  avatarId: text("avatar_id").notNull().default("vanguard"),
  operatorId: text("operator_id").notNull().default("specter"),
  skinId: text("skin_id").notNull().default("obsidian"),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  credits: integer("credits").notNull().default(1500),
  kills: integer("kills").notNull().default(0),
  deaths: integer("deaths").notNull().default(0),
  assists: integer("assists").notNull().default(0),
  wins: integer("wins").notNull().default(0),
  matchesPlayed: integer("matches_played").notNull().default(0),
  headshots: integer("headshots").notNull().default(0),
  totalDamage: integer("total_damage").notNull().default(0),
  highestStreak: integer("highest_streak").notNull().default(0),
  loadoutJson: jsonb("loadout_json").$type<LoadoutConfig>().notNull(),
  unlockedItemsJson: jsonb("unlocked_items_json").$type<string[]>().notNull(),
  weaponXpJson: jsonb("weapon_xp_json")
    .$type<Record<string, WeaponProgressEntry>>()
    .notNull(),
  achievementsJson: jsonb("achievements_json").$type<string[]>().notNull(),
  settingsJson: jsonb("settings_json").$type<PlayerSettingsConfig>().notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("players_callsign_idx").on(table.callsign),
  index("players_xp_kills_idx").on(table.xp.desc(), table.kills.desc()),
  index("players_last_seen_idx").on(table.lastSeenAt.desc()),
]);

export const friendships = pgTable("friendships", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  friendId: integer("friend_id").notNull(),
  status: text("status").notNull().default("accepted"),
  partyRoomCode: text("party_room_code"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("friendships_player_id_idx").on(table.playerId),
  index("friendships_friend_id_idx").on(table.friendId),
  index("friendships_player_friend_idx").on(table.playerId, table.friendId),
]);

export const playerChallenges = pgTable("player_challenges", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  challengeKey: text("challenge_key").notNull(),
  category: text("category").notNull(), // daily | weekly | seasonal
  title: text("title").notNull(),
  description: text("description").notNull(),
  target: integer("target").notNull(),
  progress: integer("progress").notNull().default(0),
  rewardXp: integer("reward_xp").notNull(),
  rewardCredits: integer("reward_credits").notNull(),
  rewardCosmetic: text("reward_cosmetic"),
  claimed: boolean("claimed").notNull().default(false),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("player_challenges_player_id_idx").on(table.playerId),
]);

export const multiplayerRooms = pgTable("multiplayer_rooms", {
  id: serial("id").primaryKey(),
  roomCode: text("room_code").notNull().unique(),
  name: text("name").notNull(),
  hostPlayerId: integer("host_player_id").notNull(),
  mapId: text("map_id").notNull().default("industrial_chaos"),
  gameMode: text("game_mode").notNull().default("ffa"),
  isPublic: boolean("is_public").notNull().default(true),
  allowPracticeBots: boolean("allow_practice_bots").notNull().default(false),
  botCount: integer("bot_count").notNull().default(0),
  maxPlayers: integer("max_players").notNull().default(8),
  status: text("status").notNull().default("active"), // waiting | active | finished
  scoreLimit: integer("score_limit").notNull().default(25),
  durationSec: integer("duration_sec").notNull().default(420),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
  alphaScore: integer("alpha_score").notNull().default(0),
  bravoScore: integer("bravo_score").notNull().default(0),
  worldStateJson: jsonb("world_state_json").$type<RoomWorldState>().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("rooms_public_status_updated_idx").on(table.isPublic, table.status, table.updatedAt.desc()),
  index("rooms_public_mode_status_updated_idx").on(table.isPublic, table.gameMode, table.status, table.updatedAt.desc()),
]);

export const roomPlayers = pgTable("room_players", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  playerId: integer("player_id").notNull(),
  callsign: text("callsign").notNull(),
  avatarId: text("avatar_id").notNull().default("vanguard"),
  operatorId: text("operator_id").notNull().default("specter"),
  skinId: text("skin_id").notNull().default("obsidian"),
  team: text("team").notNull().default("solo"), // alpha | bravo | solo
  isBot: boolean("is_bot").notNull().default(false),
  posX: doublePrecision("pos_x").notNull().default(0),
  posY: doublePrecision("pos_y").notNull().default(1.7),
  posZ: doublePrecision("pos_z").notNull().default(0),
  yaw: doublePrecision("yaw").notNull().default(0),
  pitch: doublePrecision("pitch").notNull().default(0),
  stance: text("stance").notNull().default("stand"),
  activeWeaponId: text("active_weapon_id").notNull().default("ar_vanguard"),
  health: integer("health").notNull().default(100),
  armor: integer("armor").notNull().default(50),
  kills: integer("kills").notNull().default(0),
  deaths: integer("deaths").notNull().default(0),
  assists: integer("assists").notNull().default(0),
  score: integer("score").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  gunGameTier: integer("gun_game_tier").notNull().default(0),
  respawnAtMs: doublePrecision("respawn_at_ms").notNull().default(0),
  lastSeq: integer("last_seq").notNull().default(0),
  lastShotAtMs: doublePrecision("last_shot_at_ms").notNull().default(0),
  lastHeartbeatAt: timestamp("last_heartbeat_at").defaultNow().notNull(),
}, (table) => [
  index("room_players_room_id_idx").on(table.roomId),
  index("room_players_player_id_idx").on(table.playerId),
]);

export const roomEvents = pgTable("room_events", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  eventType: text("event_type").notNull(),
  actorId: integer("actor_id").notNull(),
  targetId: integer("target_id"),
  weaponId: text("weapon_id"),
  headshot: boolean("headshot").notNull().default(false),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("room_events_room_id_id_idx").on(table.roomId, table.id),
]);

export const matchHistory = pgTable("match_history", {
  id: serial("id").primaryKey(),
  shareCode: text("share_code").notNull().unique(),
  roomCode: text("room_code").notNull(),
  mapId: text("map_id").notNull(),
  gameMode: text("game_mode").notNull(),
  winnerLabel: text("winner_label").notNull(),
  mvpCallsign: text("mvp_callsign").notNull(),
  durationSec: integer("duration_sec").notNull(),
  highlightsJson: jsonb("highlights_json").$type<string[]>().notNull(),
  scoreboardJson: jsonb("scoreboard_json")
    .$type<
      Array<{
        callsign: string;
        team: string;
        kills: number;
        deaths: number;
        assists: number;
        score: number;
        isBot: boolean;
      }>
    >()
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("match_history_room_code_idx").on(table.roomCode),
  index("match_history_created_at_idx").on(table.createdAt.desc()),
]);
