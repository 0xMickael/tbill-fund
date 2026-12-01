import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { fmtDay, fmtPrice, fmtTime } from "../lib/format";

export interface ChartPoint {
  t: number; // unix seconds
  v: number; // USDC per share
  label: string;
  live?: boolean;
}

const HEIGHT = 240;
const M = { top: 16, right: 18, bottom: 30, left: 62 };

/** Track the rendered width so the SVG draws at real pixel size (text stays
 * readable on a phone instead of being scaled down with a viewBox). */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Share price over time — one point per processed batch, plus today.
 * Hand-drawn SVG: one line, no chart library (recharts was a third of the
 * bundle for this single chart). */
export function NavChart({ points }: { points: ChartPoint[] }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const gradientId = useId();

  const ready = points.length >= 2 && width > 0;
  let body = null;

  if (points.length < 2) {
    body = <div className="chart-empty">The chart starts after the first batch is processed.</div>;
  } else if (ready) {
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const values = points.map((p) => p.v);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.15, hi * 0.0002);
    lo = Math.max(0, lo - pad); // a share price is never negative
    hi += pad;

    const iw = width - M.left - M.right;
    const ih = HEIGHT - M.top - M.bottom;
    const x = (t: number) => M.left + ((t - t0) / (t1 - t0 || 1)) * iw;
    const y = (v: number) => M.top + (1 - (v - lo) / (hi - lo)) * ih;

    const yStep = (hi - lo) / 3;
    const yDecimals = Math.min(6, Math.max(2, Math.ceil(-Math.log10(yStep)) + 1));
    const yTicks = [0, 1, 2, 3].map((i) => lo + yStep * i);
    const xCount = width < 480 ? 3 : 5;
    const xTicks = Array.from({ length: xCount }, (_, i) => t0 + ((t1 - t0) * i) / (xCount - 1));
    const xLabel = t1 - t0 < 2 * 86_400 ? fmtTime : fmtDay;

    const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
    const area = `${line} L${x(t1).toFixed(1)},${M.top + ih} L${x(t0).toFixed(1)},${M.top + ih} Z`;

    const onMove = (e: PointerEvent<SVGSVGElement>) => {
      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
      let best = 0;
      for (let i = 1; i < points.length; i++) {
        if (Math.abs(x(points[i].t) - px) < Math.abs(x(points[best].t) - px)) best = i;
      }
      setHover(best);
    };

    const h = hover !== null ? points[hover] : null;
    const first = points[0];
    const last = points[points.length - 1];

    body = (
      <>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Share price from ${fmtPrice(first.v)} to ${fmtPrice(last.v)} USDC`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-line)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--chart-line)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((v) => (
            <g key={v}>
              <line className="chart-grid" x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} />
              <text className="chart-tick" x={M.left - 10} y={y(v)} textAnchor="end" dominantBaseline="middle">
                {v.toFixed(yDecimals)}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text
              key={t}
              className="chart-tick"
              x={x(t)}
              y={HEIGHT - 8}
              textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
            >
              {xLabel(t)}
            </text>
          ))}

          <path d={area} fill={`url(#${gradientId})`} />
          <path d={line} className="chart-line" />

          {points.map((p, i) =>
            p.live ? (
              <g key={i}>
                <circle className="chart-live-ring" cx={x(p.t)} cy={y(p.v)} r={9} />
                <circle className="chart-dot" cx={x(p.t)} cy={y(p.v)} r={4.5} />
              </g>
            ) : (
              <circle key={i} className="chart-dot" cx={x(p.t)} cy={y(p.v)} r={points.length > 60 ? 2 : 3.5} />
            ),
          )}

          {h && (
            <g>
              <line className="chart-guide" x1={x(h.t)} x2={x(h.t)} y1={M.top} y2={M.top + ih} />
              <circle className="chart-dot active" cx={x(h.t)} cy={y(h.v)} r={5.5} />
            </g>
          )}
        </svg>

        {h && (
          <div
            className="chart-tip"
            style={{
              left: x(h.t),
              top: y(h.v),
              transform: `translate(${x(h.t) > width - 170 ? "calc(-100% - 12px)" : "12px"}, -50%)`,
            }}
          >
            <span className="chart-tip-label">{h.label}</span>
            <strong>{fmtPrice(h.v, 6)} USDC</strong>
            <span className="chart-tip-label">{fmtTime(h.t)}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="chart" ref={ref}>
      {body}
    </div>
  );
}
