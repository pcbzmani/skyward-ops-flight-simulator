class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private voiceEnabled = true;

  // Continuous jet engine nodes
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineNoiseGain: GainNode | null = null;
  private engineMasterGain: GainNode | null = null;
  private engineRunning = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public isMuted() {
    return this.muted;
  }

  public setMuted(val: boolean) {
    this.muted = val;
    if (val) {
      this.stopEngine();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }

  public isVoiceEnabled() {
    return this.voiceEnabled;
  }

  public setVoiceEnabled(val: boolean) {
    this.voiceEnabled = val;
    if (!val && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public playClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playChime() {
    // Classic Boeing/Airbus two-tone cabin seatbelt chime
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, dur: 0.32 }, // E5
      { freq: 523.25, start: 0.24, dur: 0.55 }, // C5
    ];
    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(0.14, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  }

  public playRadioBeep() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.setValueAtTime(1180, now + 0.04);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playSuccess() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      gain.gain.setValueAtTime(0.09, now + i * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.25);
    });
  }

  public playAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.15].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now + offset);
      gain.gain.setValueAtTime(0.07, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    });
  }

  public playTouchdown(hard: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Low thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 130 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + (hard ? 0.35 : 0.22));
    gain.gain.setValueAtTime(hard ? 0.28 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (hard ? 0.38 : 0.24));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);

    // Tire chirp
    const chirp = ctx.createOscillator();
    const chirpGain = ctx.createGain();
    chirp.type = 'triangle';
    chirp.frequency.setValueAtTime(1850, now + 0.02);
    chirp.frequency.exponentialRampToValueAtTime(1150, now + 0.12);
    chirpGain.gain.setValueAtTime(0.05, now + 0.02);
    chirpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    chirp.connect(chirpGain).connect(ctx.destination);
    chirp.start(now + 0.02);
    chirp.stop(now + 0.15);
  }

  public setEngineThrottle(throttle01: number, active: boolean) {
    if (this.muted || !active) {
      if (this.engineRunning) this.stopEngine();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(1, throttle01));

    if (!this.engineRunning) {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, ctx.currentTime);
      osc.connect(filter).connect(master);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.6, ctx.currentTime);
      sub.connect(subGain).connect(master);

      // Filtered white noise for jet exhaust rush
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(320, ctx.currentTime);
      nFilter.Q.setValueAtTime(0.9, ctx.currentTime);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.25, ctx.currentTime);
      noise.connect(nFilter).connect(nGain).connect(master);

      osc.start();
      sub.start();
      noise.start();

      this.engineOsc = osc;
      this.engineSubOsc = sub;
      this.engineNoiseGain = nGain;
      this.engineMasterGain = master;
      this.engineRunning = true;
    }

    const now = ctx.currentTime;
    this.engineOsc?.frequency.setTargetAtTime(68 + clamped * 165, now, 0.12);
    this.engineSubOsc?.frequency.setTargetAtTime(42 + clamped * 62, now, 0.12);
    this.engineNoiseGain?.gain.setTargetAtTime(0.15 + clamped * 0.55, now, 0.15);
    this.engineMasterGain?.gain.setTargetAtTime(0.018 + clamped * 0.042, now, 0.15);
  }

  public stopEngine() {
    if (!this.engineRunning) return;
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.engineMasterGain?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineNoiseGain = null;
    this.engineMasterGain = null;
    this.engineRunning = false;
  }

  public speak(text: string, style: 'atc' | 'gpws' | 'cabin' = 'atc') {
    if (this.muted || !this.voiceEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.volume = 0.85;
      if (style === 'atc') {
        utter.rate = 1.12;
        utter.pitch = 0.96;
      } else if (style === 'gpws') {
        utter.rate = 1.05;
        utter.pitch = 0.78;
      } else {
        utter.rate = 0.98;
        utter.pitch = 1.05;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      // gracefully ignore speech errors on locked devices
    }
  }
}

export const soundEngine = new SoundEngine();
