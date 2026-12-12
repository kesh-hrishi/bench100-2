import { useMemo, useState } from 'react';
import { EXERCISES } from '../program/exercises';
import { DAYS, buildDay } from '../program/plan';
import {
  benchPointForSession,
  currentWeek,
  incFor,
  isClosed,
  nextPosition,
  planDay,
  planSlot,
  resolveExercise,
  sessionFor,
  warmups,
  weekByKey,
  weeksFor,
  type ExPlan
} from '../engine/core';
import {
  addSet,
  deleteSession,
  finishSession,
  removeSet,
  reopenSession,
  setExerciseNote,
  setSessionField,
  skipWorkout,
  startSession,
  swapExercise,
  toggleDone,
  updateSet,
  useAppState
} from '../engine/store';
import type { AppState, ExLog, Session, SetLog } from '../engine/types';
import { fmtKg } from '../lib/rpe';
import { Icon, RpeChips, Sheet, Stepper, fmtDate, mmss, startRest, toast, useWakeLock } from '../ui/kit';
import { go, useNav } from '../ui/nav';

const WARMUP_LIFTS = new Set(['bench', 'paused_bench', 'spoto_press', 'cg_bench', 'larsen_press', 'squat', 'safety_bar_squat', 'deadlift', 'trap_bar_deadlift']);

export function Train() {
  const state = useAppState();
  const nav = useNav();

  let session: Session | undefined;
  if (nav.sessionId) session = state.sessions.find((s) => s.id === nav.sessionId);
  if (!session && !nav.pick) {
    session = state.sessions.find((s) => s.cycle === state.cycle && !isClosed(s) && s.ex.length > 0);
  }
  if (session) return <SessionView state={state} session={session} />;

  const pos = nextPosition(state);
  const pick = nav.pick ?? (pos ? { weekKey: pos.week.key, day: pos.day } : null);
  if (!pick) {
    return (
      <div>
        <h1>Cycle complete</h1>
        <div className="card">
          <p>Every workout in cycle {state.cycle} is logged or skipped. Start the next cycle from the Plan tab when you are ready.</p>
          <button className="btn primary block" onClick={() => go('plan')}>
            Go to Plan
          </button>
        </div>
      </div>
    );
  }
  const existing = sessionFor(state, state.cycle, pick.weekKey, pick.day);
  if (existing && existing.ex.length) return <SessionView state={state} session={existing} />;
  return <Preview state={state} weekKey={pick.weekKey} day={pick.day} />;
}

function Preview({ state, weekKey, day }: { state: AppState; weekKey: string; day: 1 | 2 | 3 | 4 }) {
  const week = weekByKey(state, state.cycle, weekKey)!;
  const weeks = weeksFor(state, state.cycle);
  const weekNo = weeks.findIndex((w) => w.key === weekKey) + 1;
  const plans = planDay({ state, cycle: state.cycle, week, atTs: Date.now() }, day);
  const dd = DAYS.find((d) => d.day === day)!;
  const existing = sessionFor(state, state.cycle, weekKey, day);
  const cw = currentWeek(state);

  return (
    <div>
      <div className="spread">
        <h1>
          {dd.title} <span className="muted small">{dd.weekday}</span>
        </h1>
        <span className={`chip ph-${week.phase}`} style={{ color: '#fff' }}>
          {week.title}
        </span>
      </div>
      <p className="muted small" style={{ marginTop: -6 }}>
        Week {weekNo} of {weeks.length}. {dd.subtitle}.
      </p>
      <div className="seg" style={{ margin: '10px 0 12px' }}>
        {DAYS.map((d) => {
          const s = sessionFor(state, state.cycle, weekKey, d.day);
          return (
            <button key={d.day} className={d.day === day ? 'on' : ''} onClick={() => go('train', { pick: { weekKey, day: d.day } })}>
              {d.weekday}
              {s?.completedAt ? ' ✓' : s?.skipped ? ' ✕' : ''}
            </button>
          );
        })}
      </div>
      {weekKey !== cw.week.key && (
        <p className="small muted">
          This is not your current week. <button className="btn sm ghost" onClick={() => go('train')}>Back to next workout</button>
        </p>
      )}
      {existing?.skipped && <div className="chip warn" style={{ marginBottom: 10 }}>Skipped</div>}
      <div className="card" style={{ padding: 0 }}>
        {plans.map((p) => (
          <div key={p.slot} className="list-item" style={{ padding: '12px 14px' }}>
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{EXERCISES[p.exerciseId]?.name}</div>
              <div className="small muted">{p.summary}</div>
            </div>
            <div className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
              {p.sets[0]?.w != null ? `${fmtKg(p.sets[0].w)} kg` : <span className="chip">calibrate</span>}
            </div>
          </div>
        ))}
      </div>
      <button
        className="btn primary block"
        style={{ minHeight: 56, fontSize: '1.05rem' }}
        onClick={() => {
          const id = startSession(state.cycle, weekKey, day);
          go('train', { sessionId: id });
        }}
      >
        Start workout
      </button>
      <button
        className="btn ghost block"
        style={{ marginTop: 8 }}
        onClick={() => {
          if (confirm('Mark this workout as skipped? It will not count toward progression.')) {
            skipWorkout(state.cycle, weekKey, day);
            go('train');
          }
        }}
      >
        Skip this workout
      </button>
    </div>
  );
}

function SessionView({ state, session }: { state: AppState; session: Session }) {
  const week = weekByKey(state, session.cycle, session.weekKey);
  const dd = DAYS.find((d) => d.day === session.day)!;
  const weekNo = weeksFor(state, session.cycle).findIndex((w) => w.key === session.weekKey) + 1;
  const active = !session.completedAt;
  useWakeLock(active && state.settings.keepAwake);

  const plans = useMemo(() => {
    if (!week) return new Map<string, ExPlan>();
    const ctx = { state, cycle: session.cycle, week, atTs: session.startedAt, excludeSessionId: session.id };
    const m = new Map<string, ExPlan>();
    for (const slot of buildDay(week, session.day)) {
      const ex = session.ex.find((e) => e.slot === slot.slot);
      m.set(slot.slot, planSlot(ctx, { ...slot, exerciseId: ex?.exerciseId ?? resolveExercise(state, slot) }));
    }
    return m;
    // Plans only need recomputing when the session's exercise choices change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, session.ex.map((e) => e.exerciseId).join(','), week?.key]);

  const total = session.ex.reduce((t, e) => t + e.sets.length, 0);
  const done = session.ex.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
  const point = benchPointForSession({ ...session, completedAt: session.completedAt ?? Date.now() });

  const finish = () => {
    if (done === 0) {
      if (!confirm('No sets are marked done. Mark this workout as skipped instead?')) return;
      skipWorkout(session.cycle, session.weekKey, session.day);
      go('train');
      return;
    }
    const undone = total - done;
    if (undone > 0 && !confirm(`${undone} set${undone > 1 ? 's are' : ' is'} not marked done. Finish anyway? Unfinished sets are ignored.`)) return;
    finishSession(session.id);
    toast(point ? `Saved. Bench e1RM from today: ${fmtKg(point.e1rm, 1)} kg` : 'Workout saved.');
    go('home');
  };

  return (
    <div>
      <div className="spread">
        <button className="icon-btn" aria-label="Back" onClick={() => go(session.completedAt ? 'progress' : 'home')}>
          <Icon name="back" size={20} />
        </button>
        <div className="grow">
          <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {dd.title} <span className="muted small">{dd.weekday}</span>
          </div>
          <div className="small muted">
            Week {weekNo} · {week?.title} · {fmtDate(session.date)}
          </div>
        </div>
        <div className="chip num">
          {done}/{total}
        </div>
      </div>

      {session.completedAt && (
        <div className="card row" style={{ marginTop: 12 }}>
          <span className="chip good">Completed</span>
          <span className="grow small muted">Viewing a logged workout. Reopen to edit it.</span>
          <button className="btn sm" onClick={() => reopenSession(session.id)}>
            Edit
          </button>
        </div>
      )}

      {week?.focus && active && <p className="small muted">{week.focus}</p>}

      <div className="row" style={{ margin: '10px 0 12px' }}>
        <label className="small muted" htmlFor="bw" style={{ whiteSpace: 'nowrap' }}>
          Bodyweight
        </label>
        <input
          id="bw"
          className="input num"
          inputMode="decimal"
          placeholder="kg (optional)"
          defaultValue={session.bodyweight ?? ''}
          onBlur={(e) => {
            const v = parseFloat(e.target.value.replace(',', '.'));
            setSessionField(session.id, { bodyweight: isFinite(v) && v > 0 ? v : null });
          }}
          style={{ maxWidth: 150 }}
        />
      </div>

      {session.ex.map((ex, i) => (
        <ExerciseCard key={ex.slot + i} state={state} session={session} ex={ex} exIdx={i} plan={plans.get(ex.slot)} />
      ))}

      <div className="field">
        <label htmlFor="notes">Session notes</label>
        <textarea
          id="notes"
          className="input"
          defaultValue={session.notes ?? ''}
          placeholder="Sleep, energy, anything worth remembering"
          onBlur={(e) => setSessionField(session.id, { notes: e.target.value })}
        />
      </div>

      {active ? (
        <>
          <button className="btn primary block" style={{ minHeight: 56, fontSize: '1.05rem' }} onClick={finish}>
            Finish workout
          </button>
          <button
            className="btn ghost block small"
            style={{ marginTop: 8 }}
            onClick={() => {
              if (confirm('Discard this workout and everything logged in it?')) {
                deleteSession(session.id);
                go('train');
              }
            }}
          >
            Discard workout
          </button>
        </>
      ) : (
        <button
          className="btn danger block"
          onClick={() => {
            if (confirm('Delete this logged workout permanently?')) {
              deleteSession(session.id);
              go('progress');
            }
          }}
        >
          <Icon name="trash" size={18} /> Delete workout
        </button>
      )}
    </div>
  );
}

function ExerciseCard({ state, session, ex, exIdx, plan }: { state: AppState; session: Session; ex: ExLog; exIdx: number; plan?: ExPlan }) {
  const [info, setInfo] = useState(false);
  const [swap, setSwap] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [rpeFor, setRpeFor] = useState<number | null>(null);
  const def = EXERCISES[ex.exerciseId];
  const inc = incFor(state, ex.exerciseId);
  const editable = !session.completedAt;
  const current = ex.sets.findIndex((s) => !s.done);
  const complete = current === -1;
  const rest = plan?.rest ?? 120;
  const isTest = ex.rxKind === 'test';

  const firstW = ex.sets.find((s) => s.kind !== 'attempt')?.w ?? ex.sets[0]?.w ?? null;
  const wu =
    state.settings.showWarmups && WARMUP_LIFTS.has(ex.exerciseId) && editable && !ex.sets.some((s) => s.done)
      ? warmups(isTest ? firstW && firstW / 0.92 : firstW, ex.sets[0]?.tr ?? 5, isTest)
      : [];
  const originalId = buildDay(weekByKey(state, session.cycle, session.weekKey)!, session.day).find((s) => s.slot === ex.slot)?.exerciseId;
  const alts = [originalId, ...(originalId ? EXERCISES[originalId]?.alternatives ?? [] : []), ...(def?.alternatives ?? [])];
  const swapOptions = [...new Set(alts.filter((x): x is string => !!x && x !== ex.exerciseId && !!EXERCISES[x]))];

  const check = (i: number) => {
    const s = ex.sets[i];
    if (!editable) return;
    if (s.done) {
      toggleDone(session.id, exIdx, i);
      setRpeFor(null);
      return;
    }
    updateSet(session.id, exIdx, i, { done: true, r: s.r ?? s.tr, w: s.w });
    if (state.settings.autoRest && i < ex.sets.length - 1) startRest(isTest ? 300 : rest, def?.name ?? '');
    else if (state.settings.autoRest && i === ex.sets.length - 1) startRest(Math.min(rest, 150), 'next exercise');
    setRpeFor(i);
  };

  return (
    <div className={`ex-card ${complete ? 'complete' : ''}`}>
      <div className="ex-head">
        <div className="grow">
          <div className="ex-title">
            {def?.name ?? ex.exerciseId}
            {ex.hold && <span className="chip" style={{ marginLeft: 6 }}>light</span>}
          </div>
          <div className="ex-sub">
            {ex.rxText} · rest {mmss(isTest ? 300 : rest)}
            {def?.loadNote ? ` · kg ${def.loadNote}` : ''}
          </div>
        </div>
        <button className="icon-btn" aria-label="Exercise details" aria-expanded={info} onClick={() => setInfo(!info)}>
          <Icon name="info" size={19} />
        </button>
        {editable && swapOptions.length > 0 && (
          <button className="icon-btn" aria-label="Swap exercise" onClick={() => setSwap(true)}>
            <Icon name="swap" size={19} />
          </button>
        )}
      </div>

      {info && (
        <div className="ex-info">
          {plan?.purpose && (
            <p>
              <b style={{ color: 'var(--text)' }}>Why:</b> {plan.purpose}
            </p>
          )}
          {plan?.note && <p style={{ color: '#ffd57a' }}>{plan.note}</p>}
          {plan?.reasons.filter(Boolean).map((r, i) => (
            <p key={i}>• {r}</p>
          ))}
          <b style={{ color: 'var(--text)' }}>Technique</b>
          <ul>
            {def?.cues.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          {def?.muscles && <p className="tiny">Targets: {def.muscles}</p>}
        </div>
      )}
      {!info && plan?.note && editable && !ex.sets.some((s) => s.done) && (
        <div className="ex-info" style={{ color: '#ffd57a' }}>
          {plan.note}
        </div>
      )}
      {!info && !ex.sets.some((s) => s.done) && plan?.reasons[0] && editable && ex.sets[0]?.w == null && (
        <div className="ex-info">{plan.reasons[0]}</div>
      )}

      {wu.length > 0 && (
        <div className="warmups num">
          Warm-up: {wu.map((w) => `${fmtKg(w.w)}×${w.r}`).join(' · ')}
        </div>
      )}

      {ex.sets.map((s, i) => (
        <div key={i}>
          <div className={`set-row ${s.done ? 'done' : i === current ? 'current' : ''}`}>
            <div className="set-label">{labelFor(s, i, ex.sets)}</div>
            <button className="set-main" onClick={() => editable && setEdit(i)} aria-label={`Edit set ${i + 1}`}>
              <div className="big num">
                {s.w == null ? <span className="muted">tap to set kg</span> : `${fmtKg(s.w)} kg`}
                <span className="muted" style={{ fontWeight: 600 }}>
                  {' '}
                  {isTest ? (s.done ? (s.r ? ' made' : ' missed') : '× 1') : `× ${s.r ?? s.tr}`}
                </span>
              </div>
              <div className="hint">{targetHint(s)}</div>
            </button>
            <button
              className={`rpe-btn ${s.rpe != null ? 'set' : ''}`}
              onClick={() => editable && setRpeFor(rpeFor === i ? null : i)}
              aria-label={`RPE for set ${i + 1}`}
            >
              {s.rpe != null ? `@${s.rpe}` : 'RPE'}
            </button>
            <button
              className={`check ${s.done ? (isTest && !s.r ? 'miss' : 'on') : ''}`}
              onClick={() => check(i)}
              aria-label={s.done ? `Undo set ${i + 1}` : `Complete set ${i + 1}`}
              aria-pressed={s.done}
              disabled={!editable}
            >
              <Icon name={isTest && s.done && !s.r ? 'x' : 'check'} size={26} />
            </button>
          </div>
          {rpeFor === i && editable && (
            <RpeChips
              value={s.rpe}
              onPick={(v) => {
                updateSet(session.id, exIdx, i, { rpe: v });
                setRpeFor(null);
              }}
            />
          )}
        </div>
      ))}

      {editable && (
        <div className="ex-foot">
          <button className="btn sm" onClick={() => addSet(session.id, exIdx)}>
            <Icon name="plus" size={16} /> Set
          </button>
          <input
            className="input grow small"
            style={{ minHeight: 38 }}
            placeholder="Note"
            defaultValue={ex.note ?? ''}
            onBlur={(e) => setExerciseNote(session.id, exIdx, e.target.value)}
            aria-label="Exercise note"
          />
        </div>
      )}
      {!editable && ex.note && <div className="ex-info">Note: {ex.note}</div>}

      <SetEditor
        open={edit != null}
        set={edit != null ? ex.sets[edit] : null}
        inc={inc || 1}
        isTest={isTest}
        loadNote={def?.loadNote}
        onClose={() => setEdit(null)}
        onSave={(patch, markDone) => {
          if (edit == null) return;
          const wasDone = ex.sets[edit].done;
          updateSet(session.id, exIdx, edit, { ...patch, done: markDone ? true : ex.sets[edit].done });
          if (markDone && !wasDone && state.settings.autoRest && edit < ex.sets.length - 1) startRest(isTest ? 300 : rest, def?.name ?? '');
          setEdit(null);
        }}
        onRemove={
          ex.sets.length > 1
            ? () => {
                if (edit != null) removeSet(session.id, exIdx, edit);
                setEdit(null);
              }
            : undefined
        }
      />

      <Sheet open={swap} onClose={() => setSwap(false)} label="Swap exercise">
        <h2>Swap {def?.name}</h2>
        <p className="small muted">The choice sticks for this slot in future weeks. Progression starts fresh for a new exercise, with a calibration set.</p>
        {swapOptions.map((id) => (
          <button
            key={id}
            className="list-item"
            onClick={() => {
              swapExercise(ex.slot, id, session.id);
              setSwap(false);
              toast(`Swapped to ${EXERCISES[id]?.name}`);
            }}
            disabled={ex.sets.some((x) => x.done)}
          >
            <div>
              <div style={{ fontWeight: 600 }}>
                {EXERCISES[id]?.name}
                {id === originalId ? <span className="chip" style={{ marginLeft: 6 }}>program default</span> : null}
              </div>
              <div className="small muted">{EXERCISES[id]?.muscles}</div>
            </div>
            <Icon name="swap" size={18} />
          </button>
        ))}
        {ex.sets.some((x) => x.done) && <p className="small muted">Sets are already logged for this exercise today, so it can only be swapped from next session.</p>}
        {ex.sets.some((x) => x.done) &&
          swapOptions.map((id) => (
            <button key={'n' + id} className="btn sm" style={{ margin: 4 }} onClick={() => { swapExercise(ex.slot, id); setSwap(false); toast(`From next time: ${EXERCISES[id]?.name}`); }}>
              Next time: {EXERCISES[id]?.name}
            </button>
          ))}
      </Sheet>
    </div>
  );
}

function labelFor(s: SetLog, i: number, all: SetLog[]): string {
  if (s.kind === 'top') return 'TOP';
  if (s.kind === 'attempt') return `A${i + 1}`;
  if (s.kind === 'backoff') return `B${all.slice(0, i + 1).filter((x) => x.kind === 'backoff').length}`;
  return String(i + 1);
}

function targetHint(s: SetLog): string {
  if (s.kind === 'attempt') return s.tw != null ? `planned ${fmtKg(s.tw)} kg` : 'optional';
  const parts: string[] = [];
  if (s.trpe != null) parts.push(`target RPE ${s.trpe}`);
  if (s.cap != null) parts.push(`cap RPE ${s.cap}`);
  if (s.tw != null && s.w != null && s.tw !== s.w) parts.push(`plan ${fmtKg(s.tw)}`);
  if (s.done && s.r != null && s.r < s.tr) parts.push(`${s.tr - s.r} short`);
  if (!s.done && s.r !== s.tr) parts.push(`target ${s.tr}`);
  return parts.join(' · ') || ' ';
}

function SetEditor({
  open,
  set,
  inc,
  isTest,
  loadNote,
  onClose,
  onSave,
  onRemove
}: {
  open: boolean;
  set: SetLog | null;
  inc: number;
  isTest: boolean;
  loadNote?: string;
  onClose: () => void;
  onSave: (patch: Partial<SetLog>, markDone: boolean) => void;
  onRemove?: () => void;
}) {
  const [w, setW] = useState<number | null>(null);
  const [r, setR] = useState<number | null>(null);
  const [rpe, setRpe] = useState<number | null>(null);
  const [key, setKey] = useState<SetLog | null>(null);
  if (open && set && key !== set) {
    setKey(set);
    setW(set.w);
    setR(set.r ?? set.tr);
    setRpe(set.rpe);
  }
  if (!open || !set) return null;
  return (
    <Sheet open={open} onClose={onClose} label="Edit set">
      <h2>{isTest ? 'Attempt' : 'Set'}</h2>
      <Stepper label="Weight" suffix={loadNote ? `kg ${loadNote}` : 'kg'} value={w} step={inc} onChange={setW} />
      {isTest ? (
        <div className="field">
          <label>Result</label>
          <div className="seg">
            <button className={r === 1 ? 'on' : ''} onClick={() => setR(1)}>
              Made
            </button>
            <button className={r === 0 ? 'on' : ''} onClick={() => setR(0)}>
              Missed
            </button>
          </div>
        </div>
      ) : (
        <Stepper label="Reps" value={r} step={1} onChange={(v) => setR(v == null ? null : Math.round(v))} />
      )}
      <div className="field">
        <label>RPE (10 = nothing left, 9 = one more rep possible, 8 = two more)</label>
        <RpeChips value={rpe} onPick={setRpe} />
      </div>
      <div className="grid2" style={{ marginTop: 6 }}>
        <button className="btn" onClick={() => onSave({ w, r, rpe }, false)}>
          Save
        </button>
        <button className="btn primary" onClick={() => onSave({ w, r, rpe }, true)}>
          Save + done
        </button>
      </div>
      {onRemove && (
        <button className="btn ghost block small" style={{ marginTop: 8 }} onClick={onRemove}>
          Remove this set
        </button>
      )}
    </Sheet>
  );
}

export function SessionSummary({ s }: { s: Session }) {
  const sets = s.ex.reduce((t, e) => t + e.sets.filter((x) => x.done).length, 0);
  return (
    <span className="small muted">
      {sets} sets{s.bodyweight ? ` · ${fmtKg(s.bodyweight)} kg bw` : ''}
    </span>
  );
}
