import type { AlertRuleConfig } from '../model/types.js';
export type { AlertRuleConfig } from '../model/types.js';

/** Shared types mirror schemas/*.schema.json. No credentials or live values
 * belong in Configuration; callers sanitize inline SVG before persistence/render.
 */
/** Instance-defined space ID (kebab-case). Since V2 there is no fixed vocabulary. */
export type RoomId = string;
export type DeviceKind =
  | 'light'
  | 'fan'
  | 'curtain'
  | 'ac'
  | 'sensor'
  | 'switch'
  | 'robot'
  | 'purifier'
  | 'plant'
  | 'infra'
  | 'energy'
  | 'media'
  | 'lock'
  | 'camera'
  | 'appliance'
  | 'other';
export interface Room {
  id: RoomId;
  label: string;
  /** Optional MDI icon for space navigation; absent keeps the suggested icon. */
  icon?: string;
  /** D22: the space's own rectangle, normalized to the plan. Absent: its SVG zone. */
  shape?: RoomShape;
  /** A zone of merged rectangles (2 to 12); `shape` is then the box around them. */
  rects?: RoomShape[];
  /** 0.13: its own outline with straight sides (outer ring, then holes), shares of the
   * plan; `shape` is then the box around it. Replaces `rects`. */
  outline?: [number, number][][];
  /** The Home Assistant area this space stands for. */
  areaId?: string;
  /** `svg`: copied from a zone and kept in step with it; `app`: edited here, never overwritten. */
  shapeSource?: 'svg' | 'app';
  /** Room view framing: how much around the space shows (normal when absent). */
  frame?: 'tight' | 'normal' | 'wide';
  /** Room view: `skip` passes through this space; `hidden` lists destinations without an arrow from here. */
  nav?: { skip?: boolean; hidden?: RoomId[] };
}
export interface RoomShape {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Confidence = 'confirmed' | 'estimated' | 'sent' | 'unknown' | 'error';
export interface Position {
  x: number;
  y: number;
}
export interface DeviceState {
  value: string;
  confidence: Confidence;
}
export interface QuickAction {
  id: string;
  label: string;
  actionId: string;
}
/** Named by how it is operated, never by what it controls (see CONTROL_STEPS). */
export type ControlType = 'button' | 'cycle' | 'slider' | 'updown' | 'select';
export interface ControlStep {
  actionId: string;
  label?: string;
  /** Shown on the symbol once this step of a cycle was sent. */
  icon?: string;
}
export interface DeviceControl {
  id: string;
  type: ControlType;
  label: string;
  steps: ControlStep[];
  /** Slider without steps: the entity whose own value it adjusts (else the device's). */
  entityId?: string;
  orientation?: 'vertical' | 'horizontal';
}
export type SymbolSize = 's' | 'm' | 'l';
export type SymbolArchetype = 'actuator' | 'equipment' | 'sensor' | 'meter' | 'remote' | 'infrastructure';
export type SymbolShow = 'icon' | 'value' | 'both';
export type DeviceCategory =
  | 'switch'
  | 'equipment'
  | 'remote'
  | 'meter'
  | 'plant'
  | 'alert'
  | 'presence'
  | 'infrastructure';
export interface Device {
  id: string;
  roomId: RoomId | null;
  kind: DeviceKind;
  position: Position;
  mobility: 'fixed' | 'editable' | 'portable';
  display: {
    label: string;
    icon: string;
    /** Symbol size on the plan; m when absent (V2, optional). */
    size?: SymbolSize;
    /** Optional presentation override. Inferred from kind and entity when absent. */
    archetype?: SymbolArchetype;
    /** Optional body content. Meters default to value; all other archetypes to icon. */
    show?: SymbolShow;
    category?: DeviceCategory;
    modules?: import('../model/modules.js').ModuleId[];
    layer?: import('../model/types.js').SymbolLayer;
    /** Up to four reading conditions. No runtime observation is persisted here. */
    alerts?: AlertRuleConfig[];
    /** Presence is highlighted only when explicitly enabled. */
    highlight?: boolean;
    color?: string;
    disabledBaseRules?: ('safety' | 'battery' | 'unavailable')[];
    /** Up to 3 controls drawn next to the symbol (V2, optional). */
    pinned?: string[];
    /** 0.13: pieces of its control drawn next to the symbol. */
    attached?: import('../model/control-layout.js').AttachedPiece[];
  };
  bindings: {
    entityId: string | null;
    /** Optional HA registry device; absent preserves a 0.7 entity-only binding. */
    deviceId?: string;
    /** Up to three additional entities of that registry device. */
    readings?: string[];
    primaryAction: string | null;
    advancedPopupId: string | null;
    /** @deprecated 0.5 hold menu; read as button controls, replaced on edit. */
    quickActions?: QuickAction[];
    /** RF remote drawn in the device panel (V2, optional). */
    remoteId?: string | null;
    /** The device's controls, shown in its panel (V2, optional). */
    controls?: DeviceControl[];
    layout?: import('../model/control-layout.js').ControlPiece[];
    /** Control a tap runs; null opens the panel; absent keeps primaryAction (V2, optional). */
    tap?: import('../model/gestures.js').GestureBinding;
    hold?: import('../model/gestures.js').GestureBinding;
  };
  state: DeviceState;
}
export interface Catalog {
  schemaVersion: 2;
  devices: Device[];
}
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export interface ActionDefinition {
  domain: 'light' | 'fan' | 'cover' | 'climate' | 'switch' | 'button' | 'script';
  service: string;
  target: { entity_id: string | string[] };
  data?: { [key: string]: JsonValue };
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
  /** 0.13: HomeManager automations (in HA) with a button in Now. */
  pinnedAutomations?: { id: string; icon: string }[];
  /** 0.13: the real width of the plan in metres (measures and m²). */
  planWidthMetres?: number;
  /** 0.16 (mockup v23): Now and each device's screen, made of blocks. */
  boards?: import('../maqueta/panels-model.js').Boards;
  schemaVersion: 2;
  rooms: Room[];
  catalog: Catalog;
  architecture: { format: 'svg'; content: string };
  actions: Record<string, ActionDefinition>;
  panels: Record<string, NativePanel>;
  stateSources: Record<string, StateSource>;
  commandTtlSeconds?: number;
  rules?: import('../model/visual-rules.js').VisualRule[];
}
export interface RuntimeCommand {
  id: string;
  actionId: string;
  issuedAt: string;
  expiresAt: string;
  baselineLastUpdated: string | null;
  status: 'sent' | 'error';
}
export interface RuntimeDeviceState extends DeviceState {
  observedAt: string | null;
  sourceEntityId: string | null;
  command: RuntimeCommand | null;
}
export interface RuntimeState {
  schemaVersion: 1;
  states: Record<string, RuntimeDeviceState>;
}
export interface HassEntity {
  state: string;
  attributes?: Record<string, unknown>;
  last_updated?: string;
  last_changed?: string;
}
export interface HassConnection {
  addEventListener?(name: string, callback: (...args: unknown[]) => void): void;
  removeEventListener?(name: string, callback: (...args: unknown[]) => void): void;
}
export interface Hass {
  states: Record<string, HassEntity>;
  services?: Record<string, Record<string, unknown>>;
  connected?: boolean;
  connection?: HassConnection;
  user?: { id?: string; is_admin?: boolean; is_owner?: boolean };
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
  callWS?<T = unknown>(message: Record<string, unknown>): Promise<T>;
}
export type HomeAssistantLike = Hass;
export interface ScriptField {
  type: 'string' | 'number' | 'integer' | 'boolean';
  required?: boolean;
  enum?: (string | number | boolean)[];
  minimum?: number;
  maximum?: number;
}
export interface ScriptSignature {
  verified: true;
  fields: Record<string, ScriptField>;
}
export type ScriptSignatures = Record<string, ScriptSignature>;
export interface Availability {
  available: boolean;
  reason?: string;
}
export type ActionResult = { ok: true; status: 'sent' } | { ok: false; reason: string };
export interface AdapterOptions {
  configuration: Configuration;
  verifiedFeedbackEntities?: Iterable<string>;
  scriptSignatures?: ScriptSignatures;
  now?: () => number;
}
