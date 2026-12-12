// The 16-week bench specialization cycle.
//
// Structure: block-periodized daily undulating periodization (DUP) for the bench,
// three exposures per week (heavy, technique, volume), loaded with RPE top sets plus
// load-drop back-offs (Reactive Training Systems style) and percentage-of-training-max
// straight sets (Calgary Barbell / TSA style). Everything else is trained twice a week
// with double progression so the rest of the body keeps growing.

export type Phase = 'Calibration' | 'Accumulation' | 'Deload' | 'Intensification' | 'Realization' | 'Taper' | 'Test';

export interface WeekDef {
  /** Stable key stored with every session. Base weeks are b1..b16; inserted deloads are x1, x2, ... */
  key: string;
  /** Base week number this week's prescriptions come from (inserted deloads use 11). */
  base: number;
  phase: Phase;
  title: string;
  focus: string;
  inserted?: boolean;
}

export type Rx =
  | {
      kind: 'topset';
      reps: number;
      rpe: number;
      backoffSets: number;
      backoffReps: number;
      /** Back-off load as a fraction of the top set actually lifted. */
      backoffPct: number;
      backoffRpeCap: number;
    }
  | { kind: 'pctTM'; sets: number; reps: number; pct: number; rpeCap: number; volumeDay?: boolean }
  | { kind: 'rpeLoad'; sets: number; reps: number; rpe: number }
  | { kind: 'double'; sets: number; lo: number; hi: number; rpe: number; startPctTM?: number; hold?: boolean }
  | { kind: 'test' };

export type Role = 'primary' | 'secondary' | 'accessory';

export interface SlotRx {
  /** Stable slot id, e.g. "d1.bench". Swaps are stored per slot. */
  slot: string;
  exerciseId: string;
  role: Role;
  /** Rest between sets, seconds. */
  rest: number;
  rx: Rx;
  purpose: string;
  note?: string;
}

export interface DayDef {
  day: 1 | 2 | 3 | 4;
  weekday: string;
  title: string;
  subtitle: string;
}

export const DAYS: DayDef[] = [
  { day: 1, weekday: 'Mon', title: 'Upper A', subtitle: 'Heavy bench, upper back, arms' },
  { day: 2, weekday: 'Tue', title: 'Lower A', subtitle: 'Bench technique, squat, hamstrings' },
  { day: 3, weekday: 'Thu', title: 'Lower B', subtitle: 'Deadlift, quads, glutes, delts, core' },
  { day: 4, weekday: 'Fri', title: 'Upper B', subtitle: 'Bench volume, chest, shoulders, arms' }
];

export const TM_FRACTION = 0.9;
export const GOAL_KG = 100;

const PHASES: Record<number, { phase: Phase; title: string; focus: string }> = {
  1: { phase: 'Calibration', title: 'Calibration', focus: 'Find true working weights. Stop every set at the target RPE, even if the suggested load is not reached.' },
  2: { phase: 'Accumulation', title: 'Accumulation 1', focus: 'Volume and muscle. Sets of 5 to 6, RPE 7 to 8.' },
  3: { phase: 'Accumulation', title: 'Accumulation 2', focus: 'Volume and muscle. One more volume set on Friday.' },
  4: { phase: 'Accumulation', title: 'Accumulation 3', focus: 'Volume and muscle. Loads creep up, effort stays honest.' },
  5: { phase: 'Accumulation', title: 'Accumulation 4', focus: 'Hardest volume week of the block.' },
  6: { phase: 'Deload', title: 'Deload', focus: 'Fewer sets, lighter loads. Let fatigue drop so fitness shows.' },
  7: { phase: 'Intensification', title: 'Intensification 1', focus: 'Heavier triples and fours. Less volume, more intensity.' },
  8: { phase: 'Intensification', title: 'Intensification 2', focus: 'Heavier triples and fours.' },
  9: { phase: 'Intensification', title: 'Intensification 3', focus: 'Doubles appear on the heavy day.' },
  10: { phase: 'Intensification', title: 'Intensification 4', focus: 'Heaviest week of the block.' },
  11: { phase: 'Deload', title: 'Deload', focus: 'Recover before the peaking block.' },
  12: { phase: 'Realization', title: 'Realization 1', focus: 'Practice heavy paused singles. Volume keeps dropping.' },
  13: { phase: 'Realization', title: 'Realization 2', focus: 'Heavier singles, sharp technique.' },
  14: { phase: 'Realization', title: 'Realization 3', focus: 'Last hard week. Single at RPE 9.' },
  15: { phase: 'Taper', title: 'Taper', focus: 'Volume cut hard, intensity kept. Arrive at test day fresh.' },
  16: { phase: 'Test', title: 'Test week', focus: 'Monday: 1RM test. Rest of the week: easy restart.' }
};

export function baseWeek(n: number): WeekDef {
  const p = PHASES[n];
  return { key: `b${n}`, base: n, phase: p.phase, title: p.title, focus: p.focus };
}

export function insertedDeload(idx: number): WeekDef {
  return {
    key: `x${idx}`,
    base: 11,
    phase: 'Deload',
    title: 'Extra deload',
    focus: 'Inserted because fatigue was building. Same as a planned deload.',
    inserted: true
  };
}

export const BASE_WEEKS = 16;

// ---------------- Bench prescriptions by base week ----------------

type TopRow = [reps: number, rpe: number, boSets: number, boReps: number, boPct: number, boCap: number];
const HEAVY: Record<number, TopRow | ['pct', number, number, number]> = {
  1: [5, 8, 3, 5, 0.9, 8.5],
  2: [5, 7, 3, 5, 0.9, 8],
  3: [5, 7.5, 3, 5, 0.9, 8],
  4: [5, 8, 3, 5, 0.9, 8.5],
  5: [5, 8.5, 3, 5, 0.88, 8.5],
  6: ['pct', 3, 5, 0.72],
  7: [3, 8, 4, 3, 0.9, 8.5],
  8: [3, 8.5, 4, 3, 0.9, 8.5],
  9: [2, 8.5, 3, 3, 0.88, 8.5],
  10: [2, 9, 3, 2, 0.9, 9],
  11: ['pct', 3, 3, 0.75],
  12: [1, 8, 3, 3, 0.85, 8.5],
  13: [1, 8.5, 3, 2, 0.88, 8.5],
  14: [1, 9, 2, 2, 0.88, 8.5],
  15: [1, 8, 2, 2, 0.85, 7.5]
};

// [sets, reps, %TM, rpeCap]
type PctRow = [number, number, number, number];
const PAUSED: Record<number, PctRow | null> = {
  1: [3, 4, 0.725, 7],
  2: [3, 4, 0.75, 7],
  3: [3, 4, 0.775, 7],
  4: [3, 4, 0.8, 7.5],
  5: [3, 4, 0.825, 7.5],
  6: [2, 4, 0.7, 6],
  7: [4, 3, 0.825, 7.5],
  8: [4, 3, 0.85, 7.5],
  9: [4, 3, 0.875, 8],
  10: [3, 3, 0.9, 8],
  11: [2, 3, 0.725, 6],
  12: [3, 2, 0.875, 7.5],
  13: [3, 2, 0.9, 8],
  14: [2, 2, 0.9, 8],
  15: [2, 2, 0.8, 6.5],
  16: null
};

const VOLUME: Record<number, PctRow> = {
  1: [4, 6, 0.775, 7.5],
  2: [4, 6, 0.8, 8],
  3: [5, 6, 0.8, 8],
  4: [5, 6, 0.825, 8.5],
  5: [5, 5, 0.85, 8.5],
  6: [3, 5, 0.725, 6.5],
  7: [5, 4, 0.875, 8],
  8: [5, 4, 0.9, 8.5],
  9: [4, 3, 0.925, 8.5],
  10: [4, 3, 0.95, 9],
  11: [3, 4, 0.75, 6.5],
  12: [4, 3, 0.9, 8.5],
  13: [3, 2, 0.95, 8.5],
  14: [3, 2, 0.975, 9],
  15: [3, 1, 0.9, 7],
  16: [3, 5, 0.75, 7]
};

type Block = 'cal' | 'A' | 'I' | 'R' | 'deload' | 'taper' | 'test';
function blockOf(base: number): Block {
  if (base === 1) return 'cal';
  if (base <= 5) return 'A';
  if (base === 6 || base === 11) return 'deload';
  if (base <= 10) return 'I';
  if (base <= 14) return 'R';
  if (base === 15) return 'taper';
  return 'test';
}

/** Hypertrophy accessory with block-aware volume. Light weeks hold load and halve sets. */
function acc(
  base: number,
  sets: number,
  lo: number,
  hi: number,
  rpe: number,
  opts: { peakSets?: number; upperLight?: boolean; lowerLight?: boolean } = {}
): Rx | null {
  const b = blockOf(base);
  if (b === 'deload') return { kind: 'double', sets: Math.max(1, Math.ceil(sets / 2)), lo, hi, rpe: 6, hold: true };
  if (b === 'taper') {
    if (opts.upperLight) return { kind: 'double', sets: Math.max(1, Math.ceil(sets / 2)), lo, hi, rpe: 6.5, hold: true };
    return { kind: 'double', sets: Math.max(1, sets - 1), lo, hi, rpe: Math.min(rpe, 7.5), hold: true };
  }
  if (b === 'test') return { kind: 'double', sets: Math.max(1, sets - 1), lo, hi, rpe: Math.min(rpe, 7.5), hold: true };
  if (b === 'R' && opts.peakSets != null) return { kind: 'double', sets: opts.peakSets, lo, hi, rpe };
  return { kind: 'double', sets, lo, hi, rpe };
}

function rpeLoadFor(base: number, lift: 'squat' | 'deadlift'): Rx {
  const b = blockOf(base);
  const table: Record<Block, [number, number, number]> =
    lift === 'squat'
      ? { cal: [3, 6, 7], A: [3, 6, 7.5], I: [3, 5, 8], R: [3, 4, 8], deload: [2, 5, 6], taper: [2, 4, 7], test: [3, 5, 7] }
      : { cal: [3, 5, 7], A: [3, 5, 7.5], I: [3, 4, 8], R: [2, 3, 8], deload: [2, 4, 6], taper: [2, 3, 7], test: [2, 4, 7] };
  const [sets, reps, rpe] = table[b];
  return { kind: 'rpeLoad', sets, reps, rpe };
}

function push(out: SlotRx[], s: Omit<SlotRx, 'rx'> & { rx: Rx | null }) {
  if (s.rx) out.push(s as SlotRx);
}

export function buildDay(week: WeekDef, day: 1 | 2 | 3 | 4): SlotRx[] {
  const n = week.base;
  const b = blockOf(n);
  const out: SlotRx[] = [];

  if (day === 1) {
    if (b === 'test') {
      push(out, {
        slot: 'd1.bench',
        exerciseId: 'bench',
        role: 'primary',
        rest: 300,
        rx: { kind: 'test' },
        purpose: 'Find your actual 1RM with a structured three-attempt test.'
      });
      push(out, {
        slot: 'd1.row',
        exerciseId: 'cs_row',
        role: 'accessory',
        rest: 120,
        rx: { kind: 'double', sets: 2, lo: 8, hi: 12, rpe: 7, hold: true },
        purpose: 'Optional light upper back work after testing.'
      });
      return out;
    }
    const h = HEAVY[n];
    const benchRx: Rx =
      h[0] === 'pct'
        ? { kind: 'pctTM', sets: h[1], reps: h[2], pct: h[3], rpeCap: 6.5 }
        : { kind: 'topset', reps: h[0], rpe: h[1], backoffSets: h[2], backoffReps: h[3], backoffPct: h[4], backoffRpeCap: h[5] };
    push(out, {
      slot: 'd1.bench',
      exerciseId: 'bench',
      role: 'primary',
      rest: 240,
      rx: benchRx,
      purpose:
        b === 'deload'
          ? 'Light practice to keep the groove while fatigue drops.'
          : 'Heavy day. One top set at a target RPE measures today\'s strength; back-offs add quality volume.',
      note: n === 1 ? 'Calibration: ramp up in small jumps and stop at RPE 8. This set sets your real starting numbers.' : undefined
    });
    const cgRx: Rx | null =
      b === 'A' || b === 'cal'
        ? { kind: 'double', sets: 3, lo: 6, hi: 8, rpe: 7.5, startPctTM: 0.72 }
        : b === 'I'
          ? { kind: 'double', sets: 3, lo: 5, hi: 6, rpe: 8, startPctTM: 0.78 }
          : b === 'R'
            ? { kind: 'double', sets: 2, lo: 5, hi: 6, rpe: 7, startPctTM: 0.75 }
            : b === 'deload'
              ? { kind: 'double', sets: 2, lo: 6, hi: 8, rpe: 6, hold: true }
              : null;
    push(out, {
      slot: 'd1.cg',
      exerciseId: 'cg_bench',
      role: 'secondary',
      rest: 150,
      rx: cgRx,
      purpose: 'Triceps and lockout strength in a bench-specific pattern. Dropped in taper and test weeks to shed fatigue.'
    });
    push(out, {
      slot: 'd1.row',
      exerciseId: 'cs_row',
      role: 'accessory',
      rest: 120,
      rx: acc(n, 4, 6, 10, 8, { upperLight: true }),
      purpose: 'Upper back thickness and a stable base to bench from.'
    });
    push(out, {
      slot: 'd1.vertical',
      exerciseId: 'lat_pulldown',
      role: 'accessory',
      rest: 120,
      rx: acc(n, 3, 6, 10, 8, { upperLight: true }),
      purpose: 'Lat development. Strong lats help control the bar path on the way down.'
    });
    push(out, {
      slot: 'd1.triceps',
      exerciseId: 'oh_triceps_ext',
      role: 'accessory',
      rest: 90,
      rx: acc(n, 3, 10, 15, 8.5, { peakSets: 2, upperLight: true }),
      purpose: 'Long-head triceps growth, which pressing alone trains poorly.'
    });
    push(out, {
      slot: 'd1.biceps',
      exerciseId: 'ez_curl',
      role: 'accessory',
      rest: 90,
      rx: acc(n, 3, 8, 12, 8.5, { upperLight: true }),
      purpose: 'Biceps size.'
    });
    return out;
  }

  if (day === 2) {
    const p = PAUSED[n];
    if (p) {
      push(out, {
        slot: 'd2.paused',
        exerciseId: 'paused_bench',
        role: 'secondary',
        rest: 150,
        rx: { kind: 'pctTM', sets: p[0], reps: p[1], pct: p[2], rpeCap: p[3] },
        purpose: 'Third weekly bench exposure. Moderate load, perfect reps, strength off the chest. Short and light, so it does not cut into Friday.'
      });
    }
    push(out, {
      slot: 'd2.squat',
      exerciseId: 'squat',
      role: 'secondary',
      rest: 180,
      rx: rpeLoadFor(n, 'squat'),
      purpose: 'Main quad and glute builder. RPE-based so leg strength keeps rising without eating into bench recovery.'
    });
    push(out, {
      slot: 'd2.rdl',
      exerciseId: 'rdl',
      role: 'accessory',
      rest: 150,
      rx: acc(n, 3, 6, 10, 7.5),
      purpose: 'Hamstrings and glutes through a long range.'
    });
    push(out, {
      slot: 'd2.legpress',
      exerciseId: 'leg_press',
      role: 'accessory',
      rest: 120,
      rx: acc(n, 3, 10, 15, 8, { peakSets: 2 }),
      purpose: 'Extra quad volume with low back fatigue.'
    });
    push(out, {
      slot: 'd2.legcurl',
      exerciseId: 'leg_curl',
      role: 'accessory',
      rest: 90,
      rx: acc(n, 3, 10, 15, 8.5),
      purpose: 'Knee-flexion hamstring work that hinges do not cover.'
    });
    push(out, {
      slot: 'd2.calf',
      exerciseId: 'standing_calf',
      role: 'accessory',
      rest: 75,
      rx: acc(n, 4, 8, 12, 8.5),
      purpose: 'Calves (gastrocnemius).'
    });
    push(out, {
      slot: 'd2.lateral',
      exerciseId: 'lateral_raise',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 3, 12, 20, 9),
      purpose: 'Side delts. Placed on a lower day because it costs almost nothing in recovery and keeps pressing days shorter.'
    });
    push(out, {
      slot: 'd2.abs',
      exerciseId: 'cable_crunch',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 3, 10, 15, 8.5),
      purpose: 'Loaded ab work.'
    });
    return out;
  }

  if (day === 3) {
    push(out, {
      slot: 'd3.deadlift',
      exerciseId: 'deadlift',
      role: 'secondary',
      rest: 180,
      rx: rpeLoadFor(n, 'deadlift'),
      purpose: 'Posterior chain strength. Kept at moderate RPE so it never competes with the bench.'
    });
    push(out, {
      slot: 'd3.quad',
      exerciseId: 'hack_squat',
      role: 'accessory',
      rest: 120,
      rx: acc(n, 3, 8, 12, 8, { peakSets: 2 }),
      purpose: 'Second quad session of the week.'
    });
    push(out, {
      slot: 'd3.glute',
      exerciseId: 'hip_thrust',
      role: 'accessory',
      rest: 120,
      rx: acc(n, 3, 8, 12, 8),
      purpose: 'Glutes at short muscle length, complementing squats and RDLs.'
    });
    push(out, {
      slot: 'd3.legext',
      exerciseId: 'leg_extension',
      role: 'accessory',
      rest: 75,
      rx: acc(n, 3, 12, 15, 9, { peakSets: 2 }),
      purpose: 'Rectus femoris and quad isolation.'
    });
    push(out, {
      slot: 'd3.calf',
      exerciseId: 'seated_calf',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 3, 12, 20, 9),
      purpose: 'Calves (soleus).'
    });
    push(out, {
      slot: 'd3.lateral',
      exerciseId: 'lateral_raise',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 3, 12, 20, 9),
      purpose: 'Second side delt session.'
    });
    push(out, {
      slot: 'd3.forearm',
      exerciseId: 'wrist_curl',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 2, 15, 20, 9),
      purpose: 'Forearm flexors and extensors.'
    });
    push(out, {
      slot: 'd3.abs',
      exerciseId: 'hanging_leg_raise',
      role: 'accessory',
      rest: 60,
      rx: acc(n, 3, 8, 15, 8.5),
      purpose: 'Abs and hip flexors. Log added weight as 0 for bodyweight.'
    });
    return out;
  }

  // Day 4
  const v = VOLUME[n];
  push(out, {
    slot: 'd4.bench',
    exerciseId: 'bench',
    role: 'primary',
    rest: 180,
    rx: { kind: 'pctTM', sets: v[0], reps: v[1], pct: v[2], rpeCap: v[3], volumeDay: b !== 'deload' && b !== 'taper' && b !== 'test' },
    purpose:
      b === 'taper'
        ? 'Three crisp paused singles three days before testing. Should feel fast.'
        : b === 'test'
          ? 'Easy restart after testing.'
          : 'Volume day. Straight sets off your training max drive most of the weekly bench work.'
  });
  push(out, {
    slot: 'd4.incline',
    exerciseId: 'incline_db',
    role: 'accessory',
    rest: 120,
    rx: acc(n, 3, 8, 12, 8, { peakSets: 2, upperLight: true }),
    purpose: 'Upper chest and a different pressing angle for chest growth.'
  });
  push(out, {
    slot: 'd4.row',
    exerciseId: 'cable_row',
    role: 'accessory',
    rest: 120,
    rx: acc(n, 3, 8, 12, 8, { upperLight: true }),
    purpose: 'Second back session. Rows at least match pressing volume across the week.'
  });
  push(out, {
    slot: 'd4.ohp',
    exerciseId: 'db_ohp',
    role: 'accessory',
    rest: 120,
    rx: b === 'taper' || b === 'test' || n === 14 ? null : acc(n, 2, 8, 12, 7.5),
    purpose: 'Front and side delts. Kept to two sets because the bench already loads the front delts three times a week; dropped in the final peak weeks.'
  });
  push(out, {
    slot: 'd4.reardelt',
    exerciseId: 'rear_delt_fly',
    role: 'accessory',
    rest: 60,
    rx: acc(n, 3, 12, 20, 9),
    purpose: 'Rear delts and shoulder balance against all the pressing.'
  });
  push(out, {
    slot: 'd4.triceps',
    exerciseId: 'pushdown',
    role: 'accessory',
    rest: 75,
    rx: acc(n, 3, 10, 15, 8.5, { peakSets: 2, upperLight: true }),
    purpose: 'Triceps volume without much joint stress.'
  });
  push(out, {
    slot: 'd4.curl',
    exerciseId: 'hammer_curl',
    role: 'accessory',
    rest: 75,
    rx: acc(n, 3, 10, 12, 8.5, { upperLight: true }),
    purpose: 'Biceps plus brachioradialis for forearm size.'
  });
  return out;
}
