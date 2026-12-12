import { useState } from 'react';
import { completeOnboarding } from '../engine/store';
import { e1rmFromRpe, fmtKg } from '../lib/rpe';
import { RpeChips } from '../ui/kit';

export function Onboarding() {
  const [est, setEst] = useState('90');
  const [inc, setInc] = useState(2.5);
  const [bw, setBw] = useState('');
  const [rw, setRw] = useState('');
  const [rr, setRr] = useState('');
  const [rrpe, setRrpe] = useState<number | null>(null);

  const recentW = parseFloat(rw.replace(',', '.'));
  const recentR = parseInt(rr, 10);
  const fromSet = isFinite(recentW) && recentW > 0 && recentR >= 1 && recentR <= 10 && rrpe != null ? e1rmFromRpe(recentW, recentR, rrpe) : null;

  const start = () => {
    const e = fromSet ?? parseFloat(est.replace(',', '.'));
    const b = parseFloat(bw.replace(',', '.'));
    completeOnboarding({
      initialE1RM: isFinite(e) && e > 20 ? Math.round(e * 10) / 10 : 90,
      benchIncrement: inc,
      bodyweight: isFinite(b) && b > 20 ? b : null
    });
  };

  return (
    <div className="app" style={{ paddingBottom: 40 }}>
      <h1 style={{ fontSize: '1.8rem', marginTop: 20 }}>Bench 100</h1>
      <p className="muted">A 16-week bench specialization program with full-body training, and the log that runs it. Three quick questions first.</p>

      <div className="card">
        <h2>1. Your bench right now</h2>
        <div className="field">
          <label htmlFor="est">Estimated 1RM (kg)</label>
          <input id="est" className="input num" inputMode="decimal" value={est} onChange={(e) => setEst(e.target.value)} />
        </div>
        <p className="small muted">
          This is treated as unverified. Week 1 is a calibration week: your first Monday top set replaces it with a real estimate. If you remember a recent hard set, enter it
          below for a better starting point.
        </p>
        <div className="grid2">
          <div className="field">
            <label htmlFor="rw">Recent set: kg</label>
            <input id="rw" className="input num" inputMode="decimal" placeholder="e.g. 80" value={rw} onChange={(e) => setRw(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rr">Reps</label>
            <input id="rr" className="input num" inputMode="numeric" placeholder="e.g. 5" value={rr} onChange={(e) => setRr(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>How hard was it? (RPE: 10 = nothing left, 8 = two reps left)</label>
          <RpeChips value={rrpe} onPick={setRrpe} />
        </div>
        {fromSet && (
          <p className="small">
            That set estimates <b className="num">{fmtKg(fromSet, 1)} kg</b>. This will be used instead of the number above.
          </p>
        )}
      </div>

      <div className="card">
        <h2>2. Plates</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Smallest total jump you can make on the bench bar.</p>
        <div className="seg">
          {[2.5, 1.25, 1, 0.5].map((v) => (
            <button key={v} className={inc === v ? 'on' : ''} onClick={() => setInc(v)}>
              {v} kg
            </button>
          ))}
        </div>
        <p className="tiny muted">2.5 kg = two 1.25 kg plates. Fractional plates (0.25 or 0.5 kg) make late-stage bench progress smoother. Change this any time in settings.</p>
      </div>

      <div className="card">
        <h2>3. Bodyweight (optional)</h2>
        <input className="input num" inputMode="decimal" placeholder="kg" value={bw} onChange={(e) => setBw(e.target.value)} aria-label="Bodyweight in kg" />
      </div>

      <button className="btn primary block" style={{ minHeight: 56, fontSize: '1.05rem' }} onClick={start}>
        Start the program
      </button>
      <p className="tiny muted" style={{ textAlign: 'center' }}>Your data stays on this device.</p>
    </div>
  );
}
