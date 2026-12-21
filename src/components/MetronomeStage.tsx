import { Minus, Play, Plus, Square } from 'lucide-react';
import { useRef } from 'react';
import type { MetronomeTimbre } from '../audio/metronomeEngine';

interface MetronomeStageProps {
  isPlaying: boolean;
  bpm: number;
  beatsPerMeasure: number;
  activeBeat: number;
  timbre: MetronomeTimbre;
  volume: number;
  onTogglePlay: () => void;
  onChangeBpm: (next: number) => void;
  onChangeBeats: (next: number) => void;
  onChangeTimbre: (next: MetronomeTimbre) => void;
  onChangeVolume: (next: number) => void;
}

const TIME_SIGNATURES = [
  { beats: 2, label: '2/4' },
  { beats: 3, label: '3/4' },
  { beats: 4, label: '4/4' },
  { beats: 6, label: '6/8' },
] as const;

const TIMBRES: { id: MetronomeTimbre; label: string }[] = [
  { id: 'wood', label: 'Baqueta' },
  { id: 'click', label: 'Mecânico' },
  { id: 'digital', label: 'Digital' },
];

function getTempoMarking(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 104) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 184) return 'Vivace';
  return 'Presto';
}

export function MetronomeStage({
  isPlaying,
  bpm,
  beatsPerMeasure,
  activeBeat,
  timbre,
  volume,
  onTogglePlay,
  onChangeBpm,
  onChangeBeats,
  onChangeTimbre,
  onChangeVolume,
}: MetronomeStageProps) {
  const tapTimesRef = useRef<number[]>([]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    if (recent.length > 5) recent.shift();
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      let sumIntervals = 0;
      for (let i = 1; i < recent.length; i++) {
        sumIntervals += recent[i] - recent[i - 1];
      }
      const avgMs = sumIntervals / (recent.length - 1);
      const estimatedBpm = Math.round(60000 / avgMs);
      onChangeBpm(Math.max(40, Math.min(220, estimatedBpm)));
    }
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2736] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100 tracking-tight">
            Metrónomo de Estúdio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Temporizador de alta precisão Web Audio · Usa a barra de espaço para iniciar ou parar
          </p>
        </div>

        <button
          type="button"
          onClick={handleTapTempo}
          className="h-10 px-4 rounded-md bg-[#090B10] border border-[#1F2736] text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          Tap Tempo
        </button>
      </div>

      {/* Central BPM Readout & Beat Indicator */}
      <div className="flex flex-col items-center py-4">
        <span className="text-xs font-medium text-slate-400 tracking-wide">
          {getTempoMarking(bpm)}
        </span>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono tabular-nums text-7xl font-bold text-slate-100 leading-none">
            {bpm}
          </span>
          <span className="font-mono text-sm text-slate-500">BPM</span>
        </div>

        {/* Visual Beat Steps */}
        <div
          className="mt-7 flex items-center justify-center gap-3 w-full max-w-md"
          aria-label={`Compasso de ${beatsPerMeasure} tempos`}
        >
          {Array.from({ length: beatsPerMeasure }, (_, idx) => {
            const isCurrent = isPlaying && activeBeat === idx;
            const isAccent = idx === 0;
            return (
              <div
                key={idx}
                className={`flex-1 h-12 rounded-md border flex flex-col items-center justify-center transition-all duration-100 ${
                  isCurrent
                    ? isAccent
                      ? 'border-amber-400 bg-amber-500 text-[#090B10] scale-[1.03]'
                      : 'border-slate-300 bg-slate-200 text-[#090B10] scale-[1.02]'
                    : isAccent
                      ? 'border-[#2C374C] bg-[#0D1119] text-amber-400'
                      : 'border-[#1F2736] bg-[#090B10] text-slate-500'
                }`}
              >
                <span className="font-mono tabular-nums text-sm font-semibold">{idx + 1}</span>
              </div>
            );
          })}
        </div>

        {/* Fine BPM Steppers + Slider */}
        <div className="mt-7 w-full max-w-lg flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChangeBpm(Math.max(40, bpm - 5))}
            className="h-10 px-2.5 rounded-md bg-[#090B10] border border-[#1F2736] font-mono tabular-nums text-xs text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => onChangeBpm(Math.max(40, bpm - 1))}
            aria-label="Diminuir 1 BPM"
            className="h-10 w-10 inline-flex items-center justify-center rounded-md bg-[#090B10] border border-[#1F2736] text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>

          <input
            type="range"
            min={40}
            max={220}
            step={1}
            value={bpm}
            onChange={(e) => onChangeBpm(Number(e.target.value))}
            aria-label="Ajustar BPM"
            className="studio-slider flex-1"
          />

          <button
            type="button"
            onClick={() => onChangeBpm(Math.min(220, bpm + 1))}
            aria-label="Aumentar 1 BPM"
            className="h-10 w-10 inline-flex items-center justify-center rounded-md bg-[#090B10] border border-[#1F2736] text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChangeBpm(Math.min(220, bpm + 5))}
            className="h-10 px-2.5 rounded-md bg-[#090B10] border border-[#1F2736] font-mono tabular-nums text-xs text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
          >
            +5
          </button>
        </div>

        {/* Primary Play/Stop Action */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={`mt-7 h-12 px-8 inline-flex items-center gap-2.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isPlaying
              ? 'bg-[#1A2232] text-slate-100 border border-[#2C374C] hover:bg-[#222C40]'
              : 'bg-amber-500 text-[#090B10] hover:bg-amber-400'
          }`}
        >
          {isPlaying ? (
            <>
              <Square className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Parar Metrónomo</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Iniciar Metrónomo</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom Configuration Row: Time Signature, Timbre, Volume */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#1F2736] pt-5">
        <div>
          <span className="block text-xs font-medium text-slate-400 mb-2">Compasso</span>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[#090B10] border border-[#1F2736]">
            {TIME_SIGNATURES.map((sig) => (
              <button
                key={sig.label}
                type="button"
                onClick={() => onChangeBeats(sig.beats)}
                className={`h-9 rounded font-mono tabular-nums text-xs font-medium transition-colors ${
                  beatsPerMeasure === sig.beats
                    ? 'bg-[#1A2232] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sig.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-400 mb-2">Som do pulso</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#090B10] border border-[#1F2736]">
            {TIMBRES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTimbre(t.id)}
                className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  timbre === t.id
                    ? 'bg-[#1A2232] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="metronome-volume" className="text-xs font-medium text-slate-400">
              Volume
            </label>
            <span className="font-mono tabular-nums text-xs text-slate-300">
              {Math.round(volume * 100)}%
            </span>
          </div>
          <div className="h-11 flex items-center">
            <input
              id="metronome-volume"
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
