export type SetKind = 'top' | 'backoff' | 'work' | 'attempt';

export interface SetLog {
  /** Actual load in kg (dumbbells per hand, bodyweight moves as added load). */
  w: number | null;
  /** Actual reps. For test attempts: 1 = made, 0 = missed. */
  r: number | null;
  rpe: number | null;
  done: boolean;
  kind: SetKind;
  /** What the program asked for when the session started. */
  tw: number | null;
  tr: number;
  trpe?: number;
  cap?: number;
  /** True once the lifter typed their own weight, so live auto-adjustments leave it alone. */
  edited?: boolean;
}

export interface ExLog {
  slot: string;
  exerciseId: string;
  rxKind: string;
  /** Deload, taper or test week: load is held, not progressed, and the log does not drive progression. */
  hold?: boolean;
  volumeDay?: boolean;
  /** Short human summary of the prescription, kept with the log for history. */
  rxText: string;
  sets: SetLog[];
  note?: string;
}

export interface Session {
  id: string;
  cycle: number;
  weekKey: string;
  day: 1 | 2 | 3 | 4;
  /** Local date, YYYY-MM-DD. */
  date: string;
  startedAt: number;
  completedAt?: number;
  skipped?: boolean;
  bodyweight?: number | null;
  notes?: string;
  ex: ExLog[];
}

export interface GistSettings {
  token: string;
  id?: string;
  lastPush?: number;
  lastPull?: number;
}

export interface Settings {
  /** Smallest total jump available on the bench bar (microloading). */
  benchIncrement: number;
  /** The unverified starting estimate. Only used until real sets are logged. */
  initialE1RM: number;
  autoRest: boolean;
  sound: boolean;
  vibrate: boolean;
  keepAwake: boolean;
  showWarmups: boolean;
}

export interface CycleInsert {
  /** Insert the extra week before this base week number. */
  beforeBase: number;
  key: string;
}

export interface TmOverride {
  cycle: number;
  weekKey: string;
  tm: number;
}

export interface AppState {
  schema: 1;
  createdAt: number;
  onboarded: boolean;
  settings: Settings;
  cycle: number;
  inserts: Record<string, CycleInsert[]>;
  sessions: Session[];
  bodyweights: { date: string; kg: number }[];
  /** slot id -> exercise id */
  swaps: Record<string, string>;
  tmOverrides: TmOverride[];
}

export const DEFAULT_SETTINGS: Settings = {
  benchIncrement: 2.5,
  initialE1RM: 90,
  autoRest: true,
  sound: true,
  vibrate: true,
  keepAwake: true,
  showWarmups: true
};

export function emptyState(): AppState {
  return {
    schema: 1,
    createdAt: Date.now(),
    onboarded: false,
    settings: { ...DEFAULT_SETTINGS },
    cycle: 1,
    inserts: {},
    sessions: [],
    bodyweights: [],
    swaps: {},
    tmOverrides: []
  };
}
