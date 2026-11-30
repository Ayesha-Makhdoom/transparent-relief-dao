import React, { useMemo, useRef, useState } from "react";
import { ethNumber, formatEth, formatDate, pct } from "../lib/format";

/** Cumulative donations over time - single series step-area with hover crosshair. */
export function CumulativeChart({ events, height = 280 }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const W = 1080, H = height, PAD = { l: 8, r: 8, t: 16, b: 26 };

  const points = useMemo(() => {
    const d = events.filter((e) => e.kind === "donation" && e.timestamp).slice().reverse();
    let total = 0n;
    return d.map((e) => { total += e.amount; return { t: e.timestamp, v: total, ev: e }; });
  }, [events]);

  if (points.length < 2) {
    return <div className="chart-empty">The chart appears once there are at least two donations on-chain.</div>;
  }

  const t0 = points[0].t, t1 = Math.max(points[points.length - 1].t, t0 + 1);
  const maxV = ethNumber(points[points.length - 1].v) * 1.08 || 1;
  const x = (t) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (v) => H - PAD.b - (ethNumber(v) / maxV) * (H - PAD.t - PAD.b);

  let line = `M ${x(points[0].t)} ${y(0n)} L ${x(points[0].t)} ${y(points[0].v)}`;
  for (let i = 1; i < points.length; i++) {
    line += ` L ${x(points[i].t)} ${y(points[i - 1].v)} L ${x(points[i].t)} ${y(points[i].v)}`;
  }
  const area = `${line} L ${x(points[points.length - 1].t)} ${y(0n)} Z`;

  const short = t1 - t0 < 2 * 86400;
  const tick = (t) => short ? new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : formatDate(t);
  const gridVals = [0.25, 0.5, 0.75, 1].map((k) => maxV * k / 1.08);

  const onMove = (e) => {
    const rect = ref.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 0; i < points.length; i++) if (Math.abs(x(points[i].t) - px) < Math.abs(x(points[best].t) - px)) best = i;
    setHover(best);
  };

  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="chart-wrap">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="chart" onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Cumulative donations over time">
        {gridVals.map((g, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b - (g / maxV) * (H - PAD.t - PAD.b)} y2={H - PAD.b - (g / maxV) * (H - PAD.t - PAD.b)} className="grid" />
            <text x={W - PAD.r} y={H - PAD.b - (g / maxV) * (H - PAD.t - PAD.b) - 4} className="axis-label" textAnchor="end">{g.toFixed(g < 10 ? 1 : 0)} ETH</text>
          </g>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="baseline" />
        <path d={area} className="area" />
        <path d={line} className="line" />
        <text x={PAD.l} y={H - 8} className="axis-label">{tick(t0)}</text>
        <text x={W - PAD.r} y={H - 8} className="axis-label" textAnchor="end">{tick(t1)}</text>
        {hp && (
          <g>
            <line x1={x(hp.t)} x2={x(hp.t)} y1={PAD.t} y2={H - PAD.b} className="crosshair" />
            <circle cx={x(hp.t)} cy={y(hp.v)} r="5" className="dot" />
          </g>
        )}
      </svg>
      {hp && (
        <div className="tooltip" style={{ left: `${(x(hp.t) / W) * 100}%` }}>
          <p className="tooltip-k">{formatDate(hp.t, true)}</p>
          <p><b className="num">{formatEth(hp.v, 3)} ETH</b> raised in total</p>
          <p className="muted">+{formatEth(hp.ev.amount, 3)} ETH this donation</p>
        </div>
      )}
    </div>
  );
}

/** Raised per campaign - single-hue horizontal bars with direct labels. */
export function CampaignBars({ campaigns, onSelect }) {
  const [hover, setHover] = useState(null);
  const rows = campaigns.slice().sort((a, b) => (b.raised > a.raised ? 1 : -1)).slice(0, 6);
  const max = rows.reduce((m, c) => (c.raised > m ? c.raised : m), 0n) || 1n;
  if (!rows.length) return <div className="chart-empty">No campaigns yet.</div>;
  return (
    <div className="hbars" role="list">
      {rows.map((c) => (
        <button type="button" key={c.id} className="hbar" role="listitem" onClick={() => onSelect?.(c)}
          onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover(null)}>
          <span className="hbar-label">{c.title}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${Math.max(1.5, pct(c.raised, max))}%` }} />
          </span>
          <span className="hbar-val num">{formatEth(c.raised, 2)}</span>
          {hover === c.id && (
            <span className="tooltip tooltip-inline">
              {formatEth(c.raised, 4)} of {formatEth(c.goal, 2)} ETH · {Math.round(pct(c.raised, c.goal))}% of goal · {c.donorCount} donor{c.donorCount === 1 ? "" : "s"}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Where every wei in the contract currently sits - one stacked bar + labelled legend. */
export function FundPosition({ totals }) {
  const [hover, setHover] = useState(null);
  if (!totals) return null;
  const outstanding = totals.totalAllocated - totals.totalClaimed;
  const segs = [
    { k: "paid", label: "Paid to beneficiaries", v: totals.totalClaimed, c: "var(--s1)" },
    { k: "owed", label: "Allocated, awaiting claim", v: outstanding, c: "var(--s2)" },
    { k: "earmarked", label: "Earmarked in campaigns", v: totals.campaignUnallocated, c: "var(--s3)" },
    { k: "pool", label: "General pool, unallocated", v: totals.available, c: "var(--s4)" },
  ];
  const total = segs.reduce((s, x) => s + x.v, 0n);
  return (
    <div className="fundpos">
      <div className="fundpos-bar" role="img" aria-label="Fund position breakdown">
        {total === 0n ? <span className="fundpos-empty" /> : segs.filter((s) => s.v > 0n).map((s) => (
          <span key={s.k} className={`fundpos-seg ${hover && hover !== s.k ? "dim" : ""}`} style={{ flexGrow: Number(s.v / 10n ** 12n) || 1, background: s.c }}
            onMouseEnter={() => setHover(s.k)} onMouseLeave={() => setHover(null)} title={`${s.label}: ${formatEth(s.v, 4)} ETH`} />
        ))}
      </div>
      <ul className="fundpos-legend">
        {segs.map((s) => (
          <li key={s.k} onMouseEnter={() => setHover(s.k)} onMouseLeave={() => setHover(null)} className={hover === s.k ? "on" : ""}>
            <span className="swatch" style={{ background: s.c }} />
            <span className="fundpos-label">{s.label}</span>
            <span className="num">{formatEth(s.v, 3)} ETH</span>
            <span className="muted num">{total > 0n ? `${pct(s.v, total).toFixed(1)}%` : "—"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
