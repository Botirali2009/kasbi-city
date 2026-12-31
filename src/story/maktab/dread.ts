import type { NavbatchiAudio } from '../navbatchi/audio';

/** From here on somebody can be breathing behind you. */
const FIRST_BREATH = 3;
/** Things that happen in other rooms and on other floors, with their loudness. */
const ELSEWHERE = [['upstairs', 0.95], ['topple', 0.8], ['knocks', 0.7], ['bustle', 0.8], ['slam_far', 0.95], ['tin', 0.65]] as const;
/** Seconds of silence before it. */
const HUSH = 3.2;
/** What leads up to it, in turn: a tune that goes wrong and stops, or nothing at all. Seconds until it stops. */
const LEADS = [['humming', 17.6], null, ['waltz', 21.3], null] as const;

/**
 * What the building sounds like at night: a low bed under everything, and now and then a noise from somewhere else.
 * None of it is a change of the corridor, so nothing here comes from a place you could go and look at. A tune never plays to its end: it breaks off, and then somebody is there.
 */
export class Dread {
  private bed = -1;
  private noise = 14;
  private breath = 40;
  private hush = 0;
  private bag: (typeof ELSEWHERE)[number][] = [];
  private near = false;
  private turn = 0;
  private tune: AudioBufferSourceNode | null = null;

  constructor(private audio: NavbatchiAudio) {}

  reset(): void {
    this.stop();
    this.noise = 14;
    this.breath = 40;
    this.turn = 0;
    this.bag = [];
    this.near = false;
  }

  stop(): void {
    this.audio.stopLoop('dread', 1.5);
    this.bed = -1;
    this.hush = 0;
    this.silence();
  }

  private silence(): void {
    try {
      this.tune?.stop();
    } catch {
      /* already over */
    }
    this.tune = null;
  }

  /** 'breath' in the step in which the lights go and somebody breathes behind you, 'elsewhere' when something falls in another room. */
  update(dt: number, count: number, talking: boolean): 'breath' | 'elsewhere' | null {
    // the bed rises with the loops, then goes thin near the end: what is left is louder for it
    const rise = Math.min(1, count / 12);
    const bed = this.hush > 0 ? 0 : (count >= 16 ? 0.25 : 0.16 + 0.44 * rise) * (talking ? 0.45 : 1);
    if (Math.abs(bed - this.bed) > 0.01 && this.audio.has('dread')) {
      this.bed = bed;
      this.audio.setLoop('dread', bed, this.hush > 0 ? 0.25 : 1.2);
    }
    if (talking) {
      this.hush = 0;
      this.silence();
      return null;
    }

    const side = Math.random() < 0.5 ? -1 : 1;
    if (this.hush > 0) {
      if ((this.hush -= dt) > 0) return null;
      this.audio.play('neck', { vol: 0.95, pan: side * 0.85, delay: 0.7 });
      this.noise = Math.max(this.noise, 10);
      return 'breath';
    }
    if (count >= FIRST_BREATH && (this.breath -= dt) <= 0) {
      this.breath = 150 - 50 * rise + Math.random() * 60;
      const lead = LEADS[this.turn++ % LEADS.length];
      this.hush = HUSH;
      if (lead && (this.tune = this.audio.play(lead[0], { vol: 0.55 + 0.25 * rise, pan: side * 0.35 }))) this.hush = lead[1] + 1.8;
      return null;
    }

    if ((this.noise -= dt) > 0) return null;
    this.noise = 26 - 10 * rise + Math.random() * 18;
    const pan = side * (0.35 + Math.random() * 0.5);
    const near = 0.75 + 0.25 * rise;
    // turn about: something in another room, then something small close by
    if (!(this.near = !this.near)) {
      if (!this.bag.length) this.bag = [...ELSEWHERE].sort(() => Math.random() - 0.5);
      const [name, vol] = this.bag.pop()!;
      this.audio.play(name, { vol: vol * near, pan: pan * 0.8, rate: 0.94 + Math.random() * 0.1 });
      this.noise += 5;
      return 'elsewhere';
    }
    const k = Math.random();
    if (k < 0.3) this.audio.play('drag', { vol: 0.6 * near, pan, rate: 0.75 + Math.random() * 0.25 });
    else if (k < 0.55) this.audio.play('creak', { vol: 0.45 * near, pan, rate: 0.55 + Math.random() * 0.2, lowpass: 1800 });
    else if (k < 0.8) this.audio.play('rustle', { vol: 0.35 * near, pan, rate: 0.8 + Math.random() * 0.2, lowpass: 3200 });
    else for (const at of [0, 0.13, 0.42]) this.audio.play('static_long', { vol: 0.2 * near, pan, delay: at, duration: 0.05 + Math.random() * 0.08, lowpass: 3800 });
    return null;
  }
}
