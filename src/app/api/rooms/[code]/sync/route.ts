import { NextResponse } from "next/server";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  matchHistory,
  multiplayerRooms,
  players,
  roomEvents,
  roomPlayers,
  type BotDifficulty,
  type LootDrop,
} from "@/db/schema";
import {
  getOrCreatePlayerFromRequest,
  recordCombatProgress,
} from "@/lib/server-auth";
import {
  GAME_MODES,
  GUN_GAME_LADDER,
  OPERATORS,
  SKINS,
  WEAPONS,
} from "@/game/catalog";
import { hasLineOfSight, MAPS, pickSafeSpawn } from "@/game/maps";

export const dynamic = "force-dynamic";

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

const BOT_LOADOUT_POOL = [
  "ar_vanguard",
  "smg_vector",
  "ar_phantom",
  "sg_breacher",
  "sr_lynx",
  "lmg_vulcan",
  "smg_stinger",
];

function applyDamageWithArmor(
  health: number,
  armor: number,
  rawDamage: number,
  armorPenetration: number
): { nextHealth: number; nextArmor: number; dealt: number } {
  const bypassDmg = rawDamage * armorPenetration;
  const armorShare = rawDamage * (1 - armorPenetration);
  const absorbedByArmor = Math.min(armor, Math.round(armorShare * 0.85));
  const leftover = Math.max(0, armorShare - absorbedByArmor);
  const hpLoss = Math.max(1, Math.round(bypassDmg + leftover));
  const nextArmor = Math.max(0, armor - absorbedByArmor);
  const nextHealth = Math.max(0, health - hpLoss);
  return { nextHealth, nextArmor, dealt: health - nextHealth };
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const roomCode = code.toUpperCase();
  const { player } = await getOrCreatePlayerFromRequest(req);
  const body = await req.json();

  const roomRows = await db
    .select()
    .from(multiplayerRooms)
    .where(eq(multiplayerRooms.roomCode, roomCode))
    .limit(1);

  if (roomRows.length === 0) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  let room = roomRows[0];
  const mapSpec = MAPS[room.mapId] ?? MAPS.industrial_chaos;
  const modeSpec =
    GAME_MODES.find((m) => m.id === room.gameMode) ?? GAME_MODES[0];
  const nowMs = Date.now();

  let members = await db
    .select()
    .from(roomPlayers)
    .where(eq(roomPlayers.roomId, room.id));

  const humanMemberIds = [...new Set(members.filter((member) => !member.isBot).map((member) => member.playerId))];
  const humanLoadoutRows = humanMemberIds.length
    ? await db
        .select({ playerId: players.id, loadoutJson: players.loadoutJson })
        .from(players)
        .where(inArray(players.id, humanMemberIds))
    : [];
  const humanLoadouts = new Map(
    humanLoadoutRows.map((row) => [row.playerId, row.loadoutJson])
  );

  let me = members.find((m) => m.playerId === player.id);
  if (!me) {
    return NextResponse.json(
      { error: "Not joined in this room" },
      { status: 403 }
    );
  }

  const isPracticeRange =
    room.gameMode === "practice" || Boolean(room.worldStateJson?.isPracticeRange);

  // Handle Restart / Rematch request if room finished
  if (body.requestRematch && room.status === "finished") {
    const prevWs = (room.worldStateJson ?? {}) as {
      botDifficulty?: BotDifficulty;
      isLan?: boolean;
      lanName?: string;
      lanRegion?: string;
      network?: "online" | "lan";
      voiceEnabled?: boolean;
    };
    const freshWorld = {
      zones: mapSpec.zones.map((z) => ({ ...z })),
      destroyedProps: [],
      botDifficulty: prevWs.botDifficulty ?? "regular",
      isPracticeRange,
      isLan: prevWs.isLan,
      lanName: prevWs.lanName,
      lanRegion: prevWs.lanRegion,
      network: prevWs.network,
      voiceEnabled: prevWs.voiceEnabled ?? true,
      lootDrops: [],
    };
    const [resetRoom] = await db
      .update(multiplayerRooms)
      .set({
        status: "active",
        alphaScore: 0,
        bravoScore: 0,
        startedAt: new Date(),
        endedAt: null,
        worldStateJson: freshWorld,
        updatedAt: new Date(),
      })
      .where(eq(multiplayerRooms.id, room.id))
      .returning();
    room = resetRoom;

    for (const m of members) {
      const sp =
        isPracticeRange && !m.isBot
          ? mapSpec.practiceSpawn
          : pickSafeSpawn(
              mapSpec,
              m.team as "alpha" | "bravo" | "solo",
              []
            );
      await db
        .update(roomPlayers)
        .set({
          posX: sp.x,
          posY: sp.y,
          posZ: sp.z,
          health: 100,
          armor: 50,
          kills: 0,
          deaths: 0,
          assists: 0,
          score: 0,
          streak: 0,
          gunGameTier: 0,
          respawnAtMs: 0,
          activeWeaponId:
            room.gameMode === "gun_game"
              ? GUN_GAME_LADDER[0]
              : m.activeWeaponId,
        })
        .where(eq(roomPlayers.id, m.id));
    }

    members = await db
      .select()
      .from(roomPlayers)
      .where(eq(roomPlayers.roomId, room.id));
    me = members.find((m) => m.playerId === player.id)!;
  }

  const roomWs = (room.worldStateJson ?? {}) as {
    zones?: typeof mapSpec.zones;
    destroyedProps?: string[];
    botDifficulty?: BotDifficulty;
    isLan?: boolean;
    lanName?: string;
    lanRegion?: string;
    network?: "online" | "lan";
    voiceEnabled?: boolean;
    lootDrops?: LootDrop[];
  };
  const worldState: {
    zones: typeof mapSpec.zones;
    destroyedProps: string[];
    botDifficulty: BotDifficulty;
    isPracticeRange: boolean;
    isLan: boolean;
    lanName?: string;
    lanRegion?: string;
    network: "online" | "lan";
    voiceEnabled: boolean;
    lootDrops: LootDrop[];
  } = {
    zones: roomWs.zones
      ? roomWs.zones.map((z) => ({ ...z }))
      : mapSpec.zones.map((z) => ({ ...z })),
    destroyedProps: [...(roomWs.destroyedProps || [])],
    botDifficulty: roomWs.botDifficulty ?? "regular",
    isPracticeRange,
    isLan: Boolean(roomWs.isLan) || roomWs.network === "lan",
    lanName: roomWs.lanName,
    lanRegion: roomWs.lanRegion,
    network: roomWs.network ?? (roomWs.isLan ? "lan" : "online"),
    voiceEnabled: roomWs.voiceEnabled ?? true,
    lootDrops: Array.isArray(roomWs.lootDrops)
      ? roomWs.lootDrops.filter((l) => l && typeof l.id === "string" && l.expiresAt > nowMs)
      : [],
  };
  const destroyedSet = new Set<string>(worldState.destroyedProps);

  // --- Battlefield loot: eliminated opponents drop their kit ---
  // Victim loadout resolution: humans → persistent profile loadout, bots → deterministic kit.
  const BOT_LOOT_KIT: Record<number, { primary: string; secondary: string; melee: string; throwable: string }> = {};
  function botKitFor(botPlayerId: number) {
    const idx = Math.abs(botPlayerId) % BOT_LOADOUT_POOL.length;
    if (!BOT_LOOT_KIT[botPlayerId]) {
      BOT_LOOT_KIT[botPlayerId] = {
        primary: BOT_LOADOUT_POOL[idx % BOT_LOADOUT_POOL.length],
        secondary: idx % 2 === 0 ? "pi_talon" : "pi_judge",
        melee: ["melee_knife", "melee_baton", "melee_axe", "melee_katana"][idx % 4],
        throwable: ["nade_frag", "nade_smoke", "nade_incendiary", "nade_flash"][idx % 4],
      };
    }
    return BOT_LOOT_KIT[botPlayerId];
  }
  type RoomMember = NonNullable<typeof me>;
  async function resolveVictimKit(victim: RoomMember): Promise<{
    primary: string;
    secondary: string;
    melee: string;
    throwable: string;
  }> {
    if (victim.isBot) return botKitFor(victim.playerId);
    const lo = humanLoadouts.get(victim.playerId);
    return {
      primary:
        WEAPONS[victim.activeWeaponId]?.slot === "primary"
          ? victim.activeWeaponId
          : WEAPONS[lo?.primaryWeaponId]?.slot === "primary"
            ? lo.primaryWeaponId
            : "ar_vanguard",
      secondary: WEAPONS[lo?.secondaryWeaponId]?.slot === "secondary" ? lo.secondaryWeaponId : "pi_talon",
      melee: WEAPONS[lo?.meleeWeaponId]?.slot === "melee" ? lo.meleeWeaponId : "melee_knife",
      throwable: WEAPONS[lo?.throwableId]?.slot === "throwable" ? lo.throwableId : "nade_frag",
    };
  }
  async function spawnLootForVictim(victim: RoomMember) {
    // Practice range has no deaths that matter for loot economy — still allow it, it's fun.
    const kit = await resolveVictimKit(victim);
    if (!WEAPONS[kit.primary]) return;
    const drop: LootDrop = {
      id: `loot_${nowMs.toString(36)}_${Math.floor(Math.random() * 46656).toString(36)}`,
      x: Math.round(victim.posX * 100) / 100,
      y: Math.round(victim.posY * 100) / 100,
      z: Math.round(victim.posZ * 100) / 100,
      primaryWeaponId: kit.primary,
      secondaryWeaponId: kit.secondary,
      meleeWeaponId: kit.melee,
      throwableId: kit.throwable,
      armor: Math.max(0, Math.min(50, victim.armor ?? 0)),
      victimName: victim.isBot ? `[BOT] ${victim.callsign}` : victim.callsign,
      createdAt: nowMs,
      expiresAt: nowMs + 60_000,
    };
    worldState.lootDrops.push(drop);
    // Cap battlefield clutter: oldest drops despawn first.
    while (worldState.lootDrops.length > 10) worldState.lootDrops.shift();
    newEventsToInsert.push({
      roomId: room.id,
      eventType: "loot_spawn",
      actorId: victim.playerId,
      weaponId: kit.primary,
      payloadJson: {
        lootId: drop.id,
        x: drop.x,
        z: drop.z,
        weaponName: WEAPONS[kit.primary]?.codeName ?? kit.primary,
        victimName: drop.victimName,
      },
    });
  }

  // --- Squad text chat + emoji reactions (rate-limited, sanitized) ---
  const CHAT_EMOJI_SET = new Set([
    "🔥", "👍", "👎", "😂", "😮", "😡", "💀", "🎯", "⚡", "🛡️",
    "❤️", "👏", "🙏", "💯", "🚀", "⚠️", "✅", "❌", "🎉", "👑",
  ]);
  if (Array.isArray(body.chatMessages) && body.chatMessages.length > 0) {
    const toInsert: typeof roomEvents.$inferInsert[] = [];
    for (const raw of body.chatMessages.slice(0, 3)) {
      const textRaw = typeof raw?.text === "string" ? raw.text : "";
      const emojiRaw = typeof raw?.emoji === "string" ? raw.emoji : "";
      const text = textRaw.trim().slice(0, 140).replace(/[\u0000-\u001F\u007F]/g, "");
      const emoji = CHAT_EMOJI_SET.has(emojiRaw.trim()) ? emojiRaw.trim() : undefined;
      if (!text && !emoji) continue;
      // team-only flag
      const scope = raw?.scope === "team" ? "team" : "all";
      toInsert.push({
        roomId: room.id,
        eventType: emoji && !text ? "emoji" : "chat",
        actorId: me.playerId,
        payloadJson: {
          callsign: me.callsign,
          team: me.team,
          text,
          emoji,
          scope,
          isBot: false,
          at: nowMs,
        },
      });
    }
    if (toInsert.length > 0) {
      await db.insert(roomEvents).values(toInsert);
    }
  }

  // --- WebRTC voice signaling relay (offers / answers / ICE, room-scoped) ---
  if (Array.isArray(body.voiceSignals) && body.voiceSignals.length > 0) {
    const vInsert: typeof roomEvents.$inferInsert[] = [];
    for (const sig of body.voiceSignals.slice(0, 6)) {
      if (!sig || typeof sig !== "object") continue;
      const kind = (sig as { kind?: string }).kind;
      if (kind !== "offer" && kind !== "answer" && kind !== "ice" && kind !== "bye") continue;
      const toPlayerId =
        typeof (sig as { toPlayerId?: unknown }).toPlayerId === "number"
          ? Number((sig as { toPlayerId?: number }).toPlayerId)
          : null;
      vInsert.push({
        roomId: room.id,
        eventType: "voice_signal",
        actorId: me.playerId,
        targetId: toPlayerId,
        payloadJson: {
          fromPlayerId: me.playerId,
          fromCallsign: me.callsign,
          toPlayerId,
          kind,
          sdp: typeof (sig as { sdp?: unknown }).sdp === "string" ? String((sig as { sdp?: string }).sdp).slice(0, 8000) : undefined,
          sdpType: typeof (sig as { sdpType?: unknown }).sdpType === "string" ? String((sig as { sdpType?: string }).sdpType).slice(0, 16) : undefined,
          ice: (sig as { ice?: unknown }).ice ?? undefined,
          at: nowMs,
        },
      });
    }
    if (vInsert.length > 0) {
      await db.insert(roomEvents).values(vInsert);
    }
  }

  // --- Voice presence heartbeat (who is unmuted / speaking) ---
  if (body.voice && typeof body.voice === "object") {
    const v = body.voice as { muted?: boolean; speaking?: boolean; enabled?: boolean };
    if (typeof v.muted === "boolean" || typeof v.speaking === "boolean") {
      await db.insert(roomEvents).values({
        roomId: room.id,
        eventType: "voice_status",
        actorId: me.playerId,
        payloadJson: {
          callsign: me.callsign,
          team: me.team,
          muted: Boolean(v.muted),
          speaking: Boolean(v.speaking),
          enabled: v.enabled !== false,
          at: nowMs,
        },
      });
    }
  }

  // Live In-Game AI Bot Controls (Add Bot, Remove Bot, Set Difficulty)
  if (body.botControl && typeof body.botControl === "object") {
    const bc = body.botControl;
    if (bc.action === "add_bot") {
      const existingBots = members.filter((m) => m.isBot);
      if (existingBots.length < 9 && members.length < 10) {
        const usedIds = new Set(existingBots.map((b) => b.playerId));
        let nextBotPlayerId = -1001;
        let idx = 0;
        while (usedIds.has(nextBotPlayerId)) {
          idx += 1;
          nextBotPlayerId = -(1001 + idx);
        }

        let botTeam: "alpha" | "bravo" | "solo" = "solo";
        if (modeSpec.teamBased) {
          const alphaC = members.filter((m) => m.team === "alpha").length;
          const bravoC = members.filter((m) => m.team === "bravo").length;
          botTeam = bravoC <= alphaC ? "bravo" : "alpha";
        }

        const sp = pickSafeSpawn(
          mapSpec,
          botTeam,
          members.map((m) => ({ x: m.posX, z: m.posZ }))
        );
        const botWeapon =
          room.gameMode === "gun_game"
            ? GUN_GAME_LADDER[0]
            : BOT_LOADOUT_POOL[idx % BOT_LOADOUT_POOL.length];

        await db.insert(roomPlayers).values({
          roomId: room.id,
          playerId: nextBotPlayerId,
          callsign: BOT_CALLSIGNS[idx % BOT_CALLSIGNS.length],
          avatarId: "cyber",
          operatorId: OPERATORS[idx % OPERATORS.length].id,
          skinId: SKINS[idx % SKINS.length].id,
          team: botTeam,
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

        members = await db
          .select()
          .from(roomPlayers)
          .where(eq(roomPlayers.roomId, room.id));
        me = members.find((m) => m.playerId === player.id)!;
      }
    } else if (bc.action === "remove_bot") {
      const existingBots = members.filter((m) => m.isBot);
      if (existingBots.length > 0) {
        const toRemove = existingBots[existingBots.length - 1];
        await db.delete(roomPlayers).where(eq(roomPlayers.id, toRemove.id));
        members = members.filter((m) => m.id !== toRemove.id);
      }
    } else if (
      bc.action === "set_difficulty" &&
      ["recruit", "regular", "veteran", "apex"].includes(bc.difficulty)
    ) {
      worldState.botDifficulty = bc.difficulty as BotDifficulty;
    }
  }

  // Practice Range Target Trial XP & Credit Reward
  if (
    body.practiceTrialCompleted &&
    typeof body.practiceTrialCompleted === "object"
  ) {
    const trialScore = Math.max(
      0,
      Math.min(10000, Number(body.practiceTrialCompleted.score || 0))
    );
    const bullseyes = Math.max(
      0,
      Math.min(100, Number(body.practiceTrialCompleted.bullseyes || 0))
    );
    if (trialScore > 0) {
      await recordCombatProgress({
        playerId: me.playerId,
        killsDelta: 0,
        deathsDelta: 0,
        assistsDelta: 0,
        headshotsDelta: bullseyes,
        damageDelta: Math.round(trialScore * 0.5),
        xpDelta: Math.min(450, Math.max(50, Math.round(trialScore * 0.14))),
        creditsDelta: Math.min(160, Math.max(20, Math.round(trialScore * 0.05))),
        streakReached: 0,
      });
    }
  }

  let alphaScore = room.alphaScore;
  let bravoScore = room.bravoScore;
  let justRespawned = false;

  // 1. Check authoritative respawn for all dead combatants whose timer expired
  for (const m of members) {
    if (m.health <= 0 && m.respawnAtMs > 0 && nowMs >= m.respawnAtMs) {
      const enemies = members
        .filter(
          (other) =>
            other.id !== m.id &&
            other.health > 0 &&
            (!modeSpec.teamBased || other.team !== m.team)
        )
        .map((e) => ({ x: e.posX, z: e.posZ }));

      const sp =
        isPracticeRange && !m.isBot
          ? mapSpec.practiceSpawn
          : pickSafeSpawn(
              mapSpec,
              m.team as "alpha" | "bravo" | "solo",
              enemies
            );
      m.posX = sp.x;
      m.posY = sp.y;
      m.posZ = sp.z;
      m.yaw = sp.yaw;
      m.health = 100;
      m.armor = 50;
      m.stance = "stand";
      m.respawnAtMs = 0;

      await db
        .update(roomPlayers)
        .set({
          posX: sp.x,
          posY: sp.y,
          posZ: sp.z,
          yaw: sp.yaw,
          health: 100,
          armor: 50,
          stance: "stand",
          respawnAtMs: 0,
        })
        .where(eq(roomPlayers.id, m.id));

      if (m.id === me.id) {
        justRespawned = true;
      }
    }
  }

  // 2. Anti-cheat validate & apply calling client movement state (only if alive & not just respawned)
  if (!justRespawned && me.health > 0 && body.state && room.status === "active") {
    const s = body.state;
    const rawX = Number(s.x ?? me.posX);
    const rawY = Number(s.y ?? me.posY);
    const rawZ = Number(s.z ?? me.posZ);

    const clampedX = Math.max(
      -mapSpec.boundsHalfX + 0.55,
      Math.min(mapSpec.boundsHalfX - 0.55, rawX)
    );
    const clampedZ = Math.max(
      -mapSpec.boundsHalfZ + 0.55,
      Math.min(mapSpec.boundsHalfZ - 0.55, rawZ)
    );
    const clampedY = Math.max(0, Math.min(8.5, rawY));

    // Speed envelope anti-teleport validation
    const dx = clampedX - me.posX;
    const dz = clampedZ - me.posZ;
    const horizDist = Math.hypot(dx, dz);
    const maxStep = 24; // generous for lag spikes while blocking cross-map teleports
    if (horizDist <= maxStep) {
      me.posX = clampedX;
      me.posY = clampedY;
      me.posZ = clampedZ;
    } else {
      const ratio = maxStep / horizDist;
      me.posX += dx * ratio;
      me.posZ += dz * ratio;
      me.posY = clampedY;
    }

    me.yaw = Number(s.yaw ?? me.yaw);
    me.pitch = Math.max(-1.52, Math.min(1.52, Number(s.pitch ?? me.pitch)));
    me.stance = String(s.stance || "stand").slice(0, 12);

    let reqWeapon = String(s.weaponId || me.activeWeaponId);
    if (room.gameMode === "gun_game") {
      const ladderWeapon =
        GUN_GAME_LADDER[
          Math.min(GUN_GAME_LADDER.length - 1, me.gunGameTier)
        ];
      if (WEAPONS[reqWeapon]?.category !== "melee") {
        reqWeapon = ladderWeapon;
      }
    }
    if (WEAPONS[reqWeapon]) {
      me.activeWeaponId = reqWeapon;
    }
  }

  me.lastHeartbeatAt = new Date();

  const newEventsToInsert: Array<typeof roomEvents.$inferInsert> = [];
  const confirmedHits: Array<{
    targetPlayerId: number;
    damage: number;
    headshot: boolean;
    eliminated: boolean;
  }> = [];

  let myKillsDelta = 0;
  let myHeadshotsDelta = 0;
  let myDamageDelta = 0;
  let pickupConfirmed: {
    lootId: string;
    weaponId: string;
    slot: "primary" | "secondary" | "melee" | "throwable";
    armorGranted: number;
  } | null = null;

  if (room.status === "active" && me.health > 0) {
    // 3. Broadcast gunfire tracer/audio events for remote players
    if (Array.isArray(body.shotsFired) && body.shotsFired.length > 0) {
      const latestShot = body.shotsFired[body.shotsFired.length - 1];
      newEventsToInsert.push({
        roomId: room.id,
        eventType: "fire",
        actorId: me.playerId,
        weaponId: String(latestShot.weaponId || me.activeWeaponId),
        payloadJson: {
          ox: me.posX,
          oy: me.posY + 1.45,
          oz: me.posZ,
          tx: Number(latestShot.tx ?? me.posX),
          ty: Number(latestShot.ty ?? me.posY + 1.45),
          tz: Number(latestShot.tz ?? me.posZ),
        },
      });
    }

    // 4. Broadcast thrown physics grenades
    if (Array.isArray(body.grenadesThrown)) {
      for (const g of body.grenadesThrown.slice(0, 2)) {
        newEventsToInsert.push({
          roomId: room.id,
          eventType: "grenade",
          actorId: me.playerId,
          weaponId: String(g.weaponId || "nade_frag"),
          payloadJson: {
            ox: Number(g.ox ?? me.posX),
            oy: Number(g.oy ?? me.posY + 1.5),
            oz: Number(g.oz ?? me.posZ),
            vx: Number(g.vx ?? 0),
            vy: Number(g.vy ?? 4),
            vz: Number(g.vz ?? 0),
          },
        });
      }
    }

    // 5. Interactive Resupply Station Check
    if (typeof body.interactStationId === "string") {
      const st = mapSpec.stations.find((s) => s.id === body.interactStationId);
      if (st) {
        const d = Math.hypot(me.posX - st.x, me.posZ - st.z);
        if (d <= 4.6) {
          me.armor = Math.min(100, Math.max(me.armor, 75));
          me.health = Math.min(100, me.health + 25);
        }
      }
    }

    // 5b. Battlefield loot pickup (server-authoritative: distance + expiry validated)
    if (typeof body.pickupLootId === "string" && me.health > 0 && room.status === "active") {
      const dropIdx = worldState.lootDrops.findIndex(
        (l) => l.id === body.pickupLootId && l.expiresAt > nowMs
      );
      if (dropIdx >= 0) {
        const drop = worldState.lootDrops[dropIdx];
        const d = Math.hypot(me.posX - drop.x, me.posZ - drop.z);
        if (d <= 3.4) {
          const wSpec = WEAPONS[drop.primaryWeaponId];
          if (wSpec) {
            const slot = wSpec.slot;
            // In Gun Game, ladder guns stay enforced — loot still grants armor + throwable/melee.
            if (room.gameMode !== "gun_game" || slot === "melee" || slot === "throwable") {
              me.activeWeaponId = drop.primaryWeaponId;
            }
            let armorGranted = 0;
            if (drop.armor > me.armor) {
              armorGranted = Math.min(100, drop.armor) - me.armor;
              me.armor = Math.min(100, drop.armor);
            }
            worldState.lootDrops.splice(dropIdx, 1);
            pickupConfirmed = {
              lootId: drop.id,
              weaponId: drop.primaryWeaponId,
              slot,
              armorGranted,
            };
            newEventsToInsert.push({
              roomId: room.id,
              eventType: "loot_pickup",
              actorId: me.playerId,
              weaponId: drop.primaryWeaponId,
              payloadJson: {
                callsign: me.isBot ? `[BOT] ${me.callsign}` : me.callsign,
                team: me.team,
                weaponName: wSpec.codeName,
                victimName: drop.victimName,
              },
            });
          }
        }
      }
    }

    // 6. Server-Authoritative Hit Validation (Direct Weapon & Melee Hits)
    if (Array.isArray(body.hits)) {
      for (const hit of body.hits.slice(0, 10)) {
        const targetPlayerId = Number(hit.targetPlayerId);
        const weaponSpec = WEAPONS[String(hit.weaponId || me.activeWeaponId)];
        if (!weaponSpec) continue;

        // Fire-rate anti-cheat validation (allow multi-pellet shotgun hits in same frame)
        const minGapMs = (60_000 / weaponSpec.fireRateRpm) * 0.55;
        if (
          weaponSpec.pellets <= 1 &&
          nowMs - me.lastShotAtMs < minGapMs * 0.5
        ) {
          continue;
        }

        const target = members.find((m) => m.playerId === targetPlayerId);
        if (!target || target.id === me.id || target.health <= 0) continue;
        if (modeSpec.teamBased && target.team === me.team) continue;

        const dist = Math.hypot(
          target.posX - me.posX,
          target.posY - me.posY,
          target.posZ - me.posZ
        );
        if (dist > weaponSpec.rangeMeters * 1.18) continue;

        // Server-side Map Geometry Line-Of-Sight check (head or chest visible)
        const losHead = hasLineOfSight(
          mapSpec,
          destroyedSet,
          me.posX,
          me.posY + 1.55,
          me.posZ,
          target.posX,
          target.posY + 1.62,
          target.posZ
        );
        const losChest =
          losHead ||
          hasLineOfSight(
            mapSpec,
            destroyedSet,
            me.posX,
            me.posY + 1.55,
            me.posZ,
            target.posX,
            target.posY + 1.05,
            target.posZ
          );

        if (!losChest) continue;

        const isHeadshot = Boolean(hit.headshot);
        // Distance damage falloff
        const falloffStart = weaponSpec.rangeMeters * 0.55;
        const falloffFactor =
          dist <= falloffStart
            ? 1.0
            : Math.max(
                0.52,
                1 - ((dist - falloffStart) / weaponSpec.rangeMeters) * 0.65
              );

        const rawDmg =
          weaponSpec.damage *
          (isHeadshot ? weaponSpec.headshotMult : 1.0) *
          falloffFactor;

        const dmgResult = applyDamageWithArmor(
          target.health,
          target.armor,
          rawDmg,
          weaponSpec.armorPenetration
        );

        target.health = dmgResult.nextHealth;
        target.armor = dmgResult.nextArmor;
        me.lastShotAtMs = nowMs;
        myDamageDelta += dmgResult.dealt;

        const eliminated = target.health <= 0;
        if (eliminated) {
          target.deaths += 1;
          target.streak = 0;
          target.stance = "dead";
          target.respawnAtMs = nowMs + 3000;

          me.kills += 1;
          me.streak += 1;
          me.score += isHeadshot ? 125 : 100;
          myKillsDelta += 1;
          if (isHeadshot) myHeadshotsDelta += 1;

          if (room.gameMode === "gun_game") {
            me.gunGameTier = Math.min(
              GUN_GAME_LADDER.length,
              me.gunGameTier + 1
            );
            if (me.gunGameTier < GUN_GAME_LADDER.length) {
              me.activeWeaponId = GUN_GAME_LADDER[me.gunGameTier];
            }
          }

          if (room.gameMode === "tdm") {
            if (me.team === "alpha") alphaScore += 1;
            else if (me.team === "bravo") bravoScore += 1;
          }

          newEventsToInsert.push({
            roomId: room.id,
            eventType: "kill",
            actorId: me.playerId,
            targetId: target.playerId,
            weaponId: weaponSpec.id,
            headshot: isHeadshot,
            payloadJson: {
              killerName: me.isBot ? `[BOT] ${me.callsign}` : me.callsign,
              victimName: target.isBot
                ? `[BOT] ${target.callsign}`
                : target.callsign,
              killerTeam: me.team,
              victimTeam: target.team,
              weaponName: weaponSpec.codeName,
              streak: me.streak,
            },
          });

          if (!target.isBot) {
            await recordCombatProgress({
              playerId: target.playerId,
              killsDelta: 0,
              deathsDelta: 1,
              assistsDelta: 0,
              headshotsDelta: 0,
              damageDelta: 0,
              xpDelta: 15,
              creditsDelta: 0,
              streakReached: 0,
            });
          }

          // Eliminated opponent drops their kit on the battlefield.
          await spawnLootForVictim(target);
        }

        await db
          .update(roomPlayers)
          .set({
            health: target.health,
            armor: target.armor,
            deaths: target.deaths,
            streak: target.streak,
            stance: target.stance,
            respawnAtMs: target.respawnAtMs,
          })
          .where(eq(roomPlayers.id, target.id));

        confirmedHits.push({
          targetPlayerId: target.playerId,
          damage: dmgResult.dealt,
          headshot: isHeadshot,
          eliminated,
        });
      }
    }

    // 7. Destructible Props & Explosive Grenade / Hazard Barrel Detonations
    if (Array.isArray(body.propDestroyedIds)) {
      for (const propId of body.propDestroyedIds.slice(0, 4)) {
        const block = mapSpec.blocks.find(
          (b) => b.id === propId && b.destructible
        );
        if (block && !destroyedSet.has(block.id)) {
          destroyedSet.add(block.id);
          worldState.destroyedProps.push(block.id);

          newEventsToInsert.push({
            roomId: room.id,
            eventType: "destruct",
            actorId: me.playerId,
            payloadJson: {
              propId: block.id,
              explosive: Boolean(block.explosive),
              x: block.x,
              y: block.y,
              z: block.z,
            },
          });

          // Explosive Hazard Barrel radial server damage!
          if (block.explosive) {
            for (const victim of members) {
              if (victim.health <= 0) continue;
              const d = Math.hypot(
                victim.posX - block.x,
                victim.posY - block.y,
                victim.posZ - block.z
              );
              if (d <= 7.5) {
                const rawBlast = (1 - d / 7.5) * 115;
                const res = applyDamageWithArmor(
                  victim.health,
                  victim.armor,
                  rawBlast,
                  0.8
                );
                victim.health = res.nextHealth;
                victim.armor = res.nextArmor;
                if (victim.health <= 0) {
                  victim.deaths += 1;
                  victim.stance = "dead";
                  victim.respawnAtMs = nowMs + 3000;
                  if (victim.id !== me.id) {
                    me.kills += 1;
                    me.score += 110;
                    myKillsDelta += 1;
                  }
                  newEventsToInsert.push({
                    roomId: room.id,
                    eventType: "kill",
                    actorId: me.playerId,
                    targetId: victim.playerId,
                    weaponId: "nade_frag",
                    headshot: false,
                    payloadJson: {
                      killerName: me.callsign,
                      victimName: victim.isBot
                        ? `[BOT] ${victim.callsign}`
                        : victim.callsign,
                      killerTeam: me.team,
                      victimTeam: victim.team,
                      weaponName: "HAZARD BARREL",
                      streak: me.streak,
                    },
                  });
                  await spawnLootForVictim(victim);
                }
                await db
                  .update(roomPlayers)
                  .set({
                    health: victim.health,
                    armor: victim.armor,
                    deaths: victim.deaths,
                    stance: victim.stance,
                    respawnAtMs: victim.respawnAtMs,
                  })
                  .where(eq(roomPlayers.id, victim.id));
              }
            }
          }
        }
      }
    }

    // 8. Frag / Flash Grenade Detonation Server Damage
    if (Array.isArray(body.explosions)) {
      for (const ex of body.explosions.slice(0, 2)) {
        const wSpec = WEAPONS[String(ex.weaponId || "nade_frag")];
        if (!wSpec || wSpec.category !== "throwable") continue;
        const gx = Number(ex.x ?? 0);
        const gy = Number(ex.y ?? 0.5);
        const gz = Number(ex.z ?? 0);
        const radius = wSpec.blastRadius || 8;

        newEventsToInsert.push({
          roomId: room.id,
          eventType: "explosion",
          actorId: me.playerId,
          weaponId: wSpec.id,
          payloadJson: {
            x: gx,
            y: gy,
            z: gz,
            kind: wSpec.throwableEffect || "frag",
          },
        });

        if (wSpec.damage > 0) {
          for (const victim of members) {
            if (victim.health <= 0) continue;
            if (
              modeSpec.teamBased &&
              victim.team === me.team &&
              victim.id !== me.id
            ) {
              continue;
            }
            const d = Math.hypot(
              victim.posX - gx,
              victim.posY + 0.9 - gy,
              victim.posZ - gz
            );
            if (d <= radius) {
              const los = hasLineOfSight(
                mapSpec,
                destroyedSet,
                gx,
                gy + 0.3,
                gz,
                victim.posX,
                victim.posY + 1.0,
                victim.posZ
              );
              if (!los) continue;
              const raw = (1 - d / radius) * wSpec.damage;
              const res = applyDamageWithArmor(
                victim.health,
                victim.armor,
                raw,
                wSpec.armorPenetration
              );
              victim.health = res.nextHealth;
              victim.armor = res.nextArmor;
              if (victim.id !== me.id) {
                myDamageDelta += res.dealt;
              }
              const eliminated = victim.health <= 0;
              if (eliminated) {
                victim.deaths += 1;
                victim.stance = "dead";
                victim.respawnAtMs = nowMs + 3000;
                if (victim.id !== me.id) {
                  me.kills += 1;
                  me.streak += 1;
                  me.score += 100;
                  myKillsDelta += 1;
                  if (room.gameMode === "tdm") {
                    if (me.team === "alpha") alphaScore += 1;
                    else if (me.team === "bravo") bravoScore += 1;
                  }
                }
                newEventsToInsert.push({
                  roomId: room.id,
                  eventType: "kill",
                  actorId: me.playerId,
                  targetId: victim.playerId,
                  weaponId: wSpec.id,
                  headshot: false,
                  payloadJson: {
                    killerName: me.callsign,
                    victimName: victim.isBot
                      ? `[BOT] ${victim.callsign}`
                      : victim.callsign,
                    killerTeam: me.team,
                    victimTeam: victim.team,
                    weaponName: wSpec.codeName,
                    streak: me.streak,
                  },
                });
                if (eliminated) {
                  await spawnLootForVictim(victim);
                }
              }

              await db
                .update(roomPlayers)
                .set({
                  health: victim.health,
                  armor: victim.armor,
                  deaths: victim.deaths,
                  stance: victim.stance,
                  respawnAtMs: victim.respawnAtMs,
                })
                .where(eq(roomPlayers.id, victim.id));

              if (victim.id !== me.id) {
                confirmedHits.push({
                  targetPlayerId: victim.playerId,
                  damage: res.dealt,
                  headshot: false,
                  eliminated,
                });
              }
            }
          }
        }
      }
    }
  }

  // Persist calling player's updated server state
  await db
    .update(roomPlayers)
    .set({
      posX: me.posX,
      posY: me.posY,
      posZ: me.posZ,
      yaw: me.yaw,
      pitch: me.pitch,
      stance: me.stance,
      activeWeaponId: me.activeWeaponId,
      health: me.health,
      armor: me.armor,
      kills: me.kills,
      deaths: me.deaths,
      score: me.score,
      streak: me.streak,
      gunGameTier: me.gunGameTier,
      lastShotAtMs: me.lastShotAtMs,
      lastHeartbeatAt: me.lastHeartbeatAt,
    })
    .where(eq(roomPlayers.id, me.id));

  if (myKillsDelta > 0 || myDamageDelta > 0) {
    await recordCombatProgress({
      playerId: me.playerId,
      killsDelta: myKillsDelta,
      deathsDelta: 0,
      assistsDelta: 0,
      headshotsDelta: myHeadshotsDelta,
      damageDelta: myDamageDelta,
      xpDelta: myKillsDelta * 120 + myHeadshotsDelta * 50,
      creditsDelta: myKillsDelta * 25,
      streakReached: me.streak,
      weaponId: me.activeWeaponId,
    });
  }

  // 9. Authoritative Server Simulation Step (Domination Zones + AI Combat Bots)
  const serverStepMs = nowMs - room.updatedAt.getTime();
  if (room.status === "active" && serverStepMs >= 140) {
    const dtSec = Math.min(0.5, serverStepMs / 1000);

    // Domination zone control logic
    if (room.gameMode === "domination") {
      for (const zone of worldState.zones) {
        let alphaInside = 0;
        let bravoInside = 0;
        for (const m of members) {
          if (m.health <= 0) continue;
          const dist = Math.hypot(m.posX - zone.x, m.posZ - zone.z);
          if (dist <= 5.5) {
            if (m.team === "alpha") alphaInside++;
            else if (m.team === "bravo") bravoInside++;
          }
        }
        if (alphaInside > 0 && bravoInside === 0) {
          zone.progress = Math.min(
            100,
            zone.progress + dtSec * 24 * alphaInside
          );
          if (zone.progress >= 100 && zone.owner !== "alpha") {
            zone.owner = "alpha";
            newEventsToInsert.push({
              roomId: room.id,
              eventType: "capture",
              actorId: me.playerId,
              payloadJson: { zoneId: zone.id, owner: "alpha" },
            });
          }
        } else if (bravoInside > 0 && alphaInside === 0) {
          zone.progress = Math.max(
            -100,
            zone.progress - dtSec * 24 * bravoInside
          );
          if (zone.progress <= -100 && zone.owner !== "bravo") {
            zone.owner = "bravo";
            newEventsToInsert.push({
              roomId: room.id,
              eventType: "capture",
              actorId: me.playerId,
              payloadJson: { zoneId: zone.id, owner: "bravo" },
            });
          }
        }

        if (zone.owner === "alpha" && Math.random() < dtSec * 1.1) {
          alphaScore += 1;
        } else if (zone.owner === "bravo" && Math.random() < dtSec * 1.1) {
          bravoScore += 1;
        }
      }
    }

    // Authoritative AI Bot Combat & Waypoint Navigation across ALL modes
    const bots = members.filter((m) => m.isBot && m.health > 0);
    if (bots.length > 0) {
      const diff = worldState.botDifficulty || "regular";
      const diffProfile =
        diff === "recruit"
          ? { fireGapMs: 920, baseAcc: 0.3, dmgMult: 0.48, speedMult: 0.85 }
          : diff === "veteran"
            ? { fireGapMs: 490, baseAcc: 0.6, dmgMult: 0.78, speedMult: 1.08 }
            : diff === "apex"
              ? { fireGapMs: 360, baseAcc: 0.74, dmgMult: 0.9, speedMult: 1.18 }
              : { fireGapMs: 650, baseAcc: 0.46, dmgMult: 0.64, speedMult: 1.0 };

      const waypoints = mapSpec.botWaypoints;

      for (const bot of bots) {
        // Find nearest enemy + nearest visible enemy
        let nearestEnemy: (typeof members)[number] | null = null;
        let nearestDist = 999;
        let visibleEnemy: (typeof members)[number] | null = null;
        let visibleDist = 999;

        for (const other of members) {
          if (other.id === bot.id || other.health <= 0) continue;
          if (modeSpec.teamBased && other.team === bot.team) continue;
          const d = Math.hypot(other.posX - bot.posX, other.posZ - bot.posZ);
          if (d < nearestDist) {
            nearestDist = d;
            nearestEnemy = other;
          }
          if (d < 46 && d < visibleDist) {
            const canSee = hasLineOfSight(
              mapSpec,
              destroyedSet,
              bot.posX,
              bot.posY + 1.5,
              bot.posZ,
              other.posX,
              other.posY + 1.25,
              other.posZ
            );
            if (canSee) {
              visibleDist = d;
              visibleEnemy = other;
            }
          }
        }

        // Select tactical goal: Domination uncaptured sector, visible enemy, or flanking waypoint
        let goalX = 0;
        let goalZ = 0;
        if (room.gameMode === "domination" && worldState.zones.length > 0) {
          const targetZones = worldState.zones.filter(
            (z) => z.owner !== bot.team
          );
          const pickPool =
            targetZones.length > 0 ? targetZones : worldState.zones;
          const zIdx = Math.abs(bot.playerId) % pickPool.length;
          goalX = pickPool[zIdx].x;
          goalZ = pickPool[zIdx].z;
        } else if (visibleEnemy) {
          goalX = visibleEnemy.posX;
          goalZ = visibleEnemy.posZ;
        } else if (waypoints.length > 0) {
          const wpIdx =
            (Math.floor(nowMs / 6000) + Math.abs(bot.playerId) * 3) %
            waypoints.length;
          goalX = waypoints[wpIdx].x;
          goalZ = waypoints[wpIdx].z;
        } else if (nearestEnemy) {
          goalX = nearestEnemy.posX;
          goalZ = nearestEnemy.posZ;
        }

        const toGoalX = goalX - bot.posX;
        const toGoalZ = goalZ - bot.posZ;
        const goalDist = Math.hypot(toGoalX, toGoalZ);

        // Tactical strafe when engaged, brisk patrol advance otherwise
        const strafeAngle =
          Math.sin(nowMs * 0.0024 + bot.playerId * 1.7) * 0.95;
        const desiredYaw =
          Math.atan2(-toGoalX, -toGoalZ) +
          (visibleEnemy && visibleDist < 16 ? strafeAngle : 0);
        const speed =
          (visibleEnemy && visibleDist < 14 ? 3.8 : 5.4) *
          diffProfile.speedMult;

        if (goalDist > 2.2 || visibleEnemy) {
          // Test desired direction + steering angles to smoothly navigate around cover
          const steerAngles = [0, 0.9, -0.9, 1.75, -1.75];
          let moved = false;
          for (const offsetAng of steerAngles) {
            const tryYaw = desiredYaw + offsetAng;
            const stepX = -Math.sin(tryYaw) * speed * dtSec;
            const stepZ = -Math.cos(tryYaw) * speed * dtSec;
            const candX = Math.max(
              -mapSpec.boundsHalfX + 1.4,
              Math.min(mapSpec.boundsHalfX - 1.4, bot.posX + stepX)
            );
            const candZ = Math.max(
              -mapSpec.boundsHalfZ + 1.4,
              Math.min(mapSpec.boundsHalfZ - 1.4, bot.posZ + stepZ)
            );
            if (
              hasLineOfSight(
                mapSpec,
                destroyedSet,
                bot.posX,
                0.9,
                bot.posZ,
                candX,
                0.9,
                candZ
              )
            ) {
              bot.posX = candX;
              bot.posZ = candZ;
              if (!visibleEnemy) bot.yaw = tryYaw;
              bot.stance = speed > 4.6 && !visibleEnemy ? "sprint" : "stand";
              moved = true;
              break;
            }
          }
          if (!moved) {
            bot.stance = "stand";
          }
        }

        // Aim & engage visible enemy target
        const targetToShoot = visibleEnemy;
        if (targetToShoot && visibleDist < 46) {
          const dx = targetToShoot.posX - bot.posX;
          const dz = targetToShoot.posZ - bot.posZ;
          bot.yaw = Math.atan2(-dx, -dz);
          bot.stance =
            Math.sin(nowMs * 0.003 + bot.playerId) > 0.65 ? "crouch" : "ads";

          if (nowMs - bot.lastShotAtMs > diffProfile.fireGapMs) {
            bot.lastShotAtMs = nowMs;
            const spreadJitter = diff === "apex" ? 0.55 : diff === "recruit" ? 1.4 : 0.95;
            newEventsToInsert.push({
              roomId: room.id,
              eventType: "fire",
              actorId: bot.playerId,
              weaponId: bot.activeWeaponId,
              payloadJson: {
                ox: bot.posX,
                oy: bot.posY + 1.45,
                oz: bot.posZ,
                tx: targetToShoot.posX + (Math.random() - 0.5) * spreadJitter,
                ty: targetToShoot.posY + 1.25,
                tz: targetToShoot.posZ + (Math.random() - 0.5) * spreadJitter,
              },
            });

            const hitChance = Math.max(
              0.12,
              diffProfile.baseAcc - visibleDist * 0.0075
            );
            if (Math.random() < hitChance) {
              const wSpec =
                WEAPONS[bot.activeWeaponId] ?? WEAPONS.ar_vanguard;
              const isHeadshot =
                diff === "apex"
                  ? Math.random() < 0.22
                  : diff === "veteran"
                    ? Math.random() < 0.14
                    : Math.random() < 0.07;

              const dmgRes = applyDamageWithArmor(
                targetToShoot.health,
                targetToShoot.armor,
                wSpec.damage *
                  diffProfile.dmgMult *
                  (isHeadshot ? 1.35 : 1.0),
                wSpec.armorPenetration
              );
              targetToShoot.health = dmgRes.nextHealth;
              targetToShoot.armor = dmgRes.nextArmor;

              if (targetToShoot.health <= 0) {
                targetToShoot.deaths += 1;
                targetToShoot.streak = 0;
                targetToShoot.stance = "dead";
                targetToShoot.respawnAtMs = nowMs + 3000;
                bot.kills += 1;
                bot.streak += 1;
                bot.score += isHeadshot ? 125 : 100;

                if (room.gameMode === "gun_game") {
                  bot.gunGameTier = Math.min(
                    GUN_GAME_LADDER.length - 1,
                    bot.gunGameTier + 1
                  );
                  bot.activeWeaponId = GUN_GAME_LADDER[bot.gunGameTier];
                }
                if (room.gameMode === "tdm") {
                  if (bot.team === "alpha") alphaScore += 1;
                  else if (bot.team === "bravo") bravoScore += 1;
                }
                newEventsToInsert.push({
                  roomId: room.id,
                  eventType: "kill",
                  actorId: bot.playerId,
                  targetId: targetToShoot.playerId,
                  weaponId: wSpec.id,
                  headshot: isHeadshot,
                  payloadJson: {
                    killerName: `[BOT] ${bot.callsign}`,
                    victimName: targetToShoot.isBot
                      ? `[BOT] ${targetToShoot.callsign}`
                      : targetToShoot.callsign,
                    killerTeam: bot.team,
                    victimTeam: targetToShoot.team,
                    weaponName: wSpec.codeName,
                    streak: bot.streak,
                  },
                });
                await spawnLootForVictim(targetToShoot);
              }

              await db
                .update(roomPlayers)
                .set({
                  health: targetToShoot.health,
                  armor: targetToShoot.armor,
                  deaths: targetToShoot.deaths,
                  streak: targetToShoot.streak,
                  stance: targetToShoot.stance,
                  respawnAtMs: targetToShoot.respawnAtMs,
                })
                .where(eq(roomPlayers.id, targetToShoot.id));
            }
          }
        }

        await db
          .update(roomPlayers)
          .set({
            posX: bot.posX,
            posZ: bot.posZ,
            yaw: bot.yaw,
            stance: bot.stance,
            kills: bot.kills,
            streak: bot.streak,
            score: bot.score,
            gunGameTier: bot.gunGameTier,
            activeWeaponId: bot.activeWeaponId,
            lastShotAtMs: bot.lastShotAtMs,
            lastHeartbeatAt: new Date(),
          })
          .where(eq(roomPlayers.id, bot.id));
      }
    }
  }

  // 10. Check Match End Conditions (Practice Range stays open continuously)
  const elapsedSec = Math.floor((nowMs - room.startedAt.getTime()) / 1000);
  const remainingSec = isPracticeRange
    ? 1800
    : Math.max(0, room.durationSec - elapsedSec);

  let shouldFinish = !isPracticeRange && remainingSec <= 0;
  if (!isPracticeRange) {
    if (modeSpec.teamBased) {
      if (alphaScore >= room.scoreLimit || bravoScore >= room.scoreLimit) {
        shouldFinish = true;
      }
    } else if (room.gameMode === "gun_game") {
      if (members.some((m) => m.gunGameTier >= GUN_GAME_LADDER.length)) {
        shouldFinish = true;
      }
    } else {
      if (members.some((m) => m.kills >= room.scoreLimit)) {
        shouldFinish = true;
      }
    }
  }

  let matchShareCode: string | null = null;

  if (room.status === "active" && shouldFinish) {
    room.status = "finished";
    const sorted = [...members].sort(
      (a, b) => b.score - a.score || b.kills - a.kills
    );
    const mvp = sorted[0];
    const winnerLabel = modeSpec.teamBased
      ? alphaScore > bravoScore
        ? "ALPHA SQUAD VICTORY"
        : bravoScore > alphaScore
          ? "BRAVO SQUAD VICTORY"
          : "TACTICAL DRAW"
      : `${mvp?.callsign || "OPERATOR"} VICTORY`;

    matchShareCode = `DZ-${room.roomCode}-${Math.floor(10 + Math.random() * 89)}`;

    const highlights: string[] = [];
    if (mvp) {
      highlights.push(
        `MVP: ${mvp.isBot ? `[BOT] ${mvp.callsign}` : mvp.callsign} (${mvp.kills} Eliminations / ${mvp.score} PTS)`
      );
    }
    const sharpshooter = [...members].sort((a, b) => b.kills - a.kills)[0];
    if (sharpshooter) {
      highlights.push(
        `Apex Eliminator: ${sharpshooter.callsign} dominated ${mapSpec.name}`
      );
    }

    await db
      .insert(matchHistory)
      .values({
        shareCode: matchShareCode,
        roomCode: room.roomCode,
        mapId: room.mapId,
        gameMode: room.gameMode,
        winnerLabel,
        mvpCallsign: mvp?.callsign || player.callsign,
        durationSec: Math.max(10, elapsedSec),
        highlightsJson: highlights,
        scoreboardJson: sorted.map((s) => ({
          callsign: s.callsign,
          team: s.team,
          kills: s.kills,
          deaths: s.deaths,
          assists: s.assists,
          score: s.score,
          isBot: s.isBot,
        })),
      })
      .onConflictDoNothing();

    // Award match completion & win progression to human participants
    for (const h of members.filter((m) => !m.isBot)) {
      const won = modeSpec.teamBased
        ? (h.team === "alpha" && alphaScore > bravoScore) ||
          (h.team === "bravo" && bravoScore > alphaScore)
        : mvp?.id === h.id;
      await recordCombatProgress({
        playerId: h.playerId,
        killsDelta: 0,
        deathsDelta: 0,
        assistsDelta: 0,
        headshotsDelta: 0,
        damageDelta: 0,
        xpDelta: won ? 450 : 200,
        creditsDelta: won ? 180 : 80,
        streakReached: h.streak,
        matchCompleted: true,
        matchWon: won,
      });
    }
  }

  // Update Room state
  await db
    .update(multiplayerRooms)
    .set({
      status: room.status,
      alphaScore,
      bravoScore,
      worldStateJson: worldState,
      endedAt: room.status === "finished" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(multiplayerRooms.id, room.id));

  if (newEventsToInsert.length > 0) {
    await db.insert(roomEvents).values(newEventsToInsert);
  }

  const sinceEventId = Number(body.sinceEventId || 0);
  const recentEvents = await db
    .select()
    .from(roomEvents)
    .where(
      and(
        eq(roomEvents.roomId, room.id),
        gt(roomEvents.id, sinceEventId)
      )
    )
    .limit(60);

  // Dedicated chat history (last 25 messages) so late-joiners / LAN players see context
  const chatHistory = await db
    .select()
    .from(roomEvents)
    .where(eq(roomEvents.roomId, room.id))
    .limit(120);
  const chatMessages = chatHistory
    .filter((e) => e.eventType === "chat" || e.eventType === "emoji")
    .slice(-25)
    .map((e) => {
      const p = (e.payloadJson ?? {}) as Record<string, unknown>;
      // team-only messages are only revealed to same-team members
      if (p.scope === "team" && p.team !== me.team) return null;
      return {
        id: e.id,
        type: e.eventType,
        actorId: e.actorId,
        callsign: String(p.callsign ?? "OPERATOR"),
        team: String(p.team ?? "solo"),
        text: String(p.text ?? ""),
        emoji: typeof p.emoji === "string" ? p.emoji : undefined,
        scope: p.scope === "team" ? "team" : "all",
        at: Number(p.at ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const voiceSignalsForMe = recentEvents
    .filter((e) => e.eventType === "voice_signal")
    .map((e) => {
      const p = (e.payloadJson ?? {}) as Record<string, unknown>;
      return {
        id: e.id,
        actorId: e.actorId,
        targetId: e.targetId,
        ...(p as Record<string, unknown>),
      };
    })
    .filter((s) => {
      const to = (s as { toPlayerId?: number | null }).toPlayerId;
      return to === null || to === undefined || to === me.playerId;
    })
    .slice(-20);

  // Filter active human players (disconnected > 45s hidden unless they reconnect)
  const activePlayers = members.filter(
    (m) => m.isBot || nowMs - m.lastHeartbeatAt.getTime() < 45_000
  );

  // Lookup shareCode if room already finished earlier
  if (room.status === "finished" && !matchShareCode) {
    const hist = await db
      .select()
      .from(matchHistory)
      .where(eq(matchHistory.roomCode, room.roomCode))
      .limit(1);
    if (hist[0]) matchShareCode = hist[0].shareCode;
  }

  return NextResponse.json({
    room: {
      id: room.id,
      roomCode: room.roomCode,
      name: room.name,
      mapId: room.mapId,
      gameMode: room.gameMode,
      status: room.status,
      allowPracticeBots: room.allowPracticeBots,
      scoreLimit: room.scoreLimit,
      alphaScore,
      bravoScore,
      remainingSec,
      worldState,
      matchShareCode,
    },
    me: members.find((m) => m.playerId === player.id),
    players: activePlayers,
    confirmedHits,
    justRespawned,
    pickupConfirmed,
    events: recentEvents,
    chatMessages,
    voiceSignals: voiceSignalsForMe,
    latestEventId:
      recentEvents.length > 0
        ? recentEvents[recentEvents.length - 1].id
        : sinceEventId,
  });
}
