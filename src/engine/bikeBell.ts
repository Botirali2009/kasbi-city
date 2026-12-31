const FILES = ['bike_bell1', 'bike_bell2'];

/** The bicycle's bell: two rings of a real one (docs/tools/bike-bell.sh), taken in turn. */
export class BikeBell {
  private buffers: AudioBuffer[] = [];
  private asked = false;
  private next = 0;
  private last: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  /** Loads the recordings; called when the player gets on. */
  public prepare(ctx: AudioContext | null): void {
    if (!ctx || this.asked) return;
    this.asked = true;
    Promise.all(
      FILES.map((name) =>
        fetch(`/audio/car/${name}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((b) => ctx.decodeAudioData(b)),
      ),
    )
      .then((list) => (this.buffers = list))
      .catch(() => (this.asked = false));
  }

  public ring(ctx: AudioContext | null): void {
    this.prepare(ctx);
    if (!ctx || this.buffers.length === 0) return;
    const now = ctx.currentTime;
    // The clapper strikes the same bell again: the old ring gives way to the new one.
    if (this.last) {
      this.last.gain.gain.setTargetAtTime(0, now, 0.03);
      this.last.source.stop(now + 0.2);
    }
    const source = ctx.createBufferSource();
    source.buffer = this.buffers[this.next++ % this.buffers.length];
    const gain = ctx.createGain();
    gain.gain.value = 0.55;
    source.connect(gain).connect(ctx.destination);
    source.start();
    this.last = { source, gain };
  }
}
