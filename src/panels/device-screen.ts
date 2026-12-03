import { automaticBlocks, configuredNow, panelBlocks, type NowBlock } from '../model/now-panel.js';
import { historySeries } from '../integration/history.js';
import { designRemote, renderDesignPiece } from '../ui/control-design-adapter.js';
import { irRemoteSource, rfRemoteSource } from '../card/commands.js';
import type { HomeManagerRfRemote } from '../rf/remote-view.js';
import '../rf/remote-view.js';
import {
  alertRow,
  bigReading,
  climateTiles,
  deviceExtras,
  deviceHead,
  deviceTabs,
  nowCardStyles,
  nowHead,
  nowRow,
  shortcutButtons,
  sparkPath,
} from '../ui/now-cards.js';
import { kindScreen, kindScreenStyles } from '../ui/kind-screens.js';
import { haFullControl, hasHaFullControl, type HomeManagerHaControl } from '../ui/ha-full-control.js';
import { entityControls } from '../model/control-capabilities.js';
import { lookKind } from '../model/symbol-look.js';
import { getLanguage, t } from '../i18n/index.js';
import { deviceScreen, type DeviceScreen } from '../model/device-screen.js';
import { alertText, alertComponentStyles } from '../ui/alert-components.js';
import { nowSections } from '../model/now.js';
import { commandFor, type Command } from '../model/control-capabilities.js';
import { personName } from '../model/names.js';
import { controlsOf } from '../card/device-controls.js';
import type { HomeManagerCard } from '../card/home-manager-card.js';
import { reasonText } from './native-panel.js';
import { haCommand, haPieces, haReadings, isHaKey } from '../ui/ha-remote.js';
import { withHaButtons } from '../card/attached.js';
import { automationEntity, runAutomation } from '../integration/automations.js';
import { useComponents, uiGroup, uiRow, uiFold, uiNotice, uiEmpty, uiEscape as e, uiIcon } from '../ui/components.js';
import { uiValues, uiChannels, uiEntityControl, deviceComponentStyles } from '../ui/device-components.js';
import { ControlView, controlViewStyles } from '../ui/control-view.js';
import { blocksOf, boardFacts, offRow, openPanel23, panelOfSym, type Board23El, type Facts } from '../maqueta/panels.js';
import { LiveAutos } from '../maqueta/live-autos.js';
import type { BoardCtx } from '../maqueta/panel-ctl.js';

/** Renderer for §8 and Ahora. All decisions come from model/, every visual piece from ui/. */
export class DeviceScreenView extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private card?: HomeManagerCard;
  private deviceId: string | null = null;
  private screen?: DeviceScreen;
  private returnFocus?: HTMLElement;
  private html = '';
  private cameraBefore?: { x: number; y: number; scale: number };
  private busy = false;
  private dragY: number | null = null;
  constructor() {
    super();
    useComponents(this.root);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(deviceComponentStyles + controlViewStyles + alertComponentStyles + nowCardStyles + kindScreenStyles);
    this.root.adoptedStyleSheets = [...this.root.adoptedStyleSheets, sheet];
    this.root.addEventListener('click', event => void this.onClick(event));
    this.root.addEventListener('focusout', () =>
      queueMicrotask(() => {
        if (this.card) this.update(this.card);
      }),
    );
    this.root.addEventListener('change', event => {
      if ((event.target as HTMLElement).matches('input[type=range][data-control]'))
        void this.control(event.target as HTMLInputElement);
    });
    this.root.addEventListener('submit', event => {
      event.preventDefault();
      void this.control(event.target as HTMLFormElement);
    });
    this.root.addEventListener('keydown', event => {
      if ((event as KeyboardEvent).key === 'Escape' && this.dataset.expanded === 'true') {
        event.preventDefault();
        event.stopPropagation();
        this.close();
      }
    });
    this.root.addEventListener('pointerdown', event => {
      if ((event.target as HTMLElement).closest('.insights-handle')) {
        this.dragY = (event as PointerEvent).clientY;
        (event.target as HTMLElement).setPointerCapture((event as PointerEvent).pointerId);
      }
    });
    this.root.addEventListener('pointerup', event => {
      if (this.dragY !== null && Math.abs((event as PointerEvent).clientY - this.dragY) > 35) {
        this.expanded((event as PointerEvent).clientY < this.dragY);
        this.dragY = null;
        // Ignore the synthetic click belonging to this completed swipe.
        this.root.addEventListener(
          'click',
          event => {
            event.preventDefault();
            event.stopImmediatePropagation();
          },
          { once: true, capture: true },
        );
      } else this.dragY = null;
    });
    this.root.addEventListener('pointercancel', () => {
      this.dragY = null;
    });
  }
  update(card: HomeManagerCard): void {
    this.card = card;
    if (typeof card._hass?.themes?.darkMode === 'boolean')
      this.dataset.theme = card._hass.themes.darkMode ? 'dark' : 'light';
    if (!card.draft) return;
    if (card.editing) {
      this.deviceId = null;
      this.dataset.expanded = 'false';
      return;
    }
    const device = card.draft.catalog.devices.find(item => item.id === this.deviceId);
    if (!device) this.deviceId = null;
    this.dataset.device = String(!!device);
    this.screen = device
      ? deviceScreen(
          device,
          card._hass,
          card.draft.rooms,
          Date.now(),
          card.activity.entries,
          card.draft.panels,
          card.feed.alertContext,
          card.draft.baseRules,
        )
      : undefined;
    const title = this.screen?.name ?? t('Ahora');
    const admin = card._hass?.user?.is_admin === true;
    const full = device ? this.hasFullControl(device) : false;
    if (!full) this.tab = 'screen';
    const room = card.draft.rooms.find(item => item.id === card.currentRoom)?.label ?? t('Casa entera');
    const head = this.screen
      ? deviceHead(this.screen.id, this.screen.name, this.screen.room, this.screen.icon, admin)
      : nowHead(room, admin);
    const body =
      this.screen && this.tab === 'control'
        ? `<div class="panel-body"><div class="full-control" data-device="${e(this.screen.id)}"></div></div>`
        : `<div class="panel-body">${this.screen ? this.deviceContent(this.screen) : this.nowContent()}</div>`;
    const expanded = this.dataset.expanded === 'true';
    const html = `<button class="insights-handle" type="button" data-action="expand" aria-label="${e(t('Mostrar Ahora'))}" aria-expanded="${expanded}"><span></span><b class="ht">${e(title)}</b>${uiIcon(expanded ? 'mdi:chevron-down' : 'mdi:chevron-up')}</button><section class="insights-surface" aria-label="${e(title)}">${head}${this.screen && full ? deviceTabs(this.tab) : ''}<div class="insights-scroll">${body}</div><div class="insights-feedback" role="status" aria-live="polite"></div></section>`;
    const editingInput = (this.root.activeElement as HTMLElement | null)?.matches('input,select,textarea');
    if (html !== this.html && !editingInput) {
      const open = [...this.root.querySelectorAll<HTMLDetailsElement>('details[open]')].map(
        node => node.querySelector('summary')?.textContent,
      );
      const scroll = this.root.querySelector('.insights-scroll')?.scrollTop ?? 0;
      const active = this.root.activeElement as HTMLElement | null;
      const focus = active?.dataset.control
        ? `[data-control="${CSS.escape(active.dataset.control)}"]${active.dataset.value ? `[data-value="${CSS.escape(active.dataset.value)}"]` : ''}`
        : null;
      this.root.innerHTML = html;
      this.installNowViews();
      this.placeBoard();
      this.html = html;
      if (device && this.tab === 'control') this.mountFullControl(device);
      this.drawSparks();
      for (const fold of this.root.querySelectorAll<HTMLDetailsElement>('details'))
        if (open.includes(fold.querySelector('summary')?.textContent)) fold.open = true;
      this.root.querySelector('.insights-scroll')!.scrollTop = scroll;
      if (device) {
        const host = this.root.querySelector('.device-custom');
        if (host)
          for (const control of controlsOf(device).filter(
            control =>
              !control.steps.length ||
              control.steps.some(
                step => card.adapter?.getActionAvailability(step.actionId)?.reason !== 'entity_missing',
              ),
          ))
            host.append(new ControlView(control, card.controlHost(device), false).element);
      }
      if (focus) this.root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    }
    this.nowViews.forEach(view => view.refresh());
    this.drawBoard();
    // The Home Assistant device's full control follows its state live.
    if (this.haView?.isConnected && this.screen && device?.bindings.entityId)
      this.haView.html = haFullControl(lookKind(device, card._hass), this.screen.controls, card._hass?.states[device.bindings.entityId], {
        power: [...this.screen.values, ...this.screen.readings].find(item => item.deviceClass === 'power')?.value,
      });
    // The Control tab follows Home Assistant live, like the old panel did.
    this.fullViews.forEach(view => view.refresh());
    this.root
      .querySelectorAll<HomeManagerRfRemote>('.full-control homemanager-rf-remote')
      .forEach(view => view.updateIndicators());
    this.updateAge();
    this.refreshAvailability();
  }
  /** 0.15: which tab of a device's screen is open; holding a symbol opens Control (P10). */
  private tab: 'screen' | 'control' = 'screen';
  openDevice(id: string, trigger: HTMLElement, tab: 'screen' | 'control' = 'screen'): void {
    if (this.tab !== tab || this.deviceId !== id) this.html = '';
    this.tab = tab;
    if (this.deviceId !== id)
      this.root.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(fold => {
        fold.open = false;
      });
    this.returnFocus = trigger;
    if (!this.deviceId && (this.card?.getBoundingClientRect().width ?? innerWidth) <= 650 && this.card)
      this.cameraBefore = { ...this.card.camera };
    this.deviceId = id;
    if (this.card) {
      this.card.selected = id;
      this.card.renderMarkers();
    }
    this.expanded(true);
    this.root.querySelector('.insights-scroll')!.scrollTop = 0;
    if ((this.card?.getBoundingClientRect().width ?? innerWidth) <= 650 && this.card) {
      const device = this.card.draft?.catalog.devices.find(item => item.id === id);
      const visible = this.getBoundingClientRect().top - this.card.viewport.getBoundingClientRect().top;
      if (device && visible > 44) {
        const point = this.card.screen(device.position);
        this.card.moveCamera({ ...this.card.camera, y: this.card.camera.y + visible / 2 - point.y }, false);
      }
    }
    this.root.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }
  /** P13: the alert pill shows Now over the whole home, at its alerts. */
  showNow(alerts = false): void {
    this.deviceId = null;
    this.live.refresh();
    if (this.card) {
      this.card.selected = null;
      const map = this.card.root.querySelector<HTMLButtonElement>('.mapbtn');
      if (map) map.disabled = true;
      this.card.renderMarkers();
    }
    this.expanded(true);
    if (alerts)
      requestAnimationFrame(() =>
        this.root.querySelector<HTMLElement>('.ncard[data-block$=alerts], .ncard')?.scrollIntoView({ block: 'start' }),
      );
  }
  /** The device's full control, as designed: its own design, its RF or IR remote, or its controls. */
  hasFullControl(device: import('../card/types.js').Device): boolean {
    const card = this.card;
    if (!card) return false;
    const entity = device.bindings.entityId ? card._hass?.states[device.bindings.entityId] : undefined;
    return !!(
      device.bindings.layout?.length ||
      card.remoteOf(device) ||
      device.bindings.irRemoteId ||
      typeof entity?.attributes?.homemanager_ir_remote === 'string' ||
      controlsOf(device).length ||
      // 0.15 (mockup v18): a Home Assistant device gets its own full control.
      (!!device.bindings.entityId &&
        hasHaFullControl(lookKind(device, card._hass), entityControls(device.bindings.entityId, entity as never)))
    );
  }
  private fullViews: ControlView[] = [];
  private haView?: HomeManagerHaControl;
  private mountFullControl(device: import('../card/types.js').Device): void {
    const card = this.card;
    const host = this.root.querySelector<HTMLElement>('.full-control');
    if (!card || !host) return;
    const controls = controlsOf(device);
    const source = card.controlHost(device);
    const say = (message: string | null) => this.feedback(message ?? t('Enviado'));
    const wrapped = {
      ...source,
      run: async (control: Parameters<typeof source.run>[0], index: number) => {
        const message = await source.run(control, index);
        say(message);
        return message;
      },
      sendValue: async (...args: Parameters<typeof source.sendValue>) => {
        const message = await source.sendValue(...args);
        say(message);
        return message;
      },
    };
    this.fullViews = [];
    if (device.bindings.layout?.length) {
      const view = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
      view.estimated = false;
      const entityId = device.bindings.entityId;
      view.readValues = () => {
        const states = source.hass()?.states ?? {};
        const ha = entityId ? haPieces(entityId, states[entityId]) : null;
        return ha ? Object.assign(Object.create(states), haReadings(ha.controls)) : states;
      };
      view.history = (entity, period, attribute) => historySeries(source.hass(), entity, period, attribute);
      view.renderContent = piece => renderDesignPiece(piece, controls, wrapped, this.fullViews);
      view.onPress = async actionId => {
        if (entityId && isHaKey(actionId)) {
          const result = await card.sendEntityCommand(device.id, haCommand(actionId, entityId, card._hass?.states[entityId]));
          say(result.ok ? null : reasonText(result.reason));
          if (!result.ok) throw new Error(reasonText(result.reason));
          return;
        }
        const message = await wrapped.run(
          { id: `design-${actionId}`, type: 'button', label: t('Control'), steps: [{ actionId }] },
          0,
        );
        if (message) throw new Error(message);
      };
      view.remote = withHaButtons(card, device, designRemote(device, source.configuration, controls));
      host.append(view);
      return;
    }
    const remotes = [rfRemoteSource.call(card, device), irRemoteSource.call(card, device)];
    // 0.15 (mockup v18): a Home Assistant device with no remote gets its full control.
    if (!remotes.some(Boolean) && device.bindings.entityId && this.screen) {
      const kind = lookKind(device, card._hass);
      if (hasHaFullControl(kind, this.screen.controls)) {
        const view = document.createElement('homemanager-ha-control') as HomeManagerHaControl;
        view.onControl = (control, value) =>
          void this.control({ dataset: { control, value } } as unknown as HTMLElement);
        view.html = haFullControl(kind, this.screen.controls, card._hass?.states[device.bindings.entityId], {
          power: [...this.screen.values, ...this.screen.readings].find(item => item.deviceClass === 'power')?.value,
        });
        host.append(view);
        this.haView = view;
        return;
      }
    }
    remotes.forEach((remote, index) => {
      if (!remote) return;
      void remote
        .load()
        .then(drawable => {
          if (!drawable || !host.isConnected) return;
          const view = document.createElement('homemanager-rf-remote') as HomeManagerRfRemote;
          view.onPress = async buttonId => {
            try {
              await remote.press(buttonId);
              this.feedback(t('Enviado'));
            } catch (error) {
              this.feedback(error instanceof Error ? error.message : t('No se pudo enviar'));
              throw error;
            }
          };
          if (index === 1) view.estimated = false;
          view.readValues = () => card._hass?.states ?? {};
          view.history = (entity, period, attribute) => historySeries(card._hass, entity, period, attribute);
          view.remote = drawable;
          host.append(view);
        })
        .catch(() => undefined);
    });
    if (!remotes.some(Boolean))
      for (const control of controls) {
        const view = new ControlView(control, wrapped, false);
        this.fullViews.push(view);
        host.append(view.element);
      }
  }
  /** The last 24 hours under a big number, once the recorder answers. */
  private drawSparks(): void {
    const hass = this.card?._hass;
    for (const svg of this.root.querySelectorAll<SVGSVGElement>('svg.nspark[data-entity]')) {
      const period = (['1h', '24h', '7d', '30d'] as const).find(item => item === svg.dataset.period) ?? '24h';
      void historySeries(hass, svg.dataset.entity!, period, svg.dataset.attribute)
        .then(series => {
          const values = series.samples.map(sample => sample.value).filter((v): v is number => v !== null);
          if (!svg.isConnected) return;
          svg.innerHTML = sparkPath(values);
          if (svg.hasAttribute('data-energy-chart')) this.energyHigh(series, svg.dataset.entity!);
          if (svg.hasAttribute('data-ontime')) this.onTime(series);
        })
        .catch(() => (svg.hasAttribute('data-energy-chart') ? (svg.innerHTML = '') : svg.remove()));
    }
  }
  /** 0.15 (mockup v18): how long it was on today (a TV), from its chart of on and off. */
  private onTime(series: { samples: { at: number; value: number | null }[]; from: number; to: number }): void {
    const out = this.root.querySelector('[data-ontime]:not(svg)');
    if (!out || !series.samples.length) return;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const slot = (series.to - series.from) / series.samples.length;
    const minutes = Math.round(
      series.samples
        .filter(sample => sample.at >= midnight.getTime() && sample.value !== null)
        .reduce((sum, sample) => sum + (sample.value ?? 0) * slot, 0) / 60000,
    );
    out.textContent = minutes >= 60 ? t('{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 }) : t('{m} min', { m: minutes });
  }
  /** 0.15 (mockup v18): the energy screen's peak and highest moment, from what the chart shows. */
  private energyHigh(series: { samples: { at: number; value: number | null }[] }, entityId: string): void {
    let best: { at: number; value: number } | null = null;
    for (const sample of series.samples)
      if (sample.value !== null && (!best || sample.value > best.value)) best = { at: sample.at, value: sample.value };
    const unit = String(this.card?._hass?.states[entityId]?.attributes?.unit_of_measurement ?? '');
    const number = (value: number, digits: number) =>
      new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: digits }).format(value);
    // Power as the plan says it («9,87 kW», «926 W»); anything else with its own unit.
    const watts = best && (unit === 'W' || unit === 'kW') ? (unit === 'kW' ? best.value * 1000 : best.value) : null;
    const said = !best
      ? '—'
      : watts !== null
        ? Math.abs(watts) >= 1000
          ? `${number(watts / 1000, 2)} kW`
          : `${number(Math.round(watts), 0)} W`
        : `${number(best.value, 1)} ${unit}`.trim();
    const high = this.root.querySelector('[data-energy-high]');
    if (high)
      high.textContent = best
        ? t('Máximo: {value} · {hour} h', { value: said, hour: new Date(best.at).getHours() })
        : '';
    const peak = this.root.querySelector('[data-energy-peak]');
    if (peak && this.root.querySelector('[data-energy-chip][aria-pressed=true]')?.getAttribute('data-energy-chip') === entityId)
      peak.textContent = said;
  }
  /** A chip or a period of the energy screen: the chart shows that channel, or that time. */
  private energyPick(target: HTMLElement): boolean {
    const svg = this.root.querySelector<SVGSVGElement>('svg[data-energy-chart]');
    if (!svg) return false;
    if (target.dataset.energyChip) {
      svg.dataset.entity = target.dataset.energyChip;
      for (const chip of this.root.querySelectorAll('[data-energy-chip]'))
        chip.setAttribute('aria-pressed', String(chip === target));
      const name = this.root.querySelector('[data-energy-name]');
      if (name) name.textContent = target === this.root.querySelector('[data-energy-chip]') ? t('Toda la casa') : (target.textContent ?? '');
    } else if (target.dataset.energyPeriod) {
      svg.dataset.period = target.dataset.energyPeriod;
      for (const button of this.root.querySelectorAll('[data-energy-period]'))
        button.setAttribute('aria-pressed', String(button === target));
    } else return false;
    svg.innerHTML = '';
    this.drawSparks();
    return true;
  }
  private expanded(value: boolean): void {
    if (!value) {
      this.deviceId = null;
      if (this.cameraBefore && this.card) {
        this.card.moveCamera(this.cameraBefore, false);
        this.cameraBefore = undefined;
      }
    }
    this.dataset.expanded = String(value);
    if (value) this.live.refresh();
    this.html = '';
    if (this.card) this.update(this.card);
  }
  private close(): void {
    const id = this.deviceId;
    this.deviceId = null;
    this.expanded(false);
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
    else
      (
        this.card?.root.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? '')}"] .primary`) ??
        this.root.querySelector<HTMLElement>(`[data-action=device][data-key="${CSS.escape(id ?? '')}"]`) ??
        this.root.querySelector<HTMLElement>('.insights-handle')
      )?.focus({ preventScroll: true });
  }
  private updateAge(): void {
    const age = this.root.querySelector('[data-age]');
    if (!age || !this.screen) return;
    const seconds = this.screen.age === null ? null : Math.floor(this.screen.age / 1000);
    age.textContent =
      seconds === null
        ? ` · ${t('Sin dato reciente')}`
        : seconds < 60
          ? ` · ${t('hace {n} s', { n: seconds })}`
          : seconds < 3600
            ? ` · ${t('hace {n} min', { n: Math.floor(seconds / 60) })}`
            : ` · ${t('hace {n} h', { n: Math.floor(seconds / 3600) })}`;
  }
  private deviceContent(screen: DeviceScreen): string {
    const health = t(
      screen.health === 'online'
        ? 'En línea'
        : screen.health === 'estimated'
          ? 'Estado estimado'
          : screen.health === 'unavailable'
            ? 'No disponible'
            : 'Sin dato',
    );
    void health;
    const device = this.card?.draft?.catalog.devices.find(item => item.id === screen.id);
    const linked =
      !!device &&
      (!!device.bindings.entityId ||
        !!device.bindings.primaryAction ||
        !!device.bindings.advancedPopupId ||
        !!this.card?.remoteOf(device) ||
        !!device.bindings.irRemoteId ||
        controlsOf(device).length > 0 ||
        !!device.bindings.layout?.length);
    // 0.15: an old action whose device is gone from Home Assistant is not offered.
    const gone = (id: string) => this.card?.adapter?.getActionAvailability(id)?.reason === 'entity_missing';
    // 0.15 (mockup v18): the screen of its kind (dial, lamp, window, TV, robot, big numbers).
    const entityId = device?.bindings.entityId ?? '';
    const special = device
      ? kindScreen(lookKind(device, this.card?._hass), screen, entityId ? this.card?._hass?.states[entityId] : undefined, entityId)
      : '';
    const live = screen.actions.filter(action => !gone(action.id));
    // 0.16 (mockup v23): a kind with a panel (purifier, fan, light, AC, curtain, plant) or a symbol
    // with its own shows its blocks; its notices stay above and its activity below.
    if (this.panelOf(screen.id))
      return (
        `<div class="device-content">` +
        (linked
          ? ''
          : uiNotice(t('Este símbolo todavía no está conectado a un dispositivo.'), 'warning') +
            (this.card?._hass?.user?.is_admin
              ? `<button type="button" class="k-btn" data-action="link" data-key="${e(screen.id)}">${uiIcon('mdi:link-variant')}${e(t('Vincular'))}</button>`
              : `<p class="nempty">${e(t('Pedile a quien administra que lo vincule.'))}</p>`)) +
        screen.issues
          .map(() => uiNotice(t('Revisá el vínculo: una lectura ya no está disponible en este dispositivo.'), 'alert'))
          .join('') +
        [
          ...screen.alerts,
          ...(this.card?.feed.ruleResults
            .filter(result => result.rule.symbols.includes(screen.id))
            .map(result => result.alert) ?? []),
        ]
          .map(alert => uiNotice(alertText(alert), alert.level === 'critical' ? 'alert' : 'warning'))
          .join('') +
        `<div class="board-host" data-board="device"></div>` +
        this.readingsFold(screen) +
        deviceExtras(
          screen.activity
            .filter(entry => entry.at >= new Date().setHours(0, 0, 0, 0))
            .map(entry => ({
              time: new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              text: [t(entry.message), entry.detail, entry.reason ? reasonText(entry.reason) : '']
                .filter(Boolean)
                .join(' · '),
            })),
          screen.diagnosis,
          this.card?._hass?.user?.is_admin && screen.registryId
            ? `/config/devices/device/${encodeURIComponent(screen.registryId)}`
            : null,
        ) +
        `</div>`
      );
    return (
      `<div class="device-content">` +
      (linked
        ? ''
        : uiNotice(t('Este símbolo todavía no está conectado a un dispositivo.'), 'warning') +
          (this.card?._hass?.user?.is_admin
            ? `<button type="button" class="k-btn" data-action="link" data-key="${e(screen.id)}">${uiIcon('mdi:link-variant')}${e(t('Vincular'))}</button>`
            : `<p class="nempty">${e(t('Pedile a quien administra que lo vincule.'))}</p>`)) +
      screen.issues
        .map(() => uiNotice(t('Revisá el vínculo: una lectura ya no está disponible en este dispositivo.'), 'alert'))
        .join('') +
      [
        ...screen.alerts,
        ...(this.card?.feed.ruleResults
          .filter(result => result.rule.symbols.includes(screen.id))
          .map(result => result.alert) ?? []),
      ]
        .map(alert => uiNotice(alertText(alert), alert.level === 'critical' ? 'alert' : 'warning'))
        .join('') +
      (special || screen.controls.map(uiEntityControl).join('')) +
      (live.length
        ? uiGroup(
            t('Controles'),
            live
              .map(action =>
                uiRow({ name: action.tap ? t('Ejecutar acción') : action.label, action: 'configured', key: action.id }),
              )
              .join(''),
          )
        : '') +
      (screen.values.length && !special ? uiValues(screen.values) : '') +
      (screen.channels.length && !special ? uiChannels(screen.channels) : '') +
      `<div class="device-custom"></div>` +
      this.readingsFold(screen) +
      deviceExtras(
        screen.activity
          .filter(entry => entry.at >= new Date().setHours(0, 0, 0, 0))
          .map(entry => ({
            time: new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            text: [t(entry.message), entry.detail, entry.reason ? reasonText(entry.reason) : '']
              .filter(Boolean)
              .join(' · '),
          })),
        screen.diagnosis,
        this.card?._hass?.user?.is_admin && screen.registryId
          ? `/config/devices/device/${encodeURIComponent(screen.registryId)}`
          : null,
      ) +
      `</div>`
    );
  }
  /** Every other reading of the device, folded: below its panel or its own screen. */
  private readingsFold(screen: DeviceScreen): string {
    return screen.readings.length
      ? uiFold(
          t('Otras lecturas ({count})', { count: screen.readings.length }),
          screen.readingGroups
            .map(group =>
              uiGroup(
                group.name,
                group.readings.map(reading => uiRow({ name: reading.name, value: reading.value })).join(''),
              ),
            )
            .join(''),
        )
      : '';
  }
  private deviceFooter(screen: DeviceScreen): string {
    if (!this.card?._hass?.user?.is_admin) return '';
    return `<footer class="device-footer">${screen.registryId ? `<a href="/config/devices/device/${encodeURIComponent(screen.registryId)}" target="_blank" rel="noopener">${uiIcon('mdi:open-in-new')}${e(t('Abrir en Home Assistant'))}</a>` : ''}<button class="k-btn" type="button" data-action="edit" data-key="${e(screen.id)}">${e(t('Editar'))}</button></footer>`;
  }
  // —— 0.16: the panels of blocks (mockup v23) ——————————————————————————————
  private board?: Board23El;
  private live = (() => {
    const live = new LiveAutos();
    live.onChange = () => this.drawBoard();
    live.openAutos = () => void this.card?.openSettingsMenu('automations-section');
    live.toast = text => this.feedback(text);
    return live;
  })();
  private facts?: { at: number; hass: unknown; key: string; facts: Facts };
  /** What the blocks know of the home: refreshed with Home Assistant, at most twice a second. */
  private boardFacts(): Facts {
    const card = this.card!;
    const draft = card.draft!;
    const rules = card.feed.ruleResults;
    // the alerts of rules and of failed automations change without Home Assistant's states changing
    const key = rules.map(r => r.rule.id + '=' + r.value).join('|') + '#' + (card.currentRoom ?? '');
    if (this.facts && this.facts.hass === card._hass && this.facts.key === key && Date.now() - this.facts.at < 500) return this.facts.facts;
    const all = boardFacts(draft, card._hass, { runtime: card.runtime.states, context: card.feed.alertContext, rules });
    // Now follows the space chosen on the plan, as before.
    const room = card.currentRoom;
    const facts = room ? { ...all, alerts: all.alerts.filter(a => !a.room || a.room === room), on: all.on.filter(r => r.room === room) } : all;
    this.facts = { at: Date.now(), hass: card._hass, key, facts };
    return facts;
  }
  /** The panel a device's screen shows, or null when its kind has none (it keeps its own screen). */
  private panelOf(deviceId: string): string | null {
    const card = this.card;
    if (!card?.draft) return null;
    const sym = this.boardFacts().syms.find(s => s.id === deviceId);
    if (!sym) return null;
    // A symbol with no Home Assistant entity and no learned remote (one that runs actions or scripts)
    // keeps its own screen, where those actions are, unless it was given a panel of its own.
    if (!sym.entityId && !sym.remote && !card.draft.boards?.own?.[sym.id]) return null;
    return panelOfSym(card.draft.boards, sym);
  }
  private placeBoard(): void {
    const host = this.root.querySelector<HTMLElement>('.board-host');
    if (!host) return;
    this.board ??= document.createElement('homemanager-board-23') as Board23El;
    host.append(this.board);
  }
  private drawBoard(): void {
    const card = this.card;
    const host = this.root.querySelector<HTMLElement>('.board-host');
    if (!card?.draft || !host || !this.board) return;
    if (this.board.parentElement !== host) host.append(this.board);
    this.board.dataset.theme = this.dataset.theme ?? 'light';
    const draft = card.draft;
    const facts = this.boardFacts();
    this.live.update(card._hass, (draft.pinnedAutomations ?? []).map(pin => pin.id));
    const sym = this.deviceId ? facts.syms.find(s => s.id === this.deviceId) : undefined;
    const pk = sym ? panelOfSym(draft.boards, sym) : 'now';
    if (!pk) return;
    const hass = card._hass as BoardCtx['hass'];
    const ctx: BoardCtx = {
      hass,
      of: sym ? { entityId: sym.entityId ?? null, ...(sym.deviceId ? { deviceId: sym.deviceId } : {}), sym, ...(sym.kind ? { kind: sym.kind } : {}) } : null,
      syms: facts.syms,
      rooms: facts.rooms,
      alerts: facts.alerts,
      on: facts.on,
      api: this.live.api(),
      call: async (domain, service, data) => {
        // A command to a symbol's own entity goes through HomeManager, as the old screen did: the plan
        // shows it as sent until Home Assistant confirms it, and a second press waits for the first.
        const entityId = typeof data?.entity_id === 'string' ? data.entity_id : undefined;
        const owner =
          entityId && entityId.split('.')[0] === domain && card.adapter
            ? draft.catalog.devices.find(device => device.bindings.entityId === entityId)
            : undefined;
        if (owner) {
          const { entity_id: _target, ...rest } = data as Record<string, unknown>;
          void _target;
          const result = await card.sendEntityCommand(owner.id, { service, ...(Object.keys(rest).length ? { data: rest } : {}) }, entityId);
          if (!result.ok) throw new Error(reasonText(result.reason));
          // as before: sent, never «confirmed», until Home Assistant reports the new state
          this.feedback(t('Enviado'));
          return;
        }
        await hass.callService(domain, service, data);
      },
      off: row => offRow(hass, facts, row),
      open: (id, tab = 'screen') => {
        const trigger = (this.root.activeElement as HTMLElement | null) ?? this.root.querySelector<HTMLElement>('.insights-handle')!;
        this.card?.panel?.close();
        this.openDevice(id, trigger, tab);
      },
      toast: text => this.feedback(text),
    };
    this.board.set(blocksOf(draft.boards, pk, draft, hass, facts), ctx);
  }
  private nowViews: ControlView[] = [];
  private installNowViews() {
    this.nowViews = [];
    const card = this.card;
    if (!card?.draft) return;
    for (const host of this.root.querySelectorAll<HTMLElement>('.now-control')) {
      const device = card.draft.catalog.devices.find(d => d.id === host.dataset.device);
      const control = device ? controlsOf(device).find(c => c.id === host.dataset.controlId) : undefined;
      if (device && control) {
        const view = new ControlView(control, card.controlHost(device), false);
        host.append(view.element);
        this.nowViews.push(view);
      } else host.textContent = t('Referencia no disponible');
    }
  }
  /** 0.16 (mockup v23): Now is a panel of blocks the owner edits in Settings › Panels. */
  private nowContent(): string {
    return `<div class="board-host" data-board="now"></div>`;
  }
  private async onClick(event: Event): Promise<void> {
    const target = (event.target as Element).closest<HTMLElement>('button');
    if (!target) return;
    if (this.energyPick(target)) return;
    if (target.dataset.tab === 'screen' || target.dataset.tab === 'control') {
      this.tab = target.dataset.tab;
      this.html = '';
      if (this.card) this.update(this.card);
      return;
    }
    if (target.dataset.action === 'now-edit' && this.card) {
      openPanel23('now');
      void this.card.openSettingsMenu('now-section');
      return;
    }
    if (target.dataset.runAutomation && this.card?._hass) {
      try {
        await runAutomation(this.card._hass, target.dataset.runAutomation);
        this.feedback(t('Enviado'));
      } catch (error) {
        this.feedback(error instanceof Error ? error.message : t('No se pudo enviar'));
      }
      return;
    }
    if (target.dataset.nowRoom) {
      this.card?.fit(target.dataset.nowRoom);
      return;
    }
    if (target.dataset.control) {
      await this.control(target);
      return;
    }
    if (target.dataset.action === 'close') {
      this.close();
      return;
    }
    if (target.dataset.action === 'expand') {
      this.expanded(this.dataset.expanded !== 'true');
      return;
    }
    const id = target.dataset.key;
    if (!id || !this.card) return;
    if ((target.dataset.action === 'edit' || target.dataset.action === 'link') && this.card._hass?.user?.is_admin) {
      const card = this.card;
      const link = target.dataset.action === 'link';
      await card.toggleEdit();
      if (card.editing && card.draft?.catalog.devices.some(device => device.id === id)) {
        card.select(id);
        if (link) requestAnimationFrame(() => card.editor?.openSection('device-binding'));
      }
      return;
    }
    if (target.dataset.action === 'configured' && this.screen && !this.busy) {
      this.busy = true;
      this.refreshAvailability();
      try {
        await this.card.executeAction(id, this.screen.id, this.screen.actions.find(action => action.id === id)?.label);
        this.feedback(t('Enviado'));
      } catch (error) {
        this.feedback(error instanceof Error ? error.message : t('No se pudo enviar'));
      } finally {
        this.busy = false;
        this.refreshAvailability();
      }
    }
    if (target.dataset.action === 'device' || target.dataset.action === 'device-big') {
      this.card.panel?.close();
      this.openDevice(id, target);
    }
    if (target.dataset.action === 'off') {
      const sections = nowSections(
        this.card.draft!.catalog.devices,
        this.card.draft!.rooms,
        this.card._hass,
        Date.now(),
        this.card.currentRoom,
        this.card.runtime.states,
        this.card.feed.alertContext,
        this.card.draft!.baseRules,
      );
      const command = sections.find(section => section.id === 'active')?.rows.find(row => row.id === id)?.off;
      if (command) await this.send(id, command);
    }
  }
  private async control(target: HTMLElement): Promise<void> {
    if (!this.screen || !this.card) return;
    const control = this.screen.controls.find(item => item.id === target.dataset.control);
    if (!control) return;
    let value: unknown = target.dataset.value ?? (target as HTMLInputElement).value;
    if (control.kind === 'toggle') value = value === 'on';
    if (control.kind === 'stepper')
      value = (control.value ?? control.min) + (value === 'increase' ? control.step : -control.step);
    if (control.kind === 'script' && target instanceof HTMLFormElement) {
      if (!target.reportValidity()) return;
      value = Object.fromEntries(
        control.fields.flatMap(field => {
          const input = target.querySelector<HTMLInputElement | HTMLSelectElement>(
            `[name="${CSS.escape(field.name)}"]`,
          )!;
          if (!input || (!input.value && !field.required)) return [];
          return [
            [
              field.name,
              field.type === 'boolean'
                ? (input as HTMLInputElement).checked
                : field.type === 'number'
                  ? Number(input.value)
                  : input.value,
            ],
          ];
        }),
      );
    }
    try {
      const command =
        control.kind === 'buttons'
          ? control.buttons.find(button => button.id === value)?.command
          : commandFor(control, value);
      if (command) await this.send(this.screen.id, command);
    } catch (error) {
      this.feedback(error instanceof Error ? t(error.message) : t('No se pudo enviar'));
    }
  }
  private refreshAvailability(): void {
    const card = this.card;
    if (!card) return;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action=configured]')) {
      const result = card.adapter?.getActionAvailability(button.dataset.key!);
      button.disabled = this.busy || result?.available !== true;
      button.title = result?.reason ? reasonText(result.reason) : '';
    }
    for (const target of this.root.querySelectorAll<HTMLButtonElement | HTMLInputElement>('[data-control]:not(form)')) {
      const control = this.screen?.controls.find(item => item.id === target.dataset.control);
      if (!control) continue;
      let available = !this.busy,
        reason = '';
      if (control.kind !== 'reading' && control.kind !== 'script') {
        try {
          let value: unknown = target.dataset.value ?? target.value;
          if (control.kind === 'toggle') value = value === 'on';
          if (control.kind === 'stepper')
            value = (control.value ?? control.min) + (value === 'increase' ? control.step : -control.step);
          const command =
            control.kind === 'buttons'
              ? control.buttons.find(button => button.id === value)?.command
              : commandFor(control, value);
          const result = command ? card.adapter?.getEntityCommandAvailability(this.screen!.id, command) : undefined;
          available = available && result?.available === true;
          reason = result?.reason ?? '';
          if (
            control.kind === 'stepper' &&
            control.value !== null &&
            ((target.dataset.value === 'increase' && control.value >= control.max) ||
              (target.dataset.value === 'decrease' && control.value <= control.min))
          )
            available = false;
        } catch {
          available = false;
        }
      }
      target.disabled = !available;
      target.title = reason ? reasonText(reason) : '';
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action=off]')) {
      const result = card.adapter?.getEntityCommandAvailability(button.dataset.key!, { service: 'turn_off' });
      button.disabled = this.busy || result?.available !== true;
      button.title = result?.reason ? reasonText(result.reason) : '';
    }
  }
  private feedback(message: string): void {
    const host = this.root.querySelector('.insights-feedback');
    if (host) host.textContent = personName(message);
  }
  private async send(id: string, command: Command): Promise<void> {
    if (this.busy || !this.card) return;
    this.busy = true;
    this.refreshAvailability();
    try {
      const result = await this.card.sendEntityCommand(id, command);
      this.feedback(result.ok ? t('Enviado') : reasonText(result.reason));
    } catch {
      this.feedback(t('No se pudo enviar'));
    } finally {
      this.busy = false;
      this.refreshAvailability();
    }
  }
}
if (!customElements.get('homemanager-insights')) customElements.define('homemanager-insights', DeviceScreenView);
