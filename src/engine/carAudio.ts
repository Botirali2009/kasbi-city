import type { CarSoundState } from '../world/transportSystem';

const BASE = '/audio/car/';
/** Loops are written with this much repeated margin in front (see docs/tools/loop-audio.py). */
const MARGIN = 0.1;

interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Sounds of the driven car, all from recordings: tyres and knocks. Files load when the player first gets in. */
export class CarAudio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private loading = false;
  private skid: Loop | null = null;
  private lastCrash = -1;
  /** A hidden tab stops drawing, so nothing else would silence the loops. */
  private readonly onHide = () => {
    if (document.hidden) this.stop();
  };

  constructor() {
    document.addEventListener('visibilitychange', this.onHide);
  }

  private load(ctx: AudioContext): void {
    if (this.loading) return;
    this.loading = true;
    for (const name of ['skid', 'crash1', 'crash2']) {
      fetch(`${BASE}${name}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .then((b) => this.buffers.set(name, b))
        .catch(() => {
          // Driving works without this sound.
        });
    }
  }

  private startLoop(name: string, length: number): Loop | null {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !this.out || !buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = MARGIN;
    source.loopEnd = MARGIN + length;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.out);
    source.start(0, MARGIN);
    return { source, gain };
  }

  /** Call every frame; `state` is null when nobody is driving, `on` is false when paused or muted. */
  public update(ctx: AudioContext | null, state: CarSoundState | null, on: boolean): void {
    if (!ctx) return;
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.out = ctx.createGain();
      this.out.connect(ctx.destination);
    }
    if (!state || !on) {
      this.stop();
      return;
    }
    this.load(ctx);
    const now = ctx.currentTime;
    if (state.squeal > 0.12) this.skid ??= this.startLoop('skid', 0.71);
    if (this.skid) {
      const loud = Math.min(1, Math.max(0, state.squeal - 0.12) * 1.3) * Math.min(1, state.speed / 5);
      this.skid.gain.gain.setTargetAtTime(loud * 0.55, now, loud > 0 ? 0.04 : 0.09);
      this.skid.source.playbackRate.setTargetAtTime(0.82 + Math.min(0.3, state.speed * 0.012), now, 0.1);
    }
  }

  /** A knock against something, at this closing speed (m/s). */
  public crash(speed: number): void {
    if (!this.ctx || !this.out || speed < 1.5) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCrash < 0.35) return;
    const buffer = this.buffers.get(speed > 8 ? 'crash1' : 'crash2');
    if (!buffer) return;
    this.lastCrash = now;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + Math.random() * 0.16;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.min(0.9, 0.1 + speed * 0.06);
    source.connect(gain).connect(this.out);
    source.start();
  }

  private stop(): void {
    if (!this.skid || !this.ctx) return;
    const { source, gain } = this.skid;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    source.stop(this.ctx.currentTime + 0.3);
    this.skid = null;
  }

  public dispose(): void {
    document.removeEventListener('visibilitychange', this.onHide);
    this.stop();
    this.buffers.clear();
  }
}
