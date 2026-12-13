// Soft sounds made with WebAudio: footsteps, a chime when someone talks, crickets
// and the Mirror Pool's trickle. Muted by default; M turns it on. Nothing is downloaded.

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private water: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private crickets = 0;
  private stepFlip = false;
  on = false;

  toggle(): boolean {
    if (!this.ctx) this.init();
    const ctx = this.ctx;
    if (!ctx || !this.master) return false;
    this.on = !this.on;
    if (this.on && ctx.state === 'suspended') void ctx.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.55 : 0, ctx.currentTime, 0.08);
    window.clearInterval(this.crickets);
    if (this.on) this.crickets = window.setInterval(() => this.chirp(), 1100);
    return this.on;
  }

  /** One soft footstep. */
  step(): void {
    const ctx = this.ctx;
    if (!this.on || !ctx || !this.master || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = (this.stepFlip = !this.stepFlip) ? 700 : 560;
    band.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(band).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, 0.1);
  }

  /** A small two-note chime, like a plucked string, when a dialog opens. */
  blip(high = false): void {
    const ctx = this.ctx;
    if (!this.on || !ctx || !this.master) return;
    const t = ctx.currentTime;
    const notes = high ? [587.33, 880] : [392, 587.33];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      const start = t + i * 0.07;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.12, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      o.connect(g).connect(this.master!);
      o.start(start);
      o.stop(start + 0.5);
    });
  }

  /** How far the visitor is from the Mirror Pool, in px: the trickle fades with distance. */
  near(distance: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.water) return;
    const level = this.on ? Math.max(0, 1 - distance / 140) * 0.22 : 0;
    this.water.gain.setTargetAtTime(level, ctx.currentTime, 0.3);
  }

  private init(): void {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = (this.ctx = new Ctor());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // One second of noise, reused by footsteps and water.
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // The Mirror Pool: looping filtered noise, silent until the visitor is near.
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'bandpass';
    low.frequency.value = 1400;
    low.Q.value = 0.6;
    this.water = ctx.createGain();
    this.water.gain.value = 0;
    src.connect(low).connect(this.water).connect(this.master);
    src.start();
  }

  /** A cricket now and then, mostly in the evening and at night. */
  private chirp(): void {
    const ctx = this.ctx;
    if (!this.on || !ctx || !this.master) return;
    const h = new Date().getHours();
    const evening = h >= 18 || h < 6;
    if (Math.random() > (evening ? 0.7 : 0.25)) return;
    const t = ctx.currentTime + Math.random() * 0.5;
    const f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      const s = t + i * 0.07;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.025, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.045);
      o.connect(g).connect(this.master);
      o.start(s);
      o.stop(s + 0.05);
    }
  }
}
