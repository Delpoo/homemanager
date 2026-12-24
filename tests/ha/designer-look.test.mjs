import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { assertControlLayout, BUTTON_FUNCTIONS } from '../../src/ha/validation.mjs';
const cases = JSON.parse(readFileSync(new URL('../fixtures/designer-look.json', import.meta.url)));
const shared = JSON.parse(readFileSync(new URL('../fixtures/app-schema/limits.json', import.meta.url)));
const catalog = JSON.parse(readFileSync(new URL('../../schemas/catalog.schema.json', import.meta.url)));
const ajv = new Ajv({ strict: true, strictTypes: false });
addFormats(ajv);
const schema = ajv.compile(catalog.$defs.device.properties.bindings.properties.layout);

test('the designer look and behaviour is checked the same way as in Home Assistant (piece_look.py)', () => {
  for (const layout of cases.valid) {
    const before = structuredClone(layout);
    assert.doesNotThrow(() => assertControlLayout(layout), JSON.stringify(layout));
    assert.equal(schema(layout), true, JSON.stringify(schema.errors));
    assert.deepEqual(layout, before);
  }
  for (const layout of cases.invalid) assert.throws(() => assertControlLayout(layout), JSON.stringify(layout));
});

test('a waiting button may have exactly the functions Home Assistant accepts (is_button_function in app_validation.py)', () => {
  // the lists test_app_validation.py runs over is_button_function, and app-schema.test.mjs over isButtonFunction
  const { catalogue, rfRoles, valid, invalid } = shared.functions;
  const canvas = fn => [
    {
      ...{ id: 'grid', type: 'canvas', x: 0, y: 0, w: 3, h: 6, buttons: [], label: null, icon: null },
      wanted: [{ id: 'w-1', name: 'Uno', fn }],
    },
  ];
  assert.ok(valid.includes('rooms.dining-room'));
  for (const fn of [...valid, ...Object.values(rfRoles).flatMap(Object.values)])
    assert.doesNotThrow(() => assertControlLayout(canvas(fn)), fn);
  for (const fn of [...invalid, null, 1, true, ['power'], { power: 1 }])
    assert.throws(() => assertControlLayout(canvas(fn)), /invalid wanted/, JSON.stringify(fn));
  // every function by its bare id and with each part of any function, against the rule itself
  assert.deepEqual(BUTTON_FUNCTIONS, catalogue);
  const parts = new Set(Object.values(catalogue).flatMap(([, own]) => own));
  for (const [id, [kind, own]] of Object.entries(catalogue)) {
    const bare = ['toggle', 'action', 'value', 'options'].includes(kind);
    assert[bare ? 'doesNotThrow' : 'throws'](() => assertControlLayout(canvas(id)), id);
    for (const part of parts) {
      const level = kind === 'value' && /^[0-9]+$/.test(part);
      const room = id === 'rooms' && /^[a-z0-9]+$/.test(part);
      const ok = own.includes(part) || level || room;
      assert[ok ? 'doesNotThrow' : 'throws'](() => assertControlLayout(canvas(`${id}.${part}`)), `${id}.${part}`);
    }
  }
});
