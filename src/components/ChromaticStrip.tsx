import { Volume2 } from 'lucide-react';
import {
  NOTE_NAMES_LETTER,
  NOTE_NAMES_SOLFEGE,
  midiToFrequency,
  type NotationStyle,
} from '../data/tunings';

interface ChromaticStripProps {
  notation: NotationStyle;
  a4Hz: number;
  activePitchClass: number | null;
  isInTune: boolean;
  playingPitchClass: number | null;
  onPlayPitchClass: (pitchClass: number, freqHz: number) => void;
}

export function ChromaticStrip({
  notation,
  a4Hz,
  activePitchClass,
  isInTune,
  playingPitchClass,
  onPlayPitchClass,
}: ChromaticStripProps) {
  const names = notation === 'solfege' ? NOTE_NAMES_SOLFEGE : NOTE_NAMES_LETTER;

  return (
    <div className="w-full pt-4 border-t border-[#1F2736]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-slate-400">
          Escala Cromática (12 semitons) · Clica numa nota para ouvir referência na oitava 4
        </span>
        <span className="font-mono tabular-nums text-xs text-slate-500">
          A4 = {a4Hz.toFixed(1)} Hz
        </span>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-1.5">
        {names.map((label, pitchClass) => {
          // Octave 4 reference (C4 = 60 .. B4 = 71)
          const midi = 60 + pitchClass;
          const freq = midiToFrequency(midi, a4Hz);
          const isSharpNote = NOTE_NAMES_LETTER[pitchClass].includes('#');
          const isActive = activePitchClass === pitchClass;
          const isPlaying = playingPitchClass === pitchClass;

          return (
            <button
              key={pitchClass}
              type="button"
              onClick={() => onPlayPitchClass(pitchClass, freq)}
              className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isActive && isInTune
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : isActive || isPlaying
                    ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                    : isSharpNote
                      ? 'border-[#1B2230] bg-[#0B0E15] text-slate-400 hover:border-[#2C374C] hover:text-slate-200'
                      : 'border-[#1F2736] bg-[#11151E] text-slate-200 hover:border-[#2C374C]'
              }`}
            >
              <span className="font-display text-sm font-semibold whitespace-nowrap">{label}</span>
              <span className="mt-1 font-mono tabular-nums text-[10px] text-slate-500">
                {freq.toFixed(0)}
              </span>
              {isPlaying && (
                <Volume2 className="w-3 h-3 mt-1 text-amber-400" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
