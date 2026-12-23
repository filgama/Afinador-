/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AlertCircle, Mic, MicOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { metronomeEngine, type MetronomeTimbre } from './audio/metronomeEngine';
import { toneSynthesizer, type ReferenceTimbre } from './audio/toneSynthesizer';
import { ChromaticStrip } from './components/ChromaticStrip';
import { ControlSidebar } from './components/ControlSidebar';
import { GuitarHeadstock } from './components/GuitarHeadstock';
import { MetronomeStage } from './components/MetronomeStage';
import { ReferenceToneStage } from './components/ReferenceToneStage';
import { TunerGauge } from './components/TunerGauge';
import { WaveformStrip } from './components/WaveformStrip';
import {
  TUNING_PRESETS,
  formatMidiNote,
  midiToFrequency,
  type GuitarStringSpec,
  type NotationStyle,
} from './data/tunings';
import { useGuitarTuner } from './hooks/useGuitarTuner';

type ActiveView = 'tuner' | 'chromatic' | 'reference' | 'metronome';

interface PersistedSettings {
  tuningId: string;
  a4Hz: number;
  notation: NotationStyle;
  noiseGate: number;
  refTimbre: ReferenceTimbre;
  refVolume: number;
  metronomeBpm: number;
  metronomeBeats: number;
  metronomeTimbre: MetronomeTimbre;
  metronomeVolume: number;
}

const STORAGE_KEY = 'corda_tuner_settings_v1';

const DEFAULT_SETTINGS: PersistedSettings = {
  tuningId: 'standard',
  a4Hz: 440,
  notation: 'letter',
  noiseGate: 0.012,
  refTimbre: 'plucked',
  refVolume: 0.7,
  metronomeBpm: 96,
  metronomeBeats: 4,
  metronomeTimbre: 'wood',
  metronomeVolume: 0.7,
};

const VALID_TUNING_IDS = new Set(TUNING_PRESETS.map((t) => t.id));
const VALID_NOTATIONS = new Set<NotationStyle>(['letter', 'solfege']);
const VALID_REF_TIMBRES = new Set<ReferenceTimbre>(['plucked', 'sine']);
const VALID_METRONOME_BEATS = new Set([2, 3, 4, 6]);
const VALID_METRONOME_TIMBRES = new Set<MetronomeTimbre>(['wood', 'click', 'digital']);

function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function loadSettings(): PersistedSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_SETTINGS;
    }

    return {
      tuningId:
        typeof parsed.tuningId === 'string' && VALID_TUNING_IDS.has(parsed.tuningId)
          ? parsed.tuningId
          : DEFAULT_SETTINGS.tuningId,
      a4Hz: isFiniteInRange(parsed.a4Hz, 430, 450) ? parsed.a4Hz : DEFAULT_SETTINGS.a4Hz,
      notation:
        typeof parsed.notation === 'string' && VALID_NOTATIONS.has(parsed.notation as NotationStyle)
          ? (parsed.notation as NotationStyle)
          : DEFAULT_SETTINGS.notation,
      noiseGate: isFiniteInRange(parsed.noiseGate, 0.004, 0.04)
        ? parsed.noiseGate
        : DEFAULT_SETTINGS.noiseGate,
      refTimbre:
        typeof parsed.refTimbre === 'string' &&
        VALID_REF_TIMBRES.has(parsed.refTimbre as ReferenceTimbre)
          ? (parsed.refTimbre as ReferenceTimbre)
          : DEFAULT_SETTINGS.refTimbre,
      refVolume: isFiniteInRange(parsed.refVolume, 0.1, 1)
        ? parsed.refVolume
        : DEFAULT_SETTINGS.refVolume,
      metronomeBpm: isFiniteInRange(parsed.metronomeBpm, 40, 220)
        ? Math.round(parsed.metronomeBpm)
        : DEFAULT_SETTINGS.metronomeBpm,
      metronomeBeats:
        typeof parsed.metronomeBeats === 'number' &&
        VALID_METRONOME_BEATS.has(parsed.metronomeBeats)
          ? parsed.metronomeBeats
          : DEFAULT_SETTINGS.metronomeBeats,
      metronomeTimbre:
        typeof parsed.metronomeTimbre === 'string' &&
        VALID_METRONOME_TIMBRES.has(parsed.metronomeTimbre as MetronomeTimbre)
          ? (parsed.metronomeTimbre as MetronomeTimbre)
          : DEFAULT_SETTINGS.metronomeTimbre,
      metronomeVolume: isFiniteInRange(parsed.metronomeVolume, 0.1, 1)
        ? parsed.metronomeVolume
        : DEFAULT_SETTINGS.metronomeVolume,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<PersistedSettings>(loadSettings);
  const [activeView, setActiveView] = useState<ActiveView>('tuner');
  const [manualStringNumber, setManualStringNumber] = useState<
    GuitarStringSpec['stringNumber'] | null
  >(null);
  const [tunedStrings, setTunedStrings] = useState<Set<GuitarStringSpec['stringNumber']>>(
    () => new Set()
  );

  // Reference tone playback UI state
  const [playingStringNumber, setPlayingStringNumber] = useState<
    GuitarStringSpec['stringNumber'] | null
  >(null);
  const [playingPitchClass, setPlayingPitchClass] = useState<number | null>(null);
  const [isRefLooping, setIsRefLooping] = useState(false);
  const [loopNonce, setLoopNonce] = useState(0);
  const playingTimeoutRef = useRef<number | null>(null);

  // Metronome runtime state
  const [isMetronomePlaying, setIsMetronomePlaying] = useState(false);
  const [activeBeat, setActiveBeat] = useState(0);

  // Persist lightweight user preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota / private browsing errors
    }
  }, [settings]);

  const tuning = useMemo(
    () => TUNING_PRESETS.find((t) => t.id === settings.tuningId) ?? TUNING_PRESETS[0],
    [settings.tuningId]
  );

  const handleStringLockedInTune = useCallback(
    (stringNumber: GuitarStringSpec['stringNumber']) => {
      setTunedStrings((prev) => {
        if (prev.has(stringNumber)) return prev;
        const next = new Set(prev);
        next.add(stringNumber);
        return next;
      });
    },
    []
  );

  const isChromatic = activeView === 'chromatic';

  const {
    micState,
    errorMessage,
    reading,
    isDetectionPaused,
    waveformRef,
    rmsRef,
    startMic,
    stopMic,
  } = useGuitarTuner({
    tuning,
    a4Hz: settings.a4Hz,
    notation: settings.notation,
    isChromatic,
    manualStringNumber: isChromatic ? null : manualStringNumber,
    noiseGate: settings.noiseGate,
    onStringLockedInTune: handleStringLockedInTune,
  });

  const clearPlayingIndicator = useCallback(() => {
    if (playingTimeoutRef.current !== null) {
      window.clearTimeout(playingTimeoutRef.current);
      playingTimeoutRef.current = null;
    }
  }, []);

  const stopReferenceAudio = useCallback(() => {
    clearPlayingIndicator();
    toneSynthesizer.stopAll();
    setIsRefLooping(false);
    setPlayingStringNumber(null);
    setPlayingPitchClass(null);
  }, [clearPlayingIndicator]);

  const playStringReference = useCallback(
    (spec: GuitarStringSpec, forceLoop?: boolean) => {
      clearPlayingIndicator();
      setPlayingPitchClass(null);
      const shouldLoop = forceLoop ?? isRefLooping;

      if (forceLoop === false && isRefLooping) {
        setIsRefLooping(false);
      }

      setPlayingStringNumber(spec.stringNumber);

      if (shouldLoop) {
        setLoopNonce((n) => n + 1);
      } else {
        const freq = midiToFrequency(spec.midi, settings.a4Hz);
        toneSynthesizer.playNote(freq, {
          timbre: settings.refTimbre,
          volume: settings.refVolume,
        });
        playingTimeoutRef.current = window.setTimeout(() => {
          setPlayingStringNumber(null);
        }, 2100);
      }
    },
    [clearPlayingIndicator, isRefLooping, settings.a4Hz, settings.refTimbre, settings.refVolume]
  );

  const playChromaticReference = useCallback(
    (pitchClass: number, freqHz: number) => {
      clearPlayingIndicator();
      setIsRefLooping(false);
      setPlayingStringNumber(null);
      setPlayingPitchClass(pitchClass);

      toneSynthesizer.playNote(freqHz, {
        timbre: settings.refTimbre,
        volume: settings.refVolume,
      });

      playingTimeoutRef.current = window.setTimeout(() => {
        setPlayingPitchClass(null);
      }, 1800);
    },
    [clearPlayingIndicator, settings.refTimbre, settings.refVolume]
  );

  const playArpeggio = useCallback(() => {
    clearPlayingIndicator();
    setIsRefLooping(false);
    setPlayingPitchClass(null);

    const freqs = tuning.strings.map((s) => midiToFrequency(s.midi, settings.a4Hz));
    toneSynthesizer.playArpeggio(freqs, {
      timbre: settings.refTimbre,
      volume: settings.refVolume,
      onStringPlay: (idx) => {
        const spec = tuning.strings[idx];
        if (spec) setPlayingStringNumber(spec.stringNumber);
      },
      onComplete: () => {
        setPlayingStringNumber(null);
      },
    });
  }, [clearPlayingIndicator, tuning.strings, settings.a4Hz, settings.refTimbre, settings.refVolume]);

  const handleToggleRefLoop = useCallback(() => {
    const next = !isRefLooping;
    clearPlayingIndicator();
    setIsRefLooping(next);
    if (!next) {
      toneSynthesizer.stopAll();
      setPlayingStringNumber(null);
    }
  }, [isRefLooping, clearPlayingIndicator]);

  // Single source of truth for starting and live-updating continuous reference loop
  useEffect(() => {
    if (!isRefLooping || playingStringNumber === null) return;
    const spec = tuning.strings.find((s) => s.stringNumber === playingStringNumber);
    if (!spec) return;
    toneSynthesizer.startLoop(midiToFrequency(spec.midi, settings.a4Hz), {
      timbre: settings.refTimbre,
      volume: settings.refVolume,
    });
  }, [
    isRefLooping,
    playingStringNumber,
    loopNonce,
    tuning.strings,
    settings.a4Hz,
    settings.refTimbre,
    settings.refVolume,
  ]);

  const handleChangeTuning = useCallback(
    (tuningId: string) => {
      stopReferenceAudio();
      setSettings((prev) => ({ ...prev, tuningId }));
      setTunedStrings(new Set());
      setManualStringNumber(null);
    },
    [stopReferenceAudio]
  );

  const handleHeadstockSelectString = useCallback(
    (spec: GuitarStringSpec) => {
      setManualStringNumber((prev) => (prev === spec.stringNumber ? null : spec.stringNumber));
      playStringReference(spec, false);
    },
    [playStringReference]
  );

  // Sync live metronome engine parameters when running
  useEffect(() => {
    if (isMetronomePlaying) {
      metronomeEngine.updateOptions({
        bpm: settings.metronomeBpm,
        beatsPerMeasure: settings.metronomeBeats,
        timbre: settings.metronomeTimbre,
        volume: settings.metronomeVolume,
        onBeat: (beat) => setActiveBeat(beat),
      });
    }
  }, [
    isMetronomePlaying,
    settings.metronomeBpm,
    settings.metronomeBeats,
    settings.metronomeTimbre,
    settings.metronomeVolume,
  ]);

  const toggleMetronome = useCallback(() => {
    if (isMetronomePlaying) {
      metronomeEngine.stop();
      setIsMetronomePlaying(false);
      setActiveBeat(0);
    } else {
      metronomeEngine.start({
        bpm: settings.metronomeBpm,
        beatsPerMeasure: settings.metronomeBeats,
        timbre: settings.metronomeTimbre,
        volume: settings.metronomeVolume,
        onBeat: (beat) => setActiveBeat(beat),
      });
      setIsMetronomePlaying(true);
    }
  }, [
    isMetronomePlaying,
    settings.metronomeBpm,
    settings.metronomeBeats,
    settings.metronomeTimbre,
    settings.metronomeVolume,
  ]);

  // Keyboard shortcuts: 1-6 pluck reference strings; Space toggles metronome in metronome view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (e.code === 'Space' && activeView === 'metronome') {
        e.preventDefault();
        toggleMetronome();
        return;
      }

      if (['1', '2', '3', '4', '5', '6'].includes(e.key) && activeView !== 'metronome') {
        const num = Number(e.key) as GuitarStringSpec['stringNumber'];
        const spec = tuning.strings.find((s) => s.stringNumber === num);
        if (spec) {
          playStringReference(spec);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, toggleMetronome, tuning.strings, playStringReference]);

  // Cleanup audio engines on unmount
  useEffect(() => {
    return () => {
      toneSynthesizer.stopAll();
      metronomeEngine.stop();
      clearPlayingIndicator();
    };
  }, [clearPlayingIndicator]);

  const manualSpec = useMemo(() => {
    if (isChromatic || manualStringNumber === null) return null;
    return tuning.strings.find((s) => s.stringNumber === manualStringNumber) ?? null;
  }, [isChromatic, manualStringNumber, tuning.strings]);

  const manualTarget = useMemo(() => {
    if (!manualSpec) return null;
    const formatted = formatMidiNote(manualSpec.midi, settings.notation);
    return { name: formatted.name, octave: formatted.octave, full: formatted.full };
  }, [manualSpec, settings.notation]);
  const manualTargetHz = manualSpec ? midiToFrequency(manualSpec.midi, settings.a4Hz) : null;

  const isMicActive = micState === 'active';

  const navItems: { id: ActiveView; label: string }[] = [
    { id: 'tuner', label: 'Afinador' },
    { id: 'chromatic', label: 'Cromático' },
    { id: 'reference', label: 'Referência' },
    { id: 'metronome', label: 'Metrónomo' },
  ];

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-20 bg-[#090B10]/95 backdrop-blur-sm border-b border-[#1F2736]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('tuner')}
            className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
          >
            Corda
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="Modos do afinador"
            className="flex items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar"
          >
            {navItems.map((item) => {
              const isCurrent = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setActiveView(item.id)}
                  className={`relative h-16 inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-amber-300 ${
                    isCurrent ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{item.label}</span>
                  {isCurrent && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-amber-500"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={isMicActive ? stopMic : () => void startMic()}
              disabled={micState === 'requesting'}
              className={`h-10 px-4 inline-flex items-center gap-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isMicActive
                  ? 'bg-[#161C28] text-slate-100 border border-[#2C374C] hover:bg-[#1E2636]'
                  : 'bg-amber-500 text-[#090B10] hover:bg-amber-400'
              }`}
            >
              {isMicActive ? (
                <>
                  <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Pausar Microfone</span>
                  <span className="sm:hidden">Pausar</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {micState === 'requesting' ? 'A ligar...' : 'Ativar Microfone'}
                  </span>
                  <span className="sm:hidden">
                    {micState === 'requesting' ? 'A ligar...' : 'Microfone'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Asymmetric Studio Split Console */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6">
        {/* Microphone Permission / Device Error Banner (clean hairline border, explicit text + icon) */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#11151E] border border-rose-500/40 text-sm text-rose-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveView('reference')}
                className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
              >
                Usar Tons de Referência
              </button>
              <button
                type="button"
                onClick={() => void startMic()}
                className="text-xs font-medium text-slate-200 hover:text-white underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* Left Control & Calibration Column */}
          <ControlSidebar
            tuning={tuning}
            onChangeTuning={handleChangeTuning}
            isChromatic={isChromatic}
            manualStringNumber={manualStringNumber}
            onSelectManualString={setManualStringNumber}
            activeStringNumber={reading.activeStringNumber}
            tunedStrings={tunedStrings}
            onResetTunedProgress={() => setTunedStrings(new Set())}
            playingStringNumber={playingStringNumber}
            onPlayStringReference={(spec) => playStringReference(spec, false)}
            a4Hz={settings.a4Hz}
            onChangeA4Hz={(a4Hz) => setSettings((prev) => ({ ...prev, a4Hz }))}
            notation={settings.notation}
            onChangeNotation={(notation) => setSettings((prev) => ({ ...prev, notation }))}
            noiseGate={settings.noiseGate}
            onChangeNoiseGate={(noiseGate) => setSettings((prev) => ({ ...prev, noiseGate }))}
          />

          {/* Primary Instrument Stage */}
          <section className="flex-1 min-w-0 w-full bg-[#11151E] border border-[#1F2736] rounded-xl p-5 sm:p-7 flex flex-col gap-6">
            {(activeView === 'tuner' || activeView === 'chromatic') && (
              <>
                {/* Quiet Stage Header Metadata (zero pills, typographic separators) */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-200">
                      {isChromatic ? 'Modo Cromático Livre' : `Afinação ${tuning.name}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {isChromatic ? '12 semitons' : tuning.shortLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono tabular-nums text-slate-400">
                    <span>A4 = {settings.a4Hz.toFixed(1)} Hz</span>
                    <span aria-hidden="true">/</span>
                    <span>
                      {isChromatic
                        ? 'Deteção livre'
                        : manualTarget
                          ? `Alvo fixo ${manualTarget.full}`
                          : 'Deteção automática'}
                    </span>
                  </div>
                </div>

                {/* Precision Analog Gauge */}
                <TunerGauge
                  reading={reading}
                  micState={micState}
                  isDetectionPaused={isDetectionPaused}
                  manualTarget={manualTarget}
                  manualTargetHz={manualTargetHz}
                  isChromatic={isChromatic}
                  onStartMic={() => void startMic()}
                />

                {/* Interactive Headstock (Guitar Mode) or 12-Note Strip (Chromatic Mode) */}
                {isChromatic ? (
                  <ChromaticStrip
                    notation={settings.notation}
                    a4Hz={settings.a4Hz}
                    activePitchClass={reading.pitchClass}
                    isInTune={reading.status === 'in_tune'}
                    playingPitchClass={playingPitchClass}
                    onPlayPitchClass={playChromaticReference}
                  />
                ) : (
                  <GuitarHeadstock
                    tuning={tuning}
                    a4Hz={settings.a4Hz}
                    notation={settings.notation}
                    activeStringNumber={reading.activeStringNumber}
                    manualStringNumber={manualStringNumber}
                    tunedStrings={tunedStrings}
                    playingStringNumber={playingStringNumber}
                    onSelectString={handleHeadstockSelectString}
                    onPlayReference={(spec) => playStringReference(spec, false)}
                  />
                )}

                {/* Real-time Oscilloscope & Input Level Strip */}
                <WaveformStrip
                  waveformRef={waveformRef}
                  rmsRef={rmsRef}
                  micState={micState}
                  noiseGate={settings.noiseGate}
                  isInTune={reading.status === 'in_tune'}
                />
              </>
            )}

            {activeView === 'reference' && (
              <ReferenceToneStage
                tuning={tuning}
                a4Hz={settings.a4Hz}
                notation={settings.notation}
                timbre={settings.refTimbre}
                onChangeTimbre={(refTimbre) => setSettings((prev) => ({ ...prev, refTimbre }))}
                volume={settings.refVolume}
                onChangeVolume={(refVolume) => setSettings((prev) => ({ ...prev, refVolume }))}
                isLooping={isRefLooping}
                onToggleLoop={handleToggleRefLoop}
                playingStringNumber={playingStringNumber}
                onPlayString={(spec) => playStringReference(spec)}
                onPlayArpeggio={playArpeggio}
                onStopAll={stopReferenceAudio}
              />
            )}

            {activeView === 'metronome' && (
              <MetronomeStage
                isPlaying={isMetronomePlaying}
                bpm={settings.metronomeBpm}
                beatsPerMeasure={settings.metronomeBeats}
                activeBeat={activeBeat}
                timbre={settings.metronomeTimbre}
                volume={settings.metronomeVolume}
                onTogglePlay={toggleMetronome}
                onChangeBpm={(metronomeBpm) =>
                  setSettings((prev) => ({ ...prev, metronomeBpm }))
                }
                onChangeBeats={(metronomeBeats) =>
                  setSettings((prev) => ({ ...prev, metronomeBeats }))
                }
                onChangeTimbre={(metronomeTimbre) =>
                  setSettings((prev) => ({ ...prev, metronomeTimbre }))
                }
                onChangeVolume={(metronomeVolume) =>
                  setSettings((prev) => ({ ...prev, metronomeVolume }))
                }
              />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
