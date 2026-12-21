import { useEffect, useRef, type MutableRefObject } from 'react';
import type { MicState } from '../hooks/useGuitarTuner';

interface WaveformStripProps {
  waveformRef: MutableRefObject<Float32Array>;
  rmsRef: MutableRefObject<number>;
  micState: MicState;
  noiseGate: number;
  isInTune: boolean;
}

export function WaveformStrip({
  waveformRef,
  rmsRef,
  micState,
  noiseGate,
  isInTune,
}: WaveformStripProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterFillRef = useRef<HTMLDivElement | null>(null);

  const paramsRef = useRef({ noiseGate, isInTune });
  paramsRef.current = { noiseGate, isInTune };

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Center zero-crossing reference line
      ctx.strokeStyle = '#1F2736';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const active = micState === 'active';
      const rms = rmsRef.current;

      // Update RMS meter width smoothly via direct style transform (no React re-render overhead)
      if (meterFillRef.current) {
        const normalizedLevel = active ? Math.min(1, rms / 0.14) : 0;
        meterFillRef.current.style.transform = `scaleX(${normalizedLevel.toFixed(3)})`;
      }

      if (!active) return;

      const data = waveformRef.current;
      const { noiseGate: gate, isInTune: tuned } = paramsRef.current;

      if (data.length > 0) {
        const aboveGate = rms >= gate;
        ctx.strokeStyle = !aboveGate ? '#334155' : tuned ? '#10B981' : '#F59E0B';
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();

        // Find rising zero-crossing near start to stabilize oscilloscope trace visually
        let triggerIdx = 0;
        for (let i = 1; i < Math.min(512, data.length - 1); i++) {
          if (data[i - 1] < 0 && data[i] >= 0) {
            triggerIdx = i;
            break;
          }
        }

        const samplesToDraw = Math.min(720, data.length - triggerIdx);
        const stepX = w / Math.max(1, samplesToDraw - 1);
        const ampScale = h * 1.45;

        for (let i = 0; i < samplesToDraw; i++) {
          const sample = Math.max(-0.5, Math.min(0.5, data[triggerIdx + i]));
          const x = i * stepX;
          const y = h / 2 - sample * ampScale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };

    if (micState !== 'active') {
      drawFrame();
      return;
    }

    const loop = () => {
      drawFrame();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [waveformRef, rmsRef, micState]);

  const gatePercent = Math.min(92, Math.max(5, (noiseGate / 0.14) * 100));

  return (
    <div className="border-t border-[#1F2736] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
        <span className="text-xs font-medium text-slate-400">
          Sinal de Entrada em Tempo Real
        </span>

        {/* Input Level Bar with Noise Gate Marker */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-slate-500">Nível</span>
          <div className="relative w-32 sm:w-40 h-2 rounded-full bg-[#090B10] border border-[#1F2736] overflow-hidden">
            <div
              ref={meterFillRef}
              className={`h-full w-full origin-left transition-colors ${
                isInTune ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ transform: 'scaleX(0)' }}
            />
            {/* Noise gate threshold tick */}
            <div
              className="absolute top-0 bottom-0 w-[1.5px] bg-slate-300/80"
              style={{ left: `${gatePercent}%` }}
              title="Limiar da porta de ruído"
            />
          </div>
          <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
            {micState === 'active' ? 'Ativo' : 'Em espera'}
          </span>
        </div>
      </div>

      <div className="h-[58px] w-full rounded-md bg-[#090B10] border border-[#1F2736] overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
}
