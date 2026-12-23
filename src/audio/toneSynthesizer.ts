/**
 * Synthesizes realistic plucked guitar string reference tones (Karplus-Strong)
 * and pure harmonic sine tones using the Web Audio API.
 */

export type ReferenceTimbre = 'plucked' | 'sine';

class ReferenceToneSynthesizer {
  private ctx: AudioContext | null = null;
  private activeNodes: Set<AudioNode> = new Set();
  private loopTimer: number | null = null;
  private arpeggioTimers: number[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** True while any reference note is still playing. */
  public isSounding(): boolean {
    return this.activeNodes.size > 0;
  }

  /** Stops all currently playing reference notes and scheduled loops/arpeggios. */
  public stopAll(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    for (const id of this.arpeggioTimers) {
      window.clearTimeout(id);
    }
    this.arpeggioTimers = [];

    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeNodes.clear();
  }

  /** Plays a single reference tone at exact frequencyHz. */
  public playNote(
    frequencyHz: number,
    options?: {
      timbre?: ReferenceTimbre;
      volume?: number;
      durationSec?: number;
      stopPrevious?: boolean;
    }
  ): void {
    const timbre = options?.timbre ?? 'plucked';
    const volume = Math.max(0.05, Math.min(1, options?.volume ?? 0.65));
    const durationSec = options?.durationSec ?? 2.6;
    const stopPrevious = options?.stopPrevious ?? true;

    if (stopPrevious) {
      this.stopAll();
    }

    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (timbre === 'sine') {
      this.playPureSine(ctx, now, frequencyHz, volume, durationSec);
    } else {
      this.playKarplusStrong(ctx, now, frequencyHz, volume, durationSec);
    }
  }

  /** Repeats a single tone continuously until stopAll() is called. */
  public startLoop(
    frequencyHz: number,
    options?: { timbre?: ReferenceTimbre; volume?: number; intervalMs?: number }
  ): void {
    this.stopAll();
    const intervalMs = options?.intervalMs ?? 2150;
    const trigger = () => {
      this.playNote(frequencyHz, {
        timbre: options?.timbre ?? 'plucked',
        volume: options?.volume ?? 0.65,
        durationSec: 2.3,
        stopPrevious: false,
      });
    };
    trigger();
    this.loopTimer = window.setInterval(trigger, intervalMs);
  }

  /** Plays all strings of a tuning sequentially like strumming an open arpeggio. */
  public playArpeggio(
    frequenciesHz: number[],
    options?: {
      timbre?: ReferenceTimbre;
      volume?: number;
      spacingMs?: number;
      onStringPlay?: (index: number) => void;
      onComplete?: () => void;
    }
  ): void {
    this.stopAll();
    const spacingMs = options?.spacingMs ?? 340;

    frequenciesHz.forEach((freq, idx) => {
      const id = window.setTimeout(() => {
        options?.onStringPlay?.(idx);
        this.playNote(freq, {
          timbre: options?.timbre ?? 'plucked',
          volume: (options?.volume ?? 0.65) * 0.85,
          durationSec: 2.4,
          stopPrevious: false,
        });
      }, idx * spacingMs);
      this.arpeggioTimers.push(id);
    });

    const endId = window.setTimeout(() => {
      options?.onComplete?.();
    }, frequenciesHz.length * spacingMs + 700);
    this.arpeggioTimers.push(endId);
  }

  private playPureSine(
    ctx: AudioContext,
    now: number,
    freq: number,
    volume: number,
    durationSec: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.35, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(volume * 0.25, now + durationSec * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      gain.disconnect();
    };

    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  }

  /**
   * Karplus-Strong physical string model using a Jaffe-Smith 1st-order allpass
   * fractional delay filter so the rendered pitch matches frequencyHz to <0.1 cents
   * without uneven high-frequency damping across pitches.
   */
  private playKarplusStrong(
    ctx: AudioContext,
    now: number,
    freq: number,
    volume: number,
    durationSec: number
  ): void {
    const sampleRate = ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const output = buffer.getChannelData(0);

    // Account for the 0.5-sample phase delay of the 2-point averaging filter
    const exactDelay = sampleRate / freq - 0.5;
    let intDelay = Math.floor(exactDelay);
    let frac = exactDelay - intDelay;

    // Keep fractional delay in [0.1, 1.1) so allpass coefficient stays well away from z = -1
    if (frac < 0.1) {
      intDelay -= 1;
      frac += 1;
    }

    if (intDelay < 4) return;

    const allpassCoeff = (1 - frac) / (1 + frac);
    const bufLen = intDelay + 4;
    const ring = new Float32Array(bufLen);

    // Seed delay line with softly filtered pluck burst
    let prevNoise = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      prevNoise = 0.65 * white + 0.35 * prevNoise;
      ring[i] = prevNoise;
    }

    // Remove DC offset from initial burst
    let mean = 0;
    for (let i = 0; i < bufLen; i++) mean += ring[i];
    mean /= bufLen;
    for (let i = 0; i < bufLen; i++) ring[i] -= mean;

    // Slight frequency-dependent decay so low strings sustain naturally and high strings feel crisp
    const decay = freq < 150 ? 0.9972 : freq < 260 ? 0.9964 : 0.9952;

    let writeIdx = 0;
    let prevAvg = 0;
    let prevApOut = 0;
    let prevWarm = 0;

    for (let i = 0; i < totalSamples; i++) {
      // Read exact integer delays D and D+1 behind writeIdx
      const idx0 = (writeIdx - intDelay + bufLen) % bufLen;
      const idx1 = (writeIdx - intDelay - 1 + bufLen) % bufLen;

      const avg = 0.5 * (ring[idx0] + ring[idx1]) * decay;

      // 1st-order allpass adds exact fractional delay `frac` with unity magnitude
      const apOut = allpassCoeff * avg + prevAvg - allpassCoeff * prevApOut;
      prevAvg = avg;
      prevApOut = apOut;

      ring[writeIdx] = apOut;

      // Gentle body warmth filter outside the feedback loop (preserves pitch exactness)
      const warm = 0.84 * apOut + 0.16 * prevWarm;
      prevWarm = warm;
      output[i] = warm;

      writeIdx = (writeIdx + 1) % bufLen;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(Math.min(4800, freq * 12), now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.72, now);
    gain.gain.setValueAtTime(volume * 0.72, now + durationSec - 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    source.connect(bodyFilter);
    bodyFilter.connect(gain);
    gain.connect(ctx.destination);

    this.activeNodes.add(source);
    source.onended = () => {
      this.activeNodes.delete(source);
      bodyFilter.disconnect();
      gain.disconnect();
    };

    source.start(now);
  }
}

export const toneSynthesizer = new ReferenceToneSynthesizer();
