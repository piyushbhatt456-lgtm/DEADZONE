import { NextResponse } from "next/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  multiplayerRooms,
  playerChallenges,
  players,
  roomPlayers,
} from "@/db/schema";
import {
  getOrCreatePlayerFromRequest,
  TOKEN_COOKIE,
} from "@/lib/server-auth";
import {
  ACHIEVEMENTS,
  computeLevelFromXp,
  OPERATORS,
  SKINS,
  WEAPONS,
} from "@/game/catalog";

export const dynamic = "force-dynamic";

function toPublicPlayer<T extends { playerToken: string }>(player: T) {
  const { playerToken, ...publicPlayer } = player;
  void playerToken;
  return publicPlayer;
}

export async function GET(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);

  const challenges = await db
    .select()
    .from(playerChallenges)
    .where(eq(playerChallenges.playerId, player.id));

  // Check if player has an active room they can reconnect to
  const recentCutoff = new Date(Date.now() - 10 * 60 * 1000);
  const activeMemberships = await db
    .select({
      roomCode: multiplayerRooms.roomCode,
      roomName: multiplayerRooms.name,
      mapId: multiplayerRooms.mapId,
      gameMode: multiplayerRooms.gameMode,
      status: multiplayerRooms.status,
    })
    .from(roomPlayers)
    .innerJoin(multiplayerRooms, eq(roomPlayers.roomId, multiplayerRooms.id))
    .where(
      and(
        eq(roomPlayers.playerId, player.id),
        eq(multiplayerRooms.status, "active"),
        gt(multiplayerRooms.updatedAt, recentCutoff)
      )
    )
    .orderBy(desc(multiplayerRooms.updatedAt))
    .limit(1);

  const res = NextResponse.json({
    player: {
      ...toPublicPlayer(player),
      levelInfo: computeLevelFromXp(player.xp),
    },
    challenges,
    reconnectRoom: activeMemberships[0] ?? null,
  });

  res.cookies.set(TOKEN_COOKIE, player.playerToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return res;
}

export async function PATCH(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();

  const unlocked = new Set<string>(player.unlockedItemsJson || []);
  let credits = player.credits;
  let xp = player.xp;
  const achievements = new Set<string>(player.achievementsJson || []);

  // Optional cosmetic unlock action using earned gameplay credits
  if (body.unlockItemId && typeof body.unlockItemId === "string") {
    const itemId = body.unlockItemId;
    if (!unlocked.has(itemId)) {
      const op = OPERATORS.find((o) => o.id === itemId);
      const sk = SKINS.find((s) => s.id === itemId);
      const cost = op ? op.creditCost : sk ? sk.creditCost : 0;
      if (credits < cost) {
        return NextResponse.json(
          { error: "Insufficient combat credits" },
          { status: 400 }
        );
      }
      credits -= cost;
      unlocked.add(itemId);
      if (unlocked.size >= 6 && !achievements.has("arsenal_collector")) {
        achievements.add("arsenal_collector");
        const ach = ACHIEVEMENTS.find((a) => a.id === "arsenal_collector");
        if (ach) xp += ach.xpReward;
      }
    }
  }

  const nextCallsign =
    typeof body.callsign === "string" && body.callsign.trim().length >= 2
      ? body.callsign
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 16)
      : player.callsign;

  const nextAvatar =
    typeof body.avatarId === "string" ? body.avatarId : player.avatarId;

  const nextOperator =
    typeof body.operatorId === "string" && unlocked.has(body.operatorId)
      ? body.operatorId
      : player.operatorId;

  const nextSkin =
    typeof body.skinId === "string" && unlocked.has(body.skinId)
      ? body.skinId
      : player.skinId;

  const nextLoadout = { ...player.loadoutJson };
  if (body.loadout && typeof body.loadout === "object") {
    const l = body.loadout;
    if (l.primaryWeaponId && WEAPONS[l.primaryWeaponId]?.slot === "primary") {
      nextLoadout.primaryWeaponId = l.primaryWeaponId;
    }
    if (
      l.secondaryWeaponId &&
      WEAPONS[l.secondaryWeaponId]?.slot === "secondary"
    ) {
      nextLoadout.secondaryWeaponId = l.secondaryWeaponId;
    }
    if (l.meleeWeaponId && WEAPONS[l.meleeWeaponId]?.slot === "melee") {
      nextLoadout.meleeWeaponId = l.meleeWeaponId;
    }
    if (l.throwableId && WEAPONS[l.throwableId]?.slot === "throwable") {
      nextLoadout.throwableId = l.throwableId;
    }
    if (l.weaponSkins && typeof l.weaponSkins === "object") {
      nextLoadout.weaponSkins = {
        ...nextLoadout.weaponSkins,
        ...l.weaponSkins,
      };
    }
  }

  const nextSettings = {
    ...player.settingsJson,
    ...(body.settings && typeof body.settings === "object"
      ? body.settings
      : {}),
  };

  const lvlInfo = computeLevelFromXp(xp);

  const [updated] = await db
    .update(players)
    .set({
      callsign: nextCallsign || player.callsign,
      avatarId: nextAvatar,
      operatorId: nextOperator,
      skinId: nextSkin,
      credits,
      xp,
      level: lvlInfo.level,
      loadoutJson: nextLoadout,
      unlockedItemsJson: Array.from(unlocked),
      achievementsJson: Array.from(achievements),
      settingsJson: nextSettings,
      lastSeenAt: new Date(),
    })
    .where(eq(players.id, player.id))
    .returning();

  const challenges = await db
    .select()
    .from(playerChallenges)
    .where(eq(playerChallenges.playerId, player.id));

  return NextResponse.json({
    player: {
      ...toPublicPlayer(updated),
      levelInfo: computeLevelFromXp(updated.xp),
    },
    challenges,
  });
}
