import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { matchHistory, players } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const shareCode = url.searchParams.get("shareCode");

  if (shareCode) {
    const shared = await db
      .select()
      .from(matchHistory)
      .where(eq(matchHistory.shareCode, shareCode.toUpperCase()))
      .limit(1);
    return NextResponse.json({ match: shared[0] ?? null });
  }

  const topPlayers = await db
    .select({
      id: players.id,
      callsign: players.callsign,
      avatarId: players.avatarId,
      operatorId: players.operatorId,
      level: players.level,
      xp: players.xp,
      kills: players.kills,
      deaths: players.deaths,
      wins: players.wins,
      headshots: players.headshots,
      matchesPlayed: players.matchesPlayed,
      highestStreak: players.highestStreak,
    })
    .from(players)
    .orderBy(desc(players.xp), desc(players.kills))
    .limit(25);

  const recentMatches = await db
    .select()
    .from(matchHistory)
    .orderBy(desc(matchHistory.createdAt))
    .limit(12);

  return NextResponse.json({
    leaderboard: topPlayers,
    recentMatches,
  });
}
