/**
 * Ids the interface makes inside one home (docs/hm-ui-model.md, «Ids»). They replace the mockup's counters
 * (`BID`, `'b' + BID++`) and its random piece ids: every id follows the formats of docs/app-schema.md and is
 * unique in the home it is made for. Pure functions: `taken` is what the home already uses, `random` the
 * source of the random part (Math.random by default; tests pass their own).
 */

/** Ids of the home: lowercase letters and digits, words joined by one `-` (docs/app-schema.md). */
export const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Symbol ids, and server ids (buttons, design pieces): `_` and `-` allowed, 64 at most. */
export const SYMBOL_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export type Random = () => number;

const LETTERS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ø: 'o',
  Ø: 'O',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'TH',
  ı: 'i',
  ħ: 'h',
  Ħ: 'H',
};

/** A text without its accents, `ß`, `ø`, `ł`… written with plain letters (as tests/fixtures/app-schema/make.mjs). */
export const plainLetters = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ßæÆœŒøØłŁđĐðÐþÞıħĦ]/g, c => LETTERS[c] ?? c);

/**
 * `base` if free, else `base-2`, `base-3`… with `base` cut so the whole id stays within `max` characters
 * (and no `-` or `_` is left before the number).
 */
export function uniqueId(base: string, taken: Iterable<string>, max = 64): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let n = 2; ; n++) {
    const tail = `-${n}`;
    const id = `${base.slice(0, max - tail.length).replace(/[-_]+$/, '')}${tail}`;
    if (!set.has(id)) return id;
  }
}

/** A plain id from any text: `Office AC` → `office-ac`, `climate_ac` → `climate-ac`; `fallback` if nothing is left. */
export function slugId(text: string, fallback = 'item'): string {
  const id = plainLetters(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return id || fallback;
}

/**
 * A new symbol's id (docs/app-schema.md, «The symbol's id»): the main entity's object id, else the name in
 * lowercase without accents, spaces as `-`, every other character outside `a-z 0-9 _ -` dropped; no `-` or `_`
 * first or last; cut to 64; `symbol` if nothing is left; `-2`, `-3`… if taken. Same rule as `symbolId` of
 * tests/fixtures/app-schema/make.mjs.
 */
export function symbolIdFor(entity: string, name: string, taken: Iterable<string> = []): string {
  const raw = entity ? (entity.split('.')[1] ?? '') : plainLetters(name).toLowerCase().replace(/\s/g, '-');
  const base =
    raw
      .replace(/[^a-z0-9_-]/g, '')
      .replace(/^[-_]+/, '')
      .slice(0, 64)
      .replace(/[-_]+$/, '') || 'symbol';
  return uniqueId(base, taken);
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** `length` random lowercase letters and digits. */
export function randomPart(random: Random = Math.random, length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(random() * ALPHABET.length) % ALPHABET.length];
  return out;
}

/** `<prefix>-<random>` that nobody in `taken` uses (`b-7k2m9q`). */
export function randomId(prefix: string, taken: Iterable<string>, random: Random = Math.random): string {
  const set = new Set(taken);
  for (let i = 0; i < 1000; i++) {
    const id = `${prefix}-${randomPart(random)}`;
    if (!set.has(id)) return id;
  }
  return uniqueId(`${prefix}-${randomPart(random)}`, set);
}

/**
 * A block's id (docs/app-schema.md, «Panels»): a template's block is `t-<type>` (`t-chart-2` for a second chart
 * of one template), a block added from the catalogue `b-<random>`. `taken` is every block id of the home, so the
 * id is unique in the home and therefore in its panel.
 */
export function blockIdFor(
  type: string,
  taken: Iterable<string>,
  from: 'template' | 'catalogue',
  random: Random = Math.random,
): string {
  return from === 'template' ? uniqueId(`t-${slugId(type, 'block')}`, taken) : randomId('b', taken, random);
}

/**
 * A design piece's id (a server id): its function in lowercase words joined by `-` (`power`, `acMode` →
 * `ac-mode`), `-2`… for a second piece of one function. The mockup made `power_ab12c` at random; a stable id
 * lets a side piece or an `@piece` gesture of the home name the piece of a design built from a template.
 */
export function pieceIdFor(fn: string, taken: Iterable<string>): string {
  const base = SYMBOL_ID.test(fn) ? fn : slugId(fn, 'piece');
  return uniqueId(base, taken);
}

/**
 * A control's id without its kind (`ir:study-ac` → `study-ac`): the key of the parts' tables that go by control
 * (`CONFIRM`, `REMOTE_AREA`, `REMOTE_KIND`), which the world keeps by the mockup's remote ids.
 */
export const bareControlId = (id: string): string => id.replace(/^(rf|ir|hm):/, '');
