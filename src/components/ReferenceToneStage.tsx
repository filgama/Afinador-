import { Play, Repeat, Square, Volume2 } from 'lucide-react';
import type { ReferenceTimbre } from '../audio/toneSynthesizer';
import {
  formatMidiNote,
  midiToFrequency,
  type GuitarStringSpec,
  type NotationStyle,
  type TuningPreset,
} from '../data/tunings';

interface ReferenceToneStageProps {
  tuning: TuningPreset;
  a4Hz: number;
  notation: NotationStyle;
  timbre: ReferenceTimbre;
  onChangeTimbre: (next: ReferenceTimbre) => void;
  volume: number;
  onChangeVolume: (next: number) => void;
  isLooping: boolean;
  onToggleLoop: () => void;
  playingStringNumber: GuitarStringSpec['stringNumber'] | null;
  onPlayString: (spec: GuitarStringSpec) => void;
  onPlayArpeggio: () => void;
  onStopAll: () => void;
}

export function ReferenceToneStage({
  tuning,
  a4Hz,
  notation,
  timbre,
  onChangeTimbre,
  volume,
  onChangeVolume,
  isLooping,
  onToggleLoop,
  playingStringNumber,
  onPlayString,
  onPlayArpeggio,
  onStopAll,
}: ReferenceToneStageProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Header & Controls Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2736] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100 tracking-tight">
            Tons de Referência
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Afina de ouvido com síntese acústica exata para {tuning.name} ({tuning.shortLabel}) · A4 ={' '}
            <span className="font-mono tabular-nums text-slate-300">{a4Hz.toFixed(1)} Hz</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPlayArpeggio}
            className="h-10 px-4 inline-flex items-center gap-2 rounded-md bg-amber-500 text-[#090B10] text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Tocar Arpejo (6ª → 1ª)</span>
          </button>

          <button
            type="button"
            onClick={onStopAll}
            disabled={playingStringNumber === null && !isLooping}
            className="h-10 px-3.5 inline-flex items-center gap-2 rounded-md bg-[#090B10] border border-[#1F2736] text-xs font-medium text-slate-300 hover:border-[#2C374C] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Parar</span>
          </button>
        </div>
      </div>

      {/* Pluckable 6-String Reference Deck */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {tuning.strings.map((spec) => {
          const note = formatMidiNote(spec.midi, notation);
          const freq = midiToFrequency(spec.midi, a4Hz);
          const isPlaying = playingStringNumber === spec.stringNumber;

          // Visual thickness gauge representing real string gauge (6th thickest, 1st thinnest)
          const gaugeHeightPx = 1 + (spec.stringNumber - 1) * 0.65;

          return (
            <button
              key={spec.stringNumber}
              type="button"
              onClick={() => onPlayString(spec)}
              className={`group relative flex flex-col justify-between p-4 rounded-lg border text-left transition-colors min-h-[136px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isPlaying
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-[#1F2736] bg-[#0D1119] hover:border-[#2C374C] hover:bg-[#131926]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono tabular-nums text-xs text-slate-400">
                  {spec.stringNumber}ª corda
                </span>
                <Volume2
                  className={`w-4 h-4 transition-colors ${
                    isPlaying
                      ? 'text-amber-400'
                      : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div className="my-3 flex items-baseline gap-1">
                <span
                  className={`font-display text-3xl font-bold tracking-tight ${
                    isPlaying ? 'text-amber-300' : 'text-slate-100'
                  }`}
                >
                  {note.name}
                </span>
                <span className="font-mono tabular-nums text-base text-slate-400">
                  {note.octave}
                </span>
              </div>

              <div className="w-full">
                {/* Visual string gauge line */}
                <div className="w-full py-2">
                  <div
                    className={`w-full rounded-full transition-colors ${
                      isPlaying ? 'bg-amber-400' : 'bg-[#2C374C] group-hover:bg-slate-400'
                    }`}
                    style={{ height: `${gaugeHeightPx}px` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
                  <span>{freq.toFixed(2)} Hz</span>
                  <span className="text-[11px] text-slate-500">
                    Tecla {spec.stringNumber}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Sound Character, Loop & Output Volume Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#1F2736] pt-5">
        {/* Timbre Selector */}
        <div>
          <span className="block text-xs font-medium text-slate-400 mb-2">Timbre da referência</span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#090B10] border border-[#1F2736]">
            <button
              type="button"
              onClick={() => onChangeTimbre('plucked')}
              className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                timbre === 'plucked'
                  ? 'bg-[#1A2232] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Corda Dedilhada
            </button>
            <button
              type="button"
              onClick={() => onChangeTimbre('sine')}
              className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                timbre === 'sine'
                  ? 'bg-[#1A2232] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Onda Pura
            </button>
          </div>
        </div>

        {/* Continuous Repeat Loop */}
        <div>
          <span className="block text-xs font-medium text-slate-400 mb-2">
            Repetição automática (mãos livres)
          </span>
          <button
            type="button"
            onClick={onToggleLoop}
            className={`w-full h-11 px-4 inline-flex items-center justify-center gap-2 rounded-md border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              isLooping
                ? 'border-amber-500 bg-amber-500/12 text-amber-300'
                : 'border-[#1F2736] bg-[#090B10] text-slate-300 hover:border-[#2C374C]'
            }`}
          >
            <Repeat className="w-4 h-4" aria-hidden="true" />
            <span>{isLooping ? 'Repetição contínua ativa' : 'Ativar repetição contínua'}</span>
          </button>
        </div>

        {/* Output Volume */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="ref-volume-slider" className="text-xs font-medium text-slate-400">
              Volume de saída
            </label>
            <span className="font-mono tabular-nums text-xs text-slate-300">
              {Math.round(volume * 100)}%
            </span>
          </div>
          <div className="h-11 flex items-center">
            <input
              id="ref-volume-slider"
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
