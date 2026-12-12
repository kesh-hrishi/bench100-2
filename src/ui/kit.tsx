import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { fmtKg } from '../lib/rpe';

// ---------------------------------------------------------------------------
// Icons (inline, no icon font to download)
// ---------------------------------------------------------------------------

const paths: Record<string, ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  train: (
    <>
      <path d="M2 12h20" />
      <rect x="4" y="7" width="3" height="10" rx="1" />
      <rect x="17" y="7" width="3" height="10" rx="1" />
      <rect x="1" y="9.5" width="2" height="5" rx="0.6" />
      <rect x="21" y="9.5" width="2" height="5" rx="0.6" />
    </>
  ),
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  plan: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18M8 2v4M16 2v4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  swap: <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M9 2h6" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet
// ---------------------------------------------------------------------------

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-back" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Number stepper with direct typing
// ---------------------------------------------------------------------------

export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  label,
  suffix
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  step: number;
  min?: number;
  label: string;
  suffix?: string;
}) {
  const [text, setText] = useState(value == null ? '' : fmtKg(value));
  useEffect(() => setText(value == null ? '' : fmtKg(value)), [value]);
  const commit = (t: string) => {
    const v = parseFloat(t.replace(',', '.'));
    onChange(isFinite(v) ? Math.max(min, v) : null);
  };
  const bump = (d: number) => {
    const base = value ?? 0;
    const v = Math.max(min, Math.round((base + d) * 100) / 100);
    onChange(v);
  };
  return (
    <div className="field">
      <label>
        {label}
        {suffix ? <span className="muted"> ({suffix})</span> : null}
      </label>
      <div className="stepper">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => bump(-step)}>
          −
        </button>
        <input
          className="num"
          inputMode="decimal"
          aria-label={label}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => bump(step)}>
          +
        </button>
      </div>
    </div>
  );
}

export const RPE_VALUES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export function RpeChips({ value, onPick }: { value: number | null; onPick: (v: number | null) => void }) {
  return (
    <div className="rpe-strip" role="group" aria-label="RPE">
      {RPE_VALUES.map((v) => (
        <button key={v} type="button" className={value === v ? 'on' : ''} onClick={() => onPick(value === v ? null : v)} aria-pressed={value === v}>
          {v}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

let toastMsg: string | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
const toastSubs = new Set<() => void>();
export function toast(msg: string) {
  toastMsg = msg;
  toastSubs.forEach((f) => f());
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg = null;
    toastSubs.forEach((f) => f());
  }, 2800);
}
export function Toast() {
  const msg = useSyncExternalStore(
    (f) => {
      toastSubs.add(f);
      return () => toastSubs.delete(f);
    },
    () => toastMsg
  );
  if (!msg) return null;
  return (
    <div className="toast" role="status">
      {msg}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rest timer: a module store so it survives view changes; end time is absolute
// so it stays correct while the phone screen is off.
// ---------------------------------------------------------------------------

interface TimerState {
  endAt: number | null;
  total: number;
  label: string;
  firedFor: number | null;
}
let timer: TimerState = loadTimer();
const timerSubs = new Set<() => void>();
function loadTimer(): TimerState {
  try {
    const t = JSON.parse(sessionStorage.getItem('bench100-timer') ?? 'null');
    if (t && t.endAt && t.endAt > Date.now() - 60000) return t;
  } catch {
    /* ignore */
  }
  return { endAt: null, total: 0, label: '', firedFor: null };
}
function setTimer(t: TimerState) {
  timer = t;
  try {
    sessionStorage.setItem('bench100-timer', JSON.stringify(t));
  } catch {
    /* ignore */
  }
  timerSubs.forEach((f) => f());
}
export function startRest(seconds: number, label: string) {
  unlockAudio();
  setTimer({ endAt: Date.now() + seconds * 1000, total: seconds, label, firedFor: null });
}
export function adjustRest(delta: number) {
  if (!timer.endAt) return;
  const endAt = Math.max(Date.now() + 1000, timer.endAt + delta * 1000);
  setTimer({ ...timer, endAt, total: Math.max(timer.total + delta, 1), firedFor: null });
}
export function stopRest() {
  setTimer({ endAt: null, total: 0, label: '', firedFor: null });
}
export function useTimer() {
  return useSyncExternalStore(
    (f) => {
      timerSubs.add(f);
      return () => timerSubs.delete(f);
    },
    () => timer
  );
}

let audioCtx: AudioContext | null = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    /* no audio */
  }
}
function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.25, 0.5].forEach((dt) => {
    const o = audioCtx!.createOscillator();
    const g = audioCtx!.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.18);
    o.connect(g).connect(audioCtx!.destination);
    o.start(t0 + dt);
    o.stop(t0 + dt + 0.2);
  });
}

export function RestTimer({ sound, vibrate }: { sound: boolean; vibrate: boolean }) {
  const t = useTimer();
  const [now, setNow] = useState(Date.now());
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!t.endAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [t.endAt]);
  useEffect(() => {
    if (!t.endAt) return;
    if (now >= t.endAt && t.firedFor !== t.endAt) {
      setTimer({ ...t, firedFor: t.endAt });
      if (vibrate && navigator.vibrate) navigator.vibrate([250, 120, 250]);
      if (sound) beep();
    }
  }, [now, t, sound, vibrate]);
  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);
  if (!t.endAt) return null;
  const left = Math.max(0, Math.ceil((t.endAt - now) / 1000));
  const over = now >= t.endAt;
  const overBy = Math.floor((now - t.endAt) / 1000);
  const pct = t.total ? Math.min(100, ((t.total - left) / t.total) * 100) : 0;
  return (
    <div className={`timer ${over ? 'done' : ''}`} role="timer" aria-live="off">
      <div className="t num">{over ? `+${mmss(overBy)}` : mmss(left)}</div>
      <div className="grow small muted" style={{ lineHeight: 1.2 }}>
        {over ? 'Rest done. Next set.' : `Rest${t.label ? ': ' + t.label : ''}`}
      </div>
      <button className="btn sm" onClick={() => adjustRest(-30)} aria-label="Subtract 30 seconds">
        −30
      </button>
      <button className="btn sm" onClick={() => adjustRest(30)} aria-label="Add 30 seconds">
        +30
      </button>
      <button className="icon-btn" onClick={stopRest} aria-label="Stop timer">
        <Icon name="x" size={18} />
      </button>
      <div className="bar" style={{ width: `${over ? 100 : pct}%` }} />
    </div>
  );
}

export function mmss(s: number): string {
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return `${m}:${String(ss).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Keep the screen awake during a workout (where supported)
// ---------------------------------------------------------------------------

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const req = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* denied or unsupported */
      }
    };
    void req();
    const onVis = () => {
      if (document.visibilityState === 'visible' && !cancelled) void req();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

export function fmtDate(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
