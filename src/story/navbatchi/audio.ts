/** Small Web Audio synth for the night corridor. No files, no network. */
export class NavbatchiAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private humGain: GainNode | null = null;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startHum();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  private startHum(): void {
    const ctx = this.ctx!;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.018;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    for (const f of [100, 200, 300]) {
      const o = ctx.createOscillator();
      o.type = f === 100 ? 'sine' : 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f === 100 ? 1 : 0.25;
      o.connect(g).connect(lp);
      o.start();
    }
    // faint room tone
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 260;
    bp.Q.value = 0.6;
    const ng = ctx.createGain();
    ng.gain.value = 0.35;
    n.connect(bp).connect(ng).connect(lp);
    n.start();
    lp.connect(this.humGain).connect(this.master!);
  }

  /** 0 = lights on, buzz level multiplier. */
  setHum(level: number): void {
    if (this.humGain && this.ctx) this.humGain.gain.setTargetAtTime(0.018 * level, this.ctx.currentTime, 0.08);
  }

  private burst(dur: number, freq: number, q: number, vol: number, pan = 0, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.master) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(bp).connect(g).connect(p).connect(this.master);
    src.start(t, Math.random() * 0.8, dur + 0.05);
  }

  step(running: boolean): void {
    const v = running ? 0.5 : 0.36;
    this.burst(0.09, 1500 + Math.random() * 500, 1.2, v);
    this.burst(0.16, 220 + Math.random() * 60, 1.4, v * 0.6);
    // corridor slap-back
    this.burst(0.12, 1300, 1.5, v * 0.12, 0, 0.11);
  }

  /** Someone walking behind you: quieter, darker, from the back. */
  echoStep(pan: number): void {
    this.burst(0.11, 900 + Math.random() * 200, 1.6, 0.22, pan);
    this.burst(0.2, 180, 1.4, 0.16, pan);
  }

  gurgle(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      const st = t + i * 0.09 + Math.random() * 0.05;
      o.frequency.setValueAtTime(180 + Math.random() * 120, st);
      o.frequency.exponentialRampToValueAtTime(520 + Math.random() * 200, st + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.12, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
      o.connect(g).connect(this.master);
      o.start(st);
      o.stop(st + 0.12);
    }
  }

  creak(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.linearRampToValueAtTime(140, t + 1.2);
    o.frequency.linearRampToValueAtTime(95, t + 2.0);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t + 2.1);
    o.connect(bp).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 2.2);
  }

  /** Electric school bell. */
  bell(seconds = 2.6, vol = 0.12): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1180;
    const am = ctx.createOscillator();
    am.frequency.value = 28;
    const amG = ctx.createGain();
    amG.gain.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + seconds);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    am.connect(amG).connect(g.gain);
    o.connect(lp).connect(g).connect(this.master);
    o.start(t);
    am.start(t);
    o.stop(t + seconds + 0.7);
    am.stop(t + seconds + 0.7);
  }

  /** Low thump used for the finale and for lights going out. */
  thump(vol = 0.4): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.8);
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}
