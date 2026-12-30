'use client';

// The chart kit for the simulations: one SVG system for every chart type,
// themed by the --viz-* variables in globals.css. Every chart has a hover and
// keyboard readout, a data table, and a PNG download, so no value depends on
// color or on a pointer.

import { useCallback, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Download, Table2 } from 'lucide-react';
import { formatTick, formatValue, type Currency } from '@/app/lib/simulations/format';
import { niceTicks } from '@/app/lib/simulations/ticks';
import type { BarChart, BridgeChart, Chart, Format, LatticeChart, LineChart, LineSeries, RangeChart, ScatterChart, SplitChart } from '@/app/lib/simulations/types';
import { downloadPng } from './download';

const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)'];
const color = (i: number) => COLORS[i % COLORS.length];
const HEIGHT = 300;
const px = (x: number) => Math.round(x * 10) / 10;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…` : text);
// Average glyph width of the 12px label font, for reserving room.
const textWidth = (text: string) => text.length * 7.2;
// Keeps a centered label inside the drawing.
const keepIn = (x: number, text: string, width: number) => px(Math.min(width - textWidth(text) / 2 - 1, Math.max(textWidth(text) / 2 + 1, x)));

// Rendered width of the chart, so text stays 12px at any size. The server and
// the first client render use the fallback.
function useWidth(fallback = 720): [(node: HTMLDivElement | null) => void, number] {
  const [width, setWidth] = useState(fallback);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node) return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    observer.current.observe(node);
  }, []);
  return [ref, width];
}

interface Row { name: string; value: string; color?: string }
interface Tip { x: number; y: number; title: string; rows: Row[] }

function Tooltip({ tip, width }: { tip: Tip; width: number }) {
  const right = tip.x > width / 2;
  return (
    <div className='pointer-events-none absolute z-10 max-w-60 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg' style={{ top: tip.y, ...(right ? { right: width - tip.x + 12 } : { left: tip.x + 12 }) }}>
      <p className='mb-1 text-muted-foreground'>{tip.title}</p>
      {tip.rows.map((row) => (
        <p key={row.name} className='flex items-center gap-2 whitespace-nowrap'>
          {row.color && <span className='h-0.5 w-3 shrink-0' style={{ background: row.color }} />}
          <span className='font-semibold text-foreground tabular-nums'>{row.value}</span>
          <span className='truncate text-muted-foreground'>{row.name}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string; line?: boolean }[] }) {
  if (items.length < 2) return null;
  return (
    <ul className='mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
      {items.map((item) => (
        <li key={item.name} className='inline-flex items-center gap-1.5'>
          <span className={item.line ? 'h-0.5 w-4' : 'h-2.5 w-2.5 rounded-sm'} style={{ background: item.color }} aria-hidden='true' />
          {item.name}
        </li>
      ))}
    </ul>
  );
}

interface Scale { (v: number): number; lo: number; hi: number }
const scale = (lo: number, hi: number, a: number, b: number): Scale => Object.assign((v: number) => a + ((v - lo) / (hi - lo)) * (b - a), { lo, hi });

const label = { fill: 'var(--muted-foreground)', fontSize: 12 } as const;

// Axes shared by the line, bar, bridge, and scatter charts.
function YAxis({ ticks, step, y, left, right, format, currency }: { ticks: number[]; step: number; y: Scale; left: number; right: number; format: Format; currency: Currency }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={px(y(t))} y2={px(y(t))} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} />
          <text x={left - 8} y={px(y(t))} dy='0.32em' textAnchor='end' {...label} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatTick(t, format, currency, step)}</text>
        </g>
      ))}
    </g>
  );
}

const leftMargin = (labels: string[]) => Math.min(96, Math.max(30, ...labels.map(textWidth)) + 16);

function linePath(points: LineSeries['points'], x: Scale, y: Scale, step?: boolean): string {
  let path = '';
  let pen = false;
  let last = 0;
  for (const [a, b] of points) {
    if (b === null) { pen = false; continue; }
    const [sx, sy] = [px(x(a)), px(y(b))];
    path += pen ? (step ? `L${sx} ${last}L${sx} ${sy}` : `L${sx} ${sy}`) : `M${sx} ${sy}`;
    pen = true;
    last = sy;
  }
  return path;
}

const extent = (values: number[]): [number, number] => values.reduce<[number, number]>(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity]);

function nearest(points: LineSeries['points'], x: number): [number, number | null] | undefined {
  let best: [number, number | null] | undefined;
  for (const point of points) if (!best || Math.abs(point[0] - x) < Math.abs(best[0] - x)) best = point;
  return best;
}

// Where a line crosses zero, by linear interpolation between its points.
function zeroCrossings(points: LineSeries['points']): number[] {
  return points.slice(1).flatMap(([x1, y1], i) => {
    const [x0, y0] = points[i];
    if (y0 === null || y1 === null) return [];
    if (y1 === 0) return y0 === 0 ? [] : [x1];
    return y0 * y1 < 0 ? [x0 + ((x1 - x0) * -y0) / (y1 - y0)] : [];
  });
}

// Names beside the line ends, when there is room and the ends sit far enough
// apart to read. They replace the legend; otherwise the legend stays.
const END_GAP = 15;
function endLabels(series: LineSeries[], width: number, y: Scale): { name: string; y: number; color: string }[] {
  if (width < 640 || series.length < 2 || series.length > 4) return [];
  const last = Math.max(...series.flatMap((s) => s.points.map((q) => q[0])));
  const ends = series.map((s, i) => ({ name: s.name, end: s.points.at(-1), color: color(i) }));
  if (ends.some((e) => !e.end || e.end[1] === null || e.end[0] !== last || e.end[1] < y.lo || e.end[1] > y.hi || textWidth(e.name) > 165)) return [];
  const placed = ends.map((e) => ({ name: e.name, y: y(e.end![1]!), color: e.color }));
  const sorted = [...placed].sort((a, b) => a.y - b.y);
  return sorted.some((e, i) => i > 0 && e.y - sorted[i - 1].y < END_GAP) ? [] : placed;
}

function LineView({ chart, currency, width, id }: { chart: LineChart; currency: Currency; width: number; id: string }) {
  const [at, setAt] = useState<number | null>(null);
  const main = chart.series.filter((s) => !s.muted);
  const muted = chart.series.filter((s) => s.muted);
  const plotted = useMemo(() => {
    const all = chart.series.flatMap((s) => s.points);
    const xs = extent(all.map((q) => q[0]));
    const ys = extent([
      ...all.flatMap((q) => (q[1] === null ? [] : [q[1]])),
      ...(chart.y.zero ? [0] : []),
      ...(chart.refs ?? []).filter((r) => r.axis === 'y').map((r) => r.value),
    ]);
    return { xs, ys };
  }, [chart]);
  if (!Number.isFinite(plotted.ys[0])) return <p className='py-12 text-center text-sm text-muted-foreground'>Nothing to plot for these inputs.</p>;
  const yt = niceTicks(chart.y.min ?? plotted.ys[0], chart.y.max ?? plotted.ys[1], 5);
  const [yLo, yHi] = [chart.y.min ?? yt.lo, chart.y.max !== undefined ? Math.min(yt.hi, Math.max(chart.y.max, plotted.ys[0])) : yt.hi];
  const ticks = yt.ticks.filter((t) => t >= yLo - 1e-12 && t <= yHi + 1e-12);
  const left = leftMargin(ticks.map((t) => formatTick(t, chart.y.format, currency, yt.step)));
  const [top, bottom] = [22, HEIGHT - 42];
  const y = scale(yLo, yHi === yLo ? yLo + 1 : yHi, bottom, top);
  const ends = endLabels(main, width, y);
  const right = width - 14 - (ends.length ? Math.max(...ends.map((e) => textWidth(e.name))) : 0);
  const [x0, x1] = plotted.xs[0] === plotted.xs[1] ? [plotted.xs[0] - 1, plotted.xs[1] + 1] : plotted.xs;
  const x = scale(x0, x1, left, right);
  const xt = niceTicks(x0, x1, Math.max(2, Math.floor((right - left) / 90)));
  const base = Math.min(bottom, Math.max(top, y(Math.max(yLo, Math.min(yHi, 0)))));
  const lead = main[0];
  const solid = lead.points.filter((q) => q[1] !== null);
  const tint = chart.zones && solid.length > 1 ? `${linePath(solid, x, y)}L${px(x(solid.at(-1)![0]))} ${px(base)}L${px(x(solid[0][0]))} ${px(base)}Z` : null;
  const [low, high] = (chart.band ?? []).map((name) => main.find((s) => s.name === name)?.points.filter((q) => q[1] !== null));
  const range = low?.length && high?.length ? `${linePath(low, x, y)}${linePath([...high].reverse(), x, y).replace('M', 'L')}Z` : null;
  const move = (clientX: number, box: DOMRect) => setAt(nearest(lead.points, x0 + ((clientX - box.left - left) / (right - left)) * (x1 - x0))?.[0] ?? null);
  const onKey = (event: KeyboardEvent) => {
    const i = at === null ? -1 : lead.points.findIndex((q) => q[0] === at);
    const jump = Math.max(1, Math.round(lead.points.length / 40));
    const next = event.key === 'ArrowRight' ? Math.min(lead.points.length - 1, i + jump) : event.key === 'ArrowLeft' ? Math.max(0, i - jump) : event.key === 'Home' ? 0 : event.key === 'End' ? lead.points.length - 1 : event.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setAt(next === null ? null : lead.points[next][0]);
  };
  const hits = at === null ? [] : main.map((s, i) => ({ name: s.name, color: color(i), point: nearest(s.points, at) })).filter((h) => h.point && h.point[1] !== null);
  const visible = (v: number, lo: number, hi: number) => v >= lo - 1e-9 && v <= hi + 1e-9;
  // Vertical reference labels take turns on two rows so near ones stay legible.
  const xRefs = (chart.refs ?? []).filter((r) => r.axis === 'x' && visible(r.value, x0, x1)).sort((a, b) => a.value - b.value);
  return (
    <>
      {ends.length === 0 && <Legend items={main.map((s, i) => ({ name: s.name, color: color(i), line: true }))} />}
      <div className='relative'>
        <svg
          id={id} viewBox={`0 0 ${width} ${HEIGHT}`} width='100%' height={HEIGHT} role='img' tabIndex={0} aria-label={`${chart.title}. ${chart.x.label} against ${chart.y.label}. Use the arrow keys to read values, or open the data table.`}
          className='touch-pan-y rounded outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary'
          onPointerMove={(e: PointerEvent<SVGSVGElement>) => move(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setAt(null)} onKeyDown={onKey} onBlur={() => setAt(null)}
        >
          <defs><clipPath id={`${id}-clip`}><rect x={left} y={top - 2} width={Math.max(0, right - left)} height={bottom - top + 4} /></clipPath>
            {chart.zones && <><clipPath id={`${id}-gain`}><rect x={left} y={top} width={Math.max(0, right - left)} height={Math.max(0, base - top)} /></clipPath><clipPath id={`${id}-loss`}><rect x={left} y={base} width={Math.max(0, right - left)} height={Math.max(0, bottom - base)} /></clipPath></>}
          </defs>
          <YAxis ticks={ticks} step={yt.step} y={y} left={left} right={right} format={chart.y.format} currency={currency} />
          {xt.ticks.filter((t) => visible(t, x0, x1)).map((t) => {
            const text = formatTick(t, chart.x.format, currency, xt.step);
            return <text key={t} x={keepIn(x(t), text, width)} y={bottom + 18} textAnchor='middle' {...label}>{text}</text>;
          })}
          <text x={(left + right) / 2} y={HEIGHT - 5} textAnchor='middle' {...label}>{chart.x.label}</text>
          {tint && <><path d={tint} fill='var(--good)' fillOpacity={0.16} clipPath={`url(#${id}-gain)`} /><path d={tint} fill='var(--bad)' fillOpacity={0.16} clipPath={`url(#${id}-loss)`} /></>}
          {range && <path d={range} fill={color(0)} fillOpacity={0.14} clipPath={`url(#${id}-clip)`} />}
          <g clipPath={`url(#${id}-clip)`} fill='none' strokeLinejoin='round' strokeLinecap='round'>
            {(chart.shade ?? []).map((band, i) => {
              const inside = lead.points.filter((q) => q[1] !== null && q[0] >= band.from && q[0] <= band.to);
              if (inside.length < 2) return null;
              return <path key={i} d={`${linePath(inside, x, y)}L${px(x(inside.at(-1)![0]))} ${px(base)}L${px(x(inside[0][0]))} ${px(base)}Z`} fill={color(1)} fillOpacity={0.28} stroke='none' />;
            })}
            {muted.map((s) => <path key={s.name} d={linePath(s.points, x, y, s.step)} stroke='var(--muted-foreground)' strokeOpacity={muted.length > 6 ? 0.28 : 0.6} strokeWidth={1} />)}
            {main.map((s, i) => <path key={s.name} d={linePath(s.points, x, y, s.step)} stroke={color(i)} strokeWidth={2} />)}
          </g>
          {(chart.refs ?? []).filter((r) => r.axis === 'y' && visible(r.value, yLo, yHi)).map((r) => (
            <g key={`${r.label}-y`}>
              <line x1={left} x2={right} y1={px(y(r.value))} y2={px(y(r.value))} stroke='var(--muted-foreground)' strokeWidth={1.5} strokeDasharray='6 4' />
              <text x={right} y={px(y(r.value)) - 5} textAnchor='end' {...label} stroke='var(--card)' strokeWidth={4} paintOrder='stroke'>{r.label}: {formatValue(r.value, chart.y.format, currency)}</text>
            </g>
          ))}
          {xRefs.map((r, i) => {
            const sx = px(x(r.value));
            const text = `${r.label}: ${formatValue(r.value, chart.x.format, currency)}`;
            const half = textWidth(text) / 2;
            return (
              <g key={`${r.label}-x`}>
                <line x1={sx} x2={sx} y1={top} y2={bottom} stroke='var(--muted-foreground)' strokeWidth={1.5} strokeDasharray='6 4' />
                <text x={Math.min(right - half, Math.max(left + half, sx))} y={i % 2 ? 26 : 12} textAnchor='middle' {...label} stroke='var(--card)' strokeWidth={4} paintOrder='stroke'>{text}</text>
              </g>
            );
          })}
          {chart.zones && zeroCrossings(lead.points).map((v) => <circle key={v} cx={px(x(v))} cy={px(y(0))} r={4.5} fill='var(--card)' stroke={color(0)} strokeWidth={2} />)}
          {ends.map((e) => <text key={e.name} x={right + 8} y={px(e.y)} dy='0.32em' {...label}>{e.name}</text>)}
          {at !== null && (
            <g>
              <line x1={px(x(at))} x2={px(x(at))} y1={top} y2={bottom} stroke='var(--viz-axis)' />
              {hits.filter((h) => visible(h.point![1]!, yLo, yHi)).map((h) => <circle key={h.name} cx={px(x(h.point![0]))} cy={px(y(h.point![1]!))} r={4.5} fill={h.color} stroke='var(--card)' strokeWidth={2} />)}
            </g>
          )}
        </svg>
        {at !== null && hits.length > 0 && <Tooltip width={width} tip={{ x: x(at), y: top, title: `${chart.x.label}: ${formatValue(at, chart.x.format, currency)}`, rows: hits.map((h) => ({ name: main.length > 1 ? h.name : chart.y.label, value: formatValue(h.point![1], chart.y.format, currency), color: h.color })) }} />}
      </div>
    </>
  );
}

// Rounds only the end of a bar away from the baseline.
function barPath(x: number, w: number, from: number, to: number, round = true): string {
  const r = round ? Math.min(4, w / 2, Math.abs(to - from)) : 0;
  const d = to < from ? 1 : -1;
  return `M${px(x)} ${px(from)}V${px(to + d * r)}Q${px(x)} ${px(to)} ${px(x + r)} ${px(to)}H${px(x + w - r)}Q${px(x + w)} ${px(to)} ${px(x + w)} ${px(to + d * r)}V${px(from)}Z`;
}

// Bars and bridges share a layout: categories along x, one hover target each.
function Columns({ title, categories, xLabel, yLabel, format, currency, width: room, id, range, draw, tip, emphasis }: {
  title: string; categories: string[]; xLabel: string; yLabel: string; format: Format; currency: Currency; width: number; id: string; range: [number, number];
  draw: (i: number, x: number, w: number, y: Scale) => ReactNode; tip: (i: number) => Row[]; emphasis?: (i: number) => boolean;
}) {
  const [at, setAt] = useState<number | null>(null);
  const yt = niceTicks(Math.min(0, range[0]), Math.max(0, range[1]), 5);
  const left = leftMargin(yt.ticks.map((t) => formatTick(t, format, currency, yt.step)));
  const longest = Math.max(...categories.map(textWidth));
  // Skip labels when they are ordered values; wrap them when they are names,
  // and scroll sideways rather than cut a name short.
  const named = categories.length <= 12 && longest > 40;
  const word = Math.max(...categories.flatMap((c) => c.split(' ')).map(textWidth));
  const width = named ? Math.max(room, left + 10 + categories.length * (word + 8)) : room;
  const right = width - 10;
  const band = (right - left) / categories.length;
  const every = named ? 1 : Math.max(1, Math.ceil((longest + 10) / band));
  const lines = (text: string) => {
    const max = Math.max(4, Math.floor((band - 6) / 7.2));
    if (!named || text.length <= max) return [text];
    const out: string[] = [];
    for (const word of text.split(' ')) if (out.length && `${out.at(-1)} ${word}`.length <= max) out[out.length - 1] += ` ${word}`; else out.push(word);
    return out.slice(0, 3).map((t, i) => clip(i === 2 && out.length > 3 ? `${t}…` : t, max));
  };
  const labels = categories.map(lines);
  const depth = Math.max(...labels.map((l) => l.length));
  const height = HEIGHT + (depth - 1) * 14;
  const [top, bottom] = [12, HEIGHT - 42];
  const y = scale(yt.lo, yt.hi, bottom, top);
  const onKey = (event: KeyboardEvent) => {
    const next = event.key === 'ArrowRight' ? Math.min(categories.length - 1, (at ?? -1) + 1) : event.key === 'ArrowLeft' ? Math.max(0, (at ?? 1) - 1) : event.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setAt(next);
  };
  return (
    <div className={width > room ? 'overflow-x-auto' : ''}><div className='relative' style={width > room ? { width } : undefined}>
      <svg id={id} viewBox={`0 0 ${width} ${height}`} width='100%' height={height} role='img' tabIndex={0} aria-label={`${title}. ${yLabel} by ${xLabel}. Use the arrow keys to read values, or open the data table.`}
        className='touch-pan-y rounded outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary' onKeyDown={onKey} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientX - box.left - left) / band); setAt(i >= 0 && i < categories.length ? i : null); }}>
        <YAxis ticks={yt.ticks} step={yt.step} y={y} left={left} right={right} format={format} currency={currency} />
        {at !== null && <rect x={px(left + at * band)} y={top} width={px(band)} height={bottom - top} fill='var(--muted-foreground)' fillOpacity={0.12} />}
        {categories.map((_, i) => <g key={i}>{draw(i, left + i * band, band, y)}</g>)}
        {categories.map((c, i) => i % every === 0 && (
          <text key={i} x={px(left + (i + 0.5) * band)} y={bottom + 18} textAnchor='middle' {...label} fontWeight={emphasis?.(i) ? 600 : undefined}>
            {labels[i].map((t, k) => <tspan key={k} x={px(left + (i + 0.5) * band)} dy={k ? 14 : 0}>{t}</tspan>)}
          </text>
        ))}
        {xLabel && <text x={(left + right) / 2} y={height - 5} textAnchor='middle' {...label}>{xLabel}</text>}
      </svg>
      {at !== null && <Tooltip width={width} tip={{ x: left + (at + 0.5) * band, y: top, title: categories[at], rows: tip(at) }} />}
    </div></div>
  );
}

function BarView({ chart, currency, width, id }: { chart: BarChart; currency: Currency; width: number; id: string }) {
  const sums = chart.categories.map((_, i) => chart.series.reduce<[number, number]>(([neg, pos], s) => (s.values[i] < 0 ? [neg + s.values[i], pos] : [neg, pos + s.values[i]]), [0, 0]));
  const range = chart.stacked ? extent(sums.flat()) : extent(chart.series.flatMap((s) => s.values));
  return (
    <>
      <Legend items={chart.series.map((s, i) => ({ name: s.name, color: color(i) }))} />
      <Columns title={chart.title} categories={chart.categories} xLabel={chart.x.label} yLabel={chart.y.label} format={chart.y.format} currency={currency} width={width} id={id} range={range}
        tip={(i) => chart.series.map((s, k) => ({ name: chart.series.length > 1 ? s.name : chart.y.label, value: formatValue(s.values[i], chart.y.format, currency), color: color(k) }))}
        draw={(i, x, band, y) => {
          if (chart.stacked) {
            const w = Math.max(1, Math.min(28, band - 2));
            let [neg, pos] = [0, 0];
            const lastPos = chart.series.findLastIndex((s) => s.values[i] > 0);
            return chart.series.map((s, k) => {
              const v = s.values[i];
              if (v === 0) return null;
              const from = v < 0 ? neg : pos;
              if (v < 0) neg += v; else pos += v;
              const [a, b] = [y(from), y(from + v)];
              // A gap in the card color separates the segments.
              const gap = Math.abs(a - b) > 4 && from !== 0 ? (v > 0 ? -1.5 : 1.5) : 0;
              return <path key={k} d={barPath(x + (band - w) / 2, w, a + gap, b, k === lastPos || v < 0)} fill={color(k)} />;
            });
          }
          const n = chart.series.length;
          const w = Math.max(1, Math.min(24, (band - Math.min(12, band * 0.25)) / n - (n > 1 ? 2 : 0)));
          const start = x + (band - n * w - (n - 1) * 2) / 2;
          return chart.series.map((s, k) => <path key={k} d={barPath(start + k * (w + 2), w, y(0), y(s.values[i]))} fill={color(k)} />);
        }} />
    </>
  );
}

// Where each step starts and ends on the axis.
function bridgeSpans(steps: BridgeChart['steps']) {
  let run = 0;
  return steps.map((s) => {
    const from = s.total ? 0 : run;
    run = from + s.value;
    return { ...s, from, to: run };
  });
}

function BridgeView({ chart, currency, width, id }: { chart: BridgeChart; currency: Currency; width: number; id: string }) {
  const steps = bridgeSpans(chart.steps);
  const fill = (s: (typeof steps)[number]) => (s.total ? 'var(--viz-1)' : s.value >= 0 ? 'var(--viz-3)' : 'var(--viz-2)');
  return (
    <>
      <Legend items={[...(steps.some((s) => s.total) ? [{ name: 'Total', color: 'var(--viz-1)' }] : []), { name: 'Adds', color: 'var(--viz-3)' }, { name: 'Subtracts', color: 'var(--viz-2)' }]} />
      <Columns title={chart.title} categories={steps.map((s) => s.label)} xLabel='' yLabel='Amount' format={chart.format} currency={currency} width={width} id={id} range={extent(steps.flatMap((s) => [s.from, s.to]))} emphasis={(i) => Boolean(steps[i].total)}
        tip={(i) => [{ name: steps[i].total ? 'Total' : 'Change', value: formatValue(steps[i].value, chart.format, currency), color: fill(steps[i]) }, ...(steps[i].total ? [] : [{ name: 'Running total', value: formatValue(steps[i].to, chart.format, currency) }])]}
        draw={(i, x, band, y) => {
          const s = steps[i];
          const w = Math.min(44, band * 0.7);
          const [a, b] = [y(s.from), y(s.to)];
          return (
            <>
              <rect x={px(x + (band - w) / 2)} width={px(w)} y={px(Math.min(a, b))} height={px(Math.max(1.5, Math.abs(a - b)))} rx={2} fill={fill(s)} />
              {i < steps.length - 1 && <line x1={px(x + (band + w) / 2)} x2={px(x + band + (band - w) / 2)} y1={px(b)} y2={px(b)} stroke='var(--viz-axis)' />}
            </>
          );
        }} />
    </>
  );
}

// Puts each point's label in the first of six spots that is free and inside
// the plot. A label with no free spot is left out: the readout still has it.
function placeLabels(points: { key: string; text: string; cx: number; cy: number }[], left: number, right: number) {
  const taken: [number, number, number, number][] = points.map((q) => [q.cx - 6, q.cy - 6, q.cx + 6, q.cy + 6]);
  const out = new Map<string, { x: number; y: number; text: string }>();
  for (const { key, text, cx, cy } of points) {
    if (!text) continue;
    const w = textWidth(text);
    for (const [x, y] of [[cx + 9, cy - 6], [cx + 9, cy + 14], [cx - 9 - w, cy - 6], [cx - 9 - w, cy + 14], [cx - w / 2, cy - 12], [cx - w / 2, cy + 22]]) {
      const box: [number, number, number, number] = [x, y - 11, x + w, y + 3];
      if (box[0] < left || box[2] > right || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box);
      out.set(key, { x, y, text });
      break;
    }
  }
  return out;
}

function ScatterView({ chart, currency, width, id }: { chart: ScatterChart; currency: Currency; width: number; id: string }) {
  const [hit, setHit] = useState<{ g: number; i: number } | null>(null);
  const strong = chart.groups.some((g) => g.emphasis);
  const groups = chart.groups.map((g, i) => ({ ...g, fill: strong && !g.emphasis ? 'var(--muted-foreground)' : color(i), soft: strong && !g.emphasis }));
  const lines = (chart.lines ?? []).map((l, i) => ({ ...l, stroke: l.muted ? 'var(--muted-foreground)' : color(groups.length + i) }));
  const all = [...groups.flatMap((g) => g.points), ...lines.flatMap((l) => l.points.filter((q): q is [number, number] => q[1] !== null))];
  if (!all.length) return <p className='py-12 text-center text-sm text-muted-foreground'>Nothing to plot for these inputs.</p>;
  const [xs, ys] = [extent(all.map((q) => q[0])), extent(all.map((q) => q[1]))];
  const yt = niceTicks(ys[0], ys[1], 5);
  const left = leftMargin(yt.ticks.map((t) => formatTick(t, chart.y.format, currency, yt.step)));
  const [top, bottom, right] = [14, HEIGHT + 20 - 42, width - 16];
  const xt = niceTicks(xs[0], xs[1], Math.max(2, Math.floor((right - left) / 90)));
  const x = scale(xt.lo, xt.hi, left, right);
  const y = scale(yt.lo, yt.hi, bottom, top);
  const spots = placeLabels(groups.filter((g) => g.points.length <= 40).flatMap((g) => g.points.map((q, i) => ({ key: `${g.name}-${i}`, text: g.labels?.[i] ? clip(g.labels[i], 22) : '', cx: x(q[0]), cy: y(q[1]) }))), left, right);
  const flat = groups.flatMap((g, gi) => g.points.map((_, i) => ({ g: gi, i })));
  const find = (mx: number, my: number) => {
    let best: { g: number; i: number } | null = null;
    let distance = 28 ** 2;
    groups.forEach((g, gi) => g.points.forEach((q, i) => {
      // Labeled points win ties against the background cloud.
      const d = (x(q[0]) - mx) ** 2 + (y(q[1]) - my) ** 2 + (g.soft ? 40 : 0);
      if (d < distance) { distance = d; best = { g: gi, i }; }
    }));
    return best;
  };
  const point = hit && groups[hit.g]?.points[hit.i];
  const onKey = (event: KeyboardEvent) => {
    const now = hit ? flat.findIndex((q) => q.g === hit.g && q.i === hit.i) : -1;
    const next = event.key === 'ArrowRight' ? Math.min(flat.length - 1, now + 1) : event.key === 'ArrowLeft' ? Math.max(0, now - 1) : event.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setHit(next === null ? null : flat[next]);
  };
  return (
    <>
      <Legend items={[...groups.map((g) => ({ name: g.name, color: g.fill })), ...lines.map((l) => ({ name: l.name, color: l.stroke, line: true }))]} />
      <div className='relative'>
        <svg id={id} viewBox={`0 0 ${width} ${HEIGHT + 20}`} width='100%' height={HEIGHT + 20} role='img' tabIndex={0} aria-label={`${chart.title}. ${chart.y.label} against ${chart.x.label}. Use the arrow keys to read points, or open the data table.`}
          className='touch-pan-y rounded outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary' onKeyDown={onKey} onBlur={() => setHit(null)} onPointerLeave={() => setHit(null)}
          onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setHit(find(e.clientX - box.left, e.clientY - box.top)); }}>
          <YAxis ticks={yt.ticks} step={yt.step} y={y} left={left} right={right} format={chart.y.format} currency={currency} />
          {xt.ticks.map((t) => { const text = formatTick(t, chart.x.format, currency, xt.step); return <text key={t} x={keepIn(x(t), text, width)} y={bottom + 18} textAnchor='middle' {...label}>{text}</text>; })}
          <text x={(left + right) / 2} y={HEIGHT + 15} textAnchor='middle' {...label}>{chart.x.label}</text>
          {groups.filter((g) => g.points.length > 40).map((g) => (
            // One path of round-capped dots: thousands of circles would bloat the page.
            <path key={g.name} d={g.points.map((q) => `M${px(x(q[0]))} ${px(y(q[1]))}h0`).join('')} stroke={g.fill} strokeOpacity={g.soft ? 0.35 : 0.55} strokeWidth={g.soft ? 3.5 : 5} strokeLinecap='round' />
          ))}
          {lines.map((l) => <path key={l.name} d={linePath(l.points, x, y)} fill='none' stroke={l.stroke} strokeWidth={l.muted ? 1.25 : 2} strokeLinejoin='round' strokeLinecap='round' />)}
          {groups.filter((g) => g.points.length <= 40).map((g) => g.points.map((q, i) => {
            const [cx, cy] = [px(x(q[0])), px(y(q[1]))];
            const spot = spots.get(`${g.name}-${i}`);
            return (
              <g key={`${g.name}-${i}`}>
                <circle cx={cx} cy={cy} r={5} fill={g.fill} stroke='var(--card)' strokeWidth={2} />
                {spot && <text x={px(spot.x)} y={px(spot.y)} {...label} stroke='var(--card)' strokeWidth={4} paintOrder='stroke'>{spot.text}</text>}
              </g>
            );
          }))}
          {point && <circle cx={px(x(point[0]))} cy={px(y(point[1]))} r={7} fill='none' stroke='var(--foreground)' strokeWidth={1.5} />}
        </svg>
        {hit && point && <Tooltip width={width} tip={{ x: x(point[0]), y: Math.max(0, y(point[1]) - 40), title: groups[hit.g].labels?.[hit.i] ?? groups[hit.g].name, rows: [{ name: chart.x.label, value: formatValue(point[0], chart.x.format, currency) }, { name: chart.y.label, value: formatValue(point[1], chart.y.format, currency) }] }} />}
      </div>
    </>
  );
}

function SplitView({ chart, currency, width, id }: { chart: SplitChart; currency: Currency; width: number; id: string }) {
  const parts = chart.parts.map((q, i) => ({ ...q, fill: color(i) })).filter((q) => q.value > 0);
  const total = parts.reduce((t, q) => t + q.value, 0);
  if (!(total > 0)) return <p className='py-8 text-center text-sm text-muted-foreground'>Nothing to split for these inputs.</p>;
  const room = width - (parts.length - 1) * 2;
  const offsets = parts.map((_, i) => parts.slice(0, i).reduce((t, q) => t + (q.value / total) * room + 2, 0));
  return (
    <>
      <svg id={id} viewBox={`0 0 ${width} 32`} width='100%' height={32} role='img' aria-label={`${chart.title}: ${parts.map((q) => `${q.label} ${formatValue(q.value / total, 'pct')}`).join(', ')}`}>
        {parts.map((q, i) => {
          const w = (q.value / total) * room;
          return <rect key={q.label} x={px(offsets[i])} width={px(Math.max(1, w))} height={32} rx={Math.min(4, w / 2)} fill={q.fill} />;
        })}
      </svg>
      <ul className='mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2'>
        {parts.map((q) => (
          <li key={q.label} className='flex items-center gap-2'>
            <span className='h-2.5 w-2.5 shrink-0 rounded-sm' style={{ background: q.fill }} aria-hidden='true' />
            <span className='text-muted-foreground'>{q.label}</span>
            <span className='ml-auto font-medium tabular-nums text-foreground'>{formatValue(q.value, chart.format, currency)}</span>
            <span className='w-12 text-right tabular-nums text-muted-foreground'>{((q.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function RangeView({ chart, currency, width, id }: { chart: RangeChart; currency: Currency; width: number; id: string }) {
  const values = [...chart.bars.flatMap((b) => [b.low, b.high]), ...(chart.ref ? [chart.ref.value] : [])];
  const [lo, hi] = extent(values);
  const left = Math.min(150, Math.max(...chart.bars.map((b) => textWidth(b.label))) + 12);
  const right = width - 14;
  const t = niceTicks(lo, hi, Math.max(2, Math.floor((right - left) / 90)));
  // Room at both ends for the value labels beside each bar.
  const pad = 56;
  const x = scale(t.lo, t.hi, left + pad, right - pad);
  const row = 38;
  const [top, height] = [26, 26 + chart.bars.length * row + 30];
  return (
    <svg id={id} viewBox={`0 0 ${width} ${height}`} width='100%' height={height} role='img' aria-label={`${chart.title}: ${chart.bars.map((b) => `${b.label} ${formatValue(b.low, chart.format, currency)} to ${formatValue(b.high, chart.format, currency)}`).join('; ')}`}>
      {t.ticks.map((v) => (
        <g key={v}><line x1={px(x(v))} x2={px(x(v))} y1={top} y2={height - 26} stroke='var(--viz-grid)' /><text x={px(x(v))} y={height - 8} textAnchor='middle' {...label}>{formatTick(v, chart.format, currency, t.step)}</text></g>
      ))}
      {chart.bars.map((b, i) => {
        const cy = top + i * row + row / 2;
        return (
          <g key={b.label}>
            <text x={0} y={cy} dy='0.32em' {...label}>{clip(b.label, 22)}</text>
            <rect x={px(x(b.low))} width={px(Math.max(2, x(b.high) - x(b.low)))} y={cy - 9} height={18} rx={4} fill='var(--viz-1)' />
            {b.mid !== undefined && <line x1={px(x(b.mid))} x2={px(x(b.mid))} y1={cy - 9} y2={cy + 9} stroke='var(--card)' strokeWidth={3} />}
            <text x={px(x(b.low)) - 6} y={cy} dy='0.32em' textAnchor='end' {...label} stroke='var(--card)' strokeWidth={4} paintOrder='stroke'>{formatTick(b.low, chart.format, currency, t.step / 10)}</text>
            <text x={px(x(b.high)) + 6} y={cy} dy='0.32em' {...label} stroke='var(--card)' strokeWidth={4} paintOrder='stroke'>{formatTick(b.high, chart.format, currency, t.step / 10)}</text>
          </g>
        );
      })}
      {chart.ref && (
        <g>
          <line x1={px(x(chart.ref.value))} x2={px(x(chart.ref.value))} y1={top - 6} y2={height - 26} stroke='var(--muted-foreground)' strokeWidth={1.5} strokeDasharray='6 4' />
          <text x={px(Math.max(left + 50, Math.min(right - 70, x(chart.ref.value))))} y={12} textAnchor='middle' {...label}>{chart.ref.label}: {formatValue(chart.ref.value, chart.format, currency)}</text>
        </g>
      )}
    </svg>
  );
}

function LatticeView({ chart, currency, id }: { chart: LatticeChart; currency: Currency; id: string }) {
  const depth = chart.levels.length - 1;
  const [dx, dy, w, h] = [84, 34, 66, 24];
  const [width, height] = [depth * dx + w + 8, (depth + 1) * dy + 26];
  const at = (i: number, j: number) => [4 + i * dx, 6 + (depth / 2 + i / 2 - j) * dy] as const;
  const [lo, hi] = extent(chart.levels.flat());
  return (
    <div className='overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary' tabIndex={0} role='group' aria-label={`${chart.title}, scrollable`}>
      <svg id={id} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role='img' aria-label={`${chart.title}: ${chart.levels.length} steps from ${formatValue(chart.levels[0][0], chart.format, currency)}, ending between ${formatValue(chart.levels[depth][0], chart.format, currency)} and ${formatValue(chart.levels[depth].at(-1)!, chart.format, currency)}`} className='mx-auto block max-w-none'>
        {chart.levels.slice(0, -1).map((level, i) => level.map((_, j) => [j, j + 1].map((k) => { const [[x1, y1], [x2, y2]] = [at(i, j), at(i + 1, k)]; return <line key={`${i}-${j}-${k}`} x1={x1 + w} y1={y1 + h / 2} x2={x2} y2={y2 + h / 2} stroke='var(--viz-axis)' />; })))}
        {chart.levels.map((level, i) => level.map((v, j) => { const [x, y] = at(i, j); return <g key={`${i}-${j}`}><rect x={x} y={y} width={w} height={h} rx={5} fill='var(--card)' /><rect x={x} y={y} width={w} height={h} rx={5} fill='var(--viz-1)' fillOpacity={0.08 + 0.3 * (hi > lo ? (v - lo) / (hi - lo) : 0)} stroke='var(--border)' /><text x={x + w / 2} y={y + h / 2} dy='0.34em' textAnchor='middle' fontSize={12} fill='var(--foreground)' style={{ fontVariantNumeric: 'tabular-nums' }}>{formatValue(v, chart.format, currency)}</text></g>; }))}
        {chart.levels.map((_, i) => <text key={i} x={4 + i * dx + w / 2} y={height - 5} textAnchor='middle' {...label}>{i === 0 ? 'Now' : `Step ${i}`}</text>)}
      </svg>
    </div>
  );
}

// The numbers behind a chart, for the table view and the CSV export.
export function chartData(chart: Chart): { columns: { label: string; format?: Format }[]; rows: (string | number | null)[][] } {
  switch (chart.type) {
    case 'line': {
      const series = chart.series.filter((s) => !s.muted || chart.series.length <= 6);
      const xs = [...new Set(series.flatMap((s) => s.points.map((q) => q[0])))].sort((a, b) => a - b);
      const maps = series.map((s) => new Map(s.points));
      return { columns: [{ label: chart.x.label, format: chart.x.format }, ...series.map((s) => ({ label: s.name, format: chart.y.format }))], rows: xs.map((x) => [x, ...maps.map((q) => q.get(x) ?? null)]) };
    }
    case 'bar': return { columns: [{ label: chart.x.label || 'Item' }, ...chart.series.map((s) => ({ label: s.name, format: chart.y.format }))], rows: chart.categories.map((c, i) => [c, ...chart.series.map((s) => s.values[i])]) };
    case 'bridge': return { columns: [{ label: 'Step' }, { label: 'Amount', format: chart.format }], rows: chart.steps.map((s) => [s.label, s.value]) };
    case 'scatter': return { columns: [{ label: 'Series' }, { label: chart.x.label, format: chart.x.format }, { label: chart.y.label, format: chart.y.format }], rows: [...chart.groups.flatMap((g) => g.points.map((q, i) => [g.labels?.[i] ?? g.name, ...q])), ...(chart.lines ?? []).flatMap((l) => l.points.map((q) => [l.name, ...q]))] };
    case 'split': return { columns: [{ label: 'Part' }, { label: 'Amount', format: chart.format }], rows: chart.parts.map((q) => [q.label, q.value]) };
    case 'range': return { columns: [{ label: 'Method' }, { label: 'Low', format: chart.format }, { label: 'Middle', format: chart.format }, { label: 'High', format: chart.format }], rows: chart.bars.map((b) => [b.label, b.low, b.mid ?? null, b.high]) };
    case 'lattice': return { columns: [{ label: 'Step', format: 'int' }, { label: 'Up moves', format: 'int' }, { label: 'Value', format: chart.format }], rows: chart.levels.flatMap((l, i) => l.map((v, j) => [i, j, v])) };
  }
}

const TABLE_ROWS = 200;

export function ChartCard({ chart, currency, name, plain }: { chart: Chart; currency: Currency; name: string; plain?: boolean }) {
  const id = `chart-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [ref, width] = useWidth();
  const [table, setTable] = useState(false);
  const data = table ? chartData(chart) : null;
  const shared = { currency, width, id };
  const button = 'inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary';
  return (
    <figure className={plain ? '' : 'min-w-0 rounded-2xl border border-border bg-card p-4 md:p-5'}>
      <figcaption className='mb-3 flex items-start justify-between gap-3'>
        <span className='pt-1 text-sm font-semibold text-foreground'>{chart.title}</span>
        <span className='no-print flex shrink-0'>
          <button type='button' className={button} aria-pressed={table} aria-label={`${table ? 'Hide' : 'Show'} data table: ${chart.title}`} title='Data table' onClick={() => setTable(!table)}><Table2 className='h-4 w-4' aria-hidden='true' /></button>
          <button type='button' className={button} aria-label={`Download PNG: ${chart.title}`} title='Download PNG' onClick={() => downloadPng(id, `${name}-${chart.title}`)}><Download className='h-4 w-4' aria-hidden='true' /></button>
        </span>
      </figcaption>
      <div ref={ref} className='min-w-0'>
        {chart.type === 'line' && <LineView chart={chart} {...shared} />}
        {chart.type === 'bar' && <BarView chart={chart} {...shared} />}
        {chart.type === 'bridge' && <BridgeView chart={chart} {...shared} />}
        {chart.type === 'scatter' && <ScatterView chart={chart} {...shared} />}
        {chart.type === 'split' && <SplitView chart={chart} {...shared} />}
        {chart.type === 'range' && <RangeView chart={chart} {...shared} />}
        {chart.type === 'lattice' && <LatticeView chart={chart} currency={currency} id={id} />}
      </div>
      {chart.note && <p className='mt-2 text-xs text-muted-foreground'>{chart.note}</p>}
      {data && (
        <div className='mt-3 max-h-72 overflow-auto rounded border border-border focus-visible:outline-2 focus-visible:outline-primary' tabIndex={0} role='region' aria-label={`Data: ${chart.title}`}>
          <table className='w-full text-xs tabular-nums'>
            <thead className='sticky top-0 bg-muted text-left text-foreground'><tr>{data.columns.map((c, i) => <th key={i} scope='col' className='px-3 py-2 font-medium'>{c.label}</th>)}</tr></thead>
            <tbody>{data.rows.slice(0, TABLE_ROWS).map((row, i) => <tr key={i} className='border-t border-border'>{row.map((cell, k) => <td key={k} className='px-3 py-1.5'>{typeof cell === 'number' ? formatValue(cell, data.columns[k].format ?? 'num', currency) : cell ?? '-'}</td>)}</tr>)}</tbody>
          </table>
          {data.rows.length > TABLE_ROWS && <p className='px-3 py-2 text-xs text-muted-foreground'>First {TABLE_ROWS} of {data.rows.length.toLocaleString('en-US')} rows. The CSV export has all of them.</p>}
        </div>
      )}
    </figure>
  );
}
