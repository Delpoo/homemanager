import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSymbol } from '../../.work/card/markers.js';
import { symbolSpec } from '../../.work/model/symbol-spec.js';

test('0.15: the marker draws the mockup look (number inside, line icon) and escapes its texts', () => {
  const device = {
    id: 'meter',
    roomId: null,
    kind: 'sensor',
    display: { label: 'Test', icon: 'mdi:thermometer' },
    bindings: { entityId: 'sensor.synthetic' },
  };
  const spec = symbolSpec(
    device,
    {
      language: 'es',
      states: {
        'sensor.synthetic': { state: '23.4', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
      },
    },
    0,
  );
  const html = renderSymbol(spec);
  assert.match(html, /class="cnum warm">23,4°</);
  assert.doesNotMatch(html, /state-dot|hm-icon|symbol-ring/);
  const plain = renderSymbol({ ...spec, look: { ...spec.look, inner: null, tag: { text: '<x>' } } });
  assert.match(plain, /<svg class="line-icon"/);
  assert.match(plain, /&lt;x&gt;/);
});
