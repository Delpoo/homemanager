/**
 * One coordinate system for the four screens that show the plan (docs/app-schema.md, «One coordinate
 * system»; docs/hm-ui-model.md, «Coordinates»). What is on the plan is stored in shares of the plan (x 0…1
 * left to right, y 0…1 top to bottom, at rotation 0); `plan.size` gives the plan pixels; a view of the plan
 * draws plan pixels at a scale with an offset. Pure functions, no DOM.
 */
import type { Background, Geom, HomeDocument, ImageRef } from './schema.js';

export interface Size {
  w: number;
  h: number;
}
export interface Share {
  x: number;
  y: number;
}
export interface Px {
  x: number;
  y: number;
}
/** A view of the plan: a plan pixel `p` is drawn at `p × scale + (tx, ty)` pixels of the view's box. */
export interface View {
  size: Size;
  scale: number;
  tx: number;
  ty: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A share rounded to 5 decimals, half up, as normalizeHome stores it. */
export const roundShare = (v: number): number => Math.round(v * 1e5) / 1e5;

/** A share kept inside the plan (0…1). */
export const clampShare = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Shares → plan pixels. */
export const toPlanPx = (pt: Share, size: Size): Px => ({ x: pt.x * size.w, y: pt.y * size.h });

/** Plan pixels → shares (the mockup's pixel positions, `KINDS[k].at`, `ROOMS3`, become shares this way). */
export const fromPlanPx = (px: Px, size: Size): Share => ({ x: px.x / size.w, y: px.y / size.h });

/** Zoom is a factor of the whole-house view (Uso's `zk`, 0.6–3). */
export const ZOOM = { min: 0.6, max: 3 } as const;
export const clampZoom = (k: number): number => Math.max(ZOOM.min, Math.min(ZOOM.max, Number(k.toFixed(3))));

/** The scale that shows the whole plan inside `box` (contain). */
export const containScale = (size: Size, box: Size): number => Math.min(box.w / size.w, box.h / size.h);

/** A view at `scale` (view pixels per plan pixel) with the share `center` at the middle of `box`. */
export function makeView(size: Size, box: Size, scale: number, center: Share = { x: 0.5, y: 0.5 }): View {
  return {
    size,
    scale,
    tx: box.w / 2 - center.x * size.w * scale,
    ty: box.h / 2 - center.y * size.h * scale,
  };
}

/**
 * The whole house at zoom `k`, zoomed about the middle of the box. `base` is the scale at zoom 1: the contain
 * scale by default; 1 draws one plan pixel per view pixel, as the mockup's Uso (its `S0`, `TX`, `TY`), which
 * makes `makeView(size, box, k, boxCentre)` the same transform.
 */
export function wholeView(size: Size, box: Size, k = 1, base: number = containScale(size, box)): View {
  return makeView(size, box, base * k);
}

/** The bounding box of a zone in shares, or null for a space without one. */
export function zoneBox(zone: Geom | null): Box | null {
  if (!zone || !zone.length || !zone[0]?.length) return null;
  const outer = zone[0];
  const xs = outer.map(p => p[0]),
    ys = outer.map(p => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * A space seen up close (Uso's room zoom): the zone's box fills the view with `margin` plan pixels
 * around it, at most `max` times, times `k`.
 */
export function focusView(size: Size, box: Size, zone: Box, k = 1, margin = 140, max = 2.4): View {
  const zw = zone.w * size.w,
    zh = zone.h * size.h;
  const scale = Math.min(box.w / (zw + margin), box.h / (zh + margin), max) * k;
  return makeView(size, box, scale, { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 });
}

/** Shares → pixels of the view. */
export const toView = (pt: Share, v: View): Px => ({
  x: pt.x * v.size.w * v.scale + v.tx,
  y: pt.y * v.size.h * v.scale + v.ty,
});

/** Pixels of the view → shares (where a pointer is on the plan). */
export const fromView = (px: Px, v: View): Share => ({
  x: (px.x - v.tx) / (v.scale * v.size.w),
  y: (px.y - v.ty) / (v.scale * v.size.h),
});

/** The CSS transform of the plan layer, written as the mockup's Uso writes it (`tf`). */
export const viewTransform = (v: View): string =>
  `translate(${v.tx.toFixed(1)}px, ${v.ty.toFixed(1)}px) scale(${v.scale.toFixed(3)})`;

/** The grid of Ajustes in shares (fine 0.5 %, normal 1 %, coarse 2.5 %): only where a symbol is dropped. */
export const GRID = { none: 0, fine: 0.005, normal: 0.01, coarse: 0.025 } as const;
export const snapShare = (v: number, grid: keyof typeof GRID): number =>
  GRID[grid] ? roundShare(Math.round(v / GRID[grid]) * GRID[grid]) : roundShare(v);

/** Where a symbol sits on the plan, rounded and kept inside. */
export const placeShare = (pt: Share, grid: keyof typeof GRID = 'none'): Share => ({
  x: clampShare(snapShare(pt.x, grid)),
  y: clampShare(snapShare(pt.y, grid)),
});

/**
 * Where a background image is drawn over the plan, in plan pixels: the image fitted inside the plan keeping its
 * shape, then `fit.scale` % about its centre, moved by `fit.x`, `fit.y` shares of the plan and turned by
 * `fit.rotate` degrees about its centre. The image does not move what is on the plan.
 */
export function backgroundRect(
  bg: Background,
  size: Size,
  dark = false,
): { cx: number; cy: number; w: number; h: number; rotate: number } {
  const img = (dark ? bg.dark || bg.light : bg.light || bg.dark) || { w: size.w, h: size.h };
  const k = Math.min(size.w / img.w, size.h / img.h) * (bg.fit.scale / 100);
  return {
    cx: size.w / 2 + bg.fit.x * size.w,
    cy: size.h / 2 + bg.fit.y * size.h,
    w: img.w * k,
    h: img.h * k,
    rotate: bg.fit.rotate,
  };
}

/**
 * The CSS transform of a background drawn in a box of `box` pixels, as Ajustes › Fondo writes it
 * (`translate(x px, y px) scale(k / 100) rotate(r deg)`, `AjFondo19`): the mockup's preview pixels are
 * `fit.x × box.w`.
 */
export const backgroundTransform = (fit: Background['fit'], box: Size): string =>
  `translate(${Math.round(fit.x * box.w)}px, ${Math.round(fit.y * box.h)}px) scale(${fit.scale / 100}) rotate(${fit.rotate}deg)`;

/** Preview pixels of Ajustes › Fondo → the shares a background's `fit` keeps (the mockup's `fit.x`, `fit.y`). */
export const fitFromPreview = (px: Px, box: Size): Share => ({
  x: roundShare(px.x / box.w),
  y: roundShare(px.y / box.h),
});

/** The background in use and the image to draw for the theme, with its address and its place on the plan. */
export interface BackgroundInUse {
  background: Background;
  /** The theme's image: the dark one in a dark theme if there is one, else the light one (and the other way). */
  image: ImageRef | null;
  /** The image's address from the world's `images` (by sha256), or '' while it has none. */
  url: string;
  /** Where the image sits over the plan, in plan pixels (`backgroundRect`). */
  rect: ReturnType<typeof backgroundRect>;
}

/**
 * The background marked in use (`plan.active`) as a screen draws it: null when the home has none. `images` maps
 * each image's sha256 to its address (`env.world.images`, D2).
 */
export function backgroundInUse(
  home: HomeDocument,
  images: Readonly<Record<string, string>>,
  dark = false,
): BackgroundInUse | null {
  const background = home.plan.backgrounds.find(b => b.id === home.plan.active);
  if (!background) return null;
  const image = (dark ? background.dark || background.light : background.light || background.dark) || null;
  const url = image ? images[image.sha256] || '' : '';
  return { background, image, url, rect: backgroundRect(background, home.plan.size, dark) };
}
