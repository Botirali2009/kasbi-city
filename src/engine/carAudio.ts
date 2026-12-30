import type { CarModelId } from '../world/carCatalog';
import type { CarSoundState } from '../world/transportSystem';

const BASE = '/audio/car/';
/** Loops are written with this much repeated margin in front (see docs/tools/loop-audio.py). */
const MARGIN = 0.1;

/** One real engine recorded at four speeds; the values come from docs/tools/engine-loops.py. */
const ENGINE = [
  { file: 'engine_idle', rpm: 809, length: 2.0683 },
  { file: 'engine_low', rpm: 2493, length: 3.4694 },
  { file: 'engine_mid', rpm: 4252, length: 1.5522 },
  { file: 'engine_high', rpm: 5280, length: 2.1827 },
];

/** How each car's engine differs: pitch, brightness (Hz of the low-pass with no gas) and loudness. */
const VOICE: Record<CarModelId, { pitch: number; tone: number; loud: number }> = {
  onix: { pitch: 1, tone: 900, loud: 1 },
  damas: { pitch: 1.14, tone: 1500, loud: 1.15 },
  spark: { pitch: 1.08, tone: 1100, loud: 1 },
  cobalt: { pitch: 0.96, tone: 850, loud: 1.05 },
  malibu13: { pitch: 0.86, tone: 650, loud: 0.85 },
  malibu19: { pitch: 0.9, tone: 800, loud: 1 },
};

interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Sounds of the driven car, all from recordings: engine, tyres and knocks. Files load when the player first gets in. */
export class CarAudio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private loading = false;
  private skid: Loop | null = null;
  private engine: Loop[] | null = null;
  private engineOut: { filter: BiquadFilterNode; gain: GainNode } | null = null;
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
    for (const name of [...ENGINE.map((e) => e.file), 'skid', 'crash1', 'crash2']) {
      fetch(`${BASE}${name}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .then((b) => this.buffers.set(name, b))
        .catch(() => {
          // Driving works without this sound.
        });
    }
  }

  private startLoop(name: string, length: number, to: AudioNode | null = this.out): Loop | null {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !to || !buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = MARGIN;
    source.loopEnd = MARGIN + length;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(to);
    source.start(0, MARGIN);
    return { source, gain };
  }

  /** Call every frame; `state` is null when nobody is driving, `on` is false when paused or muted. */
  public update(ctx: AudioContext | null, state: CarSoundState | null, on: boolean): void {
    if (!ctx) return;
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.out = ctx.createGain();
      // Lets the engine roar loudly without crackling when tyres or a knock come on top.
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -14;
      this.limiter.knee.value = 10;
      this.limiter.ratio.value = 5;
      this.limiter.attack.value = 0.004;
      this.limiter.release.value = 0.18;
      this.out.connect(this.limiter).connect(ctx.destination);
    }
    if (!state || !on) {
      this.stop();
      return;
    }
    this.load(ctx);
    const now = ctx.currentTime;
    this.runEngine(ctx, state, now);
    if (state.squeal > 0.12) this.skid ??= this.startLoop('skid', 0.71);
    if (this.skid) {
      const loud = Math.min(1, Math.max(0, state.squeal - 0.12) * 1.3) * Math.min(1, Math.max(state.speed / 5, state.burn));
      this.skid.gain.gain.setTargetAtTime(loud * 0.55, now, loud > 0 ? 0.04 : 0.09);
      this.skid.source.playbackRate.setTargetAtTime(0.82 + Math.min(0.3, state.speed * 0.012), now, 0.1);
    }
  }

  /** Blends the two recordings nearest to the engine speed, each played at the right pitch. */
  private runEngine(ctx: AudioContext, state: CarSoundState, now: number): void {
    if (!this.engine) {
      if (!this.out || ENGINE.some((e) => !this.buffers.has(e.file))) return;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.4;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      filter.connect(gain).connect(this.out);
      this.engineOut = { filter, gain };
      this.engine = ENGINE.map((e) => this.startLoop(e.file, e.length, filter)).filter((l) => l !== null);
    }
    const voice = VOICE[state.model];
    const { rpm, throttle } = state;
    this.engine.forEach((loop, i) => {
      const at = Math.log(ENGINE[i].rpm);
      const below = i > 0 ? Math.log(ENGINE[i - 1].rpm) : -Infinity;
      const above = i < ENGINE.length - 1 ? Math.log(ENGINE[i + 1].rpm) : Infinity;
      const x = Math.log(rpm);
      const share = x < at ? (below === -Infinity ? 1 : (x - below) / (at - below)) : above === Infinity ? 1 : (above - x) / (above - at);
      loop.gain.gain.setTargetAtTime(Math.sin((Math.PI / 2) * Math.max(0, Math.min(1, share))), now, 0.03);
      loop.source.playbackRate.setTargetAtTime((rpm / ENGINE[i].rpm) * voice.pitch, now, 0.025);
    });
    const revs = Math.min(1, rpm / 6000);
    this.engineOut!.filter.frequency.setTargetAtTime(voice.tone + throttle * 6500 + revs * 2200, now, 0.06);
    this.engineOut!.gain.gain.setTargetAtTime(voice.loud * (0.38 + throttle * (0.62 + revs * 0.55) + revs * 0.3), now, 0.06);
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
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineOut?.gain.gain.setTargetAtTime(0, now, 0.05);
    this.skid?.gain.gain.setTargetAtTime(0, now, 0.05);
    for (const loop of [...(this.engine ?? []), this.skid]) loop?.source.stop(now + 0.3);
    this.engine = null;
    this.engineOut = null;
    this.skid = null;
  }

  public dispose(): void {
    document.removeEventListener('visibilitychange', this.onHide);
    this.stop();
    this.buffers.clear();
  }
}
