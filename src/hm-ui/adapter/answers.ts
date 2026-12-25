/**
 * The server's answers in the shape of the interface's world (docs/hm-ui-model.md, «Creating the model»). Pure
 * functions: an answer that does not have the expected shape throws `invalid_answer`.
 */
import type { Assumed, HomeAlert, HomeTimer, Timers, WorldControl } from '../model/model.js';
import { validateHome, withDefaults, type HomeDocument, type ImageRef } from '../model/schema.js';
import { AdapterError } from './connection.js';

type Row = Record<string, unknown>;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function row(value: unknown, what: string): Row {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new AdapterError('invalid_answer', `${what}: not an object`);
  return value as Row;
}
export function rows(value: unknown, what: string): Row[] {
  if (!Array.isArray(value)) throw new AdapterError('invalid_answer', `${what}: not a list`);
  return value.map(item => row(item, what));
}

// —— Homes ——————————————————————————————————————————————————————————————————————————

/** A home as `app/homes` lists it (docs/app-home.md, «Summary»), with the server's names. */
export interface HomeSummary {
  home_id: string;
  name: string;
  revision: number;
  updated_at: string;
  /** How many spaces and symbols it has, and its size in bytes. */
  spaces: number;
  symbols: number;
  bytes: number;
}
export interface HomesAnswer {
  homes: HomeSummary[];
  /** The release the server runs. */
  appVersion: string;
}
export function toHomes(answer: unknown): HomesAnswer {
  const a = row(answer, 'homes');
  return { homes: rows(a.homes, 'homes') as unknown as HomeSummary[], appVersion: text(a.app_version) };
}

export interface OpenHome {
  summary: HomeSummary;
  document: HomeDocument;
}
/** The home's document with its later fields filled, or `invalid_home` when this program cannot read it. */
export function toHome(answer: unknown): OpenHome {
  const { document, ...summary } = row(answer, 'home');
  const home = withDefaults(document);
  const problems = validateHome(home);
  if (problems.length)
    throw new AdapterError(
      'invalid_home',
      problems
        .slice(0, 10)
        .map(p => `${p.path}: ${p.code}`)
        .join('; '),
    );
  return { summary: summary as unknown as HomeSummary, document: home as HomeDocument };
}

// —— Images ——————————————————————————————————————————————————————————————————————————

/** The images a home's backgrounds name, each once, those of the background in use first. */
export function imagesOf(home: HomeDocument): ImageRef[] {
  const { active, backgrounds } = home.plan;
  const out = new Map<string, ImageRef>();
  for (const bg of [...backgrounds.filter(b => b.id === active), ...backgrounds])
    for (const ref of [bg.light, bg.dark]) if (ref && !out.has(ref.sha256)) out.set(ref.sha256, ref);
  return [...out.values()];
}

const MIME: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg' };

/** The `data:` address of an image of `image/get`. */
export function toImage(answer: unknown, sha256: string): string {
  const { format, content, sha256: got } = row(answer, 'image');
  const type = MIME[text(format)];
  if (!type || !text(content) || got !== sha256) throw new AdapterError('invalid_answer', 'image: not the one asked');
  return `data:${type};base64,${text(content)}`;
}

// —— Controls ————————————————————————————————————————————————————————————————————————

/**
 * The controls list by whole id (`rf:lamp` and `ir:lamp` are two), with the schema's names for each button
 * (docs/app-schema.md, «Symbols and controls»). A button with two roles stays listed once per role.
 */
export function toControls(answer: unknown): Record<string, WorldControl> {
  const out: Record<string, WorldControl> = {};
  for (const c of rows(row(answer, 'controls').controls, 'controls')) {
    out[text(c.id)] = {
      ...(text(c.name) ? { name: text(c.name) } : {}),
      buttons: rows(c.buttons, 'buttons').map(b => ({
        id: text(b.id),
        ...(text(b.name) ? { label: text(b.name) } : {}),
        fn: text(b.fn),
        part: text(b.part),
        partKind: text(b.part_kind),
        partEntity: text(b.part_entity),
        hasSignal: b.has_signal === true,
      })),
      // The canvas is where the pieces sit, not one of them.
      pieces: rows(c.layout ?? [], 'layout')
        .filter(p => p.type !== 'canvas')
        .map(p => text(p.id)),
      // Null: the control has none of its own; missing, an older server's list, which did not say
      // (docs/hm-ui-model.md, «What the server holds of a design»).
      ...(c.design === undefined ? {} : { design: c.design as WorldControl['design'] }),
      // A save of the control sends it back as `expected_updated_at` (docs/app-home.md).
      updatedAt: text(c.updated_at) || null,
    };
  }
  return out;
}

// —— What the server works out ——————————————————————————————————————————————————————————

/** An event about a home: null when the home is gone, undefined when it is about another one and says nothing. */
const saidOf = (event: unknown, homeId: string, what: string): Row | null | undefined => {
  const e = row(event, what);
  return e.home_id !== homeId ? undefined : e.deleted === true ? null : e;
};
/** HomeManager was unloaded (alerts.py, state_source.py): nothing more comes, and what it said may no longer hold. */
export const isClosed = (event: unknown): boolean =>
  typeof event === 'object' && event !== null && (event as Row).closed === true;
const SEVERITIES = ['crit', 'warn', 'info'] as const;
const KINDS = ['rule', 'offline', 'battery', 'raised'] as const;
/** The home's active alerts, the whole list in each event (alerts.py), in the server's order. */
export function toAlerts(event: unknown, homeId: string): HomeAlert[] | null | undefined {
  const e = saidOf(event, homeId, 'alerts');
  if (!e) return e;
  return rows(e.alerts, 'alerts').map(a => {
    const severity = SEVERITIES.find(s => s === a.severity);
    const kind = KINDS.find(k => k === a.kind);
    if (!text(a.id) || !severity || !kind) throw new AdapterError('invalid_answer', 'alerts: not an alert');
    const silencedUntil = text(a.silenced_until) || null;
    return {
      id: a.id as string,
      kind,
      name: text(a.name),
      severity,
      symbol: text(a.symbol),
      since: text(a.since),
      silencedUntil,
    };
  });
}
/**
 * The state the server assumes of each symbol that only sends, from the last thing sent (state_source.py). The first
 * event has every symbol and the next ones those that changed, so each is put over what the ones before said (`was`).
 * The symbols whose state is read are left out: Home Assistant's own states say it.
 */
export function toAssumed(
  event: unknown,
  homeId: string,
  was: Readonly<Record<string, Assumed>>,
): Record<string, Assumed> | null | undefined {
  const e = saidOf(event, homeId, 'state');
  if (!e) return e;
  const out = { ...was };
  for (const [id, value] of Object.entries(row(e.symbols, 'state'))) {
    const s = value === null ? {} : row(value, 'state');
    if (s.reading_type === 'sendOnly' && (s.state === 'on' || s.state === 'off'))
      out[id] = { on: s.state === 'on', at: text(s.since) || null };
    else delete out[id];
  }
  return out;
}

const RESULTS = ['running', 'sent', 'skipped', 'failed', 'cancelled', 'late'] as const;
/** How many of those that are over are kept: the events come one by one, and are told together. */
const OVER = 32;
/**
 * The timers that run, the whole list in each event (timers.py), and what came of those that are over, one with each
 * event, put after what the ones before said (`was`). They are of every home of the server.
 */
export function toTimers(event: unknown, was: Timers | null): Timers {
  const e = row(event, 'timers');
  const running = rows(e.timers, 'timers').map((t): HomeTimer => {
    const end = Date.parse(text(t.end));
    const what = text(t.control)
      ? { control: text(t.control), button: text(t.button), home: text(t.home), symbol: text(t.symbol) }
      : { entity: text(t.entity_id), service: text(t.service) };
    if (!text(t.id) || Number.isNaN(end) || Object.values(what).some(v => !v))
      throw new AdapterError('invalid_answer', 'timers: not a timer');
    const at = { id: text(t.id), end, minutes: typeof t.minutes === 'number' ? t.minutes : 0 };
    return 'control' in what ? { ...at, ...what, when: text(t.when) } : { ...at, ...what };
  });
  const over = was?.over ?? [];
  if (e.ended === undefined) return { running, over };
  const { id, result, code } = row(e.ended, 'timers');
  const known = RESULTS.find(r => r === result);
  if (!text(id) || !known) throw new AdapterError('invalid_answer', 'timers: not how one ended');
  const said = { id: text(id), result: known, code: text(code) };
  return { running, over: [...over.filter(o => o.id !== said.id), said].slice(-OVER) };
}

// —— Home Assistant's registries ——————————————————————————————————————————————————————————

export function toAreas(answer: unknown): Record<string, { name: string }> {
  return Object.fromEntries(rows(answer, 'areas').map(a => [text(a.area_id), { name: text(a.name) }]));
}

export interface Device {
  area: string;
  manufacturer: string;
  /** The device it hangs from (an ESPHome sub-device's node), or ''. */
  via: string;
}
export function toDevices(answer: unknown): Record<string, Device> {
  return Object.fromEntries(
    rows(answer, 'devices').map(d => [
      text(d.id),
      { area: text(d.area_id), manufacturer: text(d.manufacturer), via: text(d.via_device_id) },
    ]),
  );
}

/** An entity of the registry, with Home Assistant's full names; a field it does not have is missing. */
export interface RegistryEntry extends Record<string, unknown> {
  platform: string;
  /** Its own area; `withDeviceAreas` adds its device's. */
  area_id?: string;
  device_id?: string;
  translation_key?: string;
  entity_category?: string;
  hidden?: true;
}
/** `config/entity_registry/list_for_display` shortens each field's name; disabled entities are not in it. */
export function toEntities(answer: unknown): Record<string, RegistryEntry> {
  const a = row(answer, 'entities');
  const categories = row(a.entity_categories ?? {}, 'entity categories');
  const out: Record<string, RegistryEntry> = {};
  for (const e of rows(a.entities, 'entities')) {
    const entry: RegistryEntry = { platform: text(e.pl) };
    if (text(e.ai)) entry.area_id = text(e.ai);
    if (text(e.di)) entry.device_id = text(e.di);
    if (text(e.tk)) entry.translation_key = text(e.tk);
    if (typeof e.ec === 'number') entry.entity_category = text(categories[e.ec]);
    if (e.hb === true) entry.hidden = true;
    out[text(e.ei)] = entry;
  }
  return out;
}
/** Each entity in its area, else its device's, as Home Assistant places it. */
export function withDeviceAreas(
  entities: Record<string, RegistryEntry>,
  devices: Record<string, Device>,
): Record<string, RegistryEntry> {
  const out: Record<string, RegistryEntry> = {};
  for (const [id, e] of Object.entries(entities)) {
    const area = e.area_id || (e.device_id && devices[e.device_id]?.area);
    out[id] = area ? { ...e, area_id: area } : e;
  }
  return out;
}
