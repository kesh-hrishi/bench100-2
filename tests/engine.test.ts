import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brzycki, e1rmFromRpe, epley, rpePercent, roundTo } from '../src/lib/rpe';
import {
  adjustLive,
  benchPointForSession,
  nextAttempt,
  nextPosition,
  planDay,
  tmFor,
  tmTable,
  weekByKey,
  weeksFor,
  workingE1RM
} from '../src/engine/core';
import { insights, weeklyVolume } from '../src/engine/analytics';
import {
  __setState,
  completeOnboarding,
  finishSession,
  getState,
  insertDeloadAfterCurrent,
  startSession,
  updateSet
} from '../src/engine/store';
import { emptyState } from '../src/engine/types';
import { buildDay, baseWeek } from '../src/program/plan';

let clock = Date.parse('2027-01-04T08:00:00Z');
function tick(hours = 24) {
  clock += hours * 3600000;
  vi.setSystemTime(clock);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  clock = Date.parse('2027-01-04T08:00:00Z');
  vi.setSystemTime(clock);
  __setState(emptyState());
  completeOnboarding({ initialE1RM: 90, benchIncrement: 2.5, bodyweight: 80 });
});
afterEach(() => vi.useRealTimers());

/** Log every set of a session as prescribed with a given RPE per exercise (default 8). */
function doSession(day: 1 | 2 | 3 | 4, opts: { rpe?: Record<string, number>; weights?: Record<string, number>; reps?: Record<string, number> } = {}) {
  const pos = nextPosition(getState())!;
  expect(pos.day).toBe(day);
  const id = startSession(getState().cycle, pos.week.key, day);
  const s = getState().sessions.find((x) => x.id === id)!;
  s.ex.forEach((ex, ei) => {
    for (let si = 0; si < getState().sessions.find((x) => x.id === id)!.ex[ei].sets.length; si++) {
      const cur = getState().sessions.find((x) => x.id === id)!.ex[ei].sets[si];
      const w = opts.weights?.[ex.slot] ?? cur.w ?? 20;
      updateSet(id, ei, si, {
        w,
        r: opts.reps?.[ex.slot] ?? cur.r ?? cur.tr,
        rpe: opts.rpe?.[ex.slot] ?? 8,
        done: true
      });
    }
  });
  tick(1);
  finishSession(id);
  tick(23);
  return id;
}

describe('RPE and 1RM maths', () => {
  it('matches the RTS chart at known cells', () => {
    expect(rpePercent(1, 10)).toBeCloseTo(1, 5);
    expect(rpePercent(5, 8)).toBeCloseTo(0.811, 3);
    expect(rpePercent(3, 8)).toBeCloseTo(0.863, 3);
    expect(rpePercent(2, 9.5)).toBeCloseTo(0.939, 3);
    expect(rpePercent(1, 8)).toBeCloseTo(0.922, 3);
  });
  it('computes Epley and Brzycki', () => {
    expect(epley(100, 5)).toBeCloseTo(116.67, 1);
    expect(brzycki(100, 5)).toBeCloseTo(112.5, 1);
    expect(epley(100, 1)).toBe(100);
    expect(brzycki(100, 10)).toBeCloseTo(epley(100, 10), 0);
  });
  it('estimates e1RM from an RPE-rated set', () => {
    expect(e1rmFromRpe(72.5, 5, 8)).toBeCloseTo(89.4, 1);
  });
  it('rounds to available jumps', () => {
    expect(roundTo(73, 2.5)).toBe(72.5);
    expect(roundTo(73.2, 1.25)).toBe(73.75);
    expect(roundTo(73.1, 1.25)).toBe(72.5);
    expect(roundTo(73, 0.5)).toBe(73);
  });
});

describe('program structure', () => {
  it('has 16 base weeks with bench three times a week outside test week', () => {
    const weeks = weeksFor(getState(), 1);
    expect(weeks).toHaveLength(16);
    for (const w of weeks.slice(0, 15)) {
      const benchDays = ([1, 2, 3, 4] as const).filter((d) =>
        buildDay(w, d).some((s) => ['bench', 'paused_bench'].includes(s.exerciseId))
      );
      expect(benchDays).toEqual([1, 2, 4]);
    }
    expect(buildDay(baseWeek(16), 1)[0].rx.kind).toBe('test');
  });
  it('trains every major muscle group each normal week', () => {
    const w = baseWeek(3);
    const ids = ([1, 2, 3, 4] as const).flatMap((d) => buildDay(w, d).map((s) => s.exerciseId));
    for (const id of ['bench', 'cs_row', 'lat_pulldown', 'cable_row', 'db_ohp', 'lateral_raise', 'rear_delt_fly', 'ez_curl', 'hammer_curl', 'oh_triceps_ext', 'pushdown', 'wrist_curl', 'squat', 'leg_press', 'hack_squat', 'leg_extension', 'rdl', 'leg_curl', 'deadlift', 'hip_thrust', 'standing_calf', 'seated_calf', 'cable_crunch', 'hanging_leg_raise']) {
      expect(ids).toContain(id);
    }
  });
});

describe('calibration and autoregulation', () => {
  it('starts from the unverified estimate and labels it', () => {
    const w = workingE1RM(getState());
    expect(w.source).toBe('initial');
    const week = weekByKey(getState(), 1, 'b1')!;
    const plan = planDay({ state: getState(), cycle: 1, week, atTs: Date.now() }, 1);
    const bench = plan[0];
    expect(bench.sets[0].kind).toBe('top');
    expect(bench.sets[0].w).toBe(72.5); // 90 x 81.1% = 73 -> 72.5
    expect(bench.sets[1].w).toBe(65); // 72.5 x 0.9 = 65.25 -> 65
    expect(bench.reasons[0]).toMatch(/unverified/);
  });

  it('replaces the estimate with the logged top set and does not trust the 90 kg guess', () => {
    // Lifter is actually weaker: 72.5 x 5 felt like RPE 9.5
    doSession(1, { rpe: { 'd1.bench': 9.5 } });
    const w = workingE1RM(getState());
    expect(w.source).toBe('logged');
    expect(w.value).toBeCloseTo(e1rmFromRpe(72.5, 5, 9.5), 3);
    expect(w.value).toBeLessThan(86);
  });

  it('cuts back-offs when the top set overshoots RPE', () => {
    const id = startSession(1, 'b1', 1);
    updateSet(id, 0, 0, { w: 72.5, r: 5, rpe: 9.5, done: true });
    const ex = getState().sessions.find((s) => s.id === id)!.ex[0];
    // 3 back-offs planned, one removed, the rest at 85% of 72.5 = 61.6 -> 62.5
    expect(ex.sets.filter((s) => s.kind === 'backoff')).toHaveLength(2);
    expect(ex.sets[1].w).toBe(62.5);
  });

  it('cuts remaining straight sets by 5% after a missed rep', () => {
    const ex = {
      slot: 'x',
      exerciseId: 'bench',
      rxKind: 'pctTM',
      rxText: '',
      sets: [
        { w: 75, r: 3, rpe: 9, done: true, kind: 'work' as const, tw: 75, tr: 5, cap: 8 },
        { w: 75, r: 5, rpe: null, done: false, kind: 'work' as const, tw: 75, tr: 5, cap: 8 }
      ]
    };
    const out = adjustLive(ex, { kind: 'pctTM', sets: 2, reps: 5, pct: 0.8, rpeCap: 8 }, 2.5);
    expect(out.sets[1].w).toBe(72.5);
  });

  it('never increases load just because a session was completed', () => {
    // Log everything, but at RPEs well above target: loads must not go up.
    doSession(1, { rpe: { 'd1.bench': 9.5 } });
    doSession(2, { rpe: { 'd2.paused': 9 } });
    doSession(3);
    // Friday volume: missed reps
    const pos = nextPosition(getState())!;
    const week = pos.week;
    const before = planDay({ state: getState(), cycle: 1, week, atTs: Date.now() }, 4)[0].sets[0].w!;
    doSession(4, { rpe: { 'd4.bench': 9.5 }, reps: { 'd4.bench': 4 } });
    const w2 = weekByKey(getState(), 1, 'b2')!;
    const after = planDay({ state: getState(), cycle: 1, week: w2, atTs: Date.now() }, 4)[0];
    // Week 2 is 80% vs 77.5% in week 1 but the miss triggers a 5% cut and the e1RM came down.
    expect(after.sets[0].w!).toBeLessThanOrEqual(before + 2.5);
    expect(after.reasons.join(' ')).toMatch(/5% lighter/);
  });

  it('caps week-to-week training max rises at 2.5 kg after calibration', () => {
    doSession(1, { rpe: { 'd1.bench': 8 } });
    doSession(2);
    doSession(3);
    doSession(4);
    const tm1 = tmTable(getState(), 1).get('b2')!;
    // Week 2: a huge top set (75 x 5 @ 6 -> e1RM ~ 96.5)
    doSession(1, { rpe: { 'd1.bench': 6 }, weights: { 'd1.bench': 75 } });
    doSession(2);
    doSession(3);
    doSession(4);
    const tm3 = tmTable(getState(), 1).get('b3')!;
    expect(tm3 - tm1).toBeLessThanOrEqual(2.5);
    expect(tmFor(getState(), 1, 'b3')).toBe(tm3);
  });
});

describe('accessory double progression', () => {
  it('asks for calibration first, then adds load only after the top of the range', () => {
    const week = weekByKey(getState(), 1, 'b1')!;
    let plan = planDay({ state: getState(), cycle: 1, week, atTs: Date.now() }, 1);
    const row = plan.find((p) => p.slot === 'd1.row')!;
    expect(row.sets[0].w).toBeNull();
    expect(row.reasons[0]).toMatch(/Calibration/);

    doSession(1, { weights: { 'd1.row': 60 }, reps: { 'd1.row': 8 }, rpe: { 'd1.row': 8 } });
    doSession(2);
    doSession(3);
    doSession(4);
    const w2 = weekByKey(getState(), 1, 'b2')!;
    plan = planDay({ state: getState(), cycle: 1, week: w2, atTs: Date.now() }, 1);
    const row2 = plan.find((p) => p.slot === 'd1.row')!;
    expect(row2.sets[0].w).toBe(60);
    expect(row2.sets[0].r).toBe(9);

    doSession(1, { weights: { 'd1.row': 60 }, reps: { 'd1.row': 10 }, rpe: { 'd1.row': 8 } });
    doSession(2);
    doSession(3);
    doSession(4);
    const w3 = weekByKey(getState(), 1, 'b3')!;
    plan = planDay({ state: getState(), cycle: 1, week: w3, atTs: Date.now() }, 1);
    const row3 = plan.find((p) => p.slot === 'd1.row')!;
    expect(row3.sets[0].w).toBe(62.5);
    expect(row3.sets[0].r).toBe(6);
  });
});

describe('testing', () => {
  it('builds attempts from the previous attempt and steers to 100 kg when close', () => {
    expect(nextAttempt(92.5, true, 8, 2.5, 2).w).toBe(97.5);
    expect(nextAttempt(97.5, true, 8.5, 2.5, 3).w).toBe(100);
    expect(nextAttempt(97.5, true, 10, 2.5, 3).w).toBeNull();
    expect(nextAttempt(92.5, false, null, 2.5, 3).w).toBeNull();
  });
  it('records a successful attempt as a tested 1RM, separate from estimates', () => {
    const p = benchPointForSession({
      id: 't',
      cycle: 1,
      weekKey: 'b16',
      day: 1,
      date: '2027-04-19',
      startedAt: 1,
      completedAt: 2,
      ex: [
        {
          slot: 'd1.bench',
          exerciseId: 'bench',
          rxKind: 'test',
          rxText: '',
          sets: [
            { w: 92.5, r: 1, rpe: 8, done: true, kind: 'attempt', tw: 92.5, tr: 1 },
            { w: 97.5, r: 1, rpe: 9, done: true, kind: 'attempt', tw: 97.5, tr: 1 },
            { w: 100, r: 0, rpe: null, done: true, kind: 'attempt', tw: 100, tr: 1 }
          ]
        }
      ]
    })!;
    expect(p.tested).toBe(true);
    expect(p.testedKg).toBe(97.5);
  });
});

describe('schedule changes, insights and backup', () => {
  it('inserts a deload after the current week without disturbing logged weeks', () => {
    doSession(1);
    insertDeloadAfterCurrent();
    const keys = weeksFor(getState(), 1).map((w) => w.key);
    expect(keys.slice(0, 3)).toEqual(['b1', 'x1', 'b2']);
    expect(keys).toHaveLength(17);
  });

  it('produces insights and weekly volume from real logs only', () => {
    expect(insights(getState())[0].id).toBe('start');
    doSession(1);
    doSession(2);
    const v = weeklyVolume(getState());
    expect(v[0].benchSets).toBe(4 + 3 + 3); // top + 3 back-offs, CG bench 3, paused 3
  });

});
