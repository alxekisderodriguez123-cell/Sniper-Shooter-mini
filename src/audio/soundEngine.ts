import type { MissionBiome } from '../types/game';

/**
 * Web Audio API sound & ambient engine for Mini Sniper — Stickman FPS.
 * Adapts the lightweight SoundFX synthesis model with a master DynamicsCompressor
 * so overlapping shots, footsteps, UI clicks, and biome ambience never clip on mobile.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private sfxEnabled = true;
  private musicEnabled = true;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  private ambientGain: GainNode | null = null;
  private ambientStopper: (() => void) | null = null;
  private activeBiome: MissionBiome | null = null;

  private musicTimer: number | null = null;
  private musicActive = false;
  private lastDangerPing = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.92;

      compressor.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.compressor = compressor;
      this.masterGain = master;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  private get outNode(): AudioNode | null {
    return this.compressor ?? this.masterGain ?? this.ctx?.destination ?? null;
  }

  /**
   * Must be invoked on the first user touch/pointerdown/keydown on Android & iOS
   * so Web Audio unlocks cleanly.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.activeBiome && !this.ambientStopper) {
            this.startAmbient(this.activeBiome);
          }
        })
        .catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, this.ctx.currentTime, 0.04);
    }
  }

  public setSettings(sfxEnabled: boolean, musicEnabled: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;
    const allMuted = !sfxEnabled && !musicEnabled;
    this.setMuted(allMuted);

    if (!musicEnabled) {
      this.stopMenuMusic();
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(sfxEnabled ? 0.095 : 0, this.ctx.currentTime, 0.12);
    }
  }

  // Disparo de francotirador: golpe grave ("boom") + chasquido filtrado ("crack") + cola ambiental
  public playShot(): void {
    this.playSniperShot();
  }

  public playSniperShot(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const pitchVar = 0.94 + Math.random() * 0.12;

    // 1. Onda grave ("boom")
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.25);

    oscGain.gain.setValueAtTime(0.62, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(oscGain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.29);

    // 2. Ruido filtrado ("crack" supersónico)
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1550 * pitchVar, now);
    crackFilter.Q.setValueAtTime(0.85, now);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.55, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    crackSrc.connect(crackFilter).connect(crackGain).connect(dest);
    crackSrc.start(now);
    crackSrc.stop(now + 0.19);

    // 3. Cola lejana suave de cañón/campo abierto
    const tailSrc = ctx.createBufferSource();
    tailSrc.buffer = this.noiseBuffer;

    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'lowpass';
    tailFilter.frequency.setValueAtTime(950, now);
    tailFilter.frequency.exponentialRampToValueAtTime(170, now + 0.78);

    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime(0.001, now);
    tailGain.gain.linearRampToValueAtTime(0.22, now + 0.045);
    tailGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    tailSrc.connect(tailFilter).connect(tailGain).connect(dest);
    tailSrc.start(now);
    tailSrc.stop(now + 0.88);
  }

  public playEnemyShot(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    crack.connect(filter).connect(gain).connect(dest);
    crack.start(now);
    crack.stop(now + 0.2);

    const whiz = ctx.createOscillator();
    const wGain = ctx.createGain();
    whiz.type = 'sine';
    whiz.frequency.setValueAtTime(1900, now);
    whiz.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    wGain.gain.setValueAtTime(0.2, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    whiz.connect(wGain).connect(dest);
    whiz.start(now);
    whiz.stop(now + 0.18);
  }

  // Cerrojo rápido tras disparo
  public playBoltCycle(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const p = 0.95 + Math.random() * 0.1;

    const click = (offset: number, freq: number, dur = 0.045, vol = 0.11) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * p, now + offset);
      osc.frequency.exponentialRampToValueAtTime(180, now + offset + dur);
      gain.gain.setValueAtTime(vol, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur + 0.01);
      osc.connect(gain).connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    click(0.18, 560, 0.04, 0.11);
    click(0.32, 760, 0.05, 0.12);
    click(0.45, 960, 0.035, 0.09);
  }

  // Recarga completa: clics metálicos de cargador y cerrojo
  public playReload(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;

    [
      { offset: 0.05, freq: 520, vol: 0.14 },
      { offset: 0.36, freq: 740, vol: 0.15 },
      { offset: 0.66, freq: 980, vol: 0.12 },
    ].forEach(({ offset, freq, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(180, now + offset + 0.05);

      gain.gain.setValueAtTime(vol, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);

      osc.connect(gain).connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  public playInspect(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Clic limpio para botones de menú, misiones y controles
  public playClick(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.035);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Clic de mira telescópica
  public playScopeToggle(scoped: boolean): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(scoped ? 620 : 720, now);
    osc.frequency.exponentialRampToValueAtTime(scoped ? 860 : 480, now + 0.05);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  // Impacto en objetivo Stickman
  public playHit(isHeadshot = false): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;

    const now = ctx.currentTime;
    const p = 0.95 + Math.random() * 0.1;

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(240 * p, now + 0.02);
    thud.frequency.exponentialRampToValueAtTime(62, now + 0.13);
    thudGain.gain.setValueAtTime(0.38, now + 0.02);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(thudGain).connect(dest);
    thud.start(now + 0.02);
    thud.stop(now + 0.15);

    if (isHeadshot) {
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(1320 * p, now + 0.03);
      ping.frequency.exponentialRampToValueAtTime(1780 * p, now + 0.11);
      pingGain.gain.setValueAtTime(0.2, now + 0.03);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      ping.connect(pingGain).connect(dest);
      ping.start(now + 0.03);
      ping.stop(now + 0.18);
    }
  }

  public playSurfaceImpact(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850 + Math.random() * 450;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(gain).connect(dest);
    src.start(now + 0.05);
    src.stop(now + 0.17);
  }

  public playFootstep(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340 + Math.random() * 140;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08 + Math.random() * 0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filter).connect(gain).connect(dest);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playDangerPing(urgency = 0.5): void {
    if (this.muted || !this.sfxEnabled) return;
    const nowMs = performance.now();
    const interval = urgency > 0.65 ? 420 : 750;
    if (nowMs - this.lastDangerPing < interval) return;
    this.lastDangerPing = nowMs;

    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgency > 0.65 ? 920 : 740, now);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playInvestigatePing(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.09);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playAlertPing(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.065, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.08);
      osc.connect(gain).connect(dest);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.09);
    });
  }

  public playCoverMove(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(750, now + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter).connect(gain).connect(dest);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playCoverSettle(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.07);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playVictory(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.18, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.45);
      osc.connect(gain).connect(dest);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.48);
    });
  }

  public playDefeat(): void {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const notes = [311.13, 277.18, 233.08, 174.61];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.12, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(filter).connect(gain).connect(dest);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  }

  // Sonido ambiental suave y ligero acorde al bioma de cada misión
  public startAmbient(biome: MissionBiome): void {
    this.stopAmbient();
    this.activeBiome = biome;
    const ctx = this.ensureContext();
    const dest = this.outNode;
    if (!ctx || !dest || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq =
      biome === 'forest'
        ? 560
        : biome === 'desert'
          ? 380
          : biome === 'facility'
            ? 210
            : biome === 'camp'
              ? 430
              : 320;
    filter.frequency.value = baseFreq;
    filter.Q.value = biome === 'facility' ? 2.0 : biome === 'desert' ? 0.65 : 0.85;

    // Gentle LFO wind breath modulation so ambient sounds natural and never monotonous
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = biome === 'desert' ? 0.16 : 0.11;
    lfoGain.gain.value = biome === 'facility' ? 25 : 95;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.value = this.sfxEnabled && !this.muted ? 0.095 : 0;

    src.connect(filter).connect(gain).connect(dest);
    src.start();
    this.ambientGain = gain;

    let detailTimer: number | null = null;
    if (biome === 'forest') {
      // Soft distant forest birds
      detailTimer = window.setInterval(() => {
        if (this.muted || !this.sfxEnabled || !this.ctx || !this.outNode) return;
        const t = this.ctx.currentTime;
        const bird = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bird.type = 'sine';
        const baseF = 1750 + Math.random() * 650;
        bird.frequency.setValueAtTime(baseF, t);
        bird.frequency.exponentialRampToValueAtTime(baseF * 1.28, t + 0.08);
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(0.025, t + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        bird.connect(bg).connect(this.outNode);
        bird.start(t);
        bird.stop(t + 0.14);
      }, 3800);
    } else if (biome === 'base') {
      // Subtle distant radar/radio blip
      detailTimer = window.setInterval(() => {
        if (this.muted || !this.sfxEnabled || !this.ctx || !this.outNode) return;
        const t = this.ctx.currentTime;
        const beep = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        beep.type = 'sine';
        beep.frequency.setValueAtTime(1120, t);
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(0.015, t + 0.01);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        beep.connect(bg).connect(this.outNode);
        beep.start(t);
        beep.stop(t + 0.075);
      }, 6500);
    } else if (biome === 'facility') {
      // Faint industrial metallic vent resonance
      detailTimer = window.setInterval(() => {
        if (this.muted || !this.sfxEnabled || !this.ctx || !this.outNode) return;
        const t = this.ctx.currentTime;
        const hum = this.ctx.createOscillator();
        const hg = this.ctx.createGain();
        hum.type = 'triangle';
        hum.frequency.setValueAtTime(135 + Math.random() * 25, t);
        hum.frequency.exponentialRampToValueAtTime(98, t + 0.45);
        hg.gain.setValueAtTime(0.001, t);
        hg.gain.linearRampToValueAtTime(0.022, t + 0.12);
        hg.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        hum.connect(hg).connect(this.outNode);
        hum.start(t);
        hum.stop(t + 0.52);
      }, 5200);
    } else if (biome === 'desert') {
      // Subtle dry sand gust
      detailTimer = window.setInterval(() => {
        if (this.muted || !this.sfxEnabled || !this.ctx || !this.outNode || !this.noiseBuffer) return;
        const t = this.ctx.currentTime;
        const gust = this.ctx.createBufferSource();
        gust.buffer = this.noiseBuffer;
        const gf = this.ctx.createBiquadFilter();
        gf.type = 'bandpass';
        gf.frequency.setValueAtTime(620, t);
        gf.frequency.exponentialRampToValueAtTime(920, t + 0.5);
        const gg = this.ctx.createGain();
        gg.gain.setValueAtTime(0.001, t);
        gg.gain.linearRampToValueAtTime(0.028, t + 0.25);
        gg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        gust.connect(gf).connect(gg).connect(this.outNode);
        gust.start(t);
        gust.stop(t + 0.95);
      }, 4600);
    } else if (biome === 'camp') {
      // Soft evening campfire crackle
      detailTimer = window.setInterval(() => {
        if (this.muted || !this.sfxEnabled || !this.ctx || !this.outNode || !this.noiseBuffer) return;
        const t = this.ctx.currentTime;
        const crackle = this.ctx.createBufferSource();
        crackle.buffer = this.noiseBuffer;
        const cf = this.ctx.createBiquadFilter();
        cf.type = 'highpass';
        cf.frequency.value = 2600;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.025, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        crackle.connect(cf).connect(cg).connect(this.outNode);
        crackle.start(t);
        crackle.stop(t + 0.045);
      }, 950);
    }

    this.ambientStopper = () => {
      try {
        lfo.stop();
        lfo.disconnect();
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {
        // ignore already stopped
      }
      if (detailTimer !== null) clearInterval(detailTimer);
    };
  }

  public stopAmbient(): void {
    this.activeBiome = null;
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
      this.ambientGain = null;
    }
  }

  public startMenuMusic(): void {
    if (this.muted || !this.musicEnabled || this.musicActive) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.musicActive = true;
    const progression = [146.83, 174.61, 130.81, 196.0];
    let step = 0;

    const playBar = () => {
      if (!this.musicActive || !this.musicEnabled || this.muted || !this.ctx || !this.outNode) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const root = progression[step % progression.length];
      step++;

      const pad = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      pad.type = 'triangle';
      pad.frequency.setValueAtTime(root, now);
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      pad.connect(filter).connect(gain).connect(this.outNode);
      pad.start(now);
      pad.stop(now + 1.9);

      const fifth = this.ctx.createOscillator();
      const fGain = this.ctx.createGain();
      fifth.type = 'sine';
      fifth.frequency.setValueAtTime(root * 1.5, now + 0.5);
      fGain.gain.setValueAtTime(0.001, now + 0.5);
      fGain.gain.linearRampToValueAtTime(0.032, now + 0.58);
      fGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      fifth.connect(fGain).connect(this.outNode);
      fifth.start(now + 0.5);
      fifth.stop(now + 1.25);
    };

    playBar();
    this.musicTimer = window.setInterval(playBar, 2000);
  }

  public stopMenuMusic(): void {
    this.musicActive = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
export const sfx = soundEngine;
