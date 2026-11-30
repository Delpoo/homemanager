import type { SettingsSection } from '../editor/settings-page.js';
import { installTips } from '../ui/tips.js';
import { subscribeFailures } from '../integration/automations.js';
import { navMenuStyles } from '../shell/nav-menu.js';
import { fullscreenStyles, syncFullscreen, paintFullscreenButton } from './fullscreen.js';
import { moveGridStyles } from './move-grid.js';
import { onCardClick } from './click-dispatch.js';
import { renderPlanChoice } from './plan-views.js';
import '../panels/device-screen.js';
import type { DeviceScreenView } from '../panels/device-screen.js';
import { HomeManagerEditor, type ConfigurationStore } from '../editor/index.js';
import { getLanguage, languageFromHass, setLanguage, t } from '../i18n/index.js';
import { IntegrationConfigurationStore, integrationAvailable } from '../integration/store.js';
import { openPanel } from '../panels/native-panel.js';
import { confirmDialog } from '../ui/confirm-dialog.js';
import { ControlView } from '../ui/control-view.js';
import { fab } from '../ui/fab.js';
import { iconButton } from '../ui/icon-button.js';
import { emptyConfiguration, validateCardConfig } from './configuration.js';
import { tapControl } from './device-controls.js';
import { type Camera, type ViewBox } from './geometry.js';
import { styles } from './styles.js';
import {
  clone,
  escapeHTML as e,
  type CardConfig,
  type Configuration,
  type Hass,
  type RoomId,
  type RuntimeState,
} from './types.js';

import * as layerView from '../shell/layers.js';
import { symbolSpec } from '../model/symbol-spec.js';
import { ActivityLog } from '../model/activity.js';
import { updateShell } from '../shell/card-shell.js';
import { RuntimeFeed } from '../shell/runtime-feed.js';
import * as roomView from './room-view.js';
import * as attached from './attached.js';
import * as linkedPlan from './linked-plan.js';
import * as zoneEditor from './zone-editor.js';
import { showActivity, showAlerts } from '../shell/activity-view.js';
import { defaultLayers, planToolStyles, renderPlanNav, renderPlanTools, syncPlanTools } from '../shell/plan-tools.js';
import { animationStyles, applyAnimations } from '../ui/animations-choice.js';
import { bindTopBar, renderTopBar, type AppShellContext } from '../shell/top-bar.js';
import { layer, same, type Adapter } from './card-helpers.js';
import * as commands from './commands.js';
import * as editing from './editing.js';
import { configurationStyles, openConfiguration, closeConfiguration } from './settings-screen.js';
import { applyInitialView } from './initial-view.js';
import { applyShowLink } from '../shell/show-link.js';
import { partsMapStyles } from './parts-map.js';
import { lineIcon } from '../ui/line-icons.js';
import * as gestures from './gestures.js';
import * as planView from './plan-view.js';
import * as session from './session.js';
export class HomeManagerCard extends HTMLElement {
  activity = new ActivityLog();
  feed = new RuntimeFeed(this.activity);
  activityTimer?: ReturnType<typeof setInterval>;
  activityUnsubscribe?: () => void;
  setActivityLog(log: ActivityLog): void {
    if (this.activity === log) return;
    this.activityUnsubscribe?.();
    this.activity = log;
    this.feed = new RuntimeFeed(log);
    if (this.saved) this.feed.configure(this.saved);
    if (this.isConnected) this.activityUnsubscribe = this.activity.subscribe(() => this.updateShell());
  }
  /** Internal controller state is shared by the typed card responsibilities. */
  shellContext?: AppShellContext;
  shellUnsubscribe?: () => void;
  setShellContext(context: AppShellContext): void {
    this.shellContext = context;
    if (this.editor) this.editor.appContext = context;
    this.updateShell();
  }
  updateShell = updateShell.bind(this);
  /** 0.15: one redraw for a burst of changes, skipped when nothing the plan shows changed. */
  private liveTimer = 0;
  private liveAt = 0;
  private liveKey = '';
  private liveIds?: { draft: unknown; ids: string[] };
  private stateTokens = new WeakMap<object, number>();
  private tokenOf(value: object | undefined): number {
    if (!value) return 0;
    let token = this.stateTokens.get(value);
    if (token === undefined) this.stateTokens.set(value, (token = ++this.stateTokenCount));
    return token;
  }
  private lastAdmin?: boolean;
  private stateTokenCount = 0;
  scheduleLive(): void {
    if (this.liveTimer) return;
    const wait = Math.max(0, 300 - (performance.now() - this.liveAt));
    this.liveTimer = window.setTimeout(() => {
      this.liveTimer = 0;
      this.liveAt = performance.now();
      const key = this.currentLiveKey();
      if (key === this.liveKey) return;
      this.liveKey = key;
      this.refreshState();
    }, wait);
  }
  /** Forget the last redraw, so the next one happens (after the plan itself changed). */
  invalidateLive(): void {
    this.liveKey = '';
  }
  private currentLiveKey(): string {
    const hass = this._hass;
    if (!hass || !this.draft) return String(Math.random());
    if (this.liveIds?.draft !== this.draft) {
      // Every entity the plan mentions anywhere, plus the readings of the same devices.
      const text = JSON.stringify(this.draft);
      const ids = new Set<string>();
      for (const match of text.matchAll(/[a-z_]+\.[a-z0-9_]+/g)) if (hass.states[match[0]]) ids.add(match[0]);
      const devices = new Set([...ids].map(id => hass.entities?.[id]?.device_id).filter(Boolean));
      if (devices.size)
        for (const [id, entry] of Object.entries(hass.entities ?? {}))
          if (entry?.device_id && devices.has(entry.device_id)) ids.add(id);
      this.liveIds = { draft: this.draft, ids: [...ids] };
    }
    // Home Assistant replaces an entity's state object whenever it changes: its identity is enough.
    let key = '';
    for (const id of this.liveIds.ids) {
      const state = hass.states[id];
      if (!state) key += '-|';
      else key += `${this.tokenOf(state)}.${this.tokenOf(state.attributes)}.${state.state}|`;
    }
    const alerts = this.feed.alerts.map(alert => `${alert.id}:${alert.level}`).join(',');
    return `${key}#${JSON.stringify(this.runtime?.states ?? {})}#${alerts}#${Math.floor(Date.now() / 60000)}#${this.activity.latest?.updatedAt ?? ''}#${hass.connection?.connected !== false}#${hass.user?.is_admin === true}`;
  }
  /** ⚙ menu (0.13 notebook): the list of sections. */
  openSettingsMenu(section?: SettingsSection): Promise<void> {
    return openConfiguration(this, section);
  }
  /** 0.13: pins a piece of a remote next to the symbol that uses it, in edit mode. */
  pinPiece(source: { remoteId?: string; irRemoteId?: string }, pieceId: string): Promise<void> {
    return attached.pinPiece(this, source, pieceId);
  }
  /** Leaving the ⚙ menu for a page of its own (Controls), as ← would. */
  leaveSettings(): Promise<void> {
    return closeConfiguration(this);
  }
  insights?: DeviceScreenView;
  config?: CardConfig;
  draft?: Configuration;
  saved?: Configuration;
  _hass?: Hass;
  adapter?: Adapter;
  unsubscribe?: () => void;
  runtime: RuntimeState = { schemaVersion: 1, states: {} };
  editor?: HomeManagerEditor;
  editorFocus?: HTMLElement;
  /** Editing was entered only to change Settings (#70). */
  configuring = false;
  /** Opening shows the initial view once the plan has a size (#94). */
  pendingInitialView = false;
  store?: ConfigurationStore;
  // Integration storage (card config with home_id): loaded over the websocket.
  home?: IntegrationConfigurationStore;
  homeState: 'idle' | 'loading' | 'ready' | 'missing' | 'error' = 'idle';
  homeUnsubscribe?: Promise<() => void>;
  editing = false;
  loading = false;
  saving = false;
  selected: string | null = null;
  fixedPermit: string | null = null;
  history: Configuration[] = [];
  future: Configuration[] = [];
  /** A live sheet edit is one undo step, never a persisted physical state. */
  editorPreviewBase?: Configuration;
  /** Recovery copy (#89): pending write, an open offer, and the note shown once. */
  backupTimer?: ReturnType<typeof setTimeout>;
  backupOffer = false;
  backupNoted = false;
  private unloadGuard = (event: BeforeUnloadEvent) => editing.beforeUnload(this, event);
  box: ViewBox = { x: 0, y: 0, width: 1000, height: 700 };
  camera: Camera = { x: 0, y: 0, scale: 1 };
  fitted?: { camera: Camera; width: number };
  baseScale = 1;
  svg?: SVGSVGElement;
  currentRoom: RoomId | null = null;
  /** Room view (vision §13): a space framed at 100 %, with arrows to the others. */
  roomView = false;
  navModes = roomView.loadNavModes();
  navCache?: { svg: SVGSVGElement; key: string; rooms: import('../model/room-nav.js').NavRoom[] };
  navDrag?: {
    id: string;
    angle: number;
    x: number;
    y: number;
    moved: boolean;
    arrow: HTMLElement;
    timer: ReturnType<typeof setTimeout>;
  };
  navHinted = false;
  /** The zone editor (stage 2b of 0.10): open only while its draft is not applied. */
  zoneEdit?: zoneEditor.ZoneEdit;
  zonelessOffered = false;
  /** Stage 4 of 0.10: the drawing kept as a file in Home Assistant. */
  linkedNotice?: linkedPlan.LinkedNotice;
  linkedClosed?: string;
  linkedAt = 0;
  linkedBusy = false;
  enabledLayers = defaultLayers();
  private layerNamesCleanup?: () => void;
  private syncLayerChoice = () => {
    layerView.syncLayers(this.root);
    // 0.15 (P6): Settings › Appearance can hide the layers button on the plan.
    syncPlanTools(this.root, this.enabledLayers);
  };
  pointers = new Map<number, { x: number; y: number }>();
  gesture?:
    | { kind: 'pan'; x: number; y: number; camera: Camera; at: number }
    | { kind: 'pinch'; distance: number; camera: Camera; center: { x: number; y: number } }
    | {
        kind: 'device';
        id: string;
        start: { x: number; y: number };
        position: { x: number; y: number };
        before: Configuration;
        moved: boolean;
      };
  observer?: ResizeObserver;
  frame = 0;
  generation = 0;
  panel?: ReturnType<typeof openPanel>;
  verifiedFeedbackEntities = new Set<string>();
  /** Edit · Use while editing (mockup): in «Use» the plan works as in everyday use. */
  useMode = false;
  get editingPlan(): boolean {
    return this.editing && !this.useMode;
  }
  setUseMode(on: boolean): void {
    this.useMode = on && this.editing;
    this.root.querySelector('.shell')?.classList.toggle('use-mode', this.useMode);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-command=mode-edit],[data-command=mode-use]'))
      button.setAttribute('aria-pressed', String((button.dataset.command === 'mode-use') === this.useMode));
    const hint = this.root.querySelector<HTMLElement>('.stage-hint');
    if (hint)
      hint.textContent = this.useMode
        ? t('Probá los controles: tocá, deslizá o mantené apretado')
        : t('Tocá un símbolo para editarlo · arrastralo para moverlo');
    this.renderMarkers();
  }
  /** F3: the symbol whose alert is being simulated from its sheet. */
  simulating = '';
  /** Device waiting for a tap on the plan to receive its position (edit mode). */
  placing: string | null = null;
  groupsKey = '';
  animation = 0;
  longPress?: { timer: ReturnType<typeof setTimeout>; id: string; x: number; y: number };
  /** While editing on a touch screen: the press that will pick a symbol up (#90). */
  editHold?: { timer: ReturnType<typeof setTimeout>; id: string; x: number; y: number };
  /** The click that ends a long press (which already opened the panel). Only
   * that one: a later tap must never be swallowed if that click never came. */
  suppressClick: { id: string; until: number } | null = null;
  lastTap?: { time: number; x: number; y: number };
  language = '';
  readonly root = this.attachShadow({ mode: 'open' });
  static getConfigElement(): HTMLElement {
    return document.createElement('homemanager-editor');
  }
  static getStubConfig(hass?: Hass): CardConfig {
    if (integrationAvailable(hass))
      return { type: 'custom:homemanager-card', card_id: 'plano', home_id: 'home' } as CardConfig;
    return {
      type: 'custom:homemanager-card',
      card_id:
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `map-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      dashboard_mode: 'storage',
      configuration: emptyConfiguration(),
    };
  }
  getCardSize(): number {
    return 10;
  }
  getGridOptions() {
    return { columns: 24, rows: 12, min_columns: 6, min_rows: 6 };
  }
  getConfiguration(): Configuration {
    return clone(this.saved ?? emptyConfiguration());
  }
  getDraftConfiguration(): Configuration {
    return clone(this.draft ?? emptyConfiguration());
  }
  /** Integration/session evidence only. Never serialized or inferred from the configured feedback label. */
  setVerifiedFeedbackEntities(ids: Iterable<string>): void {
    this.verifiedFeedbackEntities = new Set(ids);
    if (this.saved) this.setupAdapter(this.saved);
  }
  // The adapter republishes (and thus refreshes markers) only when an entity this
  // plan reads changes; unrelated HA churn costs a fingerprint comparison.
  set hass(value: Hass) {
    const planDarkChanged = this._hass?.themes?.darkMode !== value.themes?.darkMode;
    const admin = value.user?.is_admin === true;
    const adminChanged = admin !== this.lastAdmin;
    this.lastAdmin = admin;
    this._hass = value;
    if (planDarkChanged) void renderPlanChoice(this);
    if (typeof value.themes?.darkMode === 'boolean') this.dataset.theme = value.themes.darkMode ? 'dark' : 'light';
    setLanguage(languageFromHass(value));
    if (this.language && this.language !== getLanguage() && this.config && !this.editing) {
      this.language = getLanguage();
      this.render();
    }
    this.language = getLanguage();
    this.adapter?.setHass(value);
    if (this.editor) this.editor.hass = value;
    if (!this.adapter) this.refreshState();
    // 0.15: Home Assistant reports every change in the house, several a second. The plan and Now
    // are redrawn together, at most a few times a second, and only when something they show changed.
    if (adminChanged || this.editing) this.updateControls();
    this.scheduleLive();
    editing.noteDraftBackup(this);
    if (this.home && this.homeState === 'idle' && this.isConnected) void this.loadHome();
    if (!this.failureUnsubscribe && this.isConnected && value.connection?.subscribeMessage)
      this.failureUnsubscribe = subscribeFailures(value, failures => {
        this.feed.setFailures(failures);
        this.updateShell();
      }).catch(() => () => {});
  }
  /** 0.13: failures HomeManager automations leave in HA, shown as alerts. */
  private failureUnsubscribe?: Promise<() => void>;
  get hass(): Hass | undefined {
    return this._hass;
  }
  setConfig(value: unknown): void {
    const next = validateCardConfig(value);
    if (next.home_id) {
      // Same home already loaded: keep it (HA calls setConfig on every dashboard refresh).
      if (this.home?.homeId === next.home_id && this.config?.home_id === next.home_id) {
        this.config = { ...next, configuration: this.config.configuration };
        return;
      }
      this.detachHome();
      this.generation++;
      this.home = new IntegrationConfigurationStore(() => this._hass, next.home_id);
      this.homeState = 'idle';
    } else {
      if (this.editing && this.dirty) {
        if (!same(next.configuration, this.saved))
          this.status(
            t('La configuración cambió fuera de esta edición. Tu borrador se conserva; exportalo antes de recargar.'),
          );
        return;
      }
      this.detachHome();
      this.generation++;
    }
    this.config = next;
    this.saved = clone(next.configuration);
    this.draft = clone(next.configuration);
    this.editing = false;
    this.history = [];
    this.future = [];
    this.selected = null;
    this.fixedPermit = null;
    this.setupAdapter(next.configuration);
    this.render();
    if (this.home) {
      this.status(t('Cargando el hogar desde Home Assistant…'));
      if (this._hass && this.isConnected) void this.loadHome();
    }
  }
  // Reconnected: the revision subscription was dropped, so re-read once (not while editing).
  private fullscreenChanged = () => syncFullscreen(this);
  private showLinkChanged = () => applyShowLink(this.root.querySelector('.shell'));
  private animationsChanged = () => applyAnimations(this.root.querySelector('.shell'));
  private planThemeChanged = () => {
    void renderPlanChoice(this);
  };
  connectedCallback() {
    installTips();
    window.addEventListener('beforeunload', this.unloadGuard);
    document.addEventListener('fullscreenchange', this.fullscreenChanged);
    document.addEventListener('homemanager-theme-change', this.planThemeChanged);
    document.addEventListener('homemanager-layers-change', this.syncLayerChoice);
    document.addEventListener('homemanager-show-link', this.showLinkChanged);
    document.addEventListener('homemanager-animations-change', this.animationsChanged);
    this.layerNamesCleanup?.();
    this.layerNamesCleanup = layerView.bindLayerNames(this.root);
    this.activityUnsubscribe ??= this.activity.subscribe(() => this.updateShell());
    this.activityTimer ??= setInterval(() => {
      if (this._hass) {
        this.feed.update(this._hass, this.runtime, this.verifiedFeedbackEntities, Date.now());
        this.scheduleLive();
        void this.checkLinkedPlan();
      }
    }, 1000);
    if (this.root.childElementCount && !this.shellUnsubscribe) this.shellUnsubscribe = bindTopBar(this.root);
    if (this.home && this.homeState !== 'loading' && !this.editing) {
      this.homeState = 'idle';
      if (this._hass) void this.loadHome();
    }
    if (this.config) {
      if (!this.adapter) this.setupAdapter(this.saved!);
      if (!this.root.childElementCount) this.render();
      else {
        this.observer?.observe(this.viewport);
        this.queuePosition();
      }
    }
  }
  disconnectedCallback() {
    // Leaving the page keeps the unsaved edits in this browser for later.
    editing.flushDraftBackup(this);
    window.removeEventListener('beforeunload', this.unloadGuard);
    document.removeEventListener('fullscreenchange', this.fullscreenChanged);
    document.removeEventListener('homemanager-theme-change', this.planThemeChanged);
    document.removeEventListener('homemanager-layers-change', this.syncLayerChoice);
    document.removeEventListener('homemanager-show-link', this.showLinkChanged);
    document.removeEventListener('homemanager-animations-change', this.animationsChanged);
    this.layerNamesCleanup?.();
    clearInterval(this.activityTimer);
    this.activityTimer = undefined;
    this.activityUnsubscribe?.();
    this.activityUnsubscribe = undefined;
    this.shellUnsubscribe?.();
    this.shellUnsubscribe = undefined;
    this.homeUnsubscribe?.then(unsubscribe => unsubscribe()).catch(() => {});
    this.homeUnsubscribe = undefined;
    this.failureUnsubscribe?.then(unsubscribe => unsubscribe()).catch(() => {});
    this.failureUnsubscribe = undefined;
    this.generation++;
    this.observer?.disconnect();
    this.unsubscribe?.();
    this.adapter?.dispose();
    this.adapter = undefined;
    this.panel?.close();
    cancelAnimationFrame(this.frame);
    this.pointers.clear();
    this.gesture = undefined;
  }
  get dirty() {
    return !same(this.draft, this.saved);
  }
  detachHome: OmitThisParameter<typeof session.detachHome> = session.detachHome.bind(this);
  watchHome: OmitThisParameter<typeof session.watchHome> = session.watchHome.bind(this);
  /** Loads the home and keeps it current: other editors' saves arrive as revisions. */
  loadHome: OmitThisParameter<typeof session.loadHome> = session.loadHome.bind(this);
  onHomeRevision: OmitThisParameter<typeof session.onHomeRevision> = session.onHomeRevision.bind(this);
  setupAdapter: OmitThisParameter<typeof session.setupAdapter> = session.setupAdapter.bind(this);
  icon(command: string, label: string, symbol: string, extra = '') {
    return `<button class="icon" type="button" data-command="${command}" title="${e(label)}" aria-label="${e(label)}" ${extra}>${symbol}</button>`;
  }
  render() {
    if (!this.config || !this.draft) return;
    this.observer?.disconnect();
    this.panel?.close();
    this.shellUnsubscribe?.();
    this.root.innerHTML = `<style>${styles}${navMenuStyles}${roomView.navStyles}${zoneEditor.zoneEditStyles}${linkedPlan.linkedPlanStyles}${fullscreenStyles}${configurationStyles}${moveGridStyles}${attached.attachedStyles}${planToolStyles}${animationStyles}${partsMapStyles}</style><section class="shell">${renderTopBar({ title: this.config.title ?? t('HomeManager'), admin: this._hass?.user?.is_admin === true, app: this.shellContext })}
      <div class="editor-wrap" hidden><div class="editband"><hm-icon icon="mdi:pencil-outline" aria-hidden="true"></hm-icon><span class="edit-title" role="status">${e(t('Editando el plano'))}<span class="edit-count sr"></span></span><span class="grow"></span><button type="button" data-command="undo">${e(t('Deshacer'))}</button><button type="button" data-command="redo">${e(t('Rehacer'))}</button><button type="button" data-command="discard">${e(t('Descartar cambios'))}</button><button type="button" class="save" data-command="save" data-dirty="false">${e(t('Guardar'))}</button></div></div>
      <div class="workspace"><div class="viewport" tabindex="0" role="group" aria-label="${e(t('Plano interactivo'))}"><div class="architecture"></div><div class="room-labels"></div><div class="overlay"></div><div class="empty" hidden>${e(t('Agregá una arquitectura SVG desde el editor.'))}</div><div class="placing-hint" hidden></div><span class="stage-hint" aria-hidden="true">${e(t('Tocá un símbolo: su pantalla · mantenelo apretado: su control'))}</span>${renderPlanNav()}<button type="button" class="mapbtn" data-command="parts-map" disabled aria-label="${e(t('Qué es cada parte del símbolo'))}" title="${e(t('Tocá un símbolo y después ⓘ para ver qué es cada parte.'))}">${lineIcon('mapIc', 18, 2)}</button>${renderPlanTools(this.enabledLayers)}<div class="nav-layer"></div><div class="zones-layer"></div><div class="linked-note" hidden></div><div class="edit-add tooltop" hidden><div class="modebar" role="group" aria-label="${e(t('Editar o usar'))}" title="${e(t('En «Usar» los controles del plano funcionan: tocá, deslizá o mantené apretado.'))}"><button type="button" class="mb" data-command="mode-edit" aria-pressed="true"><hm-icon icon="mdi:pencil-outline" aria-hidden="true"></hm-icon>${e(t('Editar'))}</button><button type="button" class="mb" data-command="mode-use" aria-pressed="false"><hm-icon icon="mdi:gesture-tap" aria-hidden="true"></hm-icon>${e(t('Usar'))}</button></div><button type="button" class="addbtn" data-command="add-device" aria-label="${e(t('Agregar dispositivo'))}" title="${e(t('Agregar aparato'))}"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon></button></div></div><homemanager-insights></homemanager-insights><div class="editor" hidden></div></div><div class="selection" hidden></div><div class="status" role="status" aria-live="polite"></div></section>`;
    this.insights = this.root.querySelector<DeviceScreenView>('homemanager-insights') ?? undefined;
    this.insights?.update(this);
    this.shellUnsubscribe = bindTopBar(this.root);
    paintFullscreenButton(this);
    this.layerNamesCleanup?.();
    this.layerNamesCleanup = layerView.bindLayerNames(this.root);
    this.groupsKey = '';
    this.root.addEventListener('click', this.onClick);
    this.bindNav();
    this.bindZoneEdit();
    this.renderLinkedNote();
    this.root.addEventListener('keydown', this.key as EventListener);
    const viewport = this.viewport;
    viewport.addEventListener('pointerdown', this.pointerDown);
    viewport.addEventListener('pointermove', this.pointerMove);
    viewport.addEventListener('pointerup', this.pointerUp);
    viewport.addEventListener('pointercancel', this.pointerCancel);
    viewport.addEventListener('wheel', this.wheel, { passive: false });
    viewport.addEventListener('contextmenu', this.contextMenu);
    this.mountArchitecture();
    this.renderMarkers();
    this.observer = new ResizeObserver(() => {
      if (this.gesture) return;
      // The first real size shows the initial view, if the plan has one (#94).
      if (this.pendingInitialView && applyInitialView(this, false)) this.pendingInitialView = false;
      else this.refit();
    });
    this.observer.observe(viewport);
    this.fit(null, false);
    this.pendingInitialView = true;
    applyShowLink(this.root.querySelector('.shell'));
    applyAnimations(this.root.querySelector('.shell'));
    this.updateControls();
  }
  get viewport() {
    return this.root.querySelector('.viewport') as HTMLDivElement;
  }
  mountArchitecture: OmitThisParameter<typeof planView.mountArchitecture> = planView.mountArchitecture.bind(this);
  updateRail: OmitThisParameter<typeof planView.updateRail> = planView.updateRail.bind(this);
  fit: OmitThisParameter<typeof planView.fit> = planView.fit.bind(this);
  refit: OmitThisParameter<typeof planView.refit> = planView.refit.bind(this);
  /** Eased camera transition; instant when the user prefers reduced motion. */
  moveCamera: OmitThisParameter<typeof planView.moveCamera> = planView.moveCamera.bind(this);
  /** Zooms just enough to separate a tapped group of markers, centred on it. */
  frameDevices: OmitThisParameter<typeof planView.frameDevices> = planView.frameDevices.bind(this);
  chooseDevice: OmitThisParameter<typeof planView.chooseDevice> = planView.chooseDevice.bind(this);
  renderMarkers: OmitThisParameter<typeof planView.renderMarkers> = planView.renderMarkers.bind(this);
  queuePosition: OmitThisParameter<typeof planView.queuePosition> = planView.queuePosition.bind(this);
  screen: OmitThisParameter<typeof planView.screen> = planView.screen.bind(this);
  positionMarkers: OmitThisParameter<typeof planView.positionMarkers> = planView.positionMarkers.bind(this);
  refreshState: OmitThisParameter<typeof planView.refreshState> = planView.refreshState.bind(this);
  navRooms: OmitThisParameter<typeof roomView.navRooms> = roomView.navRooms.bind(this);
  currentNav: OmitThisParameter<typeof roomView.currentNav> = roomView.currentNav.bind(this);
  toggleRoomView: OmitThisParameter<typeof roomView.toggleRoomView> = roomView.toggleRoomView.bind(this);
  travel: OmitThisParameter<typeof roomView.travel> = roomView.travel.bind(this);
  stepRoom: OmitThisParameter<typeof roomView.stepRoom> = roomView.stepRoom.bind(this);
  renderNav: OmitThisParameter<typeof roomView.renderNav> = roomView.renderNav.bind(this);
  bindNav: OmitThisParameter<typeof roomView.bindNav> = roomView.bindNav.bind(this);
  setNavMode: OmitThisParameter<typeof roomView.setNavMode> = roomView.setNavMode.bind(this);
  swipeNav: OmitThisParameter<typeof roomView.swipeNav> = roomView.swipeNav.bind(this);
  settleRoom: OmitThisParameter<typeof roomView.settleRoom> = roomView.settleRoom.bind(this);
  keyNav: OmitThisParameter<typeof roomView.keyNav> = roomView.keyNav.bind(this);
  arrowChoices: OmitThisParameter<typeof roomView.arrowChoices> = roomView.arrowChoices.bind(this);
  startZoneEdit: OmitThisParameter<typeof zoneEditor.startZoneEdit> = zoneEditor.startZoneEdit.bind(this);
  renderZoneEdit: OmitThisParameter<typeof zoneEditor.renderZoneEdit> = zoneEditor.renderZoneEdit.bind(this);
  endZoneEdit: OmitThisParameter<typeof zoneEditor.endZoneEdit> = zoneEditor.endZoneEdit.bind(this);
  bindZoneEdit: OmitThisParameter<typeof zoneEditor.bindZoneEdit> = zoneEditor.bindZoneEdit.bind(this);
  tapZone: OmitThisParameter<typeof zoneEditor.tapZone> = zoneEditor.tapZone.bind(this);
  zoneKey: OmitThisParameter<typeof zoneEditor.zoneKey> = zoneEditor.zoneKey.bind(this);
  zoneCommand: OmitThisParameter<typeof zoneEditor.zoneCommand> = zoneEditor.zoneCommand.bind(this);
  offerFirstSpace: OmitThisParameter<typeof zoneEditor.offerFirstSpace> = zoneEditor.offerFirstSpace.bind(this);
  checkLinkedPlan: OmitThisParameter<typeof linkedPlan.checkLinkedPlan> = linkedPlan.checkLinkedPlan.bind(this);
  reviewLinkedPlan: OmitThisParameter<typeof linkedPlan.reviewLinkedPlan> = linkedPlan.reviewLinkedPlan.bind(this);
  linkedSaved: OmitThisParameter<typeof linkedPlan.linkedSaved> = linkedPlan.linkedSaved.bind(this);
  linkedCommand: OmitThisParameter<typeof linkedPlan.linkedCommand> = linkedPlan.linkedCommand.bind(this);
  renderLinkedNote: OmitThisParameter<typeof linkedPlan.renderLinkedNote> = linkedPlan.renderLinkedNote.bind(this);
  /** What a space's window needs from the plan; editing its shape closes plan settings. */
  roomViewFor(room: string) {
    return {
      arrows: this.arrowChoices(room),
      hasZone: !!this.svg?.querySelector(`[id="room-${CSS.escape(room)}"]`),
      editShape: () => {
        this.editor?.closeSurface();
        this.startZoneEdit(room);
      },
    };
  }
  onClick = onCardClick.bind(this);
  executeAction: OmitThisParameter<typeof commands.executeAction> = commands.executeAction.bind(this);
  sendEntityCommand: OmitThisParameter<typeof commands.sendEntityCommand> = commands.sendEntityCommand.bind(this);
  /** Remembered steps of cycles, selectors and stepped sliders, per device and
   * control, in this browser (a cycle prefers the live state when it has one). */
  steps = new Map<string, number>();
  stepsLoaded = false;
  stepKey: OmitThisParameter<typeof commands.stepKey> = commands.stepKey.bind(this);
  remembered: OmitThisParameter<typeof commands.remembered> = commands.remembered.bind(this);
  remember: OmitThisParameter<typeof commands.remember> = commands.remember.bind(this);
  cycleCurrent: OmitThisParameter<typeof commands.cycleCurrent> = commands.cycleCurrent.bind(this);
  /** Step a tap sends: the next one of a cycle, the only one of a button. */
  tapStep: OmitThisParameter<typeof commands.tapStep> = commands.tapStep.bind(this);
  /** Sends one step of a device control through the adapter and says what was
   * sent next to the symbol. "Enviado" never claims the device changed. */
  runStep: OmitThisParameter<typeof commands.runStep> = commands.runStep.bind(this);
  notes = new Map<string, HTMLElement>();
  /** A short note above the symbol. For an RF action it later adds whether the
   * signal was heard on air by a receiver: evidence of emission, not of state. */
  sentNote: OmitThisParameter<typeof commands.sentNote> = commands.sentNote.bind(this);
  /** Compact views of the controls pinned next to each symbol. */
  pins = new Map<string, ControlView[]>();
  mountPins: OmitThisParameter<typeof commands.mountPins> = commands.mountPins.bind(this);
  /** 0.13: pieces of a device's control drawn next to its symbol. */
  attachedChosen?: { device: string; att: string };
  attachedPreview?: { device: string; att: string; item: import('../model/control-layout.js').AttachedPiece };
  mountAttached: OmitThisParameter<typeof attached.mountAttached> = attached.mountAttached.bind(this);
  positionAttached: OmitThisParameter<typeof attached.positionAttached> = attached.positionAttached.bind(this);
  previewAttached: OmitThisParameter<typeof attached.previewAttached> = attached.previewAttached.bind(this);
  controlHost: OmitThisParameter<typeof commands.controlHost> = commands.controlHost.bind(this);
  /** The RF remote to draw in a device's panel: chosen in the editor, or the
   * remote behind an RF entity of HomeManager. */
  remoteOf: OmitThisParameter<typeof commands.remoteOf> = commands.remoteOf.bind(this);
  runGesture: OmitThisParameter<typeof commands.runGesture> = commands.runGesture.bind(this);
  showDetails: OmitThisParameter<typeof commands.showDetails> = commands.showDetails.bind(this);
  toggleEdit: OmitThisParameter<typeof editing.toggleEdit> = editing.toggleEdit.bind(this);
  mountEditor: OmitThisParameter<typeof editing.mountEditor> = editing.mountEditor.bind(this);
  select: OmitThisParameter<typeof editing.select> = editing.select.bind(this);
  frameAboveSheet: OmitThisParameter<typeof editing.frameAboveSheet> = editing.frameAboveSheet.bind(this);
  /** A sheet on phones, a clamped card beside the selected marker on desktop. */
  positionEditor: OmitThisParameter<typeof editing.positionEditor> = editing.positionEditor.bind(this);
  updateSelection: OmitThisParameter<typeof editing.updateSelection> = editing.updateSelection.bind(this);
  change: OmitThisParameter<typeof editing.change> = editing.change.bind(this);
  discard: OmitThisParameter<typeof editing.discard> = editing.discard.bind(this);
  undo: OmitThisParameter<typeof editing.undo> = editing.undo.bind(this);
  redo: OmitThisParameter<typeof editing.redo> = editing.redo.bind(this);
  syncDraft: OmitThisParameter<typeof editing.syncDraft> = editing.syncDraft.bind(this);
  save: OmitThisParameter<typeof editing.save> = editing.save.bind(this);
  updateControls: OmitThisParameter<typeof editing.updateControls> = editing.updateControls.bind(this);
  status: OmitThisParameter<typeof editing.status> = editing.status.bind(this);
  info: OmitThisParameter<typeof editing.info> = editing.info.bind(this);
  dialog: OmitThisParameter<typeof editing.dialog> = editing.dialog.bind(this);
  point: OmitThisParameter<typeof gestures.point> = gestures.point.bind(this);
  pointerDown: OmitThisParameter<typeof gestures.pointerDown> = gestures.pointerDown.bind(this);
  beginPinch: OmitThisParameter<typeof gestures.beginPinch> = gestures.beginPinch.bind(this);
  pointerMove: OmitThisParameter<typeof gestures.pointerMove> = gestures.pointerMove.bind(this);
  pointerUp: OmitThisParameter<typeof gestures.pointerUp> = gestures.pointerUp.bind(this);
  contextMenu: OmitThisParameter<typeof gestures.contextMenu> = gestures.contextMenu.bind(this);
  /** Edit mode: the next tap on the plan positions a newly added device. */
  startPlacing: OmitThisParameter<typeof gestures.startPlacing> = gestures.startPlacing.bind(this);
  stopPlacing: OmitThisParameter<typeof gestures.stopPlacing> = gestures.stopPlacing.bind(this);
  place: OmitThisParameter<typeof gestures.place> = gestures.place.bind(this);
  pointerCancel: OmitThisParameter<typeof gestures.pointerCancel> = gestures.pointerCancel.bind(this);
  wheel: OmitThisParameter<typeof gestures.wheel> = gestures.wheel.bind(this);
  zoom: OmitThisParameter<typeof gestures.zoom> = gestures.zoom.bind(this);
  key: OmitThisParameter<typeof gestures.key> = gestures.key.bind(this);
}
