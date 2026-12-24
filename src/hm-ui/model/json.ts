/** Comparing and copying JSON values: what the model, the saving and the history share. */
export type Json = Record<string, unknown>;

export const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Whether two values are the same JSON: the order of an object's keys does not count, the order of a list does. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a).filter(k => a[k] !== undefined);
  return (
    keys.length === Object.keys(b).filter(k => b[k] !== undefined).length &&
    keys.every(k => Object.hasOwn(b, k) && sameJson(a[k], b[k]))
  );
}

export type Named = { id: string; name?: string };
/** What differs between two lists by id: each item, or, with '' as its id, the list as a whole when only its order does. */
export function itemChanges(
  a: readonly Named[],
  b: readonly Named[],
): { id: string; name: string; how: 'added' | 'removed' | 'changed' }[] {
  const before = new Map(a.map(x => [x.id, x]));
  const after = new Set(b.map(x => x.id));
  const changed = b.flatMap(x => {
    const was = before.get(x.id);
    if (was && sameJson(was, x)) return [];
    return [{ id: x.id, name: x.name ?? '', how: was ? ('changed' as const) : ('added' as const) }];
  });
  const removed = a.filter(x => !after.has(x.id));
  const out = [...changed, ...removed.map(x => ({ id: x.id, name: x.name ?? '', how: 'removed' as const }))];
  // only their order (or an id twice, which the schema refuses)
  return out.length || sameJson(a, b) ? out : [{ id: '', name: '', how: 'changed' }];
}
