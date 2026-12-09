import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  multiplayerRooms,
  roomEvents,
  roomPlayers,
  type BotDifficulty,
} from "@/db/schema";
import { getOrCreatePlayerFromRequest } from "@/lib/server-auth";
import { GAME_MODES, GUN_GAME_LADDER, OPERATORS, SKINS } from "@/game/catalog";
import { MAPS, pickSafeSpawn } from "@/game/maps";

export const dynamic = "force-dynamic";

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const BOT_CALLSIGNS = [
  "CIPHER-07",
  "KESTREL-4",
  "RONIN-X",
  "TITAN-12",
  "VIPER-09",
  "ECHO-3",
  "FALCON-8",
  "REAPER-5",
  "JACKAL-2",
  "HAVOC-6",
];

const BOT_PRIMARY_WEAPONS = [
  "ar_vanguard",
  "smg_vector",
  "ar_phantom",
  "sg_breacher",
  "sr_lynx",
  "lmg_vulcan",
  "smg_stinger",
];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const networkFilter = url.searchParams.get("network"); // "lan" | "online" | null
  const activeCutoff = new Date(Date.now() - 15 * 60 * 1000);
  const rooms = await db
    .select()
    .from(multiplayerRooms)
    .where(
      and(
        eq(multiplayerRooms.isPublic, true),
        eq(multiplayerRooms.status, "active"),
        gt(multiplayerRooms.updatedAt, activeCutoff)
      )
    )
    .orderBy(desc(multiplayerRooms.updatedAt))
    .limit(30);

  const roomIds = rooms.map((room) => room.id);
  const allMembers = roomIds.length
    ? await db.select().from(roomPlayers).where(inArray(roomPlayers.roomId, roomIds))
    : [];
  const membersByRoom = new Map<number, typeof allMembers>();
  for (const member of allMembers) {
    const group = membersByRoom.get(member.roomId) ?? [];
    group.push(member);
    membersByRoom.set(member.roomId, group);
  }

  const aliveCutoff = Date.now() - 35_000;
  const enriched = rooms.map((r) => {
      const members = membersByRoom.get(r.id) ?? [];
      const activeHumans = members.filter(
        (m) => !m.isBot && m.lastHeartbeatAt.getTime() > aliveCutoff
      );
      const bots = members.filter((m) => m.isBot);
      const ws = (r.worldStateJson ?? {}) as {
        botDifficulty?: BotDifficulty;
        isPracticeRange?: boolean;
        isLan?: boolean;
        lanName?: string;
        lanRegion?: string;
        network?: "online" | "lan";
        voiceEnabled?: boolean;
      };
      const isLan = Boolean(ws.isLan) || ws.network === "lan";

      return {
        id: r.id,
        roomCode: r.roomCode,
        name: r.name,
        mapId: r.mapId,
        gameMode: r.gameMode,
        allowPracticeBots: r.allowPracticeBots,
        botDifficulty: ws.botDifficulty ?? "regular",
        isPracticeRange:
          r.gameMode === "practice" || Boolean(ws.isPracticeRange),
        isLan,
        lanName: ws.lanName ?? null,
        lanRegion: ws.lanRegion ?? null,
        network: ws.network ?? (isLan ? "lan" : "online"),
        voiceEnabled: ws.voiceEnabled ?? true,
        humanCount: activeHumans.length,
        botCount: bots.length,
        maxPlayers: r.maxPlayers,
        scoreLimit: r.scoreLimit,
        alphaScore: r.alphaScore,
        bravoScore: r.bravoScore,
        startedAt: r.startedAt,
        durationSec: r.durationSec,
        updatedAt: r.updatedAt,
      };
    });

  const filtered = networkFilter === "lan"
    ? enriched.filter((r) => r.isLan)
    : networkFilter === "online"
      ? enriched.filter((r) => !r.isLan)
      : enriched;

  const lanRooms = enriched.filter((r) => r.isLan);
  const onlineRooms = enriched.filter((r) => !r.isLan);

  return NextResponse.json({ rooms: filtered, lanRooms, onlineRooms });
}

export async function POST(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();

  const mapId = MAPS[body.mapId] ? body.mapId : "industrial_chaos";
  const modeSpec =
    GAME_MODES.find((m) => m.id === body.gameMode) ?? GAME_MODES[0];

  const isPracticeRange =
    modeSpec.id === "practice" || Boolean(body.isPracticeRange ?? false);

  const isPublic =
    modeSpec.id === "private" || isPracticeRange
      ? false
      : Boolean(body.isPublic ?? true);

  // 5v5 DAY ARENA: fill to 10 combatants by default (1 human + 9 AI), 0 in practice
  const defaultBotCount = isPracticeRange ? 0 : 9;
  const rawBotCount =
    body.botCount !== undefined && body.botCount !== null
      ? Number(body.botCount)
      : body.allowPracticeBots === false && body.botCount === undefined
        ? 0
        : defaultBotCount;
  const requestedBots = Math.max(0, Math.min(9, Math.round(rawBotCount)));

  const validDiffs: BotDifficulty[] = ["recruit", "regular", "veteran", "apex"];
  const botDifficulty: BotDifficulty = validDiffs.includes(body.botDifficulty)
    ? body.botDifficulty
    : "regular";

  const allowBotsFlag = isPracticeRange || requestedBots > 0 || Boolean(body.allowPracticeBots);
  const maxPlayers = Math.max(2, Math.min(10, Number(body.maxPlayers ?? 10)));
  const scoreLimit = Number(body.scoreLimit || modeSpec.defaultScoreLimit);
  const durationSec = Number(body.durationSec || modeSpec.defaultDurationSec);

  // LAN / nearby-play metadata — nearby players on same WiFi join via same room code
  const isLan =
    body.network === "lan" || Boolean(body.isLan) || Boolean(body.lanName);
  const lanName =
    typeof body.lanName === "string" && body.lanName.trim().length > 0
      ? body.lanName.trim().slice(0, 28)
      : isLan
        ? `${player.callsign}'S LAN`
        : undefined;
  const lanRegion =
    typeof body.lanRegion === "string" && body.lanRegion.trim().length > 0
      ? body.lanRegion.trim().slice(0, 28)
      : isLan
        ? "NEARBY WIFI"
        : undefined;
  const voiceEnabled = body.voiceEnabled === false ? false : true;

  // Online Quick Matchmaking: Join best open public room for this mode if available
  if (body.quickMatch && !isPracticeRange) {
    const cutoff = new Date(Date.now() - 8 * 60 * 1000);
    const openRooms = await db
      .select()
      .from(multiplayerRooms)
      .where(
        and(
          eq(multiplayerRooms.isPublic, true),
          eq(multiplayerRooms.status, "active"),
          eq(multiplayerRooms.gameMode, modeSpec.id),
          gt(multiplayerRooms.updatedAt, cutoff)
        )
      )
      .orderBy(desc(multiplayerRooms.updatedAt))
      .limit(8);

    const openRoomIds = openRooms.map((room) => room.id);
    const openRoomMembers = openRoomIds.length
      ? await db.select().from(roomPlayers).where(inArray(roomPlayers.roomId, openRoomIds))
      : [];
    const membersByOpenRoom = new Map<number, typeof openRoomMembers>();
    for (const member of openRoomMembers) {
      const group = membersByOpenRoom.get(member.roomId) ?? [];
      group.push(member);
      membersByOpenRoom.set(member.roomId, group);
    }

    for (const candidate of openRooms) {
      if (candidate.worldStateJson?.isPracticeRange) continue;
      const members = membersByOpenRoom.get(candidate.id) ?? [];
      const activeHumans = members.filter(
        (m) => !m.isBot && Date.now() - m.lastHeartbeatAt.getTime() < 35_000
      ).length;
      if (activeHumans < candidate.maxPlayers) {
        return joinPlayerIntoRoom(candidate, player);
      }
    }
  }

  // Create fresh authoritative room
  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const clash = await db
      .select()
      .from(multiplayerRooms)
      .where(eq(multiplayerRooms.roomCode, roomCode))
      .limit(1);
    if (clash.length === 0) break;
    roomCode = generateRoomCode();
  }

  const mapSpec = MAPS[mapId];
  const roomName =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim().slice(0, 32)
      : isPracticeRange
        ? `${mapSpec.name} // TARGET RANGE`
        : `${mapSpec.name} // ${modeSpec.shortName}`;

  const [createdRoom] = await db
    .insert(multiplayerRooms)
    .values({
      roomCode,
      name: roomName,
      hostPlayerId: player.id,
      mapId,
      gameMode: modeSpec.id,
      isPublic,
      allowPracticeBots: allowBotsFlag,
      botCount: requestedBots,
      maxPlayers,
      status: "active",
      scoreLimit,
      durationSec,
      worldStateJson: {
        zones: mapSpec.zones.map((z) => ({ ...z })),
        destroyedProps: [],
        botDifficulty,
        isPracticeRange,
        isLan,
        lanName,
        lanRegion,
        network: isLan ? "lan" : "online",
        voiceEnabled,
      },
    })
    .returning();

  // Seed server-authoritative AI Combat Bots
  if (requestedBots > 0) {
    const botRows = [];
    const usedPositions: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < requestedBots; i++) {
      // Alternate bravo first so when host joins alpha, 5 bots + 1 human = 3v3!
      const team: "alpha" | "bravo" | "solo" = modeSpec.teamBased
        ? i % 2 === 0
          ? "bravo"
          : "alpha"
        : "solo";
      const sp = pickSafeSpawn(mapSpec, team, usedPositions);
      usedPositions.push({ x: sp.x, z: sp.z });

      const botWeapon =
        modeSpec.id === "gun_game"
          ? GUN_GAME_LADDER[0]
          : BOT_PRIMARY_WEAPONS[i % BOT_PRIMARY_WEAPONS.length];

      botRows.push({
        roomId: createdRoom.id,
        playerId: -(1001 + i),
        callsign: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        avatarId: "cyber",
        operatorId: OPERATORS[i % OPERATORS.length].id,
        skinId: SKINS[i % SKINS.length].id,
        team,
        isBot: true,
        posX: sp.x,
        posY: sp.y,
        posZ: sp.z,
        yaw: sp.yaw,
        pitch: 0,
        stance: "stand",
        activeWeaponId: botWeapon,
        health: 100,
        armor: 50,
      });
    }
    await db.insert(roomPlayers).values(botRows);
  }

  return joinPlayerIntoRoom(createdRoom, player);
}

async function joinPlayerIntoRoom(
  room: typeof multiplayerRooms.$inferSelect,
  player: {
    id: number;
    callsign: string;
    avatarId: string;
    operatorId: string;
    skinId: string;
    loadoutJson: { primaryWeaponId: string };
  }
) {
  const existing = await db
    .select()
    .from(roomPlayers)
    .where(
      and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.playerId, player.id))
    )
    .limit(1);

  const mapSpec = MAPS[room.mapId] ?? MAPS.industrial_chaos;
  const modeSpec =
    GAME_MODES.find((m) => m.id === room.gameMode) ?? GAME_MODES[0];
  const isPracticeRange =
    room.gameMode === "practice" || Boolean(room.worldStateJson?.isPracticeRange);

  if (existing.length > 0) {
    const [updated] = await db
      .update(roomPlayers)
      .set({
        callsign: player.callsign,
        avatarId: player.avatarId,
        operatorId: player.operatorId,
        skinId: player.skinId,
        lastHeartbeatAt: new Date(),
      })
      .where(eq(roomPlayers.id, existing[0].id))
      .returning();

    return NextResponse.json({ room, membership: updated });
  }

  let allMembers = await db
    .select()
    .from(roomPlayers)
    .where(eq(roomPlayers.roomId, room.id));

  // If room is full due to bots, retire 1 bot so the real human player can join
  if (allMembers.length >= room.maxPlayers) {
    const botToRetire = allMembers.find((m) => m.isBot);
    if (botToRetire) {
      await db.delete(roomPlayers).where(eq(roomPlayers.id, botToRetire.id));
      allMembers = allMembers.filter((m) => m.id !== botToRetire.id);
    }
  }

  let team: "alpha" | "bravo" | "solo" = "solo";
  if (modeSpec.teamBased) {
    const alphaCount = allMembers.filter((m) => m.team === "alpha").length;
    const bravoCount = allMembers.filter((m) => m.team === "bravo").length;
    team = alphaCount <= bravoCount ? "alpha" : "bravo";
  }

  const sp = isPracticeRange
    ? mapSpec.practiceSpawn
    : pickSafeSpawn(
        mapSpec,
        team,
        allMembers.map((m) => ({ x: m.posX, z: m.posZ }))
      );

  const startWeapon =
    room.gameMode === "gun_game"
      ? GUN_GAME_LADDER[0]
      : player.loadoutJson?.primaryWeaponId || "ar_vanguard";

  const [joined] = await db
    .insert(roomPlayers)
    .values({
      roomId: room.id,
      playerId: player.id,
      callsign: player.callsign,
      avatarId: player.avatarId,
      operatorId: player.operatorId,
      skinId: player.skinId,
      team,
      isBot: false,
      posX: sp.x,
      posY: sp.y,
      posZ: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      stance: "stand",
      activeWeaponId: startWeapon,
      health: 100,
      armor: 50,
    })
    .returning();

  await db.insert(roomEvents).values({
    roomId: room.id,
    eventType: "join",
    actorId: player.id,
    payloadJson: { callsign: player.callsign, team },
  });

  return NextResponse.json({ room, membership: joined });
}
