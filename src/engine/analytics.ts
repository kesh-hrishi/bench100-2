import { EXERCISES } from '../program/exercises';
import { GOAL_KG } from '../program/plan';
import { estimateSet, fmtKg } from '../lib/rpe';
import {
  BENCH_FAMILY,
  benchPoints,
  currentWeek,
  weekByKey,
  weeksFor,
  workingFromPoints,
  type BenchPoint
} from './core';
import type { AppState, Session } from './types';

const DAY = 86400000;

export function closedSessions(state: AppState): Session[] {
  return state.sessions.filter((s) => s.completedAt && !s.skipped).sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0));
}

/** Working e1RM after each qualifying session: the smoothed trend line. */
export function e1rmSeries(state: AppState): { point: BenchPoint; working: number }[] {
  const pts = benchPoints(state.sessions);
  return pts.map((p, i) => ({ point: p, working: workingFromPoints(pts.slice(0, i + 1), state.settings.initialE1RM).value }));
}

export interface WeekVolume {
  label: string;
  cycle: number;
  weekKey: string;
  benchSets: number;
  benchTonnage: number;
  totalTonnage: number;
  totalSets: number;
}

/** Per program week: hard bench-family sets (RPE 6+ or unrated working sets) and tonnage. */
export function weeklyVolume(state: AppState): WeekVolume[] {
  const map = new Map<string, WeekVolume>();
  const order: string[] = [];
  for (const s of closedSessions(state)) {
    const id = `${s.cycle}:${s.weekKey}`;
    if (!map.has(id)) {
      const weeks = weeksFor(state, s.cycle);
      const idx = weeks.findIndex((w) => w.key === s.weekKey);
      map.set(id, { label: `C${s.cycle} W${idx + 1}`, cycle: s.cycle, weekKey: s.weekKey, benchSets: 0, benchTonnage: 0, totalTonnage: 0, totalSets: 0 });
      order.push(id);
    }
    const v = map.get(id)!;
    for (const ex of s.ex) {
      for (const set of ex.sets) {
        if (!set.done || set.r == null || set.r < 1) continue;
        const ton = (set.w ?? 0) * set.r * (EXERCISES[ex.exerciseId]?.loadNote === 'per hand' ? 2 : 1);
        v.totalSets++;
        v.totalTonnage += ton;
        if (BENCH_FAMILY.has(ex.exerciseId) && (set.rpe == null || set.rpe >= 6)) {
          v.benchSets++;
          v.benchTonnage += ton;
        }
      }
    }
  }
  return order.map((k) => map.get(k)!);
}

export interface ExerciseSession {
  date: string;
  ts: number;
  best: { w: number; r: number; rpe: number | null; e1: number } | null;
  sets: string;
}

export function exerciseHistory(state: AppState, exerciseId: string): ExerciseSession[] {
  const out: ExerciseSession[] = [];
  for (const s of closedSessions(state)) {
    for (const ex of s.ex) {
      if (ex.exerciseId !== exerciseId) continue;
      const done = ex.sets.filter((x) => x.done && x.r != null && x.r > 0);
      if (!done.length) continue;
      let best: ExerciseSession['best'] = null;
      for (const d of done) {
        const e1 = estimateSet(d.w ?? 0, d.r ?? 0, d.rpe);
        if (!best || e1 > best.e1) best = { w: d.w ?? 0, r: d.r ?? 0, rpe: d.rpe, e1 };
      }
      out.push({
        date: s.date,
        ts: s.completedAt ?? s.startedAt,
        best,
        sets: done.map((d) => `${fmtKg(d.w ?? 0)}×${d.r}${d.rpe != null ? '@' + d.rpe : ''}`).join(', ')
      });
    }
  }
  return out;
}

export function loggedExercises(state: AppState): string[] {
  const ids = new Set<string>();
  for (const s of closedSessions(state)) for (const ex of s.ex) if (ex.sets.some((x) => x.done)) ids.add(ex.exerciseId);
  return [...ids].sort((a, b) => (EXERCISES[a]?.name ?? a).localeCompare(EXERCISES[b]?.name ?? b));
}

export interface RepPR {
  reps: number;
  w: number;
  date: string;
}

/** Heaviest completed load at each rep count (1 to 12) for an exercise. */
export function repPRs(state: AppState, exerciseId: string): RepPR[] {
  const best = new Map<number, RepPR>();
  for (const s of closedSessions(state)) {
    for (const ex of s.ex) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const set of ex.sets) {
        if (!set.done || !set.w || set.r == null || set.r < 1 || set.r > 12) continue;
        const cur = best.get(set.r);
        if (!cur || set.w > cur.w) best.set(set.r, { reps: set.r, w: set.w, date: s.date });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.reps - b.reps);
}

export function bodyweightSeries(state: AppState): { date: string; kg: number }[] {
  const map = new Map<string, number>();
  for (const b of state.bodyweights) map.set(b.date, b.kg);
  return [...map.entries()].map(([date, kg]) => ({ date, kg })).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Coaching insights. Rules over logged data only. No medical claims.
// ---------------------------------------------------------------------------

export type InsightLevel = 'good' | 'info' | 'watch' | 'act';

export interface Insight {
  id: string;
  level: InsightLevel;
  title: string;
  body: string;
}

export function insights(state: AppState, now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const series = e1rmSeries(state);
  const closed = closedSessions(state);

  if (closed.length === 0) {
    out.push({
      id: 'start',
      level: 'info',
      title: 'No training data yet',
      body: 'Insights appear once you log sessions. Week 1 is calibration: the first Monday top set replaces the 90 kg estimate with a real number.'
    });
    return out;
  }

  // 1. e1RM trend over ~4 weeks.
  if (series.length >= 3) {
    const last = series[series.length - 1];
    const ref = [...series].reverse().find((p) => last.point.ts - p.point.ts >= 21 * DAY) ?? series[0];
    const days = Math.max(1, (last.point.ts - ref.point.ts) / DAY);
    const delta = last.working - ref.working;
    const perWeek = (delta / days) * 7;
    if (days >= 10) {
      const toGoal = GOAL_KG - last.working;
      let body = `Working e1RM moved ${delta >= 0 ? '+' : ''}${fmtKg(delta, 1)} kg over ${Math.round(days)} days (${perWeek >= 0 ? '+' : ''}${fmtKg(perWeek, 2)} kg per week).`;
      if (toGoal <= 0) body += ' The estimate is at or above 100 kg. A tested single is still what counts.';
      else if (perWeek > 0.1) body += ` At this rate the estimate would reach 100 kg in about ${Math.ceil(toGoal / perWeek)} weeks. Rates usually slow over time, so treat this as a rough guide.`;
      else body += ' Progress is flat right now.';
      out.push({ id: 'trend', level: perWeek > 0.1 ? 'good' : 'watch', title: 'Bench strength trend', body });
    }
  }

  // 2. Plateau: working e1RM not higher than 3+ weeks ago, ignoring deload weeks.
  if (series.length >= 4) {
    const nonDeload = series.filter((p) => {
      const wk = weekByKey(state, p.point.cycle, p.point.weekKey);
      return wk && wk.phase !== 'Deload' && wk.phase !== 'Taper';
    });
    const last = nonDeload[nonDeload.length - 1];
    const old = last && [...nonDeload].reverse().find((p) => last.point.ts - p.point.ts >= 21 * DAY);
    if (last && old && last.working <= old.working + 0.25) {
      out.push({
        id: 'plateau',
        level: 'act',
        title: 'Possible plateau',
        body:
          'No rise in working e1RM for three or more weeks. Work through this list in order: 1) check sleep, food and bodyweight trend; 2) if heavy days feel heavier than the target RPE, insert a deload from the Plan tab; 3) if RPEs are on target or easy, keep going for two more weeks, since gains often come in steps; 4) still flat after that, swap the Tuesday paused bench for Spoto presses and the close-grip bench for Larsen presses for the next block.'
      });
    }
  }

  // 3. Heavy-day RPE drift (top sets vs target).
  const tops: { over: number }[] = [];
  for (const s of [...closed].reverse()) {
    for (const ex of s.ex) {
      if (ex.exerciseId !== 'bench' || ex.rxKind !== 'topset') continue;
      const t = ex.sets[0];
      if (t?.done && t.rpe != null && t.trpe != null) tops.push({ over: t.rpe - t.trpe });
    }
    if (tops.length >= 3) break;
  }
  if (tops.length >= 2) {
    const over = tops.filter((t) => t.over >= 1).length;
    const under = tops.filter((t) => t.over <= -1.5).length;
    if (over >= 2) {
      out.push({
        id: 'rpe-high',
        level: 'act',
        title: 'Top sets running heavy',
        body: 'Two of your last three top sets came in at least 1 RPE over target. The working e1RM has already come down with them. If the next one is also over target, take an early deload (Plan tab).'
      });
    } else if (under >= 2) {
      out.push({
        id: 'rpe-low',
        level: 'info',
        title: 'Top sets running light',
        body: 'Recent top sets were well under target RPE. That is fine: the suggested loads rise automatically as those sets raise your e1RM. Add weight within the session when the warm-ups move fast.'
      });
    }
  }

  // 4. Consistency over the last 28 days.
  const last28 = closed.filter((s) => now - (s.completedAt ?? 0) <= 28 * DAY).length;
  const skipped = state.sessions.filter((s) => s.skipped && now - s.startedAt <= 28 * DAY).length;
  out.push({
    id: 'consistency',
    level: last28 >= 14 ? 'good' : last28 >= 10 ? 'info' : 'watch',
    title: 'Consistency',
    body: `${last28} of the 16 planned sessions logged in the last 28 days${skipped ? `, ${skipped} skipped` : ''}. ${last28 >= 14 ? 'Excellent.' : last28 >= 10 ? 'Solid. Bench days matter most if a week gets busy.' : 'Missed bench sessions slow the e1RM trend more than anything else. Prioritise Monday and Friday.'}`
  });

  // 5. Weekly bench volume this week vs last.
  const vol = weeklyVolume(state);
  if (vol.length >= 2) {
    const a = vol[vol.length - 2];
    const b = vol[vol.length - 1];
    out.push({
      id: 'volume',
      level: 'info',
      title: 'Weekly bench volume',
      body: `${b.label}: ${b.benchSets} hard bench sets, ${Math.round(b.benchTonnage)} kg moved. ${a.label}: ${a.benchSets} sets, ${Math.round(a.benchTonnage)} kg.`
    });
  }

  // 6. Volume-day straight sets running over cap two sessions in a row.
  const vols: boolean[] = [];
  for (const s of [...closed].reverse()) {
    for (const ex of s.ex) {
      if (!ex.volumeDay) continue;
      const done = ex.sets.filter((x) => x.done);
      const cap = ex.sets[0]?.cap ?? 8;
      vols.push(done.some((x) => (x.rpe ?? 0) > cap + 0.5 || (x.r ?? 0) < x.tr) || done.length < ex.sets.length);
    }
    if (vols.length >= 2) break;
  }
  if (vols.length >= 2 && vols.every(Boolean)) {
    out.push({
      id: 'volume-hard',
      level: 'watch',
      title: 'Volume day is a struggle',
      body: 'The last two Friday sessions went over the RPE cap or missed reps. The next one is already 5% lighter. If it still grinds, consider an extra deload week.'
    });
  }

  // 7. Accessory stalls: same top weight and no extra reps three sessions running.
  const stalls: string[] = [];
  const byEx = new Map<string, { w: number; reps: number }[]>();
  for (const s of [...closed].reverse()) {
    for (const ex of s.ex) {
      if (ex.rxKind !== 'double' || ex.hold) continue;
      const done = ex.sets.filter((x) => x.done && x.w != null);
      if (!done.length) continue;
      const arr = byEx.get(ex.exerciseId) ?? [];
      if (arr.length < 3) arr.push({ w: Math.max(...done.map((d) => d.w ?? 0)), reps: done.reduce((t, d) => t + (d.r ?? 0), 0) });
      byEx.set(ex.exerciseId, arr);
    }
  }
  for (const [id, arr] of byEx) {
    if (arr.length === 3 && arr.every((x) => x.w === arr[0].w) && arr[0].reps <= arr[2].reps) stalls.push(EXERCISES[id]?.name ?? id);
  }
  if (stalls.length) {
    out.push({
      id: 'stalls',
      level: 'info',
      title: 'Accessories not moving',
      body: `No load or rep progress in three sessions: ${stalls.join(', ')}. Check that sets reach the target RPE, or swap to an alternative exercise from the exercise menu.`
    });
  }

  // 8. Bodyweight trend.
  const bw = bodyweightSeries(state);
  if (bw.length >= 3) {
    const last = bw[bw.length - 1];
    const ref = [...bw].reverse().find((b) => (Date.parse(last.date) - Date.parse(b.date)) / DAY >= 21) ?? bw[0];
    const d = last.kg - ref.kg;
    const days = (Date.parse(last.date) - Date.parse(ref.date)) / DAY;
    if (days >= 14) {
      out.push({
        id: 'bw',
        level: d < -1.5 ? 'watch' : 'info',
        title: 'Bodyweight',
        body: `${d >= 0 ? '+' : ''}${fmtKg(d, 1)} kg over ${Math.round(days)} days (now ${fmtKg(last.kg, 1)} kg).${d < -1.5 ? ' Strength gains on the bench are usually harder while losing weight. If 100 kg is the priority, aim to hold or slowly gain.' : ''}`
      });
    }
  }

  // 9. Where we are.
  const cw = currentWeek(state);
  out.push({
    id: 'phase',
    level: 'info',
    title: `Week ${cw.weekNo} of ${cw.total}: ${cw.week.title}`,
    body: cw.week.focus
  });

  return out;
}
