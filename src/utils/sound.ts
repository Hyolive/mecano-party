class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick(): void {
    this.tone(520, 0.06, 'triangle', 0.06);
  }

  playSuccess(): void {
    this.tone(523.25, 0.09, 'triangle', 0.08, 0);
    this.tone(659.25, 0.14, 'triangle', 0.09, 0.07);
  }

  playError(): void {
    this.tone(190, 0.16, 'sawtooth', 0.07, 0);
    this.tone(145, 0.18, 'sawtooth', 0.07, 0.09);
  }

  playTick(): void {
    this.tone(760, 0.04, 'square', 0.04);
  }

  playWarn(): void {
    this.tone(440, 0.09, 'square', 0.06, 0);
    this.tone(440, 0.09, 'square', 0.06, 0.12);
  }

  playZap(): void {
    this.tone(240, 0.12, 'sawtooth', 0.09, 0);
    this.tone(120, 0.22, 'sawtooth', 0.09, 0.06);
  }

  playBoom(): void {
    this.tone(110, 0.35, 'sawtooth', 0.14, 0);
    this.tone(75, 0.45, 'square', 0.12, 0.05);
  }

  playPad(index: number): void {
    const freqs = [329.63, 440, 554.37, 659.25];
    this.tone(freqs[index % freqs.length], 0.22, 'sine', 0.1);
  }

  playFanfare(): void {
    this.tone(523.25, 0.12, 'triangle', 0.09, 0);
    this.tone(659.25, 0.12, 'triangle', 0.09, 0.1);
    this.tone(783.99, 0.12, 'triangle', 0.09, 0.2);
    this.tone(1046.5, 0.32, 'triangle', 0.11, 0.3);
  }

  playSplash(): void {
    this.tone(320, 0.08, 'sine', 0.08, 0);
    this.tone(210, 0.14, 'sine', 0.07, 0.04);
    this.tone(420, 0.1, 'triangle', 0.05, 0.08);
  }

  playCoin(): void {
    this.tone(880, 0.07, 'sine', 0.08, 0);
    this.tone(1174.66, 0.14, 'triangle', 0.09, 0.06);
  }

  playBump(): void {
    this.tone(160, 0.09, 'triangle', 0.09, 0);
    this.tone(95, 0.12, 'square', 0.05, 0.02);
  }

  playShot(): void {
    this.tone(540, 0.05, 'sawtooth', 0.1, 0);
    this.tone(140, 0.16, 'square', 0.09, 0.02);
  }

  playDash(): void {
    this.tone(260, 0.07, 'triangle', 0.07, 0);
    this.tone(420, 0.1, 'sine', 0.08, 0.03);
  }

  playFall(): void {
    this.tone(420, 0.1, 'sine', 0.08, 0);
    this.tone(260, 0.14, 'sine', 0.08, 0.08);
    this.tone(130, 0.24, 'triangle', 0.09, 0.16);
  }

  playOrder(): void {
    this.tone(587.33, 0.08, 'triangle', 0.08, 0);
    this.tone(783.99, 0.08, 'triangle', 0.08, 0.06);
    this.tone(1046.5, 0.18, 'triangle', 0.1, 0.12);
  }
}

export const soundFX = new SoundEngine();
