import { historySeries } from '../integration/history.js';
import { iconPicker } from '../ui/icon-picker.js';
import { globalControlStyle, STYLE_NAMES } from '../ui/control-style.js';
import { ControlDesigner } from '../ui/control-designer.js';
import { learningWorkspaceStyles } from '../ui/learning-components.js';
import { t, tc } from '../i18n/index.js';
import { escapeHTML as e, type Hass } from '../card/types.js';
import { installPanelComponents, panelField, keepPanelFocus } from '../ui/panel-components.js';
import {
  rfManagerStyles,
  rfControlsStyles,
  rfTestStyles,
  rfGuideStyles,
  rfText,
  rfEditedText,
} from '../ui/rf-components.js';
import { iconButton, miniWave, panelHead, panelLabel, sidePanelStyles, sourceTag } from '../ui/side-panel.js';
import { equipmentOf } from './equipment.js';
import {
  ROLES,
  rf,
  type PartKind,
  type RfAbout,
  type RfPart,
  type RfRemote,
  type RfTransmitter,
  type RfDevice,
} from '../integration/rf.js';
import { remotes as irApi, type IrDevice, type IrRemote } from '../integration/remotes.js';
import { icon, kindLabel, roleLabel } from './catalog.js';
import { choiceDialog, confirmDialog } from '../ui/confirm-dialog.js';
import { diagnostics } from '../integration/diagnostics.js';
import { openSignal, type SignalTab } from '../ui/signal-workbench.js';
import { HomeManagerRemoteResources } from './resources.js';
import { remoteResources, type IrLibrary } from '../integration/remote-resources.js';
import './remote-view.js';
import {
  APPLIANCES,
  DESIGNS,
  applyTemplate,
  kindOfIcon,
  learnOrder,
  libraryNames,
  pieceCount,
  template,
  setTemplateNames,
  type ApplianceKind,
  type StartDesign,
} from '../model/remote-templates.js';
import './learn.js';
import './devices.js';
import './ir-manager.js';
import type { HomeManagerRfRemote } from './remote-view.js';
import type { HomeManagerRfLearn } from './learn.js';
import type { HomeManagerRfDevices } from './devices.js';
import type { HomeManagerIr } from './ir-manager.js';
// Templates name their buttons and pieces in the screen's language.
setTemplateNames(name => tc('control', name));

/** Controls (0.13): one panel beside the plan for RF and IR remotes, administrators only
 * (the integration enforces it). The list shows the ESPHome devices that send and
 * listen, then every remote with its RF or IR tag. A remote opens with its drawing,
 * one row of icon tools and its learned buttons; its design takes the stage. What Home
 * Assistant gets (fans and lights) and the transmission settings each have their own
 * page in the same panel. Codes never reach this page. */

type View =
  | 'list'
  | 'new'
  | 'remote'
  | 'devices'
  | 'ir'
  | 'entities'
  | 'settings'
  | 'learn'
  | 'test'
  | 'absolute'
  | 'catalog';
type Trial = 'sent' | 'ok' | 'no';
type Source = 'rf' | 'ir';
/** What kind of appliance a new remote is for: only its icon follows from it. */
const KINDS: [string, string][] = [
  ['mdi:air-conditioner', 'Aire'],
  ['mdi:ceiling-fan', 'Ventilador'],
  ['mdi:television', 'TV'],
  ['mdi:lightbulb-outline', 'Luz'],
  ['mdi:projector', 'Proyector'],
  ['mdi:remote', 'Otro'],
];
type GuideStep = 1 | 2 | 3 | 4 | 5;
export class HomeManagerRf extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' });
  private _hass?: Hass;
  private remotes: RfRemote[] = [];
  private irRemotes: IrRemote[] = [];
  private irReceivers: IrDevice[] = [];
  private irEmitters: IrDevice[] = [];
  private transmitters: RfTransmitter[] = [];
  private defaultReceiver: string | null = null;
  private view: View = 'list';
  private selected: string | null = null;
  /** A new remote that is stored with its first learned button. */
  private draft: RfAbout | null = null;
  private newRemote: RfAbout = { name: '', icon: 'mdi:air-conditioner', description: null };
  private newSource: Source = 'rf';
  private newReceiver = '';
  private irTitle = '';
  /** New remote: Learn › Test › Design follow each other (0.13). */
  private wizard = false;
  private trials = new Map<string, Trial>();
  private editing = false;
  /** 0.14 · a button whose pencil was tapped: the editor opens on it. */
  private focusRef = '';
  private learning = false;
  private readonly designer = new ControlDesigner();
  private rfDevices: RfDevice[] = [];
  private learnSuspended = false;
  /** v23: Learn was opened from Edit, so ← goes back to Edit. */
  private learnFromEdit = false;
  private learnOwner: string | null = null;
  private message = '';
  private failed = false;
  private loaded = false;
  // Kept across renders: they hold a live capture, a drag or a probe.
  private readonly remoteView = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
  private readonly learn = document.createElement('homemanager-rf-learn') as HomeManagerRfLearn;
  private readonly devices = document.createElement('homemanager-rf-devices') as HomeManagerRfDevices;
  private readonly infrared = document.createElement('homemanager-ir-manager') as HomeManagerIr;
  private readonly resources = new HomeManagerRemoteResources();
  private resourceDesign = false;
  /** 0.14 · «Control nuevo»: five steps, from the appliance to its name. */
  private guide: {
    step: GuideStep;
    kind: ApplianceKind | null;
    design: StartDesign;
    index: number;
    skipped: string[];
    name: string;
    irRemote: string;
  } = { step: 1, kind: 'ac', design: 'modern', index: 0, skipped: [], name: '', irRemote: '' };
  private readonly guidePreviews = DESIGNS.map(
    () => document.createElement('homemanager-rf-remote') as HomeManagerRfRemote,
  );
  private readonly guideLive = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
  /** Where the step 3 preview was scrolled, so a redraw does not jump back to the top. */
  private guideScroll = 0;
  /** 0.14 · kept infrared libraries, to bring a template's buttons from one. */
  private guideLibraries: IrLibrary[] = [];
  /** 0.14 · step 3 by infrared, as in the mockup: «Aprender con el control» or «Traer de la biblioteca». */
  private guideBringing = false;
  /** The library page was opened from the guide: ← goes back to it. */
  private libraryFromGuide = false;

  constructor() {
    super();
    installPanelComponents(
      this.root,
      'rf-manager',
      rfManagerStyles +
        learningWorkspaceStyles +
        sidePanelStyles +
        rfControlsStyles +
        rfTestStyles +
        rfGuideStyles +
        remotePageStyles,
      true,
    );
    this.remoteView.onPress = buttonId => rf.press(this._hass!, this.selected!, buttonId);
    for (const preview of this.guidePreviews) {
      preview.setAttribute('data-template', '');
      preview.preview = true;
      preview.inert = true;
    }
    this.guideLive.preview = true;
    this.learn.onSaved = id => void this.learned(id);
    this.learn.onClose = () => this.closeLearn();
    this.learn.receiverOnline = id => this.rfDevices.find(d => d.id === id)?.online !== false;
    this.root.addEventListener('homemanager-rf-open-devices', () => {
      this.learn.stop();
      this.show('devices');
    });
    this.devices.onChange = () => void this.reload();
    this.resources.onImported = id => {
      void this.run(async () => {
        await this.reload();
        this.openIrRemote(id);
      });
    };
    this.resources.onDesign = open => {
      this.resourceDesign = open;
      this.toggleAttribute('data-stage', open);
    };
  }

  set hass(hass: Hass) {
    if (typeof hass.themes?.darkMode === 'boolean') this.dataset.theme = hass.themes.darkMode ? 'dark' : 'light';
    const first = !this._hass;
    this._hass = hass;
    this.resources.setSession(hass);
    this.learn.hass = hass;
    this.remoteView.updateIndicators();
    this.designer.refreshIndicators();
    if (this.view === 'devices') this.devices.hass = hass;
    if (this.view === 'ir') this.infrared.hass = hass;
    if (first) void this.load();
  }
  get hass(): Hass | undefined {
    return this._hass;
  }

  disconnectedCallback(): void {
    this.learn.stop();
    this.devices.stop();
  }

  stopIrCapture(): void {
    this.infrared.stopCapture();
  }

  openIrRemote(remoteId: string, design = false, focus = ''): void {
    this.irTitle = this.irRemotes.find(remote => remote.id === remoteId)?.name ?? '';
    this.show('ir');
    this.infrared.openRemote(remoteId, design, focus);
  }

  private async load(): Promise<void> {
    try {
      await this.reload();
      this.loaded = true;
    } catch (error) {
      this.report(error);
    }
    this.render();
  }

  private async reload(): Promise<void> {
    const hass = this._hass;
    if (!hass) return;
    const [library, transmitters, devices, irLibrary, irDevices] = await Promise.all([
      rf.library(hass),
      rf.transmitters(hass),
      rf.devices(hass).catch(() => null),
      // IR needs a Home Assistant whose ESPHome exposes IR Proxy: without it, RF only.
      irApi.library(hass).catch(() => [] as IrRemote[]),
      irApi.devices(hass).catch(() => ({ receivers: [] as IrDevice[], emitters: [] as IrDevice[] })),
    ]);
    this.remotes = library.remotes;
    this.transmitters = transmitters;
    this.defaultReceiver = devices?.default_receiver ?? null;
    this.rfDevices = devices?.devices ?? [];
    this.irRemotes = irLibrary;
    this.irReceivers = irDevices.receivers;
    this.irEmitters = irDevices.emitters;
  }

  private report(error: unknown): void {
    const message = (error as { message?: string })?.message;
    this.failed = true;
    this.message = message ? t('Home Assistant rechazó la operación: {message}', { message }) : t('Algo falló.');
  }
  private say(message: string): void {
    this.failed = false;
    this.message = message;
  }

  private remote(): RfRemote | undefined {
    return this.remotes.find(item => item.id === this.selected);
  }

  /** The IR receiver for a new remote: the one tapped, else the first. */
  private irReceiver(): string {
    return this.irReceivers.some(item => item.id === this.newReceiver)
      ? this.newReceiver
      : (this.irReceivers[0]?.id ?? '');
  }

  /** A new remote without a typed name takes its kind's name. */
  private newName(): string {
    return t(KINDS.find(([glyph]) => glyph === this.newRemote.icon)?.[1] ?? 'Control');
  }

  /** C6: the receiver chosen under «Learn a button» on a remote's page. */
  private learnReceiver = '';
  private receiver(): string {
    const usable = (id: string | null | undefined) =>
      !!id && this.transmitters.some(item => item.id === id && item.can_capture);
    if (usable(this.learnReceiver) && this.remote()) return this.learnReceiver;
    if (usable(this.newReceiver) && !this.remote()) return this.newReceiver;
    if (usable(this.defaultReceiver)) return this.defaultReceiver!;
    const remote = this.remote();
    if (usable(remote?.transmitter)) return remote!.transmitter;
    return this.transmitters.find(item => item.can_capture)?.id ?? '';
  }

  // Rendering -------------------------------------------------------------

  private render(): void {
    const restoreFocus = keepPanelFocus(this.root, '[data-button],[data-part]');
    const status = `<p class="status${this.failed ? ' error' : ''}" role="status">${e(this.message)}</p>`;
    const designing = this.view === 'remote' && this.editing && !!this.remote();
    // The design takes the stage; everything else is a panel beside the plan.
    this.toggleAttribute('data-stage', designing || (this.view === 'absolute' && this.resourceDesign));
    let page: string;
    if (!this.loaded && this.view !== 'ir')
      page = this.panel(panelHead(e(t('Controles')), { close: t('Cerrar') }), `<p>${e(t('Cargando…'))}</p>${status}`);
    else if (this.view === 'ir')
      page = this.panel(
        panelHead(e(this.irTitle || t('Infrarrojos')), { back: t('Volver'), close: t('Cerrar') }),
        '<div data-slot="infrared"></div>',
      );
    else if (this.view === 'absolute' || this.view === 'catalog')
      page = this.panel(
        panelHead(e(t(this.view === 'absolute' ? 'Aire con estado completo' : 'Biblioteca IR / RF')), {
          back: t('Volver'),
          close: t('Cerrar'),
        }),
        '<div data-slot="resources"></div>',
      );
    else if (this.view === 'devices')
      page = this.panel(
        panelHead(e(t('Equipos')), { back: t('Volver'), close: t('Cerrar') }),
        `<div data-slot="devices"></div>${status}`,
      );
    else if (this.view === 'new') page = this.renderGuide(status);
    else if (this.view === 'test' && this.remote()) page = this.renderTest(this.remote()!, status);
    else if (this.view === 'learn' && (this.remote() || this.draft))
      page = this.panel(
        panelHead(`${e(t('Aprender'))} · ${e(rfText((this.remote() ?? this.draft)!.name))}`, {
          back: t('Volver'),
          close: t('Cerrar'),
        }),
        `${this.wizard || !this.remote() ? this.stepper(1) : ''}<div data-slot="learn"></div>${status}`,
      );
    else if (this.view === 'entities' && this.remote()) page = this.renderEntities(this.remote()!, status);
    else if (this.view === 'settings' && this.remote()) page = this.renderSettings(this.remote()!, status);
    else if (this.view === 'remote' && (this.remote() || this.draft)) page = this.renderRemote(status);
    else page = this.renderList(status);
    this.root.innerHTML = page;
    for (const [slot, element] of [
      ['remote', designing ? this.designer : this.remoteView],
      ['learn', this.learn],
      ['devices', this.devices],
      ['infrared', this.infrared],
      ['resources', this.resources],
      ['glive', this.guideLive],
    ] as const)
      this.root.querySelector(`[data-slot=${slot}]`)?.replaceWith(element);
    if (this.view === 'new') this.mountGuidePreviews();
    this.bind();
    restoreFocus();
  }

  private panel(head: string, body: string, foot = ''): string {
    return `<div class="panel">${head}<div class="dbody">${body}</div>${foot ? `<div class="dfoot">${foot}</div>` : ''}</div>`;
  }

  /** The boards that send or listen, as chips, each once with what it does (RF,
   * IR). An energy meter or an offline board is listed in Devices only. */
  private renderNodes(): string {
    const chips = equipmentOf(this.rfDevices, this.transmitters, this.irReceivers, this.irEmitters)
      .filter(item => item.group === 'remote')
      .map(
        item =>
          `<button type="button" class="node" data-view="devices" title="${e(t('Equipos'))}"><span class="dot ok"></span><b>${e(rfText(item.name))}</b><span class="caps">${item.rfReady ? sourceTag('rf') : ''}${item.irReceiver || item.irEmitter ? sourceTag('ir') : ''}</span></button>`,
      )
      .join('');
    return `<div class="nodes" role="group" aria-label="${e(t('Equipos'))}">${chips}</div>`;
  }

  private renderList(status: string): string {
    const canCreate = this.transmitters.length > 0 || this.irReceivers.length > 0;
    const head = panelHead(
      `<span class="ico-tile">${icon('mdi:remote')}</span><span class="htx"><b>${e(t('Controles'))}</b><small aria-hidden="true">${e(t('Controles aprendidos, emisores y recursos'))}</small></span>`,
      {
        ...(this.fromSettings ? { back: t('Volver') } : {}),
        extra: iconButton(t('Nuevo control'), 'mdi:plus', `data-command="new"${canCreate ? '' : ' disabled'}`),
        close: t('Cerrar'),
      },
    );
    const row = (
      source: Source,
      id: string,
      name: string,
      glyph: string | null,
      count: number,
      description: string | null,
      partial = false,
      waiting = 0,
    ) =>
      `<div class="li open"><span class="ico-tile">${icon(glyph ?? 'mdi:remote')}</span><button type="button" class="t" data-open${source === 'ir' ? '-ir' : ''}="${e(id)}"><b>${e(rfText(name))}</b><span>${e(description ? rfText(description) : count === 1 ? t('1 botón') : t('{count} botones', { count }))}${waiting ? ` · <em class="waiting">${e(t('{count} sin aprender', { count: waiting }))}</em>` : ''}</span></button>${partial ? `<small>${e(t('Importación parcial'))}</small>` : ''}<span class="acts">${source === 'rf' ? iconButton(t('Aprender más botones de {name}', { name: rfText(name) }), 'mdi:access-point', `data-learn-more="${e(id)}"`) + iconButton(t('Editar {name}', { name: rfText(name) }), 'mdi:pencil', `data-design="${e(id)}"`) : ''}</span>${sourceTag(source)}<button type="button" class="chev" data-row-open${source === 'ir' ? '-ir' : ''}="${e(id)}" tabindex="-1" aria-label="${e(t('Abrir {name}', { name: rfText(name) }))}" title="${e(t('Abrir {name}', { name: rfText(name) }))}">${icon('mdi:chevron-right')}</button></div>`;
    const items = [
      ...this.remotes.map(remote =>
        row(
          'rf',
          remote.id,
          remote.name,
          remote.icon,
          remote.buttons.length,
          remote.description,
          false,
          remote.layout?.find(piece => piece.type === 'canvas')?.wanted?.length ?? 0,
        ),
      ),
      ...this.irRemotes.map(remote =>
        row(
          'ir',
          remote.id,
          remote.name,
          remote.icon,
          remote.buttons.length,
          remote.description,
          remote.buttons.some(button => button.provenance?.partial),
        ),
      ),
    ].join('');
    const empty = canCreate
      ? `<div class="empty-state">${icon('mdi:remote')}</div>`
      : `<div class="empty-state">${icon('mdi:chip')}<span>${e(t('Ningún equipo envía ni escucha controles todavía.'))}</span><button type="button" class="next" data-view="devices">${icon('mdi:chip')}${e(t('Equipos'))}</button></div>`;
    // 0.14 · M, as in the mockup: a big «create», the emitters with «Equipment ›», the learned remotes,
    // four resources with their symbol and the general style of the controls.
    const tile = (glyph: string, label: string, attrs: string) =>
      `<button type="button" class="gtile" ${attrs}>${icon(glyph)}<span>${e(label)}</span></button>`;
    const general = globalControlStyle();
    return this.panel(
      head,
      `<button type="button" class="next wide" data-command="new"${canCreate ? '' : ' disabled'}>${icon('mdi:plus')}${e(t('Crear un control nuevo'))}</button>
      <div class="lbl plain">${e(t('Emisores'))}<span class="sp"></span><button type="button" class="lnk" data-view="devices">${e(t('Equipos'))} ›</button></div>${this.renderNodes()}
      <div class="lbl plain">${e(t('Controles aprendidos'))}</div>${items ? `<div class="list rlist">${items}</div>` : empty}
      <div class="lbl plain">${e(t('Recursos'))}</div><div class="gtiles">${tile('mdi:air-conditioner', t('Aire con estado completo'), 'data-view="absolute"')}${tile('mdi:database-outline', t('Biblioteca IR / RF'), 'data-view="catalog"')}${tile('mdi:clock-outline', t('Temporizadores y horarios'), 'data-command="timers"')}${tile('mdi:router-wireless', t('Equipos'), 'data-view="devices"')}</div>
      <div class="gstyle">${icon('mdi:palette-outline')}<span>${e(t('Estilo general de los controles'))}</span><b>${e(t(STYLE_NAMES[general]))}</b><button type="button" class="ib sm" data-command="general-style" aria-label="${e(t('Cambiar en Ajustes'))}" title="${e(t('Cambiar en Ajustes'))}">${icon('mdi:chevron-right')}</button></div>${status}`,
    );
  }

  private iconPicker(name: string, selected: string | null): string {
    return iconPicker(selected ?? '', t('Icono'), `wide clearable data-rf-icon="${name}"`);
  }

  private stepper(current: 0 | 1 | 2 | 3): string {
    const steps: [string, string][] = [
      ['mdi:remote', t('Nuevo')],
      ['mdi:access-point', t('Aprender')],
      ['mdi:play-circle-outline', t('Probar')],
      ['mdi:pencil-ruler', t('Diseñar')],
    ];
    return `<ol class="stepper" aria-label="${e(t('Pasos'))}">${steps
      .map(
        ([glyph, label], index) =>
          `<li class="st${index < current ? ' done' : index === current ? ' cur' : ''}"${index === current ? ' aria-current="step"' : ''}><span>${icon(index < current ? 'mdi:check' : glyph)}</span><em>${e(label)}</em></li>`,
      )
      .join('<li class="bar" aria-hidden="true"></li>')}</ol>`;
  }

  private guideSteps(): GuideStep[] {
    return this.guide.kind ? [1, 2, 3, 4, 5] : [1, 4, 5];
  }
  private guideOrder() {
    return this.guide.kind ? learnOrder(this.guide.kind, this.guide.design) : [];
  }
  /** The remote the guide is filling (RF draft saved with its first button, or the IR one). */
  private guideRemote():
    | { id: string; name: string; buttons: { id: string; name: string; icon: string | null }[] }
    | undefined {
    if (this.newSource === 'ir') return this.irRemotes.find(item => item.id === this.guide.irRemote);
    return this.remote() ?? undefined;
  }
  private guideKnown(): Set<string> {
    return new Set((this.guideRemote()?.buttons ?? []).map(button => button.name.trim().toLowerCase()));
  }
  private guideDefaultName(): string {
    return t(APPLIANCES.find(([kind]) => kind === this.guide.kind)?.[1] ?? 'Control');
  }

  /** 0.14 · «Control nuevo»: the appliance, its starting design, its buttons one by one, extras and a name. */
  private renderGuide(status: string): string {
    const g = this.guide;
    const steps = this.guideSteps();
    const position = Math.max(0, steps.indexOf(g.step));
    const titles: Record<GuideStep, string> = {
      1: t('Tipo de aparato'),
      2: t('Diseño de partida'),
      3: t('Aprender los botones'),
      4: g.kind ? t('Botones extra') : t('Aprender los botones'),
      5: t('Nombre'),
    };
    const head = panelHead(
      `<span class="gtitle">${e(t('Control nuevo'))}<small>${e(t('Paso {n} de {total} · {title}', { n: position + 1, total: steps.length, title: titles[g.step] }))}</small></span>`,
      { back: t('Volver'), close: t('Cerrar') },
    );
    const dots = `<ol class="gdots" aria-label="${e(t('Pasos'))}">${steps
      .map(
        (_, i) =>
          `<li class="${i < position ? 'done' : i === position ? 'cur' : ''}"${i === position ? ' aria-current="step"' : ''}>${i < position ? icon('mdi:check') : i + 1}</li>`,
      )
      .join('<li class="bar" aria-hidden="true"></li>')}</ol>`;
    const nextButton = (label = t('Siguiente'), enabled = true, command = 'next') =>
      `<button type="button" class="next" data-guide="${command}"${enabled ? '' : ' disabled'}>${e(label)}${icon(command === 'finish' ? 'mdi:check' : 'mdi:chevron-right')}</button>`;
    let body = '';
    let next = '';
    if (g.step === 1) {
      const kinds = [
        ...APPLIANCES.map(([kind, label, glyph]) => [kind, label, glyph] as const),
        [null, 'Sin plantilla', 'mdi:remote'] as const,
      ]
        .map(
          ([kind, label, glyph]) =>
            `<button type="button" class="kind" data-gkind="${kind ?? ''}" aria-pressed="${g.kind === kind}">${icon(glyph)}<span>${e(t(label))}</span></button>`,
        )
        .join('');
      const sources = (['ir', 'rf'] as Source[])
        .map(
          source =>
            `<button type="button" class="ib" data-source="${source}" aria-pressed="${this.newSource === source}" title="${e(source === 'ir' ? t('Infrarrojo') : t('Radio 433 MHz'))}">${icon(source === 'ir' ? 'mdi:remote-tv' : 'mdi:access-point')}<span>${source === 'ir' ? e(t('Infrarrojo (IR)')) : e(t('Radio (RF)'))}</span></button>`,
        )
        .join('');
      const listeners: { id: string; name: string }[] =
        this.newSource === 'rf'
          ? this.transmitters.filter(item => item.can_capture)
          : this.irReceivers.map(item => ({ id: item.id, name: item.name }));
      const chosen = this.newSource === 'rf' ? this.receiver() : this.irReceiver();
      const chips = listeners
        .map(
          item =>
            `<button type="button" class="chip" data-receiver="${e(item.id)}" aria-pressed="${item.id === chosen}" title="${e(t('Escucha'))}">${icon('mdi:chip')}${e(rfText(item.name))}</button>`,
        )
        .join('');
      body = `${panelLabel(t('¿Qué aparato manejás con este control?'))}<div class="kinds gkinds" role="group" aria-label="${e(t('Tipo de aparato'))}">${kinds}</div>${panelLabel(t('Cómo se controla'))}<div class="seg big2" role="group" aria-label="${e(t('Cómo se controla'))}">${sources}</div>${panelLabel(t('Con qué equipo'))}${
        chips
          ? `<div class="row-icon">${icon('mdi:ear-hearing')}<div class="chips">${chips}</div></div>`
          : `<div class="row-icon">${icon('mdi:ear-hearing-off')}<div class="chips"><button type="button" class="chip" data-view="devices">${icon('mdi:chip')}${e(t('Equipos'))}</button></div></div>`
      }`;
      // IR finds its receivers on the learning page; RF needs one that listens.
      next = nextButton(t('Siguiente'), this.newSource === 'ir' || !!chosen);
    } else if (g.step === 2 && g.kind) {
      const kind = g.kind;
      body = `${panelLabel(t('Elegí cómo arranca. Después se puede cambiar todo.'))}<div class="gdesigns" role="radiogroup" aria-label="${e(t('Diseño de partida'))}">${DESIGNS.map(
        ([design, label, about, glyph], i) =>
          `<div class="gdesign" role="radio" tabindex="0" data-gdesign="${design}" aria-checked="${g.design === design}"><span class="gprev" data-gprev="${i}"></span><span class="gtx"><b>${icon(glyph)}${e(t(label))}</b><small>${e(t(about))}</small><small class="gcount">${e(t('{pieces} botones · {learn} para aprender', { pieces: pieceCount(kind, design), learn: learnOrder(kind, design).length }))}</small></span><i class="gradio" aria-hidden="true"></i></div>`,
      ).join('')}</div>`;
      next = nextButton();
    } else if (g.step === 3) {
      const order = this.guideOrder();
      const known = this.guideKnown();
      const done = order.filter(item => known.has(item.name.toLowerCase())).length;
      const current = order[g.index];
      const learner = this.newSource === 'ir' ? '<div data-slot="infrared"></div>' : '<div data-slot="learn"></div>';
      const ir = this.newSource === 'ir';
      const bringing = ir && this.guideBringing;
      const tabs = ir
        ? `<div class="gtabs" role="tablist">${(
            [
              [false, t('Aprender con el control'), 'mdi:remote'],
              [true, t('Traer de la biblioteca'), 'mdi:bookshelf'],
            ] as const
          )
            .map(
              ([tab, label, glyph]) =>
                `<button type="button" role="tab" data-gtab="${tab ? 'bring' : 'learn'}" aria-selected="${bringing === tab}">${icon(glyph)}<span>${e(label)}</span></button>`,
            )
            .join('')}</div>`
        : '';
      const bring = !bringing
        ? ''
        : this.guideLibraries.length
          ? `<div class="gbringbox"><div class="row-icon gbring">${icon('mdi:bookshelf')}<select name="glibrary" aria-label="${e(t('Biblioteca'))}">${this.guideLibraries
              .map(
                library =>
                  `<option value="${e(library.id)}">${e(`${library.name} · ${library.brand} ${library.model}`)}</option>`,
              )
              .join(
                '',
              )}</select></div><button type="button" class="next" data-guide="bring">${icon('mdi:download')}${e(t('Traer los botones que faltan'))}</button></div>`
          : `<div class="gbringbox empty">${icon('mdi:bookshelf')}<span>${e(t('Todavía no guardaste bibliotecas.'))}</span><button type="button" class="chip" data-guide="libraries">${icon('mdi:plus')}${e(t('Agregar una biblioteca'))}</button></div>`;
      body = `${tabs}<div class="glive"><div class="gscroll"><div data-slot="glive"></div></div><span class="gprog">${done} / ${order.length}</span></div>${
        bringing
          ? bring
          : current
            ? `<div class="gnow"><small>${e(t('Botón {n} de {total}', { n: g.index + 1, total: order.length }))}</small><b>${e(current.name)}</b></div>${learner}<button type="button" class="chip gskip" data-guide="skip">${icon('mdi:debug-step-over')}${e(t('Saltar: mi control no lo tiene'))}</button>`
            : `<p class="muted">${e(t('Ya pasaste por todos los botones.'))}</p>`
      }<div class="glist">${order
        .map((item, i) => {
          const state = known.has(item.name.toLowerCase()) ? 'ok' : g.skipped.includes(item.id) ? 'skip' : '';
          return `<button type="button" class="gitem ${state}${i === g.index ? ' cur' : ''}" data-gitem="${i}" title="${e(state === 'ok' ? t('Aprendido: tocá para repetirlo') : state === 'skip' ? t('Salteado') : t('Aprender'))}"><span class="gn">${state === 'ok' ? icon('mdi:check') : state === 'skip' ? icon('mdi:debug-step-over') : i + 1}</span><span>${e(item.name)}</span></button>`;
        })
        .join('')}</div>`;
      next = nextButton();
    } else if (g.step === 4) {
      const names = new Set(this.guideOrder().map(item => item.name.toLowerCase()));
      const extras = (this.guideRemote()?.buttons ?? []).filter(button => !names.has(button.name.trim().toLowerCase()));
      const learner = this.newSource === 'ir' ? '<div data-slot="infrared"></div>' : '<div data-slot="learn"></div>';
      body = `${panelLabel(g.kind ? t('Botones que tu control tiene y la plantilla no') : t('Aprendé los botones de tu control'))}<div class="glist">${
        extras
          .map(
            button =>
              `<div class="gitem ok"><span class="gn">${icon('mdi:check')}</span><span>${e(rfText(button.name))}</span></div>`,
          )
          .join('') || `<p class="muted">${e(g.kind ? t('Ninguno todavía (es opcional).') : t('Ninguno todavía.'))}</p>`
      }</div>${learner}`;
      next = nextButton();
    } else {
      const remote = this.guideRemote();
      const order = this.guideOrder();
      const known = this.guideKnown();
      const missing = order.filter(item => !known.has(item.name.toLowerCase())).length;
      const design = DESIGNS.find(([id]) => id === g.design)?.[1] ?? '';
      const summary = [
        this.guideDefaultName(),
        g.kind ? t(design) : t('Sin plantilla'),
        this.newSource.toUpperCase(),
      ].join(' · ');
      body = `${panelField(t('Nombre'), `<input class="title-in" name="guide-name" maxlength="80" value="${e(g.name)}" placeholder="${e(this.guideDefaultName())}">`)}${panelLabel(t('Resumen'))}<p class="gsum">${e(summary)}</p><p class="muted">${e(
        remote
          ? t('{learned} botones aprendidos', { learned: remote.buttons.length }) +
              (missing ? ` · ${t('{count} sin aprender: quedan con «!»', { count: missing })}` : '')
          : t('Aprendé al menos un botón para crear el control.'),
      )}</p>`;
      next = nextButton(t('Crear y editar'), !!remote, 'finish');
    }
    const foot = `${
      position
        ? `<button type="button" class="ghost" data-guide="back">${icon('mdi:chevron-left')}${e(t('Atrás'))}</button>`
        : `<button type="button" class="ghost" data-command="list">${e(t('Cancelar'))}</button>`
    }<span class="grow"></span>${next}`;
    return this.panel(head, `${dots}${body}${status}`, foot);
  }

  /** The three designs in step 2, and the control filling up in step 3. */
  private mountGuidePreviews(): void {
    const g = this.guide;
    if (g.step === 2 && g.kind)
      DESIGNS.forEach(([design], i) => {
        const slot = this.root.querySelector(`[data-gprev="${i}"]`);
        if (!slot) return;
        this.guidePreviews[i].remote = {
          id: `template-${design}`,
          buttons: [],
          parts: [],
          layout: template(g.kind!, design),
        };
        slot.append(this.guidePreviews[i]);
      });
    if (g.step === 3 && g.kind) {
      const buttons = this.guideRemote()?.buttons ?? [];
      this.guideLive.remote = {
        id: 'guide',
        buttons: buttons.map(button => ({ ...button, fingerprint: '' })) as RfRemote['buttons'],
        parts: [],
        layout: applyTemplate(g.kind, g.design, buttons),
      };
      // 0.14 · K: the button being learned lights up and the preview moves to it, as in the mockup.
      const current = this.guideOrder()[g.index];
      const learned =
        current && buttons.find(button => button.name.trim().toLowerCase() === current.name.toLowerCase());
      this.guideLive.lit = current ? [current.id, learned?.id ?? ''] : [];
      requestAnimationFrame(() => {
        const box = this.root.querySelector<HTMLElement>('.gscroll');
        const piece = this.guideLive.litPiece;
        if (!box || !piece) return;
        const top = piece.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
        const target = Math.max(0, top - (box.clientHeight - piece.getBoundingClientRect().height) / 2);
        // The preview is drawn anew each time: it starts where it was and glides to the next button.
        box.scrollTop = this.guideScroll;
        box.scrollTo({
          top: target,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        });
        this.guideScroll = target;
      });
    }
  }

  /** Steps 3 and 4 learn with the receiver chosen in step 1; step 3 asks for one name at a time. */
  private guideLearn(name: string): void {
    if (this.newSource === 'ir') {
      this.infrared.hass = this._hass!;
      this.infrared.guide(
        name,
        this.guide.name.trim() || this.guideDefaultName(),
        this.guide.irRemote,
        this.irReceiver(),
        id => {
          this.guide.irRemote = id;
          void this.guideSaved();
        },
      );
      return;
    }
    const learn = this.learn;
    if (!this.remote() && !this.draft)
      this.draft = {
        name: this.guide.name.trim() || this.guideDefaultName(),
        icon: APPLIANCES.find(([kind]) => kind === this.guide.kind)?.[2] ?? 'mdi:remote',
        description: null,
      };
    learn.hass = this._hass;
    learn.inline = true;
    learn.inGuide = true;
    learn.transmitters = this.transmitters;
    learn.remote = this.remote() ?? null;
    learn.draft = learn.remote ? null : this.draft;
    this.learnOwner = this.selected;
    this.learning = true;
    // A named button waits for a tap on the ring; free learning (extras, no template) listens at once.
    if (name) learn.prepare(this.receiver(), name);
    else learn.start(this.receiver());
  }
  /** After a button is saved: the next one still to learn. */
  private async guideSaved(): Promise<void> {
    if (this.view !== 'new') return;
    if (this.newSource === 'ir') this.irRemotes = await irApi.library(this._hass!);
    if (this.guide.step === 3) this.guideAdvance();
    else if (this.guide.step === 4) this.guideLearn('');
    this.render();
  }
  private guideAdvance(): void {
    const order = this.guideOrder();
    const known = this.guideKnown();
    const open = (i: number) => !known.has(order[i].name.toLowerCase()) && !this.guide.skipped.includes(order[i].id);
    let next = order.findIndex((_, i) => i > this.guide.index && open(i));
    if (next < 0) next = order.findIndex((_, i) => open(i));
    this.guide.index = next < 0 ? order.length : next;
    if (order[this.guide.index]) this.guideLearn(order[this.guide.index].name);
    else this.guideStopLearning();
  }
  private guideStopLearning(): void {
    this.learn.stop();
    this.learning = false;
    this.infrared.endGuide();
  }
  /** «Traer de la biblioteca»: the buttons the design asks for that the chosen library has, named as the design names them. */
  private async guideBring(): Promise<void> {
    const hass = this._hass;
    const library = this.root.querySelector<HTMLSelectElement>('select[name=glibrary]')?.value;
    if (!hass || !library) return;
    await this.run(async () => {
      const entries = await remoteResources.libraryEntries(hass, library);
      const known = this.guideKnown();
      const names = libraryNames(
        this.guideOrder().filter(item => !known.has(item.name.toLowerCase())),
        entries,
      );
      const indexes = Object.keys(names).map(Number);
      if (!indexes.length) {
        this.say(t('Esa biblioteca no tiene botones con esos nombres.'));
        return;
      }
      const brought = await remoteResources.bringLibrary(hass, {
        library_id: library,
        indexes,
        names,
        emitter: this.irEmitters[0]?.id ?? '',
        ...(this.guide.irRemote
          ? { remote_id: this.guide.irRemote }
          : { remote_name: this.guide.name.trim() || this.guideDefaultName() }),
      });
      this.guide.irRemote = brought.id;
      this.irRemotes = await irApi.library(hass);
      this.say(t('{count} botones traídos de la biblioteca.', { count: brought.added }));
      this.guideBringing = false;
      this.guide.index = -1;
      this.guideAdvance();
    });
    this.render();
  }
  private guideGo(step: GuideStep): void {
    if (step === 3 && this.newSource === 'ir' && this._hass)
      void remoteResources
        .libraries(this._hass)
        .then(list => {
          this.guideLibraries = list;
          if (this.view === 'new' && this.guide.step === 3) this.render();
        })
        .catch(() => undefined);
    this.guide.step = step;
    // Each step starts clean: step 4 used to open with step 3's last «“Turbo” saved».
    this.learn.quiet();
    this.infrared.quiet();
    if (step === 3) {
      this.guide.index = -1;
      this.guideAdvance();
    } else if (step === 4) this.guideLearn('');
    else this.guideStopLearning();
    this.render();
  }
  /** «Crear y editar»: the name, the chosen design with the learned buttons in place, then the editor. */
  private async guideFinish(): Promise<void> {
    const remote = this.guideRemote();
    if (!remote || !this._hass) return;
    const hass = this._hass;
    const g = this.guide;
    const name = g.name.trim() || this.guideDefaultName();
    const order = new Set(this.guideOrder().map(item => item.name.toLowerCase()));
    let layout = g.kind ? applyTemplate(g.kind, g.design, remote.buttons) : null;
    // Extra buttons go below the design, four per row.
    if (layout) {
      const extras = remote.buttons.filter(button => !order.has(button.name.trim().toLowerCase()));
      const canvas = layout.find(piece => piece.type === 'canvas')!;
      let row = canvas.h;
      extras.forEach((button, i) => {
        if (i % 4 === 0 && i) row++;
        layout!.push({
          id: `extra-${i + 1}`,
          type: 'button',
          x: i % 4,
          y: row,
          w: 1,
          h: 1,
          buttons: [button.id],
          label: null,
          icon: null,
        });
      });
      if (extras.length) canvas.h = row + 1;
    }
    this.guideStopLearning();
    await this.run(async () => {
      if (this.newSource === 'ir') {
        const icon = APPLIANCES.find(([kind]) => kind === g.kind)?.[2] ?? 'mdi:remote-tv';
        await irApi.editRemote(hass, remote.id, { name, icon, ...(layout ? { layout } : {}) });
        this.irRemotes = await irApi.library(hass);
        this.openIrRemote(remote.id);
        return;
      }
      if (name !== remote.name) await this.saveAbout({ name });
      if (layout) await rf.saveLayout(hass, remote.id, layout);
      await this.reload();
      this.selected = remote.id;
      this.draft = null;
      this.wizard = false;
      this.view = 'remote';
      this.editing = true;
    });
  }

  private renderRemote(status: string): string {
    const remote = this.remote();
    const about: RfAbout = remote ?? this.draft!;
    if (!remote)
      return this.panel(
        panelHead(e(rfText(about.name)), { back: t('Volver'), close: t('Cerrar') }),
        `<p class="muted">${e(t('Todavía no está guardado: se guarda con el primer botón que aprendas.'))}</p>${status}`,
      );
    // 0.14 · the editor is left with ← or ✕ (both ask before losing changes) and kept with «Guardar»:
    // a fourth exit, the floating ✓, covered the list on the phone.
    if (this.editing)
      return this.panel(
        panelHead(`${e(t('Editar'))} · ${e(rfText(remote.name))}`, { back: t('Volver'), close: t('Cerrar') }),
        `<div class="stage-host"><div data-slot="remote"></div></div>${status}`,
      );
    // C1 (mockup v18): named buttons for what can be done with the control, «Learn a button» right
    // here (C6), and the learned buttons with where they are used, ✎, send, history and delete.
    const chip = (label: string, glyph: string, attrs: string) =>
      `<button type="button" class="rchip" ${attrs}>${icon(glyph)}<span>${e(label)}</span></button>`;
    // 0.16 (mockup v23): three actions; the emitter, Home Assistant and learning live in Edit's side.
    const act = (label: string, glyph: string, attrs: string, primary = false) =>
      `<button type="button" class="act19${primary ? ' pri' : ''}" ${attrs}>${icon(glyph)}<span>${e(label)}</span></button>`;
    const tools = `<div class="acts19">${act(t('Editar'), 'mdi:pencil-outline', 'data-command="edit"', true)}${act(t('Probar'), 'mdi:check-all', 'data-command="test"')}${act(t('Duplicar'), 'mdi:content-copy', 'data-command="duplicate-remote"')}</div><div class="rmore">${iconButton(t('Emisor y ajustes'), 'mdi:tune-variant', 'data-view="settings"')}${iconButton(t('En Home Assistant'), 'mdi:home-assistant', 'data-view="entities"')}</div>`;
    const design = JSON.stringify(remote.layout ?? []);
    const used = new Set(remote.buttons.filter(button => design.includes(`"${button.id}"`)).map(button => button.id));
    // Only its buttons: with a design, the learned signals it does not use are listed in Edit.
    const shown = remote.layout?.some(piece => piece.type !== 'canvas')
      ? remote.buttons.filter(button => used.has(button.id))
      : remote.buttons;
    const buttons = shown.length
      ? `<div class="list lbtns">${shown
          .map(
            button =>
              `<div class="li btn-row" data-button="${e(button.id)}">${icon(button.icon || 'mdi:access-point')}<span class="t"><b>${e(rfText(button.name))}</b></span><span class="acts">${iconButton(t('Editar «{name}»', { name: rfText(button.name) }), 'mdi:pencil-outline', `data-edit-ref="${e(button.id)}"`)}${iconButton(t('Enviar {name}', { name: rfText(button.name) }), 'mdi:send-outline', `data-press="${e(button.id)}"`)}${iconButton(t('Historial de {name}', { name: rfText(button.name) }), 'mdi:history', `data-signal="${e(button.id)}"`)}${iconButton(t('Eliminar {name}', { name: rfText(button.name) }), 'mdi:trash-can-outline', `data-delete-button="${e(button.id)}"`, 'danger')}</span></div>`,
          )
          .join('')}</div>`
      : `<p class="muted">${e(t('Todavía no hay botones.'))}</p>`;
    return this.panel(
      panelHead(
        `<span class="rtitle"><b>${e(rfText(about.name))}</b><small>${e(remote.buttons.length === 1 ? t('1 botón') : t('{count} botones', { count: remote.buttons.length }))} · ${e(t('radio'))}</small></span>${sourceTag('rf')}`,
        {
          back: t('Volver'),
          close: t('Cerrar'),
        },
      ),
      `${tools}${panelLabel(t('Botones · {count}', { count: shown.length }))}${buttons}${status}`,
    );
  }

  private entities(remoteId: string): string[] {
    return Object.entries(this._hass?.states ?? {})
      .filter(([, state]) => state.attributes?.homemanager_remote === remoteId)
      .map(([entityId]) => entityId);
  }

  private buttonOptions(remote: RfRemote, selected: string | undefined, empty: string): string {
    return `<option value="">${e(empty)}</option>${remote.buttons
      .map(
        button =>
          `<option value="${e(button.id)}"${button.id === selected ? ' selected' : ''}>${e(rfText(button.name))}</option>`,
      )
      .join('')}`;
  }

  /** Test (0.13): every button sends; the person says whether the appliance reacted.
   * When it did not, the transmission is adjusted one step at a time and sent again.
   * Checking that the signal left (echo, a second receiver, a camera) is optional. */
  private renderTest(remote: RfRemote, status: string): string {
    const rows = remote.buttons
      .map(button => {
        const trial = this.trials.get(button.id);
        const name = rfText(button.name);
        const said =
          trial === 'ok'
            ? t('Funcionó')
            : trial === 'no'
              ? t('No reaccionó')
              : trial === 'sent'
                ? t('Enviado · ¿reaccionó?')
                : t('Sin probar');
        const answer =
          trial === 'sent'
            ? iconButton(t('Sí, reaccionó'), 'mdi:thumb-up-outline', `data-trial-ok="${e(button.id)}"`) +
              iconButton(t('No reaccionó'), 'mdi:thumb-down-outline', `data-trial-no="${e(button.id)}"`)
            : trial === 'ok'
              ? `<span class="ok-mark" title="${e(t('Funcionó'))}">${icon('mdi:check-circle')}</span>`
              : '';
        const tune =
          trial === 'no'
            ? `<div class="tune">${icon('mdi:tune')}<span class="pill">${iconButton(t('Pulso más corto'), 'mdi:minus', 'data-tune="pulse:-1"')}<b>${remote.pulse_us} µs</b>${iconButton(t('Pulso más largo'), 'mdi:plus', 'data-tune="pulse:1"')}</span><span class="pill">${iconButton(t('Menos repeticiones'), 'mdi:minus', 'data-tune="repeats:-1"')}<b>${icon('mdi:repeat')}${remote.repeats}</b>${iconButton(t('Más repeticiones'), 'mdi:plus', 'data-tune="repeats:1"')}</span>${this.transmitters
                .map(
                  item =>
                    `<button type="button" class="chip" data-tune-transmitter="${e(item.id)}" aria-pressed="${item.id === remote.transmitter}">${icon('mdi:broadcast')}${e(rfText(item.name))}</button>`,
                )
                .join(
                  '',
                )}${iconButton(t('Probar otra vez'), 'mdi:play', `data-trial-send="${e(button.id)}"`, 'send')}</div>`
            : '';
        return `<div class="trow"><div class="li">${miniWave(button.fingerprint || button.id)}<span class="t"><b>${e(name)}</b><span>${e(said)}</span></span>${iconButton(t('Enviar {name}', { name }), 'mdi:play', `data-trial-send="${e(button.id)}"`, `send${trial === 'sent' ? ' pulse' : ''}`)}${answer}</div>${tune}</div>`;
      })
      .join('');
    const checks: [SignalTab, string, string, string][] = [
      ['emission', 'mdi:sine-wave', t('Auto-eco'), t('El mismo equipo escucha lo que envía')],
      ['emission', 'mdi:access-point-network', t('Receptor B'), t('Otro equipo escucha')],
      ['tests', 'mdi:camera-outline', t('Cámara'), t('Ver el destello del LED')],
    ];
    const check = checks
      .map(
        ([tab, glyph, label, tip]) =>
          `<button type="button" class="check" data-check="${tab}" title="${e(tip)}"${remote.buttons.length ? '' : ' disabled'}>${icon(glyph)}<b>${e(label)}</b></button>`,
      )
      .join('');
    return this.panel(
      panelHead(`${e(t('Probar'))} · ${e(rfText(remote.name))}`, { back: t('Volver'), close: t('Cerrar') }),
      `${this.wizard ? this.stepper(2) : ''}<div class="list">${rows}</div>${panelLabel(t('Comprobar (opcional)'))}<div class="checks">${check}</div>${status}`,
      `${iconButton(t('Guardar sin diseñar'), 'mdi:content-save-outline', 'data-command="finish"')}<span class="grow"></span><button type="button" class="next" data-command="edit">${icon('mdi:pencil-ruler')}${e(t('Diseñar'))}</button>`,
    );
  }

  /** What Home Assistant gets: a fan or a light whose roles name the buttons. */
  private renderEntities(remote: RfRemote, status: string): string {
    const parts = remote.parts.map(part => this.renderPart(remote, part)).join('');
    const entities = this.entities(remote.id);
    const linked = entities.length
      ? `<div class="chips">${entities.map(id => `<span class="chip">${icon('mdi:link-variant')}${e(rfText(this._hass?.states[id]?.attributes.friendly_name, t('Dispositivo')))}</span>`).join('')}</div>`
      : '';
    return this.panel(
      panelHead(e(t('En Home Assistant')), { back: t('Volver'), close: t('Cerrar') }),
      `${parts}<div class="chips">${iconButton(t('Agregar ventilador'), 'mdi:fan-plus', 'data-add-part="fan"')}${iconButton(t('Agregar luz'), 'mdi:lightbulb-on-outline', 'data-add-part="light"')}</div>${linked}${status}`,
    );
  }

  /** Name, icon and how it transmits. */
  private renderSettings(remote: RfRemote, status: string): string {
    const transmitters = this.transmitters
      .map(
        item =>
          `<option value="${e(item.id)}"${item.id === remote.transmitter ? ' selected' : ''}>${e(rfText(item.name))}</option>`,
      )
      .join('');
    const measured =
      remote.measured_pulse_us === null
        ? t('No hay una medición guardada.')
        : remote.measured_pulse_us === remote.pulse_us
          ? t('Medido de la señal: {pulse} µs.', { pulse: remote.measured_pulse_us })
          : t('Medido de la señal: {measured} µs; ahora usa {pulse} µs.', {
              measured: remote.measured_pulse_us,
              pulse: remote.pulse_us,
            });
    const about = `<input class="title-in" name="remote-name" maxlength="80" value="${e(rfText(remote.name))}" aria-label="${e(t('Nombre'))}">${panelField(t('Descripción (opcional)'), `<input name="remote-description" maxlength="200" value="${e(rfText(remote.description))}">`)}${this.iconPicker('remote', remote.icon)}`;
    const form = `<form class="settings">${panelLabel(t('Emisión'))}<p class="muted">${e(t('Tipo {protocol} · tamaño {bits}.', { protocol: remote.protocol, bits: remote.nbits }))}</p>${panelField(t('Transmisor'), `<select name="transmitter">${transmitters}</select>`)}${panelField(t('Pulso (µs)'), `<input name="pulse_us" type="number" min="50" max="2000" value="${remote.pulse_us}">`, measured)}${panelField(t('Repeticiones'), `<input name="repeats" type="number" min="1" max="20" value="${remote.repeats}">`)}${panelField(t('Pausa entre señales (µs)'), `<input name="wait_us" type="number" min="0" max="100000" value="${remote.wait_us}">`)}<div class="form-foot"><span class="grow"></span>${iconButton(t('Guardar ajustes'), 'mdi:check', 'type="submit"', 'primary').replace('type="button" ', '')}</div></form>`;
    const names = remote.buttons.length
      ? `${panelLabel(t('Botones aprendidos'))}<div class="list lbtns bnames">${remote.buttons
          .map(
            button =>
              `<div class="li btn-row bname" data-button="${e(button.id)}">${iconPicker(button.icon ?? '', t('Icono de {name}', { name: rfText(button.name) }), 'clearable name="button-icon"')}<input name="button-name" maxlength="80" value="${e(rfText(button.name))}" aria-label="${e(t('Nombre de {name}', { name: rfText(button.name) }))}">${iconButton(t('Eliminar {name}', { name: rfText(button.name) }), 'mdi:trash-can-outline', `data-delete-button="${e(button.id)}"`, 'danger')}</div>`,
          )
          .join('')}</div>`
      : '';
    const receivers = this.transmitters.filter(item => item.can_capture);
    const listen = `${panelLabel(t('Aprender'))}${panelField(t('Escucha con'), `<select name="learn-receiver">${receivers.map(item => `<option value="${e(item.id)}"${item.id === this.receiver() ? ' selected' : ''}>${e(rfText(item.name))} · RF</option>`).join('') || `<option value="">${e(t('Ningún equipo escucha'))}</option>`}</select>`)}`;
    return this.panel(
      panelHead(e(t('Emisor y ajustes')), { back: t('Volver'), close: t('Cerrar') }),
      `${about}${names}${form}${listen}<div class="form-foot"><button type="button" class="dangerbtn" data-command="delete-remote">${icon('mdi:trash-can-outline')}${e(t('Eliminar control'))}</button></div>${status}`,
    );
  }

  private renderPart(remote: RfRemote, part: RfPart): string {
    const highest = Object.keys(part.roles).reduce(
      (max, role) => Math.max(max, Number(/^speed_(\d+)$/.exec(role)?.[1] ?? 0)),
      0,
    );
    const roles = ROLES[part.kind].filter(role => {
      const level = Number(/^speed_(\d+)$/.exec(role)?.[1] ?? 0);
      return !level || level <= Math.min(12, Math.max(3, highest + 1));
    });
    const selects = roles
      .map(
        role =>
          `<label>${e(roleLabel(role))}<select data-role="${e(role)}" aria-label="${e(roleLabel(role))}">${this.buttonOptions(remote, part.roles[role], '—')}</select></label>`,
      )
      .join('');
    const speeds =
      part.kind === 'fan'
        ? `<label>${e(t('Velocidades (si sólo tiene más/menos)'))}<select name="part-speeds"><option value="">—</option>${Array.from(
            { length: 12 },
            (_, index) =>
              `<option value="${index + 1}"${part.speeds === index + 1 ? ' selected' : ''}>${index + 1}</option>`,
          ).join('')}</select></label>`
        : '';
    return `<div class="part" data-part="${e(part.id)}" data-kind="${part.kind}"><div class="row"><span class="badge">${e(kindLabel(part.kind))}</span><input name="part-name" maxlength="80" value="${e(rfText(part.name))}" aria-label="${e(t('Nombre en Home Assistant'))}">${iconButton(t('Quitar {name}', { name: part.name }), 'mdi:close', `data-remove-part="${e(part.id)}"`, 'danger')}</div><div class="roles">${selects}${speeds}</div></div>`;
  }

  private bind(): void {
    this.root
      .querySelector<HTMLSelectElement>('select[name=learn-receiver]')
      ?.addEventListener('change', event => (this.learnReceiver = (event.target as HTMLSelectElement).value));
    const root = this.root;
    const remote = this.remote();
    root
      .querySelectorAll<HTMLButtonElement>('[data-command]')
      .forEach(button => button.addEventListener('click', () => void this.command(button.dataset.command!)));
    root
      .querySelectorAll<HTMLButtonElement>('[data-view]')
      .forEach(button => button.addEventListener('click', () => this.show(button.dataset.view as View)));
    root
      .querySelectorAll<HTMLButtonElement>('[data-open]')
      .forEach(button => button.addEventListener('click', () => this.open(button.dataset.open!)));
    root
      .querySelectorAll<HTMLButtonElement>('[data-open-ir]')
      .forEach(button => button.addEventListener('click', () => this.openIrRemote(button.dataset.openIr!)));
    // The row's › opens the same page as its name.
    root
      .querySelectorAll<HTMLButtonElement>('[data-row-open]')
      .forEach(button => button.addEventListener('click', () => this.open(button.dataset.rowOpen!)));
    root
      .querySelectorAll<HTMLButtonElement>('[data-row-open-ir]')
      .forEach(button => button.addEventListener('click', () => this.openIrRemote(button.dataset.rowOpenIr!)));
    root.querySelectorAll<HTMLButtonElement>('[data-design]').forEach(button =>
      button.addEventListener('click', () => {
        this.open(button.dataset.design!);
        void this.command('edit');
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-learn-more]').forEach(button =>
      button.addEventListener('click', () => {
        this.open(button.dataset.learnMore!);
        void this.command('learn');
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-learn-name]').forEach(button =>
      button.addEventListener('click', () => {
        this.learnFromEdit = this.view === 'remote' && this.editing;
        this.editing = false;
        this.startLearn(button.dataset.learnName!);
        this.render();
      }),
    );
    // 0.14 · the pencil: the editor opens on that button.
    root.querySelectorAll<HTMLButtonElement>('[data-edit-ref]').forEach(button =>
      button.addEventListener('click', () => {
        this.focusRef = button.dataset.editRef!;
        this.editing = true;
        this.closeLearn(false);
        this.say('');
        this.render();
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-signal]').forEach(button =>
      button.addEventListener('click', () => {
        if (remote && this._hass)
          openSignal(this._hass, { source: 'rf', remote_id: remote.id, button_id: button.dataset.signal! }, 'tests');
      }),
    );
    root.querySelectorAll<HTMLInputElement>('[data-rf-icon]').forEach(picker =>
      picker.addEventListener('change', () => {
        if (picker.dataset.rfIcon === 'new') this.newRemote.icon = picker.value || null;
        else void this.saveAbout({ icon: picker.value || null });
      }),
    );
    if (this.view === 'new') this.bindGuide();
    if (this.view === 'test' && remote) this.bindTest(remote);
    if (remote && (this.view === 'remote' || this.view === 'entities' || this.view === 'settings')) {
      this.remoteView.readValues = () => this._hass?.states ?? {};
      this.remoteView.history = (entity, period, attribute) => historySeries(this._hass, entity, period, attribute);
      this.designer.configure({
        key: remote.id,
        remote,
        name: remote.name,
        appliance: kindOfIcon(remote.icon),
        estimated: true,
        pinTo: pieceId =>
          this.dispatchEvent(
            new CustomEvent('homemanager-shell-command', {
              detail: { command: 'pin', remoteId: remote.id, pieceId },
              bubbles: true,
              composed: true,
            }),
          ),
        // 0.13: the same remote for another fan or light, on this or another transmitter.
        duplicate: {
          emitters: this.transmitters.map(item => ({ id: item.id, name: item.name })),
          current: remote.transmitter,
          targets: this.remotes.filter(item => item.id !== remote.id),
          applyDesign: async (targetId, layout) => {
            const saved = await rf.saveLayout(this._hass!, targetId, layout);
            this.remotes = this.remotes.map(item => (item.id === saved.id ? saved : item));
            this.open(saved.id);
          },
          run: async (name, transmitter) => {
            const copy = await rf.duplicateRemote(this._hass!, remote.id, name, transmitter);
            this.remotes = [...this.remotes, copy];
            this.open(copy.id);
          },
        },
        readValues: () => this._hass?.states ?? {},
        history: (entity, period, attribute) => historySeries(this._hass, entity, period, attribute),
        save: async layout => {
          const saved = await rf.saveLayout(this._hass!, remote.id, layout);
          this.remotes = this.remotes.map(r => (r.id === saved.id ? saved : r));
          this.render();
        },
        press: buttonId => rf.press(this._hass!, remote.id, buttonId),
        learn: async name => {
          if (!(await this.designer.confirmLeave())) return;
          this.learnFromEdit = true;
          this.editing = false;
          this.startLearn(name);
          this.render();
        },
      });
      if (this.editing && this.focusRef) {
        this.designer.focusButton(this.focusRef);
        this.focusRef = '';
      }
      this.remoteView.remote = remote;
      this.remoteView.editing = this.editing;
      this.bindEditSections(remote);
    }
    if (this.view === 'devices') this.devices.hass = this._hass!;
    if (this.view === 'ir') this.infrared.hass = this._hass;
  }

  private readonly trialIds = new Map<string, string>();

  private bindTest(remote: RfRemote): void {
    const root = this.root;
    const last = () => [...this.trials.keys()].at(-1) ?? remote.buttons[0]?.id;
    root.querySelectorAll<HTMLButtonElement>('[data-trial-send]').forEach(button =>
      button.addEventListener(
        'click',
        () =>
          void this.run(async () => {
            const id = button.dataset.trialSend!;
            const result = await diagnostics.rfTest(this._hass!, remote.id, id);
            const key = remote.id + ':' + id;
            if (result.id) this.trialIds.set(key, result.id);
            else this.trialIds.delete(key);
            this.trials.delete(id);
            this.trials.set(id, 'sent');
          }),
      ),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-trial-ok],[data-trial-no]').forEach(button =>
      button.addEventListener('click', () => {
        const id = button.dataset.trialOk ?? button.dataset.trialNo!;
        void this.run(async () => {
          const trial_id = this.trialIds.get(remote.id + ':' + id);
          const worked = Boolean(button.dataset.trialOk);
          await diagnostics.note(
            this._hass!,
            { source: 'rf', remote_id: remote.id, button_id: id },
            { response: worked ? 'confirmed' : 'no_response', ...(trial_id ? { trial_id } : {}) },
          );
          this.trials.set(id, worked ? 'ok' : 'no');
        });
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-tune]').forEach(button =>
      button.addEventListener('click', () => {
        const [field, step] = button.dataset.tune!.split(':');
        const pulse = Math.min(2000, Math.max(50, remote.pulse_us + (field === 'pulse' ? Number(step) * 25 : 0)));
        const repeats = Math.min(20, Math.max(1, remote.repeats + (field === 'repeats' ? Number(step) : 0)));
        void this.tune(remote, { pulse_us: pulse, repeats });
      }),
    );
    root
      .querySelectorAll<HTMLButtonElement>('[data-tune-transmitter]')
      .forEach(button =>
        button.addEventListener(
          'click',
          () => void this.tune(remote, { transmitter: button.dataset.tuneTransmitter! }),
        ),
      );
    root.querySelectorAll<HTMLButtonElement>('[data-check]').forEach(button =>
      button.addEventListener('click', () => {
        const id = last();
        if (id && this._hass)
          openSignal(
            this._hass,
            { source: 'rf', remote_id: remote.id, button_id: id },
            button.dataset.check as SignalTab,
          );
      }),
    );
  }

  /** One transmission setting at a time; the next send uses it. */
  private async tune(
    remote: RfRemote,
    change: Partial<Pick<RfRemote, 'pulse_us' | 'repeats' | 'transmitter'>>,
  ): Promise<void> {
    await this.run(async () => {
      await rf.saveRemote(
        this._hass!,
        {
          name: remote.name,
          transmitter: change.transmitter ?? remote.transmitter,
          pulse_us: change.pulse_us ?? remote.pulse_us,
          repeats: change.repeats ?? remote.repeats,
          wait_us: remote.wait_us,
        },
        remote.id,
      );
      await this.reload();
      this.say(t('Ajustes guardados. Probá un botón.'));
    });
  }

  private bindGuide(): void {
    const root = this.root;
    const g = this.guide;
    const on = (selector: string, work: (element: HTMLElement) => void) =>
      root
        .querySelectorAll<HTMLElement>(selector)
        .forEach(element => element.addEventListener('click', () => work(element)));
    on('[data-gkind]', element => {
      g.kind = (element.dataset.gkind || null) as ApplianceKind | null;
      // Air and TV usually go by infrared; fans, lights and covers by radio.
      const ir = g.kind === 'ac' || g.kind === 'tv';
      if (ir && this.irReceivers.length) this.newSource = 'ir';
      else if (!ir && this.transmitters.some(item => item.can_capture)) this.newSource = 'rf';
      this.render();
    });
    on('[data-source]', element => {
      this.newSource = element.dataset.source as Source;
      this.render();
    });
    on('[data-receiver]', element => {
      this.newReceiver = element.dataset.receiver!;
      this.render();
    });
    on('[data-gdesign]', element => {
      g.design = element.dataset.gdesign as StartDesign;
      this.render();
    });
    root.querySelectorAll<HTMLElement>('[data-gdesign]').forEach(element =>
      element.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        g.design = element.dataset.gdesign as StartDesign;
        this.render();
      }),
    );
    on('[data-gitem]', element => {
      g.index = Number(element.dataset.gitem);
      const item = this.guideOrder()[g.index];
      this.guideBringing = false;
      if (item) {
        g.skipped = g.skipped.filter(id => id !== item.id);
        this.guideLearn(item.name);
      }
      this.render();
    });
    on('[data-guide=skip]', () => {
      const item = this.guideOrder()[g.index];
      if (item && !g.skipped.includes(item.id)) g.skipped.push(item.id);
      this.guideAdvance();
      this.render();
    });
    on('[data-guide=next]', () => {
      const steps = this.guideSteps();
      this.guideGo(steps[Math.min(steps.length - 1, steps.indexOf(g.step) + 1)]);
    });
    on('[data-guide=back]', () => {
      const steps = this.guideSteps();
      this.guideGo(steps[Math.max(0, steps.indexOf(g.step) - 1)]);
    });
    on('[data-guide=finish]', () => void this.guideFinish());
    on('[data-guide=bring]', () => void this.guideBring());
    root.querySelectorAll<HTMLButtonElement>('[data-gtab]').forEach(tab =>
      tab.addEventListener('click', () => {
        const bring = tab.dataset.gtab === 'bring';
        if (bring === this.guideBringing) return;
        this.guideBringing = bring;
        // The receiver listens only while learning with the remote.
        if (bring) this.guideStopLearning();
        else {
          this.guide.index = -1;
          this.guideAdvance();
        }
        this.render();
      }),
    );
    on('[data-guide=libraries]', () => {
      this.guideStopLearning();
      this.libraryFromGuide = true;
      this.show('catalog');
    });
    root.querySelector<HTMLInputElement>('input[name=guide-name]')?.addEventListener('input', event => {
      g.name = (event.target as HTMLInputElement).value;
    });
  }

  private bindEditSections(remote: RfRemote): void {
    const root = this.root;
    root
      .querySelector<HTMLInputElement>('input[name=remote-name]')
      ?.addEventListener('change', event => void this.saveAbout({ name: (event.target as HTMLInputElement).value }));
    root
      .querySelector<HTMLInputElement>('input[name=remote-description]')
      ?.addEventListener(
        'change',
        event => void this.saveAbout({ description: (event.target as HTMLInputElement).value || null }),
      );
    root.querySelectorAll<HTMLElement>('.btn-row').forEach(row => {
      const save = () =>
        void this.run(async () => {
          const button = remote.buttons.find(item => item.id === row.dataset.button);
          const name = rfEditedText(
            row.querySelector<HTMLInputElement>('[name=button-name]')!.value.trim(),
            button?.name,
          );
          const glyph = row.querySelector<HTMLInputElement>('[name=button-icon]')?.value || null;
          if (!name) return;
          await rf.saveButton(this._hass!, remote.id, { name, icon: glyph }, { buttonId: row.dataset.button });
          await this.reload();
          this.say(t('Cambios guardados.'));
        });
      row.querySelector('[name=button-name]')?.addEventListener('change', save);
      row.querySelector('[name=button-icon]')?.addEventListener('change', save);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-press]').forEach(button =>
      button.addEventListener(
        'click',
        () =>
          void this.run(async () => {
            await rf.press(this._hass!, remote.id, button.dataset.press!);
            // Same words as the drawn remote: which button went out, never that it arrived.
            const sent = remote.buttons.find(item => item.id === button.dataset.press);
            this.say(t('Enviado: {name}', { name: rfText(sent?.name, t('Botón')) }));
          }),
      ),
    );
    root
      .querySelectorAll<HTMLButtonElement>('[data-delete-button]')
      .forEach(button => button.addEventListener('click', () => void this.deleteButton(button.dataset.deleteButton!)));
    root.querySelectorAll<HTMLElement>('.part').forEach(element => {
      element
        .querySelectorAll('select, input')
        .forEach(field => field.addEventListener('change', () => void this.saveParts()));
    });
    root
      .querySelectorAll<HTMLButtonElement>('[data-add-part]')
      .forEach(button => button.addEventListener('click', () => void this.addPart(button.dataset.addPart as PartKind)));
    root
      .querySelectorAll<HTMLButtonElement>('[data-remove-part]')
      .forEach(button => button.addEventListener('click', () => void this.removePart(button.dataset.removePart!)));
    root.querySelector<HTMLFormElement>('form.settings')?.addEventListener('submit', event => {
      event.preventDefault();
      void this.saveSettings(new FormData(event.target as HTMLFormElement));
    });
  }

  private show(view: View): void {
    if (view !== 'learn' && view !== 'remote') this.closeLearn(false);
    if (view !== 'devices') this.devices.stop();
    if (view !== 'ir') this.infrared.stopCapture();
    this.resourceDesign = false;
    this.view = view;
    this.editing = false;
    this.say('');
    this.render();
    if ((view === 'absolute' || view === 'catalog') && this._hass) this.resources.open(view, this._hass);
  }

  /** Opens one remote's page, for example from a symbol that uses it (#73). */
  openRemote(remoteId: string, design = false, focus = ''): void {
    this.open(remoteId);
    // 0.14 · N: «Edit» in a symbol's Control opens the remote straight in its editor (at one piece's button).
    if (!design) return;
    this.focusRef = focus;
    void this.command('edit');
  }
  private open(remoteId: string): void {
    if (this.selected !== remoteId) this.closeLearn(false);
    this.selected = remoteId;
    this.draft = null;
    this.show('remote');
  }

  private async run(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.report(error);
    }
    this.render();
  }

  /** 0.14 · ✕ in the middle of the guide, with buttons already learned, asks as the plan says: keep
   * going, discard what was learned (the half-made control is removed), or keep it as a control. */
  private async leaveGuide(): Promise<boolean> {
    if (this.view !== 'new' || this.guide.step <= 2) return true;
    const remote = this.guideRemote();
    if (!remote?.buttons.length || !this._hass) return true;
    const choice = await choiceDialog(this.root, {
      title: t('¿Salir de la guía?'),
      message: t('Ya hay {count} botones aprendidos para este control.', { count: remote.buttons.length }),
      choices: [
        ['stay', t('Seguir')],
        ['discard', t('Descartar'), 'danger'],
        ['save', t('Guardar lo aprendido'), 'primary'],
      ],
    });
    if (choice === 'save') {
      await this.guideFinish();
      this.editing = false;
      return true;
    }
    if (choice !== 'discard') return false;
    const hass = this._hass;
    this.guideStopLearning();
    await this.run(async () => {
      if (this.newSource === 'ir') {
        await irApi.editRemote(hass, remote.id, null);
        this.irRemotes = await irApi.library(hass);
      } else {
        await rf.deleteRemote(hass, remote.id);
        await this.reload();
      }
    });
    this.selected = null;
    this.draft = null;
    this.guide = { step: 1, kind: 'ac', design: 'modern', index: 0, skipped: [], name: '', irRemote: '' };
    this.view = 'list';
    return true;
  }
  /** ✕ goes back to the plan; ← one level up. */
  private leave(to: 'plan' | 'settings' = 'plan'): void {
    // A guide left before learning anything is dropped: Controls opens on the list again.
    if (this.view === 'new' && this.guide.step <= 2) this.view = 'list';
    this.libraryFromGuide = false;
    this.learn.stop();
    this.infrared.stopCapture();
    this.fromSettings = false;
    this.dispatchEvent(
      new CustomEvent('homemanager-shell-command', { detail: { command: to }, bubbles: true, composed: true }),
    );
  }
  /** Opened from the ⚙ menu: the list has ← back to it (0.13 notebook). */
  set fromSettings(value: boolean) {
    if (this._fromSettings === value) return;
    this._fromSettings = value;
    if (this.view === 'list') this.render();
  }
  get fromSettings(): boolean {
    return this._fromSettings;
  }
  private _fromSettings = false;

  private async command(name: string): Promise<void> {
    const hass = this._hass;
    if (!hass) return;
    // 0.14: the editor keeps a draft; leaving it with changes asks first.
    if (
      this.view === 'remote' &&
      this.editing &&
      ['close', 'back', 'edit'].includes(name) &&
      !(await this.designer.confirmLeave())
    )
      return;
    if (name === 'close') {
      if (!(await this.leaveGuide())) return;
      return this.leave();
    }
    if (name === 'back' && this.view === 'list') return this.leave('settings');
    if (name === 'back' && this.view === 'new' && this.guideSteps().indexOf(this.guide.step) > 0) {
      const steps = this.guideSteps();
      return this.guideGo(steps[steps.indexOf(this.guide.step) - 1]);
    }
    if (name === 'back' && this.view === 'catalog' && this.libraryFromGuide) {
      this.libraryFromGuide = false;
      this.view = 'new';
      return this.guideGo(3);
    }
    if (name === 'back') {
      if (this.view === 'remote' && this.editing) return void this.command('edit');
      if (this.view === 'learn' && this.remote()) {
        // Back keeps the capture and the typed name: Learn picks up where it was.
        this.learn.stop();
        this.learning = false;
        this.learnSuspended = true;
        this.view = 'remote';
        this.editing = this.learnFromEdit;
        this.learnFromEdit = false;
        this.say('');
        return this.render();
      }
      if ((this.view === 'entities' || this.view === 'settings' || this.view === 'test') && this.remote())
        return this.show('remote');
      return void this.command('list');
    }
    await this.run(async () => {
      switch (name) {
        case 'new':
          this.newRemote = { name: '', icon: 'mdi:air-conditioner', description: null };
          this.newSource = this.irReceivers.length ? 'ir' : 'rf';
          this.newReceiver = '';
          this.guide = { step: 1, kind: 'ac', design: 'modern', index: 0, skipped: [], name: '', irRemote: '' };
          this.guideBringing = false;
          this.selected = null;
          this.draft = null;
          this.show('new');
          break;
        case 'duplicate-remote': {
          const remote = this.remote();
          if (!remote || !this._hass) break;
          const name = rfText(remote.name);
          const choice = await choiceDialog(this.root, {
            title: t('¿Duplicar «{name}»?', { name }),
            message: t(
              'Se crea «{name} (copia)», igual: los mismos botones en el mismo lugar, con su aspecto y sus señales.',
              { name },
            ),
            choices: [
              ['cancel', t('Cancelar')],
              ['duplicate', t('Duplicar'), 'primary'],
            ],
          });
          if (choice !== 'duplicate') break;
          const copy = await rf.duplicateRemote(
            this._hass,
            remote.id,
            t('{name} (copia)', { name: rfText(remote.name) }),
            remote.transmitter,
          );
          this.remotes = [...this.remotes, copy];
          this.open(copy.id);
          break;
        }
        case 'timers':
          // The timers live in each full-state air: the first one opens on its «Timers» tab.
          this.show('absolute');
          this.resources.openTimers();
          break;
        case 'general-style':
          this.libraryFromGuide = false;
          this.learn.stop();
          this.infrared.stopCapture();
          this.fromSettings = false;
          this.dispatchEvent(
            new CustomEvent('homemanager-shell-command', {
              detail: { command: 'settings', section: 'appearance-section' },
              bubbles: true,
              composed: true,
            }),
          );
          break;
        case 'list':
          this.wizard = false;
          this.closeLearn(false);
          this.draft = null;
          this.selected = null;
          await this.reload();
          this.show('list');
          break;
        case 'create': {
          const name = this.newRemote.name.trim() || this.newName();
          if (this.newSource === 'ir') {
            this.irTitle = `${t('Aprender')} · ${name}`;
            this.show('ir');
            this.infrared.startNew(name, this.irReceiver());
            break;
          }
          this.draft = {
            name,
            icon: this.newRemote.icon,
            description: this.newRemote.description?.trim() || null,
          };
          this.selected = null;
          this.wizard = true;
          this.startLearn();
          break;
        }
        case 'learn':
          this.learnFromEdit = this.view === 'remote' && this.editing;
          this.editing = false;
          this.startLearn();
          break;
        case 'test':
          this.trials = new Map();
          this.show('test');
          break;
        case 'finish':
          this.wizard = false;
          this.show('remote');
          break;
        case 'edit':
          if (this.view === 'test') {
            this.wizard = false;
            this.view = 'remote';
          }
          this.editing = !this.editing;
          if (this.editing) this.closeLearn(false);
          this.say('');
          break;
        case 'delete-remote': {
          const remote = this.remote()!;
          const ok = await confirmDialog(this.root, {
            title: t('¿Eliminar «{name}»?', { name: rfText(remote.name) }),
            message: t('Se borran sus botones y sus entidades de Home Assistant. El equipo físico no cambia.'),
            confirm: t('Eliminar'),
          });
          if (!ok) break;
          await rf.deleteRemote(hass, remote.id);
          this.selected = null;
          await this.reload();
          this.show('list');
          this.say(t('Control eliminado.'));
          break;
        }
      }
    });
  }

  // Learning ------------------------------------------------------------

  /** Learning is a page of the panel (0.13). A saved remote waits for the person to
   * name the button they will press (guided); a new one starts listening at once. */
  private startLearn(name = ''): void {
    const learn = this.learn;
    learn.inGuide = false;
    this.view = 'learn';
    this.say('');
    if (this.learnSuspended && this.learnOwner === this.selected) {
      this.learnSuspended = false;
      this.learning = true;
      learn.resume();
      return;
    }
    learn.hass = this._hass;
    this.learnOwner = this.selected;
    learn.inline = true;
    learn.transmitters = this.transmitters;
    learn.remote = this.remote() ?? null;
    learn.draft = learn.remote ? null : this.draft;
    this.learning = true;
    if (learn.remote) learn.prepare(this.receiver(), name);
    else learn.start(this.receiver());
  }

  private closeLearn(render = true): void {
    if (!this.learning && !this.learnSuspended) return;
    this.learnSuspended = false;
    this.learn.stop();
    this.learning = false;
    if (this.draft && !this.remote()) {
      // Nothing was learned: the draft is not kept.
      this.draft = null;
      this.view = 'list';
      this.say(t('No se guardó: el control necesita al menos un botón.'));
    } else if (this.view === 'learn') {
      this.view = this.remote() ? (this.wizard ? 'test' : 'remote') : 'list';
      // back where Learn was opened: Edit, when it came from there
      if (this.view === 'remote' && this.learnFromEdit) this.editing = true;
      this.trials = new Map();
    }
    this.learnFromEdit = false;
    if (render) this.render();
  }

  private async learned(remoteId: string): Promise<void> {
    await this.run(async () => {
      await this.reload();
      this.selected = remoteId;
      this.draft = null;
      this.learn.remote = this.remote() ?? null;
      this.say('');
    });
    if (this.view === 'new') await this.guideSaved();
  }

  // Saving --------------------------------------------------------------

  private async saveAbout(change: Partial<RfAbout>): Promise<void> {
    const remote = this.remote();
    if (!remote) return;
    await this.run(async () => {
      const name = (change.name ?? remote.name).trim();
      if (!name) return;
      await rf.saveRemote(
        this._hass!,
        {
          name,
          icon: change.icon ?? remote.icon,
          description: 'description' in change ? change.description : remote.description,
        },
        remote.id,
      );
      await this.reload();
      this.say(t('Cambios guardados.'));
    });
  }

  private async saveSettings(data: FormData): Promise<void> {
    const remote = this.remote()!;
    await this.run(async () => {
      await rf.saveRemote(
        this._hass!,
        {
          name: remote.name,
          transmitter: String(data.get('transmitter')),
          pulse_us: Number(data.get('pulse_us')),
          repeats: Number(data.get('repeats')),
          wait_us: Number(data.get('wait_us')),
        },
        remote.id,
      );
      await this.reload();
      this.say(t('Ajustes guardados. Probá un botón.'));
    });
  }

  private async deleteButton(buttonId: string): Promise<void> {
    const remote = this.remote()!;
    const button = remote.buttons.find(item => item.id === buttonId);
    const ok = await confirmDialog(this.root, {
      title: t('¿Eliminar «{name}»?', { name: rfText(button?.name, t('Botón')) }),
      message: t('Se olvida el código. Si lo necesitás, lo podés aprender de nuevo.'),
      confirm: t('Eliminar'),
    });
    if (!ok) return;
    await this.run(async () => {
      await rf.deleteButton(this._hass!, remote.id, buttonId);
      await this.reload();
      this.say(t('Botón eliminado.'));
    });
  }

  /** Reads the parts as they are on screen, with optional changes. */
  private partsOnScreen(): (Omit<RfPart, 'id'> & { id?: string })[] {
    return [...this.root.querySelectorAll<HTMLElement>('.part')].map(element => {
      const roles: Record<string, string> = {};
      element.querySelectorAll<HTMLSelectElement>('[data-role]').forEach(select => {
        if (select.value) roles[select.dataset.role!] = select.value;
      });
      const speeds = element.querySelector<HTMLSelectElement>('[name=part-speeds]')?.value;
      return {
        id: element.dataset.part!,
        name:
          rfEditedText(
            element.querySelector<HTMLInputElement>('[name=part-name]')!.value.trim(),
            this.remote()?.parts.find(part => part.id === element.dataset.part)?.name,
          ) || kindLabel(element.dataset.kind as PartKind),
        kind: element.dataset.kind as PartKind,
        speeds: speeds ? Number(speeds) : null,
        roles,
      };
    });
  }

  private async saveParts(parts = this.partsOnScreen()): Promise<void> {
    const remote = this.remote();
    if (!remote) return;
    await this.run(async () => {
      await rf.saveParts(this._hass!, remote.id, parts);
      await this.reload();
      this.say(t('Cambios guardados.'));
    });
  }

  private async addPart(kind: PartKind): Promise<void> {
    await this.saveParts([...this.partsOnScreen(), { name: kindLabel(kind), kind, speeds: null, roles: {} }]);
  }

  private async removePart(partId: string): Promise<void> {
    const parts = this.partsOnScreen();
    const part = parts.find(item => item.id === partId);
    const ok = await confirmDialog(this.root, {
      title: t('¿Quitar «{name}» de Home Assistant?', { name: rfText(part?.name, t('Dispositivo')) }),
      message: t('Se borra esa entidad. Los botones no se borran.'),
      confirm: t('Quitar'),
    });
    if (ok) await this.saveParts(parts.filter(item => item.id !== partId));
  }
}

if (!customElements.get('homemanager-rf')) customElements.define('homemanager-rf', HomeManagerRf);

/** C1 (mockup v18): a learned remote's page. */
const remotePageStyles = `
.rtitle{display:flex;flex-direction:column;min-width:0;flex:1}.rtitle b{font-size:17px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rtitle small{font-size:12px;color:var(--hm-muted)}
.rchips{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px}
.acts19{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:2px 0 4px}
.act19{min-height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:6px 4px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);font:inherit;font-size:12px;color:var(--hm-ink);cursor:pointer;text-align:center;line-height:1.15}.act19 hm-icon{--mdc-icon-size:19px}.act19:hover{border-color:var(--hm-brand)}.act19.pri{background:var(--hm-brand);border-color:var(--hm-brand);color:var(--hm-on-accent)}
.rmore{display:flex;justify-content:flex-end;gap:2px;margin:-2px 0 0}
.rchip{display:inline-flex;align-items:center;gap:6px;height:32px;min-height:32px;padding:0 12px;border:1px solid var(--hm-line);border-radius:999px;background:var(--hm-surface);color:var(--hm-ink);font:inherit;font-size:13px;cursor:pointer}.rchip hm-icon{--mdc-icon-size:15px}.rchip:hover{border-color:var(--hm-brand)}
.learnbox{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 0 10px}
.lring{width:84px;height:84px;min-height:84px;border-radius:50%;border:0;background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-brand);display:grid;place-items:center;padding:0;cursor:pointer}.lring hm-icon{--mdc-icon-size:30px}.lring:hover:not(:disabled){background:color-mix(in srgb,var(--hm-brand) 24%,var(--hm-surface))}
.learnbox b{font-weight:500}
.lwith{display:grid;grid-template-columns:20px minmax(0,1fr) minmax(0,1.3fr);align-items:center;gap:8px;min-height:44px;font-size:13.5px}.lwith hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}.lwith select{min-height:36px;height:36px;padding:0 8px;line-height:normal}
.lbtns .li.btn-row{display:grid!important;grid-template-columns:20px minmax(0,1fr) auto!important;gap:10px;align-items:center;text-align:left}.bnames .li.btn-row{grid-template-columns:auto minmax(0,1fr)!important;padding:6px 10px}.bnames input{min-height:38px}.lbtns .acts{display:flex!important;gap:0;opacity:1!important;visibility:visible!important}.lbtns .acts .ib{width:32px;height:32px;min-height:32px;opacity:1!important}.lbtns .btn-row>hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}
.lbtns .li .t{display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:1px;min-width:0;text-align:left}.lbtns .t b{font-weight:400;font-size:14px}.lbtns .t span{font-size:12px;color:var(--hm-muted)}
.dangerbtn{display:inline-flex;align-items:center;gap:6px;height:36px;min-height:36px;padding:0 12px;border:1px solid color-mix(in srgb,var(--hm-alert) 40%,var(--hm-line));border-radius:10px;background:var(--hm-surface);color:var(--hm-alert);font:inherit;font-size:13px}
`;
