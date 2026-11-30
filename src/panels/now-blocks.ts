import { getLanguage, t } from '../i18n/index.js';
import { automaticBlocks, configuredNow, panelBlocks, type NowBlock } from '../model/now-panel.js';
import type { NowSection } from '../model/now.js';
import type { VisualResult } from '../model/visual-rules.js';
import { personName } from '../model/names.js';
import { automationEntity } from '../integration/automations.js';
import { alertText } from '../ui/alert-components.js';
import { uiEscape as e, uiNotice } from '../ui/components.js';
import { alertRow, bigReading, climateTiles, nowEmpty, nowRow, shortcutButtons } from '../ui/now-cards.js';
import type { Configuration, Hass } from '../card/types.js';

/** 0.15 (mockup v18, P8 and A3): the body of each Now card, shared by everyday use and by
 * Settings › Now panel, so the editor shows exactly what the panel will show. */
export function nowBlockBodies(
  hass: Hass | undefined,
  draft: Configuration,
  sections: NowSection[],
  global: readonly VisualResult[],
  inRoom: boolean,
  blocks?: NowBlock[],
): { block: NowBlock; body: string }[] {
  const card = { _hass: hass, currentRoom: inRoom ? 'room' : null };
  const configured = blocks ?? panelBlocks(draft);
  const list: NowBlock[] = configured ?? automaticBlocks();
  const custom = configuredNow({ ...draft, nowPanels: { home: list } }, card._hass, sections) ?? [];
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(getLanguage() === 'es' ? 'es' : 'en', {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
return custom.flatMap(section => {
    const block = section.block;
    const rows = section.rows;
    let body = '';
    switch (block.type) {
      case 'alerts': {
        const list = rows.map(row => alertRow(row, row.alert ? alertText(row.alert) : (row.value ?? '')));
        if (!block.devices)
          list.push(
            ...global.map(result =>
              alertRow(
                {
                  id: result.alert.deviceId,
                  name: result.rule.name,
                  icon: 'mdi:bell-outline',
                  tone: result.rule.level === 'alert' ? 'alert' : 'warning',
                },
                result.value ?? alertText(result.alert),
              ),
            ),
          );
        body = list.length ? list.join('') : nowEmpty(t('Nada para revisar'));
        break;
      }
      case 'climate': {
        const shown = block.rooms
          ? rows.filter(row => block.rooms!.includes(draft.catalog.devices.find(d => d.id === row.id)?.roomId ?? ''))
          : rows;
        body = shown.length ? climateTiles(shown) : nowEmpty(t('Sin sensores en este espacio'));
        break;
      }
      case 'energy': {
        const sorted = [...rows].sort((x, y) => (y.watts ?? -1) - (x.watts ?? -1));
        // The whole home's meter: one with no space, or else the biggest reading when it is at least
        // the rest together (a meter in the kitchen's board reads the whole home).
        const biggest = sorted[0];
        const others = sorted.slice(1).reduce((sum, row) => sum + (row.watts ?? 0), 0);
        const main = card.currentRoom
          ? undefined
          : (sorted.find(row => row.roomless && row.watts !== null) ??
            (biggest?.watts != null && biggest.watts >= others ? biggest : undefined));
        const rest = sorted.filter(row => row !== main);
        const total = main?.watts ?? rest.reduce((sum, row) => sum + (row.watts ?? 0), 0);
        const top = block.top === 'all' ? rest : rest.slice(0, typeof block.top === 'number' ? block.top : 3);
        if (!rows.length) {
          body = nowEmpty(t('Nada consume en este espacio'));
          break;
        }
        const big =
          total >= 1000 ? [number(total / 1000, 2), t('kW ahora')] : [number(Math.round(total)), t('W ahora')];
        body =
          (main || rest.some(row => row.watts !== null)
            ? bigReading(main?.id ?? rest[0].id, big[0], big[1], main?.entityId, block.period)
            : '') + top.map(row => nowRow(row, row.value ?? '')).join('');
        break;
      }
      case 'active':
        body = rows.length ? rows.map(row => nowRow(row)).join('') : nowEmpty(t('Todo apagado'));
        break;
      case 'shortcut': {
        if (block.deviceId || block.roomId) {
          const row = rows[0];
          body = shortcutButtons([
            {
              attr: block.deviceId ? `data-action="device" data-key="${e(block.deviceId)}"` : `data-now-room="${e(block.roomId!)}"`,
              name: row?.name ?? t('Referencia no disponible'),
              icon: row?.icon ?? 'mdi:open-in-new',
            },
          ]);
          break;
        }
        const chosen = block.automations?.map(entityId => ({ entityId, icon: 'mdi:star-outline', id: entityId }));
        const pinned = (draft.pinnedAutomations ?? []).flatMap(pin => {
          const entityId = automationEntity(card._hass, pin.id);
          return entityId ? [{ entityId, icon: pin.icon, id: pin.id }] : [];
        });
        const items = (chosen ?? pinned)
          .filter(item => card._hass?.states[item.entityId])
          .map(item => ({
            attr: `data-run-automation="${e(item.entityId)}"`,
            name: personName(card._hass?.states[item.entityId]?.attributes?.friendly_name, item.id),
            icon: item.icon,
          }));
        // The automatic panel leaves the shortcuts out until there is one (★ in Settings › Automations).
        if (!items.length && !configured) return [];
        body = items.length ? shortcutButtons(items) : nowEmpty(t('Elegí qué accesos mostrar'));
        break;
      }
      case 'reading': {
        const row = rows[0];
        if (!row) {
          body = nowEmpty(t('Elegí qué lecturas mostrar'));
          break;
        }
        const [value, ...unit] = (row.value ?? '').split(' ');
        body = bigReading(row.id, value, [unit.join(' '), row.name].filter(Boolean).join(' · '), block.readings?.[0]);
        break;
      }
      case 'readings':
        body = rows.length ? rows.map(row => nowRow(row)).join('') : nowEmpty(t('Elegí qué lecturas mostrar'));
        break;
      case 'control':
        body = `<div class="now-control" data-device="${e(block.deviceId ?? '')}" data-control-id="${e(block.controlId ?? '')}"></div>`;
        break;
    }
    return [{ block, body: (section.missing ? uiNotice(t('Referencia no disponible'), 'warning') : '') + body }];
  });
}
