export type SurfaceType = 'tile' | 'wood' | 'concrete' | 'grass';

/**
 * Lightweight zero-dependency Web Audio synthesizer for realistic surface footsteps
 * and subtle jump landing thuds. Never makes network requests and unlocks safely on
 * the first user gesture.
 */
export class FootstepSynth {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private enabled = true;
  private elevHumOsc: OscillatorNode | null = null;
  private elevHumOsc2: OscillatorNode | null = null;
  private elevHumGain: GainNode | null = null;

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.setElevatorHum(false, 0);
  }

  public unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        this.ctx = new AudioCtor();
        this.createNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore if audio context is unavailable
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.12) * 0.85;
    }
    this.noiseBuf = buf;
  }

  public playStep(surface: SurfaceType, running: boolean, isLanding = false): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;
    const gainScale = isLanding ? 0.24 : running ? 0.16 : 0.1;

    // 1. Filtered noise burst for shoe-surface contact texture
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    let dur = 0.085;
    if (surface === 'tile') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 * pitchJitter, now);
      filter.Q.setValueAtTime(2.6, now);
      dur = 0.065;
    } else if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520 * pitchJitter, now);
      filter.Q.setValueAtTime(1.8, now);
      dur = 0.085;
    } else if (surface === 'concrete') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980 * pitchJitter, now);
      filter.Q.setValueAtTime(1.4, now);
      dur = 0.075;
    } else {
      // grass
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680 * pitchJitter, now);
      filter.Q.setValueAtTime(0.8, now);
      dur = 0.12;
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainScale, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);

    // 2. Subtle low-frequency heel body thump (wood / tile / landing)
    if (surface !== 'grass' || isLanding) {
      const osc = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      osc.type = 'sine';
      const baseHz = surface === 'wood' ? 115 : surface === 'tile' ? 155 : 95;
      osc.frequency.setValueAtTime(baseHz * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.06);

      const tAmp = isLanding ? 0.18 : running ? 0.085 : 0.05;
      thumpGain.gain.setValueAtTime(tAmp, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.connect(thumpGain);
      thumpGain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  public playDoor(opening: boolean): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Metallic latch click
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(opening ? 760 : 540, now);
    clickOsc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    clickGain.gain.setValueAtTime(0.11, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    clickOsc.connect(clickGain);
    clickGain.connect(this.ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.06);

    // 2. Soft wood swing whoosh / muted closing thud
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(opening ? 380 : 220, now + 0.03);
    filt.Q.setValueAtTime(1.6, now + 0.03);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now + 0.02);
    env.gain.linearRampToValueAtTime(opening ? 0.065 : 0.12, now + 0.07);
    env.gain.exponentialRampToValueAtTime(0.0001, now + (opening ? 0.24 : 0.18));
    src.connect(filt);
    filt.connect(env);
    env.connect(this.ctx.destination);
    src.start(now + 0.02);
    src.stop(now + 0.26);
  }

  public playWaterDrinkSequence(): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Plastic cooler tap press click at t = 0.34s & release at t = 1.54s
    [0.34, 1.54].forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 640 : 480, now + offset);
      osc.frequency.exponentialRampToValueAtTime(170, now + offset + 0.035);
      g.gain.setValueAtTime(0.09, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.04);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.045);
    });

    // 2. Pitch-rising cold water pouring stream into cup (t = 0.36s -> 1.54s)
    const pourSrc = this.ctx.createBufferSource();
    pourSrc.buffer = this.noiseBuf;
    pourSrc.loop = true;
    const pourFilt = this.ctx.createBiquadFilter();
    pourFilt.type = 'bandpass';
    pourFilt.frequency.setValueAtTime(760, now + 0.36);
    pourFilt.frequency.exponentialRampToValueAtTime(2150, now + 1.52);
    pourFilt.Q.setValueAtTime(3.6, now + 0.36);
    const pourEnv = this.ctx.createGain();
    pourEnv.gain.setValueAtTime(0.0001, now + 0.36);
    pourEnv.gain.linearRampToValueAtTime(0.115, now + 0.44);
    pourEnv.gain.setValueAtTime(0.105, now + 1.44);
    pourEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.56);
    pourSrc.connect(pourFilt);
    pourFilt.connect(pourEnv);
    pourEnv.connect(this.ctx.destination);
    pourSrc.start(now + 0.36);
    pourSrc.stop(now + 1.58);

    // 3. Authentic 19L water jug "glug-glug" rising air bubble resonances
    [0.82, 1.24].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now + offset);
      osc.frequency.exponentialRampToValueAtTime(340, now + offset + 0.11);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.11, now + offset + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.13);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });

    // 4. Two realistic gentle gulps while drinking (t = 2.28s, 2.68s)
    [2.28, 2.68].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now + offset);
      osc.frequency.exponentialRampToValueAtTime(125, now + offset + 0.14);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.075, now + offset + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.17);
    });
  }

  public playPcPowerOn(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Tactile monitor/tower power switch click
    const clk = this.ctx.createOscillator();
    const clkG = this.ctx.createGain();
    clk.type = 'triangle';
    clk.frequency.setValueAtTime(920, now);
    clk.frequency.exponentialRampToValueAtTime(210, now + 0.028);
    clkG.gain.setValueAtTime(0.09, now);
    clkG.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    clk.connect(clkG);
    clkG.connect(this.ctx.destination);
    clk.start(now);
    clk.stop(now + 0.036);

    // 2. Classic short motherboard BIOS POST beep
    const post = this.ctx.createOscillator();
    const postG = this.ctx.createGain();
    post.type = 'square';
    post.frequency.setValueAtTime(880, now + 0.16);
    postG.gain.setValueAtTime(0.0001, now + 0.16);
    postG.gain.linearRampToValueAtTime(0.025, now + 0.17);
    postG.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    post.connect(postG);
    postG.connect(this.ctx.destination);
    post.start(now + 0.16);
    post.stop(now + 0.26);

    // 3. Soft OS ready chime at t = 0.65s
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = now + 0.62 + idx * 0.065;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playPcShutdown(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [659.25, 493.88, 392.0].forEach((freq, idx) => {
      const t = now + idx * 0.07;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.042, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  // --- Elevator Mechanical Soundscape (Door Slide, Traction Motor Hum, Arrival Chime) ---

  public playElevatorDoor(opening: boolean): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(opening ? 460 : 540, now);
    filt.frequency.linearRampToValueAtTime(opening ? 620 : 320, now + 0.45);
    filt.Q.setValueAtTime(2.8, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
    gain.gain.setValueAtTime(0.048, now + 0.36);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.55);
  }

  public setElevatorHum(active: boolean, speedRatio: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!active || !this.enabled || speedRatio <= 0.02) {
      if (this.elevHumGain) {
        try {
          this.elevHumGain.gain.cancelScheduledValues(now);
          this.elevHumGain.gain.setTargetAtTime(0.0001, now, 0.08);
        } catch {
          // ignore
        }
      }
      return;
    }
    if (!this.elevHumOsc || !this.elevHumOsc2 || !this.elevHumGain) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(62, now);
      osc2.frequency.setValueAtTime(124, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(210, now);
      gain.gain.setValueAtTime(0.0001, now);
      osc.connect(filt);
      osc2.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc2.start(now);
      this.elevHumOsc = osc;
      this.elevHumOsc2 = osc2;
      this.elevHumGain = gain;
    }
    const clamped = Math.max(0, Math.min(1, speedRatio));
    const baseFreq = 54 + clamped * 26;
    this.elevHumOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.elevHumOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.06);
    this.elevHumGain.gain.setTargetAtTime(0.032 + clamped * 0.028, now, 0.08);
  }

  public playElevatorChime(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Classic warm two-tone elevator arrival chime (B5 -> G5)
    [
      { freq: 987.77, t: 0, dur: 0.42 },
      { freq: 783.99, t: 0.22, dur: 0.65 },
    ].forEach(({ freq, t, dur }) => {
      const osc = this.ctx!.createOscillator();
      const harmonic = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + t);
      harmonic.frequency.setValueAtTime(freq * 2, now + t);
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.linearRampToValueAtTime(0.085, now + t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + dur);
      osc.connect(gain);
      harmonic.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(now + t);
      harmonic.start(now + t);
      osc.stop(now + t + dur + 0.03);
      harmonic.stop(now + t + dur + 0.03);
    });
  }

  // --- Stage 5 Basketball Physics Audio (Floor Bounce, Backboard Thud, Rim Clang, Net Swish) ---

  public playBasketballBounce(intensity: number): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const v = Math.max(0.08, Math.min(1, intensity));
    const now = this.ctx.currentTime;

    // Hollow leather basketball court bounce (resonant low-mid pitch drop + brief slap)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165 + v * 55, now);
    osc.frequency.exponentialRampToValueAtTime(66, now + 0.095);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24 * v, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    if (this.noiseBuf) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1150, now);
      filt.Q.setValueAtTime(2.2, now);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.09 * v, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      slap.connect(filt);
      filt.connect(sg);
      sg.connect(this.ctx.destination);
      slap.start(now);
      slap.stop(now + 0.06);
    }
  }

  public playBasketballHit(intensity: number, isRim: boolean): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const v = Math.max(0.1, Math.min(1, intensity));
    const now = this.ctx.currentTime;

    if (isRim) {
      // Metallic orange rim clang (two inharmonic metallic partials)
      [310, 695].forEach((hz, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(hz * (0.97 + Math.random() * 0.06), now);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.86, now + 0.16);
        g.gain.setValueAtTime((idx === 0 ? 0.14 : 0.07) * v, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        osc.connect(g);
        g.connect(this.ctx!.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      });
    } else {
      // Tempered glass/acrylic backboard dull hollow thump
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(235, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.085);
      g.gain.setValueAtTime(0.18 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  public playBasketballSwish(): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Crisp woven nylon net swish
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2800, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 0.26);
    filt.Q.setValueAtTime(1.6, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.17, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.3);

    // Subtle crisp two-note score confirmation chime
    [659.25, 880].forEach((freq, idx) => {
      const t = now + 0.06 + idx * 0.075;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public dispose(): void {
    try {
      this.elevHumOsc?.stop();
      this.elevHumOsc2?.stop();
    } catch {
      // ignore
    }
    this.elevHumOsc = null;
    this.elevHumOsc2 = null;
    this.elevHumGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.noiseBuf = null;
  }
}
