import { EXERCISES } from '../program/exercises';
import {
  BASE_WEEKS,
  DAYS,
  TM_FRACTION,
  baseWeek,
  buildDay,
  insertedDeload,
  type Rx,
  type SlotRx,
  type WeekDef
} from '../program/plan';
import { e1rmFromRpe, estimateSet, floorTo, fmtKg, roundTo, rpePercent } from '../lib/rpe';
import type { AppState, ExLog, Session, SetLog } from './types';

export const BENCH_FAMILY = new Set(['bench', 'paused_bench', 'spoto_press', 'cg_bench', 'larsen_press', 'floor_press']);

// ---------------------------------------------------------------------------
// Schedule and position
// ---------------------------------------------------------------------------

export function weeksFor(state: AppState, cycle: number): WeekDef[] {
  const inserts = state.inserts[String(cycle)] ?? [];
  const out: WeekDef[] = [];
  for (let n = 1; n <= BASE_WEEKS; n++) {
    for (const ins of inserts.filter((i) => i.beforeBase === n)) {
      out.push(insertedDeload(Number(ins.key.slice(1))));
    }
    out.push(baseWeek(n));
  }
  return out;
}

export function weekByKey(state: AppState, cycle: number, key: string): WeekDef | undefined {
  return weeksFor(state, cycle).find((w) => w.key === key);
}

export function weekIndex(state: AppState, cycle: number, key: string): number {
  return weeksFor(state, cycle).findIndex((w) => w.key === key);
}

export function isClosed(s: Session): boolean {
  return !!s.completedAt || !!s.skipped;
}

export function sessionFor(state: AppState, cycle: number, weekKey: string, day: number): Session | undefined {
  return state.sessions.find((s) => s.cycle === cycle && s.weekKey === weekKey && s.day === day);
}

export interface Position {
  week: WeekDef;
  weekNo: number;
  day: 1 | 2 | 3 | 4;
}

/** First workout in the current cycle that has not been completed or skipped. */
export function nextPosition(state: AppState): Position | null {
  const weeks = weeksFor(state, state.cycle);
  for (let i = 0; i < weeks.length; i++) {
    for (const d of DAYS) {
      const s = sessionFor(state, state.cycle, weeks[i].key, d.day);
      if (!s || !isClosed(s)) return { week: weeks[i], weekNo: i + 1, day: d.day };
    }
  }
  return null;
}

/** The week the lifter is "in": the week of the next workout, or the last week if the cycle is finished. */
export function currentWeek(state: AppState): { week: WeekDef; weekNo: number; total: number } {
  const weeks = weeksFor(state, state.cycle);
  const p = nextPosition(state);
  if (p) return { week: p.week, weekNo: p.weekNo, total: weeks.length };
  return { week: weeks[weeks.length - 1], weekNo: weeks.length, total: weeks.length };
}

// ---------------------------------------------------------------------------
// Bench strength: estimated 1RM, working e1RM, tested 1RM, training max
// ---------------------------------------------------------------------------

export interface BenchPoint {
  ts: number;
  date: string;
  sessionId: string;
  cycle: number;
  weekKey: string;
  /** Estimated 1RM from this session's best qualifying competition-bench set. */
  e1rm: number;
  weight: number;
  reps: number;
  rpe: number | null;
  /** True when this session contains a successful 1RM test attempt. */
  tested: boolean;
  testedKg?: number;
}

function sessionTs(s: Session): number {
  return s.completedAt ?? s.startedAt;
}

/**
 * Qualifying sets: competition bench, completed, 1 to 8 reps, rated RPE 7 or higher.
 * RPE estimates are most accurate close to failure, so easy sets are ignored.
 * Paused and close-grip variations are different lifts and are excluded.
 */
export function benchPointForSession(s: Session): BenchPoint | null {
  let best: { e: number; w: number; r: number; rpe: number | null } | null = null;
  let tested: number | undefined;
  for (const ex of s.ex) {
    if (ex.exerciseId !== 'bench') continue;
    for (const set of ex.sets) {
      if (!set.done || !set.w || set.r == null) continue;
      if (set.kind === 'attempt') {
        if (set.r >= 1) {
          tested = Math.max(tested ?? 0, set.w);
          const e = set.rpe != null && set.rpe >= 7 ? e1rmFromRpe(set.w, 1, set.rpe) : set.w;
          if (!best || set.w > best.w || (set.w === best.w && e > best.e)) best = { e, w: set.w, r: 1, rpe: set.rpe };
        }
        continue;
      }
      if (set.r < 1 || set.r > 8 || set.rpe == null || set.rpe < 7) continue;
      const e = e1rmFromRpe(set.w, set.r, set.rpe);
      if (!best || set.w > best.w || (set.w === best.w && e > best.e)) best = { e, w: set.w, r: set.r, rpe: set.rpe };
    }
  }
  if (!best) return null;
  const e1rm = tested != null ? Math.max(tested, best.e) : best.e;
  return {
    ts: sessionTs(s),
    date: s.date,
    sessionId: s.id,
    cycle: s.cycle,
    weekKey: s.weekKey,
    e1rm,
    weight: best.w,
    reps: best.r,
    rpe: best.rpe,
    tested: tested != null,
    testedKg: tested
  };
}

export function benchPoints(sessions: Session[], beforeTs = Infinity): BenchPoint[] {
  return sessions
    .filter((s) => s.completedAt && !s.skipped && sessionTs(s) < beforeTs)
    .map(benchPointForSession)
    .filter((p): p is BenchPoint => p != null)
    .sort((a, b) => a.ts - b.ts);
}

export interface Working {
  value: number;
  source: 'initial' | 'logged' | 'tested';
  n: number;
}

const DAY_MS = 86400000;

/**
 * Working e1RM: the number used to set today's loads.
 * Recency-weighted mean (3:2:1) of the last three qualifying sessions within 6 weeks of the
 * latest one. A fresh successful test overrides the estimates. Before any data exists,
 * the unverified starting estimate is used and labelled as such.
 */
export function workingFromPoints(points: BenchPoint[], initial: number): Working {
  if (points.length === 0) return { value: initial, source: 'initial', n: 0 };
  const last = points[points.length - 1];
  if (last.tested) return { value: last.e1rm, source: 'tested', n: 1 };
  const recent = points.filter((p) => last.ts - p.ts <= 42 * DAY_MS).slice(-3).reverse();
  const weights = [3, 2, 1];
  let sum = 0;
  let wsum = 0;
  recent.forEach((p, i) => {
    sum += p.e1rm * weights[i];
    wsum += weights[i];
  });
  return { value: sum / wsum, source: 'logged', n: recent.length };
}

export function workingE1RM(state: AppState, beforeTs = Infinity): Working {
  return workingFromPoints(benchPoints(state.sessions, beforeTs), state.settings.initialE1RM);
}

export function latestTested(state: AppState): BenchPoint | null {
  const pts = benchPoints(state.sessions).filter((p) => p.tested);
  return pts.length ? pts[pts.length - 1] : null;
}

export function bestTested(state: AppState): BenchPoint | null {
  const pts = benchPoints(state.sessions).filter((p) => p.tested);
  if (!pts.length) return null;
  return pts.reduce((a, b) => ((b.testedKg ?? 0) > (a.testedKg ?? 0) ? b : a));
}

/**
 * Training max per week of a cycle.
 * TM = 90% of the working e1RM at the start of the week, rounded down to the bench increment.
 * Week-to-week rises are capped at +2.5 kg so one great day does not inflate every load,
 * except straight after calibration (when real data first replaces the estimate).
 * Small dips (under 3%) are ignored; larger, sustained drops lower the TM.
 */
export function tmTable(state: AppState, cycle: number): Map<string, number> {
  const weeks = weeksFor(state, cycle);
  const inc = state.settings.benchIncrement;
  const map = new Map<string, number>();
  let prev: number | null = null;
  let prevSource: Working['source'] = 'initial';
  for (let i = 0; i < weeks.length; i++) {
    const wk = weeks[i];
    const firstTs = firstSessionTsOfWeek(state, cycle, wk.key);
    // Weeks already started use only what was logged before them; future weeks use everything so far.
    const work = workingE1RM(state, firstTs ?? Infinity);
    const cand = floorTo(work.value * TM_FRACTION, inc);
    let tm: number;
    if (prev == null) tm = cand;
    else if (cand > prev) tm = prevSource === 'initial' || i === 1 ? cand : Math.min(cand, prev + 2.5);
    else if (cand < prev * 0.97) tm = cand;
    else tm = prev;
    const ov = state.tmOverrides.find((o) => o.cycle === cycle && o.weekKey === wk.key);
    if (ov) tm = ov.tm;
    map.set(wk.key, tm);
    prev = tm;
    prevSource = work.source;
  }
  return map;
}

function firstSessionTsOfWeek(state: AppState, cycle: number, key: string): number | null {
  const ss = state.sessions.filter((s) => s.cycle === cycle && s.weekKey === key);
  if (!ss.length) return null;
  return Math.min(...ss.map((s) => s.startedAt));
}

/** TM for a session. During the calibration week the TM follows the live working e1RM. */
export function tmFor(state: AppState, cycle: number, weekKey: string, atTs = Infinity): number {
  const weeks = weeksFor(state, cycle);
  const ov = state.tmOverrides.find((o) => o.cycle === cycle && o.weekKey === weekKey);
  if (ov) return ov.tm;
  if (weeks[0]?.key === weekKey && weeks[0].base === 1) {
    return floorTo(workingE1RM(state, atTs).value * TM_FRACTION, state.settings.benchIncrement);
  }
  return tmTable(state, cycle).get(weekKey) ?? floorTo(workingE1RM(state).value * TM_FRACTION, state.settings.benchIncrement);
}

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------

export interface PlannedSet {
  w: number | null;
  r: number;
  rpe?: number;
  cap?: number;
  kind: SetLog['kind'];
  label: string;
}

export interface ExPlan {
  slot: string;
  exerciseId: string;
  role: SlotRx['role'];
  rest: number;
  rx: Rx;
  purpose: string;
  note?: string;
  sets: PlannedSet[];
  /** Why these numbers: shown under the exercise. */
  reasons: string[];
  summary: string;
  hold: boolean;
  volumeDay: boolean;
}

export interface Ctx {
  state: AppState;
  cycle: number;
  week: WeekDef;
  /** Only sessions closed before this moment inform the prescription. */
  atTs: number;
  excludeSessionId?: string;
}

export function incFor(state: AppState, exerciseId: string): number {
  if (BENCH_FAMILY.has(exerciseId) && EXERCISES[exerciseId]?.equipment === 'barbell') return state.settings.benchIncrement;
  return EXERCISES[exerciseId]?.increment ?? 2.5;
}

/** Prior logs of an exercise, newest first, from closed sessions only. */
export function historyLogs(ctx: Ctx, exerciseId: string): { s: Session; ex: ExLog }[] {
  const out: { s: Session; ex: ExLog }[] = [];
  for (const s of ctx.state.sessions) {
    if (!s.completedAt || s.skipped || s.id === ctx.excludeSessionId) continue;
    if (s.completedAt >= ctx.atTs) continue;
    for (const ex of s.ex) {
      if (ex.exerciseId === exerciseId && ex.sets.some((x) => x.done && x.w != null)) out.push({ s, ex });
    }
  }
  return out.sort((a, b) => (b.s.completedAt ?? 0) - (a.s.completedAt ?? 0));
}

export function resolveExercise(state: AppState, slot: SlotRx): string {
  const swap = state.swaps[slot.slot];
  if (swap && EXERCISES[swap]) return swap;
  return slot.exerciseId;
}

export function planDay(ctx: Ctx, day: 1 | 2 | 3 | 4): ExPlan[] {
  return buildDay(ctx.week, day).map((slot) => planSlot(ctx, { ...slot, exerciseId: resolveExercise(ctx.state, slot) }));
}

export function planSlot(ctx: Ctx, slot: SlotRx): ExPlan {
  const { state } = ctx;
  const ex = slot.exerciseId;
  const inc = incFor(state, ex);
  const reasons: string[] = [];
  const sets: PlannedSet[] = [];
  const rx = slot.rx;
  let summary = '';
  let hold = false;
  let volumeDay = false;

  if (rx.kind === 'topset') {
    const work = workingE1RM(state, ctx.atTs);
    const top = roundTo(work.value * rpePercent(rx.reps, rx.rpe), inc);
    const bo = roundTo(top * rx.backoffPct, inc);
    sets.push({ w: top, r: rx.reps, rpe: rx.rpe, kind: 'top', label: 'Top' });
    for (let i = 0; i < rx.backoffSets; i++) sets.push({ w: bo, r: rx.backoffReps, cap: rx.backoffRpeCap, kind: 'backoff', label: `B${i + 1}` });
    summary = `1×${rx.reps} @ RPE ${rx.rpe}, then ${rx.backoffSets}×${rx.backoffReps} at ${Math.round(rx.backoffPct * 100)}% of the top set`;
    reasons.push(
      work.source === 'initial'
        ? `Suggested top set comes from your unverified ${fmtKg(work.value)} kg estimate. Go by RPE, not the number.`
        : `Working e1RM ${fmtKg(work.value)} kg × ${Math.round(rpePercent(rx.reps, rx.rpe) * 1000) / 10}% (${rx.reps} reps @ RPE ${rx.rpe} on the RPE chart).`
    );
    reasons.push('Back-offs update from the top set you actually log. Top set over target RPE by 1 or more: back-offs drop another 5% and lose a set.');
  } else if (rx.kind === 'pctTM') {
    const tm = tmFor(state, ctx.cycle, ctx.week.key, ctx.atTs);
    let w = roundTo(tm * rx.pct, inc);
    hold = rx.rpeCap < 7;
    volumeDay = !!rx.volumeDay;
    reasons.push(`Training max ${fmtKg(tm)} kg × ${Math.round(rx.pct * 1000) / 10}% = ${fmtKg(tm * rx.pct)} kg, rounded to your ${fmtKg(inc)} kg jumps.`);
    if (!hold) {
      const adj = straightSetModifier(ctx, slot.slot, ex, inc);
      if (adj.delta !== 0) {
        w = Math.max(inc, roundTo(w + adj.delta, inc));
        reasons.push(adj.reason);
      }
    }
    for (let i = 0; i < rx.sets; i++) sets.push({ w, r: rx.reps, cap: rx.rpeCap, kind: 'work', label: `${i + 1}` });
    summary = `${rx.sets}×${rx.reps} at ${Math.round(rx.pct * 1000) / 10}% TM, stop if RPE goes over ${rx.rpeCap}`;
    reasons.push('A set that misses reps or lands more than half a point over the cap cuts the remaining sets by 5%.');
  } else if (rx.kind === 'rpeLoad') {
    const r = rpeLoadSuggestion(ctx, ex, rx.reps, rx.rpe, inc);
    for (let i = 0; i < rx.sets; i++) sets.push({ w: r.w, r: rx.reps, rpe: rx.rpe, kind: 'work', label: `${i + 1}` });
    summary = `${rx.sets}×${rx.reps} @ RPE ${rx.rpe}`;
    reasons.push(r.reason);
    hold = rx.rpe < 7;
  } else if (rx.kind === 'double') {
    const d = doubleProgression(ctx, ex, rx, inc);
    hold = !!rx.hold;
    for (let i = 0; i < rx.sets; i++) sets.push({ w: d.w, r: d.reps, rpe: rx.rpe, kind: 'work', label: `${i + 1}` });
    summary = `${rx.sets}×${rx.lo}-${rx.hi} @ RPE ${rx.rpe}`;
    reasons.push(d.reason);
  } else if (rx.kind === 'test') {
    const work = workingE1RM(state, ctx.atTs);
    const att = testAttempts(work.value, inc);
    att.forEach((w, i) => sets.push({ w, r: 1, kind: 'attempt', label: `A${i + 1}` }));
    summary = 'Three single attempts. Paused, competition style.';
    hold = true;
    reasons.push(
      `Opener about 92% of your working e1RM (${fmtKg(work.value)} kg). Attempts 2 and 3 are recalculated from how the previous attempt moved.`
    );
  }

  return {
    slot: slot.slot,
    exerciseId: ex,
    role: slot.role,
    rest: slot.rest,
    rx,
    purpose: slot.purpose,
    note: slot.note,
    sets,
    reasons,
    summary,
    hold,
    volumeDay
  };
}

/**
 * Session-to-session adjustment for percentage work (volume day and paused bench).
 * Clearly easy last time: +1 jump. Missed reps or well over the cap: -5%. Otherwise: as planned.
 */
export function straightSetModifier(ctx: Ctx, slot: string, exerciseId: string, inc: number): { delta: number; reason: string } {
  const prior = historyLogs(ctx, exerciseId).find((h) => h.ex.slot === slot && !h.ex.hold && h.s.cycle === ctx.cycle);
  if (!prior) return { delta: 0, reason: '' };
  const done = prior.ex.sets.filter((s) => s.done);
  if (!done.length) return { delta: 0, reason: '' };
  const missed = prior.ex.sets.some((s) => s.done && s.r != null && s.r < s.tr) || done.length < prior.ex.sets.length;
  const cap = prior.ex.sets[0].cap ?? 8;
  const rpes = done.map((s) => s.rpe).filter((x): x is number => x != null);
  const maxRpe = rpes.length ? Math.max(...rpes) : null;
  const w = done[0].w ?? 0;
  if (missed || (maxRpe != null && maxRpe >= cap + 1)) {
    return { delta: -Math.max(inc, roundTo(w * 0.05, inc)), reason: 'Last time this slot missed reps or ran well over the RPE cap, so today is about 5% lighter.' };
  }
  if (maxRpe != null && maxRpe <= cap - 1.5) {
    return { delta: Math.max(inc, 2.5), reason: `Last time every set was at least 1.5 RPE under the cap, so today is +${fmtKg(Math.max(inc, 2.5))} kg.` };
  }
  return { delta: 0, reason: '' };
}

/** Squat and deadlift: load from the lift's own recent e1RM and today's reps and RPE target. */
export function rpeLoadSuggestion(ctx: Ctx, exerciseId: string, reps: number, rpe: number, inc: number): { w: number | null; reason: string } {
  const hist = historyLogs(ctx, exerciseId);
  for (const h of hist.slice(0, 3)) {
    let best = 0;
    let top = 0;
    for (const s of h.ex.sets) {
      if (!s.done || !s.w || s.r == null) continue;
      top = Math.max(top, s.w);
      if (s.r < s.tr) {
        // Missed reps: treat as a set to failure with the reps achieved.
        best = Math.max(best, s.r > 0 ? e1rmFromRpe(s.w, s.r, 10) : s.w);
        continue;
      }
      if (s.rpe != null && s.rpe < 7) continue;
      best = Math.max(best, estimateSet(s.w, s.r, s.rpe ?? 8));
    }
    if (best > 0) {
      let w = roundTo(best * rpePercent(reps, rpe), inc);
      const capUp = top + 5;
      if (w > capUp) w = roundTo(capUp, inc);
      return {
        w,
        reason: `Recent ${EXERCISES[exerciseId]?.name.toLowerCase() ?? 'lift'} e1RM ${fmtKg(best)} kg × ${Math.round(rpePercent(reps, rpe) * 1000) / 10}% for ${reps} @ RPE ${rpe}${w === roundTo(capUp, inc) && best * rpePercent(reps, rpe) > capUp ? ' (capped at +5 kg over last time)' : ''}.`
      };
    }
  }
  return { w: null, reason: `Calibration: warm up in small jumps and settle on a weight that lands at RPE ${rpe} for ${reps}. The app learns from what you log.` };
}

export function doubleProgression(
  ctx: Ctx,
  exerciseId: string,
  rx: Extract<Rx, { kind: 'double' }>,
  inc: number
): { w: number | null; reps: number; reason: string } {
  const all = historyLogs(ctx, exerciseId);
  const progressive = all.filter((h) => !h.ex.hold);
  const bw = EXERCISES[exerciseId]?.equipment === 'bodyweight';
  const fallbackW = bw ? 0 : null;

  const lastAny = all[0];
  if (rx.hold) {
    if (!lastAny) return { w: fallbackW, reps: rx.lo, reason: 'Light week: pick an easy load and stop well short of failure.' };
    const w = topWeight(lastAny.ex);
    return { w, reps: rx.lo, reason: `Light week: same load as last time (${fmtKg(w)} kg), fewer sets, RPE ${rx.rpe}.` };
  }
  const last = progressive[0];
  if (!last) {
    if (rx.startPctTM) {
      const tm = tmFor(ctx.state, ctx.cycle, ctx.week.key, ctx.atTs);
      const w = floorTo(tm * rx.startPctTM, inc);
      return { w, reps: rx.lo, reason: `First time: starting guess is ${Math.round(rx.startPctTM * 100)}% of your bench TM. Adjust after set 1 to land at RPE ${rx.rpe}.` };
    }
    return {
      w: fallbackW,
      reps: rx.hi,
      reason: `Calibration: pick a load you can lift for about ${rx.hi} reps at RPE ${rx.rpe} (${10 - rx.rpe} reps left). Your first log becomes the baseline.`
    };
  }
  const w = topWeight(last.ex);
  const done = last.ex.sets.filter((s) => s.done && s.w === w);
  const reps = done.map((s) => s.r ?? 0);
  const rpes = done.map((s) => s.rpe).filter((x): x is number => x != null);
  const maxRpe = rpes.length ? Math.max(...rpes) : null;
  const plannedSets = last.ex.sets.length;
  const allTop = done.length >= plannedSets && reps.every((r) => r >= rx.hi);
  if (allTop && (maxRpe == null || maxRpe <= rx.rpe + 0.5)) {
    if (inc === 0) return { w, reps: rx.hi, reason: 'Top of the range on every set: add a harder variation or extra load when you can.' };
    return { w: roundTo(w + inc, inc), reps: rx.lo, reason: `Hit ${rx.hi} reps on every set last time: +${fmtKg(inc)} kg, back to ${rx.lo} reps.` };
  }
  if (reps.some((r) => r < rx.lo) || (maxRpe != null && maxRpe >= rx.rpe + 1.5)) {
    const nw = inc === 0 ? w : Math.max(0, roundTo(w - Math.max(inc, w * 0.05), inc));
    return { w: nw, reps: rx.lo, reason: `Last time fell under ${rx.lo} reps or ran far over RPE ${rx.rpe}: slightly lighter today.` };
  }
  const best = Math.max(...reps);
  return { w, reps: Math.min(rx.hi, best + 1), reason: `Same load (${fmtKg(w)} kg), aim for one more rep than last time. Add load once every set reaches ${rx.hi}.` };
}

function topWeight(ex: ExLog): number {
  const ws = ex.sets.filter((s) => s.done && s.w != null).map((s) => s.w as number);
  if (!ws.length) return 0;
  // The weight used for the most sets; ties go to the heavier load.
  const count = new Map<number, number>();
  ws.forEach((w) => count.set(w, (count.get(w) ?? 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

export function testAttempts(e1: number, inc: number): number[] {
  return [roundTo(e1 * 0.92, inc), roundTo(e1 * 0.97, inc), roundTo(e1 * 1.0, inc)];
}

/** Next attempt from the previous one. Returns null when another attempt is not advisable. */
export function nextAttempt(prevW: number, made: boolean, rpe: number | null, inc: number, attemptNo: 2 | 3, goal = 100): { w: number | null; reason: string } {
  if (!made) return { w: attemptNo === 2 ? prevW : null, reason: attemptNo === 2 ? 'Missed: repeat the same weight once if it was a technical miss.' : 'Missed second attempt: stop here and record the opener as today\'s best.' };
  const r = rpe ?? 9;
  // The final attempt rounds down so the plan never overshoots. Both snap to the goal
  // when the jump would carry past it: securing 100 kg comes first.
  if (attemptNo === 2) {
    const jump = r <= 7.5 ? 0.06 : r <= 8 ? 0.05 : r <= 8.5 ? 0.04 : r <= 9 ? 0.03 : r <= 9.5 ? 0.02 : 0;
    if (jump === 0) return { w: null, reason: 'Opener was a max effort. Count it as your test result.' };
    let w = Math.max(prevW + inc, roundTo(prevW * (1 + jump), inc));
    if (prevW < goal && w >= goal) w = goal;
    return { w, reason: `Opener at RPE ${r}: about +${Math.round(jump * 100)}%.` };
  }
  const add = r <= 8 ? 5 : r <= 8.5 ? 3.75 : r <= 9 ? 2.5 : r <= 9.5 ? 1.25 : 0;
  if (add === 0) return { w: null, reason: 'Second attempt was RPE 10. A third attempt is unlikely to go up: you are done.' };
  let w = Math.max(prevW + inc, floorTo(prevW + add, inc));
  if (prevW < goal && w >= goal) w = goal;
  return { w, reason: `Second attempt at RPE ${r}: +${fmtKg(w - prevW)} kg.` };
}

/** Warm-up ramp for barbell main lifts. Not logged, just shown. */
export function warmups(firstWorkW: number | null, reps: number, isTest = false): { w: number; r: number }[] {
  if (!firstWorkW || firstWorkW < 40) return [];
  const steps: [number, number][] = isTest
    ? [[0.5, 5], [0.6, 3], [0.7, 2], [0.8, 1], [0.87, 1]]
    : reps <= 3
      ? [[0.45, 5], [0.6, 3], [0.72, 2], [0.82, 1], [0.9, 1]]
      : [[0.45, 5], [0.6, 3], [0.75, 2], [0.85, 1]];
  const out: { w: number; r: number }[] = [{ w: 20, r: 10 }];
  for (const [p, r] of steps) {
    const w = roundTo(firstWorkW * p, 2.5);
    if (w > out[out.length - 1].w && w < firstWorkW - 2) out.push({ w, r });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Live in-session adjustments
// ---------------------------------------------------------------------------

/**
 * After a set is logged, update the suggested load of the sets still to do.
 * Never touches sets the lifter already completed or edited by hand.
 */
export function adjustLive(ex: ExLog, rx: Rx | null, inc: number): ExLog {
  const sets = ex.sets.map((s) => ({ ...s }));
  if (rx?.kind === 'topset') {
    const top = sets[0];
    if (top?.done && top.w) {
      let pct = rx.backoffPct;
      let drop = 0;
      if (top.r != null && top.r < rx.reps) pct = Math.min(pct, 0.85);
      if (top.rpe != null && top.rpe >= rx.rpe + 1) {
        pct -= 0.05;
        drop = 1;
      }
      const bw = roundTo(top.w * pct, inc);
      let removed = 0;
      for (let i = sets.length - 1; i >= 1 && removed < drop; i--) {
        if (!sets[i].done && sets[i].kind === 'backoff') {
          sets.splice(i, 1);
          removed++;
        }
      }
      for (let i = 1; i < sets.length; i++) if (!sets[i].done && !sets[i].edited) sets[i].w = bw;
    }
    return { ...ex, sets };
  }
  if (rx?.kind === 'test') {
    for (let i = 1; i < sets.length; i++) {
      const prev = sets[i - 1];
      if (!prev.done || sets[i].done || sets[i].edited || !prev.w) continue;
      const n = nextAttempt(prev.w, (prev.r ?? 0) >= 1, prev.rpe, inc, (i + 1) as 2 | 3);
      sets[i].w = n.w;
    }
    return { ...ex, sets };
  }
  // Straight sets: struggle on the last completed set -> 5% off the remaining sets.
  for (let i = 1; i < sets.length; i++) {
    if (sets[i].done || sets[i].edited) continue;
    let j = i - 1;
    while (j >= 0 && !sets[j].done) j--;
    if (j < 0) continue;
    const last = sets[j];
    if (!last.w) continue;
    const cap = last.cap ?? last.trpe;
    const struggled =
      rx?.kind === 'double'
        ? last.rpe != null && last.trpe != null && last.rpe >= last.trpe + 1.5
        : (last.r != null && last.r < last.tr) || (cap != null && last.rpe != null && last.rpe > cap + 0.5);
    sets[i].w = struggled ? Math.max(0, roundTo(last.w * 0.95, inc || 1)) : last.w;
  }
  return { ...ex, sets };
}

export function plansToLogs(plans: ExPlan[]): ExLog[] {
  return plans.map((p) => ({
    slot: p.slot,
    exerciseId: p.exerciseId,
    rxKind: p.rx.kind,
    hold: p.hold,
    volumeDay: p.volumeDay,
    rxText: p.summary,
    sets: p.sets.map((s) => ({
      w: s.w,
      r: s.kind === 'attempt' ? 1 : s.r,
      rpe: null,
      done: false,
      kind: s.kind,
      tw: s.w,
      tr: s.r,
      trpe: s.rpe,
      cap: s.cap
    }))
  }));
}

export function todayISO(d = new Date()): string {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
