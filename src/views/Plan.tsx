import { useState } from 'react';
import { EXERCISES } from '../program/exercises';
import { DAYS, TM_FRACTION } from '../program/plan';
import { currentWeek, nextPosition, planDay, sessionFor, tmTable, weeksFor, workingE1RM } from '../engine/core';
import { insertDeloadAfterCurrent, removeInsert, setTmOverride, startNewCycle, useAppState } from '../engine/store';
import { fmtKg } from '../lib/rpe';
import { toast } from '../ui/kit';
import { go } from '../ui/nav';

export function Plan() {
  const state = useAppState();
  const weeks = weeksFor(state, state.cycle);
  const cw = currentWeek(state);
  const [open, setOpen] = useState<string | null>(cw.week.key);
  const [day, setDay] = useState<1 | 2 | 3 | 4>(1);
  const tms = tmTable(state, state.cycle);
  const done = !nextPosition(state);

  return (
    <div>
      <h1>Program · cycle {state.cycle}</h1>
      <div className="phase-strip" aria-label="Program phases">
        {weeks.map((w, i) => (
          <div key={w.key} className={`ph-${w.phase} ${w.key === cw.week.key ? 'cur' : ''}`} title={`Week ${i + 1}: ${w.title}`}>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="legend" style={{ marginBottom: 12 }}>
        {['Calibration', 'Accumulation', 'Deload', 'Intensification', 'Realization', 'Taper', 'Test'].map((p) => (
          <span key={p}>
            <i className={`ph-${p}`} />
            {p}
          </span>
        ))}
      </div>

      <div className="card">
        <div className="spread">
          <div>
            <div className="small muted">Current</div>
            <b>
              Week {cw.weekNo}: {cw.week.title}
            </b>
          </div>
          <button className="btn sm" onClick={() => go('train')}>
            Next workout
          </button>
        </div>
        <p className="small muted">{cw.week.focus}</p>
        <div className="row wrap">
          <button
            className="btn sm"
            onClick={() => {
              if (confirm('Add an extra deload week? If this week has not started yet, the deload starts now. Otherwise it follows this week. Later weeks move back by one.')) {
                insertDeloadAfterCurrent();
                toast('Extra deload week added.');
              }
            }}
          >
            Insert extra deload
          </button>
          {done && (
            <button
              className="btn sm primary"
              onClick={() => {
                if (confirm(`Start cycle ${state.cycle + 1}? Your history stays. The new cycle starts from your latest numbers.`)) startNewCycle();
              }}
            >
              Start cycle {state.cycle + 1}
            </button>
          )}
        </div>
      </div>

      {weeks.map((w, i) => {
        const isOpen = open === w.key;
        const doneCount = DAYS.filter((d) => sessionFor(state, state.cycle, w.key, d.day)?.completedAt).length;
        const ctx = { state, cycle: state.cycle, week: w, atTs: Date.now() };
        return (
          <div key={w.key} className="card" style={{ padding: 0 }}>
            <button className="list-item" style={{ padding: '12px 14px' }} onClick={() => setOpen(isOpen ? null : w.key)} aria-expanded={isOpen}>
              <div className="row grow">
                <span className={`chip ph-${w.phase}`} style={{ color: '#fff', minWidth: 30, justifyContent: 'center' }}>
                  {i + 1}
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>
                    {w.title}
                    {w.key === cw.week.key && <span className="chip accent" style={{ marginLeft: 6 }}>now</span>}
                  </div>
                  <div className="small muted">TM {fmtKg(tms.get(w.key))} kg</div>
                </div>
              </div>
              <span className="small muted num">{doneCount}/4</span>
            </button>
            {isOpen && (
              <div style={{ padding: '0 14px 14px' }}>
                <p className="small muted" style={{ marginTop: 0 }}>
                  {w.focus}
                </p>
                {w.inserted && !state.sessions.some((s) => s.cycle === state.cycle && s.weekKey === w.key) && (
                  <button className="btn sm" style={{ marginBottom: 8 }} onClick={() => removeInsert(w.key)}>
                    Remove this extra deload
                  </button>
                )}
                <div className="seg" style={{ marginBottom: 10 }}>
                  {DAYS.map((d) => (
                    <button key={d.day} className={d.day === day ? 'on' : ''} onClick={() => setDay(d.day)}>
                      {d.weekday}
                    </button>
                  ))}
                </div>
                <div className="small muted" style={{ marginBottom: 6 }}>
                  {DAYS.find((d) => d.day === day)?.title}: {DAYS.find((d) => d.day === day)?.subtitle}
                </div>
                <table className="t">
                  <tbody>
                    {planDay(ctx, day).map((p) => (
                      <tr key={p.slot}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{EXERCISES[p.exerciseId]?.name}</div>
                          <div className="tiny muted">{p.summary}</div>
                        </td>
                        <td className="num" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {p.sets[0]?.w != null ? `${fmtKg(p.sets[0].w)} kg` : 'calibrate'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="tiny muted">Future loads are estimates from today's numbers and update as you log.</p>
                <button className="btn sm" onClick={() => go('train', { pick: { weekKey: w.key, day } })}>
                  Open this workout
                </button>
              </div>
            )}
          </div>
        );
      })}

      <TmCard />
      <Rationale />
    </div>
  );
}

function TmCard() {
  const state = useAppState();
  const cw = currentWeek(state);
  const tms = tmTable(state, state.cycle);
  const work = workingE1RM(state);
  const ov = state.tmOverrides.find((o) => o.cycle === state.cycle && o.weekKey === cw.week.key);
  const [val, setVal] = useState('');
  return (
    <div className="card">
      <h2>Training max</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        TM is a planning number, set at {Math.round(TM_FRACTION * 100)}% of your working e1RM and rounded down. It is never your max. Current week: <b className="num">{fmtKg(tms.get(cw.week.key))} kg</b> (working e1RM {fmtKg(work.value, 1)} kg).
      </p>
      <p className="small muted">
        It updates at the start of each week, rises by at most 2.5 kg a week, ignores dips under 3%, and drops when a lower e1RM persists. Override it only if you know the numbers are wrong (for example after illness).
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const v = parseFloat(val.replace(',', '.'));
          if (isFinite(v) && v > 20) {
            setTmOverride(state.cycle, cw.week.key, v);
            setVal('');
            toast('Training max overridden for this week onward.');
          }
        }}
      >
        <input className="input num grow" inputMode="decimal" placeholder="Override TM for this week (kg)" value={val} onChange={(e) => setVal(e.target.value)} aria-label="Override training max" />
        <button className="btn" type="submit">
          Set
        </button>
      </form>
      {ov && (
        <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setTmOverride(state.cycle, cw.week.key, null)}>
          Clear override ({fmtKg(ov.tm)} kg)
        </button>
      )}
    </div>
  );
}

function Rationale() {
  return (
    <>
      <details className="card prose">
        <summary>Why this program</summary>
        <p>
          The structure is <b>block-periodized daily undulating periodization</b> for the bench, using the loading tools of the Calgary Barbell 16-week program and The Strength Athlete
          templates (RPE top sets plus percentage work) and Reactive Training Systems' load-drop back-offs.
        </p>
        <ul>
          <li><b>Bench 3 times a week</b>: heavy (Mon), technique with a paused variation (Tue), volume (Fri). Meta-analyses find higher frequency helps upper-body strength, largely by allowing more good-quality volume.</li>
          <li><b>Three blocks</b>: accumulation (5s and 6s), intensification (2s to 4s), realization (singles), with deloads in weeks 6 and 11, a taper in week 15 and a test in week 16.</li>
          <li><b>Autoregulated loads</b>: heavy days are driven by RPE, so a bad day lowers the load and a good day raises it. Trials in trained lifters found RPE loading at least as good as fixed percentages.</li>
          <li><b>Everything else keeps growing</b>: each major muscle is trained twice a week with 6 to 15 hard sets, using double progression. Side delts, arms and calves sit on lower-body days so pressing days stay short.</li>
        </ul>
      </details>
      <details className="card prose">
        <summary>How loads progress</summary>
        <ul>
          <li><b>Top set</b>: load = working e1RM × RPE chart %. Log what you did; the e1RM updates from it.</li>
          <li><b>Back-offs</b>: a percentage of the top set you actually lifted. Top set 1+ RPE over target: 5% lighter and one less set. Missed reps on the top set: back-offs at 85%.</li>
          <li><b>Volume and paused work</b>: % of training max. Last time 1.5+ RPE under the cap: +2.5 kg. Missed reps or 1+ RPE over: about 5% lighter.</li>
          <li><b>Within a session</b>: a missed rep or a set half a point over the cap cuts the rest of that exercise by 5%.</li>
          <li><b>Squat and deadlift</b>: load from that lift's own recent e1RM, capped at +5 kg per session.</li>
          <li><b>Accessories</b>: double progression. Reach the top of the rep range on every set at or under the RPE target, then add the smallest jump and go back to the bottom of the range.</li>
          <li>Finishing a session never raises loads by itself. Only performance does.</li>
        </ul>
      </details>
      <details className="card prose">
        <summary>Three different numbers</summary>
        <ul>
          <li><b>Estimated 1RM (e1RM)</b>: calculated from a set and its RPE. The working e1RM is a weighted average of your last three bench sessions (3:2:1, newest first).</li>
          <li><b>Training max (TM)</b>: 90% of the working e1RM. Only used to set percentage work.</li>
          <li><b>Tested 1RM</b>: a single you actually made on test day. Only this counts as hitting 100 kg.</li>
        </ul>
      </details>
      <details className="card prose">
        <summary>Bad days, great days and plateaus</summary>
        <ul>
          <li><b>Warm-ups feel heavy</b>: take the top set at the target RPE even if it is below the suggested load. That is the system working.</li>
          <li><b>Warm-ups fly</b>: go up in small jumps to the target RPE. Do not chase a number above it.</li>
          <li><b>Top sets 1+ RPE over target twice in three sessions</b>: insert an extra deload.</li>
          <li><b>No e1RM rise for 3+ weeks (not counting deloads)</b>: check sleep, food and bodyweight; then deload if RPEs run high, or keep going two more weeks if they are on target; then rotate variations (Spoto press for paused bench, Larsen press for close-grip).</li>
          <li><b>Missed a session</b>: do the next one in order. If you missed a whole week, repeat it rather than skipping ahead.</li>
        </ul>
      </details>
      <details className="card prose">
        <summary>Test day</summary>
        <ul>
          <li>Warm up with the ramp shown, then three attempts with 5 minutes between them. Pause every attempt on the chest.</li>
          <li>Opener about 92% of working e1RM (should feel like RPE 8). The app sets attempts 2 and 3 from how the previous one moved, and snaps to 100 kg when it is within reach.</li>
          <li>Use a spotter or safety arms for every attempt.</li>
          <li>If the test lands short of 100 kg, start cycle 2. It begins from your tested number.</li>
        </ul>
      </details>
      <details className="card prose">
        <summary>RPE scale</summary>
        <ul>
          <li><b>10</b>: no more reps possible. <b>9.5</b>: maybe one more with a bit more weight. <b>9</b>: one rep left.</li>
          <li><b>8.5</b>: one, maybe two left. <b>8</b>: two left. <b>7</b>: three left, bar moves fast. <b>6</b>: four or more left.</li>
          <li>Rate each working set right after racking it. RPE ratings get more accurate with practice and closer to failure, which is why the e1RM only uses sets rated 7 or higher.</li>
        </ul>
      </details>
    </>
  );
}
