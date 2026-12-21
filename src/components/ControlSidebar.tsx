import { Check, Minus, Plus, RotateCcw, Volume2 } from 'lucide-react';
import {
  TUNING_PRESETS,
  formatMidiNote,
  midiToFrequency,
  type GuitarStringSpec,
  type NotationStyle,
  type TuningPreset,
} from '../data/tunings';

interface ControlSidebarProps {
  tuning: TuningPreset;
  onChangeTuning: (tuningId: string) => void;
  isChromatic: boolean;
  manualStringNumber: GuitarStringSpec['stringNumber'] | null;
  onSelectManualString: (stringNumber: GuitarStringSpec['stringNumber'] | null) => void;
  activeStringNumber: GuitarStringSpec['stringNumber'] | null;
  tunedStrings: Set<GuitarStringSpec['stringNumber']>;
  onResetTunedProgress: () => void;
  playingStringNumber: GuitarStringSpec['stringNumber'] | null;
  onPlayStringReference: (spec: GuitarStringSpec) => void;
  a4Hz: number;
  onChangeA4Hz: (nextHz: number) => void;
  notation: NotationStyle;
  onChangeNotation: (next: NotationStyle) => void;
  noiseGate: number;
  onChangeNoiseGate: (next: number) => void;
}

export function ControlSidebar({
  tuning,
  onChangeTuning,
  isChromatic,
  manualStringNumber,
  onSelectManualString,
  activeStringNumber,
  tunedStrings,
  onResetTunedProgress,
  playingStringNumber,
  onPlayStringReference,
  a4Hz,
  onChangeA4Hz,
  notation,
  onChangeNotation,
  noiseGate,
  onChangeNoiseGate,
}: ControlSidebarProps) {
  const sensitivityLabel =
    noiseGate <= 0.008
      ? 'Alta (ambiente calmo)'
      : noiseGate <= 0.018
        ? 'Média (estúdio)'
        : 'Baixa (ambiente ruidoso)';

  return (
    <aside className="w-full lg:w-[348px] shrink-0 bg-[#11151E] border border-[#1F2736] rounded-xl p-5 flex flex-col gap-6">
      {/* Section 1: Tuning Preset & Detection Mode */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <label htmlFor="tuning-select" className="text-xs font-medium text-slate-400">
            Afinação
          </label>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            {tuning.shortLabel}
          </span>
        </div>

        <select
          id="tuning-select"
          value={tuning.id}
          onChange={(e) => onChangeTuning(e.target.value)}
          className="w-full h-11 px-3 rounded-md bg-[#090B10] border border-[#1F2736] text-sm font-medium text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
        >
          {TUNING_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id} className="bg-[#090B10] text-slate-100">
              {preset.name} — {preset.shortLabel}
            </option>
          ))}
        </select>

        <p className="mt-2 text-xs text-slate-400 leading-relaxed">{tuning.description}</p>

        {/* Detection Mode (Auto vs Manual) — shown in guitar mode */}
        {!isChromatic && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-400">Deteção de corda</span>
              {manualStringNumber !== null && (
                <button
                  type="button"
                  onClick={() => onSelectManualString(null)}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
                >
                  Voltar a automático
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#090B10] border border-[#1F2736]">
              <button
                type="button"
                onClick={() => onSelectManualString(null)}
                className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  manualStringNumber === null
                    ? 'bg-[#1A2232] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Automática
              </button>
              <button
                type="button"
                onClick={() =>
                  onSelectManualString(manualStringNumber ?? activeStringNumber ?? 6)
                }
                className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  manualStringNumber !== null
                    ? 'bg-[#1A2232] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Manual por corda
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: 6-String List with Individual Frequencies & Reference Tone */}
      <section className="border-t border-[#1F2736] pt-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-medium text-slate-400">Cordas da afinação</h2>
          {tunedStrings.size > 0 && (
            <button
              type="button"
              onClick={onResetTunedProgress}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Limpar</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-[#1A2130] border-y border-[#1F2736]">
          {tuning.strings.map((spec) => {
            const note = formatMidiNote(spec.midi, notation);
            const freq = midiToFrequency(spec.midi, a4Hz);
            const isManual = !isChromatic && manualStringNumber === spec.stringNumber;
            const isDetected = !isChromatic && activeStringNumber === spec.stringNumber;
            const isTuned = tunedStrings.has(spec.stringNumber);
            const isPlaying = playingStringNumber === spec.stringNumber;

            return (
              <div
                key={spec.stringNumber}
                className={`flex items-center justify-between py-2 px-1.5 transition-colors ${
                  isManual
                    ? 'bg-amber-500/8'
                    : isDetected
                      ? 'bg-[#161C28]'
                      : 'hover:bg-[#141925]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onSelectManualString(isManual ? null : spec.stringNumber)
                  }
                  className="flex-1 flex items-center gap-3 text-left min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-1"
                >
                  <span className="font-mono tabular-nums text-xs text-slate-500 w-5">
                    {spec.stringNumber}ª
                  </span>

                  <span
                    className={`font-display text-sm font-semibold w-10 whitespace-nowrap ${
                      isTuned
                        ? 'text-emerald-400'
                        : isManual || isDetected
                          ? 'text-amber-400'
                          : 'text-slate-100'
                    }`}
                  >
                    {note.full}
                  </span>

                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    {freq.toFixed(2)} Hz
                  </span>

                  {isTuned && (
                    <Check
                      className="w-3.5 h-3.5 text-emerald-400 ml-auto mr-1 shrink-0"
                      aria-label="Afinada"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onPlayStringReference(spec)}
                  title={`Tocar tom de referência ${note.full}`}
                  aria-label={`Tocar tom de referência ${note.full}`}
                  className={`h-9 w-9 inline-flex items-center justify-center rounded-md transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isPlaying
                      ? 'text-amber-300 bg-amber-500/15'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#1A2232]'
                  }`}
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Calibration, Notation & Noise Gate */}
      <section className="border-t border-[#1F2736] pt-5 flex flex-col gap-5">
        {/* A4 Calibration */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="a4-slider" className="text-xs font-medium text-slate-400">
              Calibração A4
            </label>
            <div className="flex items-center gap-2">
              {a4Hz !== 440 && (
                <button
                  type="button"
                  onClick={() => onChangeA4Hz(440)}
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300 transition-colors"
                >
                  Repor 440
                </button>
              )}
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-100">
                {a4Hz.toFixed(1)} Hz
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeA4Hz(Math.max(430, Number((a4Hz - 0.5).toFixed(1))))}
              aria-label="Diminuir frequência A4 em 0,5 Hz"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-[#090B10] border border-[#1F2736] text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <input
              id="a4-slider"
              type="range"
              min={430}
              max={450}
              step={0.5}
              value={a4Hz}
              onChange={(e) => onChangeA4Hz(Number(e.target.value))}
              className="studio-slider flex-1"
            />

            <button
              type="button"
              onClick={() => onChangeA4Hz(Math.min(450, Number((a4Hz + 0.5).toFixed(1))))}
              aria-label="Aumentar frequência A4 em 0,5 Hz"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-[#090B10] border border-[#1F2736] text-slate-300 hover:border-[#2C374C] hover:text-white transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Musical Notation Style */}
        <div>
          <span className="block text-xs font-medium text-slate-400 mb-2">
            Notação musical
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#090B10] border border-[#1F2736]">
            <button
              type="button"
              onClick={() => onChangeNotation('letter')}
              className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                notation === 'letter'
                  ? 'bg-[#1A2232] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Cifra · E A D
            </button>
            <button
              type="button"
              onClick={() => onChangeNotation('solfege')}
              className={`h-9 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                notation === 'solfege'
                  ? 'bg-[#1A2232] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Solfejo · Mi Lá Ré
            </button>
          </div>
        </div>

        {/* Noise Gate / Mic Sensitivity */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="noise-gate-slider" className="text-xs font-medium text-slate-400">
              Sensibilidade do microfone
            </label>
            <span className="text-[11px] text-slate-400">{sensitivityLabel}</span>
          </div>
          <input
            id="noise-gate-slider"
            type="range"
            min={0.004}
            max={0.04}
            step={0.002}
            value={noiseGate}
            onChange={(e) => onChangeNoiseGate(Number(e.target.value))}
            className="studio-slider w-full"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
            <span>Mais sensível</span>
            <span>Filtrar ruído</span>
          </div>
        </div>
      </section>
    </aside>
  );
}
