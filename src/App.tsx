import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis
} from 'recharts';
import dataFile from './data/data.json';
import forecastModelFile from './data/forecast-models.json';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, Check, Download, ExternalLink, Github, Globe2, Info, Leaf, Linkedin, MapPin, Search, ShieldCheck, Sparkles, Users, Zap } from 'lucide-react';

type MaybeNum = number | null;
type Observation = [number, number, ...MaybeNum[]];
type Country = [string, number | null, number | null];
type Audit = { rows: number; entities: number; yearMin: number; yearMax: number; yearCount: number; duplicateEntityYear: number; expectedPanelRows: number; missingEntityYearSlots: number; missingByMetric: Record<string, number>; missingCoordinates: number; completeCO2rows: number; co2LatestYear: number; co2LatestCountries: number; topEmittingLatest: { Entity: string; co2: number }[]; forecasts: { linearTrend: { n: number; mae_kt: number; rmse_kt: number }; persistenceBaseline: { n: number; mae_kt: number; rmse_kt: number } }; transitionCounts: Record<string, number>; economicSignalCounts: Record<string, number>; clusters: { nCountries: number; k: number; sizes: Record<string, number> } };
type Annual = { year: number; co2Kt: number | null; co2N: number; fossilTwh: number | null; fossilN: number; renewTwh: number | null; renewN: number; renewShareMedian: number | null; renewShareN: number; electricityMedian: number | null; electricityN: number; cleanCookingMedian: number | null; cleanCookingN: number; fossilElectricityShareMedian: number | null; fossilElectricityShareN: number; renewableElectricityShareMedian: number | null; renewableElectricityShareN: number; nuclearElectricityShareMedian: number | null; nuclearElectricityShareN: number; fossilEnergyShareMedian: number | null; fossilEnergyShareN: number };
type Bundle = { countries: Country[]; rows: Observation[]; clusters: Record<string, number>; annual: Annual[]; audit: Audit; transition: { Entity: string; renewChange: number; fossilChange: number; category: string }[]; economySignals: { Entity: string; co2_start: number; co2_end: number; meanGDPGrowth: number; signal: string }[] };
type ForecastCandidate = { name: string; variant: string; mae: number; rmse: number };
type ForecastEvaluation = { unit: string; n: number; folds: number[]; selectedKey: string; selectedModel: string; selectedVariant: string; selectedMae: number; selectedRmse: number; baselines: { persistenceBaseline: { mae: number; rmse: number }; linearTrend: { mae: number; rmse: number } }; candidates: ForecastCandidate[] };
type ForecastBundle = { evaluation: Record<string, ForecastEvaluation>; projections: Record<string, Record<string, [number, number][]>>; method: { validation: string; features: string; forecast: string } };
const DB = dataFile as unknown as Bundle;
const FORECASTS = forecastModelFile as unknown as ForecastBundle;
const ROWS = DB.rows;
const COUNTRY_NAMES = DB.countries.map(c => c[0]);
const COUNTRY_INDEX = new Map(COUNTRY_NAMES.map((name, i) => [name, i]));
const ROW_LOOKUP = new Map(ROWS.map(r => [`${r[0]}|${r[1]}`, r]));

type Metric = { id: string; label: string; idx: number; unit: string; chartUnit: string; short?: string };
const METRICS: Metric[] = [
  { id: 'co2', label: 'CO₂e emissions', idx: 2, unit: 'kt CO₂e, national total', chartUnit: 'Gt CO₂e' },
  { id: 'renewShare', label: 'Renewables share in final energy', idx: 3, unit: '%', chartUnit: '%' },
  { id: 'fossil', label: 'Electricity from fossil fuels', idx: 4, unit: 'TWh', chartUnit: 'TWh' },
  { id: 'nuclear', label: 'Electricity from nuclear', idx: 5, unit: 'TWh', chartUnit: 'TWh' },
  { id: 'renew', label: 'Electricity from renewables', idx: 6, unit: 'TWh', chartUnit: 'TWh' },
  { id: 'lowcarbon', label: 'Low-carbon electricity', idx: 7, unit: '% of electricity', chartUnit: '%' },
  { id: 'primary', label: 'Energy use per person', idx: 8, unit: 'kg oil eq/person', chartUnit: 'kg oil eq/person' },
  { id: 'intensity', label: 'Energy intensity', idx: 9, unit: 'MJ per 2021 PPP US$', chartUnit: 'MJ per 2021 PPP US$' },
  { id: 'gdpPc', label: 'GDP per capita', idx: 10, unit: 'constant 2015 US$/person', chartUnit: 'constant 2015 US$/person' },
  { id: 'gdpGrowth', label: 'GDP growth', idx: 11, unit: '% annual', chartUnit: '%' },
  { id: 'electricity', label: 'Access to electricity', idx: 12, unit: '% of population', chartUnit: '%' },
  { id: 'cooking', label: 'Access to clean cooking', idx: 13, unit: '% of population', chartUnit: '%' },
  { id: 'capacity', label: 'Renewable capacity per capita', idx: 14, unit: 'W/person', chartUnit: 'W/person' },
  { id: 'finance', label: 'Financial flows to developing countries', idx: 15, unit: 'US$', chartUnit: 'US$ millions' },
  { id: 'fossilEnergyShare', label: 'Fossil share of energy', idx: 16, unit: '%', chartUnit: '%' },
  { id: 'renewElectricityShare', label: 'Renewable share of electricity', idx: 17, unit: '%', chartUnit: '%' },
  { id: 'fossilElectricityShare', label: 'Fossil share of electricity', idx: 18, unit: '%', chartUnit: '%' },
  { id: 'nuclearElectricityShare', label: 'Nuclear share of electricity', idx: 19, unit: '%', chartUnit: '%' }
];
const METRIC_BY_ID = Object.fromEntries(METRICS.map(m => [m.id, m])) as Record<string, Metric>;
const PALETTE = ['#246c5a', '#de9d3e', '#5778bd', '#b95d52', '#7970a8', '#4b9d9c'];
const OVERVIEW_TRENDS = [
  { key: 'co2', label: 'CO₂e emissions · total', color: '#b9604a' },
  { key: 'fossil', label: 'Fossil electricity', color: '#bd8351' },
  { key: 'renew', label: 'Renewable electricity', color: '#278570' },
  { key: 'renewShare', label: 'Renewables share in final energy', color: '#5577b7' },
  { key: 'renewElectricityShare', label: 'Renewable electricity share', color: '#278570' },
  { key: 'fossilElectricityShare', label: 'Fossil electricity share', color: '#bd8351' },
  { key: 'fossilEnergyShare', label: 'Fossil energy share', color: '#b9604a' },
  { key: 'lowcarbon', label: 'Low-carbon electricity share', color: '#8b6eaa' },
  { key: 'electricity', label: 'Electricity access', color: '#3995a0' },
  { key: 'cooking', label: 'Clean cooking access', color: '#9d8a42' },
  { key: 'primary', label: 'Primary energy per person', color: '#687b45' },
  { key: 'intensity', label: 'Energy intensity', color: '#aa6687' },
  { key: 'gdpPc', label: 'GDP per capita', color: '#687080' },
] as const;
const PAGE_ITEMS = [
  { id: 'overview', label: 'Overview' }, { id: 'environment', label: 'Climate & map' },
  { id: 'transition', label: 'Energy mix' }, { id: 'economy', label: 'Economy' },
  { id: 'access', label: 'Energy access' }, { id: 'countries', label: 'Country explorer' },
  { id: 'tradeoffs', label: 'Trade-offs' }, { id: 'forecast', label: 'Forecast lab' },
  { id: 'methods', label: 'Data & methods' }
] as const;
type PageId = typeof PAGE_ITEMS[number]['id'];

function val(row: Observation | undefined, idx: number): number | null {
  if (!row) return null;
  const x = row[idx];
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}
function plotValue(metric: Metric, value: number): number {
  if (metric.id === 'co2') return value / 1_000_000;
  if (metric.id === 'finance') return value / 1_000_000;
  return value;
}
function nfmt(value: number, digits = 1): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}
function fmt(metric: Metric, value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Not reported';
  if (metric.id === 'co2') return value >= 1_000_000 ? `${nfmt(value / 1_000_000, 2)} Gt` : `${nfmt(value, 1)} kt`;
  if (metric.id === 'finance') return value >= 1_000_000 ? `US$ ${nfmt(value / 1_000_000, 2)}M` : `US$ ${nfmt(value, 0)}`;
  if (metric.id === 'gdpPc') return nfmt(value, 0);
  if (metric.unit.includes('%')) return `${nfmt(value, 1)}%`;
  return `${nfmt(value, 1)} ${metric.unit}`;
}
function chartFmt(metric: Metric, value: number): string {
  if (metric.id === 'co2') return Math.abs(value) < 0.01 ? `${nfmt(value * 1_000_000, 1)} kt` : `${nfmt(value, 2)} Gt`;
  if (metric.id === 'finance') return `US$ ${nfmt(value, 1)}M`;
  return metric.unit.includes('%') ? `${nfmt(value, 1)}%` : `${nfmt(value, 1)} ${metric.chartUnit}`;
}
function axisDomain(values: number[], includeZero = false): [number, number] {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return [0, 1];
  const min = Math.min(...finite), max = Math.max(...finite), span = max - min;
  const pad = span > 0 ? span * 0.06 : Math.max(Math.abs(max) * 0.04, 1e-8);
  return [includeZero ? Math.min(0, min - pad) : min - pad, includeZero ? Math.max(0, max + pad) : max + pad];
}
function validYears(metricId: string, minCount = 20): number[] {
  const idx = METRIC_BY_ID[metricId].idx;
  const counts = new Map<number, number>();
  ROWS.forEach(r => { if (val(r, idx) != null) counts.set(r[1], (counts.get(r[1]) || 0) + 1); });
  return [...counts.entries()].filter(([, c]) => c >= minCount).map(([y]) => y).sort((a, b) => a - b);
}
function validPairedYears(xId: string, yId: string, minCount = 20): number[] {
  const xi = METRIC_BY_ID[xId].idx, yi = METRIC_BY_ID[yId].idx;
  const counts = new Map<number, number>();
  ROWS.forEach(r => { if (val(r, xi) != null && val(r, yi) != null) counts.set(r[1], (counts.get(r[1]) || 0) + 1); });
  return [...counts.entries()].filter(([, c]) => c >= minCount).map(([y]) => y).sort((a, b) => a - b);
}
function median(values: number[]): number | null {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y), m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, dx = 0, dy = 0;
  xs.forEach((x, i) => { const a = x - mx, b = ys[i] - my; num += a * b; dx += a * a; dy += b * b; });
  return dx && dy ? num / Math.sqrt(dx * dy) : null;
}
function ranks(values: number[]): number[] {
  const pairs = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const result = new Array(values.length); let start = 0;
  while (start < pairs.length) { let end = start + 1; while (end < pairs.length && pairs[end].v === pairs[start].v) end++;
    const rank = (start + 1 + end) / 2; for (let k = start; k < end; k++) result[pairs[k].i] = rank; start = end; }
  return result;
}
function correlation(xs: number[], ys: number[]): { p: number | null; s: number | null } {
  return { p: pearson(xs, ys), s: pearson(ranks(xs), ranks(ys)) };
}
function axisMetric(metric: Metric, value: number): string { return nfmt(value, metric.id === 'co2' ? 2 : 1); }
function csvEscape(value: unknown): string { const s = value == null ? '' : String(value); return `"${s.replaceAll('"', '""')}"`; }
function downloadRows(countryNames: string[]) {
  const labels = ['Entity', 'Year', ...METRICS.map(m => `${m.label} (${m.unit})`), 'Latitude', 'Longitude'];
  const selected = ROWS.filter(r => !countryNames.length || countryNames.includes(COUNTRY_NAMES[r[0]]));
  const csv = [labels.map(csvEscape).join(','), ...selected.map(r => {
    const country = DB.countries[r[0]];
    return [country[0], r[1], ...METRICS.map(m => val(r, m.idx)), country[1], country[2]].map(csvEscape).join(',');
  })].join('\n');
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = countryNames.length ? 'sustainability-selected-countries.csv' : 'sustainability-analytic-data.csv';
  link.click(); URL.revokeObjectURL(link.href);
}
function Pill({ children, tone = 'soft' }: { children: React.ReactNode; tone?: string }) { return <span className={`pill pill-${tone}`}>{children}</span>; }
function SectionHeading({ eyebrow, title, copy, right }: { eyebrow: string; title: string; copy?: string; right?: React.ReactNode }) {
  return <div className="section-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{copy && <p>{copy}</p>}</div>{right}</div>;
}
function StatCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon?: React.ReactNode }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong>{value}</strong><small>{detail}</small></article>;
}
function Note({ children, tone = 'note' }: { children: React.ReactNode; tone?: string }) { return <div className={`note-box ${tone}`}><Info size={16} /><div>{children}</div></div>; }
function Finding({ title, stat, summary, context }: { title: string; stat: string; summary: string; context: string }) { return <aside className="finding-panel"><div className="finding-main"><div className="eyebrow">WHAT THE DATA SHOWS</div><h3>{title}</h3><p>{summary}</p></div><div className="finding-side"><strong>{stat}</strong><small>{context}</small></div></aside>; }
function Card({ title, kicker, action, children, className = '' }: { title: string; kicker?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}><div className="card-heading"><div>{kicker && <div className="eyebrow">{kicker}</div>}<h2>{title}</h2></div>{action}</div>{children}</section>;
}
function SelectField({ label, value, onChange, options, className = '' }: { label: string; value: string | number; onChange: (v: string) => void; options: { value: string | number; label: string }[]; className?: string }) {
  return <label className={`select-field ${className}`}><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={String(o.value)} value={o.value}>{o.label}</option>)}</select></label>;
}
function Empty({ text = 'No comparable observations for this selection.' }: { text?: string }) { return <div className="empty-state">{text}</div>; }
function TrendChart({ data, series, dark, height = 290, yFormat, xKey = 'year' }: { data: any[]; series: { key: string; label: string; color: string; dashed?: boolean }[]; dark: boolean; height?: number; yFormat?: (v: number) => string; xKey?: string }) {
  if (!data.length) return <Empty />;
  const grid = dark ? '#26343a' : '#e9eeeb', text = dark ? '#9eaeaf' : '#6a7b78';
  const yValues = data.flatMap(point => series.map(s => point[s.key])).filter((v: any): v is number => typeof v === 'number' && Number.isFinite(v));
  const yDomain = axisDomain(yValues);
  return <div className="chart-frame" style={{ height }}><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 2 }}>
    <CartesianGrid stroke={grid} strokeDasharray="3 5" vertical={false} />
    <XAxis dataKey={xKey} tick={{ fill: text, fontSize: 11 }} tickLine={false} axisLine={{ stroke: grid }} minTickGap={18} />
    <YAxis domain={yDomain} tick={{ fill: text, fontSize: 11 }} tickLine={false} axisLine={false} width={72} tickFormatter={yFormat} />
    <Tooltip contentStyle={{ background: dark ? '#182428' : '#fff', border: `1px solid ${grid}`, borderRadius: 12, color: dark ? '#edf5f2' : '#1c302c', fontSize: 12 }} labelStyle={{ fontWeight: 700 }} formatter={(v: any, name: any) => [typeof v === 'number' ? (yFormat ? yFormat(v) : nfmt(v, 1)) : v, series.find(s => s.key === name)?.label || name]} />
    {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11, color: text }} />}
    {series.map(s => <Line key={s.key} type="monotone" dataKey={s.key} name={s.key} stroke={s.color} strokeWidth={2.5} dot={false} connectNulls={false} activeDot={{ r: 4 }} strokeDasharray={s.dashed ? '6 5' : undefined} />)}
  </LineChart></ResponsiveContainer></div>;
}
function ScatterView({ points, xLabel, yLabel, xFormat, yFormat, xRawFormat, yRawFormat, dark, zeroCross = false, onPick }: { points: { x: number; y: number; country: string; rawX?: number; rawY?: number }[]; xLabel: string; yLabel: string; xFormat?: (n: number) => string; yFormat?: (n: number) => string; xRawFormat?: (n: number) => string; yRawFormat?: (n: number) => string; dark: boolean; zeroCross?: boolean; onPick?: (name: string) => void }) {
  if (!points.length) return <Empty />;
  const grid = dark ? '#26343a' : '#e9eeeb', text = dark ? '#9eaeaf' : '#6a7b78';
  const tooltip = (props: any) => {
    const p = props?.active && props?.payload?.[0]?.payload;
    if (!p) return null;
    return <div className="chart-tooltip"><strong>{p.country}</strong><span>{xLabel}: {xRawFormat ? xRawFormat(p.rawX ?? p.x) : xFormat ? xFormat(p.rawX ?? p.x) : nfmt(p.rawX ?? p.x, 2)}</span><span>{yLabel}: {yRawFormat ? yRawFormat(p.rawY ?? p.y) : yFormat ? yFormat(p.rawY ?? p.y) : nfmt(p.rawY ?? p.y, 2)}</span></div>;
  };
  const xDomain = axisDomain(points.map(p => p.x), zeroCross), yDomain = axisDomain(points.map(p => p.y), zeroCross);
  return <div className="chart-frame scatter-frame"><ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{ top: 14, right: 22, bottom: 34, left: 18 }}>
    <CartesianGrid stroke={grid} strokeDasharray="3 5" />
    <XAxis type="number" dataKey="x" name={xLabel} domain={xDomain} tick={{ fill: text, fontSize: 10 }} tickLine={false} axisLine={{ stroke: grid }} tickFormatter={xFormat} label={{ value: xLabel, position: 'insideBottom', offset: -22, fill: text, fontSize: 10 }} />
    <YAxis type="number" dataKey="y" name={yLabel} domain={yDomain} tick={{ fill: text, fontSize: 10 }} tickLine={false} axisLine={false} width={76} tickFormatter={yFormat} />
    {zeroCross && <><ReferenceLine x={0} stroke={dark ? '#80918e' : '#9eaaa7'} strokeDasharray="4 4" /><ReferenceLine y={0} stroke={dark ? '#80918e' : '#9eaaa7'} strokeDasharray="4 4" /></>}
    <Tooltip content={tooltip} cursor={{ strokeDasharray: '4 4' }} />
    <Scatter data={points} fill="#2c8a72" fillOpacity={0.74} onClick={(p: any) => p?.country && onPick?.(p.country)}>
      {points.map((p, i) => <Cell key={`${p.country}-${i}`} fill={PALETTE[i % PALETTE.length]} />)}
    </Scatter>
  </ScatterChart></ResponsiveContainer></div>;
}
function WorldMap({ points, active, metric, onSelect }: { points: { name: string; lat: number; lon: number; value: number; color: string; radius: number }[]; active: string; metric: Metric; onSelect: (name: string) => void }) {
  const container = useRef<HTMLDivElement | null>(null), markers = useRef(new Map<string, L.CircleMarker>()), activeRef = useRef(active), onSelectRef = useRef(onSelect);
  activeRef.current = active; onSelectRef.current = onSelect;
  const key = points.map(p => `${p.name}:${p.value}:${p.lat}:${p.lon}`).join('|');
  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { zoomControl: true, scrollWheelZoom: false, worldCopyJump: true }).setView([18, 0], 2);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 12, attribution: 'Tiles &copy; Esri' }).addTo(map);
    const local = new Map<string, L.CircleMarker>();
    points.forEach(p => {
      const marker = L.circleMarker([p.lat, p.lon], { radius: p.radius, color: '#f7fbf7', weight: 1.2, fillColor: p.color, fillOpacity: 0.8 });
      marker.bindTooltip(`${p.name} · ${fmt(metric, p.value)}`, { direction: 'top', opacity: 0.96 });
      marker.on('click', () => onSelectRef.current(p.name)); marker.addTo(map); local.set(p.name, marker);
    });
    markers.current = local;
    const timer = window.setTimeout(() => map.invalidateSize(), 100);
    return () => { window.clearTimeout(timer); markers.current.clear(); map.remove(); };
  }, [key, metric.id]);
  useEffect(() => { markers.current.forEach((marker, name) => marker.setStyle({ color: name === active ? '#fff1b6' : '#f7fbf7', weight: name === active ? 3 : 1.2, fillOpacity: name === active ? 0.98 : 0.78 })); }, [active, key]);
  return <div className="map-frame"><div ref={container} className="world-map" aria-label="Interactive world map of country-level indicator values" /><div className="map-caption"><MapPin size={14} /> Country-centroid bubbles, select a point to open that country in the explorer.</div></div>;
}
function metricYearsPair(x: string, y: string): number[] { return validPairedYears(x, y, 15); }
function quantile(values: number[], q: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
const CLUSTER_K = 10;
const CLUSTER_START_YEAR = 2019;
const CLUSTER_END_YEAR = 2024;
const CLUSTER_FEATURES = [2, 3, 8, 9, 10, 11, 12, 13];
const CLUSTER_LOG_FEATURES = new Set([2, 8, 9, 10]);
function buildClusters() {
  const countryValues = new Map<number, number[][]>();
  for (const row of ROWS) {
    if (row[1] < CLUSTER_START_YEAR || row[1] > CLUSTER_END_YEAR) continue;
    let columns = countryValues.get(row[0]);
    if (!columns) { columns = CLUSTER_FEATURES.map(() => []); countryValues.set(row[0], columns); }
    CLUSTER_FEATURES.forEach((idx, j) => { const x = val(row, idx); if (x != null) columns![j].push(x); });
  }
  const raw = COUNTRY_NAMES.map((name, ci) => ({ name, values: (countryValues.get(ci) || []).map(xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN) }))
    .filter(row => row.values.length === CLUSTER_FEATURES.length && row.values.every(Number.isFinite));
  const matrix = raw.map(row => row.values.map((v, j) => CLUSTER_LOG_FEATURES.has(CLUSTER_FEATURES[j]) ? Math.log1p(Math.max(0, v)) : v));
  const means = CLUSTER_FEATURES.map((_, j) => matrix.reduce((a, row) => a + row[j], 0) / matrix.length);
  const scales = CLUSTER_FEATURES.map((_, j) => Math.sqrt(matrix.reduce((a, row) => a + (row[j] - means[j]) ** 2, 0) / matrix.length) || 1);
  const points = matrix.map(row => row.map((v, j) => (v - means[j]) / scales[j]));
  const distance = (a: number[], b: number[]) => a.reduce((sum, x, j) => sum + (x - b[j]) ** 2, 0);
  let state = 42;
  const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
  const centers: number[][] = [];
  if (points.length) centers.push([...points[Math.floor(random() * points.length)]]);
  while (centers.length < Math.min(CLUSTER_K, points.length)) {
    const d2 = points.map(p => Math.min(...centers.map(c => distance(p, c))));
    const total = d2.reduce((a, b) => a + b, 0);
    let threshold = random() * total, chosen = d2.findIndex(d => (threshold -= d) <= 0);
    if (chosen < 0 || centers.some(c => distance(c, points[chosen]) === 0)) chosen = points.findIndex(p => !centers.some(c => distance(c, p) === 0));
    if (chosen < 0) break;
    centers.push([...points[chosen]]);
  }
  let labels = new Array(points.length).fill(-1);
  for (let iter = 0; iter < 100 && centers.length; iter++) {
    let changed = false;
    points.forEach((p, i) => { let best = 0, bestD = Infinity; centers.forEach((c, j) => { const d = distance(p, c); if (d < bestD) { bestD = d; best = j; } }); if (labels[i] !== best) { labels[i] = best; changed = true; } });
    const sums = centers.map(() => new Array(CLUSTER_FEATURES.length).fill(0)), counts = centers.map(() => 0);
    points.forEach((p, i) => { counts[labels[i]]++; p.forEach((v, j) => sums[labels[i]][j] += v); });
    centers.forEach((_, j) => {
      if (counts[j]) centers[j] = sums[j].map(v => v / counts[j]);
      else { let far = 0, farD = -1; points.forEach((p, i) => { const d = distance(p, centers[labels[i]]); if (d > farD) { farD = d; far = i; } }); centers[j] = [...points[far]]; }
    });
    if (!changed) break;
  }
  const assignments: Record<string, number> = {};
  labels.forEach((label, i) => { assignments[raw[i].name] = label; });
  const sizes: Record<string, number> = {};
  labels.forEach(label => { sizes[String(label)] = (sizes[String(label)] || 0) + 1; });
  return { assignments, sizes, nCountries: raw.length, k: Math.min(CLUSTER_K, raw.length) };
}
const CLUSTER_DATA = buildClusters();

export default function App() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => setDark(media.matches);
    syncTheme();
    media.addEventListener('change', syncTheme);
    return () => media.removeEventListener('change', syncTheme);
  }, []);
  const [page, setPage] = useState<PageId>('overview');
  const [selectedCountry, setSelectedCountry] = useState('China');
  const [compareA, setCompareA] = useState('United States');
  const [compareB, setCompareB] = useState('India');
  const [mapMetricId, setMapMetricId] = useState('co2');
  const [mapYear, setMapYear] = useState(2024);
  const [impactYear, setImpactYear] = useState(2024);
  const [tradeX, setTradeX] = useState('renewShare');
  const [tradeY, setTradeY] = useState('co2');
  const [tradeYear, setTradeYear] = useState(2024);
  const [econYear, setEconYear] = useState(2024);
  const [countryMetric, setCountryMetric] = useState('co2');
  const [countryProfileCountry, setCountryProfileCountry] = useState('Malawi');
  const [countryProfileMetricIds, setCountryProfileMetricIds] = useState<string[]>(['co2', 'renewShare', 'electricity', 'cooking']);
  const [forecastMetric, setForecastMetric] = useState('co2');
  const [clusterId, setClusterId] = useState(0);
  const [transitionCategory, setTransitionCategory] = useState(Object.keys(DB.audit.transitionCounts)[0]);
  const [overviewTrendIds, setOverviewTrendIds] = useState<string[]>(['co2', 'fossil', 'renew', 'renewShare', 'electricity', 'cooking']);

  const mapMetric = METRIC_BY_ID[mapMetricId];
  const yearsForMap = useMemo(() => validYears(mapMetricId), [mapMetricId]);
  const effectiveMapYear = yearsForMap.includes(mapYear) ? mapYear : (yearsForMap[yearsForMap.length - 1] ?? DB.audit.yearMax);
  useEffect(() => { if (effectiveMapYear !== mapYear) setMapYear(effectiveMapYear); }, [effectiveMapYear, mapYear]);
  const tradeYears = useMemo(() => metricYearsPair(tradeX, tradeY), [tradeX, tradeY]);
  const effectiveTradeYear = tradeYears.includes(tradeYear) ? tradeYear : (tradeYears[tradeYears.length - 1] ?? DB.audit.yearMax);
  useEffect(() => { if (effectiveTradeYear !== tradeYear) setTradeYear(effectiveTradeYear); }, [effectiveTradeYear, tradeYear]);

  const annualAll = DB.annual;
  const co2Trend = annualAll.filter(a => a.co2Kt != null).map(a => ({ year: a.year, co2: (a.co2Kt || 0) / 1_000_000 }));
  const energyTrend = annualAll.filter(a => a.fossilTwh != null && a.renewTwh != null).map(a => ({ year: a.year, fossil: a.fossilTwh, renew: a.renewTwh }));
  const accessTrend = annualAll.filter(a => a.electricityMedian != null && a.cleanCookingMedian != null).map(a => ({ year: a.year, electricity: a.electricityMedian, cooking: a.cleanCookingMedian }));
  const annualFirst = annualAll.find(a => a.year === DB.audit.yearMin) || annualAll[0];
  const annualLatest = annualAll.find(a => a.year === DB.audit.yearMax) || annualAll[annualAll.length - 1];
  const generationLatest = [...annualAll].reverse().find(a => a.fossilTwh != null && a.renewTwh != null) || annualLatest;
  const accessLatest = [...annualAll].reverse().find(a => a.electricityMedian != null && a.cleanCookingMedian != null) || annualLatest;
  const overviewTrendData = useMemo(() => {
    const byYear = new Map<number, Record<string, number[]>>();
    ROWS.forEach(row => {
      const groups = byYear.get(row[1]) || {};
      Object.entries({ lowcarbon: 7, primary: 8, intensity: 9, gdpPc: 10, fossilEnergyShare: 16, renewElectricityShare: 17, fossilElectricityShare: 18, nuclearElectricityShare: 19 }).forEach(([key, idx]) => {
        const value = val(row, Number(idx));
        if (value != null) (groups[key] ||= []).push(value);
      });
      byYear.set(row[1], groups);
    });
    const raw = annualAll.map(a => {
      const groups = byYear.get(a.year) || {};
      return {
        year: a.year, co2: a.co2Kt, fossil: a.fossilTwh, renew: a.renewTwh,
        renewShare: a.renewShareMedian, lowcarbon: median(groups.lowcarbon || []),
        electricity: a.electricityMedian, cooking: a.cleanCookingMedian,
        primary: median(groups.primary || []), intensity: median(groups.intensity || []),
        gdpPc: median(groups.gdpPc || []), fossilEnergyShare: median(groups.fossilEnergyShare || []),
        renewElectricityShare: median(groups.renewElectricityShare || []), fossilElectricityShare: median(groups.fossilElectricityShare || []),
        nuclearElectricityShare: median(groups.nuclearElectricityShare || []),
      };
    });
    const baselines: Record<string, number | null> = {};
    OVERVIEW_TRENDS.forEach(item => { baselines[item.key] = raw.find(point => point[item.key] != null)?.[item.key] ?? null; });
    return raw.map(point => {
      const indexed: Record<string, number | null> = { year: point.year };
      OVERVIEW_TRENDS.forEach(item => {
        const value = point[item.key], base = baselines[item.key];
        indexed[item.key] = value == null || base == null || base === 0 ? null : value / base * 100;
      });
      return indexed;
    });
  }, []);
  const overviewSeries = OVERVIEW_TRENDS.filter(item => overviewTrendIds.includes(item.key)).map(item => ({ key: item.key, label: item.label, color: item.color }));

  const mapPoints = useMemo(() => {
    const raw = DB.countries.flatMap((c, i) => {
      const row = ROW_LOOKUP.get(`${i}|${effectiveMapYear}`), value = val(row, mapMetric.idx);
      return c[1] != null && c[2] != null && value != null ? [{ name: c[0], lat: c[1], lon: c[2], value }] : [];
    });
    const sorted = raw.map(p => p.value).sort((a, b) => a - b);
    return raw.map(p => {
      const rank = sorted.length < 2 ? 0.5 : sorted.findIndex(v => v >= p.value) / (sorted.length - 1);
      const color = rank > 0.72 ? '#d47542' : rank > 0.42 ? '#d3a441' : '#278570';
      return { ...p, color, radius: 5 + Math.round(7 * Math.sqrt(Math.max(0, rank))) };
    });
  }, [mapMetricId, effectiveMapYear]);

  const compareNames = [...new Set([selectedCountry, compareA, compareB])];
  const countryLines = useMemo(() => {
    const metric = METRIC_BY_ID[countryMetric];
    const years = [...new Set(ROWS.filter(r => compareNames.includes(COUNTRY_NAMES[r[0]])).map(r => r[1]))].sort((a, b) => a - b);
    return years.map(year => {
      const point: any = { year };
      compareNames.forEach(name => { const ci = COUNTRY_INDEX.get(name); const row = ci == null ? undefined : ROW_LOOKUP.get(`${ci}|${year}`); const value = val(row, metric.idx); point[name] = value == null ? null : plotValue(metric, value); });
      return point;
    });
  }, [countryMetric, selectedCountry, compareA, compareB]);
  const compareStats = compareNames.map(name => {
    const ci = COUNTRY_INDEX.get(name)!;
    const history = ROWS.filter(r => r[0] === ci && val(r, METRIC_BY_ID[countryMetric].idx) != null).sort((a, b) => b[1] - a[1]);
    const last = history[0];
    return { name, year: last?.[1], value: val(last, METRIC_BY_ID[countryMetric].idx) };
  });
  const countryProfileLines = useMemo(() => {
    const ci = COUNTRY_INDEX.get(countryProfileCountry);
    if (ci == null || !countryProfileMetricIds.length) return [];
    const history = ROWS.filter(r => r[0] === ci).sort((a, b) => a[1] - b[1]);
    const baselines: Record<string, number | null> = {};
    countryProfileMetricIds.forEach(id => { const metric = METRIC_BY_ID[id]; baselines[id] = history.map(r => val(r, metric.idx)).find(v => v != null) ?? null; });
    return history.map(row => {
      const point: Record<string, number | null> = { year: row[1] };
      countryProfileMetricIds.forEach(id => {
        const metric = METRIC_BY_ID[id], value = val(row, metric.idx), base = baselines[id];
        point[id] = value == null || base == null || base === 0 ? null : value / base * 100;
      });
      return point;
    });
  }, [countryProfileCountry, countryProfileMetricIds]);
  const countryProfileSeries = countryProfileMetricIds.map((id, i) => ({ key: id, label: METRIC_BY_ID[id].label, color: PALETTE[i % PALETTE.length] }));

  const scatterPoints = useMemo(() => {
    const x = METRIC_BY_ID[tradeX], y = METRIC_BY_ID[tradeY];
    return ROWS.filter(r => r[1] === effectiveTradeYear && val(r, x.idx) != null && val(r, y.idx) != null).map(r => {
      const xv = val(r, x.idx)!, yv = val(r, y.idx)!;
      return { country: COUNTRY_NAMES[r[0]], x: plotValue(x, xv), y: plotValue(y, yv), rawX: xv, rawY: yv };
    });
  }, [tradeX, tradeY, effectiveTradeYear]);
  const tradeCorr = correlation(scatterPoints.map(p => p.rawX!), scatterPoints.map(p => p.rawY!));

  const econPoints = useMemo(() => {
    const out: { x: number; y: number; country: string; rawX: number; rawY: number }[] = [];
    COUNTRY_NAMES.forEach((name, ci) => {
      const cur = ROW_LOOKUP.get(`${ci}|${econYear}`), prev = ROW_LOOKUP.get(`${ci}|${econYear - 1}`);
      const gdp = val(cur, 11), now = val(cur, 2), then = val(prev, 2);
      if (gdp != null && now != null && then != null && then > 0) { const ch = (now - then) / then * 100; out.push({ country: name, x: gdp, y: ch, rawX: gdp, rawY: ch }); }
    });
    return out;
  }, [econYear]);
  const econCorr = correlation(econPoints.map(p => p.rawX), econPoints.map(p => p.rawY));
  const econYears = useMemo(() => {
    const years: number[] = [];
    for (let y = DB.audit.yearMin + 1; y <= DB.audit.yearMax; y++) {
      let n = 0;
      COUNTRY_NAMES.forEach((_, ci) => { const cur = ROW_LOOKUP.get(`${ci}|${y}`), prev = ROW_LOOKUP.get(`${ci}|${y - 1}`); if (val(cur, 11) != null && val(cur, 2) != null && val(prev, 2) != null) n++; });
      if (n >= 30) years.push(y);
    }
    return years;
  }, []);
  useEffect(() => { if (!econYears.includes(econYear) && econYears.length) setEconYear(econYears[econYears.length - 1]); }, [econYears, econYear]);

  const impactYears = useMemo(() => validPairedYears('renewShare', 'co2', 20), []);
  const impactDots = useMemo(() => ROWS.filter(r => r[1] === impactYear && val(r, 3) != null && val(r, 2) != null).map(r => ({ country: COUNTRY_NAMES[r[0]], x: val(r, 3)!, y: val(r, 2)! / 1_000_000, rawX: val(r, 3)!, rawY: val(r, 2)! })), [impactYear]);

  const transitionRows = DB.transition;
  const transitionLabels: Record<string, string> = { renewables_up_fossil_down: 'Renewables ↑ · fossil ↓', both_up: 'Both generation sources ↑', fossil_up_renewables_flat_or_down: 'Fossil ↑ · renewables flat/down', both_flat_or_down: 'Both flat/down' };
  const transitionBars = Object.entries(DB.audit.transitionCounts).map(([k, count]) => ({ label: transitionLabels[k] || k, count }));

  const forecastMetricObj = METRIC_BY_ID[forecastMetric];
  const forecastEval = FORECASTS.evaluation[forecastMetric];
  const forecastHistory = useMemo(() => {
    const ci = COUNTRY_INDEX.get(selectedCountry);
    if (ci == null) return [];
    return ROWS.filter(r => r[0] === ci && val(r, forecastMetricObj.idx) != null).map(r => ({ year: r[1], value: val(r, forecastMetricObj.idx)! })).sort((a, b) => a.year - b.year);
  }, [selectedCountry, forecastMetric]);
  const countryForecast = FORECASTS.projections[forecastMetric]?.[selectedCountry] ?? [];
  const forecastSeries = useMemo(() => {
    if (!forecastHistory.length) return [];
    const result = forecastHistory.map(p => ({ year: p.year, actual: plotValue(forecastMetricObj, p.value), forecast: null as number | null }));
    if (countryForecast.length) {
      const last = forecastHistory[forecastHistory.length - 1];
      result[result.length - 1].forecast = plotValue(forecastMetricObj, last.value);
      countryForecast.forEach(([year, value]) => result.push({ year, actual: null, forecast: plotValue(forecastMetricObj, value) }));
    }
    return result;
  }, [forecastHistory, countryForecast, forecastMetric]);
  const forecastLast = forecastHistory[forecastHistory.length - 1];
  const forecast2030Raw = countryForecast.find(([year]) => year === 2030)?.[1] ?? null;
  const forecast2030 = forecast2030Raw;

  const clusterCountryNames = Object.entries(CLUSTER_DATA.assignments).filter(([, c]) => c === clusterId).map(([name]) => name).sort();
  const clusterProfile = useMemo(() => [2, 3, 4, 8, 12, 13].map(idx => {
    const countryMeans: number[] = [];
    clusterCountryNames.forEach(name => {
      const ci = COUNTRY_INDEX.get(name); if (ci == null) return;
      const reported = ROWS.filter(r => r[0] === ci && r[1] >= CLUSTER_START_YEAR && r[1] <= CLUSTER_END_YEAR).map(r => val(r, idx)).filter((v): v is number => v != null);
      if (reported.length) countryMeans.push(reported.reduce((a, b) => a + b, 0) / reported.length);
    });
    return { value: median(countryMeans), n: countryMeans.length, q1: quantile(countryMeans, 0.25), q3: quantile(countryMeans, 0.75) };
  }), [clusterId]);
  const electricityLatestValues = ROWS.filter(r => r[1] === accessLatest.year).map(r => val(r, 12)).filter((v): v is number => v != null);
  const electricityBelowFullLatest = electricityLatestValues.filter(v => v < 100).length;
  const electricityLatestQ1 = quantile(electricityLatestValues, 0.25);
  const electricityLatestQ3 = quantile(electricityLatestValues, 0.75);

  const topEmitters = DB.audit.topEmittingLatest.slice(0, 5);
  const latestCo2 = annualAll.find(a => a.year === DB.audit.co2LatestYear && a.co2Kt != null)!;
  const compareYearOptions = tradeYears.map(y => ({ value: y, label: String(y) }));
  const mapYearOptions = yearsForMap.map(y => ({ value: y, label: String(y) }));
  const countryOptions = COUNTRY_NAMES.map(name => ({ value: name, label: name }));
  const lineMetric = METRIC_BY_ID[countryMetric];
  const lineSeries = compareNames.map((name, i) => ({ key: name, label: name, color: PALETTE[i % PALETTE.length] }));
  const metricOptions = METRICS.map(m => ({ value: m.id, label: m.label }));
  const mapMetricOptions = METRICS.filter(m => ['co2', 'renewShare', 'fossil', 'renew', 'primary', 'electricity', 'cooking', 'lowcarbon', 'fossilEnergyShare', 'renewElectricityShare', 'fossilElectricityShare', 'nuclearElectricityShare', 'capacity'].includes(m.id)).map(m => ({ value: m.id, label: m.label }));
  const selectCountry = (name: string) => setSelectedCountry(name);

  function renderPage() {
    if (page === 'overview') {
      const genRenewPct = annualFirst?.renewTwh && generationLatest?.renewTwh ? (generationLatest.renewTwh / annualFirst.renewTwh - 1) * 100 : 0;
      const genFossilPct = annualFirst?.fossilTwh && generationLatest?.fossilTwh ? (generationLatest.fossilTwh / annualFirst.fossilTwh - 1) * 100 : 0;
      return <>
        <section className="hero-panel"><div className="hero-copy"><div className="hero-kicker"><span className="hero-dot" /> Econerlytics · 2000—2025</div><h1>Energy systems,<br /><em>in transition.</em></h1><p>An exploratory project workspace for tracing the links between energy supply, emissions, economies and access. Explore patterns and trade-offs across 176 countries and territories.</p><div className="hero-actions"><button className="button button-light" onClick={() => setPage('environment')}>Explore <ArrowUpRight size={16} /></button><Pill tone="glass">Indicator coverage varies by year</Pill></div></div><div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core"><Globe2 size={40} strokeWidth={1.3} /></div><span className="orbit-label label-top">CO₂</span><span className="orbit-label label-right">ACCESS</span><span className="orbit-label label-bottom">ENERGY</span></div><div className="hero-foot"><span>01 / EXPLORATVIE DATA ANALYSIS PROJECT </span><span>For illustrations only. No implied country judgement.</span></div></section>
        <div className="stat-grid">
          <StatCard label={`Reported CO₂e · ${DB.audit.co2LatestYear}`} value={fmt(METRIC_BY_ID.co2, latestCo2.co2Kt)} detail={`${latestCo2.co2N} reporting countries · national totals`} icon={<Activity size={16} />} />
          <StatCard label={`Renewable electricity · ${generationLatest.year}`} value={`${nfmt(generationLatest.renewTwh || 0, 0)} TWh`} detail={`${generationLatest.renewN} reporting countries`} icon={<Leaf size={16} />} />
          <StatCard label={`Fossil electricity · ${generationLatest.year}`} value={`${nfmt(generationLatest.fossilTwh || 0, 0)} TWh`} detail={`${generationLatest.fossilN} reporting countries`} icon={<Zap size={16} />} />
          <StatCard label={`Electricity reports below 100% · ${accessLatest.year}`} value={`${electricityBelowFullLatest} / ${electricityLatestValues.length}`} detail={`National estimates; median ${nfmt(accessLatest.electricityMedian || 0, 1)}%, IQR ${nfmt(electricityLatestQ1 || 0, 1)}–${nfmt(electricityLatestQ3 || 0, 1)}%. Not people-weighted.`} icon={<Users size={16} />} />
        </div>
        <Card title="The Trajectories Diverge" kicker="RELATIVE CHANGE · FIRST AVAILABLE YEAR = 100" action={<Pill>{overviewTrendIds.length} indicators selected</Pill>}>
          <div className="overview-trend-intro">Select indicators to compare how their trajectories changed across 2000–2025. This common index makes pace comparable, not absolute scale.</div>
          <div className="overview-trend-controls" role="group" aria-label="Choose indicators for the overview trend chart">{OVERVIEW_TRENDS.map(item => {
            const active = overviewTrendIds.includes(item.key);
            return <button key={item.key} type="button" aria-pressed={active} className={active ? 'active' : ''} onClick={() => setOverviewTrendIds(current => current.includes(item.key) ? (current.length > 1 ? current.filter(id => id !== item.key) : current) : [...current, item.key])}><i style={{ backgroundColor: item.color }} />{item.label}</button>;
          })}</div>
          <TrendChart data={overviewTrendData} series={overviewSeries} dark={dark} height={310} yFormat={v => nfmt(v, 0)} />
          <p className="chart-caption">Each line is indexed to its first reported year (2000 where available). CO₂ and electricity generation are sums across reporting countries; shares, access, GDP per capita and energy-use indicators are unweighted country medians. Coverage changes by year, so read totals as reported-country series, not complete global estimates.</p>
        </Card>
        <div className="grid-two overview-charts">
          <Card title="Emissions rose through the 2010s" kicker="REPORTED-COUNTRY CO₂ TOTAL · Gt" action={<Pill>{latestCo2.co2N} countries in {DB.audit.co2LatestYear}</Pill>}>
            <TrendChart data={co2Trend} series={[{ key: 'co2', label: 'Reported CO₂ total', color: '#bf684e' }]} dark={dark} height={250} yFormat={v => `${nfmt(v, 0)} Gt`} />
            <p className="chart-caption">Sum of reporting-country CO₂e totals. Latest available year is {DB.audit.co2LatestYear}; coverage varies by year, so this is not a population-weighted global estimate.</p>
          </Card>
          <Card title="Both clean and fossil generation expanded" kicker="ELECTRICITY GENERATION · TWh">
            <TrendChart data={energyTrend} series={[{ key: 'fossil', label: 'Fossil fuels', color: '#bc7653' }, { key: 'renew', label: 'Renewables', color: '#278570' }]} dark={dark} height={250} yFormat={v => nfmt(v, 0)} />
            <p className="chart-caption">Reported-country generation sums: renewables grew {nfmt(genRenewPct, 0)}% and fossil generation {nfmt(genFossilPct, 0)}% between {annualFirst.year} and {generationLatest.year}. The Kaggle generation series ends in 2020; this is not a global, population-weighted estimate.</p>
          </Card>
        </div>
        <div className="grid-three story-grid">
          <article className="story-card"><div className="story-icon coral"><BarChart3 size={18} /></div><div className="eyebrow">EMISSIONS CONCENTRATION</div><h3>Three largest reported CO₂ totals</h3>{topEmitters.slice(0, 3).map((p, i) => <div className="rank-row" key={p.Entity}><span className="rank-num">0{i + 1}</span><span>{p.Entity}</span><strong>{fmt(METRIC_BY_ID.co2, p.co2)}</strong></div>)}<small>Latest available year: {DB.audit.co2LatestYear}. Total emissions, not per-capita.</small></article>
          <article className="story-card"><div className="story-icon green"><Leaf size={18} /></div><div className="eyebrow">ENERGY MIX</div><h3>Growth is not the same as substitution</h3><p>From 2000 to 2020, renewable electricity rose strongly, but fossil generation also increased in the reporting-country sum. Track absolute output alongside shares.</p><button className="text-link" onClick={() => setPage('transition')}>Explore the mix <ArrowUpRight size={14} /></button></article>
          <article className="story-card"><div className="story-icon blue"><ShieldCheck size={18} /></div><div className="eyebrow">READ WITH CARE</div><h3>Uneven coverage is part of the story</h3><p>The panel includes 47 entity-year slots absent from the original Kaggle data, preserved as missing in those fields. Indicator coverage varies: CO₂e currently ends in 2024, while the Kaggle generation series ends in 2020.</p><button className="text-link" onClick={() => setPage('methods')}>See coverage & methods <ArrowUpRight size={14} /></button></article>
        </div>
        <div className="bottom-callout"><Sparkles size={18} /><span>This is an explorative project, no judgements are implied. Compare pathways and their contexts.</span><button className="text-link" onClick={() => setPage('tradeoffs')}>Open trade-off explorer <ArrowUpRight size={14} /></button></div>
      </>;
    }
    if (page === 'environment') {
      const scatterYear = impactYears.includes(impactYear) ? impactYear : (impactYears[impactYears.length - 1] || DB.audit.yearMax);
      const dots = impactYear === scatterYear ? impactDots : [];
      const topThreeShare = latestCo2.co2Kt ? topEmitters.slice(0, 3).reduce((sum, item) => sum + item.co2, 0) / latestCo2.co2Kt * 100 : null;
      return <>
        <SectionHeading eyebrow="01 · ENVIRONMENTAL IMPACT" title="Emissions on a changing map" copy="Explore country-level CO₂ totals alongside energy-system indicators. Circle size and colour show relative values; the map uses source coordinates, not shaded country boundaries." />
        <Card title="Country Indicator Map" kicker="POINT MAP · CLICK TO SELECT" action={<div className="control-row"><SelectField label="Indicator" value={mapMetricId} onChange={setMapMetricId} options={mapMetricOptions} /><SelectField label="Year" value={effectiveMapYear} onChange={v => setMapYear(Number(v))} options={mapYearOptions} /></div>}>
          <WorldMap points={mapPoints} active={selectedCountry} metric={mapMetric} onSelect={selectCountry} />
          <div className="map-legend"><span><i className="legend-dot low" /> Lower reported values</span><span><i className="legend-dot mid" /> Middle</span><span><i className="legend-dot high" /> Higher reported values</span><span className="legend-size">Bubble size also increases by rank</span></div>
        </Card>
        <div className="grid-two">
          <Card title="Reported CO₂ totals over time" kicker="NATIONAL TOTAL · Gt CO₂"><TrendChart data={co2Trend} series={[{ key: 'co2', label: 'Reported total', color: '#bc684e' }]} dark={dark} height={270} yFormat={v => `${nfmt(v, 0)} Gt`} /><p className="chart-caption">{latestCo2.co2N} countries report in {DB.audit.co2LatestYear}. The series is a sum of national totals, not a population-weighted global measure, and can move with coverage.</p></Card>
          <Card title="Renewables share vs CO₂ total" kicker={`COUNTRY ASSOCIATION · ${scatterYear}`} action={<SelectField label="Year" value={impactYear} onChange={v => setImpactYear(Number(v))} options={impactYears.map(y => ({ value: y, label: String(y) }))} />}>
            <ScatterView points={dots} xLabel="Renewables share in final energy (%)" yLabel="CO₂ total (Gt)" xFormat={v => `${nfmt(v, 0)}%`} yFormat={v => `${nfmt(v, 2)} Gt`} xRawFormat={v => `${nfmt(v, 1)}%`} yRawFormat={v => fmt(METRIC_BY_ID.co2, v)} dark={dark} onPick={selectCountry} />
            <p className="chart-caption">Emissions are country totals, so population and economic scale matter. Association is descriptive, not causal or per-capita.</p>
          </Card>
        </div>
        <Finding title="Reported CO₂ totals are concentrated" stat={topThreeShare == null ? '—' : `${nfmt(topThreeShare, 0)}%`} summary={`China, the United States and India together account for this share of the reported country-total CO₂ sum in ${DB.audit.co2LatestYear}.`} context="National totals, not per-person emissions; reporting coverage affects the sum." />
        <Card title="Largest reported emitters" kicker={`LATEST CO₂ YEAR · ${DB.audit.co2LatestYear}`}>
          <div className="emitter-list">{topEmitters.map((p, i) => <button className={`emitter-row ${selectedCountry === p.Entity ? 'selected' : ''}`} key={p.Entity} onClick={() => setSelectedCountry(p.Entity)}><span className="rank-num">{String(i + 1).padStart(2, '0')}</span><span>{p.Entity}</span><div className="mini-bar"><i style={{ width: `${Math.max(4, p.co2 / topEmitters[0].co2 * 100)}%` }} /></div><strong>{fmt(METRIC_BY_ID.co2, p.co2)}</strong></button>)}</div>
          <Note>CO₂ is stored in the source as kilotonnes per country, not per-capita emissions. This app preserves the provided total and does not infer population.</Note>
        </Card>
      </>;
    }
    if (page === 'transition') {
      const focus = transitionRows.filter(t => t.category === transitionCategory);
      const transitionN = Object.values(DB.audit.transitionCounts).reduce((sum, count) => sum + count, 0);
      const bothUp = DB.audit.transitionCounts.both_up || 0;
      const renewUpFossilDown = DB.audit.transitionCounts.renewables_up_fossil_down || 0;
      return <>
        <SectionHeading eyebrow="02 · ENERGY SYSTEMS" title="More renewables, and still more fossil power" copy="See absolute generation beside renewable shares. The distinction matters: a rising clean supply can coexist with growing fossil output." />
        <div className="grid-two">
          <Card title="Electricity from renewables and fossil fuels" kicker="REPORTED-COUNTRY SUM · TWh"><TrendChart data={energyTrend} series={[{ key: 'fossil', label: 'Fossil fuels', color: '#bc7653' }, { key: 'renew', label: 'Renewables', color: '#278570' }]} dark={dark} height={310} yFormat={v => nfmt(v, 0)} /><p className="chart-caption">Absolute generation across reporting countries, not a per-capita or population-weighted measure.</p></Card>
          <Card title="Renewable share in final energy" kicker="COUNTRY MEDIAN · %"><TrendChart data={annualAll.filter(a => a.renewShareMedian != null).map(a => ({ year: a.year, share: a.renewShareMedian }))} series={[{ key: 'share', label: 'Country median', color: '#278570' }]} dark={dark} height={310} yFormat={v => `${nfmt(v, 0)}%`} /><p className="chart-caption">Unweighted median across countries reporting this indicator. Coverage varies by year; latest renewable final-energy-share data currently ends in 2022.</p></Card>
        </div>
        <div className="grid-two">
          <Card title="Two-decade generation shifts" kicker="2000 → 2020 · COUNTRY ENDPOINTS" action={<Pill>{transitionRows.length} comparable countries</Pill>}>
            <div className="chart-frame bar-frame"><ResponsiveContainer width="100%" height="100%"><BarChart data={transitionBars} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}><CartesianGrid stroke={dark ? '#26343a' : '#e9eeeb'} strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" tick={{ fill: dark ? '#9eaeaf' : '#6a7b78', fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={58} /><YAxis tick={{ fill: dark ? '#9eaeaf' : '#6a7b78', fontSize: 11 }} /><Tooltip contentStyle={{ borderRadius: 12, borderColor: dark ? '#26343a' : '#e9eeeb' }} /><Bar dataKey="count" name="Countries" fill="#2c8a72" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
            <p className="chart-caption">Classified by absolute change in national TWh from 2000 to 2020 where both endpoints exist. It does not measure the generation mix or transition quality.</p>
          </Card>
          <Card title="Inspect an observed pathway" kicker="COUNTRY COMPARISON" action={<SelectField label="Pattern" value={transitionCategory} onChange={setTransitionCategory} options={Object.keys(DB.audit.transitionCounts).map(k => ({ value: k, label: transitionLabels[k] || k }))} />}>
            <div className="pathway-list">{focus.slice(0, 9).map(t => <button key={t.Entity} className="pathway-row" onClick={() => setSelectedCountry(t.Entity)}><span>{t.Entity}</span><span>Renewables {t.renewChange >= 0 ? '+' : ''}{nfmt(t.renewChange, 1)} TWh</span><span>Fossil {t.fossilChange >= 0 ? '+' : ''}{nfmt(t.fossilChange, 1)} TWh</span><ArrowUpRight size={15} /></button>)}</div>
            <p className="chart-caption">Select a country to carry it into the country explorer. Changes are absolute country totals; a large system can dominate.</p>
          </Card>
        </div>
        <Finding title="Renewables growth often coexists with fossil growth" stat={`${bothUp} / ${transitionN}`} summary={`${bothUp} countries increased both renewable and fossil electricity generation between the available 2000 and 2020 endpoints; ${renewUpFossilDown} instead showed renewables up and fossil generation down.`} context="Countries with both endpoints; absolute TWh changes, not generation shares or a sustainability ranking." />
        <Note>“Both up” is not a sustainability score. It is a descriptive pattern showing that the electricity system expanded in both sources over the observed endpoints.</Note>
      </>;
    }
    if (page === 'economy') {
      const dec = DB.audit.economicSignalCounts;
      const growthDown = dec.growth_co2_down || 0;
      const growthUp = dec.growth_co2_up || 0;
      const growthClassified = growthDown + growthUp;
      return <>
        <SectionHeading eyebrow="03 · ECONOMIC DEVELOPMENT" title="Growth and emissions, side by side" copy="Compare annual GDP growth with the change in a country’s total CO₂ emissions. The view tests association in a given year, not the causal effect of income on energy." right={<SelectField label="Year" value={econYear} onChange={v => setEconYear(Number(v))} options={econYears.map(y => ({ value: y, label: String(y) }))} />} />
        <div className="grid-two">
          <Card title="Annual growth relationship" kicker={`COUNTRY-YEAR OBSERVATIONS · ${econYear}`} action={<Pill>{econPoints.length} countries</Pill>}>
            <ScatterView points={econPoints} xLabel="GDP growth (%)" yLabel="CO₂ emissions growth (%)" xFormat={v => `${nfmt(v, 1)}%`} yFormat={v => `${nfmt(v, 1)}%`} dark={dark} zeroCross onPick={selectCountry} />
            <div className="correlation-strip"><span>Pearson <strong>{econCorr.p == null ? '—' : nfmt(econCorr.p, 2)}</strong></span><span>Spearman <strong>{econCorr.s == null ? '—' : nfmt(econCorr.s, 2)}</strong></span><span>Hover for countries · click a point to select</span></div>
          </Card>
          <Card title="Growth and Emissions across the panel" kicker="FULL-PERIOD COUNTRY SIGNALS">
            <div className="signal-stack"><div className="signal-tile signal-green"><span>Positive mean GDP growth + lower CO₂ endpoint</span><strong>{dec.growth_co2_down || 0}</strong><small>countries in this descriptive window</small></div><div className="signal-tile signal-amber"><span>Positive mean GDP growth + higher/equal CO₂ endpoint</span><strong>{dec.growth_co2_up || 0}</strong><small>countries in this descriptive window</small></div><div className="signal-tile signal-neutral"><span>No positive mean growth or incomplete data</span><strong>{dec.no_positive_growth_or_incomplete || 0}</strong><small>countries not placed in either group</small></div></div>
            <p className="chart-caption">Groups use average reported GDP growth and the change between each country’s available first and last CO₂e observations in 2000–2025. Different indicator coverage means endpoints vary by country; this descriptive screen is not a formal decoupling test.</p>
          </Card>
        </div>
        <Finding title="Growth and falling CO₂ totals occurred together for some countries" stat={`${growthDown} vs ${growthUp}`} summary={`Across available panel years, ${growthDown} countries had positive mean GDP growth alongside a lower final than initial CO₂e total; ${growthUp} had a higher or equal final total.`} context={`${growthClassified} countries in these two groups; this full-period descriptive pattern is not proof of sustained decoupling or causation.`} />
        <Card title="How to read the scatter" kicker="MEASUREMENT NOTES">
          <div className="insight-grid"><div><h3>Quadrants</h3><p>Above zero means the national CO₂ total rose from the prior year; right of zero means GDP growth was positive.</p></div><div><h3>Scale matters</h3><p>CO₂ is a national total in kilotonnes. GDP is represented by the dataset’s annual growth rate, not total GDP.</p></div><div><h3>No claims</h3><p>Energy mix, population, industrial structure, trade, weather, policy and data coverage may all shape the observed association.</p></div></div>
        </Card>
      </>;
    }
    if (page === 'access') {
      const latest = accessLatest;
      const accessMedianGap = latest.electricityMedian != null && latest.cleanCookingMedian != null ? latest.electricityMedian - latest.cleanCookingMedian : null;
      return <>
        <SectionHeading eyebrow="04 · SOCIAL PROGRESS" title="Energy access is more than a grid connection" copy="Track access to electricity and clean cooking as separate dimensions. National medians show the spread of reporting countries, not the share of people served worldwide." />
        <div className="stat-grid two-stats"><StatCard label={`Electricity-access reports below 100% · ${latest.year}`} value={`${electricityBelowFullLatest} / ${electricityLatestValues.length}`} detail={`Country estimates; median ${nfmt(latest.electricityMedian || 0, 1)}%, IQR ${nfmt(electricityLatestQ1 || 0, 1)}–${nfmt(electricityLatestQ3 || 0, 1)}%. Not people-weighted.`} icon={<Zap size={16} />} /><StatCard label="Clean cooking access · median country" value={`${nfmt(latest.cleanCookingMedian || 0, 1)}%`} detail={`${latest.year} · ${latest.cleanCookingN} country reports; unweighted median, not person-weighted.`} icon={<Users size={16} />} /></div>
        <div className="grid-two">
          <Card title="Access widened, but the measures differ" kicker="UNWEIGHTED COUNTRY MEDIANS · %"><TrendChart data={accessTrend} series={[{ key: 'electricity', label: 'Electricity access', color: '#5778bd' }, { key: 'cooking', label: 'Clean cooking access', color: '#de9d3e' }]} dark={dark} height={310} yFormat={v => `${nfmt(v, 0)}%`} /><p className="chart-caption">The median country is not the median person. Coverage varies by indicator and year, and clean-cooking gaps remain visible in the country-level distribution.</p></Card>
          <Card title={`Country-level access gap · ${latest.year}`} kicker="ELECTRICITY MINUS CLEAN COOKING · PP">
            <div className="access-compare">{DB.countries.flatMap((c, i) => { const r = ROW_LOOKUP.get(`${i}|${latest.year}`); const e = val(r, 12), k = val(r, 13); return e != null && k != null ? [{ name: c[0], electricity: e, cooking: k, gap: e - k }] : []; }).sort((a, b) => b.gap - a.gap).slice(0, 8).map((p, i) => <button className="gap-row" key={p.name} onClick={() => setSelectedCountry(p.name)}><span className="rank-num">{String(i + 1).padStart(2, '0')}</span><span className="gap-name">{p.name}</span><span className="gap-rail"><i style={{ width: `${Math.min(100, Math.max(0, p.gap))}%` }} /></span><strong>{nfmt(p.gap, 1)} pp</strong></button>)}</div>
            <p className="chart-caption">Largest observed gap between electricity access and clean cooking access among countries with both indicators reported in {latest.year}.</p>
          </Card>
        </div>
        <Finding title="Electricity access is ahead of clean cooking in the country medians" stat={accessMedianGap == null ? '—' : `${nfmt(accessMedianGap, 1)} pp`} summary={`In ${latest.year}, the unweighted median electricity-access value exceeds the clean-cooking median by this many percentage points.`} context={`${latest.electricityN} electricity and ${latest.cleanCookingN} clean-cooking reports; separate country medians, not a person-weighted gap.`} />
        <Note>Country medians, coverage counts and population-weighted global access rates answer different questions. This dataset view reports the first two only.</Note>
      </>;
    }
    if (page === 'countries') {
      const metric = METRIC_BY_ID[countryMetric];
      return <>
        <SectionHeading eyebrow="05 · COUNTRY EXPLORER" title="Follow a country through time" copy="Compare up to three country-level series. Missing observations stay missing; no interpolation is applied." right={<button className="button button-outline" onClick={() => downloadRows(compareNames)}><Download size={15} /> Export selected rows</button>} />
        <Card title="Choose countries and an indicator" kicker="INTERACTIVE COMPARISON">
          <div className="control-grid four-controls"><SelectField label="Focus country" value={selectedCountry} onChange={setSelectedCountry} options={countryOptions} /><SelectField label="Compare with" value={compareA} onChange={setCompareA} options={countryOptions} /><SelectField label="Compare with" value={compareB} onChange={setCompareB} options={countryOptions} /><SelectField label="Indicator" value={countryMetric} onChange={setCountryMetric} options={metricOptions} /></div>
          <div className="compare-stat-grid">{compareStats.map((s, i) => <div className="compare-stat" key={s.name}><span className="color-dot" style={{ background: PALETTE[i % PALETTE.length] }} /><div><strong>{s.name}</strong><small>Latest available · {s.year ?? '—'}</small></div><b>{fmt(metric, s.value)}</b></div>)}</div>
        </Card>
        <Card title={`${metric.label} · country trajectories`} kicker={`ANNUAL SERIES · ${metric.chartUnit}`}><TrendChart data={countryLines} series={lineSeries} dark={dark} height={360} yFormat={v => chartFmt(metric, v)} /></Card>
        <Card title="Latest five records for the focus country" kicker="REPORTED VALUES · BLANKS PRESERVED">
          <div className="table-wrap"><table><thead><tr><th>Year</th>{METRICS.slice(0, 8).map(m => <th key={m.id}>{m.label}</th>)}</tr></thead><tbody>{ROWS.filter(r => r[0] === COUNTRY_INDEX.get(selectedCountry)).slice(-5).reverse().map(r => <tr key={r[1]}><td>{r[1]}</td>{METRICS.slice(0, 8).map(m => <td key={m.id}>{fmt(m, val(r, m.idx))}</td>)}</tr>)}</tbody></table></div>
          <p className="chart-caption">The CSV export includes all 14 analytical indicators used in this app, plus entity, year and country coordinates. It does not add imputed values.</p>
        </Card>
        <Card title="One country, many indicators" kicker="COUNTRY PROFILE · INDEXED TRAJECTORIES">
          <div className="control-row country-profile-controls"><SelectField label="Country to explore" value={countryProfileCountry} onChange={setCountryProfileCountry} options={countryOptions} /><div className="profile-indicator-picker" role="group" aria-label="Choose indicators to compare">
            {METRICS.map((m, i) => <button key={m.id} type="button" className={`profile-metric-chip ${countryProfileMetricIds.includes(m.id) ? 'active' : ''}`} aria-pressed={countryProfileMetricIds.includes(m.id)} onClick={() => setCountryProfileMetricIds(current => current.includes(m.id) ? current.length > 1 ? current.filter(id => id !== m.id) : current : current.length < 6 ? [...current, m.id] : current)}>{METRICS.findIndex(item => item.id === m.id) + 1}. {m.label}</button>)}
          </div></div>
          <TrendChart data={countryProfileLines} series={countryProfileSeries} dark={dark} height={360} yFormat={v => `${nfmt(v, 0)} index`} />
          <p className="chart-caption">Each selected indicator is indexed to 100 at its first reported value for this country, so their relative paths can share a chart despite different units. Gaps stay blank; choose up to six indicators.</p>
        </Card>
      </>;
    }
    if (page === 'tradeoffs') {
      const x = METRIC_BY_ID[tradeX], y = METRIC_BY_ID[tradeY];
      const absPearson = tradeCorr.p == null ? null : Math.abs(tradeCorr.p);
      const corrStrength = absPearson == null ? 'unavailable' : absPearson < 0.2 ? 'very weak' : absPearson < 0.4 ? 'weak' : absPearson < 0.6 ? 'moderate' : absPearson < 0.8 ? 'strong' : 'very strong';
      const corrDirection = tradeCorr.p == null ? '' : tradeCorr.p > 0 ? 'positive' : tradeCorr.p < 0 ? 'negative' : 'near-zero';
      return <>
        <SectionHeading eyebrow="06 · INDICATOR RELATIONSHIPS" title="Make the trade-offs visible" copy="Choose any two indicators and inspect their country-level association for a year with enough overlapping reports. Every point is one country or territory." />
        <Card title="Build a relationship" kicker="SCATTER EXPLORER" action={<button className="button button-outline" onClick={() => downloadRows([])}><Download size={15} /> Export analytic data</button>}>
          <div className="control-row trade-controls"><SelectField label="X · explanatory view" value={tradeX} onChange={setTradeX} options={metricOptions} /><SelectField label="Y · outcome view" value={tradeY} onChange={setTradeY} options={metricOptions} /><SelectField label="Year" value={effectiveTradeYear} onChange={v => setTradeYear(Number(v))} options={compareYearOptions} /></div>
          <div className="grid-two trade-content"><div><ScatterView points={scatterPoints} xLabel={`${x.label} (${x.chartUnit})`} yLabel={`${y.label} (${y.chartUnit})`} xFormat={v => chartFmt(x, v)} yFormat={v => chartFmt(y, v)} xRawFormat={v => fmt(x, v)} yRawFormat={v => fmt(y, v)} dark={dark} onPick={selectCountry} /><div className="correlation-strip"><span>Pearson <strong>{tradeCorr.p == null ? '—' : nfmt(tradeCorr.p, 2)}</strong></span><span>Spearman <strong>{tradeCorr.s == null ? '—' : nfmt(tradeCorr.s, 2)}</strong></span><span>{scatterPoints.length} country observations</span></div></div>
            <div className="relationship-aside"><div className="eyebrow">INTERPRETATION</div><h3>{x.label}<br /><span>↔</span><br />{y.label}</h3><p>Correlation summarizes how values move together in this sample. It does not establish direction, mechanism or causation.</p><div className="metric-pair"><div><small>Pearson r</small><strong>{tradeCorr.p == null ? '—' : nfmt(tradeCorr.p, 2)}</strong><span>linear association</span></div><div><small>Spearman ρ</small><strong>{tradeCorr.s == null ? '—' : nfmt(tradeCorr.s, 2)}</strong><span>rank association</span></div></div><Note>Country CO₂ totals and per-capita or percentage indicators are on different scales; population, income and structure can confound comparisons.</Note></div>
          </div>
        </Card>
        <Finding title={tradeCorr.p == null ? 'Not enough paired reports for an association estimate' : `${corrStrength} ${corrDirection} association between ${x.label} and ${y.label}`} stat={tradeCorr.p == null ? '—' : `r = ${nfmt(tradeCorr.p, 2)}`} summary={`For ${scatterPoints.length} country observations in ${effectiveTradeYear}, Pearson’s r summarizes linear association; Spearman’s ρ is ${tradeCorr.s == null ? 'not available' : nfmt(tradeCorr.s, 2)}.`} context="A single-year country sample; correlations are descriptive and do not show causation." />
        <Card title="Ten data-derived profiles" kicker={`K-MEANS · ${CLUSTER_START_YEAR}—${CLUSTER_END_YEAR} COUNTRY MEANS`} action={<Pill>{CLUSTER_DATA.nCountries} countries · k = {CLUSTER_DATA.k}</Pill>}>
          <p className="chart-caption">{`K-means groups standardized country means from ${CLUSTER_START_YEAR}–${CLUSTER_END_YEAR} for CO₂e, renewable final-energy share, energy use/person, energy intensity, GDP per capita, GDP growth, electricity access and clean-cooking access. Log1p is applied to CO₂e, energy use, intensity and GDP per capita before standardization. Missing values are not filled; countries without all eight feature means are excluded. These profiles are descriptive, not rankings or evidence of transition quality.`}</p>
          <div className="cluster-tabs">{Array.from({ length: CLUSTER_DATA.k }, (_, i) => i).map(i => <button key={i} className={clusterId === i ? 'active' : ''} onClick={() => setClusterId(i)}><span>Profile {i + 1}</span><strong>{CLUSTER_DATA.sizes[String(i)] || 0}</strong><small>countries</small></button>)}</div>
          <div className="cluster-detail"><div><div className="eyebrow">PROFILE {clusterId + 1} · SELECTED GROUP</div><h3>{clusterCountryNames.slice(0, 5).join(' · ')}{clusterCountryNames.length > 5 ? ` · +${clusterCountryNames.length - 5} more` : ''}</h3><p>Each displayed metric is the median of member countries’ reported means from the clustering window. IQR and reporting-country counts show within-profile spread; profiles summarize observed indicators, not transition performance.</p></div><div className="cluster-metrics"><span>CO₂ total <b>{fmt(METRIC_BY_ID.co2, clusterProfile[0].value)}</b><small>n={clusterProfile[0].n} · IQR {fmt(METRIC_BY_ID.co2, clusterProfile[0].q1)}–{fmt(METRIC_BY_ID.co2, clusterProfile[0].q3)}</small></span><span>Renewable final share <b>{fmt(METRIC_BY_ID.renewShare, clusterProfile[1].value)}</b><small>n={clusterProfile[1].n} · IQR {fmt(METRIC_BY_ID.renewShare, clusterProfile[1].q1)}–{fmt(METRIC_BY_ID.renewShare, clusterProfile[1].q3)}</small></span><span>Fossil generation <b>{fmt(METRIC_BY_ID.fossil, clusterProfile[2].value)}</b><small>n={clusterProfile[2].n} · IQR {fmt(METRIC_BY_ID.fossil, clusterProfile[2].q1)}–{fmt(METRIC_BY_ID.fossil, clusterProfile[2].q3)}</small></span><span>Primary energy/person <b>{fmt(METRIC_BY_ID.primary, clusterProfile[3].value)}</b><small>n={clusterProfile[3].n} · IQR {fmt(METRIC_BY_ID.primary, clusterProfile[3].q1)}–{fmt(METRIC_BY_ID.primary, clusterProfile[3].q3)}</small></span><span>Electricity access <b>{fmt(METRIC_BY_ID.electricity, clusterProfile[4].value)}</b><small>n={clusterProfile[4].n} · IQR {fmt(METRIC_BY_ID.electricity, clusterProfile[4].q1)}–{fmt(METRIC_BY_ID.electricity, clusterProfile[4].q3)}</small></span><span>Clean cooking <b>{fmt(METRIC_BY_ID.cooking, clusterProfile[5].value)}</b><small>n={clusterProfile[5].n} · IQR {fmt(METRIC_BY_ID.cooking, clusterProfile[5].q1)}–{fmt(METRIC_BY_ID.cooking, clusterProfile[5].q3)}</small></span></div></div>
          <div className="country-chip-list">{clusterCountryNames.map(name => <button key={name} onClick={() => setSelectedCountry(name)}>{name}<ArrowUpRight size={12} /></button>)}</div>
        </Card>
      </>;
    }
    if (page === 'forecast') {
      if (!forecastEval) {
        return <>
          <SectionHeading eyebrow="07 · FORECAST LAB" title="Tree-based trajectories" copy="Forecast evaluation data is unavailable for this indicator." />
          <Empty />
        </>;
      }
      const folds = forecastEval.folds ?? [];
      const foldLabel = folds.length ? `${folds[0]}–${folds[folds.length - 1]}` : 'n/a';
      const treeScores = (forecastEval.candidates ?? []).map(c => ({
        name: c.name,
        variant: c.variant,
        mae: c.mae,
        rmse: c.rmse,
        selected: c.name === forecastEval.selectedModel && c.variant === forecastEval.selectedVariant,
        kind: 'tree' as const,
      }));
      const baselineScores = [
        { name: 'Persistence baseline', variant: 'last observed value', mae: forecastEval.baselines.persistenceBaseline.mae, rmse: forecastEval.baselines.persistenceBaseline.rmse, selected: false, kind: 'baseline' as const },
        { name: 'Linear-trend reference', variant: 'least-squares line over last 5 points', mae: forecastEval.baselines.linearTrend.mae, rmse: forecastEval.baselines.linearTrend.rmse, selected: false, kind: 'baseline' as const },
      ];
      const allScores = [...treeScores, ...baselineScores];
      const scoreFmt = (v: number) => forecastMetric === 'co2'
        ? (Math.abs(v) >= 1000 ? `${nfmt(v / 1000, 1)}k kt` : `${nfmt(v, 1)} kt`)
        : `${nfmt(v, 3)} pp`;
      return <>
        <SectionHeading eyebrow="07 · FORECAST LAB" title="Tree-based trajectories with transparent backtests" copy="Five tree families (Random Forest, Extra Trees, Hist Gradient Boosting, Gradient Boosting, XGBoost) are compared under expanding-window, one-year-ahead validation on the enriched 2000–2025 panel. The lowest-MAE tree is refit and projected to 2030." />
        <Card title="Project a country indicator" kicker="REPORTED HISTORY → 2030 TREE SCENARIO">
          <div className="control-grid four-controls">
            <SelectField label="Country" value={selectedCountry} onChange={setSelectedCountry} options={countryOptions} />
            <SelectField label="Indicator" value={forecastMetric} onChange={setForecastMetric} options={[{ value: 'co2', label: 'CO₂ emissions (kt total)' }, { value: 'renewShare', label: 'Renewable share in final energy (%)' }]} />
            <div className="model-readout forecast-model-readout">
              <span>Selected tree · {forecastEval.selectedVariant}</span>
              <strong>{forecastEval.selectedModel}</strong>
              <small>lowest walk-forward MAE among tree candidates</small>
            </div>
            <div className="model-readout">
              <span>Scenario · {forecastMetricObj.label} · 2030</span>
              <strong>{forecast2030 == null ? '—' : fmt(forecastMetricObj, forecast2030)}</strong>
              <small>{forecastLast ? `from last reported value in ${forecastLast.year}` : 'No reported history'}</small>
            </div>
          </div>
          {forecastSeries.length ? <TrendChart data={forecastSeries} series={[{ key: 'actual', label: 'Observed', color: '#5778bd' }, { key: 'forecast', label: `${forecastEval.selectedModel} scenario`, color: '#de9d3e', dashed: true }]} dark={dark} height={360} yFormat={v => chartFmt(forecastMetricObj, v)} /> : <Empty />}
          <p className="chart-caption">The dashed path is the selected tree model, recursively extended from the country’s last reported observation. Trees do not extrapolate beyond learned splits, so paths can flatten.</p>
        </Card>
        <div className="grid-two">
          <Card title="Walk-forward model comparison" kicker={`EXPANDING-ORIGIN, ONE-YEAR TEST · ${foldLabel}`}>
            <div className="validation-grid">
              <div><span>Country-year test rows</span><strong>{nfmt(forecastEval.n, 0)}</strong></div>
              <div><span>Selected tree MAE</span><strong>{scoreFmt(forecastEval.selectedMae)}</strong></div>
              <div><span>Selected tree RMSE</span><strong>{scoreFmt(forecastEval.selectedRmse)}</strong></div>
            </div>
            <div className="table-wrap forecast-score-wrap">
              <table className="forecast-score-table">
                <thead>
                  <tr><th>Model</th><th>Configuration</th><th>MAE</th><th>RMSE</th></tr>
                </thead>
                <tbody>
                  {allScores.map(score => (
                    <tr key={`${score.name}-${score.variant}`} className={score.selected ? 'model-row-selected' : ''}>
                      <td>
                        <span className="model-name">{score.name}</span>
                        {score.selected ? <span className="model-tag tag-selected">selected tree</span> : null}
                        {score.kind === 'baseline' ? <span className="model-tag tag-baseline">baseline</span> : null}
                      </td>
                      <td className="model-variant">{score.variant}</td>
                      <td className="num">{scoreFmt(score.mae)}</td>
                      <td className="num">{scoreFmt(score.rmse)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="validation-verdict verdict-warn"><Info size={16} /><span>Production forecasts use the best tree only. Baselines are shown because pooled absolute error is dominated by large emitters; a simple persistence or trend path can still post a lower MAE.</span></div>
            <p className="chart-caption">At each origin, models train only on history through that year, then predict the next year. Features are lagged values, gaps and recent level changes (no future leakage). MAE/RMSE pool country-years, so larger CO₂e emitters weigh more. Folds: {folds.length ? folds.join(', ') : 'n/a'} ({nfmt(forecastEval.n, 0)} records).</p>
          </Card>
          <Card title="Design & limits" kicker="TREE BASED MODELS · WALK-FORWARD · NO INTERVALS">
            <div className="insight-grid">
              <div><h3>Tree families</h3><p>Random Forest, Extra Trees, Hist Gradient Boosting, Gradient Boosting and XGBoost are fit globally with country id and lag features. The lowest-MAE tree is selected per indicator.</p></div>
              <div><h3>Baselines</h3><p>Persistence and a short linear trend remain in the table for reference. They are not used for the 2030 paths shown in the chart.</p></div>
              <div><h3>Not causal</h3><p>No policy, prices, demographics or technology covariates. Missing source values are never imputed. Backtest error is descriptive and does not guarantee future accuracy.</p></div>
            </div>
          </Card>
        </div>
      </>;
    }
    const missingRows = Object.entries(DB.audit.missingByMetric).map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
    const sourceFieldNames: [string, string][] = [
      ['National CO₂e', 'World Bank EN.GHG.CO2.MT.CE.AR5 · Mt converted to kt; country total, not per capita'],
      ['Renewable final-energy share', 'World Bank EG.FEC.RNEW.ZS · percent of total final energy consumption'],
      ['Energy use & intensity', 'World Bank EG.USE.PCAP.KG.OE · kg oil equivalent/person; EG.EGY.PRIM.PP.KD · MJ/2021 PPP US$'],
      ['Economic context', 'World Bank NY.GDP.PCAP.KD · constant 2015 US$/person; NY.GDP.MKTP.KD.ZG · annual GDP growth'],
      ['Energy access', 'World Bank EG.ELC.ACCS.ZS · electricity; EG.CFT.ACCS.ZS · clean cooking access'],
      ['Energy mix shares', 'World Bank EG.USE.COMM.FO.ZS and EG.ELC.RNEW.ZS / EG.ELC.FOSL.ZS / EG.ELC.NUCL.ZS'],
      ['Kaggle-only supplements', 'Ansh Tanwar · electricity generation by source (TWh), renewable capacity (W/person), financial flows (US$)'],
      ['Derived measure', 'Low-carbon electricity share = renewable + nuclear output shares; null if either input is missing'],
      ['Geography', 'Kaggle latitude/longitude plotted as country-centroid points'],
      ['Not used in app analysis', 'Unused original Kaggle fields include land area, density and equivalent-primary-energy renewables']
    ];
    return <>
      <SectionHeading eyebrow="08 · PROJECT FRAMEWORK" title="Data provenance, definitions and limits" copy="The app keeps missing values visible, records its transformations, and separates descriptive findings from causal claims." right={<button className="button button-outline" onClick={() => downloadRows([])}><Download size={15} /> Download analytic CSV</button>} />
      <div className="stat-grid audit-stats"><StatCard label="Observations" value={nfmt(DB.audit.rows, 0)} detail="Cleaned entity-year records" icon={<BarChart3 size={16} />} /><StatCard label="Entities" value={nfmt(DB.audit.entities, 0)} detail="Country / territory names" icon={<Globe2 size={16} />} /><StatCard label="Time range" value={`${DB.audit.yearMin}–${DB.audit.yearMax}`} detail={`${DB.audit.yearCount} calendar years`} icon={<Activity size={16} />} /><StatCard label="Duplicate entity-years" value={nfmt(DB.audit.duplicateEntityYear, 0)} detail={`${DB.audit.missingEntityYearSlots} original Kaggle entity-year gaps preserved as nulls`} icon={<ShieldCheck size={16} />} /></div>
      <div className="grid-two">
        <Card title="Coverage gaps by source field" kicker={`MISSING VALUES · OUT OF ${nfmt(DB.audit.rows, 0)} ROWS`}>
          <div className="coverage-list">{missingRows.map(item => { const pct = item.count / DB.audit.rows * 100; return <div className="coverage-row" key={item.key}><span>{item.key.replaceAll('_', ' ')}</span><div className="coverage-rail"><i style={{ width: `${pct}%` }} /></div><b>{nfmt(item.count, 0)}</b><small>{nfmt(pct, 0)}%</small></div>; })}</div>
          <p className="chart-caption">Missing entries are left blank. No imputation or synthetic values are used. The rectangular panel spans 176 entities × 26 years; 47 original Kaggle entity-year gaps remain null in the Kaggle-derived fields.</p>
        </Card>
        <Card title="Data dictionary · analytical fields" kicker="SOURCE FIELD LABELS">
          <div className="dictionary-list">{sourceFieldNames.map(([a, b]) => <div key={a}><strong>{a}</strong><span>{b}</span></div>)}</div>
        </Card>
      </div>
      <Card title="Reproducible research notes" kicker="CLEANING, METRICS & MODEL CHOICES">
        <div className="method-grid"><article><div className="method-no">01</div><h3>Cleaning</h3><p>Merged cited World Bank indicator series with supplementary Kaggle-only fields, sorted the 2000–2025 panel by entity and year and checked duplicate entity-year keys. No duplicates were found. Missing source values and the 47 originally absent Kaggle entity-year slots remain null; nothing is imputed.</p></article><article><div className="method-no">02</div><h3>Coverage</h3><p>The analysis panel spans 2000–2025, but each series has its own reporting window. CO₂e coverage currently ends in 2024; energy-generation volumes remain Kaggle-only through 2020. Latest years and reporting counts are shown per indicator, and blanks are not filled.</p></article><article><div className="method-no">03</div><h3>Correlations</h3><p>Pearson and Spearman coefficients use country observations with both indicators present in the selected year. They describe association only; country totals, population size, economic structure and coverage can confound results.</p></article><article><div className="method-no">04</div><h3>Country profiles</h3><p>K-means (k = 10; deterministic k-means++ initialization, seed 42) groups complete country profiles from 2019–2024 means across eight variables: CO₂e, renewable final-energy share, energy use/person, energy intensity, GDP per capita, GDP growth, electricity access and clean cooking access. CO₂e, energy use, energy intensity and GDP per capita use log1p; all features are z-standardized. Profile summaries show member-country medians, IQRs and counts. Small groups are not automatically more precise; profiles are not rankings.</p></article><article><div className="method-no">05</div><h3>Forecast validation</h3><p>Five tree families (Random Forest, Extra Trees, Hist Gradient Boosting, Gradient Boosting, XGBoost) are compared under expanding-window, one-year-ahead walk-forward folds on the enriched panel. The lowest-MAE tree is refit on all eligible history and recursively projected to 2030. Persistence and linear-trend baselines stay in the score table for honesty. Pooled MAE/RMSE weight larger absolute CO₂e totals more heavily; no external drivers or prediction intervals are used.</p></article><article><div className="method-no">06</div><h3>Scope & gaps</h3><p>The linked data has CO₂ totals, not CO₂ per person; it has GDP per capita and GDP growth, not total GDP. There is no region field, population series or explicit fuel breakdown beyond the supplied electricity indicators.</p></article></div>
      </Card>
      <div className="source-card"><div><div className="eyebrow">DATA SOURCE & ATTRIBUTION</div><h2>World Bank indicators, with Kaggle supplements</h2><p>World Bank series are the primary source for emissions, renewable-energy shares, energy use and intensity, GDP and energy access. Ansh Tanwar’s Global Data on Sustainable Energy (Kaggle) supplements indicators without a comparable World Bank series, including absolute electricity generation, renewable capacity and financial flows. Exact series codes, source attribution and license notes are documented in NOTICE.md.</p></div><div className="source-links"><a href="https://data.worldbank.org/indicator/EN.GHG.CO2.MT.CE.AR5" target="_blank" rel="noreferrer">World Bank CO₂e series <ExternalLink size={14} /></a><a href="https://www.kaggle.com/datasets/anshtanwar/global-data-on-sustainable-energy" target="_blank" rel="noreferrer">Ansh Tanwar’s Kaggle dataset <ExternalLink size={14} /></a></div></div>
      <Note tone="note-warn">Important limitation: The adopted World Bank series is a national CO₂e total in kilotonnes. The app does not estimate per-capita emissions or infer missing population values. GDP per capita uses the selected World Bank constant-2015-US-dollar series; the Kaggle-only financial-flow field is kept in the source currency and reported with its stated unit.</Note>
    </>;
  }

  return <div className={`research-app ${dark ? 'theme-dark' : 'theme-light'}`}>
    <main className="workspace">
      <nav className="chapter-nav" role="tablist" aria-label="Research sections">{PAGE_ITEMS.map((item, i) => <button key={item.id} role="tab" aria-selected={page === item.id} className={page === item.id ? 'active' : ''} onClick={() => setPage(item.id)}><span className="nav-index">{String(i + 1).padStart(2, '0')}</span><span>{item.label}</span></button>)}</nav>
      <div className="page-content" role="tabpanel">{renderPage()}</div>
      <footer className="page-footer"><span>Econerlytics - Explorative Global Sustainable Energy Transitions Data Analysis Project</span><span>Sources: World Bank indicators · Ansh Tanwar / Kaggle supplements · 2000–2025</span><div className="footer-actions"><div className="footer-socials" aria-label="Social profiles"><a href="https://github.com/kray-git/" target="_blank" rel="noopener noreferrer" aria-label="Raymond Kobbeta | GitHub profile" title="GitHub profile"><Github size={15} /></a><a href="https://www.linkedin.com/in/kobbeta-raymond/" target="_blank" rel="noopener noreferrer" aria-label="Raymond Kobbeta | LinkedIn" title="LinkedIn profile URL"><Linkedin size={15} /></a></div><button onClick={() => setPage('methods')}>Methods & limits <ArrowUpRight size={13} /></button></div></footer>
    </main>
  </div>;
}
