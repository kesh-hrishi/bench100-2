import { useState } from 'react';
import { DAYS, GOAL_KG, buildDay } from '../program/plan';
import { EXERCISES } from '../program/exercises';
import { bestTested, currentWeek, isClosed, nextPosition, tmFor, weeksFor, workingE1RM } from '../engine/core';
import { bodyweightSeries, closedSessions, e1rmSeries, insights } from '../engine/analytics';
import { setBodyweight, useAppState } from '../engine/store';
import { todayISO } from '../engine/core';
import { fmtKg } from '../lib/rpe';
import { C1, LineChart } from '../ui/charts';
import { fmtDate } from '../ui/kit';
import { go } from '../ui/nav';

const MILESTONES = [92.5, 95, 97.5, 100];

export function Home() {
  const state = useAppState();
  const work = workingE1RM(state);
  const tested = bestTested(state);
  const cw = currentWeek(state);
  const tm = tmFor(state, state.cycle, cw.week.key);
  const pos = nextPosition(state);
  const active = state.sessions.find((s) => s.cycle === state.cycle && !isClosed(s) && s.ex.length > 0);
  const series = e1rmSeries(state);
  const recent = closedSessions(state).slice(-4).reverse();
  const bw = bodyweightSeries(state);
  const ins = insights(state).filter((i) => i.id !== 'phase').slice(0, 3);
  const weeks = weeksFor(state, state.cycle);
  const upcoming = weeks.slice(cw.weekNo - 1).filter((w) => w.phase === 'Deload' || w.phase === 'Test' || w.phase === 'Taper').slice(0, 2);

  const lo = 80;
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (GOAL_KG - lo)) * 100));
  const first = series.length ? series[0].working : work.value;

  return (
    <div>
      <div className="spread">
        <h1>Bench 100</h1>
        <span className={`chip ph-${cw.week.phase}`} style={{ color: '#fff' }}>
          Week {cw.weekNo}/{cw.total} · {cw.week.title}
        </span>
      </div>

      <div className="card">
        <div className="spread" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="small muted">Estimated bench 1RM</div>
            <div className="hero num">
              {fmtKg(work.value, 1)}
              <small>kg</small>
            </div>
            <div className="tiny muted" style={{ marginTop: 2 }}>
              {work.source === 'initial'
                ? 'Unverified starting estimate. Replaced after your first Monday top set.'
                : work.source === 'tested'
                  ? 'From your latest tested single.'
                  : `Weighted from your last ${work.n} qualifying bench session${work.n > 1 ? 's' : ''}.`}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="small muted">Goal</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800 }} className="num">
              {GOAL_KG}
              <span className="muted small"> kg</span>
            </div>
          </div>
        </div>
        <div className="progress" aria-label={`Progress toward ${GOAL_KG} kg`}>
          <div className="fill" style={{ width: `${pct(work.value)}%` }} />
          {MILESTONES.map((m) => (
            <div key={m} className={`tick ${work.value >= m || (tested?.testedKg ?? 0) >= m ? 'hit' : ''}`} style={{ left: `${pct(m)}%` }}>
              <span className="num">{m}</span>
            </div>
          ))}
        </div>
        <div className="grid3">
          <div className="stat">
            <div className="v num">{fmtKg(tm)}</div>
            <div className="k">Training max</div>
          </div>
          <div className="stat">
            <div className="v num">{tested ? fmtKg(tested.testedKg) : '-'}</div>
            <div className="k">Best tested 1RM</div>
          </div>
          <div className="stat">
            <div className="v num">
              {series.length > 1 ? `${work.value - first >= 0 ? '+' : ''}${fmtKg(work.value - first, 1)}` : '-'}
            </div>
            <div className="k">e1RM change</div>
          </div>
        </div>
      </div>

      <div className="card">
        {active ? (
          <>
            <div className="small muted">Workout in progress</div>
            <h2 style={{ margin: '4px 0 10px' }}>
              {DAYS.find((d) => d.day === active.day)?.title} · started {new Date(active.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </h2>
            <button className="btn primary block" style={{ minHeight: 56 }} onClick={() => go('train', { sessionId: active.id })}>
              Continue workout
            </button>
          </>
        ) : pos ? (
          <>
            <div className="small muted">Next workout</div>
            <h2 style={{ margin: '4px 0 2px' }}>
              {DAYS.find((d) => d.day === pos.day)?.title} ({DAYS.find((d) => d.day === pos.day)?.weekday}) · Week {pos.weekNo}
            </h2>
            <p className="small muted" style={{ marginTop: 0 }}>
              {buildDay(pos.week, pos.day)
                .slice(0, 3)
                .map((s) => EXERCISES[state.swaps[s.slot] ?? s.exerciseId]?.name)
                .join(', ')}
              …
            </p>
            <button className="btn primary block" style={{ minHeight: 56 }} onClick={() => go('train')}>
              Open workout
            </button>
          </>
        ) : (
          <>
            <h2>Cycle {state.cycle} complete</h2>
            <button className="btn primary block" onClick={() => go('plan')}>
              Plan the next cycle
            </button>
          </>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>
          {cw.week.focus}
          {upcoming.length > 0 && (
            <>
              {' '}
              Coming up: {upcoming.map((w) => `${w.title} (week ${weeks.indexOf(w) + 1})`).join(', ')}.
            </>
          )}
        </p>
      </div>

      {series.length > 0 && (
        <div className="card">
          <div className="spread">
            <h2>Bench e1RM</h2>
            <button className="btn sm ghost" onClick={() => go('progress')}>
              More
            </button>
          </div>
          <LineChart
            height={150}
            goal={GOAL_KG}
            xFormat={(x) => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            series={[
              {
                name: 'Working e1RM',
                color: C1,
                style: 'line',
                points: series.map((p) => ({ x: p.point.ts, y: p.working, tip: `${fmtKg(p.working, 1)} kg` }))
              }
            ]}
          />
        </div>
      )}

      <div className="card">
        <h2>Coaching notes</h2>
        {ins.map((i) => (
          <div key={i.id} className={`insight ${i.level}`}>
            <b>{i.title}</b>
            <span>{i.body}</span>
          </div>
        ))}
        <button className="btn sm ghost" onClick={() => go('progress')}>
          All insights
        </button>
      </div>

      <BodyweightCard bw={bw} />

      <div className="card">
        <h2>Recent workouts</h2>
        {recent.length === 0 && <div className="empty">Nothing logged yet.</div>}
        {recent.map((s) => {
          const wk = weeksFor(state, s.cycle).findIndex((w) => w.key === s.weekKey) + 1;
          const bench = s.ex.find((e) => e.exerciseId === 'bench');
          const top = bench?.sets.filter((x) => x.done && x.w).sort((a, b) => (b.w ?? 0) - (a.w ?? 0))[0];
          return (
            <button key={s.id} className="list-item" onClick={() => go('train', { sessionId: s.id })}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  {DAYS.find((d) => d.day === s.day)?.title} · W{wk}
                </div>
                <div className="small muted">{fmtDate(s.date)}</div>
              </div>
              <div className="small num" style={{ textAlign: 'right' }}>
                {top ? `Bench ${fmtKg(top.w)}×${top.r}${top.rpe != null ? ' @' + top.rpe : ''}` : `${s.ex.reduce((t, e) => t + e.sets.filter((x) => x.done).length, 0)} sets`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BodyweightCard({ bw }: { bw: { date: string; kg: number }[] }) {
  const [val, setVal] = useState('');
  const last = bw[bw.length - 1];
  return (
    <div className="card">
      <div className="spread">
        <h2>Bodyweight</h2>
        <span className="num muted small">{last ? `${fmtKg(last.kg, 1)} kg · ${fmtDate(last.date)}` : 'not logged'}</span>
      </div>
      {bw.length > 1 && (
        <LineChart
          height={120}
          xFormat={(x) => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          series={[{ name: 'Bodyweight', color: C1, style: 'line', points: bw.map((b) => ({ x: Date.parse(b.date + 'T12:00:00'), y: b.kg, tip: `${fmtKg(b.kg, 1)} kg` })) }]}
        />
      )}
      <form
        className="row"
        style={{ marginTop: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          const v = parseFloat(val.replace(',', '.'));
          if (isFinite(v) && v > 20 && v < 400) {
            setBodyweight(todayISO(), v);
            setVal('');
          }
        }}
      >
        <input className="input num grow" inputMode="decimal" placeholder="Today's bodyweight, kg" value={val} onChange={(e) => setVal(e.target.value)} aria-label="Today's bodyweight in kg" />
        <button className="btn" type="submit">
          Log
        </button>
      </form>
    </div>
  );
}
