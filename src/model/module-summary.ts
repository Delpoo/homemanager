import { ANIM_ON, ANIM_WHILE, animOf } from './animations.js';
import type { ModuleId } from './modules.js';
import type { ModelDevice } from './types.js';
import type { GestureBinding } from './gestures.js';

/** One line under each module card (#71), as a translation key and its values: the
 * editor translates it, so the model stays free of the UI layers. */
export interface Summary {
  key: string;
  vars?: Record<string, string | number>;
}
export interface SummaryContext {
  /** Rules (and kept warnings) that affect this symbol. */
  rules: number;
  /** A control's name, for gestures that run one. */
  controlLabel: (id: string) => string | undefined;
  /** 0.15: pieces of a Home Assistant device's full control, when it has no control of its own. */
  fullControl?: number;
  /** The data the symbol shows by itself while its list is automatic. */
  autoIndicators?: { type: string }[];
}

/** What a module adds, for the + Agregar list (mockup 3). */
export const MODULE_PURPOSE: Record<ModuleId, string> = {
  device: 'Lo conecta a un dispositivo de Home Assistant y a sus lecturas.',
  indicators: 'Muestra valores en el símbolo, como temperatura o batería.',
  gestures: 'Decide qué pasa al tocarlo y al mantenerlo pulsado.',
  anim: 'Cómo se mueve el símbolo cuando el aparato se prende.',
  control: 'Arma los botones y deslizadores de su control completo.',
  pinned: 'Pone atajos de su control junto al símbolo.',
  native: 'Abre un panel propio de Home Assistant.',
  rules: 'Las alertas que avisan o lo resaltan.',
};
export const MODULE_ICONS: Record<ModuleId, string> = {
  device: 'mdi:link-variant',
  indicators: 'mdi:gauge',
  gestures: 'mdi:gesture-tap',
  anim: 'mdi:creation',
  control: 'mdi:remote',
  pinned: 'mdi:pin-outline',
  native: 'mdi:view-list-outline',
  rules: 'mdi:bell-outline',
};

function gestureName(binding: GestureBinding | undefined, context: SummaryContext, fallback: string): Summary {
  // 0.15 (mockup v18): nothing chosen (or an old «null») reads «Automatic».
  void fallback;
  if (binding === undefined || binding === null) return { key: 'Automático' };
  if (typeof binding === 'string') return { key: '{name}', vars: { name: context.controlLabel(binding) ?? binding } };
  switch (binding.action) {
    case 'control':
      return { key: '{name}', vars: { name: context.controlLabel(binding.controlId ?? '') ?? '—' } };
    case 'screen':
      return { key: 'pantalla' };
    case 'panel':
      return { key: 'control completo' };
    case 'native':
      return { key: 'panel avanzado' };
    default:
      return { key: 'nada' };
  }
}

export function moduleSummary(id: ModuleId, device: ModelDevice, context: SummaryContext): Summary | Summary[] {
  const b = device.bindings;
  switch (id) {
    case 'device': {
      if (!b.entityId && !b.deviceId) return { key: 'Sin vincular' };
      const readings = new Set([...(b.entityId ? [b.entityId] : []), ...(b.readings ?? [])]).size;
      return readings === 1 ? { key: '1 lectura' } : { key: '{count} lecturas', vars: { count: readings } };
    }
    case 'indicators': {
      // F2: the kinds of data on the symbol, in order («Ring · Text · LED»), or Automatic.
      const list = ((device.display as { indicators?: { type: string; hidden?: boolean }[] }).indicators ?? []).filter(
        item => !item.hidden,
      );
      const shown = list.length ? list : (context.autoIndicators ?? []);
      if (!shown.length) return { key: 'Automático' };
      const names: Record<string, string> = {
        text: 'Texto',
        number: 'Texto',
        badge: 'Globo con número',
        ring: 'Anillo',
        fill: 'Relleno',
        border: 'Borde',
        led: 'LED',
        icon: 'Color del ícono',
      };
      return shown.flatMap((item, index) => [...(index ? [{ key: '·' }] : []), { key: names[item.type] ?? item.type }]);
    }
    case 'anim': {
      const anim = animOf(device);
      const on = ANIM_ON.find(item => item[0] === anim.on)?.[1] ?? 'Nada';
      const during = ANIM_WHILE.find(item => item[0] === anim.while)?.[1] ?? 'Nada';
      return [{ key: on }, { key: '·' }, { key: during }];
    }
    case 'gestures':
      return [
        { key: 'Tocar:' },
        gestureName(b.tap, context, 'pantalla'),
        { key: '· Mantener:' },
        gestureName(b.hold, context, 'control completo'),
      ];
    case 'control': {
      // 0.14 · N: the learned remotes and Home Assistant's own buttons all count, and the pieces on the plan.
      // A Home Assistant full control counts its own controls (it wins over old buttons).
      const count =
        context.fullControl || (b.controls?.length ?? 0) + (b.remoteId ? 1 : 0) + (b.irRemoteId ? 1 : 0);
      const pinned = device.display.attached?.length ?? 0;
      const first: Summary =
        count === 1
          ? { key: '1 control' }
          : count
            ? { key: '{count} controles', vars: { count } }
            : { key: 'Sin controles' };
      return pinned ? [first, { key: '· {count} en el plano', vars: { count: pinned } }] : first;
    }
    case 'pinned': {
      const count = device.display.pinned?.length ?? 0;
      return count === 1
        ? { key: '1 atajo' }
        : count
          ? { key: '{count} atajos', vars: { count } }
          : { key: 'Sin atajos' };
    }
    case 'native':
      return { key: b.advancedPopupId ? 'Panel elegido' : 'Sin panel' };
    case 'rules':
      return context.rules === 1
        ? { key: '1 alerta lo usa' }
        : context.rules
          ? { key: '{count} alertas lo usan', vars: { count: context.rules } }
          : { key: 'Ninguna alerta lo usa' };
  }
}
