"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Crosshair,
  Users,
  Swords,
  Shield,
  Award,
  Settings as SettingsIcon,
  User,
  Package,
  Play,
  RefreshCw,
  Lock,
  Check,
  Sparkles,
  Trophy,
  UserPlus,
  Send,
  Radio,
  Bot,
  Globe,
  Search,
  Target,
} from "lucide-react";
import type {
  BotDifficulty,
  LoadoutConfig,
  PlayerSettingsConfig,
  WeaponProgressEntry,
} from "@/db/schema";
import {
  ACHIEVEMENTS,
  AVATARS,
  GAME_MODES,
  OPERATORS,
  SKINS,
  WEAPONS,
  type WeaponCategory,
} from "@/game/catalog";
import { MAPS } from "@/game/maps";
import { soundEngine } from "@/game/audio";
import Showcase3DCanvas from "./Showcase3DCanvas";
import InGameArena from "./InGameArena";

type NavTab =
  | "play"
  | "multiplayer"
  | "loadout"
  | "weapons"
  | "characters"
  | "inventory"
  | "missions"
  | "profile"
  | "settings";

interface PlayerProfileDTO {
  id: number;
  callsign: string;
  avatarId: string;
  operatorId: string;
  skinId: string;
  xp: number;
  level: number;
  credits: number;
  kills: number;
  deaths: number;
  assists: number;
  wins: number;
  matchesPlayed: number;
  headshots: number;
  totalDamage: number;
  highestStreak: number;
  loadoutJson: LoadoutConfig;
  unlockedItemsJson: string[];
  weaponXpJson: Record<string, WeaponProgressEntry>;
  achievementsJson: string[];
  settingsJson: PlayerSettingsConfig;
  levelInfo: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPct: number;
  };
}

interface ChallengeDTO {
  id: number;
  challengeKey: string;
  category: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardXp: number;
  rewardCredits: number;
  rewardCosmetic: string | null;
  claimed: boolean;
}

interface RoomSummaryDTO {
  id: number;
  roomCode: string;
  name: string;
  mapId: string;
  gameMode: string;
  allowPracticeBots: boolean;
  humanCount: number;
  botCount: number;
  maxPlayers: number;
  scoreLimit: number;
  alphaScore: number;
  bravoScore: number;
  isLan?: boolean;
  lanName?: string | null;
  lanRegion?: string | null;
  network?: "online" | "lan";
  voiceEnabled?: boolean;
}

interface ActiveMatchSession {
  roomCode: string;
  mapId: string;
  gameMode: string;
  isPracticeRange: boolean;
  allowPracticeBots: boolean;
  botDifficulty: BotDifficulty;
  initialSpawn?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    team: string;
  };
}

export default function DeadzoneCommandCenter() {
  const [nav, setNav] = useState<NavTab>("play");
  const [loading, setLoading] = useState(true);
  const [deploying, setDeploying] = useState(false);
  const [matchmakingStage, setMatchmakingStage] = useState<string>("FINDING DEDICATED SERVER…");
  const [toast, setToast] = useState<string | null>(null);
  const cancelDeployRef = React.useRef(false);

  const [player, setPlayer] = useState<PlayerProfileDTO | null>(null);
  const [challenges, setChallenges] = useState<ChallengeDTO[]>([]);
  const [reconnectRoom, setReconnectRoom] = useState<{
    roomCode: string;
    roomName: string;
    mapId: string;
    gameMode: string;
  } | null>(null);

  // Active 3D Match Session
  const [activeMatch, setActiveMatch] = useState<ActiveMatchSession | null>(
    null
  );

  // Play & Lobby configuration
  const [selectedMode, setSelectedMode] = useState<
    "ffa" | "tdm" | "domination" | "gun_game" | "practice" | "private"
  >("ffa");
  const [selectedMap, setSelectedMap] = useState<string>("industrial_chaos");
  const [matchBotCount, setMatchBotCount] = useState<number>(9);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("regular");
  const [practiceSparringBots, setPracticeSparringBots] = useState<number>(0);

  // Multiplayer Browser & Custom Room state (5v5 = 10 combatants max)
  const [rooms, setRooms] = useState<RoomSummaryDTO[]>([]);
  const [lanRooms, setLanRooms] = useState<RoomSummaryDTO[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [customRoomName, setCustomRoomName] = useState("");
  const [customPublic, setCustomPublic] = useState(true);
  const [customBotCount, setCustomBotCount] = useState<number>(9);
  const [customScoreLimit, setCustomScoreLimit] = useState(25);
  const [lanName, setLanName] = useState("");
  const [lanRegion, setLanRegion] = useState("NEARBY WIFI");
  const [lanInvite, setLanInvite] = useState<string | null>(null);

  // Friends & Party Invites
  const [friends, setFriends] = useState<
    Array<{
      friendId: number;
      callsign: string;
      avatarId: string;
      level: number;
      kills: number;
      wins: number;
    }>
  >([]);
  const [incomingInvites, setIncomingInvites] = useState<
    Array<{ fromCallsign: string; partyRoomCode: string }>
  >([]);
  const [directory, setDirectory] = useState<
    Array<{ id: number; callsign: string; level: number }>
  >([]);
  const [friendCallsignInput, setFriendCallsignInput] = useState("");

  // Weapons & Armory inspection state
  const [weaponFilter, setWeaponFilter] = useState<"all" | WeaponCategory>(
    "all"
  );
  const [inspectedWeaponId, setInspectedWeaponId] =
    useState<string>("ar_vanguard");

  // Profile & Leaderboards
  const [callsignDraft, setCallsignDraft] = useState("");
  const [leaderboard, setLeaderboard] = useState<
    Array<{
      id: number;
      callsign: string;
      level: number;
      xp: number;
      kills: number;
      deaths: number;
      wins: number;
      headshots: number;
      highestStreak: number;
    }>
  >([]);
  const [recentMatches, setRecentMatches] = useState<
    Array<{
      id: number;
      shareCode: string;
      mapId: string;
      gameMode: string;
      winnerLabel: string;
      mvpCallsign: string;
      highlightsJson: string[];
    }>
  >([]);
  const [lookupShareCode, setLookupShareCode] = useState("");
  const [lookedUpMatch, setLookedUpMatch] = useState<{
    shareCode: string;
    winnerLabel: string;
    mvpCallsign: string;
    mapId: string;
    gameMode: string;
    highlightsJson: string[];
  } | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (!res.ok) return;
      const data = await res.json();
      setPlayer(data.player);
      setCallsignDraft(data.player.callsign);
      setChallenges(data.challenges || []);
      setReconnectRoom(data.reconnectRoom || null);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRooms = useCallback(async () => {
    const res = await fetch("/api/rooms");
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms || []);
      setLanRooms(data.lanRooms || (data.rooms || []).filter((r: RoomSummaryDTO) => r.isLan));
    }
  }, []);

  const fetchFriends = useCallback(async () => {
    const res = await fetch("/api/friends");
    if (res.ok) {
      const data = await res.json();
      setFriends(data.friends || []);
      setIncomingInvites(data.incomingInvites || []);
      setDirectory(data.directory || []);
    }
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    const res = await fetch("/api/leaderboard");
    if (res.ok) {
      const data = await res.json();
      setLeaderboard(data.leaderboard || []);
      setRecentMatches(data.recentMatches || []);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
    fetchRooms();
    fetchFriends();
    fetchLeaderboard();
    // LAN invite deep-link: /?join=ABC123&net=lan
    try {
      const u = new URL(window.location.href);
      const join = (u.searchParams.get("join") ?? "").trim().toUpperCase();
      if (join.length >= 4 && join.length <= 8) {
        setJoinCodeInput(join);
        setNav("multiplayer");
      }
    } catch {
      // ignore
    }
  }, [fetchProfile, fetchRooms, fetchFriends, fetchLeaderboard]);

  useEffect(() => {
    if (nav === "multiplayer") {
      fetchRooms();
      fetchFriends();
    } else if (nav === "profile") {
      fetchLeaderboard();
      fetchProfile();
    } else if (nav === "missions") {
      fetchProfile();
    }
  }, [nav, fetchRooms, fetchFriends, fetchLeaderboard, fetchProfile]);

  const patchProfile = async (payload: Record<string, unknown>) => {
    const previousPlayer = player;

    // Optimistically update simple profile fields and mergeable preferences.
    if (previousPlayer) {
      const optimisticPlayer = { ...previousPlayer };
      if (typeof payload.callsign === "string") {
        optimisticPlayer.callsign = payload.callsign.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16);
      }
      if (typeof payload.avatarId === "string") optimisticPlayer.avatarId = payload.avatarId;
      if (typeof payload.operatorId === "string") optimisticPlayer.operatorId = payload.operatorId;
      if (typeof payload.skinId === "string") optimisticPlayer.skinId = payload.skinId;
      if (payload.loadout && typeof payload.loadout === "object") {
        optimisticPlayer.loadoutJson = { ...optimisticPlayer.loadoutJson, ...(payload.loadout as typeof optimisticPlayer.loadoutJson) };
      }
      if (payload.settings && typeof payload.settings === "object") {
        optimisticPlayer.settingsJson = { ...optimisticPlayer.settingsJson, ...(payload.settings as typeof optimisticPlayer.settingsJson) };
      }
      setPlayer(optimisticPlayer);
    }

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (previousPlayer) setPlayer(previousPlayer);
        notify(data.error || "Update failed");
        return false;
      }
      setPlayer(data.player);
      setChallenges(data.challenges || []);
      return true;
    } catch {
      if (previousPlayer) setPlayer(previousPlayer);
      notify("Connection failed. Your changes were rolled back.");
      return false;
    }
  };

  const handleDeployMatch = async (opts: {
    quickMatch: boolean;
    isPracticeRange?: boolean;
    forceMode?: "ffa" | "tdm" | "domination" | "gun_game" | "practice" | "private";
    botCount?: number;
    customName?: string;
    isPublic?: boolean;
    scoreLimit?: number;
    network?: "online" | "lan";
    lanName?: string;
    lanRegion?: string;
  }) => {
    if (deploying) return;
    cancelDeployRef.current = false;
    setDeploying(true);
    setMatchmakingStage("FINDING DEDICATED SERVER…");
    soundEngine.playUiClick(true);

    const stageTimer = setTimeout(
      () => setMatchmakingStage("RESERVING 5v5 LOBBY SLOTS…"),
      900
    );
    const stageTimer2 = setTimeout(
      () => setMatchmakingStage("SYNCING DAY-ARENA SNAPSHOT…"),
      1900
    );

    const modeToUse = opts.forceMode ?? selectedMode;
    const isRange =
      Boolean(opts.isPracticeRange) || modeToUse === "practice";
    const botsToSpawn =
      opts.botCount !== undefined
        ? opts.botCount
        : isRange
          ? practiceSparringBots
          : matchBotCount;

    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quickMatch: opts.quickMatch,
          mapId: selectedMap,
          gameMode: modeToUse,
          isPracticeRange: isRange,
          allowPracticeBots: isRange || botsToSpawn > 0,
          botCount: botsToSpawn,
          botDifficulty,
          name: opts.customName,
          isPublic: opts.isPublic ?? !isRange,
          scoreLimit: opts.scoreLimit,
          network: opts.network ?? "online",
          lanName: opts.lanName,
          lanRegion: opts.lanRegion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not initialize combat server");
        return;
      }

      const isLanRoom =
        opts.network === "lan" ||
        data.room.worldStateJson?.network === "lan" ||
        Boolean(data.room.worldStateJson?.isLan);
      if (isLanRoom) {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        setLanInvite(
          `LAN ${data.room.roomCode} • Same-WiFi join link: ${origin}/?join=${data.room.roomCode}&net=lan`
        );
        fetchRooms();
      }

      if (cancelDeployRef.current) return;
      setMatchmakingStage("CONNECTION ESTABLISHED — DEPLOYING…");
      setActiveMatch({
        roomCode: data.room.roomCode,
        mapId: data.room.mapId,
        gameMode: data.room.gameMode,
        isPracticeRange:
          data.room.gameMode === "practice" ||
          Boolean(data.room.worldStateJson?.isPracticeRange) ||
          isRange,
        allowPracticeBots: data.room.allowPracticeBots,
        botDifficulty: data.room.worldStateJson?.botDifficulty ?? botDifficulty,
        initialSpawn: data.membership
          ? {
              x: data.membership.posX,
              y: data.membership.posY,
              z: data.membership.posZ,
              yaw: data.membership.yaw,
              team: data.membership.team,
            }
          : undefined,
      });
    } finally {
      clearTimeout(stageTimer);
      clearTimeout(stageTimer2);
      if (!cancelDeployRef.current) setDeploying(false);
    }
  };

  const handleCancelMatchmaking = () => {
    cancelDeployRef.current = true;
    setDeploying(false);
    soundEngine.playUiClick(false);
    notify("Matchmaking cancelled");
  };

  const handleJoinByCode = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setDeploying(true);
    soundEngine.playUiClick(true);

    try {
      const res = await fetch("/api/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || `Could not join room ${clean}`);
        return;
      }

      setActiveMatch({
        roomCode: data.room.roomCode,
        mapId: data.room.mapId,
        gameMode: data.room.gameMode,
        isPracticeRange:
          data.room.gameMode === "practice" ||
          Boolean(data.room.worldStateJson?.isPracticeRange),
        allowPracticeBots: data.room.allowPracticeBots,
        botDifficulty: data.room.worldStateJson?.botDifficulty ?? "regular",
        initialSpawn: data.membership
          ? {
              x: data.membership.posX,
              y: data.membership.posY,
              z: data.membership.posZ,
              yaw: data.membership.yaw,
              team: data.membership.team,
            }
          : undefined,
      });
    } finally {
      setDeploying(false);
    }
  };

  const handleClaimChallenge = async (challengeId: number) => {
    soundEngine.playUiClick(true);
    const res = await fetch("/api/challenges/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId }),
    });
    const data = await res.json();
    if (res.ok) {
      setPlayer(data.player);
      setChallenges(data.challenges || []);
      notify("Mission reward claimed!");
    } else {
      notify(data.error || "Unable to claim");
    }
  };

  const handleAddFriend = async (callsignToUse?: string) => {
    const target = (callsignToUse ?? friendCallsignInput).trim();
    if (!target) return;
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_friend", callsign: target }),
    });
    const data = await res.json();
    if (res.ok) {
      setFriendCallsignInput("");
      fetchFriends();
      notify(`Connected with operator ${target.toUpperCase()}`);
    } else {
      notify(data.error || "Operator not found");
    }
  };

  const handleInviteFriendToLobby = async (friendId: number) => {
    // Create a room if no reconnectRoom, or invite to active room code
    let codeToInvite = reconnectRoom?.roomCode;
    if (!codeToInvite) {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quickMatch: false,
          mapId: selectedMap,
          gameMode: selectedMode,
          allowPracticeBots: false,
          isPublic: true,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        codeToInvite = d.room.roomCode;
        setReconnectRoom({
          roomCode: d.room.roomCode,
          roomName: d.room.name,
          mapId: d.room.mapId,
          gameMode: d.room.gameMode,
        });
        fetchRooms();
      }
    }

    if (codeToInvite) {
      await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_party_invite",
          friendId,
          roomCode: codeToInvite,
        }),
      });
      notify(`Party invite sent for Room #${codeToInvite}`);
    }
  };

  const handleLookupShareCode = async () => {
    if (!lookupShareCode.trim()) return;
    const res = await fetch(
      `/api/leaderboard?shareCode=${encodeURIComponent(lookupShareCode.trim())}`
    );
    if (res.ok) {
      const data = await res.json();
      if (data.match) {
        setLookedUpMatch(data.match);
      } else {
        notify("Share code not found");
      }
    }
  };

  // Render Live Full-Screen 3D Combat Arena when deployed
  if (activeMatch && player) {
    return (
      <InGameArena
        roomCode={activeMatch.roomCode}
        mapId={activeMatch.mapId}
        gameMode={activeMatch.gameMode}
        isPracticeRange={activeMatch.isPracticeRange}
        allowPracticeBots={activeMatch.allowPracticeBots}
        botDifficulty={activeMatch.botDifficulty}
        myPlayerId={player.id}
        myCallsign={player.callsign}
        initialSpawn={activeMatch.initialSpawn}
        operatorId={player.operatorId}
        skinId={player.skinId}
        loadout={player.loadoutJson}
        settings={player.settingsJson}
        onUpdateSettings={(nextSettings) => {
          setPlayer({ ...player, settingsJson: nextSettings });
          patchProfile({ settings: nextSettings });
        }}
        onUpdateLoadout={(nextLoadout) => {
          setPlayer({ ...player, loadoutJson: nextLoadout });
          patchProfile({ loadout: nextLoadout });
        }}
        onExitMatch={() => {
          setActiveMatch(null);
          fetchProfile();
          fetchRooms();
          fetchLeaderboard();
        }}
      />
    );
  }

  if (loading || !player) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#07090E] text-white">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
        <div className="mt-4 font-mono text-xs tracking-[0.3em] text-slate-400">
          INITIALIZING DEADZONE TACTICAL ENGINE...
        </div>
      </div>
    );
  }

  const currentAvatar =
    AVATARS.find((a) => a.id === player.avatarId) ?? AVATARS[0];
  const unlockedSet = new Set(player.unlockedItemsJson || []);
  const claimableCount = challenges.filter(
    (c) => !c.claimed && c.progress >= c.target
  ).length;

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* Notification Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded border border-cyan-400/60 bg-slate-900/95 px-5 py-3 font-mono text-xs font-bold text-cyan-300 shadow-2xl">
          {toast}
        </div>
      )}

      {/* Matchmaking overlay: finding animation + queue/connection status + cancel */}
      {deploying && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
            <h2 className="mt-4 text-lg font-black tracking-widest text-white">
              FINDING 5v5 MATCH
            </h2>
            <p className="mt-1 font-mono text-xs text-cyan-300">
              {matchmakingStage}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-[11px]">
              <div className="rounded border border-slate-800 bg-slate-950 p-2">
                <div className="text-slate-400">QUEUE</div>
                <div className="font-bold text-emerald-400">IN QUEUE</div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950 p-2">
                <div className="text-slate-400">ARENA</div>
                <div className="font-bold text-white">
                  {MAPS[selectedMap]?.name ?? "INDUSTRIAL CHAOS"}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950 p-2">
                <div className="text-slate-400">NETWORK</div>
                <div className="font-bold text-emerald-400">DAY SERVER ●</div>
              </div>
            </div>
            <div className="mt-3 rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
              5v5 LOBBY • ALPHA 5 / BRAVO 5 • DAY MODE ☀️
            </div>
            <button
              onClick={handleCancelMatchmaking}
              className="mt-4 w-full rounded border border-slate-700 bg-slate-800 py-2.5 font-mono text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              CANCEL MATCHMAKING
            </button>
          </div>
        </div>
      )}

      {/* TOP COMMAND HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#07090E]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded bg-rose-600 shadow-[0_0_20px_rgba(225,29,72,0.5)]">
              <Crosshair className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black tracking-[0.18em] text-white">
                  DEADZONE
                </span>
                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 border border-amber-400/40">
                  DAY MODE ☀️ • LIVE 3D • 5v5
                </span>
              </div>
              <p className="font-mono text-[10px] tracking-[0.26em] text-slate-400">
                ENTER. FIGHT. SURVIVE.
              </p>
            </div>
          </div>

          {/* Primary Studio Navigation */}
          <nav className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "play", label: "PLAY", icon: Play },
                { id: "multiplayer", label: "MULTIPLAYER", icon: Globe },
                { id: "loadout", label: "LOADOUT", icon: Crosshair },
                { id: "weapons", label: "WEAPONS", icon: Swords },
                { id: "characters", label: "CHARACTERS", icon: Shield },
                { id: "inventory", label: "INVENTORY", icon: Package },
                {
                  id: "missions",
                  label: "MISSIONS",
                  icon: Award,
                  badge: claimableCount,
                },
                { id: "profile", label: "PROFILE", icon: User },
                { id: "settings", label: "SETTINGS", icon: SettingsIcon },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    soundEngine.playUiClick(false);
                    setNav(item.id);
                  }}
                  className={`relative flex items-center gap-1.5 rounded px-3 py-2 text-xs font-bold tracking-wider transition cursor-pointer ${
                    active
                      ? "bg-rose-600 text-white shadow-[0_0_16px_rgba(225,29,72,0.4)]"
                      : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {"badge" in item && item.badge ? (
                    <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-slate-950">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Operator Status Pill */}
          <div className="flex items-center gap-3">
            <div className="rounded border border-amber-500/30 bg-amber-950/30 px-3 py-1.5 font-mono text-xs font-bold text-amber-300">
              {player.credits.toLocaleString()} CR
            </div>

            <button
              onClick={() => setNav("profile")}
              className="flex items-center gap-2.5 rounded border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-left hover:border-slate-700 cursor-pointer"
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded bg-gradient-to-br ${currentAvatar.bgGradient} font-mono text-xs font-black text-white`}
              >
                {currentAvatar.code}
              </div>
              <div>
                <div className="text-xs font-bold tracking-wide text-white">
                  {player.callsign}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-cyan-400">
                    LVL {player.level}
                  </span>
                  <div className="h-1.5 w-16 overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-cyan-400"
                      style={{ width: `${player.levelInfo.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Active Reconnection / Party Invite Strip */}
        {(reconnectRoom || incomingInvites.length > 0) && (
          <div className="border-t border-slate-800/80 bg-slate-900/90 px-6 py-2">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs font-mono">
              {reconnectRoom && (
                <div className="flex items-center gap-3">
                  <Radio className="h-4 w-4 animate-pulse text-emerald-400" />
                  <span className="text-slate-300">
                    ACTIVE DEPLOYMENT READY:{" "}
                    <strong className="text-white">
                      {reconnectRoom.roomName} (#{reconnectRoom.roomCode})
                    </strong>
                  </span>
                  <button
                    onClick={() => handleJoinByCode(reconnectRoom.roomCode)}
                    className="rounded bg-emerald-500 px-3 py-1 font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    RECONNECT NOW
                  </button>
                </div>
              )}

              {incomingInvites.map((inv, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <span className="text-cyan-300">
                    PARTY INVITE FROM <strong>{inv.fromCallsign}</strong> (ROOM
                    #{inv.partyRoomCode})
                  </span>
                  <button
                    onClick={() => handleJoinByCode(inv.partyRoomCode)}
                    className="rounded bg-cyan-400 px-3 py-1 font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
                  >
                    ACCEPT & DEPLOY
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* MAIN STUDIO CONTENT AREA */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {/* ================================================================ */}
        {/* TAB 1: PLAY                                                      */}
        {/* ================================================================ */}
        {nav === "play" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Mode & Map Selection */}
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-mono text-xs font-bold tracking-[0.22em] text-rose-400">
                    01 // SELECT COMBAT PLAYLIST
                  </h2>
                  <span className="font-mono text-[11px] text-slate-400">
                    SERVER-AUTHORITATIVE NETCODE
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {GAME_MODES.map((m) => {
                    const selected = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          soundEngine.playUiClick(false);
                          setSelectedMode(m.id);
                        }}
                        className={`rounded-lg border p-3.5 text-left transition cursor-pointer ${
                          selected
                            ? "border-rose-500 bg-rose-950/30 shadow-[0_0_20px_rgba(244,63,94,0.18)]"
                            : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black tracking-wider text-white">
                            {m.name}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-400">
                            {m.shortName}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                          {m.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Map Selection Cards */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <h2 className="mb-3 font-mono text-xs font-bold tracking-[0.22em] text-cyan-400">
                  02 // SELECT TACTICAL ARENA
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {Object.values(MAPS).map((m) => {
                    const active = selectedMap === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          soundEngine.playUiClick(false);
                          setSelectedMap(m.id);
                        }}
                        className={`group overflow-hidden rounded-lg border text-left transition cursor-pointer ${
                          active
                            ? "border-cyan-400 ring-1 ring-cyan-400/50"
                            : "border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="relative h-32 w-full overflow-hidden bg-slate-950">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.thumbnail}
                            alt={m.name}
                            width={640}
                            height={256}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                          <div className="absolute bottom-2 left-2.5 right-2.5">
                            <div className="font-mono text-[10px] text-cyan-300">
                              {m.location}
                            </div>
                            <div className="text-sm font-black tracking-wide text-white">
                              {m.name}
                            </div>
                          </div>
                        </div>
                        <div className="bg-slate-950/90 p-3">
                          <p className="line-clamp-2 text-[11px] text-slate-400">
                            {m.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-match 5v5 lobby preview + day mode */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono text-xs font-bold tracking-[0.22em] text-emerald-300">
                    03 // PRE-MATCH LOBBY — 5v5 DAY ARENA ☀️
                  </h2>
                  <span className="rounded bg-amber-400/15 border border-amber-400/40 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    DAY MODE • {MAPS[selectedMap]?.name ?? "INDUSTRIAL CHAOS"} •{" "}
                    {selectedMode.toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(["alpha", "bravo"] as const).map((team) => (
                    <div
                      key={team}
                      className={`rounded-lg border p-3 ${
                        team === "alpha"
                          ? "border-cyan-500/40 bg-cyan-950/20"
                          : "border-rose-500/40 bg-rose-950/20"
                      }`}
                    >
                      <div
                        className={`mb-2 font-mono text-[11px] font-black tracking-widest ${
                          team === "alpha" ? "text-cyan-300" : "text-rose-300"
                        }`}
                      >
                        {team === "alpha" ? "ALPHA SQUAD (5)" : "BRAVO SQUAD (5)"}
                      </div>
                      <div className="space-y-1.5">
                        {Array.from({ length: 5 }).map((_, i) => {
                          const isYou =
                            team === "alpha" && i === 0 && selectedMode !== "practice";
                          return (
                            <div
                              key={i}
                              className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 font-mono text-[11px]"
                            >
                              <span className="text-slate-200">
                                {isYou ? `${player.callsign} (YOU)` : `[BOT] SLOT ${i + 1}`}
                              </span>
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  isYou ? "bg-emerald-400" : "bg-slate-600"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 font-mono text-[11px] text-slate-400">
                  Match preparation: decent day visibility, dedicated
                  server-authoritative 5v5, bots fill empty slots and yield to
                  joining humans.
                </p>
              </div>

              {/* Deployment Controls: Arena Match (Online + AI Bots) vs Target Practice Range */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col justify-between rounded-xl border border-rose-500/40 bg-gradient-to-br from-rose-950/40 to-slate-900/90 p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-rose-400">
                        <Globe className="h-4 w-4" />
                        ARENA MATCH + AI BOTS
                      </div>
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                        LIVE ACTION
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      Deploys into online multiplayer with smart{" "}
                      <code className="text-rose-300">[BOT]</code> combatants
                      filling open squad slots and real players able to drop in.
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-mono text-[10px] text-slate-400">
                          AI BOT COUNT
                        </label>
                        <select
                          value={matchBotCount}
                          onChange={(e) =>
                            setMatchBotCount(Number(e.target.value))
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                        >
                          {[0, 1, 3, 5, 7, 9].map((n) => (
                            <option key={n} value={n}>
                              {n === 0
                                ? "0 BOTS (HUMANS ONLY)"
                                : n === 9
                                  ? "9 AI BOTS — FULL 5v5"
                                  : `${n} AI BOTS`}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-mono text-[10px] text-slate-400">
                          BOT SKILL
                        </label>
                        <select
                          value={botDifficulty}
                          onChange={(e) =>
                            setBotDifficulty(e.target.value as BotDifficulty)
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs uppercase text-rose-300"
                        >
                          {(
                            ["recruit", "regular", "veteran", "apex"] as const
                          ).map((d) => (
                            <option key={d} value={d}>
                              {d.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <button
                    disabled={deploying}
                    onClick={() =>
                      handleDeployMatch({
                        quickMatch: matchBotCount === 0,
                        isPracticeRange: selectedMode === "practice",
                        botCount:
                          selectedMode === "practice"
                            ? practiceSparringBots
                            : matchBotCount,
                      })
                    }
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 py-3.5 text-sm font-black tracking-widest text-white shadow-[0_0_25px_rgba(225,29,72,0.45)] hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {deploying
                      ? "CONNECTING..."
                      : selectedMode === "practice"
                        ? "LAUNCH TARGET PRACTICE"
                        : "PLAY ARENA MATCH"}
                  </button>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-cyan-500/35 bg-slate-900/80 p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-cyan-400">
                        <Target className="h-4 w-4" />
                        TARGET PRACTICE RANGE
                      </div>
                      <select
                        value={practiceSparringBots}
                        onChange={(e) =>
                          setPracticeSparringBots(Number(e.target.value))
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-cyan-300"
                      >
                        <option value={0}>TARGETS ONLY</option>
                        <option value={2}>TARGETS + 2 BOTS</option>
                        <option value={4}>TARGETS + 4 BOTS</option>
                      </select>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      12 interactive 3D targets: pop-up bullseye discs, moving
                      rail silhouettes, heavy armor plates, rooftop snipers &
                      30s Timed Target Trials (<code className="text-amber-300">[T]</code>).
                    </p>
                  </div>
                  <button
                    disabled={deploying}
                    onClick={() =>
                      handleDeployMatch({
                        quickMatch: false,
                        isPracticeRange: true,
                        forceMode: "practice",
                        botCount: practiceSparringBots,
                      })
                    }
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-400/60 bg-cyan-950/60 py-3.5 text-sm font-black tracking-widest text-cyan-200 hover:bg-cyan-900/70 cursor-pointer disabled:opacity-50"
                  >
                    <Target className="h-4 w-4" />
                    ENTER TARGET RANGE
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Live 3D Operator Showcase & Equipped Loadout */}
            <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/50 p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <span className="font-mono text-[10px] tracking-widest text-cyan-400">
                    ACTIVE OPERATOR // DRAG TO ROTATE 3D
                  </span>
                  <h3 className="text-xl font-black tracking-wide text-white">
                    {
                      OPERATORS.find((o) => o.id === player.operatorId)?.name
                    }{" "}
                    • {SKINS.find((s) => s.id === player.skinId)?.name}
                  </h3>
                </div>
                <button
                  onClick={() => setNav("characters")}
                  className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  CUSTOMIZE
                </button>
              </div>

              <div className="relative my-2 h-[360px] w-full flex-1">
                <Showcase3DCanvas
                  mode="operator"
                  operatorId={player.operatorId}
                  skinId={player.skinId}
                  weaponId={player.loadoutJson.primaryWeaponId}
                  callsign={player.callsign}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-4 text-xs">
                <div className="rounded border border-slate-800 bg-slate-950/80 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">
                    PRIMARY
                  </div>
                  <div className="font-bold text-white">
                    {WEAPONS[player.loadoutJson.primaryWeaponId]?.name}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-slate-950/80 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">
                    SIDEARM
                  </div>
                  <div className="font-bold text-white">
                    {WEAPONS[player.loadoutJson.secondaryWeaponId]?.name}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-slate-950/80 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">
                    MELEE
                  </div>
                  <div className="font-bold text-white">
                    {WEAPONS[player.loadoutJson.meleeWeaponId]?.name}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-slate-950/80 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">
                    THROWABLE
                  </div>
                  <div className="font-bold text-white">
                    {WEAPONS[player.loadoutJson.throwableId]?.name}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: MULTIPLAYER (Public Lobbies, Room Codes, Host, Friends)   */}
        {/* ================================================================ */}
        {nav === "multiplayer" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Live Public Lobbies & Direct Room Code */}
            <div className="space-y-6 lg:col-span-8">
              {/* Join by Room Code Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <div>
                  <h2 className="text-base font-black tracking-wide text-white">
                    JOIN PRIVATE OR PARTY ROOM CODE
                  </h2>
                  <p className="text-xs text-slate-400">
                    Enter a 6-character room code shared by a friend to deploy
                    directly into their server.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    placeholder="E.G. DZ4K9X"
                    value={joinCodeInput}
                    onChange={(e) =>
                      setJoinCodeInput(e.target.value.toUpperCase())
                    }
                    className="w-36 rounded border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold uppercase tracking-widest text-cyan-300 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    onClick={() => handleJoinByCode(joinCodeInput)}
                    className="rounded bg-cyan-500 px-5 py-2.5 text-xs font-black tracking-widest text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    JOIN ROOM
                  </button>
                </div>
              </div>

              {/* Nearby LAN Server — same WiFi, instant join */}
              <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/40 to-slate-900/80 p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-black tracking-wide text-white">
                      <span className="flex h-7 w-7 items-center justify-center rounded bg-emerald-500 text-slate-950">
                        <Radio className="h-4 w-4" />
                      </span>
                      NEARBY LAN SERVER — PLAY TOGETHER ON SAME WIFI
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">
                      Host a LAN room, share the 6-letter code or invite link —
                      nearby players on the same WiFi join instantly with low
                      ping. Voice + emoji chat works across any distance.
                    </p>
                  </div>
                  <button
                    onClick={fetchRooms}
                    className="flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 font-mono text-xs text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    SCAN NEARBY
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      LAN SERVER NAME
                    </label>
                    <input
                      type="text"
                      placeholder={`${player.callsign}'S LAN`}
                      value={lanName}
                      onChange={(e) => setLanName(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      LOCATION / ROOM TAG
                    </label>
                    <input
                      type="text"
                      placeholder="NEARBY WIFI / DORM / CAFE"
                      value={lanRegion}
                      onChange={(e) => setLanRegion(e.target.value.toUpperCase())}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      disabled={deploying}
                      onClick={async () => {
                        const prevName = customRoomName;
                        await handleDeployMatch({
                          quickMatch: false,
                          network: "lan",
                          lanName: lanName || `${player.callsign}'S LAN`,
                          lanRegion: lanRegion || "NEARBY WIFI",
                          botCount: customBotCount,
                          customName: lanName || `${player.callsign}'S LAN`,
                          isPublic: true,
                        });
                        void prevName;
                      }}
                      className="w-full rounded bg-emerald-400 py-2.5 text-xs font-black tracking-widest text-slate-950 hover:bg-emerald-300 cursor-pointer disabled:opacity-50"
                    >
                      {deploying ? "STARTING…" : "CREATE LAN SERVER"}
                    </button>
                  </div>
                </div>

                {lanInvite && (
                  <div className="mt-3 rounded border border-emerald-500/40 bg-slate-950/80 p-3 font-mono text-xs text-emerald-200">
                    {lanInvite}
                  </div>
                )}

                <div className="mt-4">
                  <div className="mb-2 font-mono text-xs font-bold tracking-widest text-emerald-300">
                    NEARBY LAN SERVERS ({lanRooms.length})
                  </div>
                  {lanRooms.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-emerald-500/30 py-6 text-center">
                      <p className="font-mono text-xs text-slate-400">
                        No nearby LAN servers found — create one above and tell
                        friends on the same WiFi to enter your code.
                      </p>
                      <p className="mt-2 font-mono text-[11px] text-slate-500">
                        1) Same WiFi → 2) Share code/link → 3) They press JOIN →
                        4) Voice ON to talk across the map
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {lanRooms.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-slate-950/80 p-3.5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white">{r.name}</span>
                              <span className="rounded bg-emerald-500 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                                LAN #{r.roomCode}
                              </span>
                              <span className="rounded border border-emerald-500/40 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                                ~12ms • {r.lanRegion ?? "NEARBY"}
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-xs text-slate-400">
                              {MAPS[r.mapId]?.name} • {r.gameMode.toUpperCase()} •{" "}
                              {r.humanCount}/{r.maxPlayers} PLAYERS
                              {r.botCount > 0 ? ` +${r.botCount} BOTS` : ""}
                            </div>
                          </div>
                          <button
                            onClick={() => handleJoinByCode(r.roomCode)}
                            className="rounded bg-emerald-400 px-4 py-2 text-xs font-black tracking-wider text-slate-950 hover:bg-emerald-300 cursor-pointer"
                          >
                            JOIN LAN
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Public Server Browser */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-black tracking-wide text-white">
                      LIVE PUBLIC SERVER LOBBIES
                    </h2>
                    <p className="text-xs text-slate-400">
                      Real-time PostgreSQL-synchronized rooms open for immediate
                      drop-in combat.
                    </p>
                  </div>
                  <button
                    onClick={fetchRooms}
                    className="flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3 py-2 font-mono text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    REFRESH
                  </button>
                </div>

                {rooms.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-800 py-12 text-center">
                    <p className="font-mono text-xs text-slate-400">
                      NO PUBLIC ROOMS CURRENTLY OPEN — HOST THE FIRST ARENA
                      BELOW!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rooms.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">
                              {r.name}
                            </span>
                            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-cyan-400">
                              #{r.roomCode}
                            </span>
                            {r.allowPracticeBots && (
                              <span className="rounded bg-amber-950/80 px-2 py-0.5 font-mono text-[10px] text-amber-300 border border-amber-500/30">
                                +AI BOTS
                              </span>
                            )}
                          </div>
                          <div className="mt-1 font-mono text-xs text-slate-400">
                            {MAPS[r.mapId]?.name} • {r.gameMode.toUpperCase()} •
                            LIMIT {r.scoreLimit}
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right font-mono text-xs">
                            <div className="font-bold text-emerald-400">
                              {r.humanCount} / {r.maxPlayers} PLAYERS
                            </div>
                            {r.botCount > 0 && (
                              <div className="text-[10px] text-slate-400">
                                +{r.botCount} PRACTICE BOTS
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleJoinByCode(r.roomCode)}
                            className="rounded bg-rose-600 px-4 py-2 text-xs font-black tracking-wider text-white hover:bg-rose-500 cursor-pointer"
                          >
                            JOIN
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Host Custom Match */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h2 className="mb-4 text-base font-black tracking-wide text-white">
                  CREATE CUSTOM PUBLIC OR PRIVATE ROOM
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      SERVER / LOBBY NAME
                    </label>
                    <input
                      type="text"
                      placeholder={`${player.callsign}'S ARENA`}
                      value={customRoomName}
                      onChange={(e) => setCustomRoomName(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      SCORE LIMIT
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={customScoreLimit}
                      onChange={(e) =>
                        setCustomScoreLimit(Number(e.target.value))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      MAP
                    </label>
                    <select
                      value={selectedMap}
                      onChange={(e) => setSelectedMap(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.values(MAPS).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-xs text-slate-400">
                      GAME MODE
                    </label>
                    <select
                      value={selectedMode}
                      onChange={(e) =>
                        setSelectedMode(
                          e.target.value as
                            | "ffa"
                            | "tdm"
                            | "domination"
                            | "gun_game"
                            | "practice"
                            | "private"
                        )
                      }
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {GAME_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={customPublic}
                        onChange={(e) => setCustomPublic(e.target.checked)}
                        className="accent-rose-500"
                      />
                      <span>PUBLIC SERVER LISTING</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-cyan-400" />
                      <select
                        value={customBotCount}
                        onChange={(e) =>
                          setCustomBotCount(Number(e.target.value))
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-cyan-300"
                      >
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                          <option key={n} value={n}>
                            {n === 0 ? "0 AI BOTS" : `${n} AI BOTS`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      value={botDifficulty}
                      onChange={(e) =>
                        setBotDifficulty(e.target.value as BotDifficulty)
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs uppercase text-rose-300"
                    >
                      {(["recruit", "regular", "veteran", "apex"] as const).map(
                        (d) => (
                          <option key={d} value={d}>
                            {d.toUpperCase()}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <button
                    onClick={() =>
                      handleDeployMatch({
                        quickMatch: false,
                        isPracticeRange: selectedMode === "practice",
                        botCount: customBotCount,
                        customName: customRoomName,
                        isPublic: customPublic,
                        scoreLimit: customScoreLimit,
                      })
                    }
                    className="rounded bg-rose-600 px-6 py-2.5 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                  >
                    HOST & LAUNCH SERVER
                  </button>
                </div>
              </div>
            </div>

            {/* Friends & Party Invitations Column */}
            <div className="space-y-6 lg:col-span-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Users className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-black tracking-wider text-white">
                    SQUAD FRIENDS & PARTY INVITES
                  </h2>
                </div>

                <div className="mb-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="ENTER CALLSIGN..."
                    value={friendCallsignInput}
                    onChange={(e) =>
                      setFriendCallsignInput(e.target.value.toUpperCase())
                    }
                    className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                  <button
                    onClick={() => handleAddFriend()}
                    className="flex items-center gap-1 rounded bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    ADD
                  </button>
                </div>

                <div className="space-y-2">
                  {friends.length === 0 ? (
                    <p className="py-4 text-center font-mono text-xs text-slate-500">
                      Add friends by callsign or from the operator directory
                      below.
                    </p>
                  ) : (
                    friends.map((f) => (
                      <div
                        key={f.friendId}
                        className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/80 p-2.5"
                      >
                        <div>
                          <div className="text-xs font-bold text-white">
                            {f.callsign}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            LVL {f.level} • {f.kills} KILLS • {f.wins} WINS
                          </div>
                        </div>
                        <button
                          onClick={() => handleInviteFriendToLobby(f.friendId)}
                          className="flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-950/50 px-2.5 py-1.5 font-mono text-[10px] font-bold text-cyan-300 hover:bg-cyan-900/60 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                          INVITE
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {directory.length > 0 && (
                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <div className="mb-2 font-mono text-[10px] tracking-widest text-slate-400">
                      RECENT ONLINE OPERATORS
                    </div>
                    <div className="space-y-1.5">
                      {directory.slice(0, 6).map((op) => {
                        const already = friends.some(
                          (f) => f.friendId === op.id
                        );
                        return (
                          <div
                            key={op.id}
                            className="flex items-center justify-between rounded bg-slate-950/60 px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-mono text-slate-300">
                              {op.callsign}{" "}
                              <span className="text-slate-500">
                                (LVL {op.level})
                              </span>
                            </span>
                            {!already && (
                              <button
                                onClick={() => handleAddFriend(op.callsign)}
                                className="font-mono text-[10px] font-bold text-cyan-400 hover:underline cursor-pointer"
                              >
                                + ADD FRIEND
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: LOADOUT                                                   */}
        {/* ================================================================ */}
        {nav === "loadout" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <h2 className="text-xl font-black tracking-wide text-white">
                COMBAT LOADOUT CONFIGURATION
              </h2>
              {(
                [
                  {
                    key: "primaryWeaponId",
                    slot: "primary",
                    title: "SLOT 1 // PRIMARY WEAPON",
                  },
                  {
                    key: "secondaryWeaponId",
                    slot: "secondary",
                    title: "SLOT 2 // SECONDARY SIDEARM",
                  },
                  {
                    key: "meleeWeaponId",
                    slot: "melee",
                    title: "SLOT 3 // MELEE COMBAT WEAPON",
                  },
                  {
                    key: "throwableId",
                    slot: "throwable",
                    title: "SLOT 4 // TACTICAL THROWABLE",
                  },
                ] as const
              ).map((slotInfo) => {
                const equippedId = player.loadoutJson[slotInfo.key];
                const options = Object.values(WEAPONS).filter(
                  (w) => w.slot === slotInfo.slot
                );
                return (
                  <div
                    key={slotInfo.key}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-cyan-400">
                        {slotInfo.title}
                      </span>
                      <button
                        onClick={() => setInspectedWeaponId(equippedId)}
                        className="font-mono text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        INSPECT IN 3D
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {options.map((w) => {
                        const active = equippedId === w.id;
                        return (
                          <button
                            key={w.id}
                            onClick={() => {
                              soundEngine.playUiClick(true);
                              setInspectedWeaponId(w.id);
                              const nextLoadout = {
                                ...player.loadoutJson,
                                [slotInfo.key]: w.id,
                              };
                              patchProfile({ loadout: nextLoadout });
                            }}
                            className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                              active
                                ? "border-rose-500 bg-rose-950/30"
                                : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-white">
                                {w.name}
                              </span>
                              {active && (
                                <Check className="h-3.5 w-3.5 text-rose-400" />
                              )}
                            </div>
                            <div className="mt-1 font-mono text-[10px] text-slate-400">
                              DMG {w.damage}
                              {w.pellets > 1 ? `x${w.pellets}` : ""} •{" "}
                              {w.fireRateRpm} RPM
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 3D Weapon Finish & Telemetry */}
            <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-6">
              <div className="border-b border-slate-800 pb-3">
                <div className="font-mono text-[10px] tracking-widest text-cyan-400">
                  3D WEAPON BENCH // DRAG TO INSPECT
                </div>
                <h3 className="text-2xl font-black text-white">
                  {WEAPONS[inspectedWeaponId]?.name}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {WEAPONS[inspectedWeaponId]?.description}
                </p>
              </div>

              <div className="h-72 w-full">
                <Showcase3DCanvas
                  mode="weapon"
                  operatorId={player.operatorId}
                  skinId={
                    player.loadoutJson.weaponSkins?.[inspectedWeaponId] ||
                    player.skinId
                  }
                  weaponId={inspectedWeaponId}
                  callsign={player.callsign}
                />
              </div>

              {/* Weapon Finish Selector */}
              <div className="border-t border-slate-800 pt-4">
                <div className="mb-2 font-mono text-xs font-bold text-slate-300">
                  EQUIP UNLOCKED WEAPON SKIN FINISH
                </div>
                <div className="flex flex-wrap gap-2">
                  {SKINS.filter((s) => unlockedSet.has(s.id)).map((sk) => {
                    const currentSkin =
                      player.loadoutJson.weaponSkins?.[inspectedWeaponId] ||
                      player.skinId;
                    return (
                      <button
                        key={sk.id}
                        onClick={() => {
                          const nextLoadout = {
                            ...player.loadoutJson,
                            weaponSkins: {
                              ...player.loadoutJson.weaponSkins,
                              [inspectedWeaponId]: sk.id,
                            },
                          };
                          patchProfile({ loadout: nextLoadout });
                        }}
                        className={`flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-mono cursor-pointer ${
                          currentSkin === sk.id
                            ? "border-cyan-400 bg-cyan-950/50 text-white"
                            : "border-slate-700 bg-slate-950 text-slate-400"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: sk.accentHex }}
                        />
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: WEAPONS ARMORY                                            */}
        {/* ================================================================ */}
        {nav === "weapons" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: `ALL (${Object.keys(WEAPONS).length})` },
                    { id: "assault_rifle", label: "ASSAULT" },
                    { id: "smg", label: "SMG" },
                    { id: "sniper", label: "SNIPER" },
                    { id: "shotgun", label: "SHOTGUN" },
                    { id: "lmg", label: "LMG" },
                    { id: "pistol", label: "PISTOLS" },
                    { id: "melee", label: "MELEE" },
                    { id: "throwable", label: "THROWABLES" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setWeaponFilter(cat.id)}
                    className={`rounded px-3 py-1.5 font-mono text-xs font-bold cursor-pointer ${
                      weaponFilter === cat.id
                        ? "bg-rose-600 text-white"
                        : "bg-slate-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Object.values(WEAPONS)
                  .filter(
                    (w) =>
                      weaponFilter === "all" || w.category === weaponFilter
                  )
                  .map((w) => {
                    const prog = player.weaponXpJson?.[w.id];
                    const selected = inspectedWeaponId === w.id;
                    return (
                      <button
                        key={w.id}
                        onClick={() => {
                          soundEngine.playUiClick(false);
                          setInspectedWeaponId(w.id);
                        }}
                        className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                          selected
                            ? "border-cyan-400 bg-slate-900"
                            : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase text-cyan-400">
                            {w.category.replace("_", " ")}
                          </span>
                          <span className="font-mono text-[10px] text-amber-400">
                            MASTERY LVL {prog?.level ?? 1}
                          </span>
                        </div>
                        <div className="mt-1 text-sm font-black text-white">
                          {w.name}
                        </div>
                        <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-400">
                          <span>KILLS: {prog?.kills ?? 0}</span>
                          <span>HEADSHOTS: {prog?.headshots ?? 0}</span>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Detailed Weapon Telemetry & Equip */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-5">
              {(() => {
                const w = WEAPONS[inspectedWeaponId] ?? WEAPONS.ar_vanguard;
                return (
                  <>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-rose-400">
                      BALLISTIC SPECIFICATION // {w.codeName}
                    </div>
                    <h3 className="text-2xl font-black text-white">{w.name}</h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {w.description}
                    </p>

                    <div className="my-3 h-64 w-full">
                      <Showcase3DCanvas
                        mode="weapon"
                        operatorId={player.operatorId}
                        skinId={
                          player.loadoutJson.weaponSkins?.[w.id] ||
                          player.skinId
                        }
                        weaponId={w.id}
                        callsign={player.callsign}
                      />
                    </div>

                    <div className="space-y-2.5 font-mono text-xs">
                      {[
                        {
                          label: "BASE DAMAGE",
                          val: `${w.damage}${w.pellets > 1 ? ` x${w.pellets}` : ""}`,
                          pct: Math.min(100, w.damage * (w.pellets > 1 ? 4 : 0.95)),
                        },
                        {
                          label: "FIRE RATE",
                          val: `${w.fireRateRpm} RPM`,
                          pct: Math.min(100, (w.fireRateRpm / 1000) * 100),
                        },
                        {
                          label: "EFFECTIVE RANGE",
                          val: `${w.rangeMeters}m`,
                          pct: Math.min(100, (w.rangeMeters / 180) * 100),
                        },
                        {
                          label: "MOBILITY",
                          val: `${Math.round(w.moveSpeedMult * 100)}%`,
                          pct: Math.min(100, w.moveSpeedMult * 90),
                        },
                      ].map((bar) => (
                        <div key={bar.label}>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="text-slate-400">{bar.label}</span>
                            <span className="font-bold text-white">
                              {bar.val}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
                            <div
                              className="h-full bg-cyan-400"
                              style={{ width: `${bar.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={() => {
                        const slotField =
                          w.slot === "primary"
                            ? "primaryWeaponId"
                            : w.slot === "secondary"
                              ? "secondaryWeaponId"
                              : w.slot === "melee"
                                ? "meleeWeaponId"
                                : "throwableId";
                        patchProfile({
                          loadout: {
                            ...player.loadoutJson,
                            [slotField]: w.id,
                          },
                        });
                        notify(`Equipped ${w.name} to ${w.slot.toUpperCase()} slot`);
                      }}
                      className="mt-5 w-full rounded bg-rose-600 py-3 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                    >
                      EQUIP TO {w.slot.toUpperCase()} SLOT
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: CHARACTERS & SKINS                                        */}
        {/* ================================================================ */}
        {nav === "characters" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h2 className="mb-3 font-mono text-xs font-bold tracking-widest text-cyan-400">
                  SELECT TACTICAL OPERATOR
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {OPERATORS.map((op) => {
                    const unlocked = unlockedSet.has(op.id);
                    const active = player.operatorId === op.id;
                    return (
                      <div
                        key={op.id}
                        className={`rounded-lg border p-4 ${
                          active
                            ? "border-rose-500 bg-rose-950/25"
                            : "border-slate-800 bg-slate-950/70"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-base font-black text-white">
                            {op.name}
                          </span>
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: op.visorColor }}
                          />
                        </div>
                        <div className="font-mono text-[10px] text-cyan-400">
                          {op.role} • {op.division}
                        </div>
                        <p className="mt-2 text-xs text-slate-400">{op.bio}</p>

                        <div className="mt-3">
                          {unlocked ? (
                            <button
                              onClick={() => {
                                soundEngine.playUiClick(true);
                                patchProfile({ operatorId: op.id });
                              }}
                              className={`w-full rounded py-2 font-mono text-xs font-bold cursor-pointer ${
                                active
                                  ? "bg-rose-600 text-white"
                                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                              }`}
                            >
                              {active ? "DEPLOYED OPERATOR" : "EQUIP OPERATOR"}
                            </button>
                          ) : (
                            <button
                              onClick={async () => {
                                const ok = await patchProfile({
                                  unlockItemId: op.id,
                                  operatorId: op.id,
                                });
                                if (ok) notify(`Unlocked operator ${op.name}!`);
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded border border-amber-500/50 bg-amber-950/40 py-2 font-mono text-xs font-bold text-amber-300 hover:bg-amber-900/50 cursor-pointer"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              UNLOCK ({op.creditCost} CR)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h2 className="mb-3 font-mono text-xs font-bold tracking-widest text-amber-400">
                  ARMOR & CAMOUFLAGE SKINS (ZERO PAY-TO-WIN)
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SKINS.map((sk) => {
                    const unlocked = unlockedSet.has(sk.id);
                    const active = player.skinId === sk.id;
                    return (
                      <div
                        key={sk.id}
                        className={`flex items-center justify-between rounded-lg border p-3 ${
                          active
                            ? "border-cyan-400 bg-cyan-950/30"
                            : "border-slate-800 bg-slate-950/70"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="h-8 w-8 rounded border border-slate-700"
                            style={{
                              background: `linear-gradient(135deg, ${sk.primaryHex}, ${sk.accentHex})`,
                            }}
                          />
                          <div>
                            <div className="text-xs font-bold text-white">
                              {sk.name}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {sk.rarity}
                            </div>
                          </div>
                        </div>

                        {unlocked ? (
                          <button
                            onClick={() => patchProfile({ skinId: sk.id })}
                            className={`rounded px-3 py-1.5 font-mono text-[11px] font-bold cursor-pointer ${
                              active
                                ? "bg-cyan-400 text-slate-950"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {active ? "EQUIPPED" : "EQUIP"}
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              const ok = await patchProfile({
                                unlockItemId: sk.id,
                                skinId: sk.id,
                              });
                              if (ok) notify(`Unlocked ${sk.name} skin!`);
                            }}
                            className="rounded border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 font-mono text-[11px] font-bold text-amber-300 hover:bg-amber-900/50 cursor-pointer"
                          >
                            {sk.creditCost} CR
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-5">
              <div className="font-mono text-[10px] tracking-widest text-cyan-400">
                FULL-BODY 3D RIG PREVIEW
              </div>
              <h3 className="text-xl font-black text-white">
                {OPERATORS.find((o) => o.id === player.operatorId)?.name}
              </h3>
              <div className="h-[460px] w-full flex-1">
                <Showcase3DCanvas
                  mode="operator"
                  operatorId={player.operatorId}
                  skinId={player.skinId}
                  weaponId={player.loadoutJson.primaryWeaponId}
                  callsign={player.callsign}
                />
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 6: INVENTORY & COSMETICLOCKER                                */}
        {/* ================================================================ */}
        {nav === "inventory" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div>
                <h2 className="text-xl font-black text-white">
                  OPERATOR LOCKER & QUARTERMASTER REQUISITIONS
                </h2>
                <p className="text-xs text-slate-400">
                  All cosmetics are unlocked strictly through combat XP,
                  challenges, and match credits. Zero pay-to-win mechanics.
                </p>
              </div>
              <div className="rounded border border-amber-500/40 bg-amber-950/40 px-4 py-2 font-mono text-sm font-black text-amber-300">
                AVAILABLE CREDITS: {player.credits.toLocaleString()} CR
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="mb-3 font-mono text-xs font-bold tracking-widest text-cyan-400">
                CALLING EMBLEMS & AVATARS
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {AVATARS.map((av) => {
                  const active = player.avatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      onClick={() => {
                        patchProfile({ avatarId: av.id });
                        notify(`Equipped ${av.label} avatar`);
                      }}
                      className={`flex flex-col items-center rounded-lg border p-4 cursor-pointer ${
                        active
                          ? "border-cyan-400 bg-cyan-950/30"
                          : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
                      }`}
                    >
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br ${av.bgGradient} font-mono text-base font-black text-white`}
                      >
                        {av.code}
                      </div>
                      <span className="mt-2 text-xs font-bold text-white">
                        {av.label}
                      </span>
                      <span className="mt-0.5 font-mono text-[10px] text-cyan-400">
                        {active ? "ACTIVE" : "SELECT"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="mb-3 font-mono text-xs font-bold tracking-widest text-emerald-400">
                OWNED OPERATORS & SKINS ({player.unlockedItemsJson.length}{" "}
                UNLOCKED)
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {player.unlockedItemsJson.map((id) => {
                  const op = OPERATORS.find((o) => o.id === id);
                  const sk = SKINS.find((s) => s.id === id);
                  if (!op && !sk) return null;
                  return (
                    <div
                      key={id}
                      className="rounded-lg border border-slate-800 bg-slate-950/80 p-3.5"
                    >
                      <div className="font-mono text-[10px] text-emerald-400">
                        {op ? "TACTICAL OPERATOR" : `${sk?.rarity} SKIN`}
                      </div>
                      <div className="mt-1 text-sm font-bold text-white">
                        {op ? op.name : sk?.name}
                      </div>
                      <button
                        onClick={() =>
                          patchProfile(
                            op ? { operatorId: op.id } : { skinId: sk!.id }
                          )
                        }
                        className="mt-3 w-full rounded bg-slate-800 py-1.5 font-mono text-[11px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        EQUIP NOW
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 7: MISSIONS, SEASONAL EVENT & ACHIEVEMENTS                   */}
        {/* ================================================================ */}
        {nav === "missions" && (
          <div className="space-y-6">
            {/* Seasonal Event Banner */}
            <div className="rounded-xl border border-purple-500/40 bg-gradient-to-r from-purple-950/60 via-slate-900 to-cyan-950/50 p-6">
              <div className="flex items-center gap-2 font-mono text-xs font-bold text-cyan-300">
                <Sparkles className="h-4 w-4" />
                SEASON 01 LIVE EVENT // OPERATION: NEON ECLIPSE
              </div>
              <h2 className="mt-1 text-2xl font-black text-white">
                COMPLETE DAILY, WEEKLY & SEASONAL CONTRACTS
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Earn Account XP, Combat Credits, and the Legendary Neon
                Overdrive armor finish purely through skill.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {challenges.map((ch) => {
                const pct = Math.min(
                  100,
                  Math.round((ch.progress / ch.target) * 100)
                );
                const done = ch.progress >= ch.target;
                return (
                  <div
                    key={ch.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-400">
                          {ch.category} CONTRACT
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-300">
                          +{ch.rewardXp} XP • +{ch.rewardCredits} CR
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-black text-white">
                        {ch.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {ch.description}
                      </p>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex justify-between font-mono text-xs">
                        <span className="text-slate-400">PROGRESS</span>
                        <span className="font-bold text-white">
                          {ch.progress} / {ch.target}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-slate-800">
                        <div
                          className={`h-full ${
                            done ? "bg-emerald-400" : "bg-rose-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-3">
                        {ch.claimed ? (
                          <div className="w-full rounded border border-emerald-500/30 bg-emerald-950/30 py-2 text-center font-mono text-xs font-bold text-emerald-400">
                            REWARD CLAIMED
                          </div>
                        ) : done ? (
                          <button
                            onClick={() => handleClaimChallenge(ch.id)}
                            className="w-full rounded bg-amber-400 py-2 font-mono text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                          >
                            CLAIM CONTRACT REWARD
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Achievements Grid */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="mb-3 font-mono text-xs font-bold tracking-widest text-amber-400">
                CAREER COMBAT ACHIEVEMENTS
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ACHIEVEMENTS.map((ach) => {
                  const unlocked = (player.achievementsJson || []).includes(
                    ach.id
                  );
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-lg border p-3.5 ${
                        unlocked
                          ? "border-amber-500/50 bg-amber-950/20"
                          : "border-slate-800 bg-slate-950/60 opacity-65"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white">
                          {ach.title}
                        </span>
                        <Trophy
                          className={`h-4 w-4 ${
                            unlocked ? "text-amber-400" : "text-slate-600"
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {ach.description}
                      </p>
                      <div className="mt-2 font-mono text-[10px] text-cyan-400">
                        {unlocked
                          ? `UNLOCKED (+${ach.xpReward} XP)`
                          : `REWARD: +${ach.xpReward} XP`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 8: PROFILE, STATISTICS, LEADERBOARDS & MATCH HIGHLIGHTS      */}
        {/* ================================================================ */}
        {nav === "profile" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Combat Dossier */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h2 className="mb-3 font-mono text-xs font-bold tracking-widest text-cyan-400">
                  OPERATOR IDENTITY & CALLSIGN
                </h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={16}
                    value={callsignDraft}
                    onChange={(e) =>
                      setCallsignDraft(e.target.value.toUpperCase())
                    }
                    className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-white"
                  />
                  <button
                    onClick={async () => {
                      const ok = await patchProfile({ callsign: callsignDraft });
                      if (ok) notify("Operator callsign updated!");
                    }}
                    className="rounded bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-500 cursor-pointer"
                  >
                    SAVE
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 font-mono">
                  {[
                    { label: "ACCOUNT LEVEL", val: `LVL ${player.level}` },
                    { label: "TOTAL XP", val: player.xp.toLocaleString() },
                    { label: "ELIMINATIONS", val: player.kills },
                    {
                      label: "K/D RATIO",
                      val: (
                        player.kills / Math.max(1, player.deaths)
                      ).toFixed(2),
                    },
                    { label: "HEADSHOTS", val: player.headshots },
                    { label: "MATCH VICTORIES", val: player.wins },
                    { label: "HIGHEST STREAK", val: player.highestStreak },
                    {
                      label: "TOTAL DAMAGE",
                      val: player.totalDamage.toLocaleString(),
                    },
                  ].map((st) => (
                    <div
                      key={st.label}
                      className="rounded border border-slate-800 bg-slate-950/80 p-3"
                    >
                      <div className="text-[10px] text-slate-400">
                        {st.label}
                      </div>
                      <div className="mt-1 text-lg font-black text-white">
                        {st.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verify Shareable Match Result Code */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h3 className="mb-2 font-mono text-xs font-bold tracking-widest text-amber-400">
                  VERIFY SHAREABLE MATCH CODE
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="DZ-XXXXXX-99"
                    value={lookupShareCode}
                    onChange={(e) =>
                      setLookupShareCode(e.target.value.toUpperCase())
                    }
                    className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                  <button
                    onClick={handleLookupShareCode}
                    className="flex items-center gap-1 rounded bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5" />
                    VERIFY
                  </button>
                </div>
                {lookedUpMatch && (
                  <div className="mt-3 rounded border border-cyan-500/40 bg-slate-950 p-3 text-xs font-mono">
                    <div className="font-bold text-cyan-300">
                      {lookedUpMatch.winnerLabel} ({lookedUpMatch.shareCode})
                    </div>
                    <div className="text-slate-400">
                      MVP: {lookedUpMatch.mvpCallsign} •{" "}
                      {MAPS[lookedUpMatch.mapId]?.name}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Global Competitive Leaderboard & Match Highlights */}
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-black tracking-wide text-white">
                    GLOBAL DEADZONE LEADERBOARD
                  </h2>
                  <span className="font-mono text-xs text-cyan-400">
                    RANKED BY CAREER XP
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2">RANK</th>
                        <th className="py-2">OPERATOR</th>
                        <th className="py-2 text-right">LVL</th>
                        <th className="py-2 text-right">KILLS</th>
                        <th className="py-2 text-right">WINS</th>
                        <th className="py-2 text-right">XP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.map((row, i) => (
                        <tr
                          key={row.id}
                          className={`border-b border-slate-800/60 ${
                            row.id === player.id
                              ? "bg-rose-950/30 text-white"
                              : "text-slate-300"
                          }`}
                        >
                          <td className="py-2.5 font-bold text-amber-400">
                            #{i + 1}
                          </td>
                          <td className="py-2.5 font-bold">{row.callsign}</td>
                          <td className="py-2.5 text-right text-cyan-400">
                            {row.level}
                          </td>
                          <td className="py-2.5 text-right">{row.kills}</td>
                          <td className="py-2.5 text-right">{row.wins}</td>
                          <td className="py-2.5 text-right font-bold">
                            {row.xp.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
                <h3 className="mb-3 font-mono text-xs font-bold tracking-widest text-rose-400">
                  RECENT ARENA HIGHLIGHTS & SHAREABLE LOGS
                </h3>
                {recentMatches.length === 0 ? (
                  <p className="font-mono text-xs text-slate-500">
                    Complete a match to record official arena highlights and
                    shareable match codes.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {recentMatches.slice(0, 5).map((m) => (
                      <div
                        key={m.id}
                        className="rounded border border-slate-800 bg-slate-950/80 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-bold text-white">
                            {m.winnerLabel}
                          </span>
                          <span className="text-cyan-400">{m.shareCode}</span>
                        </div>
                        <div className="mt-1 text-slate-400">
                          {MAPS[m.mapId]?.name} ({m.gameMode.toUpperCase()}) •{" "}
                          {(m.highlightsJson || [])[0]}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 9: SETTINGS (Controls, FOV, Scalability, Audio, Camera)      */}
        {/* ================================================================ */}
        {nav === "settings" && (
          <div className="mx-auto max-w-3xl rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-6">
            <div>
              <h2 className="text-xl font-black text-white">
                ENGINE, GRAPHICS SCALABILITY & AUDIO SETTINGS
              </h2>
              <p className="text-xs text-slate-400">
                Changes save automatically to your persistent DEADZONE operator
                profile.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex justify-between font-mono text-xs">
                  <span>LOOK SENSITIVITY</span>
                  <span className="text-cyan-400">
                    {player.settingsJson.sensitivity.toFixed(2)}
                  </span>
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={player.settingsJson.sensitivity}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        sensitivity: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-rose-500"
                />
              </div>

              <div>
                <label className="mb-1 flex justify-between font-mono text-xs">
                  <span>ADS ZOOM SENSITIVITY MULTIPLIER</span>
                  <span className="text-cyan-400">
                    {player.settingsJson.adsSensitivityMultiplier.toFixed(2)}x
                  </span>
                </label>
                <input
                  type="range"
                  min={0.25}
                  max={1.2}
                  step={0.05}
                  value={player.settingsJson.adsSensitivityMultiplier}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        adsSensitivityMultiplier: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-rose-500"
                />
              </div>

              <div>
                <label className="mb-1 flex justify-between font-mono text-xs">
                  <span>HORIZONTAL FIELD OF VIEW</span>
                  <span className="text-cyan-400">
                    {player.settingsJson.fov}°
                  </span>
                </label>
                <input
                  type="range"
                  min={75}
                  max={110}
                  step={1}
                  value={player.settingsJson.fov}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        fov: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-rose-500"
                />
              </div>

              <div>
                <label className="mb-1 flex justify-between font-mono text-xs">
                  <span>MASTER AUDIO VOLUME</span>
                  <span className="text-cyan-400">
                    {Math.round(player.settingsJson.masterVolume * 100)}%
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={player.settingsJson.masterVolume}
                  onChange={(e) => {
                    const vol = Number(e.target.value);
                    soundEngine.setVolumes(
                      vol,
                      player.settingsJson.sfxVolume,
                      player.settingsJson.ambientVolume
                    );
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        masterVolume: vol,
                      },
                    });
                  }}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 font-mono text-xs font-bold text-slate-300">
                3D GRAPHICS SCALABILITY PRESET
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {(["Low", "Medium", "High", "Ultra"] as const).map((preset) => (
                  <button
                    key={preset}
                    onClick={() =>
                      patchProfile({
                        settings: {
                          ...player.settingsJson,
                          graphicsPreset: preset,
                        },
                      })
                    }
                    className={`rounded-lg border py-2.5 font-mono text-xs font-bold cursor-pointer ${
                      player.settingsJson.graphicsPreset === preset
                        ? "border-cyan-400 bg-cyan-950/50 text-cyan-300"
                        : "border-slate-800 bg-slate-950 text-slate-400"
                    }`}
                  >
                    {preset.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 font-mono text-xs sm:grid-cols-3">
              <label className="flex items-center gap-2.5 rounded border border-slate-800 bg-slate-950 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={player.settingsJson.thirdPersonDefault}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        thirdPersonDefault: e.target.checked,
                      },
                    })
                  }
                  className="accent-rose-500"
                />
                <span>DEFAULT 3RD-PERSON [P]</span>
              </label>

              <label className="flex items-center gap-2.5 rounded border border-slate-800 bg-slate-950 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={player.settingsJson.showMinimap}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        showMinimap: e.target.checked,
                      },
                    })
                  }
                  className="accent-cyan-400"
                />
                <span>SHOW RADAR MINIMAP</span>
              </label>

              <label className="flex items-center gap-2.5 rounded border border-slate-800 bg-slate-950 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={player.settingsJson.showFps}
                  onChange={(e) =>
                    patchProfile({
                      settings: {
                        ...player.settingsJson,
                        showFps: e.target.checked,
                      },
                    })
                  }
                  className="accent-emerald-400"
                />
                <span>SHOW FPS TELEMETRY</span>
              </label>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
