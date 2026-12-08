import type { AudioSurfaceType } from "./maps";
import type { WeaponSpec } from "./catalog";

class DeadzoneAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private masterVol = 0.8;
  private sfxVol = 0.85;
  private ambientVol = 0.35;

  public ensureInit(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      this.masterGain.gain.value = this.masterVol;
      this.sfxGain.gain.value = this.sfxVol;
      this.ambientGain.gain.value = this.ambientVol;

      this.sfxGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Generate reusable white/pink noise buffer
      const length = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolumes(master: number, sfx: number, ambient: number) {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.ambientVol = Math.max(0, Math.min(1, ambient));
    if (this.masterGain) this.masterGain.gain.value = this.masterVol;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol;
    if (this.ambientGain) this.ambientGain.gain.value = this.ambientVol;
  }

  public updateListener(
    x: number,
    y: number,
    z: number,
    fx: number,
    fy: number,
    fz: number
  ) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(fy, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  public startAmbient(mapId: string) {
    const ctx = this.ensureInit();
    if (!ctx || !this.ambientGain) return;
    this.stopAmbient();

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (mapId === "neon_district") {
      osc.type = "sawtooth";
      osc.frequency.value = 54;
      filter.type = "lowpass";
      filter.frequency.value = 160;
      gain.gain.value = 0.08;
    } else if (mapId === "desert_outpost") {
      osc.type = "triangle";
      osc.frequency.value = 68;
      filter.type = "bandpass";
      filter.frequency.value = 210;
      gain.gain.value = 0.06;
    } else {
      osc.type = "sine";
      osc.frequency.value = 46;
      filter.type = "lowpass";
      filter.frequency.value = 140;
      gain.gain.value = 0.09;
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientGain);
    osc.start();
    this.ambientOsc = osc;
  }

  public stopAmbient() {
    if (this.ambientOsc) {
      try {
        this.ambientOsc.stop();
        this.ambientOsc.disconnect();
      } catch {
        // ignore
      }
      this.ambientOsc = null;
    }
  }

  private createDestinationNode(
    pos?: { x: number; y: number; z: number },
    isLocal = true
  ): AudioNode | null {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain) return null;
    if (isLocal || !pos) return this.sfxGain;

    const panner = ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 5;
    panner.maxDistance = 95;
    panner.rolloffFactor = 1.35;
    panner.positionX.setValueAtTime(pos.x, ctx.currentTime);
    panner.positionY.setValueAtTime(pos.y, ctx.currentTime);
    panner.positionZ.setValueAtTime(pos.z, ctx.currentTime);
    panner.connect(this.sfxGain);
    return panner;
  }

  public playWeaponSound(
    profile: WeaponSpec["soundProfile"],
    pos?: { x: number; y: number; z: number },
    isLocal = true
  ) {
    const ctx = this.ensureInit();
    const dest = this.createDestinationNode(pos, isLocal);
    if (!ctx || !dest || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    if (profile === "blade" || profile === "blunt") {
      // Melee swoosh + metallic/kinetic transient
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(profile === "blade" ? 1900 : 620, now);
      filter.frequency.exponentialRampToValueAtTime(
        profile === "blade" ? 650 : 180,
        now + 0.16
      );
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.19);
      return;
    }

    if (profile === "grenade") {
      // Pin pull & throw whoosh
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(2200, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    // Gunshot punch transient + noise tail
    let punchFreq = 150;
    let decay = 0.18;
    let filterCutoff = 1800;
    let gainLevel = 0.62;

    switch (profile) {
      case "sniper_bolt":
        punchFreq = 95;
        decay = 0.44;
        filterCutoff = 2600;
        gainLevel = 0.92;
        break;
      case "dmr":
        punchFreq = 125;
        decay = 0.28;
        filterCutoff = 2200;
        gainLevel = 0.72;
        break;
      case "shotgun":
        punchFreq = 85;
        decay = 0.34;
        filterCutoff = 1500;
        gainLevel = 0.85;
        break;
      case "ar_tac":
        punchFreq = 190;
        decay = 0.13;
        filterCutoff = 1150; // suppressed crisp snap
        gainLevel = 0.48;
        break;
      case "smg_fast":
        punchFreq = 210;
        decay = 0.11;
        filterCutoff = 2100;
        gainLevel = 0.46;
        break;
      case "lmg":
        punchFreq = 118;
        decay = 0.23;
        filterCutoff = 1950;
        gainLevel = 0.68;
        break;
      case "magnum":
        punchFreq = 110;
        decay = 0.3;
        filterCutoff = 2400;
        gainLevel = 0.78;
        break;
      case "pistol":
        punchFreq = 230;
        decay = 0.12;
        filterCutoff = 2200;
        gainLevel = 0.48;
        break;
      default:
        break;
    }

    // Sub-bass barrel thump
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(punchFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + decay * 0.65);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(gainLevel * 0.75, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.7);
    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + decay);

    // High-pressure powder crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + decay);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainLevel, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + decay);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(now);
    noise.stop(now + decay + 0.02);
  }

  public playReloadStage(stage: "out" | "in" | "bolt") {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";

    if (stage === "out") {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
    } else if (stage === "in") {
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.07);
    } else {
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    }

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playFootstep(
    surface: AudioSurfaceType,
    isSprint: boolean,
    pos?: { x: number; y: number; z: number },
    isLocal = true
  ) {
    const ctx = this.ensureInit();
    const dest = this.createDestinationNode(pos, isLocal);
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();

    let freq = 420;
    if (surface === "metal") freq = 1150;
    else if (surface === "sand") freq = 680;
    else if (surface === "wood") freq = 340;
    else if (surface === "neon") freq = 920;

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq + (Math.random() * 90 - 45), now);
    filter.Q.value = surface === "metal" ? 3.5 : 1.6;

    const gain = ctx.createGain();
    const vol = isSprint ? 0.22 : 0.12;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.09);
  }

  public playSlide() {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(850, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.42);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.45);
  }

  public playExplosion(
    kind: "frag" | "smoke" | "flash" | "decoy",
    pos: { x: number; y: number; z: number },
    flashBlindness = 0
  ) {
    const ctx = this.ensureInit();
    const dest = this.createDestinationNode(pos, false);
    if (!ctx || !dest || !this.noiseBuffer || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (kind === "smoke") {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1400;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(now);
      noise.stop(now + 1.15);
      return;
    }

    // Concussive boom
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(kind === "flash" ? 240 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.65);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(kind === "frag" ? 0.95 : 0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.72);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(kind === "flash" ? 3600 : 1200, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.85);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.85, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.9);

    // Optional flashbang tinnitus ring
    if (kind === "flash" && flashBlindness > 0.25) {
      const ring = ctx.createOscillator();
      ring.type = "sine";
      ring.frequency.value = 4150;
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.14 * flashBlindness, now);
      rGain.gain.exponentialRampToValueAtTime(0.0005, now + 2.2);
      ring.connect(rGain);
      rGain.connect(this.sfxGain);
      ring.start(now);
      ring.stop(now + 2.25);
    }
  }

  public playHitmarker(headshot: boolean, eliminated: boolean) {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Crisp tactical tick
    const osc = ctx.createOscillator();
    osc.type = headshot ? "triangle" : "sine";
    osc.frequency.setValueAtTime(headshot ? 1950 : 1280, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2600 : 780, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(headshot ? 0.34 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    if (eliminated) {
      // Satisfying elimination bass-chime confirmation
      const sub = ctx.createOscillator();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(520, now + 0.03);
      sub.frequency.exponentialRampToValueAtTime(140, now + 0.24);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.36, now + 0.03);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      sub.connect(sGain);
      sGain.connect(this.sfxGain);
      sub.start(now + 0.03);
      sub.stop(now + 0.27);
    }
  }

  public playTargetDing(bullseye: boolean, knockdown: boolean) {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Metallic steel-plate resonance ping
    const ping = ctx.createOscillator();
    ping.type = bullseye ? "sine" : "triangle";
    const baseFreq = bullseye ? 1680 : 1040;
    ping.frequency.setValueAtTime(baseFreq, now);
    ping.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.14);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(bullseye ? 0.34 : 0.22, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    ping.connect(g1);
    g1.connect(this.sfxGain);
    ping.start(now);
    ping.stop(now + 0.23);

    if (knockdown) {
      // Mechanical target knockdown clank + harmonic bell
      const bell = ctx.createOscillator();
      bell.type = "sine";
      bell.frequency.setValueAtTime(bullseye ? 2240 : 1480, now + 0.035);
      bell.frequency.exponentialRampToValueAtTime(880, now + 0.28);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.32, now + 0.035);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      bell.connect(g2);
      g2.connect(this.sfxGain);
      bell.start(now + 0.035);
      bell.stop(now + 0.31);
    }
  }

  public playTrialCue(finished: boolean) {
    const ctx = this.ensureInit();
    const sfx = this.sfxGain;
    if (!ctx || !sfx) return;
    const now = ctx.currentTime;
    const notes = finished ? [587.33, 880, 1174.66] : [440, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.2, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.16);
      osc.connect(g);
      g.connect(sfx);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.17);
    });
  }

  public playUiClick(accent = false) {
    const ctx = this.ensureInit();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(accent ? 880 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 1320 : 440, now + 0.045);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const soundEngine = new DeadzoneAudioEngine();
