import { NextResponse } from "next/server";
import { and, desc, eq, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships, players } from "@/db/schema";
import { getOrCreatePlayerFromRequest } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);

  // Fetch both friendship directions in one round trip.
  const friendshipRows = await db
    .select({
      playerId: friendships.playerId,
      friendId: friendships.friendId,
      linkId: friendships.id,
      callsign: players.callsign,
      avatarId: players.avatarId,
      level: players.level,
      kills: players.kills,
      wins: players.wins,
      lastSeenAt: players.lastSeenAt,
      partyRoomCode: friendships.partyRoomCode,
    })
    .from(friendships)
    .innerJoin(
      players,
      or(
        eq(friendships.friendId, players.id),
        eq(friendships.playerId, players.id)
      )
    )
    .where(
      or(
        eq(friendships.playerId, player.id),
        eq(friendships.friendId, player.id)
      )
    );

  const links = friendshipRows
    .filter((row) => row.playerId === player.id)
    .map(({ linkId, friendId, callsign, avatarId, level, kills, wins, lastSeenAt, partyRoomCode }) => ({
      linkId,
      friendId,
      callsign,
      avatarId,
      level,
      kills,
      wins,
      lastSeenAt,
      partyRoomCode,
    }));

  // Incoming party invites sent by friends to this player
  const incomingInvites = friendshipRows
    .filter((row) => row.friendId === player.id)
    .map(({ callsign, partyRoomCode }) => ({ fromCallsign: callsign, partyRoomCode }));

  // Active player directory for discovering teammates
  const recentPlayers = await db
    .select({
      id: players.id,
      callsign: players.callsign,
      avatarId: players.avatarId,
      level: players.level,
      lastSeenAt: players.lastSeenAt,
    })
    .from(players)
    .where(ne(players.id, player.id))
    .orderBy(desc(players.lastSeenAt))
    .limit(12);

  return NextResponse.json({
    friends: links,
    incomingInvites: incomingInvites.filter((i) => Boolean(i.partyRoomCode)),
    directory: recentPlayers,
  });
}

export async function POST(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();

  if (body.action === "add_friend" && typeof body.callsign === "string") {
    const targetCallsign = body.callsign.trim().toUpperCase();
    const targets = await db
      .select()
      .from(players)
      .where(eq(players.callsign, targetCallsign))
      .limit(1);

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "Operator callsign not found" },
        { status: 404 }
      );
    }
    const target = targets[0];
    if (target.id === player.id) {
      return NextResponse.json(
        { error: "Cannot add yourself" },
        { status: 400 }
      );
    }

    const existing = await db
      .select()
      .from(friendships)
      .where(
        and(
          eq(friendships.playerId, player.id),
          eq(friendships.friendId, target.id)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(friendships).values([
        { playerId: player.id, friendId: target.id, status: "accepted" },
        { playerId: target.id, friendId: player.id, status: "accepted" },
      ]);
    }
    return NextResponse.json({ ok: true });
  }

  if (
    body.action === "send_party_invite" &&
    typeof body.friendId === "number" &&
    typeof body.roomCode === "string"
  ) {
    await db
      .update(friendships)
      .set({ partyRoomCode: body.roomCode.toUpperCase() })
      .where(
        and(
          eq(friendships.playerId, player.id),
          eq(friendships.friendId, body.friendId)
        )
      );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "dismiss_invite") {
    await db
      .update(friendships)
      .set({ partyRoomCode: null })
      .where(eq(friendships.friendId, player.id));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
