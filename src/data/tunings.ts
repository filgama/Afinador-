export type NotationStyle = 'letter' | 'solfege';

export interface GuitarStringSpec {
  /** Guitar string number: 6 (thickest / lowest) down to 1 (thinnest / highest) */
  stringNumber: 6 | 5 | 4 | 3 | 2 | 1;
  /** Standard MIDI note number (e.g., E2 = 40, A2 = 45, D3 = 50, G3 = 55, B3 = 59, E4 = 64) */
  midi: number;
}

export interface TuningPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  strings: GuitarStringSpec[];
}

export const NOTE_NAMES_LETTER = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const NOTE_NAMES_SOLFEGE = [
  'Dó',
  'Dó#',
  'Ré',
  'Ré#',
  'Mi',
  'Fá',
  'Fá#',
  'Sol',
  'Sol#',
  'Lá',
  'Lá#',
  'Si',
] as const;

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'standard',
    name: 'Padrão',
    shortLabel: 'E A D G B E',
    description: 'Afinação clássica universal para guitarra acústica e elétrica',
    strings: [
      { stringNumber: 6, midi: 40 }, // E2
      { stringNumber: 5, midi: 45 }, // A2
      { stringNumber: 4, midi: 50 }, // D3
      { stringNumber: 3, midi: 55 }, // G3
      { stringNumber: 2, midi: 59 }, // B3
      { stringNumber: 1, midi: 64 }, // E4
    ],
  },
  {
    id: 'drop-d',
    name: 'Drop D',
    shortLabel: 'D A D G B E',
    description: 'Sexta corda um tom abaixo — ideal para rock, folk e fingerstyle',
    strings: [
      { stringNumber: 6, midi: 38 }, // D2
      { stringNumber: 5, midi: 45 }, // A2
      { stringNumber: 4, midi: 50 }, // D3
      { stringNumber: 3, midi: 55 }, // G3
      { stringNumber: 2, midi: 59 }, // B3
      { stringNumber: 1, midi: 64 }, // E4
    ],
  },
  {
    id: 'half-step-down',
    name: 'Meio Tom Abaixo',
    shortLabel: 'Eb Ab Db Gb Bb Eb',
    description: 'Todas as cordas meio tom abaixo — menor tensão e timbre mais encorpado',
    strings: [
      { stringNumber: 6, midi: 39 }, // D#2 / Eb2
      { stringNumber: 5, midi: 44 }, // G#2 / Ab2
      { stringNumber: 4, midi: 49 }, // C#3 / Db3
      { stringNumber: 3, midi: 54 }, // F#3 / Gb3
      { stringNumber: 2, midi: 58 }, // A#3 / Bb3
      { stringNumber: 1, midi: 63 }, // D#4 / Eb4
    ],
  },
  {
    id: 'open-g',
    name: 'Open G',
    shortLabel: 'D G D G B D',
    description: 'Acorde de Sol Maior em cordas soltas — muito usada em blues e slide',
    strings: [
      { stringNumber: 6, midi: 38 }, // D2
      { stringNumber: 5, midi: 43 }, // G2
      { stringNumber: 4, midi: 50 }, // D3
      { stringNumber: 3, midi: 55 }, // G3
      { stringNumber: 2, midi: 59 }, // B3
      { stringNumber: 1, midi: 62 }, // D4
    ],
  },
  {
    id: 'open-d',
    name: 'Open D',
    shortLabel: 'D A D F# A D',
    description: 'Acorde de Ré Maior em cordas soltas — ressonância aberta e rica',
    strings: [
      { stringNumber: 6, midi: 38 }, // D2
      { stringNumber: 5, midi: 45 }, // A2
      { stringNumber: 4, midi: 50 }, // D3
      { stringNumber: 3, midi: 54 }, // F#3
      { stringNumber: 2, midi: 57 }, // A3
      { stringNumber: 1, midi: 62 }, // D4
    ],
  },
  {
    id: 'dadgad',
    name: 'DADGAD',
    shortLabel: 'D A D G A D',
    description: 'Afinação modal celta e fingerstyle contemporâneo',
    strings: [
      { stringNumber: 6, midi: 38 }, // D2
      { stringNumber: 5, midi: 45 }, // A2
      { stringNumber: 4, midi: 50 }, // D3
      { stringNumber: 3, midi: 55 }, // G3
      { stringNumber: 2, midi: 57 }, // A3
      { stringNumber: 1, midi: 62 }, // D4
    ],
  },
];

/** Converts a MIDI note number to exact frequency in Hz for a given A4 calibration. */
export function midiToFrequency(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

/** Converts a measured frequency in Hz to a continuous MIDI note number. */
export function frequencyToMidiFloat(freq: number, a4Hz = 440): number {
  return 69 + 12 * Math.log2(freq / a4Hz);
}

/** Computes signed deviation in cents between a measured frequency and a target frequency. */
export function getCentsDeviation(measuredHz: number, targetHz: number): number {
  if (measuredHz <= 0 || targetHz <= 0) return 0;
  return 1200 * Math.log2(measuredHz / targetHz);
}

/** Formats MIDI note into pitch class name and octave number. */
export function formatMidiNote(
  midi: number,
  notation: NotationStyle = 'letter'
): { name: string; octave: number; full: string; pitchClass: number } {
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const name =
    notation === 'solfege'
      ? NOTE_NAMES_SOLFEGE[pitchClass]
      : NOTE_NAMES_LETTER[pitchClass];
  return { name, octave, full: `${name}${octave}`, pitchClass };
}

/** Finds the closest string in a tuning preset to a measured frequency (in logarithmic/semitone distance). */
export function findClosestString(
  measuredHz: number,
  tuning: TuningPreset,
  a4Hz: number
): { stringSpec: GuitarStringSpec; targetHz: number; cents: number } {
  let best = tuning.strings[0];
  let bestTargetHz = midiToFrequency(best.midi, a4Hz);
  let bestAbsCents = Infinity;
  let bestCents = 0;

  for (const s of tuning.strings) {
    const targetHz = midiToFrequency(s.midi, a4Hz);
    const cents = getCentsDeviation(measuredHz, targetHz);
    const absCents = Math.abs(cents);
    if (absCents < bestAbsCents) {
      bestAbsCents = absCents;
      best = s;
      bestTargetHz = targetHz;
      bestCents = cents;
    }
  }

  return { stringSpec: best, targetHz: bestTargetHz, cents: bestCents };
}
