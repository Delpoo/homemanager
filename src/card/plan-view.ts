import { symbolScale } from '../model/symbol-scale.js';
import { renderPlanChoice } from './plan-views.js';
import { resolveGesture } from '../model/gestures.js';
import { getLanguage, t } from '../i18n/index.js';
import { isActiveValue } from '../panels/controls.js';
import { stateText } from '../panels/native-panel.js';
import { GROUP_DISTANCE, confidenceLabel, layer, reducedMotion } from './card-helpers.js';
import { controlsOf, stepLabel, tapControl } from './device-controls.js';
import { animOf, animates } from '../model/animations.js';
import {
  createSpaceHighlight,
  fitCamera,
  hasSpaceGeometry,
  sanitizeArchitecture,
  spaceBounds,
  type Camera,
} from './geometry.js';
import { boundsOf, clusterPoints, interpolateCamera, renderSymbol } from './markers.js';
import { symbolSpec } from '../model/symbol-spec.js';
import { renderRoomLabels, syncPlanTools, updatePlanNav } from '../shell/plan-tools.js';
import { escapeHTML as e, type RoomId } from './types.js';

import type { HomeManagerCard } from './home-manager-card.js';
export function mountArchitecture(this: HomeManagerCard) {
  if (!this.draft) return;
  const result = sanitizeArchitecture(this.draft.architecture.content);
  this.box = result.box;
  this.svg = result.svg;
  const host = this.root.querySelector('.architecture') as HTMLElement;
  host.style.left = `${this.box.x}px`;
  host.style.top = `${this.box.y}px`;
  host.style.width = `${this.box.width}px`;
  host.style.height = `${this.box.height}px`;
  const inner = document.createElement('div');
  inner.attachShadow({ mode: 'open' }).append(this.svg);
  host.replaceChildren(inner);
  this.svg.setAttribute('width', String(this.box.width));
  this.svg.setAttribute('height', String(this.box.height));
  void renderPlanChoice(this);
  this.updateShell();
  (this.root.querySelector('.empty') as HTMLElement).hidden = this.svg.children.length > 0;
}

/** 0.15 (P4, P15): ⌂ ‹ › with the space's name and its alerts, and the names on the plan. */
export function updateRail(this: HomeManagerCard) {
  if (!this.draft) return;
  const room = this.draft.rooms.find(item => item.id === this.currentRoom);
  const alerts = this.feed.alerts.filter(alert => !room || alert.roomId === room.id);
  updatePlanNav(this.root, {
    name: room ? room.label : t('Casa entera'),
    alerts: room ? alerts.length : 0,
    critical: alerts.some(alert => alert.level === 'critical'),
    whole: !room,
    rooms: this.navRooms().filter(item => !item.skip).length,
  });
  syncPlanTools(this.root, this.enabledLayers);
  positionRoomLabels(this);
}
/** The space names follow the camera, at the top left inside each space. */
export function positionRoomLabels(card: HomeManagerCard): void {
  const layer = card.root.querySelector<HTMLElement>('.room-labels');
  if (!layer || !card.draft) return;
  const rooms = card.svg ? card.navRooms() : [];
  // 0.15 (mockup v18): on a phone the whole home shows only its spaces, each with its name, climate
  // and alerts in the middle; tapping one zooms in and its symbols appear.
  // Only when the symbols would crowd each other, which is why the mockup shows only spaces there.
  const width = card.viewport?.getBoundingClientRect().width ?? 0;
  const overview = !card.editing && !card.currentRoom && width > 0 && width <= 650 && crowded(card);
  card.root.querySelector('.shell')?.toggleAttribute('data-overview', overview);
  renderRoomLabels(
    layer,
    rooms.flatMap(nav => {
      const room = card.draft!.rooms.find(item => item.id === nav.id);
      if (!room) return [];
      const alerts = card.feed.alerts.filter(alert => alert.roomId === room.id);
      return [
        {
          id: room.id,
          label: room.label,
          x: card.camera.x + nav.bounds.x * card.camera.scale + (overview ? 0 : 8),
          y: card.camera.y + nav.bounds.y * card.camera.scale + (overview ? 0 : 8),
          ...(overview ? { w: nav.bounds.width * card.camera.scale, h: nav.bounds.height * card.camera.scale } : {}),
          alerts: alerts.length,
          critical: alerts.some(alert => alert.level === 'critical'),
          ...(climateOf(card, room.id, overview) ? { climate: climateOf(card, room.id, overview)! } : {}),
        },
      ];
    }),
  );
}
/** Whether two symbols would be drawn almost on top of each other at the current zoom. */
function crowded(card: HomeManagerCard): boolean {
  const points = (card.draft?.catalog.devices ?? [])
    .filter(device => card.enabledLayers.has(layer(device, card._hass)))
    .map(device => card.screen(device.position));
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < 40) return true;
  return false;
}
/** Mockup v16, proposal 2: a space's name shows its climate only when its sensor is not in view
 * (its layer is off). Read straight from Home Assistant: temperature, and humidity when there is one. */
function climateOf(card: HomeManagerCard, roomId: string, always = false): string | null {
  const hass = card._hass;
  if (!hass || !card.draft) return null;
  for (const device of card.draft.catalog.devices) {
    if (device.roomId !== roomId) continue;
    const ids = [device.bindings.entityId, ...(device.bindings.readings ?? [])].filter(Boolean) as string[];
    const of = (kind: string) =>
      ids.map(id => hass.states[id]).find(state => state?.attributes?.device_class === kind && Number.isFinite(Number(state.state)));
    const temp = of('temperature');
    if (!temp) continue;
    if (!always && card.enabledLayers.has(layer(device, hass))) return null;
    const humidity = of('humidity');
    const number = (value: number, digits: number) =>
      new Intl.NumberFormat(getLanguage() === 'es' ? 'es' : 'en', { maximumFractionDigits: digits }).format(value);
    return `${number(Number(temp.state), 1)}°${humidity ? ` · ${number(Number(humidity.state), 0)} %` : ''}`;
  }
  return null;
}

export function fit(this: HomeManagerCard, room: RoomId | null, animate = true) {
  if (!this.svg || !this.viewport) return;
  const r = this.viewport.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const space = room ? this.draft?.rooms.find(item => item.id === room) : undefined;
  const bounds = room ? (space ? spaceBounds(this.svg, space, this.box) : null) : this.box;
  if (!bounds) {
    this.status(t('Esta habitación no tiene una zona SVG válida. Revisá su ID en el editor de arquitectura.'));
    return;
  }
  this.currentRoom = room;
  // The whole plan ends the room view.
  if (room === null) this.roomView = false;
  this.insights?.update(this);
  this.baseScale = fitCamera(this.box, { width: r.width, height: r.height }, 24).scale;
  // A space's framing (CP8): how much of its surroundings the view keeps.
  const padding = room ? { tight: 12, normal: 34, wide: 96 }[space?.frame ?? 'normal'] : 24;
  // The plan editor (0.13) keeps its tools around the plan: tools on the left, the list of
  // spaces on the right and ✓ below. The plan fits between them.
  const tools = !!this.zoneEdit && r.width > 650;
  const width = tools ? r.width - 64 - 214 : r.width;
  const height = this.zoneEdit ? Math.max(160, r.height - 64) : r.height;
  const target = fitCamera(bounds, { width, height }, padding);
  if (tools) target.x += 64;
  this.fitted = { camera: target, width: r.width };
  this.moveCamera(target, animate);
  this.updateRail();
}

/** A height-only resize (edit bar, status line) must not undo a camera the person moved. */
export function refit(this: HomeManagerCard) {
  // Settings over the plan changes its width, not the view the person chose (#94).
  if (this.configuring) {
    const r = this.viewport.getBoundingClientRect();
    if (r.width && r.height) this.baseScale = fitCamera(this.box, { width: r.width, height: r.height }, 24).scale;
    return;
  }
  if (this.editing && this.selected && this.editor?.surfaceMode === 'device') {
    this.frameAboveSheet();
    return;
  }
  const { fitted, camera } = this;
  const r = this.viewport.getBoundingClientRect();
  const moved =
    !!fitted &&
    (Math.abs(camera.scale - fitted.camera.scale) > 0.001 ||
      Math.abs(camera.x - fitted.camera.x) > 0.5 ||
      Math.abs(camera.y - fitted.camera.y) > 0.5);
  if (!moved || r.width !== fitted.width || !r.height) {
    this.fit(this.currentRoom, false);
    return;
  }
  this.baseScale = fitCamera(this.box, { width: r.width, height: r.height }, 24).scale;
}

export function moveCamera(this: HomeManagerCard, target: Camera, animate = true) {
  cancelAnimationFrame(this.animation);
  if (!animate || reducedMotion()) {
    this.camera = target;
    this.queuePosition();
    return;
  }
  const from = { ...this.camera },
    started = performance.now();
  const step = (now: number) => {
    const progress = Math.min(1, (now - started) / 260);
    this.camera = interpolateCamera(from, target, progress);
    this.positionMarkers();
    if (progress < 1) this.animation = requestAnimationFrame(step);
  };
  this.animation = requestAnimationFrame(step);
}

export function frameDevices(this: HomeManagerCard, ids: string[]) {
  const r = this.viewport.getBoundingClientRect();
  const devices = this.draft!.catalog.devices.filter(d => ids.includes(d.id));
  if (!devices.length || !r.width || !r.height) return;
  const points = devices.map(d => ({
    x: this.box.x + d.position.x * this.box.width,
    y: this.box.y + d.position.y * this.box.height,
  }));
  let closest = Infinity;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      closest = Math.min(closest, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
  const max = this.baseScale * 16;
  // Scale at which the closest pair is a full touch target apart (plus margin).
  const needed = closest > 0 ? (GROUP_DISTANCE * 1.25) / closest : Infinity;
  if (needed > max) {
    // Devices at (nearly) the same spot cannot be separated by zooming: list them.
    this.chooseDevice(devices.map(d => d.id));
    return;
  }
  const bounds = boundsOf(
    devices.map(d => d.position),
    this.box,
    1,
  );
  const fit = fitCamera(bounds, { width: r.width, height: r.height }, 70).scale;
  const scale = Math.min(max, Math.max(needed, Math.min(fit, needed * 2), this.camera.scale * 1.2));
  const cx = bounds.x + bounds.width / 2,
    cy = bounds.y + bounds.height / 2;
  this.currentRoom = null;
  this.moveCamera({ scale, x: r.width / 2 - cx * scale, y: r.height / 2 - cy * scale });
}

export function chooseDevice(this: HomeManagerCard, ids: string[]) {
  const devices = this.draft!.catalog.devices.filter(d => ids.includes(d.id));
  this.dialog(
    t('Dispositivos en este lugar'),
    `<div class="choices">${devices.map(d => `<button type="button" data-choose="${e(d.id)}">${e(d.display.label)} · ${e(stateText(this.runtime.states[d.id]?.value ?? 'unknown'))}</button>`).join('')}</div>`,
    [{ label: t('Cerrar'), action: () => {} }],
  );
  const dialog = this.root.querySelector('homemanager-task-screen:last-of-type')!;
  dialog.querySelectorAll<HTMLButtonElement>('[data-choose]').forEach(button =>
    button.addEventListener('click', () => {
      (dialog as HTMLDialogElement).close();
      this.showDetails(button.dataset.choose!, this.viewport);
    }),
  );
}

export function renderMarkers(this: HomeManagerCard) {
  const overlay = this.root.querySelector('.overlay');
  if (!overlay || !this.draft) return;
  overlay.innerHTML = this.draft.catalog.devices
    .filter(d => this.editing || this.enabledLayers.has(layer(d, this._hass)))
    .map(
      d =>
        `<div class="marker size-${e(d.display.size ?? 'm')} ${d.id === this.selected ? 'selected' : ''} ${this.editing && (d.mobility !== 'fixed' || this.fixedPermit === d.id) ? 'editable' : ''}${this.editing && !this.enabledLayers.has(layer(d, this._hass)) ? ' layer-hidden' : ''}" data-id="${e(d.id)}"><button type="button" class="primary" aria-label="${e(d.display.label)}" aria-keyshortcuts="Shift+Enter" title="${e(d.display.label)}"></button></div>`,
    )
    .join('');
  this.mountPins();
  this.mountAttached();
  this.groupsKey = '';
  // New buttons must receive their current position before becoming interactive.
  this.refreshState();
  this.positionMarkers();
  this.updateSelection();
}

export function queuePosition(this: HomeManagerCard) {
  cancelAnimationFrame(this.frame);
  this.frame = requestAnimationFrame(() => this.positionMarkers());
}

export function screen(this: HomeManagerCard, position: { x: number; y: number }) {
  return {
    x: this.camera.x + (this.box.x + position.x * this.box.width) * this.camera.scale,
    y: this.camera.y + (this.box.y + position.y * this.box.height) * this.camera.scale,
  };
}

export function positionMarkers(this: HomeManagerCard) {
  const architecture = this.root.querySelector('.architecture') as HTMLElement | null;
  if (architecture)
    architecture.style.transform = `translate(${this.camera.x + this.box.x * this.camera.scale - this.box.x}px,${this.camera.y + this.box.y * this.camera.scale - this.box.y}px) scale(${this.camera.scale})`;
  const overlay = this.root.querySelector<HTMLElement>('.overlay');
  if (!overlay || !this.draft) return;
  const byId = new Map(this.draft.catalog.devices.map(d => [d.id, d]));
  const markers = [...overlay.querySelectorAll<HTMLElement>('.marker')];
  // Groups depend only on the zoom level, not on panning: recompute when it changes.
  const key = `${this.editing}|${this.camera.scale.toFixed(5)}|${markers.map(m => m.dataset.id).join(',')}`;
  if (key !== this.groupsKey) {
    this.groupsKey = key;
    overlay.querySelectorAll('.cluster').forEach(node => node.remove());
    for (const marker of markers) marker.hidden = false;
    // In edit mode every device stays individually draggable.
    if (!this.editing) {
      const points = markers.flatMap(m => {
        const d = byId.get(m.dataset.id!);
        return d ? [{ id: d.id, ...this.screen(d.position) }] : [];
      });
      for (const group of clusterPoints(points, GROUP_DISTANCE)) {
        if (group.ids.length < 2) continue;
        if (group.ids.includes(this.selected ?? '')) continue;
        for (const id of group.ids)
          overlay.querySelector<HTMLElement>(`.marker[data-id="${CSS.escape(id)}"]`)!.hidden = true;
        const names = group.ids.map(id => byId.get(id)!.display.label);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'cluster';
        button.dataset.ids = group.ids.join(' ');
        button.dataset.active = String(group.ids.some(id => isActiveValue(this.runtime.states[id]?.value)));
        button.setAttribute(
          'aria-label',
          t('{count} dispositivos: {names}. Acercar para verlos.', {
            count: group.ids.length,
            names: names.join(', '),
          }),
        );
        button.title = names.join('\n');
        button.textContent = String(group.ids.length);
        overlay.append(button);
      }
    }
  }
  for (const marker of markers) {
    const d = byId.get(marker.dataset.id!);
    if (!d) continue;
    const point = this.screen(d.position);
    marker.classList.toggle('dim', this.currentRoom !== null && d.roomId !== this.currentRoom);
    // #94: the size follows the view and the zoom when the plan says so; else it stays fixed.
    const scale = symbolScale(
      this.roomView ? 'room' : 'house',
      this.camera.scale / (this.baseScale || 1),
      this.draft.symbolSizes,
      d,
    );
    if (scale === null) {
      marker.style.removeProperty('--hm-symbol-scale');
      marker.removeAttribute('data-scaled');
    } else {
      marker.style.setProperty('--hm-symbol-scale', String(scale));
      marker.setAttribute('data-scaled', '');
    }
    marker.style.left = `${point.x}px`;
    marker.style.top = `${point.y}px`;
  }
  this.positionAttached();
  for (const cluster of overlay.querySelectorAll<HTMLElement>('.cluster')) {
    const ids = cluster.dataset.ids!.split(' ');
    const points = ids.map(id => this.screen(byId.get(id)!.position));
    cluster.style.left = `${points.reduce((sum, p) => sum + p.x, 0) / points.length}px`;
    cluster.style.top = `${points.reduce((sum, p) => sum + p.y, 0) / points.length}px`;
  }
  const highlight = architecture?.querySelector<SVGSVGElement>(':scope > .room-highlight');
  if (!this.currentRoom) highlight?.remove();
  else if (this.svg && architecture && highlight?.dataset.room !== this.currentRoom) {
    highlight?.remove();
    const space = this.draft?.rooms.find(item => item.id === this.currentRoom);
    const next = space ? createSpaceHighlight(this.svg, space, this.box) : null;
    if (next) {
      next.dataset.room = this.currentRoom;
      architecture.append(next);
    }
  }
  this.positionEditor();
  this.renderNav();
  positionRoomLabels(this);
  this.renderZoneEdit();
}

export function refreshState(this: HomeManagerCard) {
  this.root.querySelectorAll<HTMLElement>('.marker').forEach(m => {
    const d = this.draft?.catalog.devices.find(d => d.id === m.dataset.id);
    if (!d) return;
    const state = this.runtime.states[d.id];
    const spec = symbolSpec(
      d,
      this._hass,
      Date.now(),
      state,
      this.feed.alertContext,
      this.feed.ruleResults,
      this.draft?.baseRules,
    );
    const confidence = state?.confidence ?? 'unknown';
    m.dataset.confidence = confidence;
    m.toggleAttribute('data-custom-color', !!spec.color);
    for (const theme of ['light', 'dark'] as const) {
      if (spec.color) m.style.setProperty('--hm-symbol-' + theme, spec.color[theme]);
      else m.style.removeProperty('--hm-symbol-' + theme);
    }
    m.dataset.active = String(!!spec.ring);
    m.dataset.archetype = spec.archetype;
    m.dataset.shape = spec.shape;
    m.dataset.link = spec.link ?? 'none';
    // Free size and background opacity (#93): only when chosen, so old plans look the same.
    if (spec.scale !== null) m.style.setProperty('--hm-symbol-scale', String(spec.scale));
    else m.style.removeProperty('--hm-symbol-scale');
    m.toggleAttribute('data-scaled', spec.scale !== null);
    if (spec.opacity !== null) m.style.setProperty('--hm-symbol-opacity', `${spec.opacity}%`);
    else m.style.removeProperty('--hm-symbol-opacity');
    m.toggleAttribute('data-opacity', spec.opacity !== null);
    m.dataset.highlight = String(spec.highlight);
    // 0.15 (mockup v18): what the look says about the device now.
    m.toggleAttribute('data-off', spec.look.off);
    m.dataset.kind = spec.look.kind;
    m.toggleAttribute('data-glow', spec.look.glow);
    m.toggleAttribute('data-small', spec.look.small);
    m.toggleAttribute('data-offline', spec.look.offline);
    m.toggleAttribute('data-icon-color', !!spec.look.iconColor);
    // Animations module (mockup v18): an effect when it turns on, another while it is on, a pulse
    // when its number changes. Settings › Appearance can stop them all (data-anim on the shell).
    const anim = animOf(d, this._hass);
    const on = animates(d, this._hass) && spec.look.active && !spec.look.offline;
    const wasOn = m.dataset.animState === 'on';
    m.dataset.animState = on ? 'on' : 'off';
    if (on && anim.while !== 'none') m.dataset.animWhile = anim.while;
    else delete m.dataset.animWhile;
    if (on && !wasOn && m.dataset.animSeen && anim.on !== 'none') {
      m.dataset.animOn = anim.on;
      setTimeout(() => delete m.dataset.animOn, 1200);
    }
    m.dataset.animSeen = '1';
    m.dataset.animSpeed = anim.speed;
    if (/^#[0-9a-fA-F]{6}$/.test(anim.color)) m.style.setProperty('--anim-c', anim.color);
    else m.style.removeProperty('--anim-c');
    const shownNumber = `${spec.look.inner?.text ?? ''}|${spec.look.tag?.text ?? ''}`;
    if (anim.change === 'pulse' && m.dataset.shown !== undefined && m.dataset.shown !== shownNumber) {
      m.setAttribute('data-pulse', '');
      setTimeout(() => m.removeAttribute('data-pulse'), 700);
    }
    m.dataset.shown = shownNumber;
    if (spec.look.iconColor) m.style.setProperty('--fx-icon', spec.look.iconColor);
    else m.style.removeProperty('--fx-icon');
    const visualColor = this.feed.ruleResults.find(
      result =>
        result.rule.symbols.includes(d.id) &&
        result.rule.color &&
        (result.rule.highlight || result.rule.level === 'indicator'),
    )?.rule.color;
    if (visualColor && /^#[0-9a-fA-F]{6}$/.test(visualColor)) m.style.setProperty('--hm-brand', visualColor);
    else m.style.removeProperty('--hm-brand');
    m.dataset.alert = spec.badge?.level ?? '';
    // F3 (mockup v18): how an active alert looks on this symbol, and «Simulate an alert».
    const look = d.display.alertLook ?? {};
    const simulated = this.simulating === d.id;
    if (simulated && !m.dataset.alert) m.dataset.alert = 'warning';
    m.toggleAttribute('data-sim', simulated);
    m.dataset.alertAnim = look.anim ?? 'halo';
    m.dataset.alertBorder = look.border === false ? 'off' : 'on';
    m.dataset.alertMark = look.mark ?? 'number';
    m.dataset.alertPlace = look.place ?? 'nw';
    for (const [key, name] of [
      ['crit', '--al-crit'],
      ['warn', '--al-warn'],
      ['info', '--al-info'],
    ] as const) {
      const color = look.colors?.[key];
      if (color && /^#[0-9a-fA-F]{6}$/.test(color)) m.style.setProperty(name, color);
      else m.style.removeProperty(name);
    }
    const main = m.querySelector('button.primary')!;
    const tap = spec.tap === 'control' ? tapControl(d) : null;
    const next = tap ? this.tapStep(d, tap) : -1;
    const availability = tap ? this.adapter?.getActionAvailability(tap.steps[next]?.actionId ?? '') : undefined;
    const gestureLabel = (gesture: 'tap' | 'hold') => {
      const choice = resolveGesture(d, gesture, this._hass);
      if (choice.action === 'control') {
        const control = controlsOf(d).find(c => c.id === choice.controlId);
        return control
          ? ['button', 'cycle'].includes(control.type)
            ? stepLabel(control, this.tapStep(d, control), this.draft)
            : control.label
          : t('Abrir su pantalla');
      }
      if (choice.action === 'legacy') return tap ? stepLabel(tap, next, this.draft) : d.display.label;
      return t(
        (
          {
            screen: 'Abrir su pantalla',
            panel: 'Abrir el control completo',
            native: 'Abrir panel avanzado',
            none: 'Nada',
            'more-info': 'Abrir la ficha de Home Assistant',
            navigate: 'Abrir una página de Home Assistant',
            url: 'Abrir un enlace o una app',
            choose: 'Elegir entre varias opciones',
          } as const
        )[choice.action],
      );
    };
    const action = gestureLabel('tap'),
      holdAction = gestureLabel('hold');
    // 0.15 (mockup v18): hovering says its name, and its state when Home Assistant knows it.
    const known = state?.value && !['unknown', 'unavailable'].includes(state.value);
    // What the symbol says under it («1,39 kW», «Cerrada») reads better than the raw state.
    const said = spec.look.tag?.text || (known ? stateText(state.value) : '');
    main.setAttribute('title', said ? `${d.display.label} · ${said}` : d.display.label);
    void availability;
    main.setAttribute(
      'aria-description',
      `${confidenceLabel(confidence)}: ${stateText(state?.value ?? 'unknown')}. ${t('Tocar: {action}. Mantener: {hold}. Menú contextual: control completo.', { action, hold: holdAction })}${spec.link === 'unlinked' ? ` ${t('Sin vincular.')}` : ''}`,
    );
    // A cycle shows the icon of the step it is in (for example on or off).
    const current = tap?.type === 'cycle' ? this.cycleCurrent(d, tap) : -1;
    const glyph = current >= 0 ? tap?.steps[current]?.icon : undefined;
    if (glyph && spec.body.icon) spec.body.icon = glyph;
    // Redraw only what changed: a plan with many symbols updates several times a second.
    const html = renderSymbol(spec);
    if (main.getAttribute('data-html-key') !== String(html.length) || (main as HTMLElement & { hmHtml?: string }).hmHtml !== html) {
      main.innerHTML = html;
      (main as HTMLElement & { hmHtml?: string }).hmHtml = html;
      main.setAttribute('data-html-key', String(html.length));
    }
    (main as HTMLElement).dataset.icon = spec.body.icon ?? '';
    // Keep selection reachable in edit mode; a tap that cannot run still opens the panel by holding.
    (main as HTMLButtonElement).disabled = false;
    for (const view of this.pins.get(d.id) ?? []) view.refresh();
  });
  const d = this.draft?.catalog.devices.find(d => d.id === this.selected);
  if (d && this.panel) {
    const s = this.runtime.states[d.id];
    if (s) this.panel.update(s);
  }
  this.updateShell();
}
