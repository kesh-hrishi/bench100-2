// Load and estimated-1RM maths.
//
// The RPE table is the widely used Reactive Training Systems chart (Tuchscherer).
// Each cell depends only on "reps + reps in reserve", so the whole table collapses
// into one list indexed by effective reps in half steps:
//   effective = reps + (10 - RPE)
// Example: 5 reps @ RPE 8 -> effective 7 -> 81.1% of 1RM.

const RTS_PCT: number[] = [
  // effective reps 1, 1.5, 2, 2.5, ... 14
  100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1, 79.9, 78.6, 77.4,
  76.2, 75.1, 73.9, 72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0, 62.6
];

/** Percentage of 1RM (0-1) that a set of `reps` at `rpe` represents. */
export function rpePercent(reps: number, rpe: number): number {
  const r = clamp(reps, 1, 30);
  const p = clamp(rpe, 5, 10);
  const effective = r + (10 - p);
  const idx = (effective - 1) * 2;
  if (idx <= 0) return 1;
  if (idx < RTS_PCT.length - 1) {
    const lo = Math.floor(idx);
    const frac = idx - lo;
    return (RTS_PCT[lo] * (1 - frac) + RTS_PCT[lo + 1] * frac) / 100;
  }
  // Beyond the chart, fall back to Epley's curve for the effective rep count.
  return 1 / (1 + effective / 30);
}

/** Epley: 1RM = w * (1 + r / 30). Defined so that a single returns the load itself. */
export function epley(weight: number, reps: number): number {
  if (reps <= 1) return weight;
  return weight * (1 + reps / 30);
}

/** Brzycki: 1RM = w * 36 / (37 - r). Unreliable past about 10 reps. */
export function brzycki(weight: number, reps: number): number {
  if (reps <= 1) return weight;
  if (reps >= 37) return NaN;
  return (weight * 36) / (37 - reps);
}

/** e1RM from a set rated with RIR-based RPE, using the RTS chart. */
export function e1rmFromRpe(weight: number, reps: number, rpe: number): number {
  return weight / rpePercent(reps, rpe);
}

/**
 * Best single estimate for a logged set.
 * With an RPE rating we use the RPE chart (it accounts for reps left in the tank).
 * Without one we can only treat the set as if taken to failure, which overestimates
 * sub-maximal sets, so callers should prefer rated sets.
 */
export function estimateSet(weight: number, reps: number, rpe?: number | null): number {
  if (!weight || !reps || reps < 1) return 0;
  if (rpe != null && rpe >= 5) return e1rmFromRpe(weight, reps, rpe);
  return (epley(weight, reps) + brzycki(weight, reps)) / 2;
}

/** Round to the nearest available jump (e.g. 2.5 kg or 1.25 kg). */
export function roundTo(x: number, inc: number): number {
  if (!isFinite(x)) return 0;
  const v = Math.round(x / inc) * inc;
  return Math.round(v * 100) / 100;
}

export function floorTo(x: number, inc: number): number {
  const v = Math.floor(x / inc + 1e-9) * inc;
  return Math.round(v * 100) / 100;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** 72.5 -> "72.5", 73.75 -> "73.75", 80 -> "80". */
export function fmtKg(x: number | null | undefined, maxDigits = 2): string {
  if (x == null || !isFinite(x)) return '-';
  return String(parseFloat(x.toFixed(maxDigits)));
}
