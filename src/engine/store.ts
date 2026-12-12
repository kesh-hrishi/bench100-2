import { get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { buildDay } from '../program/plan';
import {
  adjustLive,
  incFor,
  nextPosition,
  planDay,
  planSlot,
  plansToLogs,
  resolveExercise,
  todayISO,
  uid,
  weekByKey,
  weeksFor
} from './core';
import { emptyState, DEFAULT_SETTINGS, type AppState, type ExLog, type Session, type SetLog } from './types';

const KEY = 'bench100-state';

let state: AppState = emptyState();
let loaded = false;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let storageMode: 'indexeddb' | 'localstorage' | 'memory' = 'indexeddb';

export function getState(): AppState {
  return state;
}

export function storageInfo() {
  return { mode: storageMode };
}

function emit() {
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export function isLoaded() {
  return loaded;
}

/** Bring older or partial data up to the current shape. */
export function migrate(raw: unknown): AppState {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppState>;
  return {
    ...base,
    ...r,
    schema: 1,
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
    inserts: r.inserts ?? {},
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    bodyweights: Array.isArray(r.bodyweights) ? r.bodyweights : [],
    swaps: r.swaps ?? {},
    tmOverrides: Array.isArray(r.tmOverrides) ? r.tmOverrides : []
  };
}

export async function loadState(): Promise<AppState> {
  try {
    const v = await get(KEY);
    if (v) state = migrate(v);
    else {
      const ls = localStorage.getItem(KEY);
      if (ls) state = migrate(JSON.parse(ls));
    }
    storageMode = 'indexeddb';
  } catch {
    try {
      const ls = localStorage.getItem(KEY);
      if (ls) state = migrate(JSON.parse(ls));
      storageMode = 'localstorage';
    } catch {
      storageMode = 'memory';
    }
  }
  loaded = true;
  emit();
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
  return state;
}

async function persistNow() {
  const snapshot = state;
  if (storageMode === 'indexeddb') {
    try {
      await set(KEY, snapshot);
      return;
    } catch {
      storageMode = 'localstorage';
    }
  }
  if (storageMode === 'localstorage') {
    try {
      localStorage.setItem(KEY, JSON.stringify(snapshot));
    } catch {
      storageMode = 'memory';
    }
  }
}

/** Write immediately (used when the page is being hidden). */
export function flush() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return persistNow();
}

function update(fn: (draft: AppState) => void) {
  const draft = structuredClone(state);
  fn(draft);
  state = draft;
  emit();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistNow();
  }, 250);
}

/** Test helper. */
export function __setState(s: AppState) {
  state = s;
  emit();
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function completeOnboarding(opts: { initialE1RM: number; benchIncrement: number; bodyweight: number | null }) {
  update((d) => {
    d.onboarded = true;
    d.settings.initialE1RM = opts.initialE1RM;
    d.settings.benchIncrement = opts.benchIncrement;
    if (opts.bodyweight) upsertBw(d, todayISO(), opts.bodyweight);
  });
}

function upsertBw(d: AppState, date: string, kg: number) {
  const i = d.bodyweights.findIndex((b) => b.date === date);
  if (i >= 0) d.bodyweights[i].kg = kg;
  else d.bodyweights.push({ date, kg });
}

export function setBodyweight(date: string, kg: number | null) {
  update((d) => {
    if (kg == null || !isFinite(kg) || kg <= 0) d.bodyweights = d.bodyweights.filter((b) => b.date !== date);
    else upsertBw(d, date, kg);
  });
}

export function startSession(cycle: number, weekKey: string, day: 1 | 2 | 3 | 4): string {
  const existing = state.sessions.find((s) => s.cycle === cycle && s.weekKey === weekKey && s.day === day);
  if (existing) return existing.id;
  const week = weekByKey(state, cycle, weekKey);
  if (!week) throw new Error('Unknown week');
  const now = Date.now();
  const plans = planDay({ state, cycle, week, atTs: now }, day);
  const s: Session = {
    id: uid(),
    cycle,
    weekKey,
    day,
    date: todayISO(),
    startedAt: now,
    ex: plansToLogs(plans)
  };
  const bwToday = state.bodyweights.find((b) => b.date === s.date);
  if (bwToday) s.bodyweight = bwToday.kg;
  update((d) => {
    d.sessions.push(s);
  });
  return s.id;
}

function rxFor(s: Session, ex: ExLog) {
  const week = weekByKey(state, s.cycle, s.weekKey);
  if (!week) return null;
  const slot = buildDay(week, s.day).find((x) => x.slot === ex.slot);
  return slot?.rx ?? null;
}

export function updateSet(sessionId: string, exIdx: number, setIdx: number, patch: Partial<SetLog>) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (!s) return;
    const ex = s.ex[exIdx];
    const st = ex?.sets[setIdx];
    if (!st) return;
    const prevW = st.w;
    Object.assign(st, patch);
    if (patch.w !== undefined && patch.w !== prevW && !st.done) {
      st.edited = true;
      // Carry a manual change forward to later sets that still showed the old suggestion.
      for (let i = setIdx + 1; i < ex.sets.length; i++) {
        const nx = ex.sets[i];
        if (!nx.done && !nx.edited && nx.w === prevW && nx.kind === st.kind) nx.w = patch.w;
      }
    }
    const rx = rxFor(s, ex);
    s.ex[exIdx] = adjustLive(ex, rx, incFor(d, ex.exerciseId));
  });
}

export function toggleDone(sessionId: string, exIdx: number, setIdx: number) {
  const s = state.sessions.find((x) => x.id === sessionId);
  const st = s?.ex[exIdx]?.sets[setIdx];
  if (!st) return;
  updateSet(sessionId, exIdx, setIdx, { done: !st.done });
}

export function addSet(sessionId: string, exIdx: number) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    const ex = s?.ex[exIdx];
    if (!ex) return;
    const last = ex.sets[ex.sets.length - 1];
    ex.sets.push(
      last
        ? { ...last, done: false, rpe: null, edited: false, kind: last.kind === 'top' ? 'backoff' : last.kind }
        : { w: null, r: 5, rpe: null, done: false, kind: 'work', tw: null, tr: 5 }
    );
  });
}

export function removeSet(sessionId: string, exIdx: number, setIdx: number) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    const ex = s?.ex[exIdx];
    if (!ex || ex.sets.length <= 1) return;
    ex.sets.splice(setIdx, 1);
  });
}

export function setExerciseNote(sessionId: string, exIdx: number, note: string) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (s?.ex[exIdx]) s.ex[exIdx].note = note;
  });
}

export function setSessionField(sessionId: string, patch: Partial<Pick<Session, 'notes' | 'bodyweight' | 'date'>>) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (!s) return;
    Object.assign(s, patch);
    if (patch.bodyweight !== undefined) {
      if (patch.bodyweight && patch.bodyweight > 0) upsertBw(d, s.date, patch.bodyweight);
    }
  });
}

/**
 * Swap the exercise in a slot. The choice sticks for future weeks.
 * If the session has an untouched log for that slot, it is re-planned with the new exercise.
 */
export function swapExercise(slot: string, exerciseId: string, sessionId?: string) {
  update((d) => {
    d.swaps[slot] = exerciseId;
    if (!sessionId) return;
    const s = d.sessions.find((x) => x.id === sessionId);
    if (!s) return;
    const i = s.ex.findIndex((x) => x.slot === slot);
    if (i < 0 || s.ex[i].sets.some((x) => x.done)) return;
    const week = weekByKey(d, s.cycle, s.weekKey);
    if (!week) return;
    const def = buildDay(week, s.day).find((x) => x.slot === slot);
    if (!def) return;
    const plan = planSlot({ state: d, cycle: s.cycle, week, atTs: s.startedAt, excludeSessionId: s.id }, { ...def, exerciseId: resolveExercise(d, def) });
    s.ex[i] = plansToLogs([plan])[0];
  });
}

export function finishSession(sessionId: string) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (!s) return;
    s.completedAt = Date.now();
    s.skipped = false;
    if (s.bodyweight) upsertBw(d, s.date, s.bodyweight);
  });
}

export function reopenSession(sessionId: string) {
  update((d) => {
    const s = d.sessions.find((x) => x.id === sessionId);
    if (s) s.completedAt = undefined;
  });
}

export function skipWorkout(cycle: number, weekKey: string, day: 1 | 2 | 3 | 4) {
  update((d) => {
    let s = d.sessions.find((x) => x.cycle === cycle && x.weekKey === weekKey && x.day === day);
    if (!s) {
      s = { id: uid(), cycle, weekKey, day, date: todayISO(), startedAt: Date.now(), ex: [] };
      d.sessions.push(s);
    }
    s.skipped = true;
    s.completedAt = undefined;
  });
}

export function deleteSession(sessionId: string) {
  update((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== sessionId);
  });
}

/** Add an extra deload week right after the current week. */
export function insertDeloadAfterCurrent() {
  update((d) => {
    const pos = nextPosition(d);
    if (!pos) return;
    const weeks = weeksFor(d, d.cycle);
    const idx = weeks.findIndex((w) => w.key === pos.week.key);
    const started = d.sessions.some((s) => s.cycle === d.cycle && s.weekKey === pos.week.key);
    // If the current week has not started, the deload goes now; otherwise after it.
    const targetIdx = started ? idx + 1 : idx;
    if (targetIdx >= weeks.length) return;
    const list = d.inserts[String(d.cycle)] ?? [];
    const n = list.reduce((m, i) => Math.max(m, Number(i.key.slice(1))), 0) + 1;
    list.push({ beforeBase: nextBaseAfter(weeks, targetIdx), key: `x${n}` });
    d.inserts[String(d.cycle)] = list;
  });
}

function nextBaseAfter(weeks: ReturnType<typeof weeksFor>, idx: number): number {
  for (let i = idx; i < weeks.length; i++) if (!weeks[i].inserted) return weeks[i].base;
  return 16;
}

export function removeInsert(key: string) {
  update((d) => {
    const c = String(d.cycle);
    if (d.sessions.some((s) => s.cycle === d.cycle && s.weekKey === key)) return;
    d.inserts[c] = (d.inserts[c] ?? []).filter((i) => i.key !== key);
  });
}

export function setTmOverride(cycle: number, weekKey: string, tm: number | null) {
  update((d) => {
    d.tmOverrides = d.tmOverrides.filter((o) => !(o.cycle === cycle && o.weekKey === weekKey));
    if (tm != null && tm > 0) d.tmOverrides.push({ cycle, weekKey, tm });
  });
}

export function startNewCycle() {
  update((d) => {
    d.cycle += 1;
  });
}

export function updateSettings(patch: Partial<AppState['settings']>) {
  update((d) => {
    d.settings = { ...d.settings, ...patch };
  });
}

export function replaceState(next: AppState) {
  update((d) => {
    Object.assign(d, migrate(next));
  });
}

export function resetAll() {
  update((d) => {
    Object.assign(d, emptyState());
  });
}
