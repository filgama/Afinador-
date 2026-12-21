/**
 * Real-time monophonic pitch detection using the YIN algorithm
 * (de Cheveigné & Kawahara, 2002) with parabolic interpolation for sub-cent precision.
 */

export interface PitchDetectionResult {
  frequency: number;
  clarity: number;
  rms: number;
}

const MIN_FREQ_HZ = 58; // Covers down to Drop B / low guitar strings cleanly
const MAX_FREQ_HZ = 1150; // Covers up to high guitar frets and reference tones

// Reusable scratch buffer to eliminate per-frame Float32Array GC allocations
let yinScratchBuffer = new Float32Array(1024);

/** Computes Root Mean Square amplitude of an audio buffer. */
export function computeRms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = buffer[i];
    sum += v * v;
  }
  return Math.sqrt(sum / buffer.length);
}

/**
 * Detects fundamental frequency from a time-domain Float32Array using YIN.
 * Returns null if the signal is below noiseGateRms or lacks periodic clarity.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  noiseGateRms = 0.012
): PitchDetectionResult | null {
  const rms = computeRms(buffer);
  if (rms < noiseGateRms) {
    return null;
  }

  const halfLength = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / MAX_FREQ_HZ));
  const maxTau = Math.min(halfLength - 1, Math.ceil(sampleRate / MIN_FREQ_HZ));

  if (maxTau <= minTau) {
    return null;
  }

  if (yinScratchBuffer.length <= maxTau) {
    yinScratchBuffer = new Float32Array(maxTau + 1);
  }
  const yinBuffer = yinScratchBuffer;

  // Use a tight integration window covering >= 2 full cycles of the lowest detectable pitch
  const windowSize = Math.min(halfLength, Math.max(1024, maxTau * 2));

  // Combined Step 1 & Step 2: Difference function d(tau) + CMNDF d'(tau) in a single pass
  yinBuffer[0] = 1;
  let runningSum = 0;

  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < windowSize; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    runningSum += sum;
    yinBuffer[tau] = runningSum > 0 ? (sum * tau) / runningSum : 1;
  }

  // Step 3: Absolute threshold search for first local minimum
  const threshold = 0.14;
  let tauEstimate = -1;

  for (let tau = minTau + 1; tau < maxTau; tau++) {
    if (yinBuffer[tau] < threshold) {
      while (tau + 1 < maxTau && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum if no dip crossed strict threshold but clarity is still decent
  if (tauEstimate === -1) {
    let minVal = Infinity;
    let minIdx = -1;
    for (let tau = minTau + 1; tau < maxTau; tau++) {
      if (yinBuffer[tau] < minVal) {
        minVal = yinBuffer[tau];
        minIdx = tau;
      }
    }
    if (minIdx !== -1 && minVal < 0.24) {
      tauEstimate = minIdx;
    } else {
      return null;
    }
  }

  const clarity = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]));

  // Step 4: Parabolic interpolation around tauEstimate for sub-sample accuracy
  let betterTau = tauEstimate;
  if (tauEstimate > minTau && tauEstimate < maxTau) {
    const s0 = yinBuffer[tauEstimate - 1];
    const s1 = yinBuffer[tauEstimate];
    const s2 = yinBuffer[tauEstimate + 1];
    const denominator = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denominator) > 1e-9) {
      const adjustment = (s2 - s0) / denominator;
      if (Math.abs(adjustment) < 1) {
        betterTau = tauEstimate + adjustment;
      }
    }
  }

  const frequency = sampleRate / betterTau;
  if (!Number.isFinite(frequency) || frequency < MIN_FREQ_HZ || frequency > MAX_FREQ_HZ) {
    return null;
  }

  return { frequency, clarity, rms };
}
