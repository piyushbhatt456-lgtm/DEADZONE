import { cookies } from "next/headers";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  players,
  playerChallenges,
  type LoadoutConfig,
  type PlayerSettingsConfig,
} from "@/db/schema";
import {
  ACHIEVEMENTS,
  computeLevelFromXp,
  DEFAULT_CHALLENGE_TEMPLATES,
} from "@/game/catalog";
import crypto from "crypto";

export const TOKEN_COOKIE = "dz_player_token";

export const DEFAULT_LOADOUT: LoadoutConfig = {
  primaryWeaponId: "ar_vanguard",
  secondaryWeaponId: "pi_talon",
  meleeWeaponId: "melee_knife",
  throwableId: "nade_frag",
  weaponSkins: {
    ar_vanguard: "obsidian",
    pi_talon: "obsidian",
    melee_knife: "obsidian",
  },
};

export const DEFAULT_SETTINGS: PlayerSettingsConfig = {
  sensitivity: 1.0,
  adsSensitivityMultiplier: 0.65,
  fov: 90,
  graphicsPreset: "High",
  masterVolume: 0.8,
  sfxVolume: 0.85,
  ambientVolume: 0.35,
  thirdPersonDefault: false,
  showMinimap: true,
  showFps: true,
};

export async function ensurePlayerChallenges(playerId: number) {
  const existing = await db
    .select()
    .from(playerChallenges)
    .where(eq(playerChallenges.playerId, playerId));

  const existingKeys = new Set(existing.map((c) => c.challengeKey));
  const missing = DEFAULT_CHALLENGE_TEMPLATES.filter(
    (t) => !existingKeys.has(t.challengeKey)
  );

  if (missing.length > 0) {
    await db.insert(playerChallenges).values(
      missing.map((t) => ({
        playerId,
        challengeKey: t.challengeKey,
        category: t.category,
        title: t.title,
        description: t.description,
        target: t.target,
        progress: 0,
        rewardXp: t.rewardXp,
        rewardCredits: t.rewardCredits,
        rewardCosmetic: t.rewardCosmetic ?? null,
        claimed: false,
      }))
    );
  }
}

export async function getOrCreatePlayerFromRequest(req?: Request) {
  const cookieStore = await cookies();
  let token =
    req?.headers.get("x-deadzone-token") ||
    cookieStore.get(TOKEN_COOKIE)?.value ||
    "";

  if (token) {
    const found = await db
      .select()
      .from(players)
      .where(eq(players.playerToken, token))
      .limit(1);

    if (found.length > 0) {
      await ensurePlayerChallenges(found[0].id);
      return { player: found[0], isNewToken: false };
    }
  }

  token = crypto.randomBytes(20).toString("hex");
  const suffix = Math.floor(100 + Math.random() * 900);
  const prefixes = ["VANGUARD", "SPECTER", "APEX", "STRIKER", "PHANTOM", "ZERO"];
  const callsign = `${prefixes[Math.floor(Math.random() * prefixes.length)]}-${suffix}`;

  const [created] = await db
    .insert(players)
    .values({
      playerToken: token,
      callsign,
      avatarId: "vanguard",
      operatorId: "specter",
      skinId: "obsidian",
      xp: 0,
      level: 1,
      credits: 1500,
      loadoutJson: DEFAULT_LOADOUT,
      unlockedItemsJson: ["specter", "bastion", "obsidian", "arctic_ghost"],
      weaponXpJson: {},
      achievementsJson: [],
      settingsJson: DEFAULT_SETTINGS,
    })
    .returning();

  await ensurePlayerChallenges(created.id);
  return { player: created, isNewToken: true };
}

export async function recordCombatProgress(params: {
  playerId: number;
  killsDelta: number;
  deathsDelta: number;
  assistsDelta: number;
  headshotsDelta: number;
  damageDelta: number;
  xpDelta: number;
  creditsDelta: number;
  streakReached: number;
  weaponId?: string;
  matchCompleted?: boolean;
  matchWon?: boolean;
}) {
  const rows = await db
    .select()
    .from(players)
    .where(eq(players.id, params.playerId))
    .limit(1);
  if (rows.length === 0) return;
  const p = rows[0];

  const newKills = p.kills + params.killsDelta;
  const newDeaths = p.deaths + params.deathsDelta;
  const newAssists = p.assists + params.assistsDelta;
  const newHeadshots = p.headshots + params.headshotsDelta;
  const newDamage = p.totalDamage + params.damageDelta;
  const newWins = p.wins + (params.matchWon ? 1 : 0);
  const newMatches = p.matchesPlayed + (params.matchCompleted ? 1 : 0);
  const newHighestStreak = Math.max(p.highestStreak, params.streakReached);

  // Weapon progression
  const weaponMap = { ...(p.weaponXpJson || {}) };
  if (params.weaponId && (params.killsDelta > 0 || params.damageDelta > 0)) {
    const prev = weaponMap[params.weaponId] || {
      xp: 0,
      kills: 0,
      headshots: 0,
      level: 1,
    };
    const wxp = prev.xp + params.killsDelta * 100 + Math.round(params.damageDelta * 0.4);
    weaponMap[params.weaponId] = {
      xp: wxp,
      kills: prev.kills + params.killsDelta,
      headshots: prev.headshots + params.headshotsDelta,
      level: Math.min(20, 1 + Math.floor(wxp / 450)),
    };
  }

  // Check achievements
  const achievements = new Set<string>(p.achievementsJson || []);
  let bonusAchXp = 0;
  const unlockAch = (id: string) => {
    if (!achievements.has(id)) {
      achievements.add(id);
      const spec = ACHIEVEMENTS.find((a) => a.id === id);
      if (spec) bonusAchXp += spec.xpReward;
    }
  };

  if (newKills >= 1) unlockAch("first_blood");
  if (newHeadshots >= 10) unlockAch("headhunter");
  if (newHighestStreak >= 5) unlockAch("unstoppable_5");
  if (newWins >= 1) unlockAch("victor");
  if (newKills >= 25) unlockAch("veteran_25");
  if ((p.unlockedItemsJson || []).length >= 6) unlockAch("arsenal_collector");

  const totalXp = p.xp + params.xpDelta + bonusAchXp;
  const lvlInfo = computeLevelFromXp(totalXp);

  await db
    .update(players)
    .set({
      xp: totalXp,
      level: lvlInfo.level,
      credits: p.credits + params.creditsDelta,
      kills: newKills,
      deaths: newDeaths,
      assists: newAssists,
      headshots: newHeadshots,
      totalDamage: newDamage,
      wins: newWins,
      matchesPlayed: newMatches,
      highestStreak: newHighestStreak,
      weaponXpJson: weaponMap,
      achievementsJson: Array.from(achievements),
      lastSeenAt: new Date(),
    })
    .where(eq(players.id, p.id));

  // Update active challenges
  const chList = await db
    .select()
    .from(playerChallenges)
    .where(eq(playerChallenges.playerId, p.id));

  const challengeProgressUpdates = chList.flatMap((ch) => {
    if (ch.claimed || ch.progress >= ch.target) return [];
    let increment = 0;
    if (
      ch.challengeKey === "daily_eliminations_8" ||
      ch.challengeKey === "season_blackout_25"
    ) {
      increment = params.killsDelta;
    } else if (ch.challengeKey === "daily_headshots_3") {
      increment = params.headshotsDelta;
    } else if (ch.challengeKey === "daily_matches_2") {
      increment = params.matchCompleted ? 1 : 0;
    } else if (ch.challengeKey === "weekly_damage_2500") {
      increment = params.damageDelta;
    } else if (ch.challengeKey === "weekly_wins_3") {
      increment = params.matchWon ? 1 : 0;
    }
    if (increment <= 0) return [];
    return [{ id: ch.id, progress: Math.min(ch.target, ch.progress + increment) }];
  });

  if (challengeProgressUpdates.length > 0) {
    const progressCase = sql`CASE ${playerChallenges.id}
      ${sql.join(
        challengeProgressUpdates.map(({ id, progress }) => sql`WHEN ${id} THEN ${progress}`),
        sql` `
      )}
      ELSE ${playerChallenges.progress}
    END`;
    await db
      .update(playerChallenges)
      .set({ progress: progressCase, updatedAt: new Date() })
      .where(inArray(
        playerChallenges.id,
        challengeProgressUpdates.map((update) => update.id)
      ));
  }
}
