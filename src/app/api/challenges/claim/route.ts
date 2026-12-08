import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { playerChallenges, players } from "@/db/schema";
import { getOrCreatePlayerFromRequest } from "@/lib/server-auth";
import { computeLevelFromXp } from "@/game/catalog";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();
  const challengeId = Number(body.challengeId);

  if (!challengeId) {
    return NextResponse.json({ error: "Invalid challengeId" }, { status: 400 });
  }

  const found = await db
    .select()
    .from(playerChallenges)
    .where(
      and(
        eq(playerChallenges.id, challengeId),
        eq(playerChallenges.playerId, player.id)
      )
    )
    .limit(1);

  if (found.length === 0) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }

  const ch = found[0];
  if (ch.claimed) {
    return NextResponse.json({ error: "Already claimed" }, { status: 400 });
  }
  if (ch.progress < ch.target) {
    return NextResponse.json(
      { error: "Challenge not yet completed" },
      { status: 400 }
    );
  }

  await db
    .update(playerChallenges)
    .set({ claimed: true, updatedAt: new Date() })
    .where(eq(playerChallenges.id, ch.id));

  const unlocked = new Set<string>(player.unlockedItemsJson || []);
  if (ch.rewardCosmetic) unlocked.add(ch.rewardCosmetic);

  const newXp = player.xp + ch.rewardXp;
  const lvl = computeLevelFromXp(newXp);

  const [updated] = await db
    .update(players)
    .set({
      xp: newXp,
      level: lvl.level,
      credits: player.credits + ch.rewardCredits,
      unlockedItemsJson: Array.from(unlocked),
    })
    .where(eq(players.id, player.id))
    .returning();

  const challenges = await db
    .select()
    .from(playerChallenges)
    .where(eq(playerChallenges.playerId, player.id));

  return NextResponse.json({
    player: {
      ...updated,
      levelInfo: computeLevelFromXp(updated.xp),
    },
    challenges,
  });
}
