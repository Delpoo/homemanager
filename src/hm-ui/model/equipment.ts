/**
 * The one list of equipment (docs/hm-ui-model.md, «Equipment»): the emitters and receivers of IR and RF and
 * the microphones that hear a remote's beep. It replaces the mockup's three lists (`EMIT19`, `MICS20` and
 * `MICS`, the same microphones twice). It comes with the world (`ha.equipment`) until its real source, stage 5.
 */
import type { HomeDocument, Space } from './schema.js';

export type Signal = 'IR' | 'RF';

export interface Equipment {
  /** The server's id of the equipment (`^[a-z0-9][a-z0-9_-]{0,63}$`). */
  id: string;
  /** `emitter` sends (`tx`) and/or learns (`rx`) IR or RF; a receiver alone has `tx: []`. `mic` hears the beep. */
  kind: 'emitter' | 'mic';
  /** As HA names the device: one text, not one per language. */
  name: string;
  /** Maker and kind, as shown under the name (`ESPHome · IR + RF`). */
  model: string;
  /** The HA area it is in, or ''. The interface shows the space of the home with that area. */
  area: string;
  tx: Signal[];
  rx: Signal[];
  /** Online (an emitter) or listening (a microphone). */
  on: boolean;
}

/** What a list falls back to when it has nothing (the mockup's `em19(…)` fell back to its first emitter). */
export const NO_EQUIPMENT: Readonly<Equipment> = Object.freeze({
  id: '',
  kind: 'emitter',
  name: '—',
  model: '',
  area: '',
  tx: [],
  rx: [],
  on: false,
});

export const emitters = (list: readonly Equipment[]): Equipment[] => list.filter(e => e.kind === 'emitter');
export const microphones = (list: readonly Equipment[]): Equipment[] => list.filter(e => e.kind === 'mic');

/** Emitters that send (`tx`) or learn (`rx`) a signal (`IR`, `RF`), as the mockup's emitter pickers filter `EMIT19`. */
export const emittersFor = (list: readonly Equipment[], mode: 'tx' | 'rx', signal: Signal): Equipment[] =>
  emitters(list).filter(e => e[mode].includes(signal));

/** One equipment by id; else the first of its kind; else NO_EQUIPMENT (never undefined). */
export function equipmentById(list: readonly Equipment[], id: string, kind: Equipment['kind'] = 'emitter'): Equipment {
  return list.find(e => e.id === id) || list.find(e => e.kind === kind) || { ...NO_EQUIPMENT, kind };
}

/** The space of the home whose HA area holds the equipment (the first in the home's order), or null. */
export function equipmentSpace(home: HomeDocument, e: Equipment): Space | null {
  return (e.area && home.spaces.find(s => s.area === e.area)) || null;
}

/** «2 / 3 online · 1 microphone»: how many emitters are online, of how many, and the microphones. */
export function equipmentSummary(list: readonly Equipment[]): { online: number; emitters: number; mics: number } {
  const em = emitters(list);
  return { online: em.filter(e => e.on).length, emitters: em.length, mics: microphones(list).length };
}

/** The signals an emitter handles, sending or learning, as Equipos lists them (`IR + RF`). */
export const signalsOf = (e: Equipment): Signal[] => [...new Set([...e.tx, ...e.rx])];

const SERVER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SIGNALS = ['IR', 'RF'];

/** Problems of a list of equipment (the world's `ha.equipment`), as `path: what`; empty when it is fine. */
export function checkEquipment(list: unknown): string[] {
  if (!Array.isArray(list)) return ['equipment: not a list'];
  const out: string[] = [];
  const seen = new Set<string>();
  list.forEach((e, i) => {
    const at = `equipment[${i}]`;
    if (typeof e !== 'object' || e === null) return void out.push(`${at}: not an object`);
    const o = e as Record<string, unknown>;
    const keys = ['id', 'kind', 'name', 'model', 'area', 'tx', 'rx', 'on'];
    for (const k of Object.keys(o)) if (!keys.includes(k)) out.push(`${at}.${k}: unknown`);
    for (const k of keys) if (!(k in o)) out.push(`${at}.${k}: required`);
    if (typeof o.id !== 'string' || !SERVER_ID.test(o.id)) out.push(`${at}.id: pattern`);
    else if (seen.has(o.id)) out.push(`${at}.id: duplicate`);
    else seen.add(o.id);
    if (o.kind !== 'emitter' && o.kind !== 'mic') out.push(`${at}.kind: enum`);
    if (typeof o.name !== 'string' || !o.name.trim()) out.push(`${at}.name: length`);
    if (typeof o.model !== 'string') out.push(`${at}.model: type`);
    if (typeof o.area !== 'string' || (o.area !== '' && !/^[a-z0-9_]{1,64}$/.test(o.area)))
      out.push(`${at}.area: pattern`);
    for (const k of ['tx', 'rx'] as const) {
      const v = o[k];
      if (!Array.isArray(v) || v.some(s => !SIGNALS.includes(s as string)) || new Set(v).size !== v.length)
        out.push(`${at}.${k}: enum`);
      else if (o.kind === 'mic' && v.length) out.push(`${at}.${k}: rule`);
    }
    if (typeof o.on !== 'boolean') out.push(`${at}.on: type`);
  });
  return out;
}
