"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Shield,
  Heart,
  Copy,
  Check,
  RotateCcw,
  LogOut,
  Sliders,
  Trophy,
  Share2,
  Eye,
  Swords,
  Bot,
  Target,
  Plus,
  Minus,
  Timer,
  MessageCircle,
  Mic,
  MicOff,
  Smile,
  Send,
  Wifi,
  Volume2,
  Users,
} from "lucide-react";
import { CHAT_EMOJIS, QUICK_EMOTES } from "@/game/voiceChat";
import { buildLanInvite } from "@/game/lan";
import type {
  BotDifficulty,
  LoadoutConfig,
  PlayerSettingsConfig,
} from "@/db/schema";
import {
  DeadzoneGameEngine,
  type HudTelemetry,
} from "@/game/engine";
import { GUN_GAME_LADDER, WEAPONS } from "@/game/catalog";
import { MAPS } from "@/game/maps";

interface InGameArenaProps {
  roomCode: string;
  mapId: string;
  gameMode: string;
  isPracticeRange?: boolean;
  allowPracticeBots: boolean;
  botDifficulty?: BotDifficulty;
  myPlayerId: number;
  myCallsign: string;
  initialSpawn?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    team: string;
  };
  operatorId: string;
  skinId: string;
  loadout: LoadoutConfig;
  settings: PlayerSettingsConfig;
  onUpdateSettings: (next: PlayerSettingsConfig) => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onExitMatch: () => void;
}

export default function InGameArena({
  roomCode,
  mapId,
  gameMode,
  isPracticeRange,
  allowPracticeBots,
  botDifficulty,
  myPlayerId,
  myCallsign,
  initialSpawn,
  operatorId,
  skinId,
  loadout,
  settings,
  onUpdateSettings,
  onUpdateLoadout,
  onExitMatch,
}: InGameArenaProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DeadzoneGameEngine | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const [hud, setHud] = useState<HudTelemetry | null>(null);
  const [tabHeld, setTabHeld] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedLan, setCopiedLan] = useState(false);
  const [pauseTab, setPauseTab] = useState<
    "deploy" | "bots" | "comms" | "loadout" | "settings"
  >("deploy");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [chatScope, setChatScope] = useState<"all" | "team">("all");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);

  // Initialize 3D Engine once per room session
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const engine = new DeadzoneGameEngine({
      container: el,
      roomCode,
      mapId,
      gameMode,
      isPracticeRange,
      allowPracticeBots,
      botDifficulty,
      myPlayerId,
      myCallsign,
      initialSpawn,
      operatorId,
      skinId,
      loadout,
      settings,
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, mapId, gameMode]);

  // Auto-scroll squad chat + `Enter` to chat while locked
  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [hud?.chatMessages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (typing) return;
      if (e.code === "Enter") {
        e.preventDefault();
        setChatOpen((v) => !v);
        setTimeout(() => chatInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSendChat = () => {
    const text = chatDraft.trim().slice(0, 140);
    if (!text) return;
    engineRef.current?.sendChat(text, { scope: chatScope });
    setChatDraft("");
    setShowEmojiPicker(false);
    chatInputRef.current?.focus();
  };

  const handleToggleVoice = async () => {
    if (voiceBusy) return;
    setVoiceBusy(true);
    setVoiceError(null);
    try {
      const res = await engineRef.current?.toggleVoice();
      if (res && !res.ok) setVoiceError(res.error ?? "Mic unavailable");
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleCopyLanInvite = () => {
    const invite = buildLanInvite({
      code: roomCode,
      lanName: hud?.lanName ?? hud?.roomName ?? "DEADZONE LAN",
      mapId: hud?.mapId ?? mapId,
      gameMode: hud?.gameMode ?? gameMode,
    });
    navigator.clipboard?.writeText(
      `Join my DEADZONE LAN [${invite.code}] on the same WiFi: ${invite.url}`
    );
    setCopiedLan(true);
    setTimeout(() => setCopiedLan(false), 2000);
  };

  // Keep TAB scoreboard listener active
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === "Tab") {
        e.preventDefault();
        setTabHeld(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === "Tab") {
        e.preventDefault();
        setTabHeld(false);
      }
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, []);

  // Draw Tactical Radar Minimap
  useEffect(() => {
    if (!hud || !settings.showMinimap || !minimapRef.current) return;
    const canvas = minimapRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mapSpec = MAPS[hud.mapId] ?? MAPS.industrial_chaos;
    const size = canvas.width;
    const half = size / 2;
    const scale = (size * 0.44) / mapSpec.boundsHalfX;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "rgba(7, 10, 18, 0.86)";
    ctx.fillRect(0, 0, size, size);

    // Subtle radar grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, size * 0.22, 0, Math.PI * 2);
    ctx.arc(half, half, size * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // Map geometry blocks
    ctx.fillStyle = "rgba(100, 116, 139, 0.42)";
    for (const b of mapSpec.blocks) {
      if (b.h < 0.8 || b.id.includes("_wall_")) continue;
      const bx = half + b.x * scale - (b.w * scale) / 2;
      const bz = half + b.z * scale - (b.d * scale) / 2;
      ctx.fillRect(bx, bz, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
    }

    // Practice Range Target Markers on Radar
    if (hud.isPracticeRange) {
      for (const t of hud.targetCoords) {
        const tx = half + t.x * scale;
        const tz = half + t.z * scale;
        ctx.fillStyle = t.knockedDown ? "rgba(148, 163, 184, 0.35)" : "#F59E0B";
        ctx.beginPath();
        ctx.arc(tx, tz, t.knockedDown ? 2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Domination Zones
    if (hud.gameMode === "domination") {
      for (const z of hud.zones) {
        const zx = half + z.x * scale;
        const zz = half + z.z * scale;
        ctx.strokeStyle =
          z.owner === "alpha"
            ? "#00E5FF"
            : z.owner === "bravo"
              ? "#FF4655"
              : "#CBD5E1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zx, zz, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(z.id, zx, zz + 3);
      }
    }

    // Teammates (cyan) & Enemy Bot/Player signatures
    const isTeamMode =
      hud.gameMode === "tdm" || hud.gameMode === "domination";
    for (const p of hud.players) {
      if (p.playerId === hud.myPlayerId || p.health <= 0) continue;
      const px = half + p.posX * scale;
      const pz = half + p.posZ * scale;
      if (isTeamMode && p.team === hud.myTeam) {
        ctx.fillStyle = "#00E5FF";
        ctx.beginPath();
        ctx.arc(px, pz, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gunfire & Echo Decoy Radar Pings (crimson)
    for (const ping of hud.radarPings) {
      const rx = half + ping.x * scale;
      const rz = half + ping.z * scale;
      ctx.fillStyle = "#FF4655";
      ctx.beginPath();
      ctx.arc(rx, rz, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Battlefield loot drops (amber diamonds)
    for (const loot of hud.lootDrops ?? []) {
      const lx2 = half + loot.x * scale;
      const lz2 = half + loot.z * scale;
      ctx.save();
      ctx.translate(lx2, lz2);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(-3, -3, 6, 6);
      ctx.strokeStyle = "#FDE68A";
      ctx.lineWidth = 1;
      ctx.strokeRect(-3, -3, 6, 6);
      ctx.restore();
    }

    // Local Player Arrow + Vision Cone
    const lx = half + hud.localPos.x * scale;
    const lz = half + hud.localPos.z * scale;
    ctx.save();
    ctx.translate(lx, lz);
    ctx.rotate(-hud.localPos.yaw);
    ctx.fillStyle = "rgba(0, 229, 255, 0.18)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-12, -22);
    ctx.lineTo(12, -22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [hud, settings.showMinimap]);

  const handleCopyRoomCode = () => {
    navigator.clipboard?.writeText(roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyShareResult = () => {
    if (!hud) return;
    const me = hud.players.find((p) => p.playerId === hud.myPlayerId);
    const summary = `DEADZONE MATCH REPORT [${hud.matchShareCode || hud.roomCode}] // ${MAPS[hud.mapId]?.name} (${hud.gameMode.toUpperCase()}) — K/D: ${me?.kills ?? 0}/${me?.deaths ?? 0} | Score: ${me?.score ?? 0}`;
    navigator.clipboard?.writeText(summary);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2200);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const isSniperScoped =
    hud &&
    hud.isAds &&
    !hud.thirdPerson &&
    hud.weapon.category === "sniper";

  const spreadPx =
    hud?.crosshairPx ??
    (hud
      ? Math.max(6, Math.min(48, Math.round(hud.crosshairSpread * 520)))
      : 12);

  const sortedScoreboard = hud
    ? [...hud.players].sort((a, b) => b.score - a.score || b.kills - a.kills)
    : [];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
      {/* 3D WebGL Viewport */}
      <div ref={viewportRef} className="h-full w-full" />

      {/* Cinematic realism grade: vignette + top light bloom + film grain */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 52%, rgba(2,6,12,0.42) 82%, rgba(1,3,8,0.72) 100%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background:
            "linear-gradient(to bottom, rgba(180,210,255,0.07), transparent)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05] mix-blend-overlay"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 3px)",
        }}
      />

      {/* 3D Projected Floating Target / Crit Hit Popups */}
      {hud &&
        hud.floatingPopups.map((fp) => (
          <div
            key={fp.id}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center font-mono transition-transform"
            style={{ left: `${fp.xPct}%`, top: `${fp.yPct}%` }}
          >
            <div
              className={`text-xs font-black tracking-wider drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                fp.isCrit ? "text-amber-300 sm:text-sm" : "text-cyan-300"
              }`}
            >
              {fp.text}
            </div>
            {fp.subtext && (
              <div className="text-[10px] font-bold text-rose-400 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {fp.subtext}
              </div>
            )}
          </div>
        ))}

      {/* Damage Directional Crimson Vignette */}
      {hud && hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-75"
          style={{
            opacity: hud.damageFlash * 0.85,
            background:
              "radial-gradient(circle, transparent 48%, rgba(239, 68, 68, 0.78) 100%)",
          }}
        />
      )}

      {/* Low Health Pulse Vignette */}
      {hud && hud.health > 0 && hud.health <= 30 && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse"
          style={{
            background:
              "radial-gradient(circle, transparent 55%, rgba(185, 28, 28, 0.45) 100%)",
          }}
        />
      )}

      {/* Flashbang Whiteout */}
      {hud && hud.flashbangWhiteout > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 bg-white"
          style={{ opacity: Math.min(0.97, hud.flashbangWhiteout) }}
        />
      )}

      {/* Sniper Precision Optic Overlay */}
      {isSniperScoped && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle, transparent 27%, rgba(3, 6, 12, 0.96) 31%)",
            }}
          />
          <div className="relative h-[56vh] w-[56vh] rounded-full border-2 border-cyan-400/70">
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-cyan-400/75" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-cyan-400/75" />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
          </div>
        </div>
      )}

      {/* ACTIVE IN-GAME HUD */}
      {hud && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
          {/* TOP ROW: Minimap & Target Telemetry | Match Score & Timer | Kill Feed */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left Radar Minimap + Practice Range Telemetry */}
            <div className="flex flex-col gap-2">
              {settings.showMinimap && (
                <div className="overflow-hidden rounded border border-slate-700/80 bg-slate-950/85 shadow-2xl">
                  <canvas
                    ref={minimapRef}
                    width={156}
                    height={156}
                    className="block"
                  />
                  <div className="flex items-center justify-between border-t border-slate-800 px-2.5 py-1 text-[10px] font-mono tracking-wider text-slate-300">
                    <span>{MAPS[hud.mapId]?.name}</span>
                    <span className="text-cyan-400">#{hud.roomCode}</span>
                  </div>
                </div>
              )}

              {/* Practice Range Live Target Telemetry Card */}
              {hud.isPracticeRange && (
                <div className="w-60 rounded border border-cyan-500/40 bg-slate-950/90 p-3 font-mono text-xs shadow-xl backdrop-blur-md">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                    <span className="flex items-center gap-1.5 font-bold text-cyan-300">
                      <Target className="h-3.5 w-3.5 text-rose-400" />
                      TARGET RANGE
                    </span>
                    <span className="text-[10px] text-amber-300">
                      {hud.practice.standingTargetsCount}/
                      {hud.practice.totalTargetsCount} UP
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-y-1.5 text-[11px]">
                    <div className="text-slate-400">TARGETS HIT</div>
                    <div className="text-right font-bold text-white">
                      {hud.practice.targetsDestroyed}
                    </div>
                    <div className="text-slate-400">BULLSEYES</div>
                    <div className="text-right font-bold text-rose-400">
                      {hud.practice.bullseyes}
                    </div>
                    <div className="text-slate-400">ACCURACY</div>
                    <div className="text-right font-bold text-emerald-400">
                      {hud.practice.accuracyPct}%
                    </div>
                    <div className="text-slate-400">LAST DMG</div>
                    <div className="text-right font-bold text-amber-300">
                      {hud.practice.lastHitDamage}
                    </div>
                  </div>

                  <div className="mt-2.5 rounded border border-amber-500/35 bg-amber-950/35 px-2 py-1 text-center text-[10px] font-bold text-amber-300">
                    {hud.practice.trialActive
                      ? `TRIAL ACTIVE: ${hud.practice.trialRemainingSec.toFixed(1)}s • ${hud.practice.trialScore} PTS`
                      : `PRESS [T] FOR 30s TARGET TRIAL${hud.practice.bestTrialScore > 0 ? ` (BEST: ${hud.practice.bestTrialScore})` : ""}`}
                  </div>
                </div>
              )}

              {hud.botCount > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-[10px] font-mono text-cyan-300">
                  <Bot className="h-3.5 w-3.5 text-rose-400" />
                  <span>
                    {hud.botCount} AI BOTS ({hud.botDifficulty.toUpperCase()})
                  </span>
                </div>
              )}
            </div>

            {/* Top-Center Match Score, Timer, Objectives */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-3 rounded border border-slate-700/80 bg-slate-950/85 px-5 py-2 backdrop-blur-md">
                {hud.isPracticeRange ? (
                  <>
                    <div className="text-right">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
                        RANGE SCORE
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {hud.practice.trialActive
                          ? hud.practice.trialScore
                          : hud.practice.rangeScore}
                      </div>
                    </div>
                    <div className="mx-2 flex flex-col items-center border-x border-slate-800 px-4">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                        {hud.practice.trialActive
                          ? "30s TIMED TRIAL"
                          : "TARGET PRACTICE"}
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-white">
                        {hud.practice.trialActive
                          ? `${hud.practice.trialRemainingSec.toFixed(1)}s`
                          : "[T] START TRIAL"}
                      </span>
                    </div>
                    <div className="text-left">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-rose-400">
                        BULLSEYES
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {hud.practice.bullseyes}
                      </div>
                    </div>
                  </>
                ) : hud.gameMode === "tdm" || hud.gameMode === "domination" ? (
                  <>
                    <div className="text-right">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
                        ALPHA
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {hud.alphaScore}
                      </div>
                    </div>
                    <div className="mx-2 flex flex-col items-center border-x border-slate-800 px-4">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        {hud.gameMode.toUpperCase()} • {hud.scoreLimit} PTS
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-amber-400">
                        {formatTimer(hud.remainingSec)}
                      </span>
                    </div>
                    <div className="text-left">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-rose-400">
                        BRAVO
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {hud.bravoScore}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-right">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
                        YOUR KILLS
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {hud.players.find((p) => p.playerId === hud.myPlayerId)
                          ?.kills ?? 0}
                      </div>
                    </div>
                    <div className="mx-2 flex flex-col items-center border-x border-slate-800 px-4">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        {hud.gameMode === "gun_game"
                          ? `GUN GAME • 12 TIERS`
                          : `FFA • LIMIT ${hud.scoreLimit}`}
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-amber-400">
                        {formatTimer(hud.remainingSec)}
                      </span>
                    </div>
                    <div className="text-left">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-rose-400">
                        LEADER
                      </div>
                      <div className="text-2xl font-black tabular-nums text-white">
                        {sortedScoreboard[0]?.kills ?? 0}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Domination Zone Capture Pills */}
              {hud.gameMode === "domination" && (
                <div className="flex items-center gap-2">
                  {hud.zones.map((z) => {
                    const color =
                      z.owner === "alpha"
                        ? "border-cyan-400 bg-cyan-950/80 text-cyan-300"
                        : z.owner === "bravo"
                          ? "border-rose-500 bg-rose-950/80 text-rose-300"
                          : "border-slate-600 bg-slate-900/80 text-slate-300";
                    return (
                      <div
                        key={z.id}
                        className={`flex items-center gap-2 rounded border px-3 py-1 text-xs font-bold font-mono ${color}`}
                      >
                        <span>SECTOR {z.id}</span>
                        <span className="text-[10px] opacity-80">
                          {Math.abs(Math.round(z.progress))}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Gun Game Weapon Progression Pill */}
              {hud.gameMode === "gun_game" && (
                <div className="rounded border border-amber-500/40 bg-slate-950/85 px-3.5 py-1 text-xs font-mono text-amber-300">
                  TIER {Math.min(12, hud.gunGameTier + 1)} / 12 • NEXT:{" "}
                  {WEAPONS[GUN_GAME_LADDER[hud.gunGameTier + 1]]?.codeName ??
                    "FINAL VICTORY"}
                </div>
              )}

              {/* Network + voice status pill (LAN nearby-play + distant voice) */}
              <div className="pointer-events-auto flex items-center gap-2">
                <div
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[10px] font-mono font-bold ${
                    hud.network === "lan"
                      ? "border-emerald-400/60 bg-emerald-950/70 text-emerald-300"
                      : "border-slate-700 bg-slate-950/85 text-slate-300"
                  }`}
                  title={
                    hud.network === "lan"
                      ? `Nearby LAN server ${hud.lanName ?? ""} — same WiFi, low ping`
                      : "Online server"
                  }
                >
                  <Wifi className="h-3 w-3" />
                  {hud.network === "lan"
                    ? `LAN ${hud.lanName ? `• ${hud.lanName}` : ""}`
                    : "ONLINE"}
                </div>
                <button
                  onClick={handleToggleVoice}
                  disabled={voiceBusy || !hud.voiceEnabled}
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[10px] font-mono font-bold cursor-pointer ${
                    hud.voice.enabled && !hud.voice.muted
                      ? "border-emerald-400/70 bg-emerald-950/70 text-emerald-300"
                      : "border-slate-700 bg-slate-950/85 text-slate-300 hover:border-slate-500"
                  }`}
                  title="Toggle squad voice to talk with distant players"
                >
                  {hud.voice.enabled && !hud.voice.muted ? (
                    <Mic className="h-3 w-3" />
                  ) : (
                    <MicOff className="h-3 w-3" />
                  )}
                  {voiceBusy
                    ? "CONNECTING…"
                    : hud.voice.enabled && !hud.voice.muted
                      ? hud.voice.speaking
                        ? "● TALKING"
                        : "VOICE ON"
                      : "VOICE OFF"}
                </button>
                {hud.network === "lan" && (
                  <button
                    onClick={handleCopyLanInvite}
                    className="rounded border border-emerald-400/50 bg-emerald-950/60 px-2.5 py-1 text-[10px] font-mono font-bold text-emerald-200 hover:bg-emerald-900/60 cursor-pointer"
                  >
                    {copiedLan ? "INVITE COPIED!" : "COPY LAN INVITE"}
                  </button>
                )}
              </div>
              {voiceError && (
                <div className="rounded border border-rose-500/50 bg-rose-950/70 px-2.5 py-1 text-[10px] font-mono text-rose-200">
                  {voiceError}
                </div>
              )}
              {hud.voice.peers.length > 0 && (
                <div className="flex max-w-72 flex-wrap items-center justify-center gap-1.5">
                  {hud.voice.peers.slice(0, 6).map((p) => (
                    <span
                      key={p.playerId}
                      className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-mono ${
                        p.speaking
                          ? "border-emerald-400 bg-emerald-950/70 text-emerald-200"
                          : "border-slate-700 bg-slate-950/80 text-slate-300"
                      }`}
                    >
                      <Volume2 className="h-2.5 w-2.5" />
                      {p.callsign}
                      {p.speaking ? " ●" : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Top-Right Kill Feed & Telemetry */}
            <div className="flex flex-col items-end gap-2">
              {settings.showFps && (
                <div className="rounded border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-[11px] font-mono text-emerald-400">
                  {hud.fps} FPS • {settings.graphicsPreset.toUpperCase()} •{" "}
                  {hud.players.length} COMBATANTS
                </div>
              )}
              <div className="flex flex-col items-end gap-1.5">
                {hud.killFeed.map((kf) => (
                  <div
                    key={kf.id}
                    className="flex items-center gap-2 rounded border border-slate-800/90 bg-slate-950/85 px-3 py-1 text-xs font-mono shadow-lg"
                  >
                    <span
                      className={
                        kf.killerTeam === "alpha"
                          ? "font-bold text-cyan-400"
                          : "font-bold text-rose-400"
                      }
                    >
                      {kf.killerName}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {kf.weaponName}
                      {kf.headshot ? " [HS]" : ""}
                    </span>
                    <span
                      className={
                        kf.victimTeam === "alpha"
                          ? "font-bold text-cyan-300"
                          : "font-bold text-rose-300"
                      }
                    >
                      {kf.victimName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CENTER SCREEN: Dynamic Crosshair, Hitmarkers, Elimination Banner */}
          <div className="relative flex flex-1 items-center justify-center">
            {hud.pointerLocked && hud.health > 0 && !isSniperScoped && (
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute h-0.5 w-2.5 bg-cyan-300 shadow-[0_0_4px_#000]"
                  style={{ transform: `translateX(-${spreadPx}px)` }}
                />
                <div
                  className="absolute h-0.5 w-2.5 bg-cyan-300 shadow-[0_0_4px_#000]"
                  style={{ transform: `translateX(${spreadPx}px)` }}
                />
                <div
                  className="absolute h-2.5 w-0.5 bg-cyan-300 shadow-[0_0_4px_#000]"
                  style={{ transform: `translateY(-${spreadPx}px)` }}
                />
                <div
                  className="absolute h-2.5 w-0.5 bg-cyan-300 shadow-[0_0_4px_#000]"
                  style={{ transform: `translateY(${spreadPx}px)` }}
                />
                <div className="h-1 w-1 rounded-full bg-white/90" />

                {hud.hitmarker.active && (
                  <div className="absolute flex items-center justify-center">
                    <div
                      className={`h-5 w-0.5 rotate-45 ${
                        hud.hitmarker.kill || hud.hitmarker.headshot
                          ? "bg-rose-500 shadow-[0_0_8px_#f43f5e]"
                          : "bg-white"
                      }`}
                    />
                    <div
                      className={`absolute h-5 w-0.5 -rotate-45 ${
                        hud.hitmarker.kill || hud.hitmarker.headshot
                          ? "bg-rose-500 shadow-[0_0_8px_#f43f5e]"
                          : "bg-white"
                      }`}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Elimination / Target Trial Banner */}
            {hud.eliminationBanner && (
              <div className="absolute top-[62%] flex flex-col items-center">
                <div className="rounded border border-rose-500/70 bg-slate-950/90 px-5 py-1.5 text-sm font-black tracking-widest text-white shadow-[0_0_24px_rgba(244,63,94,0.4)]">
                  {hud.eliminationBanner}
                </div>
                {hud.myStreak >= 2 && (
                  <span className="mt-1 text-xs font-mono font-bold text-amber-400">
                    {hud.myStreak}X ELIMINATION STREAK
                  </span>
                )}
              </div>
            )}

            {/* Interactive Supply Prompt */}
            {hud.interactPrompt && hud.pointerLocked && (
              <div
                className={`absolute top-[70%] rounded border px-4 py-1.5 text-xs font-mono font-bold ${
                  hud.interactPrompt.startsWith("PICK UP")
                    ? "border-amber-400/80 bg-amber-950/90 text-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.35)]"
                    : "border-cyan-400/70 bg-slate-950/90 text-cyan-300"
                }`}
              >
                {hud.interactPrompt}
              </div>
            )}

            {/* Loot pickup confirmation toast */}
            {hud.lootToast && (
              <div className="absolute top-[56%] flex flex-col items-center">
                <div className="rounded border border-amber-400/70 bg-slate-950/90 px-5 py-1.5 text-sm font-black tracking-widest text-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.4)]">
                  📦 {hud.lootToast}
                </div>
              </div>
            )}

            {/* KIA Respawn Countdown */}
            {hud.health <= 0 && hud.roomStatus === "active" && (
              <div className="flex flex-col items-center rounded-lg border border-rose-500/60 bg-slate-950/90 px-8 py-5 backdrop-blur-md">
                <span className="text-xs font-mono tracking-widest text-rose-400">
                  CRITICAL TRAUMA // OPERATOR KIA
                </span>
                <span className="mt-1 text-3xl font-black font-mono text-white">
                  REDEPLOYING IN {hud.respawnRemainingSec.toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* BOTTOM ROW: Squad comms + Health & Armor | Weapon dock */}
          <div className="flex items-end justify-between gap-4">
            {/* Bottom-Left Health & Armor + Squad Chat */}
            <div className="flex w-80 flex-col gap-2">
              <div className="pointer-events-auto rounded border border-slate-700/80 bg-slate-950/90 backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
                  <button
                    onClick={() => setChatOpen((v) => !v)}
                    className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-widest text-cyan-300 cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    SQUAD COMMS [ENTER]
                    {hud.chatMessages.length > 0 && (
                      <span className="rounded bg-slate-800 px-1.5 text-[10px] text-white">
                        {hud.chatMessages.length}
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setChatScope("all")}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${chatScope === "all" ? "bg-cyan-500 text-slate-950" : "text-slate-400"}`}
                    >
                      ALL
                    </button>
                    <button
                      onClick={() => setChatScope("team")}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer ${chatScope === "team" ? "bg-rose-500 text-white" : "text-slate-400"}`}
                    >
                      TEAM
                    </button>
                  </div>
                </div>
                {(chatOpen || hud.chatMessages.length > 0) && (
                  <div
                    ref={chatScrollRef}
                    className={`${chatOpen ? "max-h-44" : "max-h-20"} space-y-1 overflow-y-auto px-3 py-2`}
                  >
                    {hud.chatMessages.length === 0 && (
                      <div className="font-mono text-[10px] text-slate-500">
                        No messages yet — press ENTER, type, and send your first callout.
                      </div>
                    )}
                    {hud.chatMessages.slice(-12).map((m) => (
                      <div key={m.id} className="font-mono text-[11px] leading-snug">
                        <span
                          className={
                            m.team === "alpha"
                              ? "font-bold text-cyan-400"
                              : m.team === "bravo"
                                ? "font-bold text-rose-400"
                                : "font-bold text-amber-300"
                          }
                        >
                          {m.mine ? "YOU" : m.callsign}
                          {m.scope === "team" ? " [TEAM]" : ""}:
                        </span>{" "}
                        {m.kind === "emoji" || (!m.text && m.emoji) ? (
                          <span className="text-base">{m.emoji}</span>
                        ) : (
                          <span className="text-slate-100">
                            {m.text} {m.emoji ?? ""}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {chatOpen && (
                  <div className="border-t border-slate-800 p-2">
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {QUICK_EMOTES.map((e) => (
                        <button
                          key={e}
                          onClick={() => engineRef.current?.sendQuickEmote(e)}
                          className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-sm hover:border-cyan-400 cursor-pointer"
                          title={`Send ${e} reaction`}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        className="rounded border border-slate-700 p-1.5 text-slate-300 hover:border-cyan-400 cursor-pointer"
                        title="Emoji picker"
                      >
                        <Smile className="h-4 w-4" />
                      </button>
                      <input
                        ref={chatInputRef}
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value.slice(0, 140))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSendChat();
                          } else if (e.key === "Escape") {
                            setChatOpen(false);
                          }
                          e.stopPropagation();
                        }}
                        placeholder={`Message ${chatScope === "team" ? "team" : "all"}…`}
                        className="flex-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                      />
                      <button
                        onClick={handleSendChat}
                        className="rounded bg-cyan-500 p-1.5 text-slate-950 hover:bg-cyan-400 cursor-pointer"
                        title="Send message"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                    {showEmojiPicker && (
                      <div className="mt-1.5 grid max-h-24 grid-cols-10 gap-1 overflow-y-auto rounded border border-slate-800 bg-slate-900 p-1.5">
                        {CHAT_EMOJIS.map((e) => (
                          <button
                            key={e}
                            onClick={() => setChatDraft((d) => `${d}${e}`.slice(0, 140))}
                            className="rounded p-0.5 text-base hover:bg-slate-800 cursor-pointer"
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="w-72 rounded border border-slate-700/80 bg-slate-950/85 p-3.5 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Shield className="h-4 w-4" />
                  <span className="text-xs font-mono tracking-wider">ARMOR</span>
                </div>
                <span className="font-mono text-sm font-bold text-cyan-300">
                  {hud.armor}
                </span>
              </div>
              <div className="mb-3 h-2 w-full overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${Math.min(100, hud.armor)}%` }}
                />
              </div>

              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-400">
                  <Heart className="h-4 w-4" />
                  <span className="text-xs font-mono tracking-wider">
                    HEALTH
                  </span>
                </div>
                <span className="font-mono text-xl font-black text-white">
                  {hud.health}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.health <= 30 ? "bg-rose-500" : "bg-emerald-400"
                  }`}
                  style={{ width: `${Math.min(100, hud.health)}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>
                  CAMERA: {hud.thirdPerson ? "3RD PERSON [P]" : "1ST PERSON [P]"}
                </span>
                <span>[TAB] SCOREBOARD</span>
              </div>
              </div>
            </div>

            {/* Bottom-Right Weapon & Equipment Dock */}
            <div className="w-80 rounded border border-slate-700/80 bg-slate-950/85 p-3.5 backdrop-blur-md">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                    {hud.weapon.category.replace("_", " ")}
                  </div>
                  <div className="text-base font-black tracking-wide text-white">
                    {hud.weapon.name}
                  </div>
                </div>
                {hud.weapon.category !== "melee" &&
                hud.weapon.category !== "throwable" ? (
                  <div className="text-right font-mono">
                    <span
                      className={`text-3xl font-black tabular-nums ${
                        hud.ammoInMag <=
                        Math.ceil(hud.weapon.magazineSize * 0.25)
                          ? "text-rose-400"
                          : "text-white"
                      }`}
                    >
                      {hud.ammoInMag}
                    </span>
                    <span className="ml-1.5 text-sm text-slate-400">
                      / {hud.isPracticeRange ? "∞" : hud.reserveAmmo}
                    </span>
                  </div>
                ) : (
                  <div className="text-right font-mono text-lg font-bold text-cyan-400">
                    {hud.weapon.category === "throwable"
                      ? `x${hud.grenadesCount}`
                      : "READY"}
                  </div>
                )}
              </div>

              {hud.isReloading && (
                <div className="mt-2">
                  <div className="mb-1 flex justify-between text-[10px] font-mono text-amber-400">
                    <span>RELOADING...</span>
                    <span>{Math.round(hud.reloadProgress * 100)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${hud.reloadProgress * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px] font-mono">
                {[
                  { slot: 1, label: "1 PRI" },
                  { slot: 2, label: "2 SEC" },
                  { slot: 3, label: "3 MEL" },
                  { slot: 4, label: `4 GRN (${hud.grenadesCount})` },
                ].map((s) => (
                  <div
                    key={s.slot}
                    className={`rounded border py-1 ${
                      hud.activeSlot === s.slot
                        ? "border-rose-500 bg-rose-500/20 font-bold text-white"
                        : "border-slate-800 bg-slate-900/70 text-slate-400"
                    }`}
                  >
                    {s.label}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[10px] font-mono text-slate-400">
                <span>[F] MELEE</span>
                <span>[G] THROW</span>
                <span>{hud.isPracticeRange ? "[T] TRIAL" : "[I] INSPECT"}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB LIVE SCOREBOARD OVERLAY */}
      {tabHeld && hud && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-lg border border-slate-700 bg-slate-900/95 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-black tracking-wider text-white">
                  {hud.roomName}
                </h2>
                <p className="text-xs font-mono text-slate-400">
                  ROOM CODE: {hud.roomCode} • {MAPS[hud.mapId]?.name} •{" "}
                  {hud.gameMode.toUpperCase()}
                </p>
              </div>
              <div className="text-right font-mono text-xs text-cyan-400">
                {hud.players.length} COMBATANTS ({hud.botCount} AI BOTS)
              </div>
            </div>
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2">OPERATOR</th>
                  <th className="py-2">SQUAD</th>
                  <th className="py-2 text-right">KILLS</th>
                  <th className="py-2 text-right">DEATHS</th>
                  <th className="py-2 text-right">SCORE</th>
                </tr>
              </thead>
              <tbody>
                {sortedScoreboard.map((p) => (
                  <tr
                    key={p.playerId}
                    className={`border-b border-slate-800/60 ${
                      p.playerId === hud.myPlayerId
                        ? "bg-cyan-950/35 text-white"
                        : "text-slate-200"
                    }`}
                  >
                    <td className="py-2.5 font-bold">
                      {p.isBot ? `[BOT] ${p.callsign}` : p.callsign}
                      {p.playerId === hud.myPlayerId ? " (YOU)" : ""}
                    </td>
                    <td className="py-2.5 uppercase">
                      <span
                        className={
                          p.team === "alpha"
                            ? "text-cyan-400"
                            : p.team === "bravo"
                              ? "text-rose-400"
                              : "text-amber-400"
                        }
                      >
                        {p.team}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-bold">{p.kills}</td>
                    <td className="py-2.5 text-right text-slate-400">
                      {p.deaths}
                    </td>
                    <td className="py-2.5 text-right font-bold text-amber-400">
                      {p.score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TACTICAL PAUSE / CLICK-TO-LOCK OVERLAY */}
      {hud && !hud.pointerLocked && hud.roomStatus === "active" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-2xl rounded-xl border border-slate-700/90 bg-slate-900/95 p-6 shadow-2xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-rose-500">
                  {hud.isPracticeRange
                    ? `DAY FIRING RANGE & TARGET COURSE // ${MAPS[hud.mapId]?.name}`
                    : `DAY ARENA DEPLOYMENT ☀️ // ${MAPS[hud.mapId]?.name}`}
                </div>
                <h2 className="text-2xl font-black tracking-tight text-white">
                  {hud.roomName}
                </h2>
              </div>

              <button
                onClick={handleCopyRoomCode}
                className="flex items-center gap-2 rounded border border-cyan-500/40 bg-cyan-950/40 px-3.5 py-2 text-xs font-mono font-bold text-cyan-300 hover:bg-cyan-900/50 cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>ROOM CODE: {roomCode}</span>
              </button>
            </div>

            {/* Pause Menu Sub-Tabs */}
            <div className="mb-5 flex flex-wrap gap-2">
              {[
                { id: "deploy", label: "CONTROLS", icon: Crosshair },
                {
                  id: "bots",
                  label: `AI BOTS (${hud.botCount})`,
                  icon: Bot,
                },
                { id: "comms", label: "COMMS + LAN", icon: Users },
                { id: "loadout", label: "SWAP LOADOUT", icon: Swords },
                { id: "settings", label: "GRAPHICS & SENS", icon: Sliders },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() =>
                      setPauseTab(
                        t.id as "deploy" | "bots" | "comms" | "loadout" | "settings"
                      )
                    }
                    className={`flex items-center gap-2 rounded px-3.5 py-2 text-xs font-bold tracking-wider cursor-pointer ${
                      pauseTab === t.id
                        ? "bg-rose-600 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {pauseTab === "deploy" && (
              <div className="space-y-4">
                {hud.isPracticeRange && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-cyan-950/25 p-3.5">
                    <div>
                      <div className="font-mono text-xs font-bold text-cyan-300">
                        12 INTERACTIVE 3D TARGETS ACTIVE
                      </div>
                      <p className="text-[11px] text-slate-300">
                        Shoot bullseye plates, moving rail silhouettes, armored
                        targets & rooftop snipers.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          engineRef.current?.resetPracticeTargets();
                          engineRef.current?.requestPointerLock();
                        }}
                        className="rounded border border-slate-700 bg-slate-800 px-3 py-2 font-mono text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        RESET TARGETS
                      </button>
                      <button
                        onClick={() => {
                          engineRef.current?.startTargetTrial();
                          engineRef.current?.requestPointerLock();
                        }}
                        className="flex items-center gap-1.5 rounded bg-amber-400 px-3.5 py-2 font-mono text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                      >
                        <Timer className="h-3.5 w-3.5" />
                        30s TARGET TRIAL
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-xs font-mono text-slate-300 sm:grid-cols-3">
                  <div>
                    <span className="text-cyan-400">WASD</span> Move
                  </div>
                  <div>
                    <span className="text-cyan-400">SHIFT</span> Sprint
                  </div>
                  <div>
                    <span className="text-cyan-400">SHIFT + C</span> Slide
                  </div>
                  <div>
                    <span className="text-cyan-400">SPACE</span> Jump
                  </div>
                  <div>
                    <span className="text-cyan-400">LMB / RMB</span> Fire / ADS
                  </div>
                  <div>
                    <span className="text-cyan-400">R / I</span> Reload / Inspect
                  </div>
                  <div>
                    <span className="text-cyan-400">1-4 / Q</span> Switch Weapon
                  </div>
                  <div>
                    <span className="text-cyan-400">F / G</span> Melee / Grenade
                  </div>
                  <div>
                    <span className="text-cyan-400">
                      {hud.isPracticeRange ? "T / E" : "P / E"}
                    </span>{" "}
                    {hud.isPracticeRange ? "30s Trial / Refill" : "3rd-Person / Use"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    onClick={onExitMatch}
                    className="flex items-center gap-2 rounded border border-slate-700 bg-slate-800 px-4 py-3 text-xs font-bold tracking-wider text-slate-300 hover:bg-slate-700 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    EXIT TO MAIN MENU
                  </button>

                  <button
                    onClick={() => engineRef.current?.requestPointerLock()}
                    className="flex flex-1 items-center justify-center gap-2 rounded bg-rose-600 px-6 py-3.5 text-sm font-black tracking-widest text-white shadow-[0_0_25px_rgba(225,29,72,0.5)] hover:bg-rose-500 cursor-pointer"
                  >
                    <Crosshair className="h-5 w-5" />
                    {hud.isPracticeRange
                      ? "CLICK TO ENTER FIRING RANGE"
                      : "CLICK TO ENTER COMBAT"}
                  </button>
                </div>
              </div>
            )}

            {pauseTab === "bots" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                  <div>
                    <div className="font-mono text-xs font-bold text-white">
                      ACTIVE AI COMBAT BOTS: {hud.botCount} / 9 (5v5 = 10 MAX)
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Add or remove server-authoritative AI bots live in this
                      arena at any time.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={hud.botCount <= 0}
                      onClick={() => engineRef.current?.manageBots("remove_bot")}
                      className="flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3.5 py-2 font-mono text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                      REMOVE BOT
                    </button>
                    <button
                      disabled={hud.botCount >= 9}
                      onClick={() => engineRef.current?.manageBots("add_bot")}
                      className="flex items-center gap-1.5 rounded bg-cyan-500 px-3.5 py-2 font-mono text-xs font-black text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      ADD AI BOT
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 font-mono text-xs font-bold text-slate-300">
                    AI BOT SKILL & REACTION DIFFICULTY
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(["recruit", "regular", "veteran", "apex"] as const).map(
                      (diff) => (
                        <button
                          key={diff}
                          onClick={() =>
                            engineRef.current?.manageBots(
                              "set_difficulty",
                              diff
                            )
                          }
                          className={`rounded border py-2 font-mono text-xs font-bold uppercase cursor-pointer ${
                            hud.botDifficulty === diff
                              ? "border-rose-500 bg-rose-950/60 text-rose-300"
                              : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                          }`}
                        >
                          {diff}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="w-full rounded bg-rose-600 py-3 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                >
                  RESUME COMBAT
                </button>
              </div>
            )}

            {pauseTab === "comms" && (
              <div className="space-y-4">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs font-bold text-emerald-200">
                        {hud.network === "lan"
                          ? `NEARBY LAN: ${hud.lanName ?? hud.roomName}`
                          : "ONLINE SERVER"}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-300">
                        {hud.network === "lan"
                          ? "Same-WiFi players join with your LAN code — no distant matchmaking needed."
                          : "Share the room code with nearby players on the same WiFi."}
                      </p>
                    </div>
                    <button
                      onClick={handleCopyLanInvite}
                      className="rounded bg-emerald-400 px-4 py-2 font-mono text-xs font-black text-slate-950 hover:bg-emerald-300 cursor-pointer"
                    >
                      {copiedLan ? "INVITE COPIED!" : "COPY LAN INVITE"}
                    </button>
                  </div>
                  <div className="mt-2 rounded bg-slate-950/70 p-2 font-mono text-[11px] text-slate-300">
                    CODE: <span className="font-black text-white">{roomCode}</span> •{" "}
                    {hud.players.filter((p) => !p.isBot).length} humans •{" "}
                    {hud.botCount} bots
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs font-bold text-white">
                        SQUAD VOICE — TALK WITH DISTANT PLAYERS
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Toggle your mic; true peer-to-peer audio reaches every
                        teammate no matter the distance.
                      </p>
                    </div>
                    <button
                      onClick={handleToggleVoice}
                      disabled={voiceBusy || !hud.voiceEnabled}
                      className={`flex items-center gap-2 rounded px-4 py-2 font-mono text-xs font-black cursor-pointer ${
                        hud.voice.enabled && !hud.voice.muted
                          ? "bg-emerald-400 text-slate-950"
                          : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                      }`}
                    >
                      {hud.voice.enabled && !hud.voice.muted ? (
                        <Mic className="h-4 w-4" />
                      ) : (
                        <MicOff className="h-4 w-4" />
                      )}
                      {voiceBusy
                        ? "CONNECTING…"
                        : hud.voice.enabled && !hud.voice.muted
                          ? hud.voice.speaking
                            ? "● LIVE — TAP TO MUTE"
                            : "LIVE — TAP TO MUTE"
                          : "ENABLE VOICE"}
                    </button>
                  </div>
                  {voiceError && (
                    <div className="mt-2 rounded border border-rose-500/40 bg-rose-950/50 p-2 font-mono text-[11px] text-rose-200">
                      {voiceError}
                    </div>
                  )}
                  {hud.voice.peers.length > 0 ? (
                    <div className="mt-3 space-y-1.5">
                      {hud.voice.peers.map((p) => (
                        <div
                          key={p.playerId}
                          className="flex items-center justify-between rounded border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-xs"
                        >
                          <span className="text-slate-200">
                            {p.callsign} {p.speaking ? "● speaking" : ""}
                            {p.muted ? " (muted)" : ""}
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            defaultValue={90}
                            onChange={(e) =>
                              engineRef.current?.setPeerVolume(
                                p.playerId,
                                Number(e.target.value) / 100
                              )
                            }
                            className="w-28 accent-emerald-400"
                            title={`Volume for ${p.callsign}`}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 font-mono text-[11px] text-slate-500">
                      No voice peers connected yet — enable voice and wait for
                      squadmates to enable theirs.
                    </div>
                  )}
                </div>

                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="w-full rounded bg-rose-600 py-3 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                >
                  RESUME COMBAT
                </button>
              </div>
            )}

            {pauseTab === "loadout" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-mono text-slate-400">
                      PRIMARY FIREARM
                    </label>
                    <select
                      value={loadout.primaryWeaponId}
                      disabled={gameMode === "gun_game"}
                      onChange={(e) => {
                        const next = {
                          ...loadout,
                          primaryWeaponId: e.target.value,
                        };
                        onUpdateLoadout(next);
                        engineRef.current?.updateLoadoutLive(next, skinId);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.values(WEAPONS)
                        .filter((w) => w.slot === "primary")
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.category.toUpperCase()})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-mono text-slate-400">
                      SECONDARY SIDEARM
                    </label>
                    <select
                      value={loadout.secondaryWeaponId}
                      onChange={(e) => {
                        const next = {
                          ...loadout,
                          secondaryWeaponId: e.target.value,
                        };
                        onUpdateLoadout(next);
                        engineRef.current?.updateLoadoutLive(next, skinId);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.values(WEAPONS)
                        .filter((w) => w.slot === "secondary")
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-mono text-slate-400">
                      MELEE BLADE / IMPACT
                    </label>
                    <select
                      value={loadout.meleeWeaponId}
                      onChange={(e) => {
                        const next = {
                          ...loadout,
                          meleeWeaponId: e.target.value,
                        };
                        onUpdateLoadout(next);
                        engineRef.current?.updateLoadoutLive(next, skinId);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.values(WEAPONS)
                        .filter((w) => w.slot === "melee")
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-mono text-slate-400">
                      TACTICAL THROWABLE
                    </label>
                    <select
                      value={loadout.throwableId}
                      onChange={(e) => {
                        const next = {
                          ...loadout,
                          throwableId: e.target.value,
                        };
                        onUpdateLoadout(next);
                        engineRef.current?.updateLoadoutLive(next, skinId);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.values(WEAPONS)
                        .filter((w) => w.slot === "throwable")
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="w-full rounded bg-rose-600 py-3 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                >
                  EQUIP & RESUME COMBAT
                </button>
              </div>
            )}

            {pauseTab === "settings" && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 flex justify-between font-mono text-slate-300">
                      <span>MOUSE SENSITIVITY</span>
                      <span className="text-cyan-400">
                        {settings.sensitivity.toFixed(2)}
                      </span>
                    </label>
                    <input
                      type="range"
                      min="0.2"
                      max="2.5"
                      step="0.05"
                      value={settings.sensitivity}
                      onChange={(e) => {
                        const next = {
                          ...settings,
                          sensitivity: Number(e.target.value),
                        };
                        onUpdateSettings(next);
                        engineRef.current?.applySettings(next);
                      }}
                      className="w-full accent-rose-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex justify-between font-mono text-slate-300">
                      <span>FIELD OF VIEW (FOV)</span>
                      <span className="text-cyan-400">{settings.fov}°</span>
                    </label>
                    <input
                      type="range"
                      min="75"
                      max="110"
                      step="1"
                      value={settings.fov}
                      onChange={(e) => {
                        const next = {
                          ...settings,
                          fov: Number(e.target.value),
                        };
                        onUpdateSettings(next);
                        engineRef.current?.applySettings(next);
                      }}
                      className="w-full accent-rose-500"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block font-mono text-slate-300">
                    GRAPHICS QUALITY SCALABILITY
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {(["Low", "Medium", "High", "Ultra"] as const).map((q) => (
                      <button
                        key={q}
                        onClick={() => {
                          const next = { ...settings, graphicsPreset: q };
                          onUpdateSettings(next);
                          engineRef.current?.applySettings(next);
                        }}
                        className={`rounded border py-2 font-mono font-bold cursor-pointer ${
                          settings.graphicsPreset === q
                            ? "border-cyan-400 bg-cyan-950/60 text-cyan-300"
                            : "border-slate-700 bg-slate-950 text-slate-400"
                        }`}
                      >
                        {q.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="flex w-full items-center justify-center gap-2 rounded bg-rose-600 py-3 font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                  APPLY & RESUME COMBAT
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* POST-MATCH RESULTS, MVP & SHAREABLE SUMMARY OVERLAY */}
      {hud && hud.roomStatus === "finished" && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
          <div className="w-full max-w-3xl rounded-xl border border-amber-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-amber-400">
                  <Trophy className="h-4 w-4" />
                  OPERATION COMPLETE // MATCH REPORT
                </div>
                <h2 className="mt-1 text-3xl font-black tracking-tight text-white">
                  {hud.gameMode === "tdm" || hud.gameMode === "domination"
                    ? hud.alphaScore >= hud.bravoScore
                      ? "ALPHA SQUAD VICTORY"
                      : "BRAVO SQUAD VICTORY"
                    : `${sortedScoreboard[0]?.callsign || "OPERATOR"} VICTORY`}
                </h2>
              </div>

              <button
                onClick={handleCopyShareResult}
                className="flex items-center gap-2 rounded border border-cyan-500/50 bg-cyan-950/50 px-4 py-2.5 text-xs font-mono font-bold text-cyan-300 hover:bg-cyan-900/50 cursor-pointer"
              >
                {copiedShare ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                <span>
                  {copiedShare
                    ? "MATCH SUMMARY COPIED!"
                    : `SHARE RESULT (${hud.matchShareCode || hud.roomCode})`}
                </span>
              </button>
            </div>

            <div className="mb-5 max-h-64 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 p-3">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2">#</th>
                    <th className="py-2">OPERATOR</th>
                    <th className="py-2 text-right">KILLS</th>
                    <th className="py-2 text-right">DEATHS</th>
                    <th className="py-2 text-right">SCORE</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedScoreboard.map((p, idx) => (
                    <tr
                      key={p.playerId}
                      className={`border-b border-slate-800/50 ${
                        p.playerId === hud.myPlayerId
                          ? "bg-cyan-950/30 text-white"
                          : "text-slate-300"
                      }`}
                    >
                      <td className="py-2 text-amber-400 font-bold">
                        {idx + 1}
                      </td>
                      <td className="py-2 font-bold">
                        {p.isBot ? `[BOT] ${p.callsign}` : p.callsign}
                      </td>
                      <td className="py-2 text-right font-bold">{p.kills}</td>
                      <td className="py-2 text-right text-slate-400">
                        {p.deaths}
                      </td>
                      <td className="py-2 text-right font-bold text-amber-300">
                        {p.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button
                onClick={onExitMatch}
                className="flex items-center gap-2 rounded border border-slate-700 bg-slate-800 px-5 py-3 text-xs font-bold tracking-wider text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                RETURN TO LOBBY
              </button>
              <button
                onClick={() => engineRef.current?.requestRematch()}
                className="flex items-center gap-2 rounded bg-rose-600 px-6 py-3 text-xs font-black tracking-widest text-white hover:bg-rose-500 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                DEPLOY REMATCH
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
