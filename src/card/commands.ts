import { haCommand, haPieces, haReadings } from '../ui/ha-remote.js';
import { runOutside } from './gesture-actions.js';
import { resolveGesture, type ResolvedGesture } from '../model/gestures.js';
import { commandLabel } from '../model/control-capabilities.js';
import { archetypeOf } from '../model/archetype.js';
import { t } from '../i18n/index.js';
import { airStamp, onAir, rf } from '../integration/rf.js';
import { drawIr, remotes } from '../integration/remotes.js';
import { openPanel, reasonText } from '../panels/native-panel.js';
import { ControlView, type ControlHost } from '../ui/control-view.js';
import { confidenceLabel } from './card-helpers.js';
import { controlsOf, cycleIndex, nextIndex, pinnedControls, stepLabel } from './device-controls.js';
import { escapeHTML as e, type Device, type DeviceControl } from './types.js';

import type { HomeManagerCard } from './home-manager-card.js';
export async function executeAction(this: HomeManagerCard, action: string, id: string, label?: string) {
  const token = this.feed.prepareCommand(
    id,
    action,
    this._hass,
    Date.now(),
    label ?? t(commandLabel({ service: this.draft?.actions[action]?.service ?? '' })),
  );
  const result = (await this.adapter?.executeAction(action, id)) as { ok: boolean; reason?: string } | undefined;
  this.feed.noteCommandResult(token, result ?? { ok: false, reason: 'ha-unavailable' }, Date.now());
  this.updateShell();
  if (!result?.ok) throw new Error(reasonText(result?.reason ?? 'ha-unavailable'));
}

export async function sendEntityCommand(
  this: HomeManagerCard,
  id: string,
  command: { service: string; data?: Record<string, unknown> },
  entityId?: string,
): Promise<{ ok: boolean; reason?: string }> {
  if (this.editingPlan || !this.adapter) return { ok: false, reason: 'ha-unavailable' };
  const token = this.feed.prepareCommand(
    id,
    `entity-${command.service}`,
    this._hass,
    Date.now(),
    t(commandLabel(command)),
    entityId ?? this.draft?.catalog.devices.find(device => device.id === id)?.bindings.entityId ?? undefined,
  );
  const result = (await this.adapter.executeEntityCommand(id, command, entityId)) as { ok: boolean; reason?: string };
  this.feed.noteCommandResult(token, result, Date.now());
  this.updateShell();
  return result;
}

export function stepKey(this: HomeManagerCard, d: Device, control: DeviceControl) {
  return `${d.id}/${control.id}`;
}

export function remembered(this: HomeManagerCard, d: Device, control: DeviceControl): number | undefined {
  if (!this.stepsLoaded) {
    this.stepsLoaded = true;
    try {
      const saved = JSON.parse(localStorage.getItem(`homemanager-steps:${this.config?.card_id}`) ?? '{}');
      for (const [key, value] of Object.entries(saved))
        if (Number.isInteger(value)) this.steps.set(key, value as number);
    } catch {
      /* Storage may be unavailable: steps are then remembered for this page only. */
    }
  }
  return this.steps.get(this.stepKey(d, control));
}

export function remember(this: HomeManagerCard, d: Device, control: DeviceControl, index: number) {
  this.steps.set(this.stepKey(d, control), index);
  try {
    localStorage.setItem(`homemanager-steps:${this.config?.card_id}`, JSON.stringify(Object.fromEntries(this.steps)));
  } catch {
    /* Not persisted; still remembered for this page. */
  }
}

export function cycleCurrent(this: HomeManagerCard, d: Device, control: DeviceControl): number {
  return cycleIndex(control, this.draft!, this._hass, this.remembered(d, control));
}

export function tapStep(this: HomeManagerCard, d: Device, control: DeviceControl): number {
  return control.type === 'cycle' ? nextIndex(control, this.cycleCurrent(d, control)) : 0;
}

export async function runStep(
  this: HomeManagerCard,
  d: Device,
  control: DeviceControl,
  index: number,
  anchor?: HTMLElement,
): Promise<string | null> {
  const step = control.steps[index];
  if (!step || this.editingPlan || !this.adapter) return t('Salí del modo edición para controlar dispositivos.');
  const label = stepLabel(control, index, this.draft);
  const target = this.draft?.actions[step.actionId]?.target.entity_id;
  const entityId = typeof target === 'string' ? target : undefined;
  // The RF echo of this press is the one that replaces the stamp seen now.
  const baseline = entityId ? airStamp(this._hass?.states[entityId]) : null;
  try {
    await this.executeAction(step.actionId, d.id, label);
    if (control.type !== 'button' && control.type !== 'updown') this.remember(d, control, index);
    this.sentNote(d, t('Enviado: {label}', { label }), entityId, baseline);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : t('No se pudo ejecutar la acción.');
    this.status(message);
    this.sentNote(d, `${t('No se pudo enviar')} · ${label}`, undefined, null, true);
    return message;
  } finally {
    this.refreshState();
  }
}

export function sentNote(
  this: HomeManagerCard,
  d: Device,
  text: string,
  entityId: string | undefined,
  baseline: string | null,
  failed = false,
) {
  this.notes.get(d.id)?.remove();
  const note = document.createElement('div');
  note.className = `sent-note${failed ? ' failed' : ''}`;
  note.setAttribute('role', 'status');
  note.textContent = text;
  const point = this.screen(d.position);
  note.style.left = `${point.x}px`;
  note.style.top = `${point.y}px`;
  this.viewport.append(note);
  this.notes.set(d.id, note);
  const echo = () => {
    if (!note.isConnected || !entityId) return;
    const air = onAir(this._hass?.states[entityId], baseline);
    if (air === 'heard') note.textContent = `${text} · ${t('en el aire')}`;
    else if (air === 'not_heard') note.textContent = `${text} · ${t('sin eco')}`;
    if (air) clearInterval(poll);
  };
  const poll = setInterval(echo, 400);
  setTimeout(() => {
    clearInterval(poll);
    if (this.notes.get(d.id) === note) this.notes.delete(d.id);
    note.remove();
  }, 4000);
}

export function mountPins(this: HomeManagerCard) {
  this.pins.clear();
  if (!this.draft) return;
  for (const d of this.draft.catalog.devices) {
    const host = this.root.querySelector<HTMLElement>(`.marker[data-id="${CSS.escape(d.id)}"] .pins`);
    if (!host) continue;
    const views = pinnedControls(d).map(control => new ControlView(control, this.controlHost(d), true));
    for (const view of views) host.append(view.element);
    this.pins.set(d.id, views);
  }
}

export function controlHost(this: HomeManagerCard, d: Device): ControlHost {
  return {
    configuration: this.draft!,
    device: d,
    hass: () => this._hass,
    availability: actionId =>
      this.editingPlan
        ? { available: false, reason: t('Salí del modo edición para controlar dispositivos.') }
        : (this.adapter?.getActionAvailability(actionId) ?? { available: false, reason: 'unbound-action' }),
    run: (control, index) => this.runStep(d, control, index),
    remembered: control => this.remembered(d, control),
    sendValue: async (_control, entityId, command) => {
      if (this.editingPlan || !this.adapter) return t('Salí del modo edición para controlar dispositivos.');
      const result = (await this.sendEntityCommand(d.id, command, entityId)) as
        | { ok?: boolean; reason?: string }
        | undefined;
      if (result?.ok === false) {
        this.status(reasonText(result.reason));
        return reasonText(result.reason);
      }
      this.sentNote(d, t('Enviado'), undefined, null);
      return null;
    },
    valueAvailability: (entityId, command) =>
      this.editingPlan
        ? { available: false, reason: t('Salí del modo edición para controlar dispositivos.') }
        : (this.adapter?.getEntityCommandAvailability(d.id, command, entityId) ?? {
            available: false,
            reason: 'ha-unavailable',
          }),
    reason: code => reasonText(code),
  };
}

export function remoteOf(this: HomeManagerCard, d: Device): string | null {
  const entity = d.bindings.entityId ? this._hass?.states[d.bindings.entityId] : undefined;
  const fromEntity = entity?.attributes?.homemanager_remote ?? entity?.attributes?.homemanager_remote_button;
  return d.bindings.remoteId ?? (typeof fromEntity === 'string' ? fromEntity : null);
}

/** Every gesture keeps an accessible response, even a deliberate no-op. */
export function runGesture(
  this: HomeManagerCard,
  id: string,
  gesture: 'tap' | 'hold',
  anchor: HTMLElement,
  /** A choice already made, for example from a gesture's menu (#97). */
  chosen?: ResolvedGesture,
) {
  if (this.editingPlan) return;
  const device = this.draft?.catalog.devices.find(d => d.id === id);
  if (!device) return;
  let choice = chosen ?? resolveGesture(device, gesture, this._hass);
  if (runOutside(this, device, choice, anchor)) return;
  if (choice.action === 'native' && !this.draft?.panels[device.bindings.advancedPopupId ?? ''])
    choice = { action: 'screen', missing: true };
  if (choice.action === 'control' && choice.controlId.startsWith('ha-')) {
    void useHaPiece(this, device, choice.controlId, anchor);
    return;
  }
  if (choice.action === 'control') {
    const controlId = choice.controlId;
    const control = controlsOf(device).find(c => c.id === controlId);
    // 0.15: an old control whose device is gone opens the screen, without an error.
    const gone = (actionId: string) =>
      !this.draft?.actions[actionId] || this.adapter?.getActionAvailability(actionId)?.reason === 'entity_missing';
    if (!control || control.steps.some(s => gone(s.actionId))) choice = { action: 'screen' };
    else if (['button', 'cycle'].includes(control.type)) {
      void this.runStep(device, control, this.tapStep(device, control), anchor);
      return;
    } else choice = { action: 'panel' };
  }
  if (choice.action === 'legacy') {
    const actionId = choice.actionId;
    if (!this.draft?.actions[actionId]) choice = { action: 'screen', missing: true };
    else {
      void this.runStep(
        device,
        { id: 'tap', type: 'button', label: device.display.label, steps: [{ actionId }] },
        0,
        anchor,
      );
      return;
    }
  }
  const message =
    'missing' in choice && choice.missing
      ? t('La acción ya no existe. Se abre su pantalla.')
      : choice.action === 'none'
        ? t('Sin acción configurada')
        : choice.action === 'screen'
          ? t('Pantalla del dispositivo')
          : t('Control abierto');
  // Opening a sheet or a panel is not something that happened in the home: no activity (#76).
  if ('missing' in choice && choice.missing) this.status(message);
  else if (choice.action === 'none') this.status(message);
  if (choice.action === 'none') return;
  this.showDetails(id, anchor, choice.action !== 'screen');
}

/** 0.15 (P9, P10): the device's screen in the right panel; held, its Control tab. The old
 * sheet with «Readings and more controls» is gone. */
export function showDetails(this: HomeManagerCard, id: string, returnFocus: HTMLElement, held = false) {
  const d = this.draft?.catalog.devices.find(d => d.id === id);
  if (!d || !this.draft) return;
  this.selected = id;
  // The tapped symbol is marked and its pieces appear (mockup v18).
  this.root.querySelectorAll('.marker.selected').forEach(marker => marker.classList.remove('selected'));
  this.root.querySelector(`.marker[data-id="${CSS.escape(id)}"]`)?.classList.add('selected');
  this.positionAttached();
  const map = this.root.querySelector<HTMLButtonElement>('.mapbtn');
  if (map) {
    map.disabled = false;
    map.title = t('Qué es cada parte de {name}', { name: d.display.label });
  }
  this.panel?.close();
  if (this.insights) {
    const full = held && this.insights.hasFullControl(d);
    if (held && !full) this.status(t('Este aparato no tiene control: muestra su pantalla.'));
    this.insights.openDevice(id, returnFocus, full ? 'control' : 'screen');
    return;
  }
  void archetypeOf;
  const panel = d.bindings.advancedPopupId ? this.draft.panels[d.bindings.advancedPopupId] : undefined;
  const entityId = d.bindings.entityId;
  const remoteId = this.remoteOf(d);
  const fromIrEntity = entityId ? this._hass?.states[entityId]?.attributes?.homemanager_ir_remote : undefined;
  const irRemoteId = d.bindings.irRemoteId ?? (typeof fromIrEntity === 'string' ? fromIrEntity : null);
  if (!panel && !entityId && !remoteId && !irRemoteId && !controlsOf(d).length) {
    // An unlinked symbol says so, and lets an administrator link it right away (#76).
    const admin = this._hass?.user?.is_admin === true;
    this.dialog(
      d.display.label,
      `<p>${e(d.bindings.advancedPopupId ? t('Panel avanzado pendiente: {id}', { id: d.bindings.advancedPopupId }) : t('Este símbolo todavía no está conectado a un dispositivo.'))}</p>${admin ? '' : `<p>${e(t('Pedile a quien administra que lo vincule.'))}</p>`}`,
      admin
        ? [
            {
              label: t('Vincular'),
              action: () =>
                void (async () => {
                  if (!this.editing) await this.toggleEdit();
                  if (!this.editing) return;
                  this.select(id);
                  requestAnimationFrame(() => this.editor?.openSection('device-binding'));
                })(),
            },
          ]
        : [],
      { side: true },
    );
    return;
  }
  const scriptName = entityId?.startsWith('script.') ? entityId.slice('script.'.length) : null;
  this.panel = openPanel({
    panel: panel ?? null,
    device: d,
    state: this.runtime.states[id] ?? {
      value: 'unknown',
      confidence: 'unknown',
      observedAt: null,
      sourceEntityId: null,
      command: null,
    },
    configuration: this.draft,
    roomLabel: this.draft.rooms.find(room => room.id === d.roomId)?.label ?? null,
    availability: (actionId: string) =>
      this.adapter?.getActionAvailability(actionId) ?? { available: false, reason: t('Acción pendiente.') },
    onAction: async (actionId: string) => {
      if (!this.editingPlan) await this.executeAction(actionId, id);
    },
    getEntity: entityId ? () => this._hass?.states[entityId] : undefined,
    getScriptFields: scriptName
      ? () => (this._hass?.services?.script?.[scriptName] as { fields?: unknown } | undefined)?.fields
      : undefined,
    entityAvailability: entityId
      ? command =>
          this.editingPlan
            ? { available: false, reason: t('Salí del modo edición para controlar dispositivos.') }
            : (this.adapter?.getEntityCommandAvailability(id, command) ?? {
                available: false,
                reason: 'ha-unavailable',
              })
      : undefined,
    onEntityCommand: entityId ? async command => this.sendEntityCommand(id, command) : undefined,
    onAssume:
      entityId && this._hass?.states[entityId]?.attributes?.homemanager_remote
        ? isOn => (this._hass ? rf.assume(this._hass, entityId, isOn) : Promise.resolve(null))
        : undefined,
    rfRemote: rfRemoteSource.call(this, d),
    irRemote: irRemoteSource.call(this, d),
    controls: controlsOf(d),
    controlHost: this.controlHost(d),
    heldOpen: held,
    returnFocus,
    // Wide screens keep the plan in view; a phone keeps its sheet (#59).
    ...(this.getBoundingClientRect().width > 650
      ? { dock: this.root.querySelector<HTMLElement>('.workspace') ?? undefined }
      : {}),
  });
}

/** What sends the buttons of a device's RF remote, shared by its panel and by the
 * pieces attached to its symbol (0.13). */
export function rfRemoteSource(this: HomeManagerCard, d: Device) {
  const id = d.id;
  const entityId = d.bindings.entityId;
  const remoteId = this.remoteOf(d);
  return remoteId && this._hass
    ? {
        load: async () => (await rf.library(this._hass!)).remotes.find(remote => remote.id === remoteId),
        press: async (buttonId: string) => {
          if (this.editingPlan) throw new Error(t('Salí del modo edición para controlar dispositivos.'));
          const token = this.feed.prepareCommand(
            id,
            `remote-${buttonId}`,
            this._hass,
            Date.now(),
            buttonId,
            entityId ?? undefined,
          );
          try {
            const result = await rf.press(this._hass!, remoteId, buttonId);
            this.feed.noteCommandResult(token, { ok: true }, Date.now());
            this.updateShell();
            return result;
          } catch (error) {
            this.feed.noteCommandResult(token, { ok: false }, Date.now());
            this.updateShell();
            // Mockup v18: when the emitter is offline, say so plainly.
            const why = await offlineEmitter(this._hass!, remoteId).catch(() => null);
            throw why ? new Error(why) : error;
          }
        },
      }
    : undefined;
}

/** «It won't arrive today: Emisor 1 is offline» — the RF emitter of a remote, when it is offline. */
async function offlineEmitter(hass: NonNullable<HomeManagerCard['_hass']>, remoteId: string): Promise<string | null> {
  const [library, devices] = await Promise.all([rf.library(hass), rf.devices(hass)]);
  const transmitter = library.remotes.find(remote => remote.id === remoteId)?.transmitter;
  const device = devices.devices.find(item => item.id === transmitter);
  return device && !device.online ? t('Hoy no llega: {name} sin conexión', { name: device.name }) : null;
}
/** The same for its infrared remote. */
export function irRemoteSource(this: HomeManagerCard, d: Device) {
  const id = d.id;
  const entityId = d.bindings.entityId;
  const fromIrEntity = entityId ? this._hass?.states[entityId]?.attributes?.homemanager_ir_remote : undefined;
  const irRemoteId = d.bindings.irRemoteId ?? (typeof fromIrEntity === 'string' ? fromIrEntity : null);
  return irRemoteId && this._hass
    ? {
        load: async () => {
          const remote = (await remotes.library(this._hass!)).find(item => item.id === irRemoteId);
          return remote ? drawIr(remote) : undefined;
        },
        press: async (buttonId: string) => {
          if (this.editingPlan || !this._hass) throw new Error(t('Salí del modo edición para controlar dispositivos.'));
          const token = this.feed.prepareCommand(
            id,
            `ir-remote-${buttonId}`,
            this._hass,
            Date.now(),
            buttonId,
            entityId ?? undefined,
          );
          try {
            const result = await remotes.press(this._hass, irRemoteId, buttonId);
            this.feed.noteCommandResult(token, { ok: true }, Date.now());
            return result;
          } catch (error) {
            this.feed.noteCommandResult(token, { ok: false }, Date.now());
            throw error;
          } finally {
            this.updateShell();
          }
        },
      }
    : undefined;
}

/** 0.15 (mockup v18): a gesture that uses a piece of a Home Assistant device's full control.
 * A switch flips; options move to the next one. Anything else, or a piece that is gone, opens the screen. */
async function useHaPiece(card: HomeManagerCard, device: Device, pieceId: string, anchor: HTMLElement): Promise<void> {
  const entityId = device.bindings.entityId;
  const entity = entityId ? card._hass?.states[entityId] : undefined;
  const found = entityId ? haPieces(entityId, entity) : null;
  const piece = found?.remote.layout?.find(item => item.id === pieceId);
  if (!entityId || !found || !piece || !['toggle', 'modes'].includes(piece.type)) {
    card.runGesture(device.id, 'tap', anchor, { action: 'screen', missing: true });
    return;
  }
  const readings = haReadings(found.controls);
  const now = piece.reading ? readings[piece.reading]?.state : undefined;
  let key: string | undefined;
  if (piece.type === 'toggle') key = now === 'on' ? piece.buttons[1] : piece.buttons[0];
  else {
    const at = piece.options?.findIndex(option => option.label === now) ?? -1;
    key = piece.buttons[(at + 1) % piece.buttons.length];
  }
  if (!key) return;
  try {
    const result = await card.sendEntityCommand(device.id, haCommand(key, entityId, entity));
    card.status(result.ok ? t('Enviado') : reasonText(result.reason));
  } catch (error) {
    card.status(error instanceof Error ? error.message : t('No se pudo enviar'));
  }
}
