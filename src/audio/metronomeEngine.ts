/**
 * Sample-accurate Web Audio API metronome using a lookahead scheduler.
 */

export type MetronomeTimbre = 'wood' | 'click' | 'digital';

interface MetronomeOptions {
  bpm: number;
  beatsPerMeasure: number;
  timbre: MetronomeTimbre;
  volume: number;
  onBeat?: (beatIndex: number) => void;
}

class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private isRunning = false;
  private timerId: number | null = null;
  private beatTimeoutIds: Set<number> = new Set();
  private activeOscillators: Set<OscillatorNode> = new Set();
  private nextNoteTime = 0;
  private currentBeat = 0;
  private options: MetronomeOptions = {
    bpm: 96,
    beatsPerMeasure: 4,
    timbre: 'wood',
    volume: 0.7,
  };

  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.1;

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

  public updateOptions(partial: Partial<MetronomeOptions>): void {
    this.options = { ...this.options, ...partial };
    if (this.currentBeat >= this.options.beatsPerMeasure) {
      this.currentBeat = 0;
    }
  }

  public start(options: MetronomeOptions): void {
    this.options = { ...options };
    if (this.isRunning) return;

    const ctx = this.ensureContext();
    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.scheduler();
    this.timerId = window.setInterval(() => this.scheduler(), this.lookaheadMs);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    for (const id of this.beatTimeoutIds) {
      window.clearTimeout(id);
    }
    this.beatTimeoutIds.clear();

    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already-stopped oscillators
      }
    }
    this.activeOscillators.clear();
  }

  private scheduler(): void {
    if (!this.ctx || !this.isRunning) return;
    while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadSec) {
      const beatIndex = this.currentBeat;
      const scheduledTime = this.nextNoteTime;

      this.scheduleClick(this.ctx, scheduledTime, beatIndex === 0);

      const delayMs = Math.max(0, (scheduledTime - this.ctx.currentTime) * 1000);
      const callback = this.options.onBeat;
      const timeoutId = window.setTimeout(() => {
        this.beatTimeoutIds.delete(timeoutId);
        if (this.isRunning) {
          callback?.(beatIndex);
        }
      }, delayMs);
      this.beatTimeoutIds.add(timeoutId);

      const secondsPerBeat = 60 / Math.max(30, Math.min(260, this.options.bpm));
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.options.beatsPerMeasure;
    }
  }

  private scheduleClick(ctx: AudioContext, time: number, isAccent: boolean): void {
    const vol = Math.max(0.05, Math.min(1, this.options.volume));
    const timbre = this.options.timbre;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    let stopTime = time + 0.065;

    if (timbre === 'wood') {
      osc.type = 'triangle';
      const freq = isAccent ? 1180 : 820;
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + 0.045);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * (isAccent ? 0.6 : 0.38), time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
      stopTime = time + 0.065;
    } else if (timbre === 'click') {
      osc.type = 'sine';
      const freq = isAccent ? 1850 : 1280;
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(420, time + 0.025);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * (isAccent ? 0.55 : 0.35), time + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      stopTime = time + 0.04;
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAccent ? 1046.5 : 659.25, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol * (isAccent ? 0.42 : 0.28), time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);
      stopTime = time + 0.085;
    }

    osc.connect(gain);
    gain.connect(ctx.destination);

    this.activeOscillators.add(osc);
    osc.onended = () => {
      this.activeOscillators.delete(osc);
      gain.disconnect();
    };

    osc.start(time);
    osc.stop(stopTime);
  }
}

export const metronomeEngine = new MetronomeEngine();
