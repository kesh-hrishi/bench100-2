import { useState } from 'react';
import { brzycki, epley, e1rmFromRpe, fmtKg, rpePercent } from '../lib/rpe';
import { resetAll, storageInfo, updateSettings, useAppState } from '../engine/store';
import { RpeChips } from '../ui/kit';

export function More() {
  return (
    <div>
      <h1>Tools and settings</h1>
      <Calculator />
      <SettingsCard />
      <About />
    </div>
  );
}

function Calculator() {
  const [w, setW] = useState('80');
  const [r, setR] = useState('5');
  const [rpe, setRpe] = useState<number | null>(8);
  const wt = parseFloat(w.replace(',', '.'));
  const reps = parseInt(r, 10);
  const ok = isFinite(wt) && wt > 0 && reps >= 1 && reps <= 20;
  const ep = ok ? epley(wt, reps) : 0;
  const br = ok && reps < 37 ? brzycki(wt, reps) : 0;
  const rp = ok && rpe != null ? e1rmFromRpe(wt, reps, rpe) : 0;
  const best = rp || (ep + br) / 2;
  return (
    <div className="card">
      <h2>Estimated 1RM calculator</h2>
      <div className="grid2">
        <div className="field">
          <label htmlFor="cw">Weight (kg)</label>
          <input id="cw" className="input num" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cr">Reps</label>
          <input id="cr" className="input num" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label>RPE of the set (optional, tap again to clear)</label>
        <RpeChips value={rpe} onPick={setRpe} />
      </div>
      {ok && (
        <>
          <table className="t num">
            <tbody>
              {rpe != null && (
                <tr>
                  <td>RPE chart (uses reps left in reserve)</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtKg(rp, 1)} kg</td>
                </tr>
              )}
              <tr>
                <td>Epley (assumes set to failure)</td>
                <td style={{ textAlign: 'right' }}>{fmtKg(ep, 1)} kg</td>
              </tr>
              <tr>
                <td>Brzycki (assumes set to failure)</td>
                <td style={{ textAlign: 'right' }}>{fmtKg(br, 1)} kg</td>
              </tr>
            </tbody>
          </table>
          {reps > 10 && <p className="small muted">Estimates get unreliable above about 10 reps.</p>}
          <h3>Loads from {fmtKg(best, 1)} kg</h3>
          <table className="t num">
            <thead>
              <tr>
                <th>Reps</th>
                <th>@ RPE 7</th>
                <th>@ RPE 8</th>
                <th>@ RPE 9</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                <tr key={n}>
                  <td>{n}</td>
                  {[7, 8, 9].map((p) => (
                    <td key={p}>{fmtKg(best * rpePercent(n, p), 1)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function SettingsCard() {
  const state = useAppState();
  const s = state.settings;
  const [init, setInit] = useState(String(s.initialE1RM));
  const toggle = (k: 'autoRest' | 'sound' | 'vibrate' | 'keepAwake' | 'showWarmups', label: string) => (
    <label className="spread" style={{ minHeight: 44 }}>
      <span>{label}</span>
      <input type="checkbox" checked={s[k]} onChange={(e) => updateSettings({ [k]: e.target.checked })} style={{ width: 22, height: 22 }} />
    </label>
  );
  return (
    <div className="card">
      <h2>Settings</h2>
      <div className="field">
        <label>Smallest bench jump (total, both sides)</label>
        <div className="seg">
          {[2.5, 1.25, 1, 0.5].map((v) => (
            <button key={v} className={s.benchIncrement === v ? 'on' : ''} onClick={() => updateSettings({ benchIncrement: v })}>
              {v} kg
            </button>
          ))}
        </div>
        <span className="tiny muted">Pick 1 or 0.5 kg if you own fractional plates. Microloading lets bench loads move in smaller steps.</span>
      </div>
      <div className="field">
        <label htmlFor="init">Starting estimate of your bench 1RM (kg)</label>
        <input
          id="init"
          className="input num"
          inputMode="decimal"
          value={init}
          onChange={(e) => setInit(e.target.value)}
          onBlur={() => {
            const v = parseFloat(init.replace(',', '.'));
            if (isFinite(v) && v > 20) updateSettings({ initialE1RM: v });
            else setInit(String(s.initialE1RM));
          }}
        />
        <span className="tiny muted">Only used until your first rated bench top set is logged.</span>
      </div>
      {toggle('autoRest', 'Start rest timer when a set is ticked')}
      {toggle('sound', 'Beep when rest ends')}
      {toggle('vibrate', 'Vibrate when rest ends')}
      {toggle('keepAwake', 'Keep screen on during workouts')}
      {toggle('showWarmups', 'Show warm-up ramps for barbell lifts')}
    </div>
  );
}

function About() {
  const mode = storageInfo().mode;
  return (
    <div className="card prose">
      <h2>About your data</h2>
      <p>
        Everything is stored only on this device, in this browser ({mode === 'indexeddb' ? 'IndexedDB' : mode === 'localstorage' ? 'local storage' : 'memory only: data will not survive a reload'}). Nothing is sent to
        any server, and nothing is stored in the GitHub repository. Clearing the browser's site data or uninstalling the browser deletes your log.
      </p>
      <p>Install it from Chrome's menu with "Add to home screen" or "Install app". It then opens full screen and works offline.</p>
      <button
        className="btn danger block"
        onClick={() => {
          const t = prompt('This deletes every workout and setting on this device. Type DELETE to confirm.');
          if (t === 'DELETE') resetAll();
        }}
      >
        Erase all data
      </button>
    </div>
  );
}
