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
  private faucetSrc: AudioBufferSourceNode | null = null;
  private faucetGain: GainNode | null = null;
  private ambientWindSrc: AudioBufferSourceNode | null = null;
  private ambientWindFilt: BiquadFilterNode | null = null;
  private ambientWindGain: GainNode | null = null;
  private ambientCrowdSrc: AudioBufferSourceNode | null = null;
  private ambientCrowdFilt: BiquadFilterNode | null = null;
  private ambientCrowdGain: GainNode | null = null;
  private ambientCrowdPhase = 0;
  private spraySrc: AudioBufferSourceNode | null = null;
  private sprayGain: GainNode | null = null;
  private dryerSrc: AudioBufferSourceNode | null = null;
  private dryerOsc: OscillatorNode | null = null;
  private dryerGain: GainNode | null = null;
  private nextBirdTimer = 2.4;

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.setElevatorHum(false, 0);
      this.stopFaucetAudio();
      this.setExtinguisherSpray(false);
      this.setHandDryer(false);
      this.muteAmbient();
    }
  }

  /** The page's one audio context, once the first key press or tap has created it. */
  public getContext(): AudioContext | null {
    return this.ctx;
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

  // --- Bosqich 1 Interactive Object & Outdoor Ambient Audio ---

  public playSwitchClick(on: boolean): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1180 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 320 : 210, now + 0.024);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public playWindowLatch(open: boolean): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Metallic casement handle turn / latch snap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 840 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 360 : 210, now + 0.045);
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);

    // 2. Soft PVC sash swing air movement
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(open ? 440 : 280, now + 0.04);
    filt.Q.setValueAtTime(1.4, now + 0.04);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now + 0.03);
    ng.gain.linearRampToValueAtTime(open ? 0.045 : 0.07, now + 0.12);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(filt);
    filt.connect(ng);
    ng.connect(this.ctx.destination);
    src.start(now + 0.03);
    src.stop(now + 0.3);
  }

  public playBinLid(open: boolean, withCupToss = false): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(open ? 310 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.06);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);

    if (withCupToss) {
      const t = now + 0.34;
      const cupOsc = this.ctx.createOscillator();
      const cupG = this.ctx.createGain();
      cupOsc.type = 'triangle';
      cupOsc.frequency.setValueAtTime(640, t);
      cupOsc.frequency.exponentialRampToValueAtTime(360, t + 0.055);
      cupG.gain.setValueAtTime(0.08, t);
      cupG.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      cupOsc.connect(cupG);
      cupG.connect(this.ctx.destination);
      cupOsc.start(t);
      cupOsc.stop(t + 0.075);
    }
  }

  public playLockerDoor(open: boolean): void {
    if (!this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Hollow sheet-metal locker latch click + resonant clang
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 340 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 165 : 95, now + 0.09);
    g.gain.setValueAtTime(open ? 0.085 : 0.125, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playCabinetDoor(open: boolean): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(open ? 520 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 260 : 120, now + 0.075);
    g.gain.setValueAtTime(open ? 0.08 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public setExtinguisherSpray(active: boolean): void {
    if (!active || !this.enabled || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') {
      if (this.sprayGain && this.ctx) {
        try {
          const now = this.ctx.currentTime;
          this.sprayGain.gain.cancelScheduledValues(now);
          this.sprayGain.gain.setTargetAtTime(0.0001, now, 0.03);
        } catch {
          // ignore
        }
      }
      if (this.spraySrc) {
        try {
          this.spraySrc.stop((this.ctx?.currentTime ?? 0) + 0.12);
        } catch {
          // ignore
        }
        this.spraySrc = null;
        this.sprayGain = null;
      }
      return;
    }

    if (this.spraySrc) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(3400, now);
    filt.Q.setValueAtTime(0.75, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);

    this.spraySrc = src;
    this.sprayGain = gain;
  }

  private stopFaucetAudio(): void {
    if (this.faucetGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.faucetGain.gain.cancelScheduledValues(now);
        this.faucetGain.gain.setTargetAtTime(0.0001, now, 0.04);
      } catch {
        // ignore
      }
    }
    if (this.faucetSrc) {
      try {
        this.faucetSrc.stop((this.ctx?.currentTime ?? 0) + 0.18);
      } catch {
        // ignore
      }
      this.faucetSrc = null;
      this.faucetGain = null;
    }
  }

  public playFaucetWater(on: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Chrome valve turn click
    if (this.enabled) {
      const clk = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      clk.type = 'triangle';
      clk.frequency.setValueAtTime(on ? 720 : 510, now);
      clk.frequency.exponentialRampToValueAtTime(220, now + 0.032);
      cg.gain.setValueAtTime(0.075, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
      clk.connect(cg);
      cg.connect(this.ctx.destination);
      clk.start(now);
      clk.stop(now + 0.045);
    }

    this.stopFaucetAudio();
    if (!on || !this.enabled || !this.noiseBuf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1550, now);
    filt.Q.setValueAtTime(1.6, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.09);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);

    this.faucetSrc = src;
    this.faucetGain = gain;
  }

  private muteAmbient(): void {
    if (this.ctx) {
      try {
        if (this.ambientWindGain) {
          this.ambientWindGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
        }
        if (this.ambientCrowdGain) {
          this.ambientCrowdGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.18);
        }
      } catch {
        // ignore
      }
    }
  }

  public updateAmbient(dt: number, outdoorExposure: number, active: boolean, crowdLevel = 0): void {
    if (!this.enabled || !active || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') {
      this.muteAmbient();
      return;
    }

    const exp = Math.max(0, Math.min(1, outdoorExposure));
    const now = this.ctx.currentTime;

    if (!this.ambientWindSrc || !this.ambientWindFilt || !this.ambientWindGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(360, now);
      filt.Q.setValueAtTime(0.7, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);

      this.ambientWindSrc = src;
      this.ambientWindFilt = filt;
      this.ambientWindGain = gain;
    }

    const targetGain = exp > 0.03 ? 0.003 + exp * 0.026 : 0.0001;
    this.ambientWindFilt.frequency.setTargetAtTime(240 + exp * 320, now, 0.25);
    this.ambientWindGain.gain.setTargetAtTime(targetGain, now, 0.25);

    if (exp > 0.22) {
      this.nextBirdTimer -= dt * (0.65 + exp * 0.6);
      if (this.nextBirdTimer <= 0) {
        this.nextBirdTimer = 2.6 + Math.random() * 4.2;
        this.playBirdChirp(exp);
      }
    }

    // Subtle school murmur / crowd ambience (louder on breaks, quiet in class, off at night)
    const clampedCrowd = Math.max(0, Math.min(1, crowdLevel));
    if (clampedCrowd > 0.01) {
      if (!this.ambientCrowdSrc || !this.ambientCrowdFilt || !this.ambientCrowdGain) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;

        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(580, now);
        filt.Q.setValueAtTime(1.15, now);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);

        src.connect(filt);
        filt.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);

        this.ambientCrowdSrc = src;
        this.ambientCrowdFilt = filt;
        this.ambientCrowdGain = gain;
      }
      this.ambientCrowdPhase += dt * 1.3;
      const swell = 0.85 + 0.15 * Math.sin(this.ambientCrowdPhase);
      this.ambientCrowdFilt.frequency.setTargetAtTime(520 + 160 * Math.sin(this.ambientCrowdPhase * 0.6), now, 0.3);
      this.ambientCrowdGain.gain.setTargetAtTime(clampedCrowd * 0.022 * swell, now, 0.35);
    } else if (this.ambientCrowdGain) {
      this.ambientCrowdGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  }

  private playBirdChirp(exposure: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const baseHz = 2400 + Math.random() * 1100;
    const amp = (0.012 + Math.random() * 0.012) * Math.min(1, exposure);
    const notes = Math.random() > 0.45 ? 2 : 3;
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * (1 + i * 0.08), t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * (1.18 + i * 0.06), t + 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    }
  }

  /** Non-positional building-wide school bell ring on lesson start/end. */
  public playSchoolBell(kind: 'start' | 'end'): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const bursts = kind === 'start' ? [0, 0.44] : [0, 0.36, 0.72];

    bursts.forEach((offset) => {
      const t0 = now + offset;
      const dur = 0.28;
      // Classic school electric bell hammer oscillation + metallic harmonics
      const lfo = this.ctx!.createOscillator();
      const lfoGain = this.ctx!.createGain();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(24, t0);
      lfoGain.gain.setValueAtTime(0.065, t0);

      const carrier1 = this.ctx!.createOscillator();
      const carrier2 = this.ctx!.createOscillator();
      carrier1.type = 'triangle';
      carrier2.type = 'sine';
      carrier1.frequency.setValueAtTime(1480, t0);
      carrier2.frequency.setValueAtTime(2960, t0);

      const env = this.ctx!.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.075, t0 + 0.012);
      env.gain.setValueAtTime(0.065, t0 + dur - 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      lfo.connect(lfoGain);
      lfoGain.connect(env.gain);
      carrier1.connect(env);
      carrier2.connect(env);
      env.connect(this.ctx!.destination);

      lfo.start(t0);
      carrier1.start(t0);
      carrier2.start(t0);
      lfo.stop(t0 + dur + 0.02);
      carrier1.stop(t0 + dur + 0.02);
      carrier2.stop(t0 + dur + 0.02);
    });
  }

  public playEatFood(kind: 'somsa' | 'non' | 'choy'): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (kind === 'choy') {
      // Initial porcelain piyola clink when lifted, followed by 2 warm sips synced to mouth lift
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1900, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(1280, now + 0.11);
      g.gain.setValueAtTime(0.0001, now + 0.05);
      g.gain.linearRampToValueAtTime(0.04, now + 0.058);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + 0.05);
      osc.stop(now + 0.15);

      if (this.noiseBuf) {
        [0.40, 0.96].forEach((offset) => {
          const t = now + offset;
          const sip = this.ctx!.createBufferSource();
          sip.buffer = this.noiseBuf!;
          const filt = this.ctx!.createBiquadFilter();
          filt.type = 'bandpass';
          filt.frequency.setValueAtTime(1180, t);
          filt.Q.setValueAtTime(2.6, t);
          const sg = this.ctx!.createGain();
          sg.gain.setValueAtTime(0.0001, t);
          sg.gain.linearRampToValueAtTime(0.042, t + 0.06);
          sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
          sip.connect(filt);
          filt.connect(sg);
          sg.connect(this.ctx!.destination);
          sip.start(t);
          sip.stop(t + 0.32);
        });
      }
      return;
    }

    // Two realistic bites synced to 0.40s and 0.96s mouth lifts
    if (!this.noiseBuf) return;
    [0.40, 0.50, 0.96, 1.06].forEach((offset, idx) => {
      const t = now + offset;
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuf!;
      const filt = this.ctx!.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(kind === 'somsa' ? 1850 - (idx % 2) * 320 : 1220 - (idx % 2) * 180, t);
      filt.Q.setValueAtTime(1.4, t);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx!.destination);
      src.start(t);
      src.stop(t + 0.11);
    });
  }

  public playDoorLocked(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [0, 0.085].forEach((offset, idx) => {
      const t = now + offset;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 220 : 185, t);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.055);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.05, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  public playStallLatch(locked: boolean): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(locked ? 1150 : 940, now);
    osc.frequency.exponentialRampToValueAtTime(locked ? 1680 : 620, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playToiletFlush(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuf) return;
    const now = this.ctx.currentTime;

    // Chrome push-button click
    const btn = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    btn.type = 'sine';
    btn.frequency.setValueAtTime(920, now);
    btn.frequency.exponentialRampToValueAtTime(340, now + 0.06);
    bg.gain.setValueAtTime(0.05, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    btn.connect(bg);
    bg.connect(this.ctx.destination);
    btn.start(now);
    btn.stop(now + 0.08);

    // Swirling flush water rush (~1.75s)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(520, now + 0.05);
    filt.frequency.exponentialRampToValueAtTime(1450, now + 0.42);
    filt.frequency.exponentialRampToValueAtTime(420, now + 1.75);
    filt.Q.setValueAtTime(0.85, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now + 0.04);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.24);
    gain.gain.setValueAtTime(0.095, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now + 0.04);
    src.stop(now + 1.85);
  }

  public playSoapPump(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.06);
    og.gain.setValueAtTime(0.04, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(og);
    og.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);

    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1550, now + 0.015);
      filt.frequency.exponentialRampToValueAtTime(850, now + 0.11);
      filt.Q.setValueAtTime(1.8, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.015);
      ng.gain.linearRampToValueAtTime(0.055, now + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(now + 0.015);
      src.stop(now + 0.13);
    }
  }

  public setHandDryer(active: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') active = false;
    const now = this.ctx?.currentTime ?? 0;

    if (!active || !this.enabled) {
      if (this.dryerGain && this.ctx) {
        this.dryerGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
      const oldSrc = this.dryerSrc;
      const oldOsc = this.dryerOsc;
      this.dryerSrc = null;
      this.dryerOsc = null;
      this.dryerGain = null;
      if (oldSrc || oldOsc) {
        window.setTimeout(() => {
          try {
            oldSrc?.stop();
            oldOsc?.stop();
          } catch {
            // ignore
          }
        }, 160);
      }
      return;
    }

    if (this.dryerSrc) return;
    if (!this.noiseBuf || !this.ctx) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1180, now);
    filt.Q.setValueAtTime(0.7, now);

    const motor = this.ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(165, now);
    const motorGain = this.ctx.createGain();
    motorGain.gain.setValueAtTime(0.18, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.18);

    src.connect(filt);
    filt.connect(gain);
    motor.connect(motorGain);
    motorGain.connect(gain);
    gain.connect(this.ctx.destination);

    src.start(now);
    motor.start(now);
    this.dryerSrc = src;
    this.dryerOsc = motor;
    this.dryerGain = gain;
  }

  public dispose(): void {
    this.stopFaucetAudio();
    this.setExtinguisherSpray(false);
    this.setHandDryer(false);
    try {
      this.elevHumOsc?.stop();
      this.elevHumOsc2?.stop();
      this.ambientWindSrc?.stop();
      this.ambientCrowdSrc?.stop();
    } catch {
      // ignore
    }
    this.elevHumOsc = null;
    this.elevHumOsc2 = null;
    this.elevHumGain = null;
    this.ambientWindSrc = null;
    this.ambientWindFilt = null;
    this.ambientWindGain = null;
    this.ambientCrowdSrc = null;
    this.ambientCrowdFilt = null;
    this.ambientCrowdGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.noiseBuf = null;
  }
}
