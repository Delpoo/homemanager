/** 0.15 (mockup v18): the Animations module of a symbol. A short effect when the device turns on,
 * a soft one while it is on, a pulse when a number changes, its colour and speed. Each kind starts
 * with the mockup's choice; Settings › Appearance can still turn every animation off. */
import { lookKind, type LookKind } from './symbol-look.js';
import type { ModelDevice, ModelHass } from './types.js';

export type AnimOn = 'none' | 'flash' | 'ripple' | 'soft' | 'pop';
export type AnimWhile = 'none' | 'glow' | 'breathe' | 'spin' | 'waves' | 'blink';
export interface SymbolAnim {
  on?: AnimOn;
  while?: AnimWhile;
  /** The effect's colour; empty uses the device's own. */
  color?: string;
  change?: 'pulse' | 'none';
  speed?: 's' | 'n' | 'f';
}
/** [value, Spanish name, mockup icon]. */
export const ANIM_ON: [AnimOn, string, string][] = [
  ['none', 'Nada', 'nothing'],
  ['flash', 'Destello', 'flash'],
  ['ripple', 'Onda', 'target'],
  ['soft', 'Se enciende suave', 'sun'],
  ['pop', 'Rebote', 'sync'],
];
export const ANIM_WHILE: [AnimWhile, string, string][] = [
  ['none', 'Nada', 'nothing'],
  ['glow', 'Resplandor', 'sun'],
  ['breathe', 'Respira', 'halo'],
  ['spin', 'Gira el ícono', 'fan'],
  ['waves', 'Ondas', 'wind'],
  ['blink', 'Parpadea', 'eye'],
];
const DEFAULTS: Partial<Record<LookKind, Required<Pick<SymbolAnim, 'on' | 'while'>>>> = {
  ac: { on: 'ripple', while: 'waves' },
  tv: { on: 'soft', while: 'glow' },
  light: { on: 'flash', while: 'glow' },
  fan: { on: 'pop', while: 'spin' },
  purifier: { on: 'pop', while: 'spin' },
  robot: { on: 'pop', while: 'breathe' },
  cover: { on: 'soft', while: 'none' },
  switch: { on: 'soft', while: 'none' },
};
/** Kinds that turn on and off, so the module makes sense for them. */
export function animates(device: ModelDevice, hass?: ModelHass): boolean {
  return lookKind(device, hass) in DEFAULTS;
}
/** The symbol's animation: what it chose, over its kind's start. */
export function animOf(device: ModelDevice, hass?: ModelHass): Required<SymbolAnim> {
  const own = (device.display as { anim?: SymbolAnim }).anim ?? {};
  const start = DEFAULTS[lookKind(device, hass)] ?? { on: 'none', while: 'none' };
  return {
    on: own.on ?? start.on,
    while: own.while ?? start.while,
    color: own.color ?? '',
    change: own.change ?? 'pulse',
    speed: own.speed ?? 'n',
  };
}
