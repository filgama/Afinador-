import { useCallback, useEffect, useRef, useState } from 'react';
import { computeRms, detectPitchYin } from '../audio/pitchDetector';
import { toneSynthesizer } from '../audio/toneSynthesizer';
import {
  findClosestString,
  formatMidiNote,
  frequencyToMidiFloat,
  getCentsDeviation,
  midiToFrequency,
  type GuitarStringSpec,
  type NotationStyle,
  type TuningPreset,
} from '../data/tunings';

export type TunerStatus = 'idle' | 'flat' | 'in_tune' | 'sharp';
export type MicState = 'inactive' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'error';

export interface LivePitchReading {
  status: TunerStatus;
  measuredHz: number | null;
  targetHz: number | null;
  cents: number;
  smoothedCents: number;
  noteName: string;
  octave: number | null;
  pitchClass: number | null;
  activeStringNumber: GuitarStringSpec['stringNumber'] | null;
  clarity: number;
  rms: number;
  inTuneProgress: number; // 0..1 stability progress for locking tuned state
}

interface UseGuitarTunerArgs {
  tuning: TuningPreset;
  a4Hz: number;
  notation: NotationStyle;
  isChromatic: boolean;
  manualStringNumber: GuitarStringSpec['stringNumber'] | null;
  noiseGate: number;
  onStringLockedInTune?: (stringNumber: GuitarStringSpec['stringNumber']) => void;
}

const IN_TUNE_THRESHOLD_CENTS = 3.2;
const LOCK_DURATION_MS = 780;
// Detection stays suspended this long after the reference tone stops
// (analyser window ~85ms, plus output latency and room reverb)
const REFERENCE_TAIL_MS = 250;

const IDLE_READING: LivePitchReading = {
  status: 'idle',
  measuredHz: null,
  targetHz: null,
  cents: 0,
  smoothedCents: 0,
  noteName: '—',
  octave: null,
  pitchClass: null,
  activeStringNumber: null,
  clarity: 0,
  rms: 0,
  inTuneProgress: 0,
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function useGuitarTuner({
  tuning,
  a4Hz,
  notation,
  isChromatic,
  manualStringNumber,
  noiseGate,
  onStringLockedInTune,
}: UseGuitarTunerArgs) {
  const [micState, setMicState] = useState<MicState>('inactive');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reading, setReading] = useState<LivePitchReading>(IDLE_READING);
  const [isDetectionPaused, setIsDetectionPaused] = useState(false);

  // Waveform buffer exposed via ref for 60fps canvas drawing without extra React renders
  const waveformRef = useRef<Float32Array>(new Float32Array(2048));
  const rmsRef = useRef<number>(0);

  // Keep latest configuration accessible inside rAF loop without restarting mic stream
  const configRef = useRef({
    tuning,
    a4Hz,
    notation,
    isChromatic,
    manualStringNumber,
    noiseGate,
    onStringLockedInTune,
  });
  configRef.current = {
    tuning,
    a4Hz,
    notation,
    isChromatic,
    manualStringNumber,
    noiseGate,
    onStringLockedInTune,
  };

  // Audio nodes & animation tracking refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const sessionIdRef = useRef<number>(0);

  // Pitch smoothing & stability refs
  const freqHistoryRef = useRef<number[]>([]);
  const smoothedCentsRef = useRef<number>(0);
  const lastValidTimeRef = useRef<number>(0);
  const lastValidReadingRef = useRef<LivePitchReading>(IDLE_READING);
  const settledIdleRef = useRef<boolean>(true);
  const inTuneSinceRef = useRef<number | null>(null);
  const inTuneStringRef = useRef<GuitarStringSpec['stringNumber'] | null>(null);
  const lockedReportedRef = useRef<boolean>(false);
  const lastSoundingTimeRef = useRef<number>(-Infinity);
  const detectionPausedRef = useRef<boolean>(false);

  const stopMic = useCallback(() => {
    // Invalidate any in-flight getUserMedia / AudioContext resume promise
    sessionIdRef.current += 1;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    freqHistoryRef.current = [];
    smoothedCentsRef.current = 0;
    settledIdleRef.current = true;
    inTuneSinceRef.current = null;
    inTuneStringRef.current = null;
    lockedReportedRef.current = false;
    rmsRef.current = 0;
    lastSoundingTimeRef.current = -Infinity;
    detectionPausedRef.current = false;
    waveformRef.current.fill(0);

    setMicState('inactive');
    setErrorMessage(null);
    setReading(IDLE_READING);
    setIsDetectionPaused(false);
  }, []);

  const startMic = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicState('unsupported');
      setErrorMessage(
        'Este navegador não suporta acesso ao microfone. Podes continuar a afinar de ouvido com os tons de referência.'
      );
      return;
    }

    // Ensure any previous stream/context is torn down cleanly before starting
    stopMic();
    const mySessionId = sessionIdRef.current;

    setMicState('requesting');
    setErrorMessage(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      // Abort and release microphone immediately if stopped or unmounted while awaiting permission
      if (sessionIdRef.current !== mySessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      if (sessionIdRef.current !== mySessionId) {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        return;
      }

      const source = ctx.createMediaStreamSource(stream);

      // Gentle studio bandpass to strip sub-55Hz rumble and high-frequency room hiss
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 55;
      highpass.Q.value = 0.7;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1450;
      lowpass.Q.value = 0.7;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);

      audioCtxRef.current = ctx;
      streamRef.current = stream;
      analyserRef.current = analyser;

      const timeBuffer = new Float32Array(analyser.fftSize);
      setMicState('active');

      const tick = (nowMs: number) => {
        if (sessionIdRef.current !== mySessionId) return;
        const activeAnalyser = analyserRef.current;
        const activeCtx = audioCtxRef.current;
        if (!activeAnalyser || !activeCtx) return;

        activeAnalyser.getFloatTimeDomainData(timeBuffer);

        // Copy first 2048 samples for smooth oscilloscope rendering (no React state overhead)
        waveformRef.current.set(timeBuffer.subarray(0, 2048));
        const liveRms = computeRms(timeBuffer);
        rmsRef.current = liveRms;

        const cfg = configRef.current;

        // Don't let the reference tone from the speakers count as a tuned string
        if (toneSynthesizer.isSounding()) {
          lastSoundingTimeRef.current = nowMs;
        }
        const paused = nowMs - lastSoundingTimeRef.current < REFERENCE_TAIL_MS;
        if (paused !== detectionPausedRef.current) {
          detectionPausedRef.current = paused;
          setIsDetectionPaused(paused);
        }
        if (paused) {
          freqHistoryRef.current = [];
          inTuneSinceRef.current = null;
          lockedReportedRef.current = false;
        }

        const result = paused
          ? null
          : detectPitchYin(timeBuffer, activeCtx.sampleRate, cfg.noiseGate);

        if (result && result.clarity >= 0.74) {
          // Reject isolated octave/harmonic spikes using short median window
          const history = freqHistoryRef.current;
          if (history.length > 0) {
            const prevMed = median(history);
            const ratio = result.frequency / prevMed;
            if (ratio > 1.75 || ratio < 0.57) {
              // Possible new string plucked: reset window quickly
              history.length = 0;
            }
          }
          history.push(result.frequency);
          if (history.length > 5) history.shift();

          const stableHz = median(history);

          let targetHz: number;
          let targetMidi: number;
          let activeStringNumber: GuitarStringSpec['stringNumber'] | null = null;

          if (cfg.isChromatic) {
            targetMidi = Math.round(frequencyToMidiFloat(stableHz, cfg.a4Hz));
            targetHz = midiToFrequency(targetMidi, cfg.a4Hz);
          } else if (cfg.manualStringNumber !== null) {
            const spec =
              cfg.tuning.strings.find((s) => s.stringNumber === cfg.manualStringNumber) ??
              cfg.tuning.strings[0];
            targetMidi = spec.midi;
            targetHz = midiToFrequency(spec.midi, cfg.a4Hz);
            activeStringNumber = spec.stringNumber;
          } else {
            const closest = findClosestString(stableHz, cfg.tuning, cfg.a4Hz);
            targetMidi = closest.stringSpec.midi;
            targetHz = closest.targetHz;
            activeStringNumber = closest.stringSpec.stringNumber;
          }

          const rawCents = getCentsDeviation(stableHz, targetHz);
          const clampedCents = Math.max(-50, Math.min(50, rawCents));

          // Exponential damping on visual needle
          smoothedCentsRef.current =
            smoothedCentsRef.current + (clampedCents - smoothedCentsRef.current) * 0.24;

          const noteInfo = formatMidiNote(targetMidi, cfg.notation);
          const absCents = Math.abs(rawCents);
          const status: TunerStatus =
            absCents <= IN_TUNE_THRESHOLD_CENTS
              ? 'in_tune'
              : rawCents < 0
                ? 'flat'
                : 'sharp';

          // Track sustained in-tune lock per guitar string
          let inTuneProgress = 0;
          if (status === 'in_tune' && activeStringNumber !== null) {
            if (inTuneStringRef.current !== activeStringNumber || inTuneSinceRef.current === null) {
              inTuneStringRef.current = activeStringNumber;
              inTuneSinceRef.current = nowMs;
              lockedReportedRef.current = false;
            }
            const elapsed = nowMs - inTuneSinceRef.current;
            inTuneProgress = Math.min(1, elapsed / LOCK_DURATION_MS);
            if (inTuneProgress >= 1 && !lockedReportedRef.current) {
              lockedReportedRef.current = true;
              cfg.onStringLockedInTune?.(activeStringNumber);
            }
          } else if (status === 'in_tune' && cfg.isChromatic) {
            inTuneProgress = 1;
          } else {
            inTuneSinceRef.current = null;
            lockedReportedRef.current = false;
          }

          const nextReading: LivePitchReading = {
            status,
            measuredHz: stableHz,
            targetHz,
            cents: rawCents,
            smoothedCents: smoothedCentsRef.current,
            noteName: noteInfo.name,
            octave: noteInfo.octave,
            pitchClass: noteInfo.pitchClass,
            activeStringNumber,
            clarity: result.clarity,
            rms: liveRms,
            inTuneProgress,
          };

          lastValidTimeRef.current = nowMs;
          lastValidReadingRef.current = nextReading;
          settledIdleRef.current = false;
          setReading(nextReading);
        } else {
          // Hold last reading briefly (~420ms) before gliding gracefully back to idle
          const silenceElapsed = nowMs - lastValidTimeRef.current;
          if (silenceElapsed > 420) {
            freqHistoryRef.current = [];
            inTuneSinceRef.current = null;
            lockedReportedRef.current = false;

            if (Math.abs(smoothedCentsRef.current) >= 0.08) {
              smoothedCentsRef.current *= 0.86;
              if (Math.abs(smoothedCentsRef.current) < 0.08) {
                smoothedCentsRef.current = 0;
              }
              settledIdleRef.current = false;
              setReading({
                ...IDLE_READING,
                smoothedCents: smoothedCentsRef.current,
              });
            } else if (!settledIdleRef.current) {
              smoothedCentsRef.current = 0;
              settledIdleRef.current = true;
              setReading(IDLE_READING);
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      if (sessionIdRef.current !== mySessionId) return;
      const domErr = err as DOMException | undefined;
      if (domErr && (domErr.name === 'NotAllowedError' || domErr.name === 'PermissionDeniedError')) {
        setMicState('denied');
        setErrorMessage(
          'Permissão de microfone recusada. Autoriza o acesso nas definições do navegador e tenta novamente, ou utiliza os tons de referência.'
        );
      } else if (domErr && domErr.name === 'NotFoundError') {
        setMicState('error');
        setErrorMessage(
          'Nenhum microfone detetado neste dispositivo. Podes usar os tons de referência para afinar de ouvido.'
        );
      } else {
        setMicState('error');
        setErrorMessage(
          'Não foi possível iniciar a captação de áudio. Verifica se outra aplicação está a usar o microfone.'
        );
      }
    }
  }, [stopMic]);

  useEffect(() => {
    return () => {
      stopMic();
    };
  }, [stopMic]);

  return {
    micState,
    errorMessage,
    reading,
    isDetectionPaused,
    waveformRef,
    rmsRef,
    startMic,
    stopMic,
  };
}
