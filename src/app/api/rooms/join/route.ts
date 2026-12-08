import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { multiplayerRooms, roomEvents, roomPlayers } from "@/db/schema";
import { getOrCreatePlayerFromRequest } from "@/lib/server-auth";
import { GAME_MODES, GUN_GAME_LADDER } from "@/game/catalog";
import { MAPS, pickSafeSpawn } from "@/game/maps";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();
  const code = String(body.roomCode || "")
    .trim()
    .toUpperCase();

  if (!code) {
    return NextResponse.json(
      { error: "Room code is required" },
      { status: 400 }
    );
  }

  const found = await db
    .select()
    .from(multiplayerRooms)
    .where(eq(multiplayerRooms.roomCode, code))
    .limit(1);

  if (found.length === 0) {
    return NextResponse.json(
      { error: `Room ${code} not found` },
      { status: 404 }
    );
  }

  const room = found[0];
  const existing = await db
    .select()
    .from(roomPlayers)
    .where(
      and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.playerId, player.id))
    )
    .limit(1);

  if (existing.length > 0) {
    const [reconnected] = await db
      .update(roomPlayers)
      .set({
        callsign: player.callsign,
        operatorId: player.operatorId,
        skinId: player.skinId,
        lastHeartbeatAt: new Date(),
      })
      .where(eq(roomPlayers.id, existing[0].id))
      .returning();

    return NextResponse.json({ room, membership: reconnected, reconnected: true });
  }

  let members = await db
    .select()
    .from(roomPlayers)
    .where(eq(roomPlayers.roomId, room.id));

  const activeHumans = members.filter(
    (m) => !m.isBot && Date.now() - m.lastHeartbeatAt.getTime() < 35_000
  );

  if (activeHumans.length >= room.maxPlayers) {
    return NextResponse.json({ error: "Room is currently full" }, { status: 400 });
  }

  if (members.length >= room.maxPlayers) {
    const botToRetire = members.find((m) => m.isBot);
    if (botToRetire) {
      await db.delete(roomPlayers).where(eq(roomPlayers.id, botToRetire.id));
      members = members.filter((m) => m.id !== botToRetire.id);
    }
  }

  const modeSpec =
    GAME_MODES.find((m) => m.id === room.gameMode) ?? GAME_MODES[0];
  const mapSpec = MAPS[room.mapId] ?? MAPS.industrial_chaos;
  const isPracticeRange =
    room.gameMode === "practice" || Boolean(room.worldStateJson?.isPracticeRange);

  let team: "alpha" | "bravo" | "solo" = "solo";
  if (modeSpec.teamBased) {
    const alphaCount = members.filter((m) => m.team === "alpha").length;
    const bravoCount = members.filter((m) => m.team === "bravo").length;
    team = alphaCount <= bravoCount ? "alpha" : "bravo";
  }

  const sp = isPracticeRange
    ? mapSpec.practiceSpawn
    : pickSafeSpawn(
        mapSpec,
        team,
        members.map((m) => ({ x: m.posX, z: m.posZ }))
      );

  const startWeapon =
    room.gameMode === "gun_game"
      ? GUN_GAME_LADDER[0]
      : player.loadoutJson.primaryWeaponId || "ar_vanguard";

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

  return NextResponse.json({ room, membership: joined, reconnected: false });
}
