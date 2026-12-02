/** Persistent V2 types. Live values never belong in Configuration.
 * Spaces are instance data (`rooms`); the public code has no room vocabulary. */
import { KINDS } from '../ha/validation.mjs';
import type {
  ControlStep,
  ControlType,
  DeviceControl,
  DeviceKind,
  Room,
  SymbolSize,
  SymbolArchetype,
  SymbolShow,
  DeviceCategory,
  AlertRuleConfig,
} from '../ha/types.ts';
export { KINDS };
export type { ControlStep, ControlType, DeviceControl, DeviceKind, Room, SymbolSize };
export type RoomId = string;
export type Confidence = 'confirmed' | 'estimated' | 'sent' | 'unknown' | 'error';
export interface QuickAction {
  id: string;
  label: string;
  actionId: string;
}
export interface Device {
  id: string;
  roomId: RoomId | null;
  kind: DeviceKind;
  position: { x: number; y: number };
  mobility: 'fixed' | 'editable' | 'portable';
  display: {
    label: string;
    icon: string;
    /** Symbol size on the plan; m when absent (V2, optional). */
    size?: SymbolSize;
    archetype?: SymbolArchetype;
    show?: SymbolShow;
    category?: DeviceCategory;
    modules?: import('../model/modules.js').ModuleId[];
    layer?: import('../model/types.js').SymbolLayer;
    alerts?: AlertRuleConfig[];
    highlight?: boolean;
    color?: string;
    disabledBaseRules?: ('safety' | 'battery' | 'unavailable')[];
    /** Plan 0.12 (#92): readings shown on the symbol, in order, and how each looks. */
    values?: import('../model/value-style.js').ValueStyle[];
    valuePlace?: 'inside' | 'beside' | 'below';
    /** 0.13: ring, border, icon colour, LED and number driven by readings. */
    indicators?: import('../model/indicator.js').Indicator[];
    /** 0.15 (F3): how an active alert looks on this symbol. */
    alertLook?: import('../editor/symbol-alerts.js').AlertLook;
    /** 0.15: the symbol's own style for its pieces on the plan; absent follows the global one. */
    style?: import('../model/control-layout.js').ControlStyle;
    /** Plan 0.12 (#93, #94): free size, size in the per-space view, background opacity (%) and shape. */
    scale?: number;
    roomScale?: number;
    opacity?: number;
    shape?: 'circle' | 'pill' | 'dot' | 'icon';
    /** #95: needs no device link (a drawing, a shortcut). */
    standalone?: true;
    /** Up to 3 controls drawn next to the symbol (V2, optional). */
    pinned?: string[];
    /** 0.13: pieces of its control drawn next to the symbol. */
    attached?: import('../model/control-layout.js').AttachedPiece[];
  };
  bindings: {
    entityId: string | null;
    deviceId?: string;
    readings?: string[];
    primaryAction: string | null;
    advancedPopupId: string | null;
    /** @deprecated 0.5 hold menu; read as button controls, replaced on edit. */
    quickActions?: QuickAction[];
    /** RF remote drawn in the device panel (V2, optional). */
    remoteId?: string | null;
    irRemoteId?: string | null;
    /** The device's controls, shown in its panel (V2, optional). */
    controls?: DeviceControl[];
    layout?: import('../model/control-layout.js').ControlPiece[];
    /** Control a tap runs; null opens the panel; absent keeps primaryAction (V2, optional). */
    tap?: import('../model/gestures.js').GestureBinding;
    hold?: import('../model/gestures.js').GestureBinding;
  };
  state: { value: string; confidence: Confidence };
}
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export interface Action {
  domain: 'light' | 'fan' | 'cover' | 'climate' | 'switch' | 'button' | 'script';
  service: string;
  target: { entity_id: string | string[] };
  data?: Record<string, JsonValue>;
}
export interface NativePanel {
  kind: 'device-controls' | 'rf-fan';
  title: string;
  controls: { id: string; label: string; actionId: string }[];
}
export interface StateSource {
  entityId: string;
  attribute: string | null;
  feedback: 'measured' | 'optimistic' | 'transmitter';
}
export interface Configuration {
  nowPanels?: import('../model/now-panel.js').NowPanels;
  planViews?: import('../model/plan-views.js').PlanView[];
  /** Plan 0.12 (#94): symbol size by view and zoom, and the view the plan opens with. */
  symbolSizes?: import('../model/symbol-scale.js').SymbolSizes;
  initialView?: import('../model/symbol-scale.js').InitialView;
  /** Plan 0.12 (#60): the automatic rules' switches and limits. */
  baseRules?: import('../model/base-rules.js').BaseRules;
  /** 0.13: HomeManager automations (they live in HA) with a button in Now. */
  pinnedAutomations?: { id: string; icon: string }[];
  /** 0.13: the real width of the plan in metres (measures and m²). */
  planWidthMetres?: number;
  /** 0.16 (mockup v23): Now and each device's screen, made of blocks. */
  boards?: import('../maqueta/panels-model.js').Boards;
  schemaVersion: 2;
  rooms: Room[];
  catalog: { schemaVersion: 2; devices: Device[] };
  architecture: { format: 'svg'; content: string };
  actions: Record<string, Action>;
  panels: Record<string, NativePanel>;
  stateSources: Record<string, StateSource>;
  commandTtlSeconds?: number;
  rules?: import('../model/visual-rules.js').VisualRule[];
}
export interface CardConfig {
  type: 'custom:homemanager-card';
  card_id: string;
  /** Inline (Lovelace) storage. Absent when home_id is used. */
  configuration: Configuration;
  /** Storage in the HomeManager integration; the card loads the home by ID. */
  home_id?: string;
  dashboard_path?: string;
  dashboard_mode?: 'storage' | 'yaml';
  title?: string;
  /** @deprecated V1 only: labels are migrated into configuration.rooms. */
  room_labels?: Record<string, string>;
}
export interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
  last_updated?: string;
  last_changed?: string;
}
export interface Hass {
  states: Record<string, HassEntity>;
  connected?: boolean;
  services?: Record<string, Record<string, { fields?: Record<string, unknown>; [key: string]: unknown }>>;
  user?: { id?: string; is_admin?: boolean };
  panels?: Record<string, { component_name?: string; config?: { mode?: string } }>;
  connection?: {
    connected?: boolean;
    subscribeMessage?(
      callback: (message: unknown) => void,
      subscription: Record<string, unknown>,
      options?: { resubscribe?: boolean; preCheck?: () => boolean },
    ): Promise<() => void>;
  };
  config?: { components?: string[] };
  /** Registries exposed by HA's frontend: used to show and match areas. */
  entities?: Record<string, import('../model/types.js').RegistryEntity>;
  devices?: Record<string, import('../model/types.js').RegistryDevice>;
  areas?: Record<string, { name?: string }>;
  language?: string;
  locale?: { language?: string };
  themes?: { darkMode?: boolean };
  formatEntityState?(entity: { state: string; attributes?: Record<string, unknown> }): string;
  callWS?<T = unknown>(message: Record<string, unknown>): Promise<T>;
  /** HA's REST helper (automation editor API). */
  callApi?<T = unknown>(method: 'GET' | 'POST' | 'DELETE', path: string, data?: unknown): Promise<T>;
  callService?(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: { entity_id: string | string[] },
  ): Promise<unknown>;
}
export interface RuntimeDeviceState {
  value: string;
  confidence: Confidence;
  observedAt: string | null;
  sourceEntityId: string | null;
  command: null | {
    id: string;
    actionId: string;
    issuedAt: string;
    expiresAt: string;
    baselineLastUpdated: string | null;
    status: 'sent' | 'error';
  };
}
export interface RuntimeState {
  schemaVersion: 1;
  states: Record<string, RuntimeDeviceState>;
}
export const SERVICES: Record<string, readonly string[]> = {
  light: ['turn_on', 'turn_off', 'toggle'],
  fan: ['turn_on', 'turn_off', 'toggle', 'set_percentage', 'set_preset_mode', 'set_direction', 'oscillate'],
  cover: ['open_cover', 'close_cover', 'stop_cover', 'set_cover_position'],
  climate: [
    'turn_on',
    'turn_off',
    'set_temperature',
    'set_hvac_mode',
    'set_fan_mode',
    'set_preset_mode',
    'set_swing_mode',
  ],
  switch: ['turn_on', 'turn_off', 'toggle'],
  button: ['press'],
  script: ['turn_on'],
  // Plan 0.12 (#96): device programs and modes as shortcuts.
  scene: ['turn_on'],
  vacuum: ['start', 'pause', 'stop', 'return_to_base', 'locate', 'clean_spot'],
  select: ['select_option'],
  input_button: ['press'],
};
export function clone<T>(value: T): T {
  return structuredClone(value);
}
export function escapeHTML(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
