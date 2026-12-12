import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtKg } from '../lib/rpe';

// Small, dependency-free SVG charts.
// Colors follow the validated dark-mode categorical order: slot 1 blue, slot 2 orange.
export const C1 = '#338ced';
export const C2 = '#e76624';
const GRID = '#2b2f33';
const AXIS = '#7d8388';

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(200, Math.floor(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceTicks(lo: number, hi: number, n = 4): number[] {
  if (hi === lo) {
    hi = lo + 1;
    lo = lo - 1;
  }
  const span = hi - lo;
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? mag * 10;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.5; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export interface LinePoint {
  x: number;
  y: number;
  tip: string;
}

export interface LineSeries {
  name: string;
  color: string;
  points: LinePoint[];
  /** 'line' draws a 2px line with small markers; 'dots' draws markers only. */
  style: 'line' | 'dots';
  marker?: 'circle' | 'diamond';
}

export function LineChart({
  series,
  height = 190,
  goal,
  goalLabel,
  xFormat,
  yUnit = 'kg'
}: {
  series: LineSeries[];
  height?: number;
  goal?: number;
  goalLabel?: string;
  xFormat: (x: number) => string;
  yUnit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ sx: number; sy: number; lines: string[] } | null>(null);
  const all = series.flatMap((s) => s.points);
  const pad = { l: 38, r: 10, t: 12, b: 24 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;

  const geom = useMemo(() => {
    if (!all.length) return null;
    let xmin = Math.min(...all.map((p) => p.x));
    let xmax = Math.max(...all.map((p) => p.x));
    if (xmin === xmax) {
      xmin -= 86400000 * 3;
      xmax += 86400000 * 3;
    }
    const ys = all.map((p) => p.y);
    if (goal != null) ys.push(goal);
    let ymin = Math.min(...ys);
    let ymax = Math.max(...ys);
    const padY = Math.max(1, (ymax - ymin) * 0.08);
    ymin -= padY;
    ymax += padY;
    const ticks = niceTicks(ymin, ymax);
    ymin = Math.min(ymin, ticks[0]);
    ymax = Math.max(ymax, ticks[ticks.length - 1]);
    const sx = (x: number) => pad.l + ((x - xmin) / (xmax - xmin)) * iw;
    const sy = (y: number) => pad.t + ih - ((y - ymin) / (ymax - ymin)) * ih;
    return { xmin, xmax, ymin, ymax, ticks, sx, sy };
  }, [all, goal, iw, ih, pad.l, pad.t]);

  if (!geom) return <div className="empty">No data yet.</div>;
  const { sx, sy, ticks, xmin, xmax } = geom;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best: { p: LinePoint; s: LineSeries; d: number } | null = null;
    for (const s of series) for (const p of s.points) {
      const d = Math.abs(sx(p.x) - px);
      if (!best || d < best.d) best = { p, s, d };
    }
    if (!best || best.d > 40) return setHover(null);
    const sameX = series.flatMap((s) => s.points.filter((p) => p.x === best!.p.x).map((p) => `${s.name}: ${p.tip}`));
    setHover({ sx: sx(best.p.x), sy: sy(best.p.y), lines: [xFormat(best.p.x), ...sameX] });
  };

  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="Line chart">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth={1} />
            <text x={pad.l - 6} y={sy(t) + 4} fill={AXIS} fontSize={11} textAnchor="end" className="num">
              {fmtKg(t, 1)}
            </text>
          </g>
        ))}
        <text x={pad.l} y={height - 6} fill={AXIS} fontSize={11}>
          {xFormat(xmin)}
        </text>
        <text x={width - pad.r} y={height - 6} fill={AXIS} fontSize={11} textAnchor="end">
          {xFormat(xmax)}
        </text>
        {goal != null && (
          <g>
            <line x1={pad.l} x2={width - pad.r} y1={sy(goal)} y2={sy(goal)} stroke="#a3a8ad" strokeDasharray="5 4" strokeWidth={1.5} />
            <text x={width - pad.r - 2} y={sy(goal) - 5} fill="#a3a8ad" fontSize={11} textAnchor="end">
              {goalLabel ?? `Goal ${goal} ${yUnit}`}
            </text>
          </g>
        )}
        {series.map((s) => (
          <g key={s.name}>
            {s.style === 'line' && s.points.length > 1 && (
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
              />
            )}
            {s.points.map((p, i) =>
              s.marker === 'diamond' ? (
                <rect
                  key={i}
                  x={sx(p.x) - 5}
                  y={sy(p.y) - 5}
                  width={10}
                  height={10}
                  transform={`rotate(45 ${sx(p.x)} ${sy(p.y)})`}
                  fill={s.color}
                  stroke="#1a1c1e"
                  strokeWidth={2}
                />
              ) : (
                <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={s.style === 'dots' ? 4.5 : 3.5} fill={s.color} stroke="#1a1c1e" strokeWidth={2} />
              )
            )}
          </g>
        ))}
        {hover && <line x1={hover.sx} x2={hover.sx} y1={pad.t} y2={pad.t + ih} stroke="#7d8388" strokeWidth={1} />}
      </svg>
      {hover && (
        <div className="tip" style={{ left: Math.min(Math.max(hover.sx, 70), width - 70), top: Math.max(hover.sy - 8, 40) }}>
          {hover.lines.map((l, i) => (
            <div key={i} style={i === 0 ? { color: '#a3a8ad' } : undefined}>
              {l}
            </div>
          ))}
        </div>
      )}
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color, borderRadius: s.marker === 'diamond' ? 1 : 5, transform: s.marker === 'diamond' ? 'rotate(45deg) scale(0.85)' : undefined }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export interface Bar {
  label: string;
  value: number;
  tip: string;
}

export function BarChart({ bars, height = 160, unit = '' }: { bars: Bar[]; height?: number; unit?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  if (!bars.length) return <div className="empty">No data yet.</div>;
  const pad = { l: 38, r: 6, t: 10, b: 24 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const max = Math.max(...bars.map((b) => b.value), 1);
  const ticks = niceTicks(0, max, 3);
  const top = ticks[ticks.length - 1];
  const slot = iw / bars.length;
  const bw = Math.max(3, Math.min(28, slot - 2));
  const sy = (v: number) => pad.t + ih - (v / top) * ih;
  const labelEvery = Math.ceil(bars.length / Math.max(1, Math.floor(iw / 44)));
  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} role="img" aria-label="Bar chart" onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={sy(t)} y2={sy(t)} stroke={GRID} />
            <text x={pad.l - 6} y={sy(t) + 4} fill={AXIS} fontSize={11} textAnchor="end" className="num">
              {t >= 10000 ? `${Math.round(t / 1000)}k` : fmtKg(t, 1)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = pad.l + i * slot + (slot - bw) / 2;
          const y = sy(b.value);
          const h = pad.t + ih - y;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={ih} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${pad.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + ih} Z`}
                  fill={C1}
                  opacity={hover == null || hover === i ? 1 : 0.55}
                />
              )}
              {i % labelEvery === 0 && (
                <text x={x + bw / 2} y={height - 6} fill={AXIS} fontSize={10.5} textAnchor="middle">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover != null && bars[hover] && (
        <div className="tip" style={{ left: Math.min(Math.max(pad.l + hover * slot + slot / 2, 70), width - 70), top: Math.max(sy(bars[hover].value) - 6, 40) }}>
          <div style={{ color: '#a3a8ad' }}>{bars[hover].label}</div>
          <div>
            {bars[hover].tip}
            {unit}
          </div>
        </div>
      )}
    </div>
  );
}
