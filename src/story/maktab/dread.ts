import type { NavbatchiAudio } from '../navbatchi/audio';

/** From here on somebody can be heard humming. */
const FIRST_HUM = 3;

/**
 * What the building sounds like at night: a low bed under everything, and now and then a noise from somewhere else.
 * None of it is a change of the corridor, so nothing here comes from a place you could go and look at.
 */
export class Dread {
  private bed = -1;
  private noise = 14;
  private song = 25;
  private turn = 0;

  constructor(private audio: NavbatchiAudio) {}

  reset(): void {
    this.stop();
    this.noise = 14;
    this.song = 25;
    this.turn = 0;
  }

  stop(): void {
    this.audio.stopLoop('dread', 1.5);
    this.bed = -1;
  }

  /** True in the step in which the humming begins. */
  update(dt: number, count: number, talking: boolean): boolean {
    // the bed rises with the loops, then goes thin near the end: what is left is louder for it
    const rise = Math.min(1, count / 12);
    const bed = (count >= 16 ? 0.22 : 0.12 + 0.4 * rise) * (talking ? 0.45 : 1);
    if (Math.abs(bed - this.bed) > 0.01 && this.audio.has('dread')) {
      this.bed = bed;
      this.audio.setLoop('dread', bed, 1.2);
    }
    if (talking) return false;

    const side = Math.random() < 0.5 ? -1 : 1;
    const pan = side * (0.35 + Math.random() * 0.5);
    if ((this.noise -= dt) <= 0) {
      this.noise = 26 - 10 * rise + Math.random() * 18;
      const near = 0.75 + 0.25 * rise;
      const k = Math.random();
      if (k < 0.3) this.audio.play('drag', { vol: 0.5 * near, pan, rate: 0.85 + Math.random() * 0.25 });
      else if (k < 0.55) this.audio.play('creak', { vol: 0.4 * near, pan, rate: 0.55 + Math.random() * 0.2, lowpass: 1800 });
      else if (k < 0.8) this.audio.play('rustle', { vol: 0.3 * near, pan, rate: 0.8 + Math.random() * 0.2, lowpass: 3200 });
      else for (const at of [0, 0.13, 0.42]) this.audio.play('static_long', { vol: 0.16 * near, pan, delay: at, duration: 0.05 + Math.random() * 0.08, lowpass: 3800 });
    }

    if (count < FIRST_HUM || (this.song -= dt) > 0) return false;
    this.song = 105 - 35 * rise + Math.random() * 50;
    // every third time it is a music box instead of a voice
    const box = this.turn++ % 3 === 2;
    this.audio.play(box ? 'waltz' : 'humming', { vol: (box ? 0.3 : 0.34) + 0.3 * rise, pan: pan * 0.7 });
    return !box;
  }
}
