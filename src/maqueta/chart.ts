/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, LANG, T, useEffect, useMemo, useState } from './runtime.js';
import { downsample, historySeries, type ChartPeriod } from '../integration/history.js';
import type { Hass } from '../ha/types.js';

/** The mockup's chart (LiveChart19), drawn from Home Assistant's recorder: a line of the period,
 * or one bar per day. New readings are added at the end, without drawing everything again. */

const DAY = 86400000;
const dayName = (at: number) => new Date(at).toLocaleDateString(LANG() === 'es' ? 'es' : 'en', { weekday: 'narrow' });
const hourName = (at: number) => String(new Date(at).getHours()).padStart(2, '0');

/* bars: the average of each day, the last one today */
function perDay(samples: { at: number; value: number | null }[], days: number, now: number): { at: number; v: number }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, i) => {
    const from = start.getTime() - (days - 1 - i) * DAY;
    const vals = samples.filter(s => s.value !== null && s.at >= from && s.at < from + DAY).map(s => s.value as number);
    return { at: from, v: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0 };
  });
}

export function LiveChart23({ hass, src, color = '#4F7A5A', style = 'line', period = '24h', onSeries }: { hass: Hass | undefined; src: string; color?: string; style?: string; period?: ChartPeriod; /** gets the saved readings once they arrive */ onSeries?: (samples: { at: number; value: number | null }[]) => void }) {
  const [series, setSeries] = useState<{ at: number; value: number | null }[] | null>(null);
  const [tail, setTail] = useState<number[]>([]);
  const now = Date.now();
  useEffect(() => {
    let live = true;
    setSeries(null);
    setTail([]);
    historySeries(hass, src, period).then(
      r => {
        if (!live) return;
        setSeries(r.samples);
        onSeries?.(r.samples);
      },
      () => live && setSeries([]),
    );
    return () => {
      live = false;
    };
  }, [src, period]);
  // the latest reading joins the end of the line
  const cur = Number(hass?.states[src]?.state);
  useEffect(() => {
    if (series && Number.isFinite(cur)) setTail(t => (t[t.length - 1] === cur ? t : [...t.slice(-11), cur]));
  }, [cur, !!series]);
  const pts = useMemo(() => {
    if (!series) return [];
    if (style === 'bars') return perDay(series, period === '30d' ? 30 : 7, now).map(x => x.v);
    return [...downsample(series.filter(s => s.value !== null).map(s => s.value as number), 36), ...tail];
  }, [series, tail, style, period]);
  const W = 360,
    H = 110;
  if (!series) return html`<div className="lchart"><svg viewBox=${`0 0 ${W} ${H + 16}`} preserveAspectRatio="none" aria-hidden="true">${[0.25, 0.5, 0.75].map(f => html`<line key=${f} x1="0" x2=${W} y1=${H * f} y2=${H * f} className="lc-grid" />`)}</svg></div>`;
  if (!pts.length) return html`<div className="lchart empty"><span className="sub">${T('Todavía no hay datos guardados.', 'No saved data yet.')}</span></div>`;
  const max = Math.max(...pts) * 1.15 || 1;
  const X = (i: number) => (pts.length > 1 ? (i / (pts.length - 1)) * W : W / 2),
    Y = (v: number) => H - (v / max) * (H - 10);
  const d = pts.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
  const hours = period === '24h' ? 24 : period === '7d' ? 168 : period === '1h' ? 1 : 720;
  const from = now - hours * 3600000;
  const labels =
    style === 'bars'
      ? perDay([], period === '30d' ? 30 : 7, now).map((x, i, a) => (a.length > 7 && i % 5 ? '' : dayName(x.at)))
      : [0, 0.25, 0.5, 0.75].map(f => (period === '24h' || period === '1h' ? hourName(from + f * (now - from)) : dayName(from + f * (now - from)))).concat(T('ahora', 'now'));
  return html`<div className="lchart">
    <svg viewBox=${`0 0 ${W} ${H + 16}`} preserveAspectRatio="none" aria-hidden="true">
      ${[0.25, 0.5, 0.75].map(f => html`<line key=${f} x1="0" x2=${W} y1=${H * f} y2=${H * f} className="lc-grid" />`)}
      ${style === 'bars' ? pts.map((v, i) => html`<rect key=${i} x=${i * (W / pts.length) + (pts.length > 7 ? 2 : 8)} y=${Y(v)} width=${W / pts.length - (pts.length > 7 ? 4 : 16)} height=${H - Y(v)} rx="5" fill=${color} opacity=${i === pts.length - 1 ? 1 : 0.55} />`) : html`<path d=${d + ` L${W} ${H} L0 ${H} Z`} fill=${color} opacity=".12" /><path d=${d} fill="none" stroke=${color} strokeWidth="2.2" strokeLinejoin="round" /><circle cx=${X(pts.length - 1)} cy=${Y(pts[pts.length - 1]!)} r="4" fill=${color} />`}
      ${labels.map((l, i, a) => html`<text key=${i} x=${style === 'bars' ? i * (W / a.length) + W / a.length / 2 : (i / (a.length - 1)) * (W - 24) + 12} y=${H + 13} textAnchor="middle" className="lc-ax">${l}</text>`)}
    </svg>
  </div>`;
}
