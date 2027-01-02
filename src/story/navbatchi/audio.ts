/** Recorded CC0 sounds (public/audio/story, see CREDITS.md). Synth versions stay as a fallback until they load. */
const SAMPLES = [
  'step0', 'step1', 'step2', 'step3', 'step4', 'creak', 'door_open', 'door_close', 'bell', 'phone_ring', 'phone_vibrate',
  'phone_sms', 'intercom_static', 'intercom_click', 'static_long', 'switch_off', 'breaker', 'alarm', 'gurgle', 'hum', 'vent',
  'room_morning', 'eerie', 'lock', 'musicbox', 'floor_ring', 'page', 'breath', 'applause', 'neck', 'fridge', 'tap', 'crickets', 'mew', 'ball', 'whistle', 'topple', 'slam_far', 'knocks', 'upstairs', 'tin', 'bustle', 'humming', 'waltz', 'dread', 'drag', 'rustle', 'shutter', 'drawer', 'pen',
] as const;
export type SampleName = (typeof SAMPLES)[number];

interface PlayOpts {
  vol?: number;
  rate?: number;
  pan?: number;
  delay?: number;
  lowpass?: number;
  duration?: number;
  loop?: boolean;
  /** Seconds into the recording to start from. */
  offset?: number;
}

/** Web Audio for the night corridor: recorded samples with small synth fallbacks. */
export class NavbatchiAudio {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loopNodes = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  private humLevel = 1;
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
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startHum();
      void this.loadSamples();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** The sound system has started (after the first click). */
  get ready(): boolean {
    return !!this.ctx;
  }

  private volume = 0.9;
  /** 0..1 */
  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx && !this.muted) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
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

  private async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const base = (import.meta.env.BASE_URL || '/') + 'audio/story/';
    await Promise.all(
      SAMPLES.map(async (n) => {
        try {
          const r = await fetch(base + n + '.mp3');
          if (!r.ok) return;
          const buf = await ctx.decodeAudioData(await r.arrayBuffer());
          this.buffers.set(n, buf);
        } catch {
          /* keep the synth fallback */
        }
      }),
    );
    if (!this.ctx) return;
    // every spoken line is small: have them all ready, so the first word of a scene isn't lost
    void this.voiceIndex().then((ids) => Promise.all([...ids].map((id) => this.loadVoice(id))));
    // recorded room: electrical hum of the tubes and the building's air vent replace most of the synth drone
    this.startLoop('hum', 0.5);
    this.startLoop('vent', 0.3);
    this.setHum(this.humLevel);
  }

  // ---------------------------------------------------------------- spoken lines (VoiceLab recordings)
  private voiceIds: Set<string> | null = null;
  private voiceBufs = new Map<string, AudioBuffer>();
  private voiceSrc: AudioBufferSourceNode | null = null;

  /** Which lines have a recording (public/audio/voice/index.json, written when the files are added). */
  private async voiceIndex(): Promise<Set<string>> {
    if (this.voiceIds) return this.voiceIds;
    this.voiceIds = new Set();
    try {
      const r = await fetch((import.meta.env.BASE_URL || '/') + 'audio/voice/index.json');
      if (r.ok) for (const id of (await r.json()) as string[]) this.voiceIds.add(id);
    } catch {
      /* no recordings yet */
    }
    return this.voiceIds;
  }

  /** Load the recording for a line ahead of time; resolves to its length in seconds, or null. */
  async loadVoice(id: string): Promise<number | null> {
    const ctx = this.ctx;
    if (!ctx) return null;
    const hit = this.voiceBufs.get(id);
    if (hit) return hit.duration;
    if (!(await this.voiceIndex()).has(id)) return null;
    try {
      const r = await fetch((import.meta.env.BASE_URL || '/') + `audio/voice/${id}.mp3`);
      if (!r.ok) return null;
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      this.voiceBufs.set(id, buf);
      return buf.duration;
    } catch {
      return null;
    }
  }

  /** Length of a loaded recording, or null. */
  voiceLength(id: string): number | null {
    return this.voiceBufs.get(id)?.duration ?? null;
  }

  /** Speak a line: in the room, or thin through the phone or the school's speakers. */
  speak(id: string, via: 'voice' | 'phone' | 'intercom'): boolean {
    const ctx = this.ctx;
    const buf = this.voiceBufs.get(id);
    this.stopVoice();
    if (!ctx || !buf || !this.master) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = via === 'voice' ? 1.0 : 0.85;
    let node: AudioNode = src;
    if (via !== 'voice') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = via === 'phone' ? 320 : 260;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = via === 'phone' ? 3400 : 4200;
      node.connect(hp);
      hp.connect(lp);
      node = lp;
    }
    node.connect(g);
    g.connect(this.master);
    src.start();
    this.voiceSrc = src;
    this.voiceEnd = ctx.currentTime + buf.duration;
    return true;
  }
  private voiceEnd = 0;

  /** True while a recorded line is still being spoken (stays still while the game is paused). */
  get voicePlaying(): boolean {
    return !!this.voiceSrc && !!this.ctx && this.ctx.currentTime < this.voiceEnd;
  }

  /** Hold every sound while the game is paused, and carry on from the same place. */
  pause(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (on && ctx.state === 'running') void ctx.suspend();
    if (!on && ctx.state === 'suspended') void ctx.resume();
  }

  stopVoice(): void {
    try {
      this.voiceSrc?.stop();
    } catch {
      /* already ended */
    }
    this.voiceSrc = null;
    this.voiceEnd = 0;
  }

  has(n: SampleName): boolean {
    return this.buffers.has(n);
  }

  /** Play a recorded sample. Returns false when it is not loaded (caller may use a synth fallback). */
  play(n: SampleName, o: PlayOpts = {}): AudioBufferSourceNode | null {
    const ctx = this.ctx;
    const buf = this.buffers.get(n);
    if (!ctx || !buf || !this.master) return null;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    src.loop = !!o.loop;
    let node: AudioNode = src;
    if (o.lowpass) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.lowpass;
      node.connect(lp);
      node = lp;
    }
    const g = ctx.createGain();
    g.gain.value = o.vol ?? 1;
    node.connect(g);
    let out: AudioNode = g;
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      out = p;
    }
    out.connect(this.master);
    if (o.duration !== undefined) {
      g.gain.setValueAtTime(o.vol ?? 1, t + o.duration);
      g.gain.linearRampToValueAtTime(0, t + o.duration + 0.25);
      src.start(t, o.offset ?? 0);
      src.stop(t + o.duration + 0.3);
    } else src.start(t, o.offset ?? 0);
    return src;
  }

  startLoop(n: SampleName, vol: number): void {
    if (this.loopNodes.has(n) || !this.ctx || !this.master) return;
    const buf = this.buffers.get(n);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.4);
    src.connect(g).connect(this.master);
    src.start(this.ctx.currentTime, Math.random() * buf.duration);
    this.loopNodes.set(n, { src, gain: g });
  }

  setLoop(n: SampleName, vol: number, tc = 0.3): void {
    const l = this.loopNodes.get(n);
    if (!l || !this.ctx) {
      if (vol > 0) this.startLoop(n, vol);
      return;
    }
    l.gain.gain.setTargetAtTime(vol, this.ctx.currentTime, tc);
  }

  stopLoop(n: SampleName, fade = 0.3): void {
    const l = this.loopNodes.get(n);
    if (!l || !this.ctx) return;
    l.gain.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    l.src.stop(this.ctx.currentTime + fade + 0.1);
    this.loopNodes.delete(n);
  }

  /** 0 = lights on, buzz level multiplier. */
  setHum(level: number): void {
    this.humLevel = level;
    const rec = this.buffers.has('hum');
    if (this.humGain && this.ctx) this.humGain.gain.setTargetAtTime(0.018 * level * (rec ? 0.25 : 1), this.ctx.currentTime, 0.08);
    const h = this.loopNodes.get('hum');
    if (h && this.ctx) h.gain.gain.setTargetAtTime(0.5 * level, this.ctx.currentTime, 0.08);
    const v = this.loopNodes.get('vent');
    if (v && this.ctx) v.gain.gain.setTargetAtTime(level > 0 ? 0.3 : 0, this.ctx.currentTime, 0.3);
  }

  // ---- story sounds
  phoneVibrate(): void {
    this.play('phone_vibrate', { vol: 0.9 });
  }

  private ring: AudioBufferSourceNode | null = null;
  phoneRing(on: boolean): void {
    if (on && !this.ring) this.ring = this.play('phone_ring', { vol: 0.55, loop: true });
    if (!on && this.ring) {
      try {
        this.ring.stop();
      } catch {
        /* already stopped */
      }
      this.ring = null;
    }
  }

  sms(): void {
    this.play('phone_sms', { vol: 0.7 });
    this.play('phone_vibrate', { vol: 0.8, delay: 0.05 });
  }

  /** Intercom speaker in the ceiling: click, then a bed of static while someone talks. */
  intercom(on: boolean): void {
    if (on) {
      this.play('intercom_click', { vol: 0.6, lowpass: 3500 });
      this.setLoop('intercom_static', 0.22, 0.05);
    } else {
      this.stopLoop('intercom_static', 0.15);
      this.play('intercom_click', { vol: 0.45, lowpass: 3000, rate: 0.9 });
    }
  }

  staticBurst(vol = 0.5): void {
    this.play('static_long', { vol, duration: 1.2 });
  }

  phoneStatic(): void {
    this.play('static_long', { vol: 0.35, duration: 2.2, lowpass: 2600 });
  }

  switchOff(): void {
    this.play('switch_off', { vol: 0.8, rate: 0.9 + Math.random() * 0.2 });
  }

  alarm(): AudioBufferSourceNode | null {
    return this.play('alarm', { vol: 0.6, loop: true });
  }

  morning(on: boolean): void {
    if (on) {
      this.stopLoop('hum');
      this.stopLoop('vent');
      this.setLoop('room_morning', 0.6);
      if (this.humGain && this.ctx) this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    } else {
      this.stopLoop('room_morning');
      this.startLoop('hum', 0.5);
      this.startLoop('vent', 0.3);
      this.setHum(1);
    }
  }

  eerie(level: number): void {
    this.setLoop('eerie', level * 0.5, 1.5);
  }

  door(open: boolean): void {
    this.play(open ? 'door_open' : 'door_close', { vol: 0.7, lowpass: 5000 });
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

  step(running: boolean, vol = 1): void {
    const n = `step${Math.floor(Math.random() * 5)}` as SampleName;
    if (this.buffers.has(n)) {
      const v = (running ? 0.95 : 0.7) * vol;
      const r = 0.92 + Math.random() * 0.16;
      this.play(n, { vol: v, rate: r });
      // corridor slap-back
      this.play(n, { vol: v * 0.18, rate: r * 0.97, delay: 0.09, lowpass: 2400 });
      return;
    }
    const v = (running ? 0.5 : 0.36) * vol;
    this.burst(0.09, 1500 + Math.random() * 500, 1.2, v);
    this.burst(0.16, 220 + Math.random() * 60, 1.4, v * 0.6);
    // corridor slap-back
    this.burst(0.12, 1300, 1.5, v * 0.12, 0, 0.11);
  }

  /** Someone walking behind you: quieter, darker, from the back. */
  echoStep(pan: number): void {
    const n = `step${Math.floor(Math.random() * 5)}` as SampleName;
    if (this.buffers.has(n)) {
      this.play(n, { vol: 0.32, pan, rate: 0.85 + Math.random() * 0.08, lowpass: 1500 });
      return;
    }
    this.burst(0.11, 900 + Math.random() * 200, 1.6, 0.22, pan);
    this.burst(0.2, 180, 1.4, 0.16, pan);
  }

  gurgle(): void {
    if (this.buffers.has('gurgle')) {
      for (let i = 0; i < 3; i++) this.play('gurgle', { vol: 0.5, rate: 0.55 + Math.random() * 0.3, delay: i * 0.16 + Math.random() * 0.05, lowpass: 1800 });
      return;
    }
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
    if (this.play('creak', { vol: 0.75, rate: 0.8, lowpass: 4000 })) return;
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
    if (this.play('bell', { vol: Math.min(1, vol / 0.14), duration: Math.min(seconds, 3.4), lowpass: vol < 0.1 ? 2500 : undefined })) return;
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
    if (this.play('breaker', { vol: Math.min(1, vol * 3), rate: 0.85 })) return;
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
    this.loopNodes.clear();
    void this.ctx?.close();
    this.ctx = null;
  }
}
