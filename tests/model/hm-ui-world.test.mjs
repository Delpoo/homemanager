// What changes in Home Assistant while the interface is open (`replaceWorld`, docs/hm-ui-model.md «Home Assistant's
// changes»): only who listens to what changed is told, and nothing edited here is lost. Every name is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KEYS, createModel } from '../../.work/hm-ui/model/model.js';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const DEMO = read('world-demo.json');
const HA = read('world-demo-ha.json');
const copy = v => JSON.parse(JSON.stringify(v));

const piece = (id, more = {}) => ({ id, fn: 'power', plan: { on: false }, ...more });
const design = (...ids) => ({ controls: ids.map(id => piece(id)), canvas: { cols: 4 }, tmpl: 'light' });
const LAMP = 'rf:desk-light';
const world = () => {
  const ha = copy(HA);
  ha.areas = { lounge: { name: 'Lounge' }, attic: { name: 'Attic' } };
  ha.controls[LAMP] = { ...ha.controls[LAMP], name: 'Desk remote', design: design('a', 'b'), updatedAt: 't1' };
  ha.controls['ir:desk-light'] = { buttons: [], pieces: [], design: design('z'), updatedAt: 't1' };
  return { home: copy(DEMO), ha, images: {} };
};
/** A model and what each of its subscribers is told; `tell` changes the world's Home Assistant and gives who heard. */
function open(start = world()) {
  const model = createModel(start);
  let heard = [];
  const keys = [
    ...['home', 'select', 'panels', 'states', 'registry', 'controls', 'areas', 'equipment', 'images'].map(k => KEYS[k]),
    ...start.home.symbols.map(s => KEYS.symbol(s.id)),
    ...Object.keys(start.ha.controls).map(KEYS.control),
    ...Object.keys(start.ha.states).map(KEYS.entity),
  ];
  for (const key of keys) model.subscribe(key, () => heard.push(key));
  const tell = change => {
    const ha = copy(model.ha());
    change(ha);
    heard = [];
    model.replaceWorld({ ha });
    return heard.splice(0).sort();
  };
  return { model, tell, heard: () => heard.splice(0).sort() };
}

test('a world that says the same tells no one, and neither does a state written again with a new time', () => {
  const { model, tell } = open();
  const ficha = model.ficha('lounge-ac');
  assert.deepEqual(
    tell(() => {}),
    [],
  );
  assert.deepEqual(
    tell(ha => (ha.states['climate.lounge_ac'].last_updated = 'later')),
    [],
  );
  assert.equal(model.ficha('lounge-ac'), ficha, 'the Ficha keeps its object');
});

test('one sensor tells its own subscribers and the symbols that show it, and nobody else', () => {
  const { model, tell } = open();
  assert.deepEqual(
    tell(ha => (ha.states['sensor.hall_temperature'].state = '31.5')),
    ['entity:sensor.hall_temperature', 'states', 'symbol:hall-climate'],
  );
  const row = Object.values(model.readTable('hall-climate')).find(r => r.entity === 'sensor.hall_temperature');
  assert.equal(row.v, 31.5);
  tell(ha => (ha.states['sensor.hall_temperature'].attributes.unit_of_measurement = '°F'));
  const inF = Object.values(model.readTable('hall-climate')).find(r => r.entity === 'sensor.hall_temperature');
  assert.equal(inF.u, '°F', 'in the unit Home Assistant gives it in, not the product’s');
  // one that no symbol shows, one that appears and one that leaves
  assert.deepEqual(
    tell(ha => (ha.states['sensor.loose'] = { state: '1', attributes: {} })),
    ['states'],
  );
  assert.deepEqual(
    tell(ha => delete ha.states['switch.boiler']),
    ['entity:switch.boiler', 'states', 'symbol:boiler'],
  );
});

test('a sensor that only a data item or the state’s own sensor names still tells its symbol', () => {
  const start = world();
  const [fridge, mop] = ['fridge', 'mop'].map(id => start.home.symbols.find(s => s.id === id));
  fridge.data = [{ ...copy(start.home.symbols[0].data[0]), id: 'd1', source: { entity: 'sensor.a', attribute: '' } }];
  mop.stateSource = { ...mop.stateSource, sensor: 'sensor.b' };
  const { tell } = open(start);
  assert.deepEqual(
    tell(ha => (ha.states['sensor.a'] = { state: '1', attributes: {} })),
    ['states', 'symbol:fridge'],
  );
  assert.deepEqual(
    tell(ha => (ha.states['sensor.b'] = { state: '1', attributes: {} })),
    ['states', 'symbol:mop'],
  );
});

test('a renamed area tells the symbols whose place it is; a space’s own name wins over it', () => {
  const start = world();
  start.home.symbols.find(s => s.id === 'boiler').space = '';
  start.ha.registry['switch.boiler'] = { area_id: 'attic' };
  start.ha.registry['climate.lounge_ac'] = { area_id: 'lounge' };
  const { model, tell } = open(start);
  assert.equal(model.placeOf('boiler'), 'Attic');
  assert.deepEqual(
    tell(ha => ((ha.areas.attic.name = 'Loft'), (ha.areas.lounge.name = 'Salon'))),
    ['areas', 'symbol:boiler'],
  );
  assert.equal(model.placeOf('boiler'), 'Loft');
  assert.deepEqual(
    tell(ha => (ha.registry['switch.boiler'] = { area_id: 'lounge' })),
    ['entity:switch.boiler', 'registry', 'symbol:boiler'],
  );
  assert.equal(model.placeOf('boiler'), 'Salon');
});

test('a control tells its own subscribers and its symbols: a new name shows in the Ficha, a new button gets its key', () => {
  const start = world();
  const fan = 'rf:ceiling-fan';
  start.home.symbols.find(s => s.id === 'ceiling-fan').controls.push('ir:den-ac');
  const { model, tell } = open(start);
  model.ficha('ceiling-fan');
  assert.deepEqual(
    tell(ha => (ha.controls[fan].name = 'Fan remote')),
    [`control:${fan}`, 'controls', 'symbol:ceiling-fan'],
  );
  assert.equal(model.nameOf(fan), 'Fan remote');
  const shown = JSON.stringify(model.ficha('ceiling-fan').links);
  assert.ok(shown.includes('Fan remote'), shown);
  assert.equal(model.resolveKey('ceiling-fan', 'direction'), null);
  const button = { id: 'turn', fn: 'direction', part: '', partKind: '', partEntity: '', hasSignal: true };
  tell(ha => ha.controls[fan].buttons.push(button));
  assert.equal(model.resolveKey('ceiling-fan', 'direction')?.button, 'turn');
  assert.deepEqual(
    tell(ha => (ha.controls['hm:new'] = { buttons: [], pieces: [] })),
    ['controls'],
  );
});

test('equipment and images tell their own; an unknown part stays as it was', () => {
  const { model, tell, heard } = open();
  assert.deepEqual(
    tell(ha => (ha.equipment[0].on = !ha.equipment[0].on)),
    ['equipment'],
  );
  const { states } = model.ha();
  model.replaceWorld({ images: { abc: 'data:1' } });
  assert.deepEqual(heard(), ['images']);
  assert.equal(model.images().abc, 'data:1');
  assert.equal(model.ha().states, states, 'a part that is not given stays');
  model.replaceWorld({ images: { abc: 'data:1' } });
  assert.deepEqual(heard(), []);
});

test('the picture of a home shown here stays when the server’s newer home no longer names it', () => {
  const start = world();
  const [shown, other] = start.home.plan.backgrounds.map(b => b.light.sha256);
  start.images = { [shown]: 'data:shown', loose: 'data:loose' };
  const { model } = open(start);
  model.replaceWorld({ images: { [other]: 'data:other' } });
  assert.deepEqual({ ...model.images() }, { [shown]: 'data:shown', [other]: 'data:other' });
});

test('the world never puts its home over the one here, nor touches what was edited', () => {
  const { model, tell, heard } = open();
  model.updateSymbol('boiler', { name: 'Edited here' });
  model.select('boiler');
  model.setFicha('boiler', { palette: 'mine' });
  const home = model.home();
  heard();
  const theirs = copy(DEMO);
  theirs.name = 'Another version';
  model.replaceWorld({ home: theirs });
  assert.deepEqual(heard(), []);
  tell(ha => ((ha.states['switch.boiler'].state = 'unknown'), (ha.areas = {}), (ha.controls = {})));
  assert.equal(model.home(), home, 'the very same home');
  assert.equal(model.selected(), 'boiler');
  assert.equal(model.ficha('boiler').palette, 'mine', 'what the interface keeps of the Ficha too');
});

test('a design nobody edited here follows its control; an edited one stays, and rf:x never touches ir:x', () => {
  const { model, tell } = open();
  const ids = key => model.design(key).controls.map(c => c.id);
  assert.deepEqual([ids(LAMP), ids('ir:desk-light')], [['a', 'b'], ['z']]);
  // opening a piece in the Editor is not an edit
  model.setDesign(LAMP, d => ({ controls: d.controls.map(c => ({ ...c, open: true })) }));
  tell(ha => (ha.controls[LAMP].design = design('a', 'c')));
  assert.deepEqual([ids(LAMP), ids('ir:desk-light')], [['a', 'c'], ['z']]);
  assert.deepEqual(
    model.ficha('desk-light').controls.map(c => c.id),
    ['a', 'c'],
    'the Ficha shows it too',
  );
  model.setDesign(LAMP, d => ({ controls: [...d.controls, piece('mine')] }));
  tell(ha => ((ha.controls[LAMP].design = design('d')), (ha.controls['ir:desk-light'].design = design('y'))));
  assert.deepEqual([ids(LAMP), ids('ir:desk-light')], [['a', 'c', 'mine'], ['y']]);
  // only the name of its control changed: an edited design has nothing to do with it either
  tell(ha => (ha.controls[LAMP].name = 'Another name'));
  assert.deepEqual(ids(LAMP), ['a', 'c', 'mine']);
});

test('a control with no design of its own keeps the template it started from, edited or not', () => {
  const start = world();
  delete start.ha.controls[LAMP].design;
  const product = { fromTemplate: () => [piece('t1'), piece('t2')] };
  const model = createModel(start, { product });
  const before = model.design(LAMP);
  const ha = copy(model.ha());
  ha.controls[LAMP].buttons.pop();
  model.replaceWorld({ ha });
  assert.equal(model.design(LAMP), before);
  ha.controls = { ...ha.controls, [LAMP]: { ...ha.controls[LAMP], design: design('a') } };
  model.replaceWorld({ ha });
  assert.deepEqual(
    model.design(LAMP).controls.map(c => c.id),
    ['a'],
  );
});
