/**
 * The one list of equipment (docs/hm-ui-model.md, «Equipment») from its three sources: the ESPHome nodes with
 * HomeManager's RF package (`rf/devices`), the infrared emitters and receivers (`remotes/ir/devices`) and the
 * sensors that measure sound. A node that does both RF and IR is one row.
 */
import type { Equipment, HaState, Signal } from '../model/model.js';
import { symbolIdFor } from '../model/ids.js';
import { AdapterError } from './connection.js';
import { rows, type Device, type RegistryEntry } from './answers.js';

export interface RfNode {
  id: string;
  name: string;
  device_id: string | null;
  online: boolean;
  /** It sends RF. */
  has_package: boolean;
  /** It learns RF. */
  can_capture: boolean;
}
export function toRf(answer: unknown): RfNode[] {
  return rows((answer as { devices?: unknown } | null)?.devices, 'rf devices') as unknown as RfNode[];
}

export interface IrTarget {
  /** `esphome:<32 hex>`. */
  id: string;
  name: string;
  device: string | null;
  device_name: string;
  /** `false` for a disconnected node; missing otherwise. */
  online?: boolean;
}
export interface IrTargets {
  receivers: IrTarget[];
  emitters: IrTarget[];
}
export function toIr(answer: unknown): IrTargets {
  if (typeof answer !== 'object' || answer === null)
    throw new AdapterError('invalid_answer', 'ir devices: not an object');
  const { receivers, emitters } = answer as Record<string, unknown>;
  return {
    receivers: rows(receivers, 'ir receivers') as unknown as IrTarget[],
    emitters: rows(emitters, 'ir emitters') as unknown as IrTarget[],
  };
}

const SOUND_UNITS = ['dB', 'dBA', 'dBFS'];
const NO_READING = ['unavailable', 'unknown', ''];

/**
 * The name and state of a sensor that hears a remote's beep, or null for any other entity. The rule is the
 * server's (`send_settings.py` `_check_sensor`), leaving out signal strengths, which are in dB too.
 */
export function microphoneOf(entity: string, state: HaState | undefined): { name: string; on: boolean } | null {
  if (!state || !entity.startsWith('sensor.')) return null;
  const { device_class: kind, unit_of_measurement: unit, friendly_name: name } = state.attributes;
  if (kind === 'signal_strength') return null;
  if (kind !== 'sound_pressure' && !SOUND_UNITS.includes(unit as string) && !entity.endsWith('sound_level'))
    return null;
  return { name: typeof name === 'string' && name.trim() ? name : entity, on: !NO_READING.includes(state.state) };
}

export interface EquipmentSources {
  rf: RfNode[];
  ir: IrTargets;
  devices: Record<string, Device>;
  registry: Record<string, RegistryEntry>;
  states: Record<string, HaState>;
}

interface Board {
  id: string;
  name: string;
  device: string;
  on: boolean;
  tx: Set<Signal>;
  rx: Set<Signal>;
}

/** `IR + RF`, or `RF receiver` for one that only learns, as the mockup's list says it. */
const signals = (b: Board): string => {
  const order = (['IR', 'RF'] as const).filter(s => b.tx.has(s) || b.rx.has(s)).join(' + ');
  return b.tx.size ? order : `${order} receiver`;
};

export function toEquipment({ rf, ir, devices, registry, states }: EquipmentSources): Equipment[] {
  // Every ESPHome node, by Home Assistant device: `rf/devices` lists the ones without RF too.
  const boards = new Map<string, Board>();
  for (const n of rf) {
    const board: Board = {
      id: n.id,
      name: n.name,
      device: n.device_id || '',
      on: n.online,
      tx: new Set(),
      rx: new Set(),
    };
    if (n.has_package) board.tx.add('RF');
    if (n.can_capture) board.rx.add('RF');
    boards.set(board.device || n.id, board);
  }
  const boardOf = (t: IrTarget): Board => {
    const device = t.device || '';
    const key = [device, devices[device]?.via || ''].find(d => d && boards.has(d)) ?? (device || t.device_name);
    let board = boards.get(key);
    if (!board) {
      const id = t.id.replace(/^esphome:/, '');
      board = { id, name: t.device_name || t.name, device, on: false, tx: new Set(), rx: new Set() };
      boards.set(key, board);
    }
    // `rf/devices` says whether its node is online; a node only the IR list knows is as its targets are.
    if (!rf.some(n => n.id === board.id)) board.on ||= t.online !== false;
    return board;
  };
  for (const t of ir.emitters) boardOf(t).tx.add('IR');
  for (const t of ir.receivers) boardOf(t).rx.add('IR');

  const out: Equipment[] = [];
  const idFor = (id: string) =>
    symbolIdFor(
      `x.${id}`,
      '',
      out.map(e => e.id),
    );
  const order = (list: Set<Signal>) => (['IR', 'RF'] as const).filter(s => list.has(s));
  for (const b of boards.values())
    if (b.tx.size || b.rx.size)
      out.push({
        id: idFor(b.id),
        kind: 'emitter',
        name: b.name || b.id,
        model: `ESPHome · ${signals(b)}`,
        area: devices[b.device]?.area || '',
        tx: order(b.tx),
        rx: order(b.rx),
        on: b.on,
      });
  for (const entity of Object.keys(states).sort()) {
    const mic = microphoneOf(entity, states[entity]);
    if (!mic) continue;
    const entry = registry[entity];
    const maker =
      entry?.platform === 'esphome'
        ? 'ESPHome'
        : devices[entry?.device_id || '']?.manufacturer || entry?.platform || 'Home Assistant';
    out.push({
      id: idFor(entity.slice('sensor.'.length)),
      kind: 'mic',
      name: mic.name,
      model: `${maker} · sound level`,
      area: entry?.area_id || '',
      tx: [],
      rx: [],
      on: mic.on,
    });
  }
  return out;
}
