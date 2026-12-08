// DEADZONE LAN / nearby-play helpers.
// Browser LAN = same WiFi + same room code. This module builds shareable
// LAN invites and gives players a one-screen join flow.

export interface LanInvite {
  code: string;
  lanName: string;
  mapId: string;
  gameMode: string;
  url: string;
}

export function buildLanInvite(opts: {
  code: string;
  lanName?: string;
  mapId?: string;
  gameMode?: string;
}): LanInvite {
  const code = opts.code.trim().toUpperCase();
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/?join=${encodeURIComponent(code)}&net=lan`;
  return {
    code,
    lanName: opts.lanName ?? "DEADZONE LAN",
    mapId: opts.mapId ?? "industrial_chaos",
    gameMode: opts.gameMode ?? "ffa",
    url,
  };
}

export function parseJoinFromUrl(): { code: string; net: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const u = new URL(window.location.href);
    const code = (u.searchParams.get("join") ?? "").trim().toUpperCase();
    if (code.length >= 4 && code.length <= 8) {
      return { code, net: u.searchParams.get("net") ?? "" };
    }
  } catch {
    // ignore
  }
  return null;
}

export const LAN_SETUP_STEPS = [
  "1 — Host connects to the local WiFi and presses CREATE LAN SERVER.",
  "2 — Nearby players join the SAME WiFi network on their phone / PC.",
  "3 — Host shares the 6-letter LAN CODE or invite link (copy button).",
  "4 — Guests open the link (or enter the code in MULTIPLAYER → JOIN) and deploy instantly.",
];

export function lanPingLabel(humanCount: number): string {
  if (humanCount <= 2) return "~8ms LAN";
  if (humanCount <= 4) return "~14ms LAN";
  return "~22ms LAN";
}
