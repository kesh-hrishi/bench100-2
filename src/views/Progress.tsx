import { useState } from 'react';
import { EXERCISES } from '../program/exercises';
import { DAYS, GOAL_KG } from '../program/plan';
import { benchPoints, weeksFor } from '../engine/core';
import {
  bodyweightSeries,
  e1rmSeries,
  exerciseHistory,
  insights,
  loggedExercises,
  repPRs,
  weeklyVolume
} from '../engine/analytics';
import { useAppState } from '../engine/store';
import { fmtKg } from '../lib/rpe';
import { BarChart, C1, C2, LineChart } from '../ui/charts';
import { fmtDate } from '../ui/kit';
import { go } from '../ui/nav';

const dateFmt = (x: number) => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function Progress() {
  const state = useAppState();
  const series = e1rmSeries(state);
  const tested = benchPoints(state.sessions).filter((p) => p.tested);
  const vol = weeklyVolume(state);
  const bw = bodyweightSeries(state);
  const exIds = loggedExercises(state);
  const [exId, setExId] = useState<string>(exIds.includes('bench') ? 'bench' : exIds[0] ?? 'bench');
  const hist = exerciseHistory(state, exId);
  const prs = repPRs(state, exId);
  const ins = insights(state);
  const sessions = [...state.sessions].filter((s) => s.completedAt || s.skipped).sort((a, b) => (b.completedAt ?? b.startedAt) - (a.completedAt ?? a.startedAt));
  const [showAll, setShowAll] = useState(false);

  return (
    <div>
      <h1>Progress</h1>

      <div className="card">
        <h2>Bench estimated 1RM</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Dots: e1RM from each session's best set rated RPE 7 or higher. Line: the smoothed working e1RM that sets your loads. Diamonds: tested 1RMs.
        </p>
        <LineChart
          goal={GOAL_KG}
          xFormat={dateFmt}
          series={[
            {
              name: 'Session e1RM',
              color: '#7d8388',
              style: 'dots',
              points: series.map((p) => ({
                x: p.point.ts,
                y: p.point.e1rm,
                tip: `${fmtKg(p.point.e1rm, 1)} kg (${fmtKg(p.point.weight)}×${p.point.reps}${p.point.rpe != null ? ' @' + p.point.rpe : ''})`
              }))
            },
            {
              name: 'Working e1RM',
              color: C1,
              style: 'line',
              points: series.map((p) => ({ x: p.point.ts, y: p.working, tip: `${fmtKg(p.working, 1)} kg` }))
            },
            ...(tested.length
              ? [
                  {
                    name: 'Tested 1RM',
                    color: C2,
                    style: 'dots' as const,
                    marker: 'diamond' as const,
                    points: tested.map((p) => ({ x: p.ts, y: p.testedKg ?? p.e1rm, tip: `${fmtKg(p.testedKg)} kg tested` }))
                  }
                ]
              : [])
          ]}
        />
      </div>

      <div className="card">
        <h2>Coaching insights</h2>
        {ins.map((i) => (
          <div key={i.id} className={`insight ${i.level}`}>
            <b>{i.title}</b>
            <span>{i.body}</span>
          </div>
        ))}
        <p className="tiny muted">These notes come from your logged numbers only. They are training suggestions, not medical advice, and cannot detect injuries. Pain that changes how you move is a reason to stop and see a professional.</p>
      </div>

      <div className="card">
        <h2>Weekly bench volume</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Hard sets of bench and its variations per program week.</p>
        <BarChart bars={vol.map((v) => ({ label: v.label.replace(/^C\d+ /, ''), value: v.benchSets, tip: `${v.benchSets} sets · ${Math.round(v.benchTonnage)} kg moved` }))} />
      </div>

      <div className="card">
        <h2>Training load</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Total kg lifted per program week, all exercises (dumbbells count both hands).</p>
        <BarChart bars={vol.map((v) => ({ label: v.label.replace(/^C\d+ /, ''), value: Math.round(v.totalTonnage), tip: `${Math.round(v.totalTonnage).toLocaleString()} kg · ${v.totalSets} sets` }))} />
      </div>

      <div className="card">
        <h2>Bodyweight</h2>
        {bw.length ? (
          <LineChart xFormat={dateFmt} height={150} series={[{ name: 'Bodyweight', color: C1, style: 'line', points: bw.map((b) => ({ x: Date.parse(b.date + 'T12:00:00'), y: b.kg, tip: `${fmtKg(b.kg, 1)} kg` })) }]} />
        ) : (
          <div className="empty">Log bodyweight on the Home tab or at the top of a workout.</div>
        )}
      </div>

      <div className="card">
        <h2>Exercise history</h2>
        {exIds.length === 0 ? (
          <div className="empty">No exercises logged yet.</div>
        ) : (
          <>
            <select className="input" value={exId} onChange={(e) => setExId(e.target.value)} aria-label="Exercise">
              {exIds.map((id) => (
                <option key={id} value={id}>
                  {EXERCISES[id]?.name ?? id}
                </option>
              ))}
            </select>
            <div style={{ marginTop: 10 }}>
              <LineChart
                height={150}
                xFormat={dateFmt}
                series={[
                  {
                    name: 'Best set e1RM',
                    color: C1,
                    style: 'line',
                    points: hist.filter((h) => h.best).map((h) => ({ x: h.ts, y: h.best!.e1, tip: `${fmtKg(h.best!.e1, 1)} kg (${fmtKg(h.best!.w)}×${h.best!.r})` }))
                  }
                ]}
              />
            </div>
            <h3>Rep records</h3>
            {prs.length ? (
              <table className="t num">
                <thead>
                  <tr>
                    <th>Reps</th>
                    <th>Heaviest</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {prs.map((p) => (
                    <tr key={p.reps}>
                      <td>{p.reps}</td>
                      <td>{fmtKg(p.w)} kg</td>
                      <td>{fmtDate(p.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No records yet.</div>
            )}
            <h3>Sessions</h3>
            <table className="t num">
              <tbody>
                {[...hist].reverse().slice(0, 12).map((h, i) => (
                  <tr key={i}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(h.date)}</td>
                    <td className="small">{h.sets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="card">
        <h2>Workout log</h2>
        {sessions.length === 0 && <div className="empty">No workouts yet.</div>}
        {(showAll ? sessions : sessions.slice(0, 10)).map((s) => {
          const wk = weeksFor(state, s.cycle).findIndex((w) => w.key === s.weekKey) + 1;
          return (
            <button key={s.id} className="list-item" onClick={() => !s.skipped && go('train', { sessionId: s.id })}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  {DAYS.find((d) => d.day === s.day)?.title} · C{s.cycle} W{wk}
                </div>
                <div className="small muted">{fmtDate(s.date)}</div>
              </div>
              {s.skipped ? <span className="chip warn">skipped</span> : <span className="small muted">{s.ex.reduce((t, e) => t + e.sets.filter((x) => x.done).length, 0)} sets</span>}
            </button>
          );
        })}
        {sessions.length > 10 && !showAll && (
          <button className="btn sm ghost" onClick={() => setShowAll(true)}>
            Show all {sessions.length}
          </button>
        )}
      </div>
    </div>
  );
}
