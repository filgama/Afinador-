import { Check, Volume2 } from 'lucide-react';
import {
  formatMidiNote,
  midiToFrequency,
  type GuitarStringSpec,
  type NotationStyle,
  type TuningPreset,
} from '../data/tunings';

interface GuitarHeadstockProps {
  tuning: TuningPreset;
  a4Hz: number;
  notation: NotationStyle;
  activeStringNumber: GuitarStringSpec['stringNumber'] | null;
  manualStringNumber: GuitarStringSpec['stringNumber'] | null;
  tunedStrings: Set<GuitarStringSpec['stringNumber']>;
  playingStringNumber: GuitarStringSpec['stringNumber'] | null;
  onSelectString: (spec: GuitarStringSpec) => void;
  onPlayReference: (spec: GuitarStringSpec) => void;
}

export function GuitarHeadstock({
  tuning,
  a4Hz,
  notation,
  activeStringNumber,
  manualStringNumber,
  tunedStrings,
  playingStringNumber,
  onSelectString,
  onPlayReference,
}: GuitarHeadstockProps) {
  // Left side pegs (top-to-bottom): 4th (D), 5th (A), 6th (E)
  // Right side pegs (top-to-bottom): 3rd (G), 2nd (B), 1st (e)
  const stringByNum = new Map(tuning.strings.map((s) => [s.stringNumber, s]));
  const leftStrings = ([4, 5, 6] as const)
    .map((num) => stringByNum.get(num))
    .filter((s): s is GuitarStringSpec => Boolean(s));
  const rightStrings = ([3, 2, 1] as const)
    .map((num) => stringByNum.get(num))
    .filter((s): s is GuitarStringSpec => Boolean(s));

  // String x positions at the nut (bottom) and peg post coordinates
  const stringPaths: Record<
    GuitarStringSpec['stringNumber'],
    { nutX: number; postX: number; postY: number; thickness: number }
  > = {
    6: { nutX: 112, postX: 102, postY: 162, thickness: 2.6 },
    5: { nutX: 123, postX: 104, postY: 112, thickness: 2.2 },
    4: { nutX: 134, postX: 108, postY: 62, thickness: 1.9 },
    3: { nutX: 146, postX: 172, postY: 62, thickness: 1.6 },
    2: { nutX: 157, postX: 176, postY: 112, thickness: 1.3 },
    1: { nutX: 168, postX: 178, postY: 162, thickness: 1.05 },
  };

  const renderPegRow = (spec: GuitarStringSpec, side: 'left' | 'right') => {
    const note = formatMidiNote(spec.midi, notation);
    const freq = midiToFrequency(spec.midi, a4Hz);
    const isDetected = activeStringNumber === spec.stringNumber;
    const isManual = manualStringNumber === spec.stringNumber;
    const isTuned = tunedStrings.has(spec.stringNumber);
    const isPlaying = playingStringNumber === spec.stringNumber;
    const isHighlighted = isDetected || isManual || isPlaying;

    return (
      <div
        key={spec.stringNumber}
        className={`flex items-center gap-2 ${side === 'left' ? 'justify-end' : 'justify-start'}`}
      >
        {side === 'left' && (
          <button
            type="button"
            onClick={() => onPlayReference(spec)}
            title={`Ouvir referência da ${spec.stringNumber}ª corda (${note.full})`}
            aria-label={`Ouvir referência da ${spec.stringNumber}ª corda (${note.full})`}
            className={`h-9 w-9 inline-flex items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              isPlaying
                ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                : 'border-[#1F2736] bg-[#090B10] text-slate-400 hover:border-[#2C374C] hover:text-slate-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectString(spec)}
          className={`group flex items-center justify-between gap-3 min-w-[116px] h-11 px-3 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isTuned && !isManual
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
              : isHighlighted
                ? 'border-amber-500 bg-amber-500/12 text-slate-100'
                : 'border-[#1F2736] bg-[#0D1119] text-slate-300 hover:border-[#2C374C] hover:bg-[#141A26]'
          }`}
        >
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-display text-base font-semibold">{note.name}</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">{note.octave}</span>
          </div>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {isTuned ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-label="Corda afinada" />
            ) : (
              <span className="font-mono tabular-nums text-[11px] text-slate-500 group-hover:text-slate-400">
                {freq.toFixed(0)}Hz
              </span>
            )}
            <span className="font-mono tabular-nums text-[10px] text-slate-500">
              {spec.stringNumber}ª
            </span>
          </div>
        </button>

        {side === 'right' && (
          <button
            type="button"
            onClick={() => onPlayReference(spec)}
            title={`Ouvir referência da ${spec.stringNumber}ª corda (${note.full})`}
            aria-label={`Ouvir referência da ${spec.stringNumber}ª corda (${note.full})`}
            className={`h-9 w-9 inline-flex items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              isPlaying
                ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                : 'border-[#1F2736] bg-[#090B10] text-slate-400 hover:border-[#2C374C] hover:text-slate-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="w-full pt-4 border-t border-[#1F2736]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-slate-400">
          Cabeçote Interativo · Clica numa cravelha para fixar ou no altifalante para ouvir
        </span>
        <span className="font-mono tabular-nums text-xs text-slate-400">
          {tunedStrings.size}/6 afinadas
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px_1fr] items-center gap-4">
        {/* Left 3 Tuning Pegs (4, 5, 6) */}
        <div className="flex flex-col gap-3.5 order-2 sm:order-1">
          {leftStrings.map((s) => renderPegRow(s, 'left'))}
        </div>

        {/* Center Architectural 3+3 Guitar Headstock SVG */}
        <div className="flex justify-center order-1 sm:order-2">
          <svg
            viewBox="0 0 280 232"
            className="w-[210px] h-auto select-none"
            role="img"
            aria-label="Esquema do cabeçote de guitarra de 6 cordas"
          >
            {/* Headstock body silhouette */}
            <path
              d="M 104 228 L 100 198 L 76 176 L 80 34 C 81 22 92 14 140 14 C 188 14 199 22 200 34 L 204 176 L 180 198 L 176 228 Z"
              fill="#0D1119"
              stroke="#242E42"
              strokeWidth="1.5"
            />

            {/* Subtle center truss-rod cover detail */}
            <path
              d="M 140 162 L 131 194 L 149 194 Z"
              fill="#11151E"
              stroke="#1F2736"
              strokeWidth="1"
            />

            {/* Guitar Nut bar */}
            <rect x="103" y="198" width="74" height="7" rx="1.5" fill="#2C374C" />

            {/* Fretboard hint below nut */}
            <rect x="104" y="205" width="72" height="24" fill="#0B0E15" />

            {/* Horizontal tuning key stems */}
            {([6, 5, 4] as const).map((num) => {
              const p = stringPaths[num];
              const isActive =
                activeStringNumber === num ||
                manualStringNumber === num ||
                playingStringNumber === num;
              const isTuned = tunedStrings.has(num);
              return (
                <g key={`stem-l-${num}`}>
                  <line
                    x1="60"
                    y1={p.postY}
                    x2={p.postX}
                    y2={p.postY}
                    stroke={isTuned ? '#10B981' : isActive ? '#F59E0B' : '#2C374C'}
                    strokeWidth="2.5"
                  />
                  <rect
                    x="44"
                    y={p.postY - 9}
                    width="18"
                    height="18"
                    rx="3"
                    fill="#11151E"
                    stroke={isTuned ? '#10B981' : isActive ? '#F59E0B' : '#334155'}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}

            {([3, 2, 1] as const).map((num) => {
              const p = stringPaths[num];
              const isActive =
                activeStringNumber === num ||
                manualStringNumber === num ||
                playingStringNumber === num;
              const isTuned = tunedStrings.has(num);
              return (
                <g key={`stem-r-${num}`}>
                  <line
                    x1={p.postX}
                    y1={p.postY}
                    x2="220"
                    y2={p.postY}
                    stroke={isTuned ? '#10B981' : isActive ? '#F59E0B' : '#2C374C'}
                    strokeWidth="2.5"
                  />
                  <rect
                    x="218"
                    y={p.postY - 9}
                    width="18"
                    height="18"
                    rx="3"
                    fill="#11151E"
                    stroke={isTuned ? '#10B981' : isActive ? '#F59E0B' : '#334155'}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}

            {/* 6 Strings running from bottom fretboard over nut to each peg post */}
            {tuning.strings.map((spec) => {
              const p = stringPaths[spec.stringNumber];
              const isDetected = activeStringNumber === spec.stringNumber;
              const isManual = manualStringNumber === spec.stringNumber;
              const isPlaying = playingStringNumber === spec.stringNumber;
              const isTuned = tunedStrings.has(spec.stringNumber);
              const isActive = isDetected || isManual || isPlaying;

              const strokeColor = isActive
                ? '#F59E0B'
                : isTuned
                  ? '#10B981'
                  : '#475569';

              return (
                <g
                  key={spec.stringNumber}
                  onClick={() => onSelectString(spec)}
                  className="cursor-pointer"
                >
                  {/* String path */}
                  <polyline
                    points={`${p.nutX},229 ${p.nutX},201 ${p.postX},${p.postY}`}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isActive ? p.thickness + 0.8 : p.thickness}
                    strokeOpacity={isActive ? 1 : 0.72}
                  />
                  {/* Tuning post cap */}
                  <circle
                    cx={p.postX}
                    cy={p.postY}
                    r="8"
                    fill="#090B10"
                    stroke={strokeColor}
                    strokeWidth={isActive ? '2' : '1.4'}
                  />
                  <circle
                    cx={p.postX}
                    cy={p.postY}
                    r="2.5"
                    fill={strokeColor}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right 3 Tuning Pegs (3, 2, 1) */}
        <div className="flex flex-col gap-3.5 order-3">
          {rightStrings.map((s) => renderPegRow(s, 'right'))}
        </div>
      </div>
    </div>
  );
}
