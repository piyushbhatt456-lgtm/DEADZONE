// DEADZONE proximity-independent squad voice (WebRTC mesh + server signaling relay).
// Signaling travels through /api/rooms/[code]/sync `voiceSignals`; audio is true P2P.

export interface VoicePeerState {
  playerId: number;
  callsign: string;
  muted: boolean;
  speaking: boolean;
  connected: boolean;
  volume: number; // 0..1 live level
}

interface SignalMsg {
  id: number;
  actorId: number;
  fromPlayerId?: number;
  fromCallsign?: string;
  toPlayerId?: number | null;
  kind: "offer" | "answer" | "ice" | "bye";
  sdp?: string;
  sdpType?: string;
  ice?: // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export class SquadVoiceManager {
  private roomCode: string;
  private myPlayerId: number;
  private myCallsign: string;
  private localStream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private audioCtx: AudioContext | null = null;
  private peers = new Map<
    number,
    {
      pc: RTCPeerConnection;
      audioEl: HTMLAudioElement;
      callsign: string;
      muted: boolean;
      speaking: boolean;
      volume: number;
      connected: boolean;
    }
  >();
  private seenSignalIds = new Set<number>();
  private micEnabled = false;
  private muted = true; // start muted (push-to-talk style toggle)
  private speaking = false;
  private lastSpeakingAt = 0;
  private onChange: (peers: VoicePeerState[], mic: { enabled: boolean; muted: boolean; speaking: boolean; level: number }) => void = () => {};
  private level = 0;
  private raf = 0;
  private destroyed = false;

  constructor(roomCode: string, myPlayerId: number, myCallsign: string) {
    this.roomCode = roomCode;
    this.myPlayerId = myPlayerId;
    this.myCallsign = myCallsign;
  }

  onUpdate(
    cb: (peers: VoicePeerState[], mic: { enabled: boolean; muted: boolean; speaking: boolean; level: number }) => void
  ) {
    this.onChange = cb;
  }

  private emit() {
    const peers: VoicePeerState[] = [...this.peers.entries()].map(([playerId, p]) => ({
      playerId,
      callsign: p.callsign,
      muted: p.muted,
      speaking: p.speaking,
      connected: p.connected,
      volume: p.volume,
    }));
    this.onChange(peers, {
      enabled: this.micEnabled,
      muted: this.muted,
      speaking: this.speaking,
      level: this.level,
    });
  }

  async enableMic(): Promise<{ ok: boolean; error?: string }> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: "Microphone not supported in this browser" };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.localStream = stream;
      this.micEnabled = true;
      this.muted = false;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
      this.startLevelMeter();
      this.emit();
      return { ok: true };
    } catch {
      return { ok: false, error: "Microphone permission denied" };
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
    if (muted) {
      this.speaking = false;
      this.level = 0;
    }
    this.emit();
  }

  getMuted() {
    return this.muted;
  }

  isEnabled() {
    return this.micEnabled;
  }

  private startLevelMeter() {
    if (!this.localStream || typeof window === "undefined") return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
      const src = this.audioCtx.createMediaStreamSource(this.localStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      src.connect(this.analyser);
      const buf = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (this.destroyed) return;
        this.raf = requestAnimationFrame(tick);
        if (!this.analyser) return;
        this.analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length / 255;
        this.level = this.muted ? 0 : Math.min(1, avg * 2.4);
        const now = performance.now();
        const wasSpeaking = this.speaking;
        this.speaking = !this.muted && this.micEnabled && this.level > 0.12;
        if (this.speaking) this.lastSpeakingAt = now;
        if (wasSpeaking !== this.speaking || (this.speaking && now - this.lastSpeakingAt < 3000)) {
          // throttle emits
          this.emit();
        }
      };
      tick();
    } catch {
      // meter optional
    }
  }

  /** Outgoing signals queued by poller → POSTed inside engine sync. */
  private outgoing: Array<{
    toPlayerId: number | null;
    kind: "offer" | "answer" | "ice" | "bye";
    sdp?: string;
    sdpType?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ice?: any;
  }> = [];

  drainOutgoing() {
    return this.outgoing.splice(0);
  }

  private ensurePeer(remotePlayerId: number, remoteCallsign: string) {
    let entry = this.peers.get(remotePlayerId);
    if (entry) {
      entry.callsign = remoteCallsign || entry.callsign;
      return entry;
    }
    const pc = new RTCPeerConnection(ICE_SERVERS);
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (audioEl as any).playsInline = true;
    audioEl.volume = 0.9;
    document.body.appendChild(audioEl);

    pc.ontrack = (ev) => {
      const [stream] = ev.streams;
      if (stream) {
        audioEl.srcObject = stream;
        // Remote speaking detection
        try {
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new Ctx();
          const src = ctx.createMediaStreamSource(stream);
          const an = ctx.createAnalyser();
          an.fftSize = 256;
          src.connect(an);
          const b = new Uint8Array(an.frequencyBinCount);
          const check = () => {
            if (this.destroyed) return;
            an.getByteFrequencyData(b);
            let s = 0;
            for (let i = 0; i < b.length; i++) s += b[i];
            const avg = s / b.length / 255;
            const e = this.peers.get(remotePlayerId);
            if (e) {
              e.volume = Math.min(1, avg * 2.2);
              const sp = avg > 0.08;
              if (e.speaking !== sp) {
                e.speaking = sp;
                this.emit();
              }
            }
            setTimeout(check, 350);
          };
          check();
        } catch {
          // ignore
        }
      }
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.outgoing.push({
          toPlayerId: remotePlayerId,
          kind: "ice",
          ice: ev.candidate.toJSON(),
        });
      }
    };
    pc.onconnectionstatechange = () => {
      const e = this.peers.get(remotePlayerId);
      if (e) {
        e.connected = pc.connectionState === "connected";
        this.emit();
      }
    };
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          pc.addTrack(track, this.localStream);
        } catch {
          // ignore
        }
      }
    }
    entry = {
      pc,
      audioEl,
      callsign: remoteCallsign,
      muted: false,
      speaking: false,
      volume: 0,
      connected: false,
    };
    this.peers.set(remotePlayerId, entry);
    this.emit();
    return entry;
  }

  /** Call when roster changes — dial every remote human once (lowest id dials to avoid glare). */
  async reconcileRoster(remotes: Array<{ playerId: number; callsign: string }>) {
    if (!this.micEnabled) return;
    for (const r of remotes) {
      if (r.playerId === this.myPlayerId) continue;
      if (this.peers.has(r.playerId)) continue;
      // Glare avoidance: only the lower playerId creates the offer.
      if (this.myPlayerId > r.playerId) continue;
      const entry = this.ensurePeer(r.playerId, r.callsign);
      try {
        const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
        await entry.pc.setLocalDescription(offer);
        this.outgoing.push({
          toPlayerId: r.playerId,
          kind: "offer",
          sdp: offer.sdp,
          sdpType: offer.type,
        });
      } catch {
        // ignore
      }
    }
    // Remove departed peers
    const alive = new Set(remotes.map((r) => r.playerId));
    for (const [pid, entry] of [...this.peers.entries()]) {
      if (!alive.has(pid)) {
        try {
          entry.pc.close();
        } catch {
          // ignore
        }
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
        this.peers.delete(pid);
      }
    }
    this.emit();
  }

  async ingestSignals(signals: SignalMsg[]) {
    for (const sig of signals) {
      if (this.seenSignalIds.has(sig.id)) continue;
      this.seenSignalIds.add(sig.id);
      if (this.seenSignalIds.size > 400) {
        const arr = [...this.seenSignalIds].slice(-250);
        this.seenSignalIds = new Set(arr);
      }
      const fromId = Number(sig.fromPlayerId ?? sig.actorId);
      if (!fromId || fromId === this.myPlayerId) continue;
      if (sig.kind === "bye") {
        const e = this.peers.get(fromId);
        if (e) {
          try {
            e.pc.close();
          } catch {
            // ignore
          }
          e.audioEl.srcObject = null;
          e.audioEl.remove();
          this.peers.delete(fromId);
          this.emit();
        }
        continue;
      }
      const entry = this.ensurePeer(fromId, String(sig.fromCallsign ?? `P-${fromId}`));
      try {
        if (sig.kind === "offer" && sig.sdp) {
          await entry.pc.setRemoteDescription(
            new RTCSessionDescription({ type: "offer", sdp: sig.sdp })
          );
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          this.outgoing.push({
            toPlayerId: fromId,
            kind: "answer",
            sdp: answer.sdp,
            sdpType: answer.type,
          });
        } else if (sig.kind === "answer" && sig.sdp) {
          if (entry.pc.signalingState !== "stable") {
            await entry.pc.setRemoteDescription(
              new RTCSessionDescription({ type: "answer", sdp: sig.sdp })
            );
          }
        } else if (sig.kind === "ice" && sig.ice) {
          try {
            await entry.pc.addIceCandidate(new RTCIceCandidate(sig.ice));
          } catch {
            // ignore late ICE
          }
        }
      } catch {
        // ignore malformed SDP
      }
    }
  }

  applyVoiceStatuses(
    statuses: Array<{ actorId: number; muted?: boolean; speaking?: boolean }>
  ) {
    let changed = false;
    for (const s of statuses) {
      const e = this.peers.get(s.actorId);
      if (e) {
        if (typeof s.muted === "boolean" && e.muted !== s.muted) {
          e.muted = s.muted;
          changed = true;
        }
        if (typeof s.speaking === "boolean" && !e.speaking && s.speaking) {
          e.speaking = s.speaking;
          changed = true;
        }
      }
    }
    if (changed) this.emit();
  }

  setPeerVolume(playerId: number, vol: number) {
    const e = this.peers.get(playerId);
    if (e) {
      e.audioEl.volume = Math.max(0, Math.min(1, vol));
    }
  }

  hangupAll() {
    for (const [, e] of this.peers) {
      this.outgoing.push({ toPlayerId: null, kind: "bye" });
      try {
        e.pc.close();
      } catch {
        // ignore
      }
      e.audioEl.srcObject = null;
      e.audioEl.remove();
    }
    this.peers.clear();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.hangupAll();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    try {
      this.audioCtx?.close();
    } catch {
      // ignore
    }
  }

  getSnapshot() {
    return {
      enabled: this.micEnabled,
      muted: this.muted,
      speaking: this.speaking,
      level: this.level,
    };
  }
}

export const QUICK_EMOTES = [
  "🔥",
  "👍",
  "🎯",
  "💀",
  "⚡",
  "🛡️",
  "❤️",
  "😂",
  "⚠️",
  "👑",
  "💯",
  "🚀",
];

export const CHAT_EMOJIS = [
  "😀",
  "😂",
  "😮",
  "😡",
  "🔥",
  "👍",
  "👎",
  "👏",
  "🙏",
  "💀",
  "🎯",
  "⚡",
  "🛡️",
  "❤️",
  "💯",
  "🚀",
  "⚠️",
  "✅",
  "❌",
  "🎉",
  "👑",
  "😎",
  "🤝",
  "📍",
];
