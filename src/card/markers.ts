/** Marker layout in screen space. Pure and deterministic, so the same plan and
 * zoom always produce the same groups (no flicker while panning). */
import type { SymbolSpec } from '../model/symbol-spec.js';
import { t } from '../i18n/index.js';
import { lineIcon, symbolIconHtml } from '../ui/line-icons.js';

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
/** The renderer consumes presentation semantics only; it knows no device kinds. */
const SAFE_CSS = /^(conic-gradient|repeating-conic-gradient)\([#0-9a-zA-Z%., ]+\)$/;
const HEX = /^#[0-9a-fA-F]{3,8}$/;

/** 0.15 (mockup v18): ring › white body with the line icon or a number › light › badge › text. */
export function renderSymbol(spec: SymbolSpec): string {
  const look = spec.look;
  const word = (tag: { text: string; key?: boolean }) => (tag.key ? t(tag.text) : tag.text);
  const icon = symbolIconHtml(spec.body.icon, look.small ? 11 : 17);
  const badge = spec.badge
    ? `<i class="symbol-badge" data-level="${spec.badge.level}"${spec.badge.color && HEX.test(spec.badge.color) ? ` style="background:${spec.badge.color}"` : ''}>${spec.badge.count}</i>`
    : '';
  const led = look.led
    ? `<i class="uled" style="background:${HEX.test(look.led.color) ? look.led.color : '#9AA59F'}">${escape(look.led.text ?? '')}</i>`
    : '';
  // The orange dot of «not linked yet»: whether it shows is the card's call (Appearance).
  const link = spec.link ? `<i class="symbol-link" data-link="${spec.link}" aria-hidden="true"></i>` : '';
  if (look.small) return `<span class="symbol-body">${icon}</span>${led}${badge}${link}`;
  const ring = look.ring && SAFE_CSS.test(look.ring) ? ` style="background:${look.ring}"` : '';
  const border =
    look.border && HEX.test(look.border)
      ? ` data-border style="--fx-border:${look.border}${ring ? `;background:${look.ring}` : ''}"`
      : '';
  const inner = look.inner ? `<b class="cnum${look.inner.warm ? ' warm' : ''}">${escape(look.inner.text)}</b>` : icon;
  const fill = look.fill !== null ? `<i class="cfill" style="height:${Math.round(look.fill)}%"></i>` : '';
  const dock = look.dock ? `<i class="cdock" aria-hidden="true">${lineIcon('home', 10, 2.2)}</i>` : '';
  const bubble = look.badge
    ? `<i class="fbadge" style="background:${HEX.test(look.badge.color) ? look.badge.color : '#1F2A24'}">${escape(look.badge.text)}</i>`
    : '';
  const tag = look.tag ? `<span class="utag${look.tag.side ? ' side' : ''}">${escape(word(look.tag))}</span>` : '';
  return `<span class="usym-ring"${border || ring}><span class="symbol-body">${inner}${fill}</span></span>${led}${bubble}${badge}${dock}${link}${tag}`;
}

export interface ScreenPoint {
  id: string;
  x: number;
  y: number;
}
export interface MarkerGroup {
  ids: string[];
  x: number;
  y: number;
}

/**
 * Greedy proximity clustering: points are visited in input order and join the
 * first group whose centre is closer than `distance`; the centre is the running
 * mean. A spatial hash keeps it near-linear for the sizes a home plan has.
 */
export function clusterPoints(points: ScreenPoint[], distance: number): MarkerGroup[] {
  if (!(distance > 0)) return points.map(point => ({ ids: [point.id], x: point.x, y: point.y }));
  const groups: (MarkerGroup & { sx: number; sy: number })[] = [];
  const grid = new Map<string, number[]>();
  const cell = (x: number, y: number) => `${Math.floor(x / distance)}:${Math.floor(y / distance)}`;
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const cx = Math.floor(point.x / distance),
      cy = Math.floor(point.y / distance);
    let best = -1,
      bestDistance = distance;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const index of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const group = groups[index];
          const d = Math.hypot(group.x - point.x, group.y - point.y);
          if (d < bestDistance) {
            best = index;
            bestDistance = d;
          }
        }
    if (best < 0) {
      groups.push({ ids: [point.id], x: point.x, y: point.y, sx: point.x, sy: point.y });
      const key = cell(point.x, point.y);
      grid.set(key, [...(grid.get(key) ?? []), groups.length - 1]);
    } else {
      const group = groups[best];
      const before = cell(group.x, group.y);
      group.ids.push(point.id);
      group.sx += point.x;
      group.sy += point.y;
      group.x = group.sx / group.ids.length;
      group.y = group.sy / group.ids.length;
      const after = cell(group.x, group.y);
      if (after !== before) {
        grid.set(
          before,
          (grid.get(before) ?? []).filter(index => index !== best),
        );
        grid.set(after, [...(grid.get(after) ?? []), best]);
      }
    }
  }
  // A group's centre moves as it grows and can end up on top of a neighbour:
  // merge any two groups still closer than the distance until none are.
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < groups.length && !merged; i++)
      for (let j = i + 1; j < groups.length && !merged; j++) {
        const a = groups[i],
          b = groups[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) >= distance) continue;
        a.ids.push(...b.ids);
        a.sx += b.sx;
        a.sy += b.sy;
        a.x = a.sx / a.ids.length;
        a.y = a.sy / a.ids.length;
        groups.splice(j, 1);
        merged = true;
      }
  }
  return groups.map(({ ids, x, y }) => ({ ids, x, y }));
}

/** Bounds (in plan coordinates) that frame a set of normalized positions. A
 * minimum size keeps devices at the same spot from producing an infinite zoom. */
export function boundsOf(
  positions: { x: number; y: number }[],
  box: { x: number; y: number; width: number; height: number },
  minimum: number,
): { x: number; y: number; width: number; height: number } {
  const xs = positions.map(p => box.x + p.x * box.width),
    ys = positions.map(p => box.y + p.y * box.height);
  let x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  if (width < minimum) {
    x -= (minimum - width) / 2;
    width = minimum;
  }
  if (height < minimum) {
    y -= (minimum - height) / 2;
    height = minimum;
  }
  return { x, y, width, height };
}

/** Ease-out interpolation between two cameras, for framing animations. */
export function interpolateCamera(
  from: { x: number; y: number; scale: number },
  to: { x: number; y: number; scale: number },
  progress: number,
) {
  const p = 1 - Math.pow(1 - Math.min(1, Math.max(0, progress)), 3);
  return {
    x: from.x + (to.x - from.x) * p,
    y: from.y + (to.y - from.y) * p,
    scale: from.scale + (to.scale - from.scale) * p,
  };
}
