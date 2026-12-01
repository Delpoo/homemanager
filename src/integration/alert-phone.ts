import type { Hass } from '../card/types.js';
import type { VisualRule } from '../model/visual-rules.js';
import { ALERT_PHONE_PREFIX, alertPhonePlan } from '../model/alert-phone.js';

/** 0.15: after the plan is saved, the alerts that notify a phone are written as Home Assistant
 * automations (and the ones that no longer do are removed). Only an administrator can; nothing
 * is sent. Returns how many it could not write, so the card can say so. */
export async function syncAlertPhones(hass: Hass | undefined, rules: readonly VisualRule[]): Promise<number> {
  if (!hass?.callApi || hass.user?.is_admin !== true) return 0;
  const call = hass.callApi.bind(hass);
  const existing = Object.values(hass.states)
    .map(entity => String(entity.attributes?.id ?? ''))
    .filter(id => id.startsWith(ALERT_PHONE_PREFIX));
  const { write, remove } = alertPhonePlan(rules, existing);
  let failed = 0;
  for (const automation of write) {
    try {
      // Unchanged automations are not written again (writing reloads every automation).
      const current = existing.includes(automation.id)
        ? await call('GET', `config/automation/config/${encodeURIComponent(automation.id)}`).catch(() => null)
        : null;
      if (current && JSON.stringify(current) === JSON.stringify(automation)) continue;
      await call('POST', `config/automation/config/${encodeURIComponent(automation.id)}`, automation);
    } catch {
      failed++;
    }
  }
  for (const id of remove)
    try {
      await call('DELETE', `config/automation/config/${encodeURIComponent(id)}`);
    } catch {
      failed++;
    }
  return failed;
}
