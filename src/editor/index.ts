import { historySeries } from '../integration/history.js';
import {
  indicatorsEditor,
  indicatorsChange,
  indicatorsEditorStyles,
  type IndicatorDraft,
} from '../ui/indicators-editor.js';
import { symbolSheetStyles } from '../ui/symbol-sheet-styles.js';
import { CONTROL_STYLES } from '../model/control-layout.js';
import { PALETTE_NAMES, changeMyPalette, paletteColors, paletteName, setPaletteName } from '../ui/palettes.js';
import { Panels23El } from '../maqueta/panels.js';
import { LiveAutos } from '../maqueta/live-autos.js';
import { pinIcon23 } from '../maqueta/autos-model.js';
import { PlanViewsEditor } from '../ui/plan-views-editor.js';
import { sectionHead } from './settings-page.js';
import { alertLookChange, symbolAlertChange, symbolAlertsBody, symbolAlertStyles, type AlertLook } from './symbol-alerts.js';
import { t, tc, getLanguage, setLanguage, languageFromHass } from '../i18n/index.js';
import { validateConfiguration } from '../card/configuration.js';
import { migrateConfiguration } from '../ha/migration.mjs';
import {
  IntegrationConfigurationStore,
  describeError,
  integrationAvailable,
  listHomes,
  type HomeSummary,
  fetchLinkedPlan,
  type LinkedPlanStatus,
} from '../integration/store.js';
import { detectZones, sanitizeArchitecture } from '../card/geometry.js';
import {
  KINDS,
  SERVICES,
  clone,
  escapeHTML as esc,
  type Action,
  type CardConfig,
  type Configuration,
  type Device,
  type Hass,
  type NativePanel,
} from '../card/types.js';
import { rf, type RfRemote } from '../integration/rf.js';
import { remotes as remoteLibrary, drawIr, type IrRemote } from '../integration/remotes.js';
import '../rf/remote-view.js';
import type { HomeManagerRfRemote } from '../rf/remote-view.js';
import { globalControlStyle, STYLE_NAMES } from '../ui/control-style.js';
import { MAX_ATTACHED, attachedLook } from '../model/control-layout.js';
import { layoutOf } from '../rf/layout.js';
import { attachedBody, attachedEditorStyles, changeAttached, newAttached } from './attached-editor.js';
import type { AttachedPiece } from '../model/control-layout.js';
import type { RfWidget } from '../integration/rf.js';
import { serviceLabel, suggestControls } from '../card/device-controls.js';
import {
  moveRoom,
  newDeviceId,
  pendingReferences,
  persistentConfiguration,
  remapPositions,
  removeDevice,
  removeRoom,
  summarizeImport,
  importLosses,
  losesData,
  upsertAction,
  upsertDevice,
  upsertPanel,
  upsertRoom,
  upsertStateSource,
  panelToDesign,
  type PositionMode,
} from './model.js';
type Box = { x: number; y: number; width: number; height: number };
export { LovelaceConfigurationStore, type ConfigurationStore } from './storage.js';
import { enhanceEntityInput, friendlyName, areaOf, pickerStyles } from './entity-picker.js';
import { openDevicePicker, type DevicePicker } from './device-picker.js';
import { deviceName, entityAreaId, readingName, personName } from '../model/names.js';
import {
  CREATE_AREA,
  areaProposals,
  isLooseEntity,
  looseEntities,
  sharedAreas,
  spreadInRoom,
  suggestAreas,
  withAreaLinks,
} from '../model/connect-home.js';
import { connectBody, connectStyles } from './connect-home.js';
import { bindingIssues, deviceCatalog, pickerReadings, type DeviceSelection } from '../model/device-catalog.js';
import { autoIndicators, lookKind } from '../model/symbol-look.js';
import { symbolStyles } from '../ui/symbol-styles.js';
import { haFullControl, hasHaFullControl, type HomeManagerHaControl } from '../ui/ha-full-control.js';
import { entityControls } from '../model/control-capabilities.js';
import { haDesigns, haPieces, haReadings } from '../ui/ha-remote.js';
import { MODULE_HELP } from './module-help.js';
import { renderSymbol } from '../card/markers.js';
import { symbolSpec } from '../model/symbol-spec.js';
import { animChange, animModule, animModuleStyles } from '../ui/anim-module.js';
import { animOf, type SymbolAnim } from '../model/animations.js';
import {
  uiBinding,
  uiButton,
  uiChoices,
  uiNotice,
  uiSegmented,
  useBindingComponents,
  uiIcon,
} from '../ui/components.js';
import { CATEGORIES, categoryOf, sectionsOf } from '../model/category.js';
import { MODULES, MODULE_LABELS, modulesOf, moduleChoices, type ModuleId } from '../model/modules.js';
import type { GestureBinding } from '../model/gestures.js';
import { presentationOf } from '../model/archetype.js';
import { snapToGrid } from '../model/room-shapes.js';
import { alertSettingsDraft, alertSettingsDisplay, type AlertSettingsDraft } from '../model/alert-settings.js';
import { ControlDesigner } from '../ui/control-designer.js';
import { designRemote, renderDesignPiece } from '../ui/control-design-adapter.js';
import type { ControlHost } from '../ui/control-view.js';
import { RulesEditor } from '../ui/rules-editor.js';
import { Automations23 } from '../maqueta/autos.js';
import { evaluateVisualRules, rulesForSymbol } from '../model/visual-rules.js';
import type { Category } from '../model/types.js';
import { domainOf, suggestPresentation } from '../panels/controls.js';
import { tokens } from '../ui/theme.js';
import { editorSheetStyles } from '../ui/editor-components.js';
import { restoreEditedDevice } from '../model/editor-session.js';
import { iconButton, iconButtonStyles, submitIconButton } from '../ui/icon-button.js';
import { confirmDialog } from '../ui/confirm-dialog.js';
import { fieldErrorStyles, showFieldErrors } from './field-errors.js';
import { sheetStyles } from './sheet-styles.js';
import { foldStyles } from '../ui/side-panel.js';
import { TaskScreen, taskScreen } from '../ui/task-screen.js';
import { helpTip } from '../ui/help-tip.js';
import { iconPicker } from '../ui/icon-picker.js';
import { suggestRoomIcon } from '../shell/room-rail.js';
import {
  healthOfPlan,
  reportForPlan,
  hasPlanChanges,
  openPlanReview,
  spaceRects,
  withPlanShapes,
} from './plan-review.js';
import { applyFixes, canFix, isSafeFix, type HealthIssue, type PlanHealth } from '../model/plan-health.js';
import { openRoomActions, type RoomViewChoices } from './room-actions.js';
import {
  appearanceBody,
  firstSection,
  settingsTitle,
  settingsGroupOf,
  healthBody,
  planCard,
  settingsPage,
  settingsPageStyles,
  spacesList,
  type SettingsSection,
  type HealthFilter,
} from './settings-page.js';
import { bindHelp, helpBody, helpStyles } from '../shell/help.js';
import { tipsOn } from '../ui/tips.js';
import { gestureExtra, gestureFieldChange, gestureFieldStyles, newGestureAction } from './gesture-fields.js';
import { valuesChange, valuesEditor, valuesEditorStyles, type ValuesDraft } from './values-editor.js';
import { MODULE_ICONS, MODULE_PURPOSE, moduleSummary, type Summary } from '../model/module-summary.js';
import { DEFAULT_SIZES } from '../model/symbol-scale.js';
import { resolveGesture } from '../model/gestures.js';
import { homeStatus, type StatusIssue } from '../model/home-status.js';
import {
  addShortcut,
  deviceActions,
  MAX_SHORTCUTS,
  removeShortcut,
  shortcutId,
  type DeviceAction,
} from '../model/device-actions.js';
import { setShowLink } from '../shell/show-link.js';
import { gridStep, setGridStep } from '../card/move-grid.js';
import { storageBody, storageStyles } from './storage-section.js';
import type { AppShellContext } from '../shell/top-bar.js';
import { SERVICES as ALLOWED } from '../card/types.js';
import {
  actionName,
  actionOptionsHtml,
  controlsEditorStyles,
  placeAction,
  editCommand,
  editField,
  renderControlsEditor,
  renderSymbolSize,
  resolveSheet,
  sheetFromDevice,
  suggestedSheet,
  type SheetModel,
  type Suggestion,
} from './controls-editor.js';
export * from './model.js';

const cssBase = `${tokens}${helpStyles}${attachedEditorStyles}${pickerStyles}${iconButtonStyles}${controlsEditorStyles}${settingsPageStyles}${connectStyles}
:host([embedded]){width:372px;max-width:100%;background:var(--hm-bg);border:1px solid var(--hm-line);border-radius:18px;box-shadow:var(--hm-shadow)}.sheet-header{display:flex;align-items:center;gap:8px;margin-bottom:8px}.sheet-header h2{flex:1;margin:0;overflow-wrap:anywhere}.basic{display:grid;gap:12px}.field-title{display:flex;align-items:center;justify-content:flex-start;gap:2px;min-height:32px}.icon-field{display:flex;gap:8px;align-items:center}.icon-field hm-icon{flex:0 0 28px}.sheet-tools{display:flex;align-items:center;gap:8px;position:sticky;bottom:0;margin:12px 0 0;padding:10px 0;background:var(--hm-bg);border-top:1px solid var(--hm-line);z-index:2}.sheet-tools .spacer{flex:1}.sheet-tools .primary{padding:8px 12px}.sheet-header{position:sticky;top:-14px;background:var(--hm-bg);z-index:3}.add-menu{display:grid;gap:10px}.settings-dialog{width:min(820px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100dvh - 32px);overflow:auto;padding:18px;border:1px solid var(--hm-line);border-radius:20px;background:var(--hm-bg);color:var(--hm-text)}.settings-dialog::backdrop{background:#10251d77}${foldStyles('.advanced')}${foldStyles('.advanced>details.section')}.editor{overflow-wrap:anywhere}.icon-field input{min-width:0}.sheet-header .hm-icon-button{flex-shrink:0}

.quick{margin:12px 0 4px;padding:12px;border-radius:14px;background:var(--hm-surface)}.quick .note{margin:6px 0 0}.plans{display:grid;gap:6px;margin-top:10px}.plans .plan{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:8px 10px;border:1px solid var(--hm-line);border-radius:10px}
.palette{display:flex;flex-wrap:wrap;gap:4px}.palette button{padding:0 8px}.symbol-color>summary{min-height:44px;line-height:44px;cursor:pointer}.symbol-color small{font-size:12px;color:var(--hm-muted)}
:host{display:block;font:14px var(--hm-font);color:var(--hm-text)}*{box-sizing:border-box}[hidden]{display:none!important}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;background:var(--hm-bg);border:1px solid var(--hm-line);border-radius:9px;padding:9px 12px;min-height:44px}button:hover{background:var(--hm-surface-2)}button:disabled{opacity:.5;cursor:default}input,select,textarea{width:100%;min-height:44px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-bg);padding:8px}input[type=checkbox]{width:20px;min-height:20px}textarea{font:12px ui-monospace,monospace;min-height:85px;resize:vertical}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid var(--hm-accent);outline-offset:2px}.editor{padding:14px;max-width:980px;margin:auto}h2{font-size:18px;margin:0 0 15px}h3{font-size:14px;margin:0}.toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.toolbar select{flex:1;min-width:160px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}.field{display:flex;flex-direction:column;gap:6px;font-size:12px}.full{grid-column:1/-1}.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:14px}.primary{background:var(--hm-accent);color:var(--hm-on-accent);border-color:var(--hm-accent)}.danger{color:var(--hm-error)}.section{margin-top:15px;border:1px solid var(--hm-line);border-radius:10px;padding:12px}.section>summary{cursor:pointer;font-weight:600;min-height:30px;line-height:30px}.section-body{margin-top:10px}.note{font-size:12px;line-height:1.6;color:var(--hm-muted)}.pending{color:var(--hm-estimated)}.plan-conflicts{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border:1px solid color-mix(in srgb,var(--hm-estimated) 45%,var(--hm-line));border-radius:10px}.status{font-size:12px;line-height:1.6;padding:10px;margin-top:10px;background:color-mix(in srgb,var(--hm-estimated) 14%,var(--hm-bg));border-radius:9px}.status:empty{display:none}.check{display:flex;align-items:flex-start;gap:9px;font-size:12px;line-height:1.6;margin-top:10px}.controls{display:flex;flex-direction:column;gap:9px;margin-top:10px}.control-row{display:grid;grid-template-columns:1fr 1fr 1.2fr auto;gap:7px;align-items:end;padding:9px;background:var(--hm-surface);border-radius:8px}.room-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto auto;gap:7px;align-items:end;padding:9px;background:var(--hm-surface);border-radius:8px;margin-bottom:6px}.room-row .note{align-self:center}fieldset.mode{border:1px solid var(--hm-line);border-radius:8px;margin:10px 0;padding:8px 12px}.control-row button{padding:8px}.preview{padding:12px;margin-top:12px;border:1px solid var(--hm-line);border-radius:9px;background:var(--hm-surface)}.preview ul{padding-left:20px;font-size:12px;line-height:1.7}.file{font-size:12px}.readonly{font-size:11px;color:var(--hm-muted)}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}@media(max-width:580px){.editor{padding:10px}.grid{grid-template-columns:1fr}.full{grid-column:auto}.control-row{grid-template-columns:1fr 1fr}.room-row{grid-template-columns:1fr auto auto auto}.room-row .note{grid-column:1/-1}.control-row label:nth-child(3){grid-column:1/-1}.control-row button{grid-column:2;justify-self:end}.toolbar button{flex:1}.actions button{flex:1}.section{padding:10px}}`;
/** 0.14 · the controls of a symbol and «Agregar un control». */
const controlPickerStyles = `.ctl-list{display:grid;gap:6px}.ctl-row{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:6px 10px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);color:var(--hm-ink);font:inherit;text-align:left}
.ctl-row>hm-icon{--mdc-icon-size:20px;color:var(--hm-brand);flex:none}.ctl-name{flex:1;min-width:0;display:grid}.ctl-name b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctl-name small{font-size:12px;color:var(--hm-muted)}
.ctl-row.on{border-color:var(--hm-brand);background:color-mix(in srgb,var(--hm-brand) 8%,var(--hm-surface))}
.ctl-add{display:flex;align-items:center;justify-content:center;gap:6px;min-height:40px;border:1px dashed var(--hm-line);border-radius:12px;background:transparent;color:var(--hm-brand);font:inherit;font-weight:500}.ctl-add hm-icon{--mdc-icon-size:18px}
.ctl-pick{display:grid;gap:8px;padding:10px;border:1px solid var(--hm-line);border-radius:14px;background:var(--hm-surface-2)}.ctl-pick-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.ctl-pick-head b{font-weight:500}.ctl-mark{--mdc-icon-size:18px;color:var(--hm-brand);flex:none}.ctl-row:not(.on) .ctl-mark{color:var(--hm-muted)}.ctl-search{width:100%;min-height:40px;padding:0 12px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);color:var(--hm-ink);font:inherit}
.ctl-tabs{display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--hm-surface-2)}.ctl-tabs button{flex:1;min-height:34px;border:0;border-radius:9px;background:transparent;color:var(--hm-muted);font:inherit}.ctl-tabs button[aria-selected=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:var(--hm-shadow)}
.ctl-results{display:grid;gap:6px;max-height:min(420px,55vh);overflow:auto}.ctl-group{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--hm-muted);padding-top:6px}`;
const css =
  cssBase +
  controlPickerStyles +
  symbolSheetStyles +
  symbolAlertStyles +
  indicatorsEditorStyles +
  animModuleStyles +
  symbolStyles +
  editorSheetStyles +
  fieldErrorStyles +
  sheetStyles +
  valuesEditorStyles +
  gestureFieldStyles +
  storageStyles;
const option = (value: string, text: string, selected: string) =>
  `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(text)}</option>`;
const input = (name: string, label: string, value: unknown, extra = '') =>
  `<label class="field">${label}<input name="${name}" aria-label="${label}" value="${esc(value)}" ${extra}></label>`;
/** Services a step can call without extra data, with their label. */
const SIMPLE_SERVICES = (): Record<string, string> => ({
  turn_on: t('Encender'),
  turn_off: t('Apagar'),
  toggle: t('Alternar'),
  press: t('Pulsar'),
  open_cover: t('Abrir'),
  close_cover: t('Cerrar'),
  stop_cover: t('Detener'),
});
function value(form: FormData, name: string): string {
  const item = form.get(name);
  if (item !== null && typeof item !== 'string') throw new Error(t('El formulario debe contener texto.'));
  return (item ?? '').trim();
}

/** A whole-home JSON replaces what is saved; say what would go before it can be applied. */
function importLossNote(losses: ReturnType<typeof importLosses>): string {
  if (!losesData(losses)) return '';
  const line = (text: string, names: readonly string[]) =>
    names.length ? `<li>${esc(text)}: ${names.map(esc).join(', ')}</li>` : '';
  const count = (text: string, value: number) => (value ? `<li>${esc(text)}: ${value}</li>` : '');
  return `<div class="note pending import-losses"><strong>${esc(t('Este archivo reemplaza todo el hogar, no sólo el dibujo.'))}</strong><ul>${line(t('Perderían su vínculo con Home Assistant'), losses.unlinked)}${line(t('Perderían sus avisos'), losses.alerts)}${count(t('Acciones que se pierden'), losses.actions)}${count(t('Paneles que se pierden'), losses.panels)}${line(t('Espacios que aparecen'), losses.roomsBack)}</ul><p>${esc(t('Para cambiar sólo el dibujo, importá el SVG. Para aplicar este archivo, exportá antes una copia actual.'))}</p></div>`;
}

/** Configuration-only editor. It never calls an HA action or interprets an imported command. */
/** New devices without an entity get a kind that matches their category. */
const CATEGORY_KIND: Record<Category, Device['kind']> = {
  switch: 'switch',
  equipment: 'appliance',
  remote: 'other',
  meter: 'sensor',
  plant: 'plant',
  alert: 'sensor',
  presence: 'sensor',
  infrastructure: 'infra',
};
function categoryInfo(category: Category): { label: string; icon: string } {
  return {
    switch: { label: t('Interruptor'), icon: 'mdi:lightbulb-outline' },
    equipment: { label: t('Equipo'), icon: 'mdi:air-conditioner' },
    remote: { label: t('Control remoto'), icon: 'mdi:remote' },
    meter: { label: t('Medidor'), icon: 'mdi:gauge' },
    plant: { label: t('Planta'), icon: 'mdi:sprout-outline' },
    alert: { label: t('Alerta'), icon: 'mdi:alert-outline' },
    presence: { label: t('Presencia'), icon: 'mdi:motion-sensor' },
    infrastructure: { label: t('Infraestructura'), icon: 'mdi:router-network' },
  }[category];
}

export class HomeManagerEditor extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' });
  private config?: CardConfig;
  private _hass?: Hass;
  private _selectedDeviceId: string | null = null;
  private _embedded = false;
  private adding = false;
  /** What the new-device sheet held when it opened: Cancel asks only after a change. */
  private newFingerprint = '';
  private allowFixedPosition = false;
  private openedConfiguration?: Configuration;
  private previewQueued = false;
  private previewFingerprint = '';
  private expanded = false;
  private handleDrag?: { id: number; y: number };
  private skipHandleClick = false;
  private actionId = '';
  private panelId = '';
  private panelRows: NativePanel['controls'] = [];
  private surface: 'device' | 'add' | 'settings' | null = null;
  private fromEntity = false;
  private importGeneration = 0;
  private imported?: {
    configuration: Configuration;
    summary: ReturnType<typeof summarizeImport>;
    losses: ReturnType<typeof importLosses>;
    viewBoxChanged: boolean;
    backedUp: boolean;
    from: Box;
    to: Box;
    missingZones: string[];
    newZones: string[];
    positionMode: PositionMode;
    spatial?: boolean;
  };
  private openSections = new Set<string>();
  /** The plan settings page section in view (CP9b). */
  private panelsView?: Panels23El;
  /** The automations and timers Panels' preview shows; ★ «In Now» changes the plan's pins. */
  private panelsLive?: LiveAutos;
  private planViewsEditor?: PlanViewsEditor;
  private settingsSection: SettingsSection = 'rooms-section';
  /** On a phone, Settings first lists its sections (#70). */
  private settingsView: 'list' | 'section' = 'section';
  /** 0.14 · «Editar control» opened from a symbol: ← goes back to that symbol, not to the menu. */
  private designerFromSymbol = false;
  /** The notebook's slide for the next paint: into a section or back to the list. */
  private settingsSlide: 'fwd' | 'back' | '' = '';
  /** The HomeManager sidebar panel's homes, when the card runs inside it. */
  appContext?: AppShellContext;
  private _planDirty = false;
  /** Settings shows Guardar only with unsaved changes (#70). */
  set planDirty(value: boolean) {
    this._planDirty = value;
    const save = this.root.querySelector<HTMLButtonElement>('[data-command=settings-save]');
    if (save) save.hidden = !value;
  }
  /** Set by the card: what a space's window shows about its geometry, and drawing a new space. */
  roomView?: (id: string) => RoomViewChoices | undefined;
  editZones?: () => void;
  /** Conectar mi casa: what each space was given, and the devices ticked to add. */
  private connectChoices: Record<string, string> = {};
  private connectPicked = new Set<string>();
  /** Areas created here, until the registry reports them. */
  private connectCreated: Record<string, { name?: string }> = {};
  private connectBusy = false;
  /** Set by the card: reviews the home's linked drawing. */
  linkedReview?: () => void;
  private linked?: LinkedPlanStatus | null;
  /** Card config that points at an integration home: {type, card_id, home_id, title?}. */
  private homeConfig?: { type: string; card_id: string; home_id: string; title?: string };
  private homes?: HomeSummary[];
  private migrating = false;
  /** Survives the asynchronous re-render that follows the homes list refresh. */
  private homeMessage = '';
  /** Integration home this editor belongs to (set by the card): enables plan history. */
  homeId?: string;
  private plans?: { plan_id: string; created_at: string; bytes: number; revision: number }[];
  constructor() {
    super();
    useBindingComponents(this.root);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('click', async event => {
      const target = (event.target as Element).closest<HTMLElement>('[data-settings]');
      if (!target) return;
      const section = target.dataset.settings as SettingsSection;
      // 0.14: the control editor keeps a draft; leaving it with changes asks first.
      if (
        this.settingsSection === 'designer-section' &&
        section !== 'designer-section' &&
        !(await this.controlDesigner.confirmLeave())
      )
        return;
      // 0.13: Controls is its own page beside the plan, with ← back to this menu.
      if (section === 'controls-section') {
        this.dispatchEvent(
          new CustomEvent('homemanager-shell-command', {
            detail: { command: 'rf', from: 'settings' },
            bubbles: true,
            composed: true,
          }),
        );
        return;
      }
      this.designerFromSymbol = false;
      this.settingsSection = section;
      this.settingsView = 'section';
      this.settingsSlide = 'fwd';
      this.render();
    });
    this.root.addEventListener('pointerdown', event => this.dragRoom(event as PointerEvent));
    this.root.addEventListener('homemanager-storage-share', event => {
      this.storageShare = (event as CustomEvent<number>).detail;
    });
    this.root.addEventListener('input', event => {
      const target = event.target as HTMLInputElement;
      if (target.dataset.attNum) this.attachedInput(target, false);
    });
    this.root.addEventListener('change', event => {
      const target = event.target as HTMLInputElement;
      if (target.dataset.attNum || target.dataset.attColor || target.hasAttribute('data-att-grow'))
        this.attachedInput(target, true);
      // 0.14 · N: «On the plan» per piece of the control.
      if (target.dataset.attachedToggle) this.toggleAttached(target.dataset.attachedToggle, target.checked);
      // 0.14 · N: «Learned remote» for the chosen way of sending.
      if (target.dataset.controlRemote)
        this.setControlField(target.dataset.controlRemote === 'ir' ? 'irRemoteId' : 'remoteId', target.value);
    });
    this.root.addEventListener('change', event => {
      const target = event.target as HTMLElement;
      if (target.dataset.saField || target.dataset.saColor) this.alertsEvent(target);
    });
    this.root.addEventListener('input', event => {
      const search = event.target as HTMLInputElement;
      if (!search.hasAttribute('data-add-search')) return;
      const query = search.value.trim().toLowerCase();
      let shown = 0;
      for (const row of this.root.querySelectorAll<HTMLElement>('.addbody [data-add-name]')) {
        row.hidden = !!query && !row.dataset.addName!.includes(query);
        if (!row.hidden) shown++;
      }
      for (const group of this.root.querySelectorAll<HTMLElement>('.addbody .adg'))
        group.hidden = ![...group.querySelectorAll<HTMLElement>('[data-add-name]')].some(row => !row.hidden);
      const none = this.root.querySelector<HTMLElement>('[data-add-none]');
      if (none) none.hidden = shown > 0;
    });
    this.root.addEventListener('change', this.onChange);
    this.root.addEventListener('submit', this.onSubmit);
    this.root.addEventListener('input', event => {
      const target = event.target as HTMLElement;
      if (target.hasAttribute('data-fx-test')) {
        this.fxEvent(target, true);
        return;
      }
      if (target.dataset.ctl !== undefined || target.dataset.sheet) this.onChange(event);
      this.schedulePreview();
    });
    this.root.addEventListener('change', () => this.schedulePreview());
    this.root.addEventListener('click', () => this.schedulePreview());
    this.root.addEventListener('pointerdown', event => {
      if (!(event instanceof PointerEvent)) return;
      const handle = (event.target as Element).closest<HTMLElement>('.sheet-handle');
      if (!handle) return;
      this.handleDrag = { id: event.pointerId, y: event.clientY };
      handle.setPointerCapture(event.pointerId);
    });
    this.root.addEventListener('pointerup', event => {
      if (!(event instanceof PointerEvent) || !this.handleDrag || this.handleDrag.id !== event.pointerId) return;
      const distance = event.clientY - this.handleDrag.y;
      this.handleDrag = undefined;
      if (Math.abs(distance) > 24) {
        this.skipHandleClick = true;
        this.setExpanded(distance < 0);
      }
    });
    this.root.addEventListener('pointercancel', () => (this.handleDrag = undefined));
    this.root.addEventListener('keydown', event => {
      const grip = (event.target as Element).closest?.<HTMLElement>('[data-room-grip]');
      const key = (event as KeyboardEvent).key;
      if (grip && (key === 'ArrowUp' || key === 'ArrowDown')) {
        event.preventDefault();
        this.reorderRoom(grip.dataset.roomGrip!, key === 'ArrowUp' ? -1 : 1);
        return;
      }
      // Esc first closes an open help or icon chooser, not the sheet.
      const helpOpen =
        [...this.root.querySelectorAll('homemanager-help-tip, homemanager-icon-picker')].some(tip =>
          tip.shadowRoot?.querySelector(':popover-open'),
        ) || event.composedPath().some(node => (node as Element).localName === 'homemanager-icon-picker');
      if (
        (event as KeyboardEvent).key === 'Escape' &&
        !helpOpen &&
        !this.root.querySelector('dialog[open]') &&
        this.surface
      ) {
        event.stopPropagation();
        if (this.adding) {
          // The same Esc would otherwise close the question it opens.
          event.preventDefault();
          setTimeout(() => void this.cancelNew());
        } else
          void this.leaveDesigner().then(leave => {
            if (!leave) return;
            this.designerFromSymbol = false;
            this.closeSurface();
          });
      }
    });
    this.root.addEventListener(
      'toggle',
      event => {
        const target = event.target as HTMLDetailsElement;
        if (!target.isConnected) return;
        if (target.id) target.open ? this.openSections.add(target.id) : this.openSections.delete(target.id);
      },
      true,
    );
  }
  setConfig(config: CardConfig): void {
    if (config.home_id && config.configuration === undefined) {
      // HA's card editor dialog for an integration-backed card: the plan is edited
      // in the card or the HomeManager panel, never copied into the dashboard.
      this.homeConfig = {
        type: config.type,
        card_id: config.card_id,
        home_id: config.home_id,
        ...(config.title ? { title: config.title } : {}),
      };
      this.config = undefined;
      this.render();
      void this.refreshHomes();
      return;
    }
    this.homeConfig = undefined;
    this.homeMessage = '';
    // A V1 document is upgraded in the draft; its legacy card-level room_labels seed the space names.
    const next = {
      ...clone(config),
      configuration: validateConfiguration(
        persistentConfiguration(
          migrateConfiguration<Configuration>(config.configuration, { roomLabels: config.room_labels }),
        ),
        { allowPending: true },
      ),
    };
    if (this.config && JSON.stringify(this.config) === JSON.stringify(next)) return;
    this.config = next;
    this.openedConfiguration = undefined;
    if (
      !this._embedded &&
      (!this._selectedDeviceId ||
        !next.configuration.catalog.devices.some(device => device.id === this._selectedDeviceId))
    )
      this._selectedDeviceId = next.configuration.catalog.devices[0]?.id ?? null;
    this.render();
  }
  set hass(hass: Hass) {
    if (typeof hass.themes?.darkMode === 'boolean') this.dataset.theme = hass.themes.darkMode ? 'dark' : 'light';
    setLanguage(languageFromHass(hass));
    const first = !this._hass;
    this._hass = hass;
    this.automationsView?.setHass(hass);
    const picker = this.root.querySelector<DevicePicker>('homemanager-device-picker');
    if (picker) picker.hass = hass;
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    const summary = this.root.querySelector('[data-binding-summary]');
    if (form && summary) {
      const data = new FormData(form),
        entityId = value(data, 'entityId') || null,
        deviceId = value(data, 'deviceId'),
        readings = value(data, 'readings');
      const nextSummary = this.bindingSummary({
        entityId,
        ...(deviceId ? { deviceId } : {}),
        ...(readings ? { readings: JSON.parse(readings) } : {}),
      } as Device['bindings']);
      if (summary.innerHTML !== nextSummary) {
        summary.innerHTML = nextSummary;
        this.wirePickers();
      }
    }
    if (first) this.loadRemotes();
    for (const picker of this.root.querySelectorAll<HTMLElement>('homemanager-icon-picker'))
      picker.dataset.theme = this.dataset.theme ?? '';
    if (first && (this.homeConfig || integrationAvailable(hass))) {
      void this.refreshHomes();
      if (this.config && !this._embedded) this.render();
    }
  }
  get hass(): Hass | undefined {
    return this._hass;
  }
  set selectedDeviceId(id: string | null) {
    this.selectDevice(id);
  }
  /** A different symbol cannot silently discard an invalid field. */
  selectDevice(id: string | null): boolean {
    if (id === this._selectedDeviceId && (id === null || this.surface === 'device')) return true;
    let reverted: string | undefined;
    if (id !== this._selectedDeviceId && !this.flushDevice()) {
      // A new symbol still asks to be finished; anything else never traps the person (0.13):
      // the symbol with an error goes back to what it was, and the next one opens.
      if (this.adding || !id) return false;
      reverted = this.device()?.display.label;
      this.revertDevice();
    }
    this.surface = id ? 'device' : null;
    this._selectedDeviceId = id;
    this.adding = false;
    this.allowFixedPosition = false;
    this.sheet = undefined;
    this.openedConfiguration = this.config ? clone(this.configuration) : undefined;

    this.render();
    if (reverted) this.notice(t('Los cambios de {name} tenían un error y no se aplicaron.', { name: reverted }));
    return true;
  }
  get selectedDeviceId(): string | null {
    return this._selectedDeviceId;
  }
  set embedded(value: boolean) {
    if (this._embedded === value) return;
    this._embedded = value;
    this.toggleAttribute('embedded', value);
    this.render();
  }
  get embedded(): boolean {
    return this._embedded;
  }
  get surfaceMode(): 'device' | 'add' | 'settings' | null {
    return this.surface;
  }
  /** 0.15 (mockup v18): the control editor takes the whole work area, its control in the middle. */
  get designing(): boolean {
    return this.surface === 'settings' && this.settingsView === 'section' && this.settingsSection === 'designer-section';
  }
  get sheetExpanded(): boolean {
    return this.expanded;
  }
  setNarrow(narrow: boolean): void {
    this.dataset.narrow = String(narrow);
  }
  /** Layers shown outside edit mode, so the sheet can say if this symbol is hidden (#93). */
  visibleLayers?: ReadonlySet<string>;
  /** Redraws the colour row after a palette change, keeping the colour chosen. */
  private refreshColors(): void {
    const row = this.root.querySelector<HTMLElement>('#device-form .look-row.top');
    const color = this.root.querySelector<HTMLInputElement>('#device-form [name=color]')?.value ?? '';
    const device = this.device();
    if (!row) return;
    const probe = device ? { ...device, display: { ...device.display, color: color || undefined } } : undefined;
    row.outerHTML = this.colorFields(probe as Device | undefined);
  }
  /** 0.13: an icon button drawn with the full icon set; its name is the tooltip. */
  private ib(command: string, label: string, icon: string, extra = ''): string {
    return `<button type="button" class="ib" data-command="${esc(command)}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}><hm-icon icon="${esc(icon)}" aria-hidden="true"></hm-icon></button>`;
  }
  /** Colour (0.13): a palette of ten, another colour, and the person's own palette. */
  private colorFields(device?: Device): string {
    const current = device?.display.color ?? '';
    const name = paletteName();
    const swatches = paletteColors(name)
      .map(
        color =>
          `<button type="button" class="sw" data-command="color-palette" data-color-value="${color}" style="--c:${color}" aria-pressed="${color.toLowerCase() === current.toLowerCase()}" aria-label="${esc(t('Color {n}', { n: color }))}" title="${color}"></button>`,
      )
      .join('');
    const names = PALETTE_NAMES.map(([id, label]) => option(id, t(label), name)).join('');
    const mine =
      name === 'mine' ? this.ib('palette-remove', t('Quitar este color de Mi paleta'), 'mdi:minus-circle-outline') : '';
    return `<div class="look-row lab top" title="${esc(t('Color'))}"><hm-icon icon="mdi:palette" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Color'))}</span><details class="colpick"${this.openSections.has('colpick') ? ' open' : ''}><summary class="colbtn" title="${esc(t('Abrir los colores'))}"><span class="cdot${current ? '' : ' auto'}" style="${current ? `background:${esc(current)}` : ''}"></span><span>${esc(current || t('Automático'))}</span><hm-icon icon="mdi:chevron-down" aria-hidden="true"></hm-icon></summary><div class="subpanel"><div class="palsel"><select data-palette aria-label="${esc(t('Paleta'))}">${names}</select>${this.ib('palette-add', t('Agregar este color a Mi paleta'), 'mdi:plus-circle-outline')}${mine}</div><div class="swatches" role="group" aria-label="${esc(t('Paleta'))}">${swatches}<label class="sw custom" title="${esc(t('Otro color'))}"><input type="color" data-color value="${esc(current || paletteColors(name)[0])}" aria-label="${esc(t('Otro color'))}"></label>${this.ib('color-auto', t('Automático'), 'mdi:auto-fix', `aria-pressed="${!current}"`)}</div></div></details><input type="hidden" name="color" value="${esc(current)}"></div>`;
  }
  /** Free size, transparency and shape (#93). Written only when touched: old plans stay the same.
   * 0.13: a slider and its % side by side; shapes as drawings. */
  private lookFields(device?: Device): string {
    const scale = device?.display.scale ?? ({ s: 0.8, m: 1, l: 1.25 } as const)[device?.display.size ?? 'm'];
    const opacity = device?.display.opacity ?? 100;
    const shape = device?.display.shape ?? '';
    const shapes: [string, string][] = [
      ['', t('Según el tipo')],
      ['circle', t('Círculo')],
      ['pill', t('Píldora')],
      ['dot', t('Punto chico')],
      ['icon', t('Sólo el icono')],
    ];
    const row = (
      name: string,
      icon: string,
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
      percent: boolean,
      touched: boolean,
    ) =>
      `<div class="look-row lab" title="${esc(label)}"><hm-icon icon="${icon}" aria-hidden="true"></hm-icon><span class="rl">${esc(label)}</span><input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}"${touched ? ' data-touched' : ''}><label class="num"><input type="number" data-mirror="${name}" min="${percent ? min * 100 : min}" max="${percent ? max * 100 : max}" step="${percent ? step * 100 : step}" value="${Math.round(percent ? value * 100 : value)}" aria-label="${esc(t('{name} en %', { name: label }))}"><span>%</span></label></div>`;
    const room = row(
      'roomScale',
      'mdi:crop-free',
      t('Tamaño en la vista por espacio'),
      0.5,
      2.5,
      0.05,
      device?.display.roomScale ?? (this.configuration.symbolSizes ?? DEFAULT_SIZES).room,
      true,
      device?.display.roomScale !== undefined,
    );
    const icons: Record<string, string> = {
      '': 'mdi:auto-fix',
      circle: 'mdi:circle-outline',
      pill: 'mdi:pill',
      dot: 'mdi:circle-small',
      icon: 'mdi:circle-off-outline',
    };
    const shapeButtons = shapes
      .map(([value, label]) =>
        this.ib(
          'shape-pick',
          label,
          icons[value],
          `data-shape-value="${value}" role="radio" aria-checked="${value === shape}"`,
        ),
      )
      .join('');
    return `<div class="look-fields">${row('scale', 'mdi:resize', t('Tamaño'), 0.5, 2.5, 0.05, scale, true, device?.display.scale !== undefined)}${room}${row('opacity', 'mdi:circle-opacity', t('Opacidad del fondo'), 0, 100, 5, opacity, false, device?.display.opacity !== undefined)}<div class="look-row lab"><hm-icon icon="mdi:shape-outline" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Forma'))}</span><div class="seg" role="radiogroup" aria-label="${esc(t('Forma'))}">${shapeButtons}</div><input type="hidden" name="shape" value="${esc(shape)}"></div></div>`;
  }
  /** F1 (mockup v18): Look as a module: size, size per space, opacity, shape, style and colour. */
  private lookModule(device?: Device): string {
    const scale = device?.display.scale ?? ({ s: 0.8, m: 1, l: 1.25 } as const)[device?.display.size ?? 'm'];
    const shapes: Record<string, string> = {
      '': t('Según el tipo'),
      circle: t('Círculo'),
      pill: t('Píldora'),
      dot: t('Punto chico'),
      icon: t('Sólo el icono'),
    };
    const style = device?.display.style;
    const summary = `${Math.round(scale * 100)} % · ${shapes[device?.display.shape ?? '']} · ${t(STYLE_NAMES[style ?? globalControlStyle()])}${style ? '' : ` (${t('general')})`}`;
    const title = `<hm-icon class="module-icon" icon="mdi:palette-outline" aria-hidden="true"></hm-icon><span class="module-text"><span class="module-name">${esc(t('Aspecto'))}</span><span class="module-sum">${esc(summary)}</span></span>`;
    return `<div class="module-card look-card">${this.section('module-look', title, this.lookFields(device) + this.styleField(device) + this.colorFields(device), MODULE_HELP.look)}</div>`;
  }
  private styleField(device?: Device): string {
    const value = device?.display.style ?? '';
    const swatch = (style: string) =>
      `<span class="stp-sw st-${style}"><i></i><i></i></span>`;
    const choices = ['', ...CONTROL_STYLES]
      .map(style => {
        const name = style ? t(STYLE_NAMES[style as keyof typeof STYLE_NAMES]) : t('Como el general');
        return `<button type="button" class="stp2${style ? '' : ' inh'}" data-command="style-pick" data-style-value="${style}" role="radio" aria-checked="${style === value}" aria-label="${esc(name)}" title="${esc(name)}">${swatch(style || globalControlStyle())}${style ? '' : '<i class="inh-mark"><hm-icon icon="mdi:link-variant" aria-hidden="true"></hm-icon></i>'}</button>`;
      })
      .join('');
    const name = value
      ? t(STYLE_NAMES[value as keyof typeof STYLE_NAMES])
      : `${t('Como el general')} · ${t(STYLE_NAMES[globalControlStyle()])}`;
    return `<div class="look-row lab" title="${esc(t('Estilo'))}"><hm-icon icon="mdi:palette" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Estilo'))}</span><div class="stpick2" role="radiogroup" aria-label="${esc(t('Estilo'))}">${choices}<span class="stp2-n">${esc(name)}</span></div><input type="hidden" name="symStyle" value="${esc(value)}"></div>`;
  }
  private lookChange(data: FormData, previous?: Device): Partial<Device['display']> {
    const touched = (name: string) =>
      !!this.root.querySelector(`#device-form [name=${name}][data-touched]`) ||
      previous?.display[name as 'scale' | 'opacity' | 'roomScale'] !== undefined;
    const look: Partial<Device['display']> = {};
    const scale = Number(value(data, 'scale'));
    if (touched('scale') && Number.isFinite(scale)) look.scale = Math.min(2.5, Math.max(0.5, scale));
    const roomScale = Number(value(data, 'roomScale'));
    if (touched('roomScale') && data.has('roomScale') && Number.isFinite(roomScale))
      look.roomScale = Math.min(2.5, Math.max(0.5, roomScale));
    const opacity = Number(value(data, 'opacity'));
    if (touched('opacity') && Number.isFinite(opacity)) look.opacity = Math.min(100, Math.max(0, opacity));
    const shape = value(data, 'shape');
    if (['circle', 'pill', 'dot', 'icon'].includes(shape))
      look.shape = shape as NonNullable<Device['display']['shape']>;
    const symStyle = value(data, 'symStyle');
    if ((CONTROL_STYLES as string[]).includes(symStyle)) look.style = symStyle as NonNullable<Device['display']['style']>;
    return look;
  }
  /** Settings › Screens › Size and initial view (#94). */
  /** Size and initial view (0.13): a switch, sliders with their value, the initial view
   * as icons; what each does is in its tooltip. */
  private viewBody(): string {
    // A6 (mockup v18): sizes as named rows; the initial view as a card that says how the plan opens.
    const sizes = this.configuration.symbolSizes;
    const shown = sizes ?? DEFAULT_SIZES;
    const slider = (key: keyof typeof shown, label: string, icon: string) =>
      `<div class="look-row size-row" title="${esc(label)}"><hm-icon icon="${icon}" aria-hidden="true"></hm-icon><span class="rl">${esc(label)}</span><input type="range" min="0.5" max="2.5" step="0.05" data-size-key="${key}" value="${shown[key]}" aria-label="${esc(label)}"${sizes ? '' : ' disabled'}><output>${Math.round(shown[key] * 100)} %</output></div>`;
    const initial = this.configuration.initialView;
    const local = this.localInitial;
    const growth = `<label class="switch-row" title="${esc(t('Apagado, todos los símbolos tienen siempre el mismo tamaño, como hasta ahora. Cada símbolo puede tener sus propios valores en su ficha.'))}"><hm-icon icon="mdi:magnify-plus-outline" aria-hidden="true"></hm-icon><span>${esc(t('Que los símbolos cambien de tamaño con el zoom'))}</span><input type="checkbox" role="switch" data-sizes-on${sizes ? ' checked' : ''}></label>`;
    const help = (text: string) => helpTip(t('Ayuda'), text);
    const state = initial ? t('El plano abre en la vista guardada') : t('El plano abre entero');
    const device = local ? t('Este equipo usa su propia vista') : t('Este equipo usa la misma vista');
    const tool = (command: string, label: string, icon: string, disabled = false) =>
      `<button type="button" class="vbtn" data-command="${command}" aria-label="${esc(label)}" title="${esc(label)}"${disabled ? ' disabled' : ''}><hm-icon icon="${icon}" aria-hidden="true"></hm-icon></button>`;
    const view = `<div class="sec">${esc(t('Vista inicial'))}<span class="grow"></span>${help(t('Guardá la vista que tenés ahora en el plano para que siempre abra así. «Sólo en este equipo» sirve para una tableta fija en la pared.'))}</div><div class="viewcard"><span class="vtile"><hm-icon icon="${initial || local ? 'mdi:image-filter-center-focus' : 'mdi:fit-to-screen-outline'}" aria-hidden="true"></hm-icon></span><span class="vtx"><b>${esc(state)}</b><span>${esc(device)}</span></span></div><div class="vtools">${tool('view-save', t('Guardar la vista actual como inicial'), 'mdi:content-save-outline')}${tool('view-save-local', t('Sólo en este equipo'), 'mdi:monitor')}${tool('view-clear', t('Quitar vista inicial'), 'mdi:delete-outline', !initial)}${tool('view-clear-local', t('Olvidar la de este equipo'), 'mdi:monitor-off', !local)}</div>`;
    return `<div class="sec">${esc(t('Tamaño de los símbolos'))}<span class="grow"></span>${help(t('Cuánto crecen los símbolos al acercar el plano: en la casa entera, en la vista de un espacio, y sus límites.'))}</div>${growth}<div class="look-fields">${slider('house', t('Casa entera'), 'mdi:home-outline')}${slider('room', t('Vista por espacio'), 'mdi:crop-free')}${slider('min', t('Mínimo'), 'mdi:arrow-collapse')}${slider('max', t('Máximo'), 'mdi:arrow-expand')}</div>${view}`;
  }
  /** Set by the card: which image of the plan shows in this browser ('' = the original). */
  planChoice = '';
  /** Set by the card: this screen has its own initial view. */
  localInitial = false;
  refreshView(local: boolean): void {
    this.localInitial = local;
    this.render();
  }


  /** Next to the symbol › what the device can do, one tap from a shortcut (#96). */
  private shortcutsBody(device?: Device): string {
    return this.shortcutsList(device) + (device ? this.attachedBlock(device) : '');
  }
  // 0.13: pieces of the control pinned next to the symbol ------------------
  private attachedChosen?: string;
  private attachedAdding = false;
  /** The card chose a piece on the plan: its numbers show here. */
  chooseAttached(id: string): void {
    const open = this.root.querySelector<HTMLDetailsElement>('details#device-controls-section')?.open;
    if (this.attachedChosen === id && open) return;
    this.attachedChosen = id;
    this.attachedAdding = false;
    // 0.14 · N: its numbers are in Control › «On the plan»: that module opens.
    this.openSections.add('device-controls-section');
    this.render();
    requestAnimationFrame(() => this.openSection('device-controls-section'));
  }
  /** While a piece is dragged on the plan, the same numbers move here. */
  showAttachedNumbers(item: AttachedPiece): void {
    for (const key of ['w', 'h'] as const) {
      const input = this.root.querySelector<HTMLInputElement>(`[data-att-num="${key}"]`);
      const output = this.root.querySelector<HTMLElement>(`[data-att-out="${key}"]`);
      if (input) input.value = String(item[key]);
      if (output) output.textContent = String(item[key]);
    }
  }
  /** The control whose pieces can be pinned: its RF remote, its IR remote or its own design. */
  private attachable(device: Device): {
    pieces: RfWidget[];
    buttons: { id: string; name: string; icon?: string | null }[];
    values?: () => Record<string, { state: string; attributes?: Record<string, unknown> }>;
  } {
    const entity = device.bindings.entityId ? this._hass?.states[device.bindings.entityId] : undefined;
    const fromEntity = entity?.attributes?.homemanager_remote ?? entity?.attributes?.homemanager_remote_button;
    const rfId = device.bindings.remoteId ?? (typeof fromEntity === 'string' ? fromEntity : null);
    const fromIr = entity?.attributes?.homemanager_ir_remote;
    const irId = device.bindings.irRemoteId ?? (typeof fromIr === 'string' ? fromIr : null);
    const rfRemote = rfId ? this.remotes.find(item => item.id === rfId) : undefined;
    const irRemote = !rfRemote && irId ? this.irRemotes?.find(item => item.id === irId) : undefined;
    let remote: Parameters<typeof layoutOf>[0] = rfRemote ?? (irRemote ? drawIr(irRemote) : designRemote(device, this.configuration));
    let values: (() => Record<string, { state: string; attributes?: Record<string, unknown> }>) | undefined;
    if (!rfRemote && !irRemote && !device.bindings.layout?.length && device.bindings.entityId) {
      const entityId = device.bindings.entityId;
      const ha = haPieces(entityId, entity);
      if (ha) {
        remote = ha.remote;
        values = () => haReadings(haPieces(entityId, this._hass?.states[entityId])?.controls ?? []);
      }
    }
    return {
      pieces: layoutOf(remote).filter(piece => !['canvas', 'separator'].includes(piece.type)),
      buttons: remote.buttons,
      values,
    };
  }
  private attachedBlock(device: Device): string {
    const { pieces, buttons } = this.attachable(device);
    const attached = device.display.attached ?? [];
    // '' is «none open» (closed with ⌃); anything else unknown falls back to the first.
    if (this.attachedChosen !== '' && !attached.some(item => item.id === this.attachedChosen))
      this.attachedChosen = attached[0]?.id;
    return attachedBody({
      attached,
      pieces,
      buttons,
      chosen: this.attachedChosen,
      adding: this.attachedAdding,
      editable: !!this.appContext,
    });
  }
  /** A piece of the control goes on the plan next to the symbol, or leaves it. */
  private toggleAttached(pieceId: string, on: boolean): void {
    const device = this.device();
    const piece = device && this.attachable(device).pieces.find(item => item.id === pieceId);
    if (!piece) return;
    if (!on) {
      this.editAttached(list => list.filter(item => item.piece !== pieceId));
      this.keepInView(pieceId);
      return;
    }
    this.editAttached(list => {
      if (list.length >= MAX_ATTACHED) return list;
      const item = newAttached(list, piece);
      this.attachedChosen = item.id;
      return [...list, item];
    });
    this.dispatchEvent(
      new CustomEvent('homemanager-attached-choose', { bubbles: true, composed: true, detail: this.attachedChosen }),
    );
    this.keepInView(pieceId);
  }
  /** After a redraw, the row just switched stays where the finger was (the phone sheet went back up). */
  private keepInView(pieceId: string): void {
    const show = () =>
      this.root
        .querySelector(`[data-attached-toggle="${CSS.escape(pieceId)}"]`)
        ?.closest('.att-row')
        ?.scrollIntoView({ block: 'center' });
    requestAnimationFrame(() => requestAnimationFrame(show));
  }
  /** One change of a pinned piece, saved in the draft (one undo step). */
  private editAttached(change: (list: AttachedPiece[]) => AttachedPiece[]): void {
    const device = this.device();
    if (!device || !this.flushDevice()) return;
    const next = clone(this.configuration);
    const d = next.catalog.devices.find(item => item.id === device.id)!;
    const list = change(structuredClone(d.display.attached ?? []));
    if (list.length) d.display.attached = list;
    else delete d.display.attached;
    this.emit(next);
    this.render();
  }
  private attachedInput(target: HTMLInputElement, commit: boolean): void {
    const device = this.device();
    const item = device?.display.attached?.find(entry => entry.id === this.attachedChosen);
    if (!device || !item) return;
    const key =
      target.dataset.attNum ?? target.dataset.attColor ?? (target.hasAttribute('data-att-grow') ? 'grow' : '');
    if (!key) return;
    const value = target.type === 'checkbox' ? target.checked : target.value;
    const next = changeAttached(item, key, value);
    const output = this.root.querySelector<HTMLElement>(`[data-att-out="${key}"]`);
    if (output) output.textContent = `${target.value}${key === 'opacity' ? ' %' : ''}`;
    if (commit) this.editAttached(list => list.map(entry => (entry.id === item.id ? next : entry)));
    else
      this.dispatchEvent(
        new CustomEvent('homemanager-attached-preview', {
          bubbles: true,
          composed: true,
          detail: { device: device.id, item: next },
        }),
      );
  }
  private shortcutsList(device?: Device): string {
    const actions = device ? deviceActions(device, this._hass) : [];
    const pinned = new Set(device?.display.pinned ?? []);
    const intro = `<p class="note">${esc(t('Hasta {count} atajos junto al símbolo. También se pueden armar en Control.', { count: MAX_SHORTCUTS }))}</p>`;
    if (!actions.length)
      return (
        intro +
        `<p class="note">${esc(t('Este dispositivo no tiene programas ni acciones propias. Elegí atajos de su control en Control.'))}</p>`
      );
    const groups: [DeviceAction['group'], string][] = [
      ['program', t('Programas')],
      ['action', t('Acciones')],
      ['mode', t('Modos')],
    ];
    return (
      intro +
      groups
        .map(([group, title]) => {
          const rows = actions.filter(action => action.group === group);
          if (!rows.length) return '';
          return `<h4>${esc(title)}</h4><div class="shortcut-list">${rows
            .map(action => {
              const on = pinned.has(shortcutId(action));
              const name = action.translate ? t(action.name) : action.name;
              return `<div class="shortcut-row"><hm-icon icon="${esc(action.icon)}" aria-hidden="true"></hm-icon><span>${esc(name)}</span><button type="button" data-command="shortcut-toggle" data-shortcut-key="${esc(action.key)}" aria-pressed="${on}"${!on && pinned.size >= MAX_SHORTCUTS ? ' disabled' : ''}>${esc(on ? t('Quitar atajo') : t('Atajo'))}</button></div>`;
            })
            .join('')}</div>`;
        })
        .join('')
    );
  }
  /** Last storage share seen, so Home status can warn from 80 % (#74, #75). */
  storageShare?: number;
  private homeStatus(): StatusIssue[] {
    const names = new Map(this.actionChoices().map(choice => [choice.id, choice.label]));
    return homeStatus(this.configuration, this._hass, {
      storageShare: this.storageShare,
      ...(this.irRemotes ? { irRemotes: new Set(this.irRemotes.map(item => item.id)) } : {}),
      ...(this.automationActions ? { automationActions: this.automationActions } : {}),
    }).map(issue =>
      issue.kind === 'unused-action' ? { ...issue, name: names.get(issue.actionId) ?? issue.name } : issue,
    );
  }
  /** A Home status button opens the right place (#74). */
  private statusAction(issue: StatusIssue): void {
    switch (issue.kind) {
      case 'unused-action': {
        const next = clone(this.configuration);
        delete next.actions[issue.actionId];
        this.emit(next);
        this.render();
        return;
      }
      case 'unlinked':
      case 'offline':
      case 'unknown-state':
      case 'remote-missing':
        this.closeSurface();
        this.dispatchEvent(
          new CustomEvent('homemanager-select', {
            bubbles: true,
            composed: true,
            detail: { deviceId: issue.deviceId },
          }),
        );
        if (issue.kind !== 'offline' && issue.kind !== 'unknown-state')
          requestAnimationFrame(() =>
            this.openSection(issue.kind === 'unlinked' ? 'device-binding' : 'device-controls-section'),
          );
        return;
      case 'view-image':
        this.openSettings('views-section');
        return;
      case 'rule-target':
        this.openRules();
        return;
      case 'storage':
        this.openSettings('import-section');
        return;
    }
  }
  /** What this symbol does today with nothing chosen (#67): «Automático (abre su pantalla)». */
  private automaticGesture(gesture: 'tap' | 'hold'): string {
    const device = this.device();
    if (!device) return t('Abrir el control completo');
    const probe = { ...device, bindings: { ...device.bindings, [gesture]: undefined } };
    const sensorLike = ['sensor', 'meter', 'equipment', 'infrastructure'].includes(
      presentationOf(device, this._hass).archetype,
    );
    const action = resolveGesture(probe, gesture, this._hass).action;
    const said =
      action === 'legacy' || action === 'control'
        ? t('su acción principal')
        : action === 'panel' && sensorLike && gesture === 'tap'
          ? t('abre su pantalla')
          : t('abre el control completo');
    return t('Automático ({action})', { action: said });
  }
  private valuesDraft?: ValuesDraft;
  /** The linked readings, as the sheet has them now (the binding may have just changed). */
  private valueCandidates(device?: Device): string[] {
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    const entityId = form?.querySelector<HTMLInputElement>('[name=entityId]')?.value ?? device?.bindings.entityId ?? '';
    const raw = form?.querySelector<HTMLInputElement>('[name=readings]')?.value;
    let readings: string[] = device?.bindings.readings ?? [];
    if (raw !== undefined) {
      try {
        readings = raw ? (JSON.parse(raw) as string[]) : [];
      } catch {
        readings = [];
      }
    }
    return [...new Set([entityId, ...readings].filter(Boolean))];
  }
  private fxDraft?: IndicatorDraft;
  /** Indicators (0.13): one change at a time; trying a value repaints only the preview. */
  private fxEvent(target: HTMLElement, live = false): boolean {
    const host = target.closest('.fx-host');
    if (!host || !this.fxDraft) return false;
    const device = this.device();
    const next = indicatorsChange(this.fxDraft, target, this.valueCandidates(device), this._hass);
    if (!next) return true;
    const tried = next.test !== this.fxDraft.test && JSON.stringify(next.list) === JSON.stringify(this.fxDraft.list);
    this.fxDraft = next;
    if (live && tried) {
      const preview = document.createElement('div');
      preview.innerHTML = indicatorsEditor(next, device, this.valueCandidates(device), this._hass);
      host.querySelector('.dos-prev')?.replaceWith(preview.querySelector('.dos-prev')!);
      host.querySelectorAll<HTMLInputElement>('[data-fx-test]').forEach(field => {
        if (field !== target) field.value = String(next.test);
      });
      return true;
    }
    this.paintIndicators();
    if (!tried) this.schedulePreview();
    return true;
  }
  private paintIndicators(): void {
    const host = this.root.querySelector<HTMLElement>('.fx-host');
    if (!host || !this.fxDraft) return;
    const device = this.device();
    host.innerHTML = indicatorsEditor(this.fxDraft, device, this.valueCandidates(device), this._hass);
  }
  private paintValues(): void {
    const host = this.root.querySelector<HTMLElement>('.values-host');
    if (!host || !this.valuesDraft) return;
    const open = [...host.querySelectorAll<HTMLDetailsElement>('details')].map(d => d.open);
    host.innerHTML = valuesEditor(this.valuesDraft, this.valueCandidates(this.device()), this._hass);
    host.querySelectorAll<HTMLDetailsElement>('details').forEach((d, i) => (d.open = open[i] ?? false));
  }
  /** One change in Indicators › values: keep the draft and preview it on the plan. */
  private valuesEvent(target: HTMLElement): boolean {
    if (!this.valuesDraft || !target.closest('.values-host')) return false;
    const next = valuesChange(this.valuesDraft, target);
    if (!next) return true;
    this.valuesDraft = next;
    this.paintValues();
    this.schedulePreview();
    return true;
  }
  /** Opens one module of the sheet, for example to link a device (#76). */
  openSection(id: string): void {
    this.openSections.add(id);
    const section = this.root.querySelector<HTMLDetailsElement>(`details#${CSS.escape(id)}`);
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: 'nearest' });
    section.querySelector<HTMLElement>('summary')?.focus();
  }
  focusFirstField(): void {
    this.root.querySelector<HTMLInputElement>('#device-form [name=label]')?.focus({ preventScroll: true });
  }
  private notifySurface(): void {
    this.dispatchEvent(new CustomEvent('homemanager-editor-surface', { bubbles: true, composed: true }));
  }
  private setExpanded(value: boolean): void {
    this.expanded = value;
    const handle = this.root.querySelector<HTMLElement>('.sheet-handle');
    handle?.setAttribute('aria-expanded', String(value));
    handle?.setAttribute('aria-label', value ? t('Reducir ficha') : t('Ampliar ficha'));
    this.notifySurface();
  }
  private schedulePreview(): void {
    if (this.previewQueued || !this._embedded || this.surface !== 'device' || this.adding) return;
    this.previewQueued = true;
    queueMicrotask(() => {
      this.previewQueued = false;
      if (!this.isConnected || this.surface !== 'device' || this.adding) return;
      const form = this.root.querySelector<HTMLFormElement>('#device-form');
      if (!form?.checkValidity()) return;
      const fingerprint = this.deviceFingerprint();
      if (fingerprint === this.previewFingerprint) return;
      try {
        const { next, device } = this.deviceChange(form);
        const clean = validateConfiguration(persistentConfiguration(next), { allowPending: true });
        if (JSON.stringify(clean) === JSON.stringify(this.configuration)) return;
        this.config = { ...this.config!, configuration: clean };
        this.previewFingerprint = fingerprint;
        const title = this.root.querySelector('.sheet-header h2');
        if (title) title.textContent = device.display.label;
        this.root.querySelector('.sheet-glyph hm-icon')?.setAttribute('icon', device.display.icon);
        this.dispatchEvent(
          new CustomEvent('homemanager-device-preview', {
            bubbles: true,
            composed: true,
            detail: { configuration: clone(clean) },
          }),
        );
      } catch {
        // Incomplete fields stay in the sheet. Never apply or persist an invalid preview.
      }
    });
  }
  /** Explicit confirmation uses the same validation as preview, before a global save or navigation. */
  flushDevice(close = false): boolean {
    if (!this._embedded || this.surface !== 'device') return true;
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    if (!form) return true;
    // A new symbol is created only with Crear: anything else either drops an untouched
    // sheet or asks to finish it, so nothing appears in the draft by accident.
    if (this.adding && !close) {
      if (this.deviceFingerprint() === this.newFingerprint) {
        this.discardNew();
        return true;
      }
      this.notice(t('Tocá Crear o Cancelar para terminar el dispositivo nuevo.'));
      return false;
    }
    if (!showFieldErrors(form)) return false;
    try {
      if (!this.adding && this.deviceFingerprint() === this.previewFingerprint) {
        this.dispatchEvent(new CustomEvent('homemanager-preview-finish', { bubbles: true, composed: true }));
        if (close) this.closeSurface(false);
        return true;
      }
      this.applyDeviceForm(form, close);
      return true;
    } catch (error) {
      this.notice(error instanceof Error ? error.message : String(error));
      return false;
    }
  }
  private deviceFingerprint(): string {
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    return JSON.stringify({
      fields: form ? [...new FormData(form)] : [],
      sheet: this.sheet,
      modules: this.moduleDraft,
      values: this.valuesDraft,
      indicators: this.fxDraft?.list,
      alerts: this.alertDraft,
    });
  }
  private revertDevice(): void {
    if (!this.openedConfiguration || !this._selectedDeviceId) return;
    const next = restoreEditedDevice(this.configuration, this.openedConfiguration, this._selectedDeviceId);
    this.config = { ...this.config!, configuration: next };
    this.sheet = undefined;
    this.alertDraft = alertSettingsDraft(this.device());
    this.allowFixedPosition = false;
    this.render();
    this.dispatchEvent(
      new CustomEvent('homemanager-device-preview', {
        bubbles: true,
        composed: true,
        detail: { configuration: clone(next) },
      }),
    );
    this.focusFirstField();
  }
  getConfiguration(): Configuration | undefined {
    return this.config ? persistentConfiguration(this.config.configuration) : undefined;
  }
  private get configuration(): Configuration {
    if (!this.config) throw new Error(t('Falta la configuración de HomeManager.'));
    return this.config.configuration;
  }
  private device(): Device | undefined {
    return this.configuration.catalog.devices.find(device => device.id === this._selectedDeviceId);
  }
  private notice(message: string): void {
    const status = this.root.querySelector('.status');
    if (status) status.textContent = message;
  }
  private emit(configuration: Configuration): void {
    const clean = validateConfiguration(persistentConfiguration(configuration), { allowPending: true });
    this.root.querySelector<TaskScreen>('.settings-dialog')?.forget();
    this.config = { ...this.config!, configuration: clean };
    this.dispatchEvent(
      new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: clone(this.config) } }),
    );
    this.render();
    this.notice(t('Borrador actualizado. Guardá los cambios para conservarlo.'));
  }
  private section(id: string, title: string, body: string, help?: string): string {
    const ask = help
      ? `<button type="button" class="hq" data-command="module-help" data-help-text="${esc(t(help))}" aria-label="${esc(t('Ayuda'))}" title="${esc(t('Ayuda'))}" aria-expanded="false"><hm-icon icon="mdi:help" aria-hidden="true"></hm-icon></button>`
      : '';
    return `<details class="section${help ? ' has-help' : ''}" id="${id}"${this.openSections.has(id) ? ' open' : ''}><summary>${title}${ask}</summary><div class="section-body">${body}</div></details>`;
  }
  private async refreshHomes(): Promise<void> {
    if (!this._hass || !integrationAvailable(this._hass)) return;
    try {
      this.homes = await listHomes(this._hass);
    } catch {
      this.homes = undefined;
    }
    if (this.homeConfig) this.render();
  }
  private emitCard(config: Record<string, unknown>): void {
    this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config } }));
  }
  private homeForm(): string {
    const home = this.homeConfig!,
      homes = this.homes ?? [];
    const options = [
      ...homes.map(item =>
        option(item.home_id, item.title ? `${item.title} (${item.home_id})` : item.home_id, home.home_id),
      ),
      ...(homes.some(item => item.home_id === home.home_id)
        ? []
        : [option(home.home_id, t('{id} · todavía no existe', { id: home.home_id }), home.home_id)]),
    ].join('');
    return `<style>${css}</style><div class="editor"><h2>HomeManager</h2><p class="note">${esc(t('Esta tarjeta muestra un hogar guardado en la integración HomeManager. El plano, los espacios y los dispositivos se editan con'))} <strong>${esc(t('Editar plano'))}</strong> ${esc(t('en la tarjeta o desde el panel HomeManager; el dashboard sólo guarda la referencia.'))}</p><form id="home-card-form"><div class="grid"><label class="field">${esc(t('Hogar'))}<select name="home_id" aria-label="${esc(t('Hogar'))}">${options}</select></label>${input('title', t('Título de la tarjeta'), home.title ?? '', `maxlength="240" placeholder="${esc(t('HomeManager'))}"`)}</div><div class="actions"><button type="submit" class="primary">${esc(t('Aplicar'))}</button></div></form><div class="status" role="status" aria-live="polite">${esc(this.homeMessage)}</div></div>`;
  }
  private migrationForm(): string {
    if (this._embedded || !integrationAvailable(this._hass) || !this.config) return '';
    const suggested = this.config.card_id.slice(0, 64).replace(/-+$/, '') || 'home';
    return this.section(
      'migrate-section',
      t('Mover a la integración HomeManager'),
      `<p class="note">${esc(t('Guarda este plano en la integración (fuera del dashboard, con control de versiones e historial de planos) y deja en la tarjeta sólo la referencia. Después pulsá'))} <strong>${esc(t('Guardar'))}</strong> ${esc(t('en el editor de Home Assistant.'))}</p><form id="migrate-form"><div class="grid">${input('homeId', t('ID del hogar'), suggested, 'required maxlength="64" pattern="[a-z0-9]+(-[a-z0-9]+)*"')}</div><div class="actions"><button type="submit" class="primary"${this.migrating ? ' disabled' : ''}>${esc(t('Mover a la integración'))}</button></div></form>`,
    );
  }
  private async migrate(homeId: string): Promise<void> {
    if (!this.config || this.migrating) return;
    this.migrating = true;
    try {
      const store = new IntegrationConfigurationStore(() => this._hass, homeId);
      await store.load();
      if (store.revision !== null)
        throw new Error(
          t('Ya existe un hogar «{id}». Elegí otro ID; para mostrar ese hogar, cambiá la tarjeta a home_id: {id}.', {
            id: homeId,
          }),
        );
      // Pending references move as they are: the draft keeps the same semantics.
      await store.save(persistentConfiguration(this.config.configuration), { allowPending: true });
      const card: Record<string, unknown> = { type: this.config.type, card_id: this.config.card_id, home_id: homeId };
      if (this.config.title) card.title = this.config.title;
      this.migrating = false;
      this.homeMessage = t(
        'Plano guardado en la integración. Pulsá Guardar en el editor de Home Assistant para que la tarjeta use el hogar.',
      );
      this.emitCard(card);
      this.setConfig(card as unknown as CardConfig);
    } catch (error) {
      this.migrating = false;
      this.render();
      this.notice(error instanceof Error ? error.message : describeError(error));
    }
  }
  /** Called by the map toolbar; all surfaces edit the same draft. */
  openAdd(): void {
    if (!this.flushDevice()) return;
    this.surface = 'add';
    this.openedConfiguration = undefined;
    this.fromEntity = false;
    this.render();
    this.root.querySelector<HTMLButtonElement>('[data-command=from-entity]')?.focus();
  }
  /** Settings, grouped (#70). Without a section it opens as a list of sections on a
   * phone and on the first section it can show on a wide screen. */
  openSettings(section?: SettingsSection): void {
    if (!this.flushDevice()) return;
    // 0.13: images and Home Assistant areas are part of «Plano y espacios».
    if (section === 'views-section' || section === 'connect-section') section = 'rooms-section';
    const available = this.settingsAvailable();
    this.settingsSection =
      section ?? (available.has(this.settingsSection) ? this.settingsSection : firstSection(available));
    this.settingsView = section ? 'section' : 'list';
    this.surface = 'settings';
    this.linked = undefined;
    this.render();
  }
  /** What this setup offers: homes and RF need the sidebar panel, storage the integration. */
  private settingsAvailable(): Set<SettingsSection> {
    const available = new Set<SettingsSection>([
      'rooms-section',
      'now-section',
      'appearance-section',
      'view-section',
      'rules-section',
      'health-section',
      'import-section',
      'actions-section',
      'panels-section',
      'pending-section',
      'help-section',
    ]);
    // Automations are saved in HA's automation editor: administrators only.
    if (this._hass?.user?.is_admin !== false && this._hass?.callApi) available.add('automations-section');
    if (this.appContext) {
      available.add('homes-section');
      available.add('controls-section');
    }
    if (this.homeId && integrationAvailable(this._hass)) available.add('storage-section');
    return available;
  }
  private homesBody(): string {
    const app = this.appContext;
    if (!app) return '';
    return `<label class="field">${esc(t('Hogar que se muestra'))}<select data-app-select="home" aria-label="${esc(t('Hogar que se muestra'))}">${app.homes.map(home => option(home.home_id, home.title ?? home.home_id, app.selected ?? '')).join('')}</select></label><p class="note">${esc(t('Cada hogar tiene su propio plano, sus dispositivos y su historial.'))}</p><div class="rooms-actions"><button type="button" data-app-command="new"><hm-icon icon="mdi:home-plus-outline" aria-hidden="true"></hm-icon>${esc(t('Nuevo hogar'))}</button></div>`;
  }
  private controlsBody(): string {
    return `<p class="note">${esc(t('Aprendé los botones de tus controles infrarrojos y de radio, armá sus controles y administrá los equipos que los envían.'))}</p><div class="rooms-actions"><button type="button" class="primary" data-app-command="rf"><hm-icon icon="mdi:remote" aria-hidden="true"></hm-icon>${esc(t('Abrir controles RF'))}</button></div>`;
  }
  openRoom(id: string, view?: RoomViewChoices): void {
    if (this.surface !== 'settings') this.openSettings('rooms-section');
    openRoomActions(
      this.root,
      this.configuration,
      id,
      next => {
        this.emit(next);
        this.root.querySelector<HTMLElement>(`[data-command=room-open][data-room="${CSS.escape(id)}"]`)?.focus();
      },
      view,
    );
  }
  private reviewCandidate(candidate: Configuration): void {
    const report = reportForPlan(candidate);
    const positionsChanged = candidate.catalog.devices.some(device => {
      const old = this.configuration.catalog.devices.find(item => item.id === device.id);
      return old && JSON.stringify(old.position) !== JSON.stringify(device.position);
    });
    if (!hasPlanChanges(report) && !positionsChanged) {
      this.emit(withPlanShapes(candidate));
      return;
    }
    openPlanReview(
      this.root,
      candidate,
      report,
      (next, planOnly) => {
        this.emit(withPlanShapes(next));
        this.notice(
          planOnly
            ? t(
                'Se importó sólo el plano. Los espacios y dispositivos conservan su asignación; revisá los conflictos pendientes.',
              )
            : t('Cambios aplicados al borrador. Guardá para persistirlos.'),
        );
      },
      this.configuration,
    );
  }
  /** Leaves a new symbol without a trace: nothing reaches the draft or its undo history. */
  private discardNew(): void {
    this.adding = false;
    this.newFingerprint = '';
    this.closeSurface(false);
  }
  /** Cancel, × and Esc while creating: asks once only if something was written or chosen. */
  private async cancelNew(trigger?: HTMLElement): Promise<void> {
    if (
      this.deviceFingerprint() !== this.newFingerprint &&
      !(await confirmDialog(this.root, {
        title: t('¿Descartar el dispositivo nuevo?'),
        message: t('Lo que escribiste o elegiste para este dispositivo se pierde.'),
        confirm: t('Descartar'),
        trigger,
      }))
    )
      return;
    if (this.adding) this.discardNew();
  }
  /** 0.14: the control editor keeps a draft until «Guardar»; ←, ✕ and Esc ask before leaving it with
   * changes (one question at a time: Esc inside that question must not open another). */
  private leavingDesigner = false;
  private async leaveDesigner(): Promise<boolean> {
    if (this.surface !== 'settings' || this.settingsView !== 'section' || this.settingsSection !== 'designer-section')
      return true;
    if (this.leavingDesigner) return false;
    this.leavingDesigner = true;
    try {
      return await this.controlDesigner.confirmLeave();
    } finally {
      this.leavingDesigner = false;
    }
  }
  closeSurface(commit = true): void {
    if (commit && !this.flushDevice()) return;
    this.surface = null;
    this.sheet = undefined;
    this.openedConfiguration = undefined;
    this.render();
    this.dispatchEvent(new CustomEvent('homemanager-editor-close', { bubbles: true, composed: true }));
  }
  /** Moves a space up or down the list and keeps its grip focused. */
  private reorderRoom(id: string, delta: -1 | 1): void {
    const index = this.configuration.rooms.findIndex(room => room.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= this.configuration.rooms.length) return;
    this.emit(moveRoom(this.configuration, id, delta));
    this.root.querySelector<HTMLElement>(`[data-room-grip="${CSS.escape(id)}"]`)?.focus();
  }
  /** Dragging a grip moves the row with the pointer; on release the space lands where it was dropped. */
  private dragRoom(event: PointerEvent): void {
    const grip = (event.target as Element).closest<HTMLElement>('[data-room-grip]');
    if (!grip || event.button !== 0) return;
    const id = grip.dataset.roomGrip!;
    const row = grip.closest<HTMLElement>('[data-room-item]')!;
    const rows = [...this.root.querySelectorAll<HTMLElement>('[data-room-item]')];
    const from = rows.indexOf(row);
    const middles = rows.map(item => {
      const box = item.getBoundingClientRect();
      return box.top + box.height / 2;
    });
    const startY = event.clientY;
    grip.setPointerCapture(event.pointerId);
    row.classList.add('dragging');
    const move = (next: PointerEvent) => (row.style.transform = `translateY(${next.clientY - startY}px)`);
    const up = (last: PointerEvent) => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      row.classList.remove('dragging');
      row.style.transform = '';
      const y = middles[from] + (last.clientY - startY);
      const to = middles.filter((middle, index) => index !== from && middle < y).length;
      if (to === from) return;
      let next = this.configuration;
      for (let step = 0; step < Math.abs(to - from); step++) next = moveRoom(next, id, to > from ? 1 : -1);
      this.emit(next);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  }
  /** Measured once per drawing of the page; a plan that cannot be read has no diagnosis. */
  private planHealth(): PlanHealth | null {
    try {
      const states = this._hass?.states;
      // Devices whose Home Assistant entity has a full control of its own (even while it is offline).
      const full = new Set(
        this.configuration.catalog.devices
          .filter(device => {
            const entityId = device.bindings.entityId;
            if (!entityId || !states?.[entityId] || device.bindings.remoteId || device.bindings.irRemoteId) return false;
            const kind = lookKind(device, this._hass);
            return ['ac', 'light', 'cover', 'tv', 'robot', 'fan', 'purifier'].includes(kind) &&
              /^(climate|light|cover|media_player|vacuum|fan)\./.test(entityId);
          })
          .map(device => device.id),
      );
      return healthOfPlan(this.configuration, states ? new Set(Object.keys(states)) : undefined, full);
    } catch {
      return null;
    }
  }
  /** A row's button: a one-tap fix when it decides nothing else, otherwise opens what needs a decision. */
  private healthAction(issue: HealthIssue): void {
    if (canFix(issue)) {
      this.emit(applyFixes(this.configuration, [issue]));
      this.render();
      return;
    }
    if (issue.kind === 'no-geometry') this.openRoom(issue.roomId, this.roomView?.(issue.roomId));
    else if (issue.kind === 'same-name') this.openRoom(issue.rooms[0], this.roomView?.(issue.rooms[0]));
    else if (issue.kind === 'outside' || issue.kind === 'missing-entity') {
      this.closeSurface();
      this.selectedDeviceId = issue.deviceId;
    }
  }
  private settingsForm(): string {
    const pending = pendingReferences(this.configuration, this._hass?.states);
    // Conflicts with the plan are shown above every section, where they cannot be missed.
    const zoneIds = new Set(this.zones().map(zone => zone.id));
    // A space with its own shape (D22) has geometry even without a zone.
    const zoneless = this.configuration.rooms.filter(room => !zoneIds.has(room.id) && !room.shape).length;
    const unclaimed = [...zoneIds].filter(id => !this.configuration.rooms.some(room => room.id === id)).length;
    const conflicts = zoneIds.size && (zoneless || unclaimed);
    const health = this.planHealth();
    return settingsPage({
      section: this.settingsSection,
      view: this.settingsView,
      direction: this.settingsSlide,
      available: this.settingsAvailable(),
      problems: conflicts ? zoneless + unclaimed : 0,
      health: (health?.issues.length ?? 0) + this.homeStatus().length,
      pending: pending.length,
      // Moving an inline plan into the integration is offered on top too, when it applies.
      notice:
        this.migrationForm() +
        (conflicts
          ? `<div class="plan-conflicts note pending"><span>${esc(t('{rooms} espacios sin zona y {zones} zonas sin espacio', { rooms: zoneless, zones: unclaimed }))}</span><button type="button" data-command="review-spaces">${esc(t('Revisar'))}</button></div>`
          : ''),
      bodies: {
        'designer-section': this.device()
          ? `<div class="designer-host"></div>`
          : `<p class="note">${esc(t('Elegí un símbolo en el plano y abrí Control › Editar control.'))}</p>`,
        'rules-section': '<div class="rules-host"></div>',
        'automations-section': '<div class="automations-host"></div>',
        'now-section': '<div class=now-editor-host></div>',
        'rooms-section': `${this.roomsForm()}${sectionHead(t('Imágenes'), t('Otras imágenes del mismo plano, por ejemplo una clara y una oscura, o con y sin muebles. El plano original guarda los símbolos y las zonas.'))}<div class=plan-views-host></div>${sectionHead(t('Home Assistant'), t('Une cada espacio con un área de Home Assistant para sumar sus dispositivos.'))}${this.connectForm()}`,
        'views-section': '',
        'connect-section': '',
        'homes-section': this.homesBody(),
        'appearance-section': appearanceBody(gridStep()),
        'view-section': this.viewBody(),
        'controls-section': this.controlsBody(),
        'storage-section': '',
        'help-section': helpBody({ tips: tipsOn(), guide: this.settingsAvailable().has('rules-section') }),
        'health-section': health
          ? healthBody(
              health,
              id => this.configuration.rooms.find(room => room.id === id)?.label ?? t('ningún espacio'),
              this.homeStatus(),
              {
                filter: this.healthFilter,
                pending,
                iconOf: id => this.configuration.catalog.devices.find(device => device.id === id)?.display.icon,
              },
            )
          : `<p class="note">${esc(t('No se pudo leer el plano.'))}</p>`,
        'actions-section': this.actionForm(),
        'panels-section': this.panelForm(),
        'pending-section': pending.length
          ? `<ul class="note pending">${pending.map(text => `<li>${esc(text)}</li>`).join('')}</ul>`
          : `<p class="note">${esc(t('No hay referencias pendientes.'))}</p>`,
        'import-section': `${this.settingsAvailable().has('storage-section') ? '<div class="storage-host"></div>' : ''}<div class="lbl">${esc(t('Copias'))}<span class="grow"></span></div>${this.importForm()}`,
      },
    });
  }
  private render(): void {
    this.toggleAttribute('page', this.surface === 'settings');
    const tasks = [...this.root.querySelectorAll<TaskScreen>('homemanager-task-screen:not(.settings-dialog)')];
    for (const task of tasks) task.remove();
    // Native toggle events can arrive after a change event has already repainted
    // the editor. Read the current DOM before replacing it so disclosures keep
    // their actual state even when a device is changed immediately after opening.
    for (const section of this.root.querySelectorAll<HTMLDetailsElement>('details[id]'))
      section.open ? this.openSections.add(section.id) : this.openSections.delete(section.id);
    this.hidden = this._embedded && this.surface === null;
    if (this.homeConfig) {
      this.root.innerHTML = this.homeForm();
      return;
    }
    if (!this.config) {
      this.root.innerHTML = `<style>${css}</style><div class="editor">${esc(t('Configuración pendiente.'))}</div>`;
      return;
    }
    const configuration = this.configuration,
      selected = this.adding ? undefined : this.device();
    if (selected && this.surface === 'device') this.openedConfiguration ??= clone(configuration);
    const key = selected?.id ?? '';
    if (!this.sheet || this.sheet.key !== key) {
      this.sheet = sheetFromDevice(selected, key, configuration);
      this.moduleDraft = selected?.display.modules ? [...selected.display.modules] : undefined;
      this.valuesDraft = {
        values: structuredClone(selected?.display.values ?? []),
        place: selected?.display.valuePlace ?? 'inside',
      };
      this.moduleUndo = undefined;
      this.alertDraft = alertSettingsDraft(selected);
      // F2: with no list of its own, the sheet shows the look the symbol's kind starts with.
      this.fxDraft = {
        list: structuredClone(selected?.display.indicators ?? []),
        selected: 0,
        auto: selected ? autoIndicators(selected, this._hass) : [],
      };
    }
    const quick = uiButton(t('Agregar dispositivo desde Home Assistant'), 'pick-new', 'secondary', 'mdi:plus');
    const toolbar = this._embedded
      ? ''
      : `<div class="toolbar"><select id="device-select" aria-label="${esc(t('Dispositivo'))}"><option value="">${esc(t('Seleccionar icono'))}</option>${configuration.catalog.devices.map(device => option(device.id, device.display.label, selected?.id ?? '')).join('')}</select>${iconButton('add', t('Agregar dispositivo'), 'plus')}${iconButton('settings', t('Configuración'), 'settings')}</div>`;
    const header = (title: string, glyph?: string) =>
      `<div class="sheet-header">${glyph ? `<span class="sheet-glyph" aria-hidden="true"><hm-icon icon="${esc(glyph)}"></hm-icon></span>` : ''}<h2>${esc(title)}</h2>${iconButton('close', t('Cerrar'), 'close')}</div>`;
    const handle = this._embedded
      ? `<button class="sheet-handle" type="button" data-command="sheet-expand" aria-label="${esc(this.expanded ? t('Reducir ficha') : t('Ampliar ficha'))}" aria-expanded="${this.expanded}"><span aria-hidden="true"></span></button>`
      : '';
    const device = `${handle}<div class="sheet-body">${this.deviceForm(selected)}</div>${this.adding ? `<div class="sheet-tools"><button type="button" data-command="cancel-new">${esc(t('Cancelar'))}</button><span class="spacer"></span><button type="submit" form="device-form" class="primary">${esc(t('Crear'))}</button></div>` : this._embedded ? '' : `<div class="sheet-tools"><span class="spacer"></span>${submitIconButton('device-form', t('Guardar dispositivo'), 'check')}</div>`}`;
    void quick;
    const add = `${handle}${this.addPanel()}`;
    const settings =
      this.surface === 'settings'
        ? taskScreen(
            this.settingsView === 'section' ? settingsTitle(this.settingsSection) : t('Configuración'),
            this.settingsForm() + '<div class="status" role="status" aria-live="polite"></div>',
            `<button type="button" data-command="settings-save" class="primary"${this._planDirty ? '' : ' hidden'}>${esc(t('Guardar'))}</button>`,
            'settings-dialog',
          )
        : '';
    this.root.innerHTML = `<style>${css}</style><div class="editor">${toolbar}${this.surface === 'settings' ? '' : this.surface === 'add' ? add : (!this._embedded || this.surface === 'device') && (selected || this.adding || !configuration.catalog.devices.length) ? device : ''}${!this._embedded && this.surface !== 'add' && this.surface !== 'settings' ? quick : ''}${settings}${this.surface === 'settings' ? '' : '<div class="status" role="status" aria-live="polite"></div>'}</div>`;
    for (const field of this.root.querySelectorAll<HTMLInputElement>('input[data-entity-picker]'))
      enhanceEntityInput(field, () => this._hass);
    this.wirePickers();
    this.mountControlPicker();
    this.mountControlPreview();
    this.mountAttachedPreviews();
    const designHost = this.root.querySelector('.designer-host');
    const designDevice = this.device();
    if (designHost && designDevice) {
      const host: ControlHost = {
        configuration: this.configuration,
        device: designDevice,
        hass: () => this._hass,
        availability: () => ({ available: true }),
        remembered: () => undefined,
        run: async () => t('Vista previa: no se envían comandos.'),
        sendValue: async () => t('Vista previa: no se envían comandos.'),
        valueAvailability: () => ({ available: true }),
        reason: () => '',
      };
      const controls = designDevice.bindings.controls ?? [];
      // 0.14 · the device's Home Assistant buttons (a robot's routines), offered in «Especiales».
      const deviceId =
        designDevice.bindings.deviceId ??
        (designDevice.bindings.entityId
          ? this._hass?.entities?.[designDevice.bindings.entityId]?.device_id
          : undefined);
      const routines = deviceId
        ? Object.entries(this._hass?.entities ?? {})
            .filter(([entityId, entity]) => entity.device_id === deviceId && entityId.startsWith('button.'))
            .map(([entityId]) => ({
              id: `routine-${entityId.slice(7).replace(/[^a-z0-9_-]+/g, '-')}`.slice(0, 64),
              entity: entityId,
              name: String(
                this._hass?.states[entityId]?.attributes?.friendly_name ?? entityId.slice(7).replace(/_/g, ' '),
              ),
            }))
        : [];
      designHost.append(this.controlDesigner);
      const haEntity = designDevice.bindings.entityId;
      const ha = haEntity ? haPieces(haEntity, this._hass?.states[haEntity]) : null;
      const drawn = designRemote(designDevice, this.configuration, controls);
      const known = new Set(drawn.buttons.map(button => button.id));
      const remote = ha
        ? {
            ...drawn,
            buttons: [...drawn.buttons, ...ha.remote.buttons.filter(button => !known.has(button.id))],
            layout: designDevice.bindings.layout?.length ? drawn.layout : ha.remote.layout,
          }
        : drawn;
      this.controlDesigner.configure({
        key: designDevice.id,
        remote: remote as typeof drawn,
        ...(ha
          ? { notice: t('Lo controla Home Assistant: no tiene botones aprendidos.'), designs: haDesigns(ha.remote.layout ?? []) }
          : {}),
        name: designDevice.display.label,
        controls,
        estimated: false,
        trayTitle: t('Acciones'),
        routines: routines.map(({ id, name }) => ({ id, name })),
        readValues: () => {
          const states = this._hass?.states ?? {};
          const live = haEntity ? haPieces(haEntity, states[haEntity]) : null;
          return live ? Object.assign(Object.create(states), haReadings(live.controls)) : states;
        },
        history: (entity, period, attribute) => historySeries(this._hass, entity, period, attribute),
        renderContent: p => renderDesignPiece(p, controls, host),
        save: layout => {
          let next = clone(this.configuration);
          // A routine placed on the control becomes an action that presses its button.
          for (const routine of routines)
            if (layout?.some(piece => piece.buttons.includes(routine.id)) && !Object.hasOwn(next.actions, routine.id))
              next = placeAction(next, routine.id, {
                domain: 'button',
                service: 'press',
                target: { entity_id: routine.entity },
              }).configuration;
          const d = next.catalog.devices.find(d => d.id === designDevice.id)!;
          if (layout === null) delete d.bindings.layout;
          else d.bindings.layout = layout;
          this.emit(next);
        },
      });
    }
    // Help: its search and topic cards.
    const helpSection = this.root.querySelector<HTMLElement>('#help-section');
    if (helpSection) bindHelp(helpSection);
    const storageHost = this.root.querySelector<HTMLElement>('.storage-host');
    if (storageHost && this._hass) void storageBody(storageHost, this._hass, this.root, this.homeId);
    const planViewsHost = this.root.querySelector('.plan-views-host');
    if (planViewsHost) {
      this.planViewsEditor ??= new PlanViewsEditor();
      this.planViewsEditor.chosen = this.planChoice;
      planViewsHost.append(this.planViewsEditor);
      this.planViewsEditor.configure(this.configuration, this._hass, this.config.card_id.slice(0, 64), next =>
        this.emit(next),
      );
    }
    const nowHost = this.root.querySelector('.now-editor-host');
    if (nowHost) {
      this.panelsView ??= new Panels23El();
      if (!this.panelsLive) {
        const live = (this.panelsLive = new LiveAutos());
        live.onChange = () => this.panelsView?.setBlocksApi(live.api());
        live.openAutos = () => this.openSettings('automations-section');
        live.onStar = (id, on) => {
          const next = structuredClone(this.configuration);
          const pins = (next.pinnedAutomations ?? []).filter(pin => pin.id !== id);
          const auto = live.api().autos?.find(row => row.u.id === id)?.u;
          if (on) pins.push({ id, icon: auto ? pinIcon23(auto) : 'mdi:play' });
          if (pins.length) next.pinnedAutomations = pins.slice(0, 12);
          else delete next.pinnedAutomations;
          this.emit(next);
        };
      }
      this.panelsView.dataset.theme = this.dataset.theme ?? 'light';
      nowHost.append(this.panelsView);
      this.panelsLive.update(this._hass, (this.configuration.pinnedAutomations ?? []).map(pin => pin.id));
      this.panelsView.blocksApi = this.panelsLive.api();
      this.panelsView.configure(this.configuration, this._hass, next => this.emit(next));
    }
    const rulesHost = this.root.querySelector('.rules-host');
    if (rulesHost) {
      this.rulesView ??= new RulesEditor();
      rulesHost.append(this.rulesView);
      this.rulesView.configure(this.configuration, this._hass, next => this.emit(next));
    }
    const automationsHost = this.root.querySelector('.automations-host');
    if (automationsHost) {
      if (!this.automationsView) {
        this.automationsView = new Automations23();
        this.automationsView.onList = ids => (this.automationActions = ids);
      }
      automationsHost.append(this.automationsView);
      this.automationsView.configure(this.configuration, this._hass, next => this.emit(next));
    }
    const dialog = this.root.querySelector<TaskScreen>('.settings-dialog');
    if (dialog) {
      // The menu page has no fields: it must not overwrite the draft of the section it came from.
      dialog.resumeKey =
        this.settingsView === 'section'
          ? 'settings:' + this.settingsSection + ':' + this.actionId + ':' + this.panelId
          : 'settings:menu';
      // ← in a section goes back to the menu; in the menu it leaves Settings.
      dialog.onBack = async () => {
        if (!(await this.leaveDesigner())) return;
        if (this.settingsView === 'section' && this.settingsSection === 'designer-section' && this.designerFromSymbol) {
          this.designerFromSymbol = false;
          this.surface = 'device';
          this.render();
          return;
        }
        if (this.settingsView === 'section') {
          this.settingsView = 'list';
          this.settingsSlide = 'back';
          this.render();
          this.root.querySelector<HTMLElement>(`[data-settings="${this.settingsSection}"]`)?.focus();
        } else this.closeSurface();
      };
      dialog.show(this.root);
      // The region keeps its name; the heading says where in the notebook it is.
      dialog.setAttribute('aria-label', t('Configuración'));
      // As in the approved notebook: ← only inside a section, ✕ always leaves Settings.
      const head = dialog.querySelector<HTMLElement>('.task-head');
      const backButton = head?.querySelector<HTMLElement>('.task-back');
      if (backButton) {
        backButton.hidden = this.settingsView !== 'section';
        backButton.setAttribute('aria-label', t('Atrás'));
        backButton.title = t('Atrás');
      }
      if (head && !head.querySelector('[data-command=settings-close]'))
        head.insertAdjacentHTML(
          'beforeend',
          `<button type="button" class="task-close" data-command="settings-close" aria-label="${esc(t('Cerrar'))}" title="${esc(t('Cerrar'))}">${uiIcon('mdi:close')}</button>`,
        );
      if (this.settingsView === 'section')
        dialog
          .querySelector('.task-head h2')
          ?.insertAdjacentHTML(
            'afterbegin',
            `<span class="task-crumb">${esc(t('Configuración'))} › ${esc(settingsGroupOf(this.settingsSection))}</span>`,
          );
      this.settingsSlide = '';
    }
    // A repaint, such as the list of homes arriving, must not lose a review in progress.
    for (const task of tasks) {
      this.root.append(task);
      task.show(this.root);
    }
    this.setAttribute('role', 'region');
    this.setAttribute('aria-label', t('Ficha de edición'));
    this.previewFingerprint = this.deviceFingerprint();
    this.notifySurface();
  }
  private roomOptions(selected: string): string {
    return (
      option('', t('Sin espacio asignado'), selected) +
      this.configuration.rooms.map(room => option(room.id, room.label, selected)).join('')
    );
  }
  private zones(): { id: string; label: string | null }[] {
    try {
      return detectZones(sanitizeArchitecture(this.configuration.architecture.content).svg);
    } catch {
      return [];
    }
  }
  private roomsForm(): string {
    const rooms = this.configuration.rooms,
      zones = this.zones(),
      zoneIds = new Set(zones.map(zone => zone.id));
    const candidates = zones.filter(zone => !rooms.some(room => room.id === zone.id));
    let content = '';
    try {
      content = sanitizeArchitecture(this.configuration.architecture.content).content;
    } catch {
      /* No thumbnail for a plan that cannot be drawn. */
    }
    return `${sectionHead(t('Plano de la casa'), t('El dibujo de tu casa. ⇄ lo reemplaza por otro; ✎ edita las zonas de los espacios; ⧉ revisa que los espacios coincidan con el plano.'))}${planCard(content, zones.length, rooms.length, !!this.editZones)}${sectionHead(t('Espacios · {count}', { count: rooms.length }), t('Arrastrá un espacio para cambiar el orden (el de ‹ › en el plano). ✎ abre su nombre, ícono y forma. «Sin zona»: todavía no tiene forma en el plano.'))}${spacesList(this.configuration, zoneIds)}
      ${candidates.length ? `<h4>${esc(t('Zonas detectadas en el plano'))}</h4><div class="toolbar">${candidates.map(zone => `<button type="button" data-command="room-add-zone" data-room="${esc(zone.id)}" data-label="${esc(zone.label ?? '')}">${esc(t('Agregar {room}', { room: zone.label ?? zone.id }))}</button>`).join('')}<button type="button" data-command="room-add-all">${esc(t('Agregar todas ({count})', { count: candidates.length }))}</button></div>` : ''}
      ${this.editZones ? '' : `<details class="section" id="room-add-section"${this.openSections.has('room-add-section') ? ' open' : ''}><summary>${esc(t('Agregar un espacio sin dibujarlo'))}</summary><div class="section-body"><form id="room-add-form"><div class="grid">${input('roomId', t('ID del nuevo espacio'), '', `placeholder="${esc(t('kebab-case, p. ej. estudio'))}" pattern="[a-z0-9]+(-[a-z0-9]+)*"`)}${input('roomLabel', t('Nombre del nuevo espacio'), '', 'maxlength="240"')}</div><div class="actions"><button type="submit">${esc(t('Agregar espacio'))}</button></div></form></div></details>`}`;
  }
  private deviceForm(device?: Device): string {
    const fixed = device?.mobility === 'fixed' && !this.allowFixedPosition;
    const panels = Object.keys(this.configuration.panels);
    const panelId = device?.bindings.advancedPopupId ?? '';
    const remoteId = device?.bindings.remoteId ?? '';
    const irRemoteId = device?.bindings.irRemoteId ?? '';
    const help = (label: string, text: string) =>
      `<span class="field-title">${esc(label)}${helpTip(label, text)}</span>`;
    const icon = device?.display.icon ?? 'mdi:lightbulb-outline';
    // 0.14 · the controls of this symbol, each removable, and one door to add another.
    const infrared = this.irRemotes ?? [];
    const rf = this.remotes.find(remote => remote.id === remoteId);
    const ir = infrared.find(remote => remote.id === irRemoteId);
    const controlRow = (field: 'remoteId' | 'irRemoteId', name: string, icon: string, count: number, tag: string) =>
      `<div class="ctl-row"><hm-icon icon="${esc(icon)}" aria-hidden="true"></hm-icon><span class="ctl-name"><b>${esc(name)}</b><small>${esc(t('{count} botones', { count }))} · ${tag}</small></span><button type="button" class="hm-icon-button small" data-command="control-unlink" data-field="${field}" aria-label="${esc(t('Quitar {name} de este símbolo', { name }))}" title="${esc(t('Quitar {name} de este símbolo', { name }))}"><hm-icon icon="mdi:close" aria-hidden="true"></hm-icon></button></div>`;
    // 0.14 · N: the rows of before became «Sends via», «Learned remote» and the card (controlModule).
    void rf;
    void ir;
    void controlRow;
    const remotes = `<input type="hidden" form="device-form" name="remoteId" value="${esc(remoteId)}"><input type="hidden" form="device-form" name="irRemoteId" value="${esc(irRemoteId)}">`;
    const irField = '';
    const mobility = device?.mobility ?? 'editable';
    const advanced = `<div class="look-row lab mrow"><hm-icon icon="mdi:idIc" aria-hidden="true"></hm-icon><span class="rl">ID</span><input class="tx" name="id" value="${esc(device?.id ?? '')}" aria-label="${esc(t('ID del dispositivo'))}" ${device ? 'readonly form="device-form"' : `form="device-form" placeholder="${esc(t('Automático si se deja vacío'))}"`}></div>
      <div class="look-row lab mrow"><hm-icon icon="mdi:truck" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Movilidad'))}</span><div class="seg tseg" role="radiogroup" aria-label="${esc(t('Movilidad del dispositivo'))}">${(
        [
          ['fixed', 'Fijo'],
          ['editable', 'Editable'],
          ['portable', 'Portátil'],
        ] as const
      )
        .map(
          ([value, label]) =>
            `<label><input type="radio" form="device-form" name="mobility" value="${value}"${value === mobility ? ' checked' : ''}><span>${esc(t(label))}</span></label>`,
        )
        .join('')}</div></div>
      <div class="look-row lab mrow"><hm-icon icon="mdi:move" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Posición'))}</span><div class="xy"><span>X</span><input class="tx n" name="x" value="${snapToGrid(device?.position.x ?? 0.5)}" aria-label="${esc(t('Posición X'))}" form="device-form" type="number" min="0" max="1" step="any" required data-location${fixed ? ' disabled' : ''}><span>Y</span><input class="tx n" name="y" value="${snapToGrid(device?.position.y ?? 0.5)}" aria-label="${esc(t('Posición Y'))}" form="device-form" type="number" min="0" max="1" step="any" required data-location${fixed ? ' disabled' : ''}>${fixed ? `<button type="button" class="ib" data-command="correct-fixed" aria-label="${esc(t('Corregir ubicación fija'))}" title="${esc(t('Corregir ubicación fija'))}"><hm-icon icon="mdi:lock-open-variant-outline" aria-hidden="true"></hm-icon></button>` : ''}</div></div>
`;
    const connection = this.connectionRows(device);
    const category = this.sheetCategory(device);
    const sections = { show: true, controls: true, remote: true };
    const show = `<div data-section="show"${sections.show ? '' : ' hidden'}>${uiSegmented(
      t('Qué muestra el símbolo'),
      'show',
      [
        { value: 'icon', label: t('Icono') },
        { value: 'value', label: t('Valor') },
        { value: 'both', label: t('Los dos') },
      ],
      device?.display.show ??
        (device ? (presentationOf(device, this._hass).archetype === 'meter' ? 'value' : 'icon') : 'icon'),
    )}</div>`;
    const binding = `<div class="field devfield"><div data-binding-summary>${this.bindingSummary(device?.bindings)}</div><input type="hidden" name="entityId" value="${esc(device?.bindings.entityId ?? '')}"><input type="hidden" name="deviceId" value="${esc(device?.bindings.deviceId ?? '')}"><input type="hidden" name="readings" value="${esc(device?.bindings.readings ? JSON.stringify(device.bindings.readings) : '')}"><label class="switch-row"><hm-icon icon="mdi:link-variant-off" aria-hidden="true"></hm-icon><span>${esc(t('No necesita vínculo'))}</span><input type="checkbox" role="switch" name="standalone" value="true"${device?.display.standalone ? ' checked' : ''} aria-label="${esc(t('No necesita vínculo'))}"></label></div>`;
    void connection;
    const presented = device ? presentationOf(device, this._hass) : undefined;
    const infra = presented?.layer === 'infrastructure';
    // Unticking an automatic infrastructure symbol needs an explicit other layer.
    const otherLayer =
      presented?.archetype === 'meter' ? 'energy' : presented?.archetype === 'sensor' ? 'sensors' : 'controls';
    return `<form id="device-form" novalidate><div class="symhead">${iconPicker(icon, t('Icono del dispositivo'), 'large data-device-icon')}<input type="hidden" name="icon" value="${esc(icon)}"><div class="titlebox"><input class="title-in" name="label" value="${esc(device?.display.label ?? '')}" required maxlength="240" aria-label="${esc(t('Nombre del dispositivo'))}" title="${esc(t('Nombre del dispositivo'))}" placeholder="${esc(t('Nombre'))}"><label class="spacepick" title="${esc(t('Habitación del dispositivo'))}"><hm-icon icon="mdi:map-marker-outline" aria-hidden="true"></hm-icon><select name="roomId" aria-label="${esc(t('Habitación del dispositivo'))}">${this.roomOptions(device ? (device.roomId ?? '') : '')}</select></label></div><span class="hbtns">${device ? iconButton('delete', t('Eliminar dispositivo'), 'trash') : ''}${iconButton('close', this._embedded && device ? t('Listo') : t('Cerrar'), 'close')}</span></div><div class="basic"><input type="hidden" name="kind" value="${esc(device?.kind ?? '')}">
      <label class="switch-row" title="${esc(t('Se oculta con el filtro de infraestructura'))}"><hm-icon icon="mdi:lan" aria-hidden="true"></hm-icon><span>${esc(t('Infraestructura'))}</span><input type="checkbox" role="switch" data-infra${infra ? ' checked' : ''} aria-label="${esc(t('Infraestructura'))}"><input type="hidden" name="layer" value="${esc(device?.display.layer ?? '')}" data-other-layer="${otherLayer}"><button type="button" class="hq" data-command="module-help" data-help-text="${esc(t(MODULE_HELP.infra))}" aria-label="${esc(t('Ayuda'))}" title="${esc(t('Ayuda'))}" aria-expanded="false"><hm-icon icon="mdi:help" aria-hidden="true"></hm-icon></button></label>
</div>${this.lookModule(device)}<div class="sec">${esc(t('Módulos'))}</div>
      ${this.moduleBlock('device', binding, device)}${this.moduleBlock('indicators', `<div class="fx-host">${indicatorsEditor(this.fxDraft ?? { list: [], selected: 0 }, device, this.valueCandidates(device), this._hass)}</div>`, device)}${this.moduleBlock('rules', `<div class="sa-host">${this.alertsBody(device)}</div><input type="hidden" name="alertLook" value="${esc(JSON.stringify((device?.display as { alertLook?: AlertLook } | undefined)?.alertLook ?? {}))}">`, device)}${this.moduleBlock('gestures', `<div class="gestures-host">${this.gesturesForm()}</div>`, device)}${this.moduleBlock('anim', `<div class="anim-host">${this.animBody(device)}</div><input type="hidden" name="anim" value="${esc(JSON.stringify((device?.display as { anim?: SymbolAnim } | undefined)?.anim ?? {}))}">`, device)}</form>
      ${this.moduleBlock('control', this.controlModule(device, remotes + irField), device)}${this.moduleMenu(device)}
      <div class="module-card more-card"><details class="section advanced has-help" id="device-options"${this.openSections.has('device-options') ? ' open' : ''}><summary><hm-icon class="module-icon" icon="mdi:dots-horizontal" aria-hidden="true"></hm-icon><span class="module-text"><span class="module-name">${esc(t('Más opciones'))}</span><span class="module-sum">${esc(t('ID, movilidad, posición, fuente de estado'))}</span></span><button type="button" class="hq" data-command="module-help" data-help-text="${esc(t(MODULE_HELP.more))}" aria-label="${esc(t('Ayuda'))}" title="${esc(t('Ayuda'))}" aria-expanded="false"><hm-icon icon="mdi:help" aria-hidden="true"></hm-icon></button></summary><div class="section-body">${advanced}${device ? `<div class="sec">${esc(t('Fuente de estado'))}</div>${this.stateForm(device)}` : ''}</div></details></div>`;
  }
  /** E6 (mockup v18): add a device — Home Assistant's devices by space, with a search, or an
   * unlinked symbol (a drawing or a reminder). A device already on the plan says so. */
  private addPanel(): string {
    const catalog = deviceCatalog(this._hass, this.configuration.catalog.devices);
    const groups = new Map<string, typeof catalog>();
    for (const device of catalog) groups.set(device.area || '', [...(groups.get(device.area || '') ?? []), device]);
    const ordered = [...groups.entries()].sort(([a], [b]) => (a ? (b ? a.localeCompare(b) : -1) : 1));
    const plus = (attrs: string, label: string) =>
      `<button type="button" class="ib" ${attrs} aria-label="${esc(label)}" title="${esc(t('Agregar al plano'))}"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon></button>`;
    const lists = ordered
      .map(
        ([area, devices]) =>
          `<div class="adg"><div class="sec">${esc(area || t('Sin espacio'))}</div><div class="adlist">${devices
            .map(
              device =>
                `<div class="adrow" data-add-name="${esc(device.name.toLowerCase())}"><span class="adic"><hm-icon icon="${esc(device.icon)}" aria-hidden="true"></hm-icon></span><span class="adtx"><b>${esc(device.name)}</b><small>${esc(device.primaryEntityId.split('.')[0])}</small></span>${device.inPlan ? `<span class="adtag">${esc(t('En el plano'))}</span>` : plus(`data-command="add-ha" data-device-id="${esc(device.deviceId)}"`, t('Agregar {name}', { name: device.name }))}</div>`,
            )
            .join('')}</div></div>`,
      )
      .join('');
    return `<div class="sheet-head addhead"><span class="sym-icon-btn"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon></span><div class="col"><h2>${esc(t('Agregar aparato'))}</h2><span class="sub">${esc(t('De Home Assistant o sin vincular'))}</span></div><button type="button" class="ib" data-command="close" aria-label="${esc(t('Cerrar'))}" title="${esc(t('Cerrar'))}"><hm-icon icon="mdi:close" aria-hidden="true"></hm-icon></button></div><div class="sheet-body addbody"><label class="adsearch"><hm-icon icon="mdi:magnify" aria-hidden="true"></hm-icon><input type="search" data-add-search placeholder="${esc(t('Buscar en Home Assistant'))}" aria-label="${esc(t('Buscar en Home Assistant'))}"></label>${lists || `<p class="nempty">${esc(t('Home Assistant no informó sus dispositivos en esta sesión.'))}</p>`}<p class="nempty" data-add-none hidden>${esc(t('Ningún aparato se llama así.'))}</p><div class="adlist"><div class="adrow"><span class="adic"><hm-icon icon="mdi:magnify" aria-hidden="true"></hm-icon></span><span class="adtx"><b>${esc(t('Otra entidad de Home Assistant'))}</b><small>${esc(t('Buscar cualquier entidad'))}</small></span>${plus('data-command="from-entity"', t('Desde Home Assistant'))}</div></div><div class="sec">${esc(t('Sin vincular'))}</div><div class="adlist"><div class="adrow"><span class="adic"><hm-icon icon="mdi:shape-outline" aria-hidden="true"></hm-icon></span><span class="adtx"><b>${esc(t('Un dibujo o recordatorio'))}</b><small>${esc(t('No necesita aparato'))}</small></span>${plus('data-command="add"', t('Dispositivo vacío'))}</div></div></div>`;
  }
  /** v17 (mockup): what this symbol reads or sends in Home Assistant, and how it is today. */
  private connectionRows(device?: Device): string {
    if (!device || device.display.standalone) return '';
    const hass = this._hass;
    const rows: { icon: string; name: string; detail: string; tag: string; tone: 'ok' | 'off' | 'note' | 'warn' }[] = [];
    const entityId = device.bindings.entityId;
    if (entityId) {
      const state = hass?.states[entityId];
      const name = String(state?.attributes?.friendly_name ?? entityId);
      const offline = !state || state.state === 'unavailable';
      const assumed = state?.attributes?.assumed_state === true;
      rows.push({
        icon: 'mdi:home-assistant',
        name,
        detail: entityId,
        tag: offline ? t('Sin conexión hoy') : assumed ? t('Lo último que se mandó') : tc('conexion', 'Listo'),
        tone: offline ? 'off' : assumed ? 'note' : 'ok',
      });
    }
    for (const [kind, id] of [
      ['rf', device.bindings.remoteId],
      ['ir', device.bindings.irRemoteId],
    ] as const) {
      if (!id) continue;
      const remote = kind === 'rf' ? this.remotes.find(item => item.id === id) : this.irRemotes?.find(item => item.id === id);
      rows.push({
        icon: kind === 'rf' ? 'mdi:access-point' : 'mdi:remote',
        name: remote?.name ?? id,
        detail: kind === 'rf' ? t('Control de radio aprendido') : t('Control infrarrojo aprendido'),
        tag: t('Lo último que se mandó'),
        tone: 'note',
      });
    }
    if (!rows.length) rows.push({ icon: 'mdi:link-variant-off', name: t('Sin vincular'), detail: '', tag: t('Falta vincular'), tone: 'warn' });
    return `<div class="conn"><div class="sec">${esc(t('Conexión'))}</div>${rows
      .map(
        row =>
          `<div class="crow"><hm-icon icon="${row.icon}" aria-hidden="true"></hm-icon><span class="ctx"><b>${esc(row.name)}</b>${row.detail ? `<small>${esc(row.detail)}</small>` : ''}</span><span class="ctag ${row.tone}">${esc(row.tag)}</span></div>`,
      )
      .join('')}</div>`;
  }
  /** The category the sheet starts with: stored, else suggested by the device and its entity. */
  private sheetCategory(device?: Device): Category {
    if (device) return categoryOf(device, this._hass);
    const entityId = this.sheetEntity();
    if (!entityId) return 'switch';
    const kind = suggestPresentation(entityId, this._hass?.states[entityId]).kind;
    return categoryOf(
      { id: 'new', roomId: null, kind, display: { label: '', icon: '' }, bindings: { entityId } },
      this._hass,
    );
  }
  /** Linking another entity proposes its category, unless the person already chose one. */
  private proposeCategory(entityId: string): void {
    // New symbols get editable suggestions from their initial binding only.
    if (this.adding && this.moduleDraft === undefined) {
      const prototype = this.moduleDevice();
      prototype.bindings.entityId = entityId;
      prototype.kind = suggestPresentation(entityId, this._hass?.states[entityId]).kind as Device['kind'];
      this.moduleDraft = modulesOf(prototype, this._hass);
      this.updateModules();
      if (this.moduleDraft.includes('indicators')) {
        const field = this.root.querySelector<HTMLInputElement>('[name=show][value=value]');
        if (field) field.checked = true;
      }
    }
  }
  /** F3: which of this symbol's alerts are open, the one asking before removal, and the simulation. */
  private saOpen = new Set<string>();
  private saAsk = '';
  private saSimulating = '';
  private alertsBody(device?: Device): string {
    if (!device) return '';
    const active = new Set(
      evaluateVisualRules(this.configuration.rules ?? [], this.configuration.catalog.devices, this._hass, Date.now(), {}).results.map(
        result => result.rule.id,
      ),
    );
    return symbolAlertsBody(this.configuration, device, this._hass, this.saOpen, active, this.saSimulating === device.id, this.saAsk);
  }
  private repaintAlerts(): void {
    const host = this.root.querySelector<HTMLElement>('.sa-host');
    const device = this.device();
    if (host && device) {
      const look = this.root.querySelector<HTMLInputElement>('#device-form [name=alertLook]');
      const shown = look ? { ...device, display: { ...device.display, alertLook: JSON.parse(look.value || '{}') } } : device;
      host.innerHTML = this.alertsBody(shown as Device);
    }
  }
  /** Clicks and changes of the alerts part (F3). True when handled. */
  /** Animations module (mockup v18): «Turn on» in its preview plays what was chosen. */
  private animTry = false;
  private animBody(device?: Device): string {
    if (!device) return '';
    const input = this.root.querySelector<HTMLInputElement>('#device-form [name=anim]');
    let own: SymbolAnim = (device.display as { anim?: SymbolAnim }).anim ?? {};
    try {
      if (input) own = JSON.parse(input.value || '{}') as SymbolAnim;
    } catch {
      /* The saved one stays. */
    }
    const shown = { ...device, display: { ...device.display, anim: own } } as Device;
    const anim = animOf(shown, this._hass);
    const spec = symbolSpec(shown, this._hass, Date.now());
    const attrs = this.animTry
      ? ` data-anim-while="${anim.while}" data-anim-speed="${anim.speed}"${/^#[0-9a-fA-F]{6}$/.test(anim.color) ? ` style="--anim-c:${anim.color}"` : ''}`
      : '';
    const preview = `<div class="marker"${attrs}><span class="primary">${renderSymbol({ ...spec, look: { ...spec.look, off: !this.animTry } })}</span></div>`;
    return animModule(anim, preview, this.animTry);
  }
  private animEvent(target: HTMLElement): boolean {
    const host = this.root.querySelector<HTMLElement>('.anim-host');
    const input = this.root.querySelector<HTMLInputElement>('#device-form [name=anim]');
    if (!host || !input) return false;
    if (target.hasAttribute('data-anim-settings')) {
      this.openSettings('appearance-section');
      return true;
    }
    if (target.hasAttribute('data-anim-try')) {
      this.animTry = !this.animTry;
      host.innerHTML = this.animBody(this.device());
      if (this.animTry) this.replayAnim(host);
      return true;
    }
    let own: SymbolAnim = {};
    try {
      own = JSON.parse(input.value || '{}') as SymbolAnim;
    } catch {
      own = {};
    }
    const next = animChange(own, target);
    if (!next) return false;
    input.value = JSON.stringify(next);
    host.innerHTML = this.animBody(this.device());
    if (target.dataset.animField === 'on') this.replayAnim(host, true);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  /** Plays «when it turns on» once in the preview. */
  private replayAnim(host: HTMLElement, force = false): void {
    const marker = host.querySelector<HTMLElement>('.an-prev .marker');
    const input = this.root.querySelector<HTMLInputElement>('#device-form [name=anim]');
    const device = this.device();
    if (!marker || !device || (!this.animTry && !force)) return;
    let own: SymbolAnim = {};
    try {
      own = JSON.parse(input?.value || '{}') as SymbolAnim;
    } catch {
      own = {};
    }
    const anim = animOf({ ...device, display: { ...device.display, anim: own } } as Device, this._hass);
    if (anim.on === 'none') return;
    marker.dataset.animOn = anim.on;
    marker.dataset.animSpeed = anim.speed;
    setTimeout(() => delete marker.dataset.animOn, 1200);
  }
  private alertsEvent(target: HTMLElement): boolean {
    const device = this.device();
    // An old alert's row opens Settings › Alerts through its own command.
    if (!device || !target.closest('.sa-host') || target.dataset.command) return false;
    if (target.hasAttribute('data-sa-open')) {
      const id = target.closest<HTMLElement>('[data-sa-rule]')!.dataset.saRule!;
      if (this.saOpen.has(id)) this.saOpen.delete(id);
      else this.saOpen.add(id);
      this.saAsk = '';
      this.repaintAlerts();
      return true;
    }
    if (target.hasAttribute('data-sa-ask') || target.hasAttribute('data-sa-cancel')) {
      this.saAsk = target.hasAttribute('data-sa-ask') ? (target.closest<HTMLElement>('[data-sa-rule]')?.dataset.saRule ?? '') : '';
      this.repaintAlerts();
      return true;
    }
    if (target.dataset.saLook || target.dataset.saColor) {
      const input = this.root.querySelector<HTMLInputElement>('#device-form [name=alertLook]');
      if (!input) return true;
      input.value = JSON.stringify(alertLookChange(JSON.parse(input.value || '{}') as AlertLook, target));
      this.repaintAlerts();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    if (target.hasAttribute('data-sa-simulate')) {
      this.saSimulating = this.saSimulating === device.id ? '' : device.id;
      this.dispatchEvent(
        new CustomEvent('homemanager-simulate', { bubbles: true, composed: true, detail: { deviceId: this.saSimulating } }),
      );
      this.repaintAlerts();
      return true;
    }
    const next = symbolAlertChange(this.configuration, device, this._hass, target);
    if (!next) return true;
    if (target.hasAttribute('data-sa-new')) this.saOpen.add(next.rules![next.rules!.length - 1].id);
    if (target.hasAttribute('data-sa-remove')) this.saAsk = '';
    if (!this.flushDevice()) return true;
    this.openSections.add('device-alerts');
    this.emit(next);
    return true;
  }
  private moduleDraft?: ModuleId[];
  private moduleUndo?: ModuleId[];
  private moduleDevice(device = this.device()): Device {
    const base =
      device ??
      ({
        id: 'new',
        roomId: null,
        kind: 'other',
        position: { x: 0.5, y: 0.5 },
        mobility: 'editable',
        display: { label: '', icon: 'mdi:shape' },
        bindings: { entityId: null, primaryAction: null, advancedPopupId: null },
        state: { value: 'unknown', confidence: 'unknown' },
      } as Device);
    return {
      ...base,
      display: { ...base.display, ...(this.moduleDraft ? { modules: this.moduleDraft } : {}) },
      bindings: { ...base.bindings, controls: this.sheet?.controls ?? base.bindings.controls },
    };
  }
  /** The line under a module's name (#71): what it does today, without opening it. */
  private moduleLine(id: ModuleId, device?: Device): string {
    if (!device) return '';
    // The draft (controls being edited), not the last saved version.
    device = this.moduleDevice(device);
    const said = (part: Summary) => t(part.key, part.vars);
    const summary = moduleSummary(id, device, {
      rules: rulesForSymbol(this.configuration.rules ?? [], device.id).length + (device.display.alerts?.length ?? 0),
      controlLabel: control => device.bindings.controls?.find(c => c.id === control)?.label,
      fullControl: id === 'control' ? this.fullControlCount(device) : undefined,
      autoIndicators: id === 'indicators' ? autoIndicators(device, this._hass) : undefined,
    });
    return (Array.isArray(summary) ? summary : [summary]).map(said).join(' ');
  }
  /** Pieces of a Home Assistant device's full control (mockup v18), when nothing else draws its control. */
  private fullControlCount(device: Device): number {
    const entityId = device.bindings.entityId;
    if (!entityId || device.bindings.remoteId || device.bindings.irRemoteId || device.bindings.layout?.length) return 0;
    return haPieces(entityId, this._hass?.states[entityId])?.remote.layout?.length ?? 0;
  }
  private moduleBlock(id: ModuleId, body: string, device?: Device): string {
    const active = modulesOf(this.moduleDevice(device), this._hass).includes(id);
    const sectionId =
      (
        { device: 'device-binding', rules: 'device-alerts', control: 'device-controls-section' } as Partial<
          Record<ModuleId, string>
        >
      )[id] ?? 'module-' + id;
    const title = `<hm-icon class="module-icon" icon="${MODULE_ICONS[id]}" aria-hidden="true"></hm-icon><span class="module-text"><span class="module-name">${esc(t(MODULE_LABELS[id]))}</span><span class="module-sum">${esc(this.moduleLine(id, device))}</span></span>`;
    return `<div data-module="${id}" class="module-card"${active ? '' : ' hidden'}>${this.section(sectionId, title, `${body}<div class="module-foot">${this.ib('module-remove', t('Quitar módulo'), 'mdi:trash-can-outline', `data-module-id="${id}"`)}</div>`, MODULE_HELP[id])}</div>`;
  }
  private moduleMenu(device?: Device): string {
    // 0.13: the modules not used yet, as chips; what each does is its tooltip.
    const chips = moduleChoices(this.moduleDevice(device), this._hass)
      .filter(choice => !choice.present)
      // 0.13: new panels are made in the designer; this module stays only for plans that have one.
      .filter(choice => choice.id !== 'native' || Object.keys(this.configuration.panels).length > 0)
      .map(
        choice =>
          `<button type="button" class="module-add-row" data-command="module-add" data-module-id="${choice.id}" title="${esc(t(choice.reason ?? MODULE_PURPOSE[choice.id]))}" aria-label="${esc(t(MODULE_LABELS[choice.id]))}"${choice.reason ? ' disabled' : ''}><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon><hm-icon icon="${MODULE_ICONS[choice.id]}" aria-hidden="true"></hm-icon><span>${esc(t(MODULE_LABELS[choice.id]))}</span></button>`,
      )
      .join('');
    return `${chips ? `<div class="lbl">${esc(t('Agregar'))}<span class="grow"></span></div><div class="addmods module-menu" role="group" aria-label="${esc(t('Agregar'))}">${chips}</div>` : ''}${this.ib('module-undo', t('Deshacer cambio de módulo'), 'mdi:undo', this.moduleUndo ? '' : 'hidden')}`;
  }
  private updateModules(): void {
    const active = modulesOf(this.moduleDevice(), this._hass);
    for (const node of this.root.querySelectorAll<HTMLElement>('[data-module]'))
      node.hidden = !active.includes(node.dataset.module as ModuleId);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-command="module-add"]')) {
      const choice = moduleChoices(this.moduleDevice(), this._hass).find(c => c.id === button.dataset.moduleId)!;
      button.disabled = choice.present || !!choice.reason;
      button.textContent =
        t(MODULE_LABELS[choice.id]) + ' · ' + t(choice.present ? 'Ya está' : (choice.reason ?? 'Agregar'));
    }
    const undo = this.root.querySelector<HTMLElement>('[data-command="module-undo"]');
    if (undo) undo.hidden = !this.moduleUndo;
  }

  private rulesView?: RulesEditor;
  private automationsView?: Automations23;
  /** Actions HomeManager automations send, once their list was read (Home status). */
  private automationActions?: Set<string>;
  private healthFilter: HealthFilter = 'all';
  private readonly controlDesigner = new ControlDesigner();
  private symbolRules(device?: Device): string {
    // 0.13 Alerts: the ones that use this symbol, each opens to be edited; ＋ makes a new one for it.
    const rules = device ? rulesForSymbol(this.configuration.rules ?? [], device.id) : [];
    const row = (level: string, name: string, key: string, on: boolean) =>
      `<div class="symbol-rule${on ? '' : ' off'}" data-level="${esc(level)}"><span class="rule-dot" aria-hidden="true"></span><span class="rule-name">${esc(name)}</span><button type="button" class="hm-icon-button small" data-command="rules-open" data-rule="${esc(key)}" aria-label="${esc(t('Editar alerta'))}" title="${esc(t('Editar alerta'))}"><hm-icon icon="mdi:pencil-outline" aria-hidden="true"></hm-icon></button></div>`;
    return `<div class="symbol-rules">${rules.map(r => row(r.level, r.name, r.id, r.enabled)).join('')}${(device?.display.alerts ?? []).map((r, index) => row(r.level, readingName(r.reading, this._hass), `legacy:${device!.id}:${index}`, r.enabled !== false)).join('')}</div><button type="button" class="hm-icon-button small" data-command="rules-create" aria-label="${esc(t('Nueva alerta para este símbolo'))}" title="${esc(t('Nueva alerta para este símbolo'))}"><hm-icon icon="mdi:bell-plus-outline" aria-hidden="true"></hm-icon></button>`;
  }
  openRules(createFor?: string, rule?: string): void {
    if (!this.flushDevice()) return;
    this.surface = 'settings';
    this.settingsSection = 'rules-section';
    this.settingsView = 'section';
    this.render();
    if (createFor) this.rulesView?.createFor(createFor);
    else if (rule) this.rulesView?.openRule(rule);
  }
  private alertDraft?: AlertSettingsDraft;
  /** Sheet model of the device being edited (controls, tap, pins, size). */
  private sheet?: SheetModel;
  /** F4 (mockup v18): what a tap and a hold do, as groups of icons: Open · Go to · Other · Use a
   * control. No advanced panel. The hidden select keeps the one path that applies a choice. */
  /** 0.15 (mockup v18): a Home Assistant device's own controls a tap or a hold can use. */
  private gesturePieces(): [string, string, string][] {
    const device = this.device();
    const entityId = device?.bindings.entityId;
    if (!device || !entityId || device.bindings.remoteId || device.bindings.irRemoteId || device.bindings.layout?.length) return [];
    const pieces = haPieces(entityId, this._hass?.states[entityId]);
    return (pieces?.remote.layout ?? [])
      .filter(piece => piece.type === 'toggle' || piece.type === 'modes')
      .map(piece => [piece.id, piece.icon ?? 'mdi:gesture-tap-button', piece.label ?? piece.id] as [string, string, string]);
  }
  private gesturesForm(): string {
    const value = (binding: GestureBinding | undefined) =>
      typeof binding === 'object' && binding
        ? '@' + binding.action + (binding.controlId ? ':' + binding.controlId : '')
        : (binding ?? '');
    const groups: [string, [string, string, string][]][] = [
      [
        t('Abrir'),
        [
          ['', 'mdi:auto', t('Automático')],
          ['@screen', 'mdi:screen', t('Su pantalla')],
          ['@more-info', 'mdi:haInfo', t('Ficha de HA')],
        ],
      ],
      [
        t('Ir a'),
        [
          ['@navigate', 'mdi:page', t('Página de HA')],
          ['@url', 'mdi:web', t('Enlace o app')],
        ],
      ],
      [
        t('Otros'),
        [
          ['@choose', 'mdi:menu', t('Menú de opciones')],
          ['@none', 'mdi:nothing', t('Nada')],
        ],
      ],
      [
        t('Usar un control'),
        [
          ['@panel', 'mdi:remote', t('Control completo')],
          ...this.sheet!.controls.map(c => [c.id, 'mdi:gesture-tap-button', c.label] as [string, string, string]),
          ...this.gesturePieces(),
        ],
      ],
    ];
    const block = (gesture: 'tap' | 'hold', label: string, icon: string, binding: GestureBinding | undefined) => {
      const current = value(binding).replace('@control:', '');
      const all = groups.flatMap(([, options]) => options);
      const chosen = all.find(([id]) => id === current) ?? all[0];
      const name = chosen[2];
      return `<div class="gsub"><div class="gsub-h"><hm-icon icon="${icon}" aria-hidden="true"></hm-icon><b>${esc(t(label))}</b><span class="sub">${esc(name)}</span></div>${groups
        .filter(([, options]) => options.length)
        .map(
          ([group, options]) =>
            `<div class="gsub-g"><span class="mini">${esc(group)}</span><div class="tiles" role="radiogroup" aria-label="${esc(group)}" title="${esc(this.automaticGesture(gesture))}">${options
              .map(
                ([id, ic, text]) =>
                  `<button type="button" class="tl" role="radio" data-command="gesture-pick" data-gesture-key="${gesture}" data-gesture-value="${esc(id)}" aria-checked="${id === current}" aria-label="${esc(text)}" title="${esc(text)}"><hm-icon icon="${esc(ic)}" aria-hidden="true"></hm-icon></button>`,
              )
              .join('')}${options.some(([id]) => id === current) ? `<span class="tsaid">${esc(chosen[2])}</span>` : ''}</div></div>`,
        )
        .join(
          '',
        )}<select data-gesture="${gesture}" hidden aria-hidden="true" tabindex="-1">${all.map(([id]) => option(id.startsWith('@') || id === '' ? id : id, id, current)).join('')}</select><div class="gesture-extra">${gestureExtra(gesture, binding)}</div></div>`;
    };
    return (
      block('tap', 'Al tocar', 'mdi:gesture-tap', this.sheet?.tapAction ?? this.sheet?.tap) +
      block('hold', 'Al mantener', 'mdi:gesture-tap-hold', this.sheet?.hold)
    );
  }
  /** 0.13 (was Advanced › Logical actions): the actions this symbol's controls send,
   * each edited from here; ＋ makes a new one. */
  /** 0.14 · N, as in the mockup: how the symbol sends, the chosen control with its preview, «Edit» and
   * «Open in Controls», one door to add another, and which of its pieces go on the plan. Nothing of
   * before is lost: Home Assistant's own buttons and actions are under «Home Assistant». */
  private controlVia?: { device: string; via: 'ha' | 'ir' | 'rf' };
  private controlModule(device: Device | undefined, hidden: string): string {
    const remoteId = device?.bindings.remoteId ?? '';
    const irRemoteId = device?.bindings.irRemoteId ?? '';
    const via =
      this.controlVia && this.controlVia.device === (device?.id ?? '')
        ? this.controlVia.via
        : remoteId
          ? 'rf'
          : irRemoteId
            ? 'ir'
            : 'ha';
    const ways = [
      ['ha', 'mdi:home-assistant', t('Home Assistant')],
      ['ir', 'mdi:remote', t('Infrarrojo (IR)')],
      ['rf', 'mdi:access-point', t('Radio (RF)')],
    ] as const;
    const row = (glyph: string, label: string, control: string) =>
      `<div class="cm-row"><hm-icon icon="${glyph}" aria-hidden="true"></hm-icon><span class="cm-lbl">${esc(label)}</span><div class="cm-ctl">${control}</div></div>`;
    let html = row(
      'mdi:send-outline',
      t('Envía por'),
      `<div class="cm-via" role="group" aria-label="${esc(t('Envía por'))}">${ways
        .map(
          ([id, glyph, label]) =>
            `<button type="button" data-command="control-via" data-via="${id}" aria-pressed="${via === id}" aria-label="${esc(label)}" title="${esc(label)}"><hm-icon icon="${glyph}" aria-hidden="true"></hm-icon></button>`,
        )
        .join('')}</div>`,
    );
    const infrared = this.irRemotes ?? [];
    const list: { id: string; name: string }[] = via === 'rf' ? this.remotes : via === 'ir' ? infrared : [];
    const chosenId = via === 'rf' ? remoteId : via === 'ir' ? irRemoteId : '';
    if (via !== 'ha')
      html += row(
        'mdi:access-point',
        t('Control aprendido'),
        `<select data-control-remote="${via}" aria-label="${esc(t('Control aprendido'))}"><option value="">—</option>${list
          .map(
            remote =>
              `<option value="${esc(remote.id)}"${remote.id === chosenId ? ' selected' : ''}>${esc(remote.name)}</option>`,
          )
          .join('')}${
          chosenId && !list.some(remote => remote.id === chosenId)
            ? `<option value="${esc(chosenId)}" selected>${esc(chosenId)}</option>`
            : ''
        }</select>`,
      );
    html +=
      this.controlPicking && this.controlPicking === device?.id
        ? '<div class="ctl-pick" data-ctl-pick></div>'
        : `<button type="button" class="ctl-add cm-add" data-command="control-pick"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon>${esc(t('Agregar otro control a este símbolo'))}</button>`;
    // The chosen control, as a card with its preview.
    const rfRemote = via === 'rf' ? this.remotes.find(item => item.id === remoteId) : undefined;
    const irRemote = via === 'ir' ? infrared.find(item => item.id === irRemoteId) : undefined;
    const drawn =
      rfRemote ??
      (irRemote
        ? drawIr(irRemote)
        : via === 'ha' && device
          ? designRemote(device, this.configuration, this.sheet?.controls ?? device.bindings.controls ?? [])
          : undefined);
    const empty = !!drawn && !rfRemote && !irRemote && !layoutOf(drawn).some(piece => piece.type !== 'canvas');
    // 0.15 (mockup v18): a Home Assistant device has its full control already; the card shows it.
    const entityId = device?.bindings.entityId ?? '';
    const haControls = entityId ? entityControls(entityId, this._hass?.states[entityId] as never) : [];
    const haKind = device ? lookKind(device, this._hass) : 'plain';
    // It wins over old «Home Assistant buttons» too: those are from before (no migrations).
    const haReady = via === 'ha' && !rfRemote && !irRemote && !device?.bindings.layout?.length && hasHaFullControl(haKind, haControls);
    this.haPreview = haReady ? haFullControl(haKind, haControls, this._hass?.states[entityId]) : undefined;
    if (haReady) {
      this.controlPreview = undefined;
      const count = device ? this.fullControlCount(device) : 0;
      html += `<div class="cm-card"><div class="cm-prev cm-ha" data-cm-ha aria-hidden="true"></div><div class="cm-info"><b>${esc(t('Control completo'))}</b><small>${esc(count === 1 ? t('1 control') : t('{count} controles', { count }))} · ${esc(t(STYLE_NAMES[globalControlStyle()]))}</small><button type="button" class="primary" data-command="design-open" data-via="ha"><hm-icon icon="mdi:pencil" aria-hidden="true"></hm-icon>${esc(t('Editar'))}</button></div></div>`;
    } else if (empty) {
      // 0.14 · a symbol with no control yet: one door to create it, not a «Full control · 0 pieces» card.
      this.controlPreview = undefined;
      html += `<div class="cm-card cm-empty"><hm-icon icon="mdi:remote" aria-hidden="true"></hm-icon><div class="cm-info"><b>${esc(t('Todavía no tiene un control'))}</b><button type="button" class="primary" data-command="design-open" data-via="ha"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon>${esc(t('Crear el control'))}</button></div></div>`;
    } else if (drawn) {
      const canvas = layoutOf(drawn).find(piece => piece.type === 'canvas');
      const style = t(STYLE_NAMES[canvas?.style ?? globalControlStyle()]);
      const pieces = layoutOf(drawn).filter(piece => piece.type !== 'canvas').length;
      const learned = rfRemote ?? irRemote;
      const name = learned ? learned.name : t('Control completo');
      const count = learned
        ? learned.buttons.length === 1
          ? t('1 botón')
          : t('{count} botones', { count: learned.buttons.length })
        : pieces === 1
          ? t('1 pieza')
          : t('{count} piezas', { count: pieces });
      this.controlPreview = drawn;
      html += `<div class="cm-card"><div class="cm-prev" data-cm-preview aria-hidden="true"></div><div class="cm-info"><b>${esc(name)}</b><small>${esc(count)} · ${esc(style)}</small><button type="button" class="primary" data-command="${learned ? 'control-edit' : 'design-open'}" data-via="${via}"><hm-icon icon="mdi:pencil" aria-hidden="true"></hm-icon>${esc(t('Editar'))}</button>${
        learned
          ? `<button type="button" data-command="control-open" data-via="${via}"><hm-icon icon="mdi:remote" aria-hidden="true"></hm-icon>${esc(t('Abrir en Controles'))}</button>`
          : ''
      }</div></div>`;
    } else this.controlPreview = undefined;
    // The old «Home Assistant buttons» builder stays only for a device with no full control of its own.
    if (via === 'ha' && !haReady)
      html += `<div class="ctl-host">${this.controlsSection(true)}</div>${this.symbolActions(device)}`;
    return hidden + html + (device ? this.attachedBlock(device) : '');
  }
  /** The control drawn small in its card; mounted after each render. */
  private controlPreview?: Parameters<typeof layoutOf>[0];
  /** «On the plan» (mockup v18): the symbol with its pieces around it, and the open piece alone. */
  private mountAttachedPreviews(): void {
    const device = this.device();
    const map = this.root.querySelector<HTMLElement>('[data-att-map]');
    const alone = this.root.querySelectorAll<HTMLElement>('[data-att-prev]');
    if (!device || (!map && !alone.length)) return;
    const { pieces, buttons, values } = this.attachable(device);
    const list = device.display.attached ?? [];
    const read = () => {
      const states = this._hass?.states ?? {};
      return values ? Object.assign(Object.create(states), values()) : states;
    };
    const canvas = { id: 'canvas', type: 'canvas', x: 0, y: 0, w: 1, h: 1, buttons: [], label: null, icon: null } as RfWidget;
    const draw = (item: AttachedPiece): HTMLElement | null => {
      const piece = pieces.find(entry => entry.id === item.piece);
      if (!piece) return null;
      const box = document.createElement('div');
      box.className = 'apc';
      box.style.cssText = `width:${item.w}px;height:${item.h}px;display:flex;opacity:${(item.look?.opacity ?? 100) / 100}`;
      const view = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
      view.setAttribute('bare', '');
      view.style.cssText = 'flex:1;min-width:0;min-height:0';
      view.inert = true;
      view.readValues = read;
      view.history = (entity, period, attribute) => historySeries(this._hass, entity, period, attribute);
      box.append(view);
      view.remote = { id: device.id, buttons: buttons as never, parts: [], layout: [canvas, attachedLook(piece, item)] };
      return box;
    };
    for (const host of alone) {
      const item = list.find(entry => entry.id === host.dataset.attPrev);
      const box = item && draw(item);
      if (box) {
        box.style.position = 'relative';
        host.append(box);
      }
    }
    if (!map) return;
    // Everything around the symbol, scaled down to fit the box.
    const half = 24;
    let left = -half,
      top = -half,
      right = half,
      bottom = half;
    for (const item of list) {
      left = Math.min(left, item.dx);
      top = Math.min(top, item.dy);
      right = Math.max(right, item.dx + item.w);
      bottom = Math.max(bottom, item.dy + item.h);
    }
    const width = map.clientWidth || 300;
    const height = map.clientHeight || 230;
    const k = Math.min(1, (width - 32) / (right - left), (height - 32) / (bottom - top));
    const stage = document.createElement('div');
    stage.style.cssText = `position:absolute;left:${(width - (right - left) * k) / 2 - left * k}px;top:${(height - (bottom - top) * k) / 2 - top * k}px;transform:scale(${k});transform-origin:0 0`;
    const spec = symbolSpec(device, this._hass, Date.now());
    stage.insertAdjacentHTML('beforeend', `<div class="amk marker"><span class="primary">${renderSymbol(spec)}</span></div>`);
    for (const item of list) {
      const box = draw(item);
      if (!box) continue;
      box.style.left = `${item.dx}px`;
      box.style.top = `${item.dy}px`;
      stage.append(box);
    }
    map.append(stage);
  }
  /** A Home Assistant device's full control, drawn small in its card. */
  private haPreview?: string;
  private mountControlPreview(): void {
    const ha = this.root.querySelector<HTMLElement>('[data-cm-ha]');
    if (ha && this.haPreview) {
      const view = document.createElement('homemanager-ha-control') as HomeManagerHaControl;
      view.inert = true;
      view.html = this.haPreview;
      ha.append(view);
    }
    const host = this.root.querySelector<HTMLElement>('[data-cm-preview]');
    if (!host || !this.controlPreview) return;
    const view = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
    view.setAttribute('data-template', '');
    view.preview = true;
    view.inert = true;
    host.append(view);
    view.remote = this.controlPreview as never;
  }
  private symbolActions(device?: Device): string {
    if (!device) return '';
    const text = JSON.stringify({ device, sheet: this.sheet });
    const choices = this.actionChoices().filter(choice => text.includes(JSON.stringify(choice.id)));
    const row = (choice: { id: string; label: string }) =>
      `<div class="symbol-action"><hm-icon icon="mdi:flash-outline" aria-hidden="true"></hm-icon><span class="txt"><b>${esc(choice.label)}</b></span><button type="button" class="hm-icon-button small" data-command="action-edit" data-action="${esc(choice.id)}" aria-label="${esc(t('Editar acción {name}', { name: choice.label }))}" title="${esc(t('Editar acción'))}"><hm-icon icon="mdi:pencil-outline" aria-hidden="true"></hm-icon></button></div>`;
    return `<div class="lbl">${esc(t('Acciones'))}<span class="grow"></span><button type="button" class="hm-icon-button small" data-command="action-new" aria-label="${esc(t('Nueva acción'))}" title="${esc(t('Nueva acción'))}"><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon></button></div><div class="symbol-actions">${choices.map(row).join('')}</div>`;
  }
  private controlsSection(inside = false): string {
    return renderControlsEditor(this.sheet!, this.suggestions(), this.actionChoices(), inside);
  }
  /** New suggestions for the action selects, without replacing anything else:
   * this runs on a field's change, often in the middle of a click elsewhere. */
  private refreshSuggestions(): void {
    if (!this.sheet) return;
    const suggestions = this.suggestions();
    const actions = this.actionChoices();
    for (const select of this.root.querySelectorAll<HTMLSelectElement>('.ctl-host select[data-field=action]')) {
      const control = this.sheet.controls[Number(select.dataset.ctl)];
      const step = control?.steps[Number(select.dataset.step)];
      if (step) select.innerHTML = actionOptionsHtml(step.actionId, suggestions, actions);
    }
  }
  private actionChoices(): { id: string; label: string }[] {
    // A person's name for what it acts on, never its entity_id (#71).
    const name = (entityId: string) => {
      const friendly = friendlyName(this._hass, entityId);
      return friendly && friendly !== entityId ? friendly : entityId.replace(/^[^.]+\./, '').replace(/_/g, ' ');
    };
    return Object.entries(this.configuration.actions).map(([id, action]) => ({ id, label: actionName(action, name) }));
  }
  private paintControls(): void {
    const host = this.root.querySelector<HTMLElement>('.ctl-host');
    if (!host || !this.sheet) return;
    host.innerHTML = this.controlsSection();
    const gestures = this.root.querySelector('.gestures-host');
    if (gestures) gestures.innerHTML = this.gesturesForm();
    const device = this.device();
    for (const id of ['control', 'gestures'] as const) {
      const line = this.root.querySelector(`[data-module=${id}] .module-sum`);
      if (line) line.textContent = this.moduleLine(id, device);
    }
    this.updateModules();
    const sizes = this.root.querySelector('.size-host');
    if (sizes) sizes.innerHTML = renderSymbolSize(this.sheet.size);
    this.wirePickers();
  }
  private wirePickers(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action=binding],[data-action=pick-new]'))
      button.onclick = () => this.pickDevice(button.dataset.action === 'pick-new');
    for (const field of this.root.querySelectorAll<HTMLInputElement>('input[data-entity-picker]'))
      enhanceEntityInput(field, () => this._hass);
    // Icons of the session's entities join the built-in suggestions.
    const extra = [
      ...new Set(
        Object.values(this._hass?.states ?? {})
          .map(entity => entity.attributes?.icon)
          .filter((icon): icon is string => typeof icon === 'string'),
      ),
    ].slice(0, 300);
    for (const picker of this.root.querySelectorAll<HTMLElement & { extra: string[] }>('homemanager-icon-picker')) {
      picker.extra = extra;
      picker.dataset.theme = this.dataset.theme ?? '';
    }
  }
  private bindingSummary(bindings?: Device['bindings'] | DeviceSelection): string {
    const entityId = bindings?.entityId,
      deviceId = bindings?.deviceId;
    const registry = deviceId ? this._hass?.devices?.[deviceId] : undefined;
    const name = registry
      ? deviceName(registry, this._hass)
      : entityId
        ? personName(this._hass?.states[entityId]?.attributes?.friendly_name, readingName(entityId, this._hass))
        : t('Sin vincular');
    const detail =
      deviceId && entityId
        ? readingName(entityId, this._hass)
        : entityId
          ? t('Vínculo de lectura conservado')
          : t('Elegí qué querés ver en el plano.');
    const listed = (bindings as { readings?: string[] } | undefined)?.readings;
    const count = new Set([...(entityId ? [entityId] : []), ...(Array.isArray(listed) ? listed : [])]).size;
    const sub = entityId
      ? `${entityId}${count ? ` · ${count === 1 ? t('1 lectura') : t('{count} lecturas', { count })}` : ''}`
      : detail;
    const action = deviceId ? t('Cambiar dispositivo') : t('Vincular dispositivo');
    void uiBinding;
    return (
      `<div class="devcard"><span class="dc-tile"><hm-icon icon="${entityId ? 'mdi:link-variant' : 'mdi:link-variant-off'}" aria-hidden="true"></hm-icon></span><span class="dc-tx"><b>${esc(name)}</b><small>${esc(sub)}</small></span><button type="button" class="ib" data-action="binding" aria-label="${esc(action)}" title="${esc(action)}"><hm-icon icon="${entityId ? 'mdi:pencil' : 'mdi:link-variant'}" aria-hidden="true"></hm-icon></button></div>` +
      (bindings && bindingIssues(bindings, this._hass).length
        ? uiNotice(t('Una lectura falta o ya no pertenece a este dispositivo. Revisá el vínculo.'), 'alert')
        : '')
    );
  }
  private pickDevice(adding = false): void {
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    const get = (name: string) => form?.querySelector<HTMLInputElement>(`[name=${name}]`)?.value ?? '';
    const entityId = get('entityId');
    const binding =
      !adding && entityId
        ? {
            entityId,
            ...(get('deviceId') ? { deviceId: get('deviceId') } : {}),
            readings: get('readings') ? JSON.parse(get('readings')) : [],
          }
        : undefined;
    const preferred = this.configuration.rooms.find(room => room.id === get('roomId'))?.label;
    const trigger = this.root.activeElement as HTMLElement | null;
    openDevicePicker(this.root, this._hass, this.configuration.catalog.devices, binding, preferred, selection => {
      if (!selection) {
        trigger?.focus();
        return;
      }
      if (adding) {
        this.addFromEntity(selection.entityId, selection);
        return;
      }
      if (!form?.isConnected) return;
      for (const [name, value] of Object.entries({
        entityId: selection.entityId,
        deviceId: selection.deviceId ?? '',
        readings: selection.deviceId ? JSON.stringify(selection.readings) : '',
      }))
        form.querySelector<HTMLInputElement>(`[name=${name}]`)!.value = value;
      this.root.querySelector('[data-binding-summary]')!.innerHTML = this.bindingSummary(selection);
      form.querySelector<HTMLInputElement>('[name=entityId]')!.dispatchEvent(new Event('change', { bubbles: true }));
      this.wirePickers();
      this.root.querySelector<HTMLButtonElement>('[data-action=binding]')?.focus();
    });
  }
  /** Entity of the sheet: the field as typed, else the saved binding. */
  private sheetEntity(): string | null {
    const typed = this.root.querySelector<HTMLInputElement>('#device-form [name=entityId]')?.value.trim();
    if (typed !== undefined) return typed && this._hass?.states[typed] ? typed : null;
    return this.device()?.bindings.entityId ?? null;
  }
  /** RF remotes, to choose the one a device's panel draws. Admins only, like
   * the editor itself; without the RF manager the list stays empty. */
  private remotes: RfRemote[] = [];
  private irRemotes?: IrRemote[];
  private loadRemotes(): void {
    const hass = this._hass;
    if (!hass?.callWS || hass.user?.is_admin !== true) return;
    rf.library(hass)
      .then(library => {
        this.remotes = library.remotes;
        if (library.remotes.length && this.surface === 'device') this.render();
      })
      .catch(() => undefined);
    void remoteLibrary
      .library(hass)
      .then(items => {
        if (this._hass?.connection !== hass.connection) return;
        this.irRemotes = items;
        if (items.length && this.surface === 'device') this.render();
      })
      .catch(() => undefined);
  }
  private remoteOf(entityId: string | null): string | null {
    const entity = entityId ? this._hass?.states[entityId] : undefined;
    const fromEntity = entity?.attributes?.homemanager_remote ?? entity?.attributes?.homemanager_remote_button;
    const chosen = this.root.querySelector<HTMLSelectElement>('#device-form [name=remoteId], [name=remoteId]')?.value;
    return chosen || this.device()?.bindings.remoteId || (typeof fromEntity === 'string' ? fromEntity : null);
  }
  private irRemoteOf(entityId: string | null): string | null {
    const fromEntity = entityId ? this._hass?.states[entityId]?.attributes?.homemanager_ir_remote : undefined;
    const chosen = this.root.querySelector<HTMLSelectElement>('[name=irRemoteId]')?.value;
    return chosen || this.device()?.bindings.irRemoteId || (typeof fromEntity === 'string' ? fromEntity : null);
  }
  /** What a step can do without writing an action by hand: the simple services
   * of the device's entity, and for an RF remote also its other parts (a light
   * of the same remote, say) and its loose buttons. Picking one creates the action. */
  private suggestions(): Suggestion[] {
    const names = SIMPLE_SERVICES();
    const found: Suggestion[] = [];
    const entityId = this.sheetEntity();
    const add = (id: string) => {
      const domain = id.split('.')[0];
      const group = friendlyName(this._hass, id);
      for (const service of ALLOWED[domain] ?? [])
        if (names[service] && this.canSuggest(id, domain, service))
          found.push({
            value: `new:${domain}.${service}:${id}`,
            // A button is named by what it is ("Deep clean"), not by "Press".
            label:
              domain === 'button'
                ? readingName(id, this._hass) || serviceLabel(service, domain)
                : serviceLabel(service, domain),
            group,
          });
    };
    if (entityId) add(entityId);
    const infrared = this.irRemoteOf(entityId);
    if (infrared) {
      for (const [id, state] of Object.entries(this._hass?.states ?? {}))
        if (id !== entityId && state.attributes?.homemanager_ir_remote === infrared) add(id);
    }
    const remote = this.remoteOf(entityId);
    if (remote) {
      const remoteName = this.remotes.find(item => item.id === remote)?.name ?? '';
      const buttons: Suggestion[] = [];
      for (const [id, state] of Object.entries(this._hass?.states ?? {})) {
        if (id === entityId) continue;
        if (state.attributes?.homemanager_remote === remote) add(id);
        else if (state.attributes?.homemanager_remote_button === remote)
          buttons.push({
            value: `new:button.press:${id}`,
            label:
              String(state.attributes?.friendly_name ?? id)
                .replace(remoteName, '')
                .trim() || id,
            group: t('Botones de {remote}', { remote: remoteName || remote }),
          });
      }
      found.push(...buttons);
    }
    return found;
  }
  private stateForm(device?: Device): string {
    if (!device) return `<p class="note">${esc(t('Seleccioná un icono para declarar su fuente.'))}</p>`;
    const source = this.configuration.stateSources[device.id];
    const kinds: [string, string][] = [
      ['optimistic', t('Lo que informa Home Assistant')],
      ['measured', t('Medido por un sensor independiente')],
      ['transmitter', t('Solo envío (sin lectura)')],
    ];
    const feedback = source?.feedback ?? 'optimistic';
    const icons: Record<string, string> = { optimistic: 'mdi:home', measured: 'mdi:sensor', transmitter: 'mdi:send' };
    return `<form id="state-form"><div class="look-row lab mrow"><hm-icon icon="mdi:db" aria-hidden="true"></hm-icon><span class="rl">${esc(t('Entidad'))}</span><input class="tx" name="entityId" value="${esc(source?.entityId ?? device.bindings.entityId ?? '')}" aria-label="${esc(t('Entidad de estado'))}" data-entity-picker="" placeholder="${esc(t('Sin fuente'))}"></div><div class="look-row lab mrow"><span></span><span class="rl">${esc(t('Atributo'))}</span><input class="tx" name="attribute" value="${esc(source?.attribute ?? '')}" aria-label="${esc(t('Atributo de estado'))}" placeholder="${esc(t('Estado principal'))}"></div><div class="look-row lab mrow"><span></span><span class="rl">${esc(t('Tipo de lectura'))}</span><div class="seg tseg icons" role="radiogroup" aria-label="${esc(t('Tipo de lectura'))}">${kinds
      .map(
        ([kind, label]) =>
          `<label title="${esc(label)}"><input type="radio" name="feedback" value="${kind}" aria-label="${esc(label)}"${kind === feedback ? ' checked' : ''}><hm-icon icon="${icons[kind]}" aria-hidden="true"></hm-icon></label>`,
      )
      .join('')}</div></div><div class="mact">${iconButton('reset', t('Restablecer valores sugeridos'), 'reset')}<button type="submit" class="primary" aria-label="${esc(t('Aplicar fuente'))}"><hm-icon icon="mdi:check" aria-hidden="true"></hm-icon>${esc(t('Aplicar'))}</button></div></form>`;
  }
  private actionForm(): string {
    const action = this.configuration.actions[this.actionId],
      domain = action?.domain ?? 'light';
    const targets = action
      ? Array.isArray(action.target.entity_id)
        ? action.target.entity_id.join(', ')
        : action.target.entity_id
      : '';
    return `<label class="field">${esc(t('Acción a editar'))}<select aria-label="${esc(t('Acción a editar'))}" id="action-select">${option('', t('Nueva acción'), this.actionId)}${Object.keys(
      this.configuration.actions,
    )
      .map(key => option(key, key, this.actionId))
      .join(
        '',
      )}</select></label><form id="action-form"><div class="grid">${input('actionId', t('ID de acción'), this.actionId, this.actionId ? 'required readonly' : 'required')}<label class="field">${esc(t('Dominio'))}<select name="domain" aria-label="${esc(t('Dominio'))}">${Object.keys(
      SERVICES,
    )
      .map(key => option(key, key, domain))
      .join(
        '',
      )}</select></label><label class="field">${esc(t('Servicio'))}<select name="service" aria-label="${esc(t('Servicio'))}">${SERVICES[domain].map(service => option(service, service, action?.service ?? SERVICES[domain][0])).join('')}</select></label>${input('targets', t('Destinos de la acción'), targets, `required placeholder="${esc(t('dominio.entidad; separá varios con comas'))}"`)}<label class="field full">${esc(t('Datos de la acción'))}<textarea name="data" aria-label="${esc(t('Datos de la acción'))}" maxlength="8192">${esc(JSON.stringify(action?.data ?? {}, null, 2))}</textarea></label></div><p class="note">${esc(t('Destinos explícitos; sin códigos de radio ni plantillas. Los scripts requieren comprobar sus parámetros y firma en HA.'))}</p><div class="actions"><button type="submit" class="primary">${esc(t('Aplicar acción'))}</button></div></form>`;
  }
  private controlRows(): string {
    return this.panelRows
      .map(
        (control, index) =>
          `<div class="control-row">${input(`control-id-${index}`, t('ID de control {n}', { n: index + 1 }), control.id, 'required')}${input(`control-label-${index}`, t('Nombre de control {n}', { n: index + 1 }), control.label, 'required')}<label class="field">Acción de control ${index + 1}<select name="control-action-${index}" aria-label="Acción de control ${index + 1}">${option('', t('Elegir acción'), control.actionId)}${control.actionId && !Object.hasOwn(this.configuration.actions, control.actionId) ? option(control.actionId, `${control.actionId} · pendiente`, control.actionId) : ''}${Object.keys(
            this.configuration.actions,
          )
            .map(key => option(key, key, control.actionId))
            .join(
              '',
            )}</select></label><button type="button" data-command="remove-control" data-index="${index}" aria-label="Quitar control ${index + 1}">×</button></div>`,
      )
      .join('');
  }
  private updateControlRows(): void {
    // Keep the other form values intact while adding/removing a row.
    const group = this.root.querySelector('#panel-form .controls');
    if (group) group.innerHTML = this.controlRows();
  }
  private panelForm(): string {
    const panel = this.configuration.panels[this.panelId];
    return `<label class="field">${esc(t('Panel a editar'))}<select id="panel-select" aria-label="${esc(t('Panel a editar'))}">${option('', t('Nuevo panel'), this.panelId)}${Object.keys(
      this.configuration.panels,
    )
      .map(key => option(key, key, this.panelId))
      .join(
        '',
      )}</select></label><form id="panel-form"><div class="grid">${input('panelId', t('ID de panel'), this.panelId, this.panelId ? 'required readonly' : 'required')}${input('title', t('Título del panel'), panel?.title ?? '', 'required')}<label class="field">${esc(t('Tipo de panel'))}<select name="kind" aria-label="${esc(t('Tipo de panel'))}">${option('device-controls', t('Controles de dispositivo'), panel?.kind ?? 'device-controls')}${option('rf-fan', t('Ventilador RF mediante scripts HA'), panel?.kind ?? 'device-controls')}</select></label></div><div class="controls" role="group" aria-label="${esc(t('Controles del panel'))}">${this.controlRows()}</div><button type="button" data-command="add-control">${esc(t('Agregar control'))}</button><div class="actions"><button type="submit" class="primary">${esc(t('Aplicar panel'))}</button></div></form>`;
  }
  /** Where to keep the drawing so it updates by itself (stage 4 of 0.10). */
  private linkedBox(): string {
    if (!this.homeId || !this.linkedReview || !integrationAvailable(this._hass) || this._hass?.user?.is_admin !== true)
      return '';
    if (this.linked === undefined) {
      this.linked = null;
      void this.loadLinked();
    }
    const linked = this.linked;
    if (!linked) return '';
    const pending = linked.state === 'ready' && linked.sha256 !== linked.seen_sha256;
    const text =
      linked.state === 'missing'
        ? t('Todavía no hay ningún archivo ahí.')
        : linked.state === 'too_large'
          ? t('El archivo es demasiado grande: admite hasta 3 MiB.')
          : linked.state === 'unreadable'
            ? t('El archivo no se pudo leer.')
            : pending
              ? t('Hay una versión del archivo sin aplicar.')
              : t('La última versión del archivo ya se aplicó o se ignoró.');
    // 0.13: one row, as in the mockup; what it does is in its ⓘ.
    const about = t(
      'Guardá el dibujo en este archivo de Home Assistant. Si no afecta espacios ni dispositivos se aplica solo, y si los afecta te pregunta.',
    );
    return `<div class="lbl">${esc(t('Plano vinculado'))}<span class="grow"></span></div><div class="k-row linked-box"><span class="ico-tile"><hm-icon icon="mdi:file-link-outline" aria-hidden="true"></hm-icon></span><span class="txt"><code>${esc(linked.path)}</code><span>${esc(text)}</span></span>${pending ? `<button type="button" class="hm-icon-button small" data-command="linked-review" aria-label="${esc(t('Revisar'))}" title="${esc(t('Revisar'))}"><hm-icon icon="mdi:file-compare" aria-hidden="true"></hm-icon></button>` : ''}<span class="hm-icon-button small info" role="img" aria-label="${esc(about)}" title="${esc(about)}"><hm-icon icon="mdi:information-outline" aria-hidden="true"></hm-icon></span></div>`;
  }
  private async loadLinked(): Promise<void> {
    if (!this._hass || !this.homeId) return;
    try {
      this.linked = await fetchLinkedPlan(this._hass, this.homeId);
      this.render();
    } catch {
      // An older integration simply has no linked plan to show.
    }
  }
  /** A drawing that did not come from a file input: same preview as any import. */
  importPlanSource(source: string): void {
    this.surface = 'settings';
    this.settingsSection = 'import-section';
    // First: rendering would take away the review dialog the preview may open.
    this.render();
    try {
      this.previewImport(source, true);
    } catch (error) {
      this.notice(error instanceof Error ? error.message : String(error));
    }
  }
  private connectAreas(): Record<string, { name?: string }> {
    return { ...this.connectCreated, ...this._hass?.areas };
  }
  private connectCatalog() {
    const devices = this.configuration.catalog.devices;
    return [...deviceCatalog(this._hass, devices), ...looseEntities(this._hass, devices)];
  }
  private connectForm(): string {
    const rooms = this.configuration.rooms;
    const areas = this.connectAreas();
    this.connectChoices = { ...suggestAreas(rooms, areas), ...this.connectChoices };
    return connectBody({
      rooms,
      areas,
      known: !!this._hass?.areas,
      choices: this.connectChoices,
      proposals: areaProposals(rooms, this.connectCatalog()),
      picked: this.connectPicked,
      busy: this.connectBusy,
    });
  }
  /** The only step that writes to Home Assistant, and only for the areas the button names. */
  private async connectApply(): Promise<void> {
    const hass = this._hass;
    if (!hass?.callWS || this.connectBusy) return;
    if (sharedAreas(this.connectChoices).length) {
      this.notice(t('Dos espacios no pueden compartir un área: sus dispositivos no sabrían a cuál ir.'));
      return;
    }
    this.connectBusy = true;
    this.render();
    const links: Record<string, string | null> = {};
    let failure = '';
    for (const room of this.configuration.rooms) {
      const choice = this.connectChoices[room.id];
      if (choice !== CREATE_AREA) {
        links[room.id] = choice || null;
        continue;
      }
      try {
        const area = await hass.callWS<{ area_id: string }>({ type: 'config/area_registry/create', name: room.label });
        this.connectCreated[area.area_id] = { name: room.label };
        this.connectChoices[room.id] = area.area_id;
        links[room.id] = area.area_id;
      } catch (error) {
        // What was created stays linked; this one can be retried or chosen by hand.
        failure = t('No se pudo crear el área «{room}»: {reason}', { room: room.label, reason: describeError(error) });
        break;
      }
    }
    this.connectBusy = false;
    this.emit(withAreaLinks(this.configuration, links));
    this.notice(failure || t('Espacios vinculados en el borrador. Guardá el plano para conservarlo.'));
  }
  private connectAdd(): void {
    const hass = this._hass;
    if (!hass) return;
    const rooms = this.configuration.rooms;
    const catalog = deviceCatalog(hass, this.configuration.catalog.devices);
    const proposals = areaProposals(rooms, this.connectCatalog());
    const rects = spaceRects(this.configuration);
    let next = this.configuration,
      added = 0;
    for (const proposal of proposals) {
      const devices = proposal.devices.filter(device => this.connectPicked.has(device.deviceId));
      const spots = spreadInRoom(rects[proposal.roomId] ?? [], devices.length);
      devices.forEach((device, index) => {
        const full = catalog.find(item => item.deviceId === device.deviceId);
        next = this.deviceFromEntity(
          next,
          device.primaryEntityId,
          isLooseEntity(device.deviceId) || !full
            ? undefined
            : {
                deviceId: device.deviceId,
                entityId: device.primaryEntityId,
                readings: pickerReadings(full)
                  .primary.slice(1)
                  .map(reading => reading.entityId),
              },
          { roomId: proposal.roomId, position: spots[index] },
        ).next;
        added++;
      });
    }
    if (!added) {
      this.notice(t('Marcá primero los dispositivos que querés agregar.'));
      return;
    }
    this.connectPicked.clear();
    this.emit(next);
    this.notice(
      t('{count} dispositivos agregados al borrador. Movelos a su lugar y guardá el plano.', { count: added }),
    );
  }
  private importForm(): string {
    const imported = this.imported;
    const history =
      this.homeId && integrationAvailable(this._hass)
        ? `<div class="lbl">${esc(t('Planos anteriores'))}<span class="grow"></span>${this.plans ? '' : `<button type="button" class="hm-icon-button small" data-command="plans" aria-label="${esc(t('Planos anteriores'))}" title="${esc(t('Ver planos anteriores'))}"><hm-icon icon="mdi:file-clock-outline" aria-hidden="true"></hm-icon></button>`}</div><div class="plans-box">${this.plans ? (this.plans.length ? `<div class="k-list plans">${this.plans.map(plan => `<div class="k-row plan"><span class="ico-tile"><hm-icon icon="mdi:file-clock-outline" aria-hidden="true"></hm-icon></span><span class="txt"><b>${esc(t('Revisión {n}', { n: plan.revision }))}</b><span>${esc(new Date(plan.created_at).toLocaleString(getLanguage()))} · ${Math.ceil(plan.bytes / 1024)} KiB</span></span><button type="button" class="hm-icon-button small" data-command="restore-plan" data-plan="${esc(plan.plan_id)}" aria-label="${esc(t('Restaurar'))}" title="${esc(t('Volver a este plano'))}"><hm-icon icon="mdi:restore" aria-hidden="true"></hm-icon></button></div>`).join('')}</div>` : `<p class="note">${esc(t('Todavía no hay planos anteriores.'))}</p>`) : ''}</div>`
        : '';
    return `<div class="copies"><button type="button" class="copy-tile" data-command="export" aria-label="${esc(t('Exportar JSON'))}" title="${esc(t('Exportar copia (JSON)'))}"><hm-icon icon="mdi:download" aria-hidden="true"></hm-icon></button><label class="drop"><hm-icon icon="mdi:upload" aria-hidden="true"></hm-icon><span><b>${esc(t('Importar'))}</b>JSON / SVG</span><input type="file" aria-label="${esc(t('Importar JSON o SVG'))}" accept=".json,.svg,application/json,image/svg+xml" id="import-file"></label></div>${history}${this.linkedBox()}${imported ? `<div class="preview"><h3>${esc(t('Resumen de importación'))}</h3><ul><li>Iconos nuevos: ${imported.summary.added.length}</li><li>Iconos eliminados: ${imported.summary.removed.length}</li><li>Iconos modificados: ${imported.summary.changed.length}</li><li>Acciones: ${imported.summary.actions}; paneles: ${imported.summary.panels}</li><li>Arquitectura: ${imported.summary.architectureChanged ? 'se reemplaza' : 'se conserva'}</li><li>Espacios nuevos: ${imported.summary.roomsAdded.length}; quitados: ${imported.summary.roomsRemoved.length}</li></ul>${importLossNote(imported.losses)}${imported.missingZones.length ? `<p class="note pending">Espacios sin zona en el nuevo plano: ${imported.missingZones.map(esc).join(', ')}. Sus dispositivos se conservan; el encuadre de esos espacios queda deshabilitado hasta agregar la zona.</p>` : ''}${imported.newZones.length ? `<p class="note">Zonas nuevas detectadas: ${imported.newZones.map(esc).join(', ')}. Podés agregarlas desde Espacios.</p>` : ''}${imported.viewBoxChanged ? `<fieldset class="mode"><legend>${esc(t('El viewBox cambió. ¿Cómo conservar las posiciones?'))}</legend><label class="check"><input type="radio" name="position-mode" value="drawing"${imported.positionMode === 'drawing' ? ' checked' : ''}><span>${esc(t('Mismo punto del dibujo (el plano se recortó o amplió)'))}</span></label><label class="check"><input type="radio" name="position-mode" value="relative"${imported.positionMode === 'relative' ? ' checked' : ''}><span>${esc(t('Misma proporción (el plano completo se reescaló)'))}</span></label></fieldset><p class="note pending">${esc(t('Exportá una copia actual antes de aplicar.'))}</p>` : ''}<div class="actions"><button type="button" data-command="cancel-import">${esc(t('Cancelar importación'))}</button><button type="button" data-command="backup">${esc(t('Exportar copia actual'))}</button><button type="button" class="primary" data-command="apply-import"${(imported.viewBoxChanged || losesData(imported.losses)) && !imported.backedUp ? ' disabled' : ''}>${esc(t('Aplicar importación al borrador'))}</button></div></div>` : ''}`;
  }
  private captureRows(): NativePanel['controls'] {
    const form = this.root.querySelector<HTMLFormElement>('#panel-form');
    if (!form) return this.panelRows;
    const data = new FormData(form);
    return this.panelRows.map((_, index) => ({
      id: value(data, `control-id-${index}`),
      label: value(data, `control-label-${index}`),
      actionId: value(data, `control-action-${index}`),
    }));
  }
  /** Homes, new home and RF belong to the sidebar panel: hand them up (#70). */
  private shellCommand(command: string, homeId?: string): void {
    this.dispatchEvent(
      new CustomEvent('homemanager-shell-command', {
        detail: { command, ...(homeId ? { homeId } : {}) },
        bubbles: true,
        composed: true,
      }),
    );
  }
  /** 0.14 · «Agregar un control al símbolo», as in the mockup: inside the symbol's panel, below the
   * controls it has, a search, «Todos» and «Controles aprendidos», with icon, name and how many
   * buttons; what the symbol already has is marked, the rest has its «+». */
  private controlPickerTab: 'all' | 'learned' = 'all';
  /** The symbol whose «Agregar un control» list is open ('' = none). */
  private controlPicking = '';
  private controlPickQuery = '';
  private mountControlPicker(): void {
    const host = this.root.querySelector<HTMLElement>('[data-ctl-pick]');
    if (!host || !this.controlPicking) return;
    const current = {
      rf: this.root.querySelector<HTMLInputElement>('[name=remoteId]')?.value ?? '',
      ir: this.root.querySelector<HTMLInputElement>('[name=irRemoteId]')?.value ?? '',
    };
    const rows = [
      ...this.remotes.map(remote => ({
        field: 'remoteId' as const,
        id: remote.id,
        name: remote.name,
        icon: remote.icon ?? 'mdi:remote',
        count: remote.buttons.length,
        tag: 'RF',
        group: t('Controles por radio'),
      })),
      ...(this.irRemotes ?? []).map(remote => ({
        field: 'irRemoteId' as const,
        id: remote.id,
        name: remote.name,
        icon: remote.icon ?? 'mdi:remote-tv',
        count: remote.buttons.length,
        tag: 'IR',
        group: t('Controles por infrarrojo'),
      })),
    ];
    const device = this.device();
    const draw = () => {
      const query = this.controlPickQuery;
      const needle = query.trim().toLowerCase();
      const shown = rows.filter(
        row => !needle || row.name.toLowerCase().includes(needle) || row.tag.toLowerCase() === needle,
      );
      const groups = [...new Set(shown.map(row => row.group))];
      const ha =
        this.controlPickerTab === 'all' &&
        device?.bindings.entityId &&
        (!needle || device.display.label.toLowerCase().includes(needle))
          ? `<div class="ctl-group">${esc(t('Home Assistant'))}</div><div class="ctl-row on"><hm-icon icon="${esc(device.display.icon)}" aria-hidden="true"></hm-icon><span class="ctl-name"><b>${esc(device.display.label)}</b><small>${esc(t('El aparato de este símbolo'))}</small></span><hm-icon class="ctl-mark" icon="mdi:check" aria-label="${esc(t('Ya está en el símbolo'))}"></hm-icon></div>`
          : '';
      const list = groups
        .map(
          group =>
            `<div class="ctl-group">${esc(group)}</div>${shown
              .filter(row => row.group === group)
              .map(row => {
                const on = (row.field === 'remoteId' ? current.rf : current.ir) === row.id;
                const what = on ? t('Ya está en el símbolo') : t('Agregar «{name}»', { name: row.name });
                return `<button type="button" class="ctl-row${on ? ' on' : ''}" data-pick-field="${row.field}" data-pick="${esc(row.id)}"${on ? ' aria-pressed="true"' : ''} title="${esc(what)}"><hm-icon icon="${esc(row.icon)}" aria-hidden="true"></hm-icon><span class="ctl-name"><b>${esc(row.name)}</b><small>${esc(t('{count} botones', { count: row.count }))} · ${row.tag}</small></span><hm-icon class="ctl-mark" icon="${on ? 'mdi:check' : 'mdi:plus'}" aria-hidden="true"></hm-icon></button>`;
              })
              .join('')}`,
        )
        .join('');
      host.innerHTML = `<div class="ctl-pick-head"><b>${esc(t('Agregar un control'))}</b><button type="button" class="hm-icon-button small" data-ctl-close aria-label="${esc(t('Cerrar'))}" title="${esc(t('Cerrar'))}"><hm-icon icon="mdi:close" aria-hidden="true"></hm-icon></button></div><input type="search" class="ctl-search" placeholder="${esc(t('Buscar'))}" aria-label="${esc(t('Buscar'))}" value="${esc(query)}"><div class="ctl-tabs" role="tablist">${(
        [
          ['all', t('Todos')],
          ['learned', t('Controles aprendidos')],
        ] as const
      )
        .map(
          ([key, label]) =>
            `<button type="button" role="tab" data-ctl-tab="${key}" aria-selected="${this.controlPickerTab === key}">${esc(label)}</button>`,
        )
        .join(
          '',
        )}</div><div class="ctl-results">${ha}${list || (ha ? '' : `<p class="note">${esc(rows.length ? t('Nada coincide con la búsqueda.') : t('Todavía no hay controles aprendidos.'))}</p>`)}</div>`;
      const search = host.querySelector<HTMLInputElement>('.ctl-search')!;
      search.addEventListener('input', () => {
        const at = search.selectionStart;
        this.controlPickQuery = search.value;
        draw();
        const again = host.querySelector<HTMLInputElement>('.ctl-search')!;
        again.focus();
        again.setSelectionRange(at, at);
      });
      host.querySelectorAll<HTMLButtonElement>('[data-ctl-tab]').forEach(tab =>
        tab.addEventListener('click', () => {
          this.controlPickerTab = tab.dataset.ctlTab as 'all' | 'learned';
          draw();
        }),
      );
      host.querySelector('[data-ctl-close]')?.addEventListener('click', () => {
        this.controlPicking = '';
        this.render();
        this.root.querySelector<HTMLElement>('[data-command=control-pick]')?.focus();
      });
      host.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button =>
        button.addEventListener('click', () => {
          if (button.getAttribute('aria-pressed') === 'true') return;
          this.controlPicking = '';
          this.setControlField(button.dataset.pickField as 'remoteId' | 'irRemoteId', button.dataset.pick!);
        }),
      );
    };
    draw();
  }
  /** Sets (or clears) the RF or IR control of the symbol in its form, as the old selects did. */
  private setControlField(field: 'remoteId' | 'irRemoteId', value: string): void {
    const input = this.root.querySelector<HTMLInputElement>(`[name=${field}]`);
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    this.flushDevice();
    this.render();
  }

  private onClick = (event: Event): void => {
    const saButton = (event.target as Element).closest<HTMLElement>(
      '.sa-host button, .sa-host [data-sa-color]',
    );
    if (saButton && saButton.tagName === 'BUTTON' && this.alertsEvent(saButton)) return;
    const fxButton = (event.target as Element).closest<HTMLElement>('.fx-host button');
    if (fxButton && this.fxEvent(fxButton)) return;
    const animButton = (event.target as Element).closest<HTMLElement>('.anim-host button');
    if (animButton && this.animEvent(animButton)) return;
    const valueButton = (event.target as Element).closest<HTMLElement>(
      '.values-host button[data-value-move], .values-host button[data-value-range-add], .values-host button[data-value-range-remove]',
    );
    if (valueButton && this.valuesEvent(valueButton)) return;
    const gestureButton = (event.target as Element).closest<HTMLElement>('button[data-gesture-for]');
    if (gestureButton) {
      this.onChange({ target: gestureButton } as unknown as Event);
      this.schedulePreview();
      return;
    }
    const app = (event.target as Element).closest<HTMLElement>('[data-app-command]');
    if (app) {
      this.shellCommand(app.dataset.appCommand!);
      return;
    }
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-command]');
    if (!button || button.disabled || !this.config) return;
    if (this.sheet && button.dataset.command !== 'design-open' && button.closest('.ctl-host, .size-host')) {
      const icon = this.root.querySelector<HTMLInputElement>('#device-form [name=icon]')?.value ?? 'mdi:shape';
      if (editCommand(this.sheet, button, this.suggestions(), icon)) {
        this.paintControls();
        const again = button.dataset.ctl
          ? this.root.querySelector<HTMLElement>(
              `.ctl-host [data-command="${button.dataset.command}"][data-ctl="${button.dataset.ctl}"]`,
            )
          : this.root.querySelector<HTMLElement>(
              button.dataset.size
                ? `.size-host [data-size="${button.dataset.size}"]`
                : `.ctl-host [data-command="${button.dataset.command}"]`,
            );
        (again ?? this.root.querySelector<HTMLElement>('.ctl-host .ctl:last-of-type input'))?.focus();
      }
      return;
    }
    // 0.15 (mockup v18): «?» of a module opens its help at the top of the module, and closes again.
    if (button.dataset.command === 'module-help' || button.dataset.command === 'module-help-close') {
      event.preventDefault();
      const ask =
        button.dataset.command === 'module-help'
          ? button
          : button.closest('.mhelp')?.previousElementSibling?.querySelector<HTMLElement>('.hq') ??
            button.closest('details')?.querySelector<HTMLElement>(':scope > summary .hq');
      const row = ask?.closest('.switch-row');
      const host = row ? row.parentElement : ask?.closest('details')?.querySelector(':scope > .section-body');
      const open = row ? row.nextElementSibling?.classList.contains('mhelp') : host?.firstElementChild?.classList.contains('mhelp');
      if (open) (row ? row.nextElementSibling : host?.firstElementChild)?.remove();
      else if (ask && host) {
        const box = `<div class="mhelp"><hm-icon icon="mdi:information-outline" aria-hidden="true"></hm-icon><span>${esc(ask.dataset.helpText ?? '')}</span><button type="button" class="ib" data-command="module-help-close" aria-label="${esc(t('Cerrar'))}" title="${esc(t('Cerrar'))}"><hm-icon icon="mdi:close" aria-hidden="true"></hm-icon></button></div>`;
        if (row) row.insertAdjacentHTML('afterend', box);
        else host.insertAdjacentHTML('afterbegin', box);
        const details = ask.closest('details');
        if (details && !row) details.open = true;
      }
      ask?.setAttribute('aria-expanded', String(!open));
      ask?.classList.toggle('on', !open);
      return;
    }
    // «?» in a Settings section head: its help opens under the head, and closes again.
    if (button.classList.contains('shelp')) {
      const head = button.closest('.shead');
      const box = head?.nextElementSibling;
      if (box?.classList.contains('shelpbox')) {
        box.remove();
        button.setAttribute('aria-expanded', 'false');
      } else {
        head?.insertAdjacentHTML('afterend', `<p class="shelpbox">${esc(button.dataset.helpText ?? '')}</p>`);
        button.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    try {
      switch (button.dataset.command) {
        case 'settings-save':
          this.dispatchEvent(new CustomEvent('homemanager-save', { bubbles: true, composed: true }));
          break;
        case 'view-save':
        case 'view-save-local':
        case 'view-clear':
        case 'view-clear-local':
          // The camera belongs to the card: it answers with the view (#94).
          this.dispatchEvent(
            new CustomEvent('homemanager-view', {
              bubbles: true,
              composed: true,
              detail: { command: button.dataset.command },
            }),
          );
          break;
        case 'settings-close':
          void this.leaveDesigner().then(leave => {
            if (!leave) return;
            this.designerFromSymbol = false;
            this.closeSurface();
          });
          break;
        case 'settings-list':
          this.settingsView = 'list';
          this.settingsSlide = 'back';
          this.render();
          this.root.querySelector<HTMLElement>(`[data-settings="${this.settingsSection}"]`)?.focus();
          break;
        case 'status-action': {
          const issue = this.homeStatus()[Number(button.dataset.status)];
          if (issue) this.statusAction(issue);
          break;
        }
        case 'health-action': {
          const issue = this.planHealth()?.issues[Number(button.dataset.issue)];
          if (issue) this.healthAction(issue);
          break;
        }
        case 'action-edit':
        case 'action-new':
          this.actionId = button.dataset.action ?? '';
          this.openSettings('actions-section');
          break;
        case 'control-pick':
          this.controlPicking = this.device()?.id ?? '';
          this.controlPickQuery = '';
          this.render();
          this.root.querySelector<HTMLInputElement>('[data-ctl-pick] .ctl-search')?.focus();
          break;
        case 'control-via':
          this.controlVia = { device: this.device()?.id ?? '', via: button.dataset.via as 'ha' | 'ir' | 'rf' };
          this.render();
          break;
        case 'control-edit':
        case 'control-open': {
          const device = this.device();
          if (!device || !this.flushDevice() || !this.appContext) break;
          const ir = button.dataset.via === 'ir';
          const id = ir ? device.bindings.irRemoteId : device.bindings.remoteId;
          if (!id) break;
          this.dispatchEvent(
            new CustomEvent('homemanager-shell-command', {
              detail: {
                command: 'rf',
                ...(ir ? { irRemoteId: id } : { remoteId: id }),
                design: button.dataset.command === 'control-edit',
              },
              bubbles: true,
              composed: true,
            }),
          );
          break;
        }
        case 'attached-edit': {
          // 0.14 · N: the piece opens in its control's editor (an RF or IR remote), or in the symbol's own design.
          const device = this.device();
          if (!device || !this.flushDevice()) break;
          const piece = this.attachable(device).pieces.find(item => item.id === button.dataset.piece);
          const ref = piece?.buttons[0] ?? Object.values(piece?.slots ?? {})[0] ?? '';
          const remoteId = device.bindings.remoteId;
          const irRemoteId = remoteId ? undefined : device.bindings.irRemoteId;
          if ((remoteId || irRemoteId) && this.appContext) {
            this.dispatchEvent(
              new CustomEvent('homemanager-shell-command', {
                detail: { command: 'rf', ...(remoteId ? { remoteId } : { irRemoteId }), design: true, focus: ref },
                bubbles: true,
                composed: true,
              }),
            );
            break;
          }
          this.root.querySelector<HTMLButtonElement>('.cm-info [data-command=design-open]')?.click();
          break;
        }
        case 'control-unlink':
          this.setControlField(button.dataset.field as 'remoteId' | 'irRemoteId', '');
          break;
        case 'panel-to-designer': {
          const device = this.device();
          const panel = device?.bindings.advancedPopupId
            ? this.configuration.panels[device.bindings.advancedPopupId]
            : undefined;
          if (!device || !panel || !this.flushDevice()) break;
          this.emit(panelToDesign(this.configuration, device.id, panel));
          this.notice(t('El panel pasó al diseño del control del símbolo.'));
          this.render();
          break;
        }
        case 'health-filter':
          this.healthFilter = (button.dataset.filter as HealthFilter) ?? 'all';
          this.render();
          break;
        case 'alerts-guide':
          this.openRules();
          this.rulesView?.startGuide();
          break;
        case 'health-fix-safe': {
          const safe = this.planHealth()?.issues.filter(isSafeFix) ?? [];
          if (safe.length) this.emit(applyFixes(this.configuration, safe));
          this.render();
          break;
        }
        case 'room-open': {
          const id = button.dataset.room!;
          this.openRoom(id, this.roomView?.(id));
          break;
        }
        case 'connect-apply':
          void this.connectApply();
          break;
        case 'connect-add':
          this.connectAdd();
          break;
        case 'linked-review':
          this.linkedReview?.();
          break;
        case 'zones-edit':
          // Zones are edited in edit mode: say so before Settings closes (0.13).
          this.editZones?.();
          this.closeSurface();
          break;
        case 'settings-import':
          this.settingsSection = 'import-section';
          this.render();
          this.root.querySelector<HTMLElement>('[data-settings="import-section"]')?.focus();
          break;
        case 'sheet-expand':
          if (this.skipHandleClick) this.skipHandleClick = false;
          else this.setExpanded(!this.expanded);
          break;
        case 'revert-device':
          this.revertDevice();
          break;
        case 'reset':
          void confirmDialog(this.root, {
            title: t('¿Restablecer los valores sugeridos?'),
            message: t(
              'El nombre, el icono y los controles vuelven a lo que sugiere su entidad. No se guarda hasta tocar Guardar.',
            ),
            confirm: t('Restablecer'),
            trigger: button,
          }).then(confirmed => {
            if (confirmed) this.resetSheet();
          });
          break;
        case 'settings':
          this.openSettings();
          break;
        case 'close':
          if (this.adding) void this.cancelNew(button);
          else this.closeSurface();
          break;
        case 'from-entity':
          this.pickDevice(true);
          break;
        case 'add-ha': {
          const device = deviceCatalog(this._hass, this.configuration.catalog.devices).find(
            item => item.deviceId === button.dataset.deviceId,
          );
          if (!device) break;
          const readings = pickerReadings(device).primary.map(reading => reading.entityId);
          this.addFromEntity(device.primaryEntityId, {
            deviceId: device.deviceId,
            entityId: device.primaryEntityId,
            readings: readings.filter(id => id !== device.primaryEntityId),
          });
          break;
        }
        case 'add':
          this.adding = true;
          this.surface = 'device';
          this._selectedDeviceId = null;
          this.sheet = undefined;
          this.allowFixedPosition = false;
          this.render();
          this.newFingerprint = this.deviceFingerprint();
          this.root.querySelector<HTMLInputElement>('[name=label]')?.focus();
          break;
        case 'cancel-new':
          void this.cancelNew(button);
          break;
        case 'move':
          if (this._selectedDeviceId) {
            if (!this.flushDevice()) break;
            this.dispatchEvent(
              new CustomEvent('homemanager-place', {
                bubbles: true,
                composed: true,
                detail: { deviceId: this._selectedDeviceId },
              }),
            );
            this.closeSurface();
          }
          break;
        case 'delete': {
          const device = this.device();
          if (!device) break;
          void confirmDialog(this.root, {
            title: t('¿Eliminar «{name}»?', { name: device.display.label }),
            message: t('Se pierden su aspecto, sus indicadores, sus alertas y sus controles en el plano.'),
            confirm: t('Eliminar'),
            trigger: button,
          }).then(confirmed => {
            if (!confirmed || !this.configuration.catalog.devices.some(item => item.id === device.id)) return;
            const next = removeDevice(this.configuration, device.id);
            this._selectedDeviceId = null;
            this.emit(next);
            this.closeSurface();
          });
          break;
        }
        case 'correct-fixed':
          this.allowFixedPosition = true;
          for (const field of this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-location]'))
            field.disabled = false;
          button.disabled = true;
          this.dispatchEvent(
            new CustomEvent('homemanager-fixed', {
              bubbles: true,
              composed: true,
              detail: { deviceId: this._selectedDeviceId },
            }),
          );
          this.root.querySelector<HTMLInputElement>('[name=x]')?.focus();
          break;
        case 'add-control': {
          const rows = this.captureRows();
          let index = rows.length + 1;
          while (rows.some(row => row.id === `control-${index}`)) index++;
          this.panelRows = [...rows, { id: `control-${index}`, label: '', actionId: '' }];
          this.updateControlRows();
          this.root.querySelector<HTMLInputElement>(`[name="control-label-${this.panelRows.length - 1}"]`)?.focus();
          break;
        }
        case 'remove-control':
          this.panelRows = this.captureRows().filter((_, index) => index !== Number(button.dataset.index));
          this.updateControlRows();
          break;
        case 'export':
          this.download();
          break;
        case 'backup':
          this.download();
          if (this.imported) this.imported.backedUp = true;
          this.render();
          break;
        case 'cancel-import':
          this.imported = undefined;
          this.render();
          break;
        case 'apply-import':
          if (this.imported) {
            const imported = this.imported;
            let next = imported.configuration,
              note = '';
            if (imported.viewBoxChanged) {
              const remapped = remapPositions(next, imported.from, imported.to, imported.positionMode);
              next = remapped.configuration;
              if (remapped.clamped.length)
                note = ` ${remapped.clamped.length} dispositivo(s) quedaron fuera del nuevo plano y se ubicaron en su borde: revisalos.`;
            }
            this.imported = undefined;
            if (imported.spatial) this.reviewCandidate(next);
            else this.emit(next);
            if (note) this.notice(t('Importación aplicada al borrador.') + note);
          }
          break;
        case 'review-spaces':
          this.reviewCandidate(this.configuration);
          break;
        case 'plans':
          void this.loadPlans();
          break;
        case 'restore-plan':
          void this.restorePlan(button.dataset.plan!);
          break;
        case 'color-palette':
        case 'color-auto': {
          const hidden = this.root.querySelector<HTMLInputElement>('[name=color]');
          if (hidden) hidden.value = button.dataset.colorValue ?? '';
          const picker = this.root.querySelector<HTMLInputElement>('[data-color]');
          if (picker && button.dataset.colorValue) picker.value = button.dataset.colorValue;
          this.root
            .querySelectorAll<HTMLElement>('[data-command=color-palette],[data-command=color-auto]')
            .forEach(item => item.setAttribute('aria-pressed', String(item === button)));
          hidden?.dispatchEvent(new Event('input', { bubbles: true }));
          break;
        }
        case 'gesture-pick': {
          const select = this.root.querySelector<HTMLSelectElement>(
            `select[data-gesture="${button.dataset.gestureKey}"]`,
          );
          if (select) {
            select.value = button.dataset.gestureValue ?? '';
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          break;
        }
        case 'style-pick': {
          const hidden = this.root.querySelector<HTMLInputElement>('#device-form [name=symStyle]');
          if (hidden) hidden.value = button.dataset.styleValue ?? '';
          this.root
            .querySelectorAll<HTMLElement>('[data-command=style-pick]')
            .forEach(item => item.setAttribute('aria-checked', String(item === button)));
          const name = this.root.querySelector('.stp2-n');
          if (name)
            name.textContent = button.dataset.styleValue
              ? t(STYLE_NAMES[button.dataset.styleValue as keyof typeof STYLE_NAMES])
              : `${t('Como el general')} · ${t(STYLE_NAMES[globalControlStyle()])}`;
          hidden?.dispatchEvent(new Event('input', { bubbles: true }));
          break;
        }
        case 'shape-pick': {
          const hidden = this.root.querySelector<HTMLInputElement>('#device-form [name=shape]');
          if (hidden) hidden.value = button.dataset.shapeValue ?? '';
          this.root
            .querySelectorAll<HTMLElement>('[data-command=shape-pick]')
            .forEach(item => item.setAttribute('aria-checked', String(item === button)));
          hidden?.dispatchEvent(new Event('input', { bubbles: true }));
          break;
        }
        case 'palette-add':
        case 'palette-remove': {
          const color = this.root.querySelector<HTMLInputElement>('#device-form [name=color]')?.value;
          if (color) changeMyPalette(color, button.dataset.command === 'palette-add');
          if (button.dataset.command === 'palette-add') setPaletteName('mine');
          this.refreshColors();
          break;
        }
        case 'design-open':
          if (this.flushDevice()) {
            const device = this.device();
            // One design per control (#73): a symbol that uses an RF remote edits that remote's design.
            if (device?.bindings.remoteId && this.appContext) {
              this.dispatchEvent(
                new CustomEvent('homemanager-shell-command', {
                  detail: { command: 'rf', remoteId: device.bindings.remoteId },
                  bubbles: true,
                  composed: true,
                }),
              );
              break;
            }
            const infrared = device && this.irRemoteOf(device.bindings.entityId);
            if (infrared && this.appContext) {
              this.dispatchEvent(
                new CustomEvent('homemanager-shell-command', {
                  detail: { command: 'rf', irRemoteId: infrared },
                  bubbles: true,
                  composed: true,
                }),
              );
              break;
            }
            // Opening the visual designer explicitly materializes the read migration.
            // A legacy primary action must remain a visible, executable piece. A device with a
            // Home Assistant full control starts from that control instead (mockup v18).
            if (device && device.bindings.controls === undefined && !this.fullControlCount(device)) {
              const next = clone(this.configuration);
              next.catalog.devices.find(d => d.id === device.id)!.bindings.controls = sheetFromDevice(
                device,
                device.id,
                this.configuration,
              ).controls;
              this.emit(next);
            }
            this.surface = 'settings';
            this.settingsSection = 'designer-section';
            this.designerFromSymbol = true;
            this.render();
          }
          break;
        case 'rules-open':
          this.openRules(undefined, button.dataset.rule);
          break;
        case 'rules-create':
          this.openRules(this.device()?.id);
          break;
        case 'shortcut-toggle': {
          const device = this.device();
          const action = device
            ? deviceActions(device, this._hass).find(item => item.key === button.dataset.shortcutKey)
            : undefined;
          if (!device || !action || !this.flushDevice()) break;
          try {
            const on = (device.display.pinned ?? []).includes(shortcutId(action));
            const name = action.translate ? t(action.name) : action.name;
            const next = on
              ? removeShortcut(this.configuration, device.id, action)
              : addShortcut(this.configuration, device.id, action, name);
            this.sheet = undefined;
            this.emit(next);
            this.render();
            this.notice(on ? t('Atajo quitado.') : t('Atajo agregado junto al símbolo.'));
          } catch (error) {
            this.notice(
              (error as Error).message === 'shortcut_limit'
                ? t('Ya hay {count} atajos: quitá uno para agregar otro.', { count: MAX_SHORTCUTS })
                : t('Este símbolo ya tiene el máximo de controles.'),
            );
          }
          break;
        }
        case 'attached-add-open':
          this.attachedAdding = !this.attachedAdding;
          this.render();
          break;
        case 'attached-add': {
          const device = this.device();
          const piece = device && this.attachable(device).pieces.find(item => item.id === button.dataset.piece);
          if (!piece) break;
          this.attachedAdding = false;
          this.editAttached(list => {
            const item = newAttached(list, piece);
            this.attachedChosen = item.id;
            return [...list, item];
          });
          this.dispatchEvent(
            new CustomEvent('homemanager-attached-choose', {
              bubbles: true,
              composed: true,
              detail: this.attachedChosen,
            }),
          );
          break;
        }
        case 'attached-pick':
          // 0.14 · N: ⌄ opens a piece's look on the plan; ⌃ closes it again.
          if (this.attachedChosen === button.dataset.att && button.getAttribute('aria-expanded') === 'true') {
            this.attachedChosen = '';
            this.render();
            break;
          }
          this.attachedChosen = button.dataset.att;
          this.render();
          this.dispatchEvent(
            new CustomEvent('homemanager-attached-choose', {
              bubbles: true,
              composed: true,
              detail: this.attachedChosen,
            }),
          );
          break;
        case 'attached-lock':
          this.editAttached(list =>
            list.map(item => {
              if (item.id !== button.dataset.att) return item;
              const next = { ...item };
              if (next.locked) delete next.locked;
              else next.locked = true;
              return next;
            }),
          );
          break;
        case 'attached-remove':
          this.editAttached(list => list.filter(item => item.id !== button.dataset.att));
          break;
        case 'attached-set': {
          const key = button.dataset.key!;
          const device = this.device();
          const pieces = device ? this.attachable(device).pieces : [];
          this.editAttached(list =>
            list.map(item =>
              item.id === this.attachedChosen
                ? changeAttached(item, key, button.dataset.value ?? '', pieces.find(piece => piece.id === item.piece))
                : item,
            ),
          );
          break;
        }
        case 'module-add': {
          const id = button.dataset.moduleId as ModuleId;
          this.moduleUndo = modulesOf(this.moduleDevice(), this._hass);
          this.moduleDraft = [...new Set([...this.moduleUndo, id])];
          if (id === 'indicators') {
            const field = this.root.querySelector<HTMLInputElement>('[name="show"][value="both"]');
            if (field) field.checked = true;
          }
          this.updateModules();
          break;
        }
        case 'module-remove': {
          const id = button.dataset.moduleId as ModuleId;
          void confirmDialog(this.root, {
            title: t('¿Quitar módulo?'),
            confirm: t('Quitar módulo'),
            message: t(
              'Se quita el bloque de la ficha y se conservan sus datos y acciones. Podés volver a agregarlo o deshacer.',
            ),
            trigger: button,
          }).then(ok => {
            if (!ok) return;
            this.moduleUndo = modulesOf(this.moduleDevice(), this._hass);
            this.moduleDraft = this.moduleUndo.filter(m => m !== id);
            this.updateModules();
            this.schedulePreview();
          });
          break;
        }
        case 'module-undo': {
          const previous = this.moduleUndo;
          if (previous) {
            this.moduleUndo = this.moduleDraft;
            this.moduleDraft = previous;
            this.updateModules();
          }
          break;
        }
        case 'room-add-zone':
          this.emit(
            upsertRoom(this.configuration, {
              id: button.dataset.room!,
              label: button.dataset.label || button.dataset.room!,
            }),
          );
          break;
        case 'room-add-all': {
          let next = this.configuration;
          for (const zone of this.zones())
            if (!next.rooms.some(room => room.id === zone.id))
              next = upsertRoom(next, { id: zone.id, label: zone.label ?? zone.id });
          this.emit(next);
          break;
        }
        case 'room-up':
        case 'room-down':
          this.emit(moveRoom(this.configuration, button.dataset.room!, button.dataset.command === 'room-up' ? -1 : 1));
          break;
        case 'room-remove': {
          const roomId = button.dataset.room!;
          const room = this.configuration.rooms.find(item => item.id === roomId);
          if (!room) break;
          void confirmDialog(this.root, {
            title: t('¿Eliminar «{name}»?', { name: room.label }),
            message: t('Sus dispositivos quedan en el plano sin espacio asignado.'),
            trigger: button,
          }).then(confirmed => {
            if (!confirmed) return;
            const result = removeRoom(this.configuration, roomId);
            this.emit(result.configuration);
            this.notice(t('Espacio eliminado. Los dispositivos siguen en el plano sin espacio asignado.'));
          });
          break;
        }
      }
    } catch (error) {
      this.notice(error instanceof Error ? error.message : String(error));
    }
  };
  private onChange = (event: Event): void => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (this.fxEvent(target)) return;
    if (target.hasAttribute('data-anim-color') && this.animEvent(target)) return;
    if (this.valuesEvent(target)) return;
    if (
      (target as HTMLInputElement).type === 'range' &&
      ['scale', 'opacity', 'roomScale'].includes(target.getAttribute('name') ?? '')
    )
      target.setAttribute('data-touched', '');
    if (target.dataset.appSelect === 'home') {
      this.shellCommand('home', target.value);
      return;
    }
    if (target.hasAttribute('data-show-link')) {
      setShowLink(target.value);
      return;
    }
    if (target.hasAttribute('data-sizes-on') || target.dataset.sizeKey) {
      const next = clone(this.configuration);
      if (target.hasAttribute('data-sizes-on')) {
        if ((target as HTMLInputElement).checked) next.symbolSizes = { ...DEFAULT_SIZES };
        else delete next.symbolSizes;
      } else if (next.symbolSizes) {
        next.symbolSizes = { ...next.symbolSizes, [target.dataset.sizeKey!]: Number(target.value) };
      }
      this.emit(next);
      return;
    }
    if (target.hasAttribute('data-grid-step')) {
      setGridStep(Number(target.value));
      return;
    }
    if (!this.config) return;
    if (target.hasAttribute('data-color')) {
      const hidden = this.root.querySelector<HTMLInputElement>('[name=color]');
      if (hidden) hidden.value = target.value;
      return;
    }
    if (target.hasAttribute('data-palette')) {
      setPaletteName(target.value);
      this.refreshColors();
      return;
    }
    if (target.dataset.mirror) {
      const range = this.root.querySelector<HTMLInputElement>(`#device-form [name=${target.dataset.mirror}]`);
      if (range) {
        const percent = range.name !== 'opacity';
        range.value = String(Number(target.value) / (percent ? 100 : 1));
        range.setAttribute('data-touched', '');
        range.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (target.hasAttribute('data-infra')) {
      const hidden = this.root.querySelector<HTMLInputElement>('#device-form [name=layer]');
      if (hidden) {
        const checked = (target as HTMLInputElement).checked;
        const before = hidden.value;
        hidden.value = checked
          ? 'infrastructure'
          : before && before !== 'infrastructure'
            ? before
            : hidden.dataset.otherLayer!;
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (target.dataset.gestureFor && this.sheet) {
      const gesture = target.dataset.gestureFor as 'tap' | 'hold';
      const current = gesture === 'hold' ? this.sheet.hold : (this.sheet.tapAction ?? this.sheet.tap);
      const next = gestureFieldChange(current, target);
      if (next) {
        if (gesture === 'hold') this.sheet.hold = next;
        else {
          this.sheet.tapAction = next;
          this.sheet.tap = null;
        }
        const host = target.closest<HTMLElement>('.gesture-extra');
        if (host && target.tagName !== 'INPUT') host.innerHTML = gestureExtra(gesture, next);
      }
      return;
    }
    if (target.dataset.gesture && this.sheet) {
      const selected = target.value;
      // «Automatic» leaves the gesture unset: a tap opens the screen, a hold the control (P9, P10).
      const binding = (
        selected.startsWith('@') ? newGestureAction(selected.slice(1)) : selected || undefined
      ) as GestureBinding;
      if (target.dataset.gesture === 'hold') this.sheet.hold = binding;
      else if (typeof binding === 'object' && binding) {
        this.sheet.tapAction = binding;
        this.sheet.tap = null;
      } else {
        delete this.sheet.tapAction;
        this.sheet.tap = binding;
      }
      const host = this.root.querySelector<HTMLElement>('.gestures-host');
      if (host) host.innerHTML = this.gesturesForm();
      return;
    }
    if (target.hasAttribute('data-room-icon')) {
      const index = target.dataset.roomIcon!;
      const hidden = this.root.querySelector<HTMLInputElement>(`[name="room-icon-${index}"]`);
      if (hidden) hidden.value = target.value;
      return;
    }
    if (this.sheet && (target.dataset.ctl !== undefined || target.dataset.sheet)) {
      if (editField(this.sheet, target)) this.paintControls();
      return;
    }
    if (target.hasAttribute('data-device-icon')) {
      const hidden = this.root.querySelector<HTMLInputElement>('#device-form [name=icon]');
      if (hidden) hidden.value = target.value;
      return;
    }
    if (target.getAttribute('name') === 'entityId' && target.closest('#device-form')) {
      // A device that has no controls yet gets the ones its new entity suggests, visibly.
      if (this.sheet && !this.sheet.controls.length) this.resetSheet(false);
      else this.refreshSuggestions();
      this.paintValues();
      this.proposeCategory(target.value);
      return;
    }
    if (['remoteId', 'irRemoteId'].includes(target.getAttribute('name') ?? '')) {
      this.refreshSuggestions();
      return;
    }
    if (target.id === 'device-select') {
      this._selectedDeviceId = target.value || null;
      this.adding = false;
      this.allowFixedPosition = false;

      this.render();
    } else if (target.id === 'action-select') {
      this.actionId = target.value;
      this.render();
    } else if (target.id === 'panel-select') {
      this.panelId = target.value;
      this.panelRows = clone(this.configuration.panels[this.panelId]?.controls ?? []);
      this.render();
    } else if (target.name === 'domain') {
      const service = this.root.querySelector<HTMLSelectElement>('[name=service]'),
        services = SERVICES[target.value] ?? [];
      if (service) service.innerHTML = services.map(value => option(value, value, services[0])).join('');
    } else if (target.id === 'import-file') void this.importFile((target as HTMLInputElement).files?.[0]);
    else if (target.dataset.connectRoom) {
      this.connectChoices[target.dataset.connectRoom] = (target as HTMLSelectElement).value;
      this.render();
    } else if (target.dataset.connectDevice) {
      if ((target as HTMLInputElement).checked) this.connectPicked.add(target.dataset.connectDevice);
      else this.connectPicked.delete(target.dataset.connectDevice);
    } else if (target.id === 'quick-add') this.addFromEntity((target as HTMLInputElement).value.trim());
    else if (target.getAttribute('name') === 'position-mode' && this.imported)
      this.imported.positionMode = target.value === 'relative' ? 'relative' : 'drawing';
  };
  /** Validated configuration from the same fields for preview and explicit confirmation. */
  private deviceChange(form: HTMLFormElement): { next: Configuration; device: Device } {
    const data = new FormData(form);
    let alertDisplay: ReturnType<typeof alertSettingsDisplay>;
    try {
      alertDisplay = alertSettingsDisplay(this.alertDraft ?? { rules: [] });
    } catch (error) {
      throw new Error(t((error as Error).message));
    }
    const previous = this.adding ? undefined : this.device(),
      label = value(data, 'label');
    const fixed = previous?.mobility === 'fixed' && !this.allowFixedPosition;
    if (!fixed && (!value(data, 'x') || !value(data, 'y'))) throw new Error(t('Completá las dos coordenadas.'));
    const id = previous?.id ?? (value(data, 'id') || newDeviceId(label, this.configuration));
    const held = resolveSheet(this.sheet!, this.configuration, id, this.suggestions());
    if (held.incomplete.length)
      throw new Error(
        t('Completá las acciones de: {names}. O quitá ese control.', { names: held.incomplete.join(', ') }),
      );
    const tap = held.controls.find(control => control.id === held.tap);
    const category = (CATEGORIES as readonly string[]).includes(value(data, 'category'))
      ? (value(data, 'category') as Category)
      : this.sheetCategory(previous);
    const entityId = value(data, 'entityId');
    const keepControls =
      previous &&
      entityId === (previous.bindings.entityId ?? '') &&
      JSON.stringify(this.sheet?.controls) ===
        JSON.stringify(sheetFromDevice(previous, previous.id, this.configuration).controls) &&
      JSON.stringify(this.sheet?.tapAction ?? this.sheet?.tap) ===
        JSON.stringify(
          sheetFromDevice(previous, previous.id, this.configuration).tapAction ??
            sheetFromDevice(previous, previous.id, this.configuration).tap,
        );
    const suggested = entityId ? suggestPresentation(entityId, this._hass?.states[entityId]).kind : '';
    // The technical kind is no longer chosen: kept, else suggested by the entity or the category.
    const kind = (value(data, 'kind') ||
      ((KINDS as readonly string[]).includes(suggested) ? suggested : CATEGORY_KIND[category])) as Device['kind'];
    // Without RF remotes the field is not shown: keep what the device had.
    const remoteId = data.has('remoteId') ? value(data, 'remoteId') || null : (previous?.bindings.remoteId ?? null);
    const irRemoteId = data.has('irRemoteId')
      ? value(data, 'irRemoteId') || null
      : (previous?.bindings.irRemoteId ?? null);
    const device: Device = {
      id,
      display: {
        label,
        icon: value(data, 'icon'),
        ...(held.size !== 'm' ? { size: held.size } : {}),
        ...(held.pinned.length ? { pinned: held.pinned } : {}),
        // 0.13: pieces pinned on the plan are edited in their own block, never by this form.
        ...(previous?.display.attached?.length ? { attached: structuredClone(previous.display.attached) } : {}),
        ...(previous?.display.archetype ? { archetype: previous.display.archetype } : {}),
        ...(value(data, 'show')
          ? { show: value(data, 'show') as NonNullable<Device['display']['show']> }
          : previous?.display.show
            ? { show: previous.display.show }
            : {}),
        ...(previous?.display.category ? { category: previous.display.category } : {}),
        ...(this.moduleDraft ? { modules: [...this.moduleDraft] } : {}),
        // Values on the symbol (#92): only written once chosen, so old plans look the same.
        ...(this.valuesDraft?.values.length
          ? {
              values: structuredClone(this.valuesDraft.values),
              ...(this.valuesDraft.place !== 'inside' ? { valuePlace: this.valuesDraft.place } : {}),
            }
          : {}),
        // Indicators (0.13): written only once chosen.
        ...(this.fxDraft?.list.length ? { indicators: structuredClone(this.fxDraft.list) } : {}),
        ...(value(data, 'color') ? { color: value(data, 'color') } : {}),
        ...(value(data, 'layer') ? { layer: value(data, 'layer') as NonNullable<Device['display']['layer']> } : {}),
        ...this.lookChange(data, previous),
        ...((() => {
          try {
            const look = JSON.parse(value(data, 'alertLook') || '{}') as AlertLook;
            return Object.keys(look).length ? { alertLook: look } : {};
          } catch {
            return {};
          }
        })() as object),
        ...((() => {
          try {
            const anim = JSON.parse(value(data, 'anim') || '{}') as SymbolAnim;
            return Object.keys(anim).length ? { anim } : {};
          } catch {
            return {};
          }
        })() as object),
        ...(value(data, 'standalone') ? { standalone: true as const } : {}),
        ...(this.alertDraft?.rules.some(rule => rule.enabled) || previous?.display.alerts !== undefined
          ? { alerts: previous?.display.alerts ? structuredClone(previous.display.alerts) : alertDisplay.alerts }
          : {}),
        ...(alertDisplay.highlight !== undefined ? { highlight: alertDisplay.highlight } : {}),
        ...(previous?.display.disabledBaseRules ? { disabledBaseRules: [...previous.display.disabledBaseRules] } : {}),
      },
      kind,
      roomId: value(data, 'roomId') || null,
      mobility: value(data, 'mobility') as Device['mobility'],
      position: fixed ? clone(previous.position) : { x: Number(value(data, 'x')), y: Number(value(data, 'y')) },
      bindings: {
        entityId: value(data, 'entityId') || null,
        ...(value(data, 'deviceId') ? { deviceId: value(data, 'deviceId') } : {}),
        ...(value(data, 'readings') ? { readings: JSON.parse(value(data, 'readings')) as string[] } : {}),
        ...(previous?.bindings.layout ? { layout: clone(previous.bindings.layout) } : {}),
        // Kept for readers before 0.6: a tap that is a single button.
        primaryAction: tap?.type === 'button' ? tap.steps[0].actionId : null,
        // 0.15: the sheet has no native panel field; an existing panel link is kept as it was.
        advancedPopupId: (data.has('panelId') ? value(data, 'panelId') : previous?.bindings.advancedPopupId) || null,
        ...(remoteId ? { remoteId } : {}),
        ...(irRemoteId ? { irRemoteId } : {}),
        ...(keepControls
          ? {
              ...(previous.bindings.controls ? { controls: clone(previous.bindings.controls) } : {}),
              ...(previous.bindings.tap !== undefined ? { tap: previous.bindings.tap } : {}),
            }
          : { ...(held.controls.length ? { controls: held.controls } : {}), tap: this.sheet?.tapAction ?? held.tap }),
        ...(this.sheet?.hold !== undefined ? { hold: structuredClone(this.sheet.hold) } : {}),
      },
      state: { value: 'unknown', confidence: 'unknown' },
    };
    const next = upsertDevice(held.configuration, device, {
      previousId: previous?.id,
      allowFixedPosition: this.allowFixedPosition,
    });

    return { next, device };
  }
  private applyDeviceForm(form: HTMLFormElement, close: boolean): void {
    const { next, device } = this.deviceChange(form);
    const newlyAdded = this.adding;
    this._selectedDeviceId = device.id;
    this.surface = 'device';
    this.adding = false;
    this.allowFixedPosition = false;
    this.sheet = undefined;
    this.emit(next);
    if (newlyAdded && this._embedded)
      this.dispatchEvent(
        new CustomEvent('homemanager-place', { bubbles: true, composed: true, detail: { deviceId: device.id } }),
      );
    if (close && this._embedded) this.closeSurface(false);
  }
  private onSubmit = (event: Event): void => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!this.config && !this.homeConfig) return;
    try {
      const data = new FormData(form);
      // Named inputs such as name="id" clobber HTMLFormElement.id in browsers.
      const formId = form.getAttribute('id');
      if (formId === 'home-card-form' && this.homeConfig) {
        const title = value(data, 'title'),
          card: Record<string, unknown> = {
            type: this.homeConfig.type,
            card_id: this.homeConfig.card_id,
            home_id: value(data, 'home_id'),
          };
        if (title) card.title = title;
        this.homeConfig = card as typeof this.homeConfig;
        this.emitCard(card);
        this.notice(t('Referencia actualizada. Guardá en el editor de Home Assistant.'));
        return;
      }
      if (formId === 'migrate-form') {
        void this.migrate(value(data, 'homeId'));
        return;
      }
      if (formId === 'device-form') {
        if (!showFieldErrors(form)) return;
        this.applyDeviceForm(form, true);
      } else if (formId === 'action-form') {
        const targets = value(data, 'targets')
          .split(',')
          .map(value => value.trim())
          .filter(Boolean);
        const action: Action = {
          domain: value(data, 'domain') as Action['domain'],
          service: value(data, 'service'),
          target: { entity_id: targets.length === 1 ? targets[0] : targets },
          data: JSON.parse(value(data, 'data') || '{}'),
        };
        this.actionId = value(data, 'actionId');
        this.emit(upsertAction(this.configuration, this.actionId, action));
      } else if (formId === 'state-form') {
        if (!this._selectedDeviceId) throw new Error(t('Seleccioná un icono.'));
        const entityId = value(data, 'entityId'),
          feedback = value(data, 'feedback');
        this.emit(
          upsertStateSource(
            this.configuration,
            this._selectedDeviceId,
            entityId
              ? {
                  entityId,
                  attribute: value(data, 'attribute') || null,
                  feedback: feedback as 'measured' | 'optimistic' | 'transmitter',
                }
              : null,
          ),
        );
      } else if (formId === 'rooms-form') {
        let next = this.configuration;
        this.configuration.rooms.forEach((room, index) => {
          const label = value(data, `room-label-${index}`);
          const icon = value(data, `room-icon-${index}`);
          if (label !== room.label || icon !== (room.icon ?? ''))
            next = upsertRoom(next, { id: room.id, label, ...(icon ? { icon } : {}) }, { previousId: room.id });
        });
        this.emit(next);
      } else if (formId === 'room-add-form') {
        const id = value(data, 'roomId'),
          label = value(data, 'roomLabel') || id;
        this.emit(upsertRoom(this.configuration, { id, label }));
      } else if (formId === 'panel-form') {
        this.panelRows = this.captureRows();
        this.panelId = value(data, 'panelId');
        this.emit(
          upsertPanel(this.configuration, this.panelId, {
            kind: value(data, 'kind') as NativePanel['kind'],
            title: value(data, 'title'),
            controls: this.panelRows,
          }),
        );
      }
    } catch (error) {
      this.notice(error instanceof Error ? error.message : String(error));
    }
  };
  private async importFile(file?: File): Promise<void> {
    const generation = ++this.importGeneration;
    if (!file || !this.config) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error(t('El archivo excede 5 MiB.'));
      const source = await file.text();
      if (generation !== this.importGeneration) return;
      // 0.13: the content decides, not the name or the type the browser guessed.
      if (/^(\x89PNG|\xFF\xD8\xFF)/.test(source.slice(0, 4)) || /^image\/(png|jpe?g)$/.test(file.type))
        throw new Error(t('Las imágenes PNG o JPG van en Alternativas del plano.'));
      const svg = /^\s*(<\?xml|<svg|<!--|<!doctype svg)/i.test(source) || /\.svg$/i.test(file.name);
      this.previewImport(source, svg);
    } catch (error) {
      if (generation === this.importGeneration) this.notice(error instanceof Error ? error.message : String(error));
    }
  }
  /** Same preview, zone report and position migration for a file, a JSON export
   * or a plan restored from the integration's history. Nothing is applied yet. */
  private previewImport(source: string, svg: boolean): void {
    {
      let candidate: Configuration;
      if (svg) {
        const safe = sanitizeArchitecture(source);
        candidate = {
          ...persistentConfiguration(this.configuration),
          architecture: { format: 'svg', content: safe.content },
        };
      } else candidate = persistentConfiguration(JSON.parse(source));
      const clean = validateConfiguration(candidate, { allowPending: true });
      const previous = sanitizeArchitecture(this.configuration.architecture.content),
        incoming = sanitizeArchitecture(clean.architecture.content);
      const zones = detectZones(incoming.svg).map(zone => zone.id);
      const viewBoxChanged = svg && JSON.stringify(previous.box) !== JSON.stringify(incoming.box);
      if (svg && !viewBoxChanged) {
        this.reviewCandidate(clean);
        return;
      }
      this.imported = {
        configuration: clean,
        summary: summarizeImport(this.configuration, clean),
        losses: importLosses(this.configuration, clean),
        // Only a plan replacement moves devices: a JSON export already carries
        // positions that belong to its own plan and must be applied unchanged.
        viewBoxChanged,
        spatial: svg,
        backedUp: false,
        from: previous.box,
        to: incoming.box,
        missingZones: clean.rooms.filter(room => !zones.includes(room.id)).map(room => room.id),
        newZones: zones.filter(id => !clean.rooms.some(room => room.id === id)),
        positionMode: 'drawing',
      };
      this.settingsSection = 'import-section';
      this.render();
    }
  }
  private async loadPlans(): Promise<void> {
    if (!this._hass?.callWS || !this.homeId) return;
    try {
      this.plans = (
        await this._hass.callWS<{ plans: NonNullable<HomeManagerEditor['plans']> }>({
          type: 'homemanager/plans',
          home_id: this.homeId,
        })
      ).plans;
      this.settingsSection = 'import-section';
      this.render();
    } catch (error) {
      this.notice(describeError(error));
    }
  }
  private async restorePlan(planId: string): Promise<void> {
    if (!this._hass?.callWS || !this.homeId) return;
    try {
      const plan = await this._hass.callWS<{ content: string }>({
        type: 'homemanager/plan/get',
        home_id: this.homeId,
        plan_id: planId,
      });
      this.previewImport(plan.content, true);
      this.notice(t('Plano anterior cargado para revisar. Aplicalo al borrador y guardá para restaurarlo.'));
    } catch (error) {
      this.notice(describeError(error));
    }
  }
  /** Name, icon and controls back to what the bound entity suggests (shown, not saved). */
  private resetSheet(withPresentation = true): void {
    if (!this.sheet) return;
    const entityId = this.sheetEntity();
    const form = this.root.querySelector<HTMLFormElement>('#device-form');
    const icon = form?.querySelector<HTMLInputElement>('[name=icon]');
    if (withPresentation && entityId && form) {
      const presentation = suggestPresentation(entityId, this._hass?.states[entityId]);
      form.querySelector<HTMLInputElement>('[name=label]')!.value = friendlyName(this._hass, entityId).slice(0, 240);
      if (icon) icon.value = presentation.icon;
      this.root.querySelector('homemanager-icon-picker[data-device-icon]')?.setAttribute('value', presentation.icon);
    }
    this.sheet = suggestedSheet(
      this.sheet.key,
      this.device()?.id ?? 'device',
      entityId,
      icon?.value ?? 'mdi:shape',
      (domain, service) => this.canSuggest(entityId ?? '', domain, service),
    );
    this.paintControls();
  }
  /** Whether a step may call a service of an entity without asking anything:
   * allowed by the contract, and not a script that needs input (that one runs
   * from its panel, where its fields are). */
  private canSuggest(entityId: string, domain: string, service: string): boolean {
    if (!(ALLOWED[domain] ?? []).includes(service)) return false;
    if (domain !== 'script') return true;
    const fields = (
      this._hass?.services?.script?.[entityId.slice(7)] as
        | { fields?: Record<string, { required?: boolean }> }
        | undefined
    )?.fields;
    return !fields || !Object.values(fields).some(field => field?.required === true);
  }
  /** The device a chosen entity makes, with its suggested controls. It starts in the middle unless told otherwise. */
  private deviceFromEntity(
    configuration: Configuration,
    entityId: string,
    selection?: DeviceSelection,
    place?: { roomId: string; position: { x: number; y: number } },
  ): { next: Configuration; id: string; label: string } {
    const hass = this._hass!;
    const entity = hass.states[entityId];
    const label = (
      selection?.deviceId
        ? deviceName(hass.devices?.[selection.deviceId], hass)
        : personName(friendlyName(hass, entityId), readingName(entityId, hass))
    ).slice(0, 240);
    const id = newDeviceId(label, configuration);
    const presentation = suggestPresentation(entityId, entity);
    const area = areaOf(hass, entityId);
    const fold = (text: string) =>
      text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const room =
      place?.roomId !== undefined
        ? configuration.rooms.find(item => item.id === place.roomId)
        : (configuration.rooms.find(item => item.areaId && item.areaId === entityAreaId(entityId, hass)) ??
          (area
            ? configuration.rooms.find(
                item => fold(item.label) === fold(area) || item.id === fold(area).replace(/[^a-z0-9]+/g, '-'),
              )
            : undefined));
    let next = configuration;
    const suggested = suggestControls(id, entityId, presentation.icon, (domain, service) =>
      this.canSuggest(entityId, domain, service),
    );
    // Suggested ids may already exist with another meaning: map them to the placed ones.
    const placed = new Map<string, string>();
    for (const [key, action] of Object.entries(suggested.actions)) {
      const result = placeAction(next, key, action);
      next = result.configuration;
      placed.set(key, result.id);
    }
    for (const control of suggested.controls)
      for (const step of control.steps) step.actionId = placed.get(step.actionId) ?? step.actionId;
    const tap = suggested.controls.find(control => control.id === suggested.tap);
    next = upsertDevice(next, {
      id,
      roomId: room?.id ?? null,
      kind: (KINDS as readonly string[]).includes(presentation.kind) ? (presentation.kind as Device['kind']) : 'other',
      position: place?.position ?? { x: 0.5, y: 0.5 },
      mobility: 'editable',
      display: { label, icon: presentation.icon },
      bindings: {
        entityId,
        ...(selection?.deviceId ? { deviceId: selection.deviceId, readings: selection.readings } : {}),
        primaryAction: tap?.type === 'button' ? tap.steps[0].actionId : null,
        advancedPopupId: null,
        ...(suggested.controls.length ? { controls: suggested.controls } : {}),
        tap: suggested.tap,
      },
      state: { value: 'unknown', confidence: 'unknown' },
    });
    return { next, id, label };
  }
  private addFromEntity(entityId: string, selection?: DeviceSelection): void {
    const hass = this._hass;
    if (!entityId || !hass?.states[entityId]) return;
    const configuration = this.configuration;
    const existing = configuration.catalog.devices.find(
      device =>
        device.bindings.entityId === entityId ||
        (selection?.deviceId &&
          (device.bindings.deviceId === selection.deviceId ||
            (device.bindings.entityId && hass.entities?.[device.bindings.entityId]?.device_id === selection.deviceId))),
    );
    if (existing) {
      this.selectedDeviceId = existing.id;
      this.notice(t('«{label}» ya está en el plano.', { label: existing.display.label }));
      return;
    }
    const { next, id, label } = this.deviceFromEntity(configuration, entityId, selection);
    this._selectedDeviceId = id;
    this.surface = 'device';
    this.adding = false;
    this.emit(next);
    this.notice(
      this._embedded
        ? t('«{label}» agregado. Tocá el plano para ubicarlo.', { label })
        : t('«{label}» agregado en el centro del plano. Arrastralo a su lugar.', { label }),
    );
    this.dispatchEvent(
      new CustomEvent('homemanager-place', { bubbles: true, composed: true, detail: { deviceId: id } }),
    );
  }
  private download(): void {
    const content = validateConfiguration(persistentConfiguration(this.configuration), { allowPending: true });
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'homemanager-configuration.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

if (!customElements.get('homemanager-editor')) customElements.define('homemanager-editor', HomeManagerEditor);
