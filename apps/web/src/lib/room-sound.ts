// Sound for the auction room. A preset may ship its own sale music (presets/<id>/sold.mp3, kept
// out of the repository); otherwise a short original fanfare is synthesised: gavel strike, crowd
// swell and a rising brass chord. Browsers only allow audio after a click, so it starts muted.
export class RoomSound {
  private context: AudioContext | null = null;
  private custom: HTMLAudioElement | null = null;
  enabled = false;

  // On from the moment the room opens. A browser keeps audio suspended until the first tap or key
  // press on the page, so this never waits for it; unlock() resumes it then.
  async enable(presetId: string | null): Promise<void> {
    this.context ??= new AudioContext();
    this.enabled = true;
    void this.context.resume().catch(() => undefined);
    if (presetId && !this.custom) {
      const url = `/presets/${presetId}/sold.mp3`;
      try {
        const response = await fetch(url, { method: 'HEAD' });
        const type = response.headers.get('content-type') ?? '';
        if (response.ok && type.startsWith('audio')) {
          this.custom = new Audio(url);
          this.custom.preload = 'auto';
        }
      } catch {
        // No custom track; the synthesised fanfare plays instead
      }
    }
  }

  unlock(): void {
    if (this.enabled && this.context?.state === 'suspended') void this.context.resume();
  }

  disable(): void {
    this.enabled = false;
    this.custom?.pause();
  }

  sold(): void {
    if (!this.enabled) return;
    if (this.custom) {
      this.custom.currentTime = 0;
      void this.custom.play().catch(() => undefined);
      return;
    }
    const ctx = this.context;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.gavel(t);
    this.crowd(t + 0.05, 1.6);
    // Major chord, root then fifth then octave, like a stadium horn
    [261.63, 329.63, 392, 523.25].forEach((frequency, i) =>
      this.brass(t + 0.12 + i * 0.07, frequency, 0.9),
    );
  }

  unsold(): void {
    if (!this.enabled || !this.context) return;
    const t = this.context.currentTime;
    this.gavel(t, 0.5);
    this.tone(t + 0.05, 140, 0.35, 'sine', 0.25, 90);
  }

  bid(): void {
    if (!this.enabled || !this.context) return;
    this.tone(this.context.currentTime, 880, 0.07, 'triangle', 0.12);
  }

  tick(): void {
    if (!this.enabled || !this.context) return;
    this.tone(this.context.currentTime, 1320, 0.04, 'square', 0.05);
  }

  private gavel(t: number, level = 1): void {
    const ctx = this.context!;
    this.tone(t, 160, 0.18, 'sine', 0.9 * level, 55);
    const noise = this.noise(0.08);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.7 * level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    noise.connect(band).connect(gain).connect(ctx.destination);
    noise.start(t);
  }

  private crowd(t: number, length: number): void {
    const ctx = this.context!;
    const noise = this.noise(length);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.linearRampToValueAtTime(1600, t + 0.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(t);
  }

  private brass(t: number, frequency: number, length: number): void {
    const ctx = this.context!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
    gain.gain.setValueAtTime(0.09, t + length * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    filter.connect(gain).connect(ctx.destination);
    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = frequency;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + length);
    }
  }

  private tone(
    t: number,
    frequency: number,
    length: number,
    type: OscillatorType,
    level: number,
    endFrequency?: number,
  ): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, t + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  private noise(length: number): AudioBufferSourceNode {
    const ctx = this.context!;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    return source;
  }
}
