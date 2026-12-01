import type { VisualRule } from './visual-rules.js';

/** 0.15 (mockup v18): «Avisar al teléfono». An alert that names a phone becomes an ordinary Home
 * Assistant automation, so the phone hears it with the app closed. HomeManager writes it when the
 * plan is saved and removes it when the alert stops naming a phone; it never sends commands. */

export const ALERT_PHONE_PREFIX = 'homemanager_alert_';
/** A notify service of Home Assistant's companion app («mobile_app_…»), by its plain name. */
export const PHONE_SERVICE = /^[a-z0-9_]{1,80}$/;

export interface AlertAutomation {
  id: string;
  alias: string;
  description: string;
  mode: 'single';
  triggers: Record<string, unknown>[];
  conditions: never[];
  actions: Record<string, unknown>[];
}

/** Text that goes into a notification: no template braces from a name someone typed. */
const plain = (text: string) => text.replace(/[{}%#]/g, '').trim();

/** The automation for one alert, or null when it names no phone (or cannot be built). */
export function alertAutomation(rule: VisualRule): AlertAutomation | null {
  if (!rule.enabled || !rule.phone || !PHONE_SERVICE.test(rule.phone) || !rule.sources.length) return null;
  const binary = rule.sources[0].reading.startsWith('binary_sensor.');
  const wait = rule.forMinutes ? { for: { minutes: rule.forMinutes } } : {};
  const triggers = rule.sources.map(source =>
    binary
      ? { trigger: 'state', entity_id: source.reading, to: rule.state ?? 'on', ...wait }
      : {
          trigger: 'numeric_state',
          entity_id: source.reading,
          ...(rule.above !== undefined ? { above: rule.above } : {}),
          ...(rule.below !== undefined ? { below: rule.below } : {}),
          ...wait,
        },
  );
  if (!binary && rule.above === undefined && rule.below === undefined) return null;
  const name = plain(rule.name) || 'HomeManager';
  return {
    id: ALERT_PHONE_PREFIX + rule.id,
    alias: `HomeManager · ${name}`,
    description: 'HomeManager: avisa al teléfono cuando salta esta alerta. Se cambia desde HomeManager.',
    mode: 'single',
    triggers,
    conditions: [],
    actions: [
      {
        action: `notify.${rule.phone}`,
        data: {
          title: 'HomeManager',
          message: `${name} · {{ trigger.to_state.name }}: {{ trigger.to_state.state }} {{ trigger.to_state.attributes.unit_of_measurement | default('') }}`,
        },
      },
    ],
  };
}

/** What has to change in Home Assistant: the automations to write and the ones to remove. */
export function alertPhonePlan(
  rules: readonly VisualRule[],
  existing: readonly string[],
): { write: AlertAutomation[]; remove: string[] } {
  const write = rules.map(alertAutomation).filter((item): item is AlertAutomation => !!item);
  const wanted = new Set(write.map(item => item.id));
  return { write, remove: existing.filter(id => id.startsWith(ALERT_PHONE_PREFIX) && !wanted.has(id)) };
}

/** 0.15: the phones Home Assistant can notify (its companion app's services), by name. */
export function phonesOf(services: Record<string, Record<string, unknown>> | undefined): [string, string][] {
  return Object.keys(services?.notify ?? {})
    .filter(name => /^mobile_app_[a-z0-9_]{1,69}$/.test(name))
    .sort()
    .map(name => [name, name.slice('mobile_app_'.length).replace(/_/g, ' ')]);
}
