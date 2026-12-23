import { ArrowDown, ArrowUp, Check, Mic } from 'lucide-react';
import type { LivePitchReading, MicState } from '../hooks/useGuitarTuner';

export interface ManualTargetNote {
  name: string;
  octave: number;
  full: string;
}

interface TunerGaugeProps {
  reading: LivePitchReading;
  micState: MicState;
  isDetectionPaused: boolean;
  manualTarget: ManualTargetNote | null;
  manualTargetHz: number | null;
  isChromatic: boolean;
  onStartMic: () => void;
}

const MAJOR_TICKS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
const LABELED_TICKS = new Set([-50, -20, 0, 20, 50]);
const ALL_TICKS = Array.from({ length: 21 }, (_, idx) => -50 + idx * 5);

/** Converts cents (-50..+50) into gauge angle in degrees (-62..+62) from vertical north. */
function centsToAngleDeg(cents: number): number {
  const clamped = Math.max(-50, Math.min(50, cents));
  return (clamped / 50) * 62;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDegFromNorth: number) {
  const rad = ((angleDegFromNorth - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngleDeg);
  const end = polarToCartesian(cx, cy, radius, startAngleDeg);
  const largeArcFlag = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function TunerGauge({
  reading,
  micState,
  isDetectionPaused,
  manualTarget,
  manualTargetHz,
  isChromatic,
  onStartMic,
}: TunerGaugeProps) {
  const cx = 260;
  const cy = 250;
  const outerR = 204;

  const isListening = micState === 'active';
  const hasSignal = isListening && reading.status !== 'idle' && reading.measuredHz !== null;
  const absCents = Math.abs(reading.cents);
  const isInTune = hasSignal && reading.status === 'in_tune';
  const isSeverelyOff = hasSignal && absCents > 20;

  const needleAngle = centsToAngleDeg(reading.smoothedCents);

  // Semantic accent color — always paired with explicit text & icon below
  const accentColor = !hasSignal
    ? '#64748B'
    : isInTune
      ? '#10B981'
      : isSeverelyOff
        ? '#F43F5E'
        : '#F59E0B';

  const displayedNote = hasSignal ? reading.noteName : (manualTarget?.name ?? '—');
  const displayedOctave = hasSignal ? reading.octave : (manualTarget?.octave ?? null);
  const displayedTargetHz = hasSignal ? reading.targetHz : manualTargetHz;

  const formattedCents = hasSignal
    ? `${reading.cents >= 0 ? '+' : ''}${reading.cents.toFixed(1)} ¢`
    : '0.0 ¢';

  return (
    <div className="flex flex-col items-center justify-between">
      {/* Analog Semicircular Arc Instrument */}
      <div className="relative w-full max-w-[540px]">
        <svg
          viewBox="0 0 520 278"
          className="w-full h-auto select-none overflow-visible"
          role="img"
          aria-label="Mostrador analógico de afinação de -50 a +50 cents"
        >
          {/* Outer subtle track arc */}
          <path
            d={describeArc(cx, cy, outerR, -62, 62)}
            fill="none"
            stroke="#1F2736"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Calibrated ±3 cents sweet-spot arc */}
          <path
            d={describeArc(cx, cy, outerR, centsToAngleDeg(-3.5), centsToAngleDeg(3.5))}
            fill="none"
            stroke={isInTune ? '#10B981' : '#263834'}
            strokeWidth={isInTune ? '5' : '4'}
            strokeLinecap="round"
          />

          {/* Dynamic deflection progress arc from 0 to current smoothedCents */}
          {hasSignal && Math.abs(reading.smoothedCents) > 0.6 && (
            <path
              d={
                needleAngle >= 0
                  ? describeArc(cx, cy, outerR - 14, 0, needleAngle)
                  : describeArc(cx, cy, outerR - 14, needleAngle, 0)
              }
              fill="none"
              stroke={accentColor}
              strokeWidth="3"
              strokeOpacity="0.65"
              strokeLinecap="round"
            />
          )}

          {/* Graduated radial ticks (-50 to +50 every 5 cents) */}
          {ALL_TICKS.map((tick) => {
            const isMajor = MAJOR_TICKS.includes(tick);
            const isCenter = tick === 0;
            const angle = centsToAngleDeg(tick);
            const innerTickR = isCenter ? outerR - 26 : isMajor ? outerR - 18 : outerR - 10;
            const p1 = polarToCartesian(cx, cy, outerR, angle);
            const p2 = polarToCartesian(cx, cy, innerTickR, angle);

            const tickColor = isCenter
              ? isInTune
                ? '#10B981'
                : '#E2E8F0'
              : isMajor
                ? '#64748B'
                : '#2C374C';

            return (
              <g key={tick}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={tickColor}
                  strokeWidth={isCenter ? '2.5' : isMajor ? '1.5' : '1'}
                  strokeLinecap="round"
                />
                {LABELED_TICKS.has(tick) && (
                  <text
                    x={polarToCartesian(cx, cy, outerR + 18, angle).x}
                    y={polarToCartesian(cx, cy, outerR + 18, angle).y + 4}
                    textAnchor="middle"
                    fill={tick === 0 ? (isInTune ? '#10B981' : '#E2E8F0') : '#64748B'}
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={tick === 0 ? '600' : '400'}
                  >
                    {tick > 0 ? `+${tick}` : tick}
                  </text>
                )}
              </g>
            );
          })}

          {/* Flat (♭) and Sharp (♯) directional markers */}
          <text
            x="48"
            y="196"
            fill={hasSignal && reading.status === 'flat' ? accentColor : '#475569'}
            fontSize="16"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
          >
            ♭
          </text>
          <text
            x="462"
            y="196"
            fill={hasSignal && reading.status === 'sharp' ? accentColor : '#475569'}
            fontSize="16"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
          >
            ♯
          </text>

          {/* Center Calibration Diamond above 0 */}
          <polygon
            points={`${cx},${cy - outerR - 30} ${cx - 5},${cy - outerR - 38} ${cx + 5},${cy - outerR - 38}`}
            fill={isInTune ? '#10B981' : '#334155'}
          />

          {/* Precision Machined Needle */}
          <g
            style={{
              transformOrigin: `${cx}px ${cy}px`,
              transform: `rotate(${needleAngle}deg)`,
            }}
          >
            <line
              x1={cx}
              y1={cy - 18}
              x2={cx}
              y2={cy - outerR + 14}
              stroke={accentColor}
              strokeWidth={hasSignal ? '2.5' : '1.75'}
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy - outerR + 14} r="3" fill={accentColor} />
          </g>

          {/* Needle Pivot Hub */}
          <circle cx={cx} cy={cy} r="10" fill="#11151E" stroke="#2C374C" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r="4" fill={accentColor} />

          {/* In-tune stability ring around pivot */}
          {isInTune && reading.inTuneProgress > 0 && (
            <circle
              cx={cx}
              cy={cy}
              r="14"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              strokeDasharray={`${reading.inTuneProgress * 88} 88`}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          )}
        </svg>

        {/* Central Note & Telemetry Readout nested cleanly under the arc */}
        <div className="-mt-16 flex flex-col items-center text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span
              className="font-display text-6xl sm:text-7xl font-bold tracking-tight leading-none transition-colors duration-150"
              style={{
                color: !hasSignal ? '#64748B' : isInTune ? '#10B981' : '#F8FAFC',
              }}
            >
              {displayedNote}
            </span>
            {displayedOctave !== null && (
              <span className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-slate-400">
                {displayedOctave}
              </span>
            )}
          </div>

          {/* Explicit text + icon status guidance (never hue-only) */}
          <div className="mt-3 min-h-[28px] flex items-center justify-center">
            {!isListening ? (
              <button
                type="button"
                onClick={onStartMic}
                className="inline-flex items-center gap-2 text-sm font-medium text-amber-400 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-2 py-1"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>Ativa o microfone para afinar em tempo real</span>
              </button>
            ) : isDetectionPaused ? (
              <span className="text-sm text-slate-400">
                Em pausa enquanto toca o som de referência
              </span>
            ) : !hasSignal ? (
              <span className="text-sm text-slate-400">
                {isChromatic
                  ? 'Toca qualquer nota para detetar a afinação'
                  : manualTarget
                    ? `Toca a corda selecionada (${manualTarget.full})`
                    : 'Toca uma corda da guitarra'}
              </span>
            ) : isInTune ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400">
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Afinada</span>
              </span>
            ) : reading.status === 'flat' ? (
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                  isSeverelyOff ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
                <span>{isSeverelyOff ? 'Muito baixa · Apertar corda' : 'Baixa · Apertar ligeiramente'}</span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                  isSeverelyOff ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
                <span>{isSeverelyOff ? 'Muito alta · Desapertar corda' : 'Alta · Desapertar ligeiramente'}</span>
              </span>
            )}
          </div>

          {/* Precision Acoustic Metrics Row (Unboxed, Tabular Numerals, Clean Hairline Separators) */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#1F2736] pt-4 text-xs">
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-400">Desvio</span>
              <span
                className="font-mono tabular-nums text-sm font-semibold"
                style={{ color: hasSignal ? accentColor : '#64748B' }}
              >
                {formattedCents}
              </span>
            </div>

            <span className="text-[#2C374C]" aria-hidden="true">
              /
            </span>

            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-400">Medida</span>
              <span className="font-mono tabular-nums text-sm font-medium text-slate-200">
                {hasSignal && reading.measuredHz ? `${reading.measuredHz.toFixed(2)}` : '0.00'}
              </span>
              <span className="font-mono text-[11px] text-slate-500">Hz</span>
            </div>

            <span className="text-[#2C374C]" aria-hidden="true">
              /
            </span>

            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-400">Alvo</span>
              <span className="font-mono tabular-nums text-sm font-medium text-slate-300">
                {displayedTargetHz ? `${displayedTargetHz.toFixed(2)}` : '—'}
              </span>
              {displayedTargetHz && <span className="font-mono text-[11px] text-slate-500">Hz</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
