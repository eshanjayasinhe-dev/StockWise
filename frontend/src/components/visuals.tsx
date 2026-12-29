"use client";

import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "motion/react";

/** Counts up to the number inside a formatted value such as "LKR 12,500". */
export function CountUp({ value }: { value: string }) {
  const reduce = useReducedMotion();
  const match = value.match(/[\d,]+(\.\d+)?/);
  const target = match ? Number(match[0].replaceAll(",", "")) : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const controls = animate(0, target, { duration: reduce ? 0 : 0.7, onUpdate: setShown });
    return () => controls.stop();
  }, [target, reduce]);
  if (!match) return <>{value}</>;
  return <>{value.replace(match[0], Math.round(shown).toLocaleString("en-US"))}</>;
}

export function StatStrip({ items }: { items: [string, number][] }) {
  return <dl className="stats">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd><CountUp value={value.toLocaleString("en-US")} /></dd></div>)}</dl>;
}

type Point = { date: string; quantity: number };

export function ForecastChart({ history, future }: { history: Point[]; future: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const past = history.slice(-35);
  const all = [...past, ...future];
  const max = Math.max(1, ...all.map((p) => p.quantity));
  const x = (i: number) => 40 + (i / Math.max(1, all.length - 1)) * 590;
  const y = (v: number) => 190 - (v / max) * 170;
  const line = (points: Point[], offset: number) => points.map((p, i) => `${i ? "L" : "M"}${x(i + offset)},${y(p.quantity)}`).join(" ");
  const point = hover === null ? null : all[hover];
  return <div className="mt-5">
    <p className="h-5 text-xs text-[var(--muted)]" aria-live="polite">{point ? `${point.date}: ${point.quantity.toFixed(1)} units (${hover! < past.length ? "actual" : "forecast"})` : "Point at the chart to see daily values."}</p>
    <div className="overflow-x-auto"><svg viewBox="0 0 640 215" role="img" aria-label="Historical daily sales and forecast demand" className="w-full min-w-[560px]" onPointerLeave={() => setHover(null)} onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); const i = Math.round((((e.clientX - box.left) / box.width) * 640 - 40) / 590 * (all.length - 1)); setHover(Math.max(0, Math.min(all.length - 1, i))); }}>
      {[0, 0.5, 1].map((t) => <g key={t}><path d={`M40 ${y(max * t)}H630`} stroke="var(--line)" /><text x="32" y={y(max * t) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{Math.round(max * t)}</text></g>)}
      <path d={line(past, 0)} fill="none" stroke="var(--navy)" strokeWidth="2.5" />
      <path d={line(future, past.length)} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeDasharray="6 4" />
      {point && <><path d={`M${x(hover!)} 20V190`} stroke="var(--muted)" strokeDasharray="3 3" /><circle cx={x(hover!)} cy={y(point.quantity)} r="4" fill="var(--teal)" /></>}
      <text x="40" y="209" fontSize="10" fill="var(--muted)">{all[0]?.date}</text><text x="630" y="209" fontSize="10" textAnchor="end" fill="var(--muted)">{all.at(-1)?.date}</text>
    </svg></div>
  </div>;
}
