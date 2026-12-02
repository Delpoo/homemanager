import { buildCatalog, fromHa23, setCatalog, timerCall, type Auto, type Timer, type TimerPick } from './autos-model.js';
import { traceOk, type Trace } from './autos.js';
import { AUTOMATION_PREFIX } from '../model/automations.js';
import type { AutoRow, BlocksApi } from './panel-blocks.js';
import type { Hass } from '../card/types.js';

/** HomeManager's automations and running timers as Now's blocks need them, read from Home Assistant:
 * the automations once (and again when one appears, goes or Now opens again), the timers as HA pushes them. */
export class LiveAutos {
  private hass?: Hass;
  private list: { u: Auto; id: string }[] | null = null;
  private ids: string | null = null;
  private loading = false;
  private loadedAt = 0;
  private timers: Timer[] | null = null;
  private timersOff?: () => void;
  private timersAsked = false;
  private pins: string[] = [];
  /** Called when something the blocks show changed. */
  onChange?: () => void;
  /** «In Now» (★) belongs to the plan: whoever shows the blocks decides what it changes. */
  onStar?: (id: string, on: boolean) => void;
  openAutos?: () => void;
  toast: (text: string) => void = () => undefined;

  update(hass: Hass | undefined, pins: string[]): void {
    this.hass = hass;
    this.pins = pins;
    const ids = this.haIds().join(',');
    if (hass && ids !== this.ids && !this.loading) void this.load(ids);
    this.watchTimers();
  }
  /** Now opened again: what was edited meanwhile shows (at most every 10 s). */
  refresh(): void {
    if (this.hass && !this.loading && Date.now() - this.loadedAt > 10000) void this.load(this.haIds().join(','));
  }
  stop(): void {
    this.timersOff?.();
    this.timersOff = undefined;
    this.timersAsked = false;
  }
  private haIds(): string[] {
    return Object.entries(this.hass?.states ?? {})
      .filter(([entityId, e]) => entityId.startsWith('automation.') && String(e.attributes?.id ?? '').startsWith(AUTOMATION_PREFIX))
      .map(([entityId, e]) => entityId + '=' + String(e.attributes.id))
      .sort();
  }
  private entityOf(id: string): string | null {
    for (const [entityId, e] of Object.entries(this.hass?.states ?? {})) if (entityId.startsWith('automation.') && e.attributes?.id === id) return entityId;
    return null;
  }
  private async load(ids: string): Promise<void> {
    const hass = this.hass;
    this.ids = ids;
    if (!hass?.callApi) {
      this.list = [];
      this.onChange?.();
      return;
    }
    this.loading = true;
    const read = await Promise.all(
      ids
        .split(',')
        .filter(Boolean)
        .map(async pair => {
          const id = pair.slice(pair.indexOf('=') + 1);
          try {
            const u = fromHa23(await hass.callApi!('GET', `config/automation/config/${encodeURIComponent(id)}`));
            return u ? { u, id } : null;
          } catch {
            return null;
          }
        }),
    );
    this.list = read.filter((x): x is { u: Auto; id: string } => !!x).sort((a, b) => a.u.name.localeCompare(b.u.name));
    this.loading = false;
    this.loadedAt = Date.now();
    this.onChange?.();
  }
  private watchTimers(): void {
    const connection = this.hass?.connection;
    if (this.timersAsked || !connection?.subscribeMessage) return;
    this.timersAsked = true;
    connection
      .subscribeMessage(
        m => {
          const timers = (m as { timers?: unknown } | null)?.timers;
          this.timers = Array.isArray(timers) ? (timers as Timer[]) : [];
          this.onChange?.();
        },
        { type: 'homemanager/timers/subscribe' },
      )
      .then(
        off => (this.timersOff = off),
        () => {
          this.timers = [];
          this.onChange?.();
        },
      );
  }
  private fail(e: unknown): void {
    this.toast(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e));
  }
  /** What the blocks read and do. */
  api(): BlocksApi {
    const hass = this.hass;
    setCatalog(buildCatalog(hass));
    const autos: AutoRow[] | null = this.list
      ? this.list.map(({ u, id }) => {
          const entityId = this.entityOf(id);
          return { u, entityId, on: !!entityId && hass?.states[entityId]?.state === 'on', star: this.pins.includes(id) };
        })
      : null;
    return {
      autos,
      run: async id => {
        const entityId = this.entityOf(id);
        if (!entityId || !this.hass?.callService) throw new Error('—');
        const start = Date.now() - 2000;
        await this.hass.callService('automation', 'trigger', { skip_condition: true }, { entity_id: entityId });
        return { start };
      },
      trace: async (id, since) => {
        if (!this.hass?.callWS) return null;
        const all = (await this.hass.callWS<Trace[]>({ type: 'trace/list', domain: 'automation', item_id: id })) ?? [];
        const t = all.find(x => Date.parse(x.timestamp?.start ?? '') >= since);
        return t ? { done: t.state !== 'running', ok: traceOk(t) } : null;
      },
      setOn: (id, on) => {
        const entityId = this.entityOf(id);
        if (!entityId || !this.hass?.callService) return;
        this.hass.callService('automation', on ? 'turn_on' : 'turn_off', {}, { entity_id: entityId }).catch(e => this.fail(e));
      },
      setStar: (id, on) => this.onStar?.(id, on),
      openAutos: () => this.openAutos?.(),
      timers: this.timers,
      startTimer: async (p: TimerPick) => {
        if (!this.hass?.callWS) return;
        try {
          await this.hass.callWS({ type: 'homemanager/timers/start', ...timerCall(p) });
        } catch (e) {
          this.fail(e);
        }
      },
      cancelTimer: id => {
        if (this.timers) this.timers = this.timers.filter(t => t.id !== id);
        this.onChange?.();
        this.hass?.callWS?.({ type: 'homemanager/timers/cancel', timer_id: id }).catch(e => this.fail(e));
      },
      toast: text => this.toast(text),
    };
  }
}
