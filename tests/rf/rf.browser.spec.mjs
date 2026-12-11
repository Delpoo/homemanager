import { test, expect } from '../browser/local-test.mjs';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

// Synthetic stand-in for the RF websocket API of custom_components/homemanager
// (rf_websocket.py, exercised against real HA in tests/integration/test_rf.py).
// No code ever travels: captures are candidate ids, buttons fingerprints.
import { setup, ceiling, calls, learnFromEdit } from '../browser/rf-helpers.mjs';

// These tests drive the panel before stage 1 or its RF page (homemanager-app, homemanager-rf), which the
// published card no longer carries: they run on the test build that still has them, until stage 7 removes
// them (tests/browser/local-test.mjs, PLAN §17).
test.use({ cardBuild: 'old-panel' });

test('a new remote is a name and an icon; any button is learned, tried and saved', async ({ page }) => {
  const rf = await setup(page);
  await rf.getByRole('button', { name: 'Nuevo control', exact: true }).click();
  // 0.14: the guide starts with the appliance; without a template the buttons are learned freely.
  await rf.locator('[data-gkind=""]').click();
  await expect(rf.locator('[data-source=rf]')).toHaveAttribute('aria-pressed', 'true');
  expect(await calls(page, 'homemanager/rf/remote/save')).toEqual([]);
  await rf.locator('[data-guide=next]').click();
  await expect(rf.getByText('Pulsá un botón del control')).toBeVisible();
  await expect(rf.getByText('Todavía no está guardado')).toBeHidden();

  // One frame is not trusted yet; the reason is on screen.
  await page.evaluate(() => window.rfServer.heard({ frames: 1 }));
  await expect(rf.getByText('Recibido, falta repetir')).toBeVisible();
  await expect(rf.getByText('1 señal(es). Mantené pulsado un momento o pulsalo otra vez.')).toBeVisible();
  // Three identical frames of the same press confirm it.
  await page.evaluate(() =>
    window.rfServer.heard({ frames: 3, burst_frames: 3, confirmed: true, confirmed_by: 'frames' }),
  );
  await expect(rf.getByText('Señal reconocida')).toBeVisible();
  await expect(rf.getByText('3 señales iguales en una pulsación.')).toBeVisible();
  await rf.locator('homemanager-rf-learn summary').click();
  await expect(rf.getByText('Tipo 1 · tamaño 24 · pulso medido de la señal: 400 µs')).toBeVisible();

  await rf.getByRole('button', { name: 'Velocidad 1', exact: true }).click();
  await expect(rf.getByLabel('Nombre del botón')).toHaveValue('Velocidad 1');
  await rf.getByRole('button', { name: 'Probar', exact: true }).click();
  await expect(rf.getByText('Verificación opcional')).toBeVisible();
  await rf.getByRole('button', { name: 'No reaccionó', exact: true }).click();
  await rf.getByRole('button', { name: 'Probar otra combinación', exact: true }).click();
  // One change at a time, and the change is named.
  await expect(rf.getByText('Enviado por Emisor B · 400 µs · 5 repeticiones')).toBeVisible();
  await expect(rf.getByText('✗ Pulso medido · Emisor A · 400 µs · 5 repeticiones')).toBeVisible();
  await rf.getByRole('button', { name: 'Reaccionó', exact: true }).click();
  await rf.getByRole('button', { name: 'Guardar señal', exact: true }).click();
  await expect(rf.getByText('«Velocidad 1» guardado. Pulsá el siguiente botón.')).toBeVisible();

  expect(
    (await calls(page, 'homemanager/rf/test')).map(call => [call.transmitter, call.pulse_us, call.repeats]),
  ).toEqual([
    ['tx_a', 400, 5],
    ['tx_b', 400, 5],
  ]);
  expect((await calls(page, 'homemanager/rf/remote/save'))[0].remote).toEqual({
    name: 'Control',
    icon: 'mdi:remote',
    description: null,
    transmitter: 'tx_b',
    protocol: 1,
    nbits: 24,
    pulse_us: 400,
    repeats: 5,
    wait_us: 0,
    measured_pulse_us: 400,
  });
  expect((await calls(page, 'homemanager/rf/button/save'))[0]).toMatchObject({
    remote_id: 'control',
    button: { name: 'Velocidad 1', icon: 'mdi:numeric-1' },
    candidate_id: 'c1',
  });
  expect(JSON.stringify(await page.evaluate(() => window.rfServer.calls))).not.toMatch(/"code"/);

  // Step 5: the name; «Crear y editar» renames it and opens the editor.
  await rf.locator('[data-guide=next]').click();
  await rf.locator('[name=guide-name]').fill('Ventilador estudio');
  await rf.locator('[data-guide=finish]').click();
  await expect(rf.locator('homemanager-control-designer')).toBeVisible();
  expect((await calls(page, 'homemanager/rf/remote/save')).at(-1).remote.name).toBe('Ventilador estudio');
  await rf.locator('.dh [data-command=back]').click();
  // 0.15 (C1): the remote's page lists its learned buttons; each one sends from there.
  await rf.getByRole('button', { name: 'Enviar Velocidad 1', exact: true }).click();
  await expect(rf.getByText('Enviado: Velocidad 1')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.rfServer.calls.at(-1)))
    .toEqual({ type: 'homemanager/rf/press', remote_id: 'control', button_id: 'velocidad-1' });
});

test('a new fan from a template: design, buttons one by one with skip, the waited ones keep «!» (0.14)', async ({
  page,
}) => {
  const rf = await setup(page);
  await rf.getByRole('button', { name: 'Nuevo control', exact: true }).click();
  await rf.locator('[data-gkind=fan]').click();
  await rf.locator('[data-guide=next]').click();
  // Three starting designs with how many buttons each has and how many to learn.
  await expect(rf.locator('.gdesign')).toHaveCount(3);
  await expect(rf.locator('[data-gdesign=modern] .gcount')).toHaveText('6 botones · 7 para aprender');
  // ✕ before learning anything drops the guide: Controls opens on the list again.
  await rf.locator('[data-command=close]').first().click();
  expect(await rf.evaluate(element => element.view)).toBe('list');
  await rf.evaluate(element => element.render());
  await rf.getByRole('button', { name: 'Nuevo control', exact: true }).click();
  await rf.locator('[data-gkind=fan]').click();
  await rf.locator('[data-guide=next]').click();
  await rf.locator('[data-gdesign=modern]').click();
  await rf.locator('[data-guide=next]').click();
  // One by one: «+» before «−», as on the remote.
  await expect(rf.locator('.gnow b')).toHaveText('Encender / apagar');
  const learn = rf.locator('homemanager-rf-learn');
  const learnOne = async () => {
    await learn.locator('[data-command=guided-start]').click();
    await page.evaluate(() =>
      window.rfServer.heard({ frames: 3, burst_frames: 3, confirmed: true, confirmed_by: 'frames' }),
    );
    await learn
      .getByRole('button', { name: /^Guardar/ })
      .first()
      .click();
  };
  await learnOne();
  await expect(rf.locator('.gprog')).toHaveText('1 / 7');
  await expect(rf.locator('.gnow b')).toHaveText('Velocidad +');
  await rf.locator('[data-guide=skip]').click();
  await expect(rf.locator('.gnow b')).toHaveText('Velocidad −');
  await expect(rf.locator('.gitem.skip')).toHaveCount(1);
  await learnOne();
  await expect(rf.locator('.gprog')).toHaveText('2 / 7');
  await rf.locator('[data-guide=next]').click();
  await rf.locator('[data-guide=next]').click();
  await expect(rf.locator('.dbody')).toContainText('5 sin aprender');
  await rf.locator('[data-guide=finish]').click();
  await expect(rf.locator('homemanager-control-designer')).toBeVisible();
  const remote = await page.evaluate(() => window.rfServer.library[0]);
  expect(remote.icon).toBe('mdi:ceiling-fan');
  expect(remote.buttons.map(button => button.name)).toEqual(['Encender / apagar', 'Velocidad −']);
  const canvas = remote.layout.find(piece => piece.type === 'canvas');
  expect(canvas.wanted.map(item => item.name)).toEqual([
    'Velocidad +',
    'Girar',
    'Invierno / verano',
    'Temporizador',
    'Modo',
  ]);
  // The editor offers the three designs of a fan; the learned buttons go with any of them.
  const designer = rf.locator('homemanager-control-designer');
  await designer.locator('[data-mod=design]').click();
  await expect(designer.locator('.ddesign')).toHaveCount(3);
  await designer.locator('[data-use-design=classic]').click();
  await designer.locator('dialog[open]').getByRole('button', { name: 'Usar', exact: true }).click();
  await expect(designer.locator('[data-draft=save]')).toBeEnabled();
  const draft = await designer.evaluate(element => element.remote.layout);
  expect(draft.flatMap(piece => piece.buttons)).toContain(remote.buttons[0].id);
  await designer.locator('[data-draft=save]').click();
  await rf.locator('.dh [data-command=back]').click();
  // 0.15 (C1): the page lists the learned buttons; the drawing is the Control tab of its symbol.
  await expect(rf.locator('[data-button]')).toHaveCount(2);
});

test('learning says when a signal is not recognised and listens with the chosen receiver', async ({ page }) => {
  const rf = await setup(page, { remotes: [ceiling()] });
  await rf.locator('[data-open=techo]').click();
  await learnFromEdit(rf);
  // A saved remote waits for the button to learn; free mode listens at once.
  await rf.getByRole('button', { name: 'Modo libre', exact: true }).click();
  await page.evaluate(() => window.rfServer.send({ noise: 4 }));
  await expect(rf.getByText('Llega señal, pero no se reconoce')).toBeVisible();
  await rf.getByRole('group', { name: 'Escucha' }).getByRole('button', { name: 'Emisor B' }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.rfServer.calls.filter(call => call.type === 'homemanager/rf/capture').map(call => call.transmitter),
      ),
    )
    .toEqual(['tx_a', 'tx_b']);
  // A code already saved says so; two presses also confirm.
  await page.evaluate(() =>
    window.rfServer.heard({ bursts: 2, confirmed: true, confirmed_by: 'presses', known_as: ['Techo · Luz'] }),
  );
  await expect(rf.getByText('La misma señal en 2 pulsaciones.')).toBeVisible();
  await expect(rf.getByText('Ya está guardado como: Techo · Luz')).toBeVisible();
});

test("parts decide Home Assistant's fan and light, so the light's off is not the fan's", async ({ page }) => {
  const rf = await setup(page, { remotes: [ceiling()] });
  await rf.locator('[data-open=techo]').click();
  await rf.getByRole('button', { name: 'En Home Assistant', exact: true }).click();
  await rf.getByRole('button', { name: 'Agregar ventilador', exact: true }).click();
  await rf.getByRole('button', { name: 'Agregar luz', exact: true }).click();
  const fan = rf.locator('.part[data-kind=fan]');
  const light = rf.locator('.part[data-kind=light]');
  await fan.getByLabel('Apagar', { exact: true }).selectOption('off');
  await fan.getByLabel('Velocidad 1', { exact: true }).selectOption('v1');
  await fan.getByLabel('Velocidad 2', { exact: true }).selectOption('v2');
  await light.getByLabel('Encender / apagar (alterna)').selectOption('luz');
  await light.getByLabel('Apagar', { exact: true }).selectOption('luz-off');
  await expect
    .poll(async () => (await calls(page, 'homemanager/rf/parts/save')).at(-1)?.parts)
    .toEqual([
      {
        id: 'ventilador',
        name: 'Ventilador',
        kind: 'fan',
        speeds: null,
        roles: { off: 'off', speed_1: 'v1', speed_2: 'v2' },
      },
      { id: 'luz', name: 'Luz', kind: 'light', speeds: null, roles: { toggle: 'luz', off: 'luz-off' } },
    ]);
  // A fourth speed appears once the third is chosen.
  await expect(fan.getByLabel('Velocidad 4', { exact: true })).toHaveCount(0);
  await fan.getByLabel('Velocidad 3', { exact: true }).selectOption('v3');
  await expect(fan.getByLabel('Velocidad 4', { exact: true })).toBeVisible();

  // Removing a part asks first.
  await light.getByRole('button', { name: 'Quitar Luz' }).click();
  const dialog = rf.getByRole('dialog', { name: '¿Quitar «Luz» de Home Assistant?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect
    .poll(async () => (await calls(page, 'homemanager/rf/parts/save')).at(-1).parts.map(part => part.kind))
    .toEqual(['fan']);
});

test('the remote is designed on a grid: add, move, resize and remove elements', async ({ page }) => {
  const rf = await setup(page, { remotes: [ceiling()] });
  await rf.locator('[data-open=techo]').click();
  // 0.15 (C1): the drawing is edited in the designer; its preview is the remote being drawn.
  const remote = rf.locator('homemanager-control-designer homemanager-rf-remote');
  await rf.getByRole('button', { name: 'Editar', exact: true }).click();
  const editor = rf.locator('homemanager-control-designer');
  const inspector = editor.getByRole('complementary', { name: 'Inspector' });
  // 0.14: changes are a draft; «Guardar» sends the layout once.
  const save = async () => {
    const before = (await calls(page, 'homemanager/rf/layout/save')).length;
    await editor.locator('[data-draft=save]').click();
    await expect.poll(async () => (await calls(page, 'homemanager/rf/layout/save')).length).toBe(before + 1);
    return (await calls(page, 'homemanager/rf/layout/save')).at(-1).layout;
  };
  // «Botón nuevo» → Nivel, in the form of steps; «Qué hace» says what each level sends.
  await editor.locator('[data-command=new-piece]').click();
  await editor.locator('[data-cat-tab=levels]').click();
  await editor.locator('[data-entry=level]').click();
  await editor.locator('[data-shape-toggle]').click();
  await editor.locator('[data-shape="v:steps"]').click();
  await editor.locator('[data-step-open=does]').click();
  await inspector.locator('[data-set=values][data-value=numbers]').click();
  await inspector.getByRole('button', { name: 'Uno por nivel', exact: true }).click();
  await inspector.getByLabel('Hasta', { exact: true }).fill('3');
  await inspector.getByLabel('Hasta', { exact: true }).dispatchEvent('change');
  for (const [step, id] of [
    ['1', 'v1'],
    ['2', 'v2'],
    ['3', 'v3'],
  ])
    await inspector.getByLabel(step, { exact: true }).selectOption(id);
  await editor.locator('[data-step-open=look]').click();
  const label = editor.locator('[name=widget-label]');
  await label.fill('Velocidad');
  await label.dispatchEvent('change');
  await editor.locator('[data-steps=accept]').click();
  let layout = await save();
  expect(layout.at(-1)).toMatchObject({
    type: 'steps',
    buttons: ['v1', 'v2', 'v3'],
    sendBy: 'level',
    values: { min: 1, max: 3, step: 1 },
    label: 'Velocidad',
  });
  await editor.locator('[data-command=piece-back]').click();

  // Keyboard: arrows move, Shift+arrows resize; covered elements move down.
  const off = remote.getByRole('group', { name: 'Apagar', exact: true });
  await off.focus();
  await page.keyboard.press('Shift+ArrowRight');
  layout = await save();
  expect(layout.find(widget => widget.id === 'b-off')).toMatchObject({ x: 0, y: 0, w: 2 });
  expect(layout.find(widget => widget.id === 'b-v1')).toMatchObject({ x: 1, y: 1 });

  // Dragging an element to another cell.
  const light = remote.getByRole('group', { name: 'Luz', exact: true });
  // Saving redraws the control: measure once it is drawn again.
  let from = null;
  await expect(async () => {
    from = await light.boundingBox();
    expect(from).not.toBeNull();
  }).toPass({ timeout: 10000 });
  const grid = await remote.locator('.grid').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(grid.x + grid.width * 0.875, grid.y + 5 * 74 + 30, { steps: 8 });
  await page.mouse.up();
  if (await editor.locator('[data-steps=accept]').count()) await editor.locator('[data-steps=accept]').click();
  layout = await save();
  expect(layout.find(widget => widget.id === 'b-luz')).toMatchObject({ x: 3, y: 5 });

  // Removing asks first; the button itself stays learned. A tap selects the piece.
  await off.click();
  await inspector.getByRole('button', { name: /^Quitar/ }).click();
  const confirm = rf.getByRole('dialog', { name: '¿Quitar «Apagar» del control?' });
  await confirm.getByRole('button', { name: 'Quitar', exact: true }).click();
  layout = await save();
  expect(layout.some(widget => widget.id === 'b-off')).toBe(false);
  await expect(remote.getByRole('group', { name: 'Apagar', exact: true })).toHaveCount(0);
  // The button itself stays learned: Edit lists it among the learned ones, unused (0.16: the page
  // only shows the buttons the control uses).
  const learned = editor.locator('[data-mod=learned]');
  if ((await learned.getAttribute('aria-expanded')) !== 'true') await learned.click();
  await expect(editor.locator('.mrow.unused', { hasText: 'Apagar' })).toHaveCount(1);
  await rf.locator('.dh [data-command=back]').click();
  await expect(rf.locator('[data-button=off]')).toHaveCount(0);
});

test('Devices shows each board once, keeps other ESPHome devices apart and says where each YAML line goes (0.13)', async ({
  page,
}) => {
  const rf = await setup(page);
  await rf.getByRole('button', { name: 'Equipos', exact: true }).click();
  const devices = rf.locator('homemanager-rf-devices');
  // The board with the package sends and listens to RF; the sensor does neither,
  // so it waits closed under "Other ESPHome devices", without an RF tag.
  const athom = devices.locator('[data-device=tx_a]');
  await expect(athom.locator('.cap.on', { hasText: 'RF' })).toBeVisible();
  const others = devices.locator('details.dgroup[data-group=other]');
  await expect(others).not.toHaveAttribute('open', '');
  await others.locator('summary').click();
  const sensor = devices.locator('[data-device=sensor_b]');
  await expect(sensor.locator('.cap')).toHaveCount(0);
  await sensor.getByRole('button', { name: 'Agregar RF a este equipo', exact: true }).click();
  // Each section shows its title (already in the file) and the lines to add under it.
  const [substitutions, packages] = [sensor.locator('figure.yaml').nth(0), sensor.locator('figure.yaml').nth(1)];
  await expect(substitutions.locator('.ctx').first()).toHaveText('substitutions:');
  await expect(substitutions.locator('.add')).toHaveText([
    '  hm_rf_transmitter: rf_transmitter   # cambiá por el id de tu componente',
    '  hm_rf_receiver: rf_receiver   # cambiá por el id de tu componente',
  ]);
  await expect(packages.locator('.add')).toHaveText([
    `  homemanager_rf: github://Delpoo/homemanager/esphome/homemanager-rf.yaml@v${version}`,
  ]);
  await expect(sensor.locator('pre[data-yaml=sensor_b]')).toHaveText(
    [
      'substitutions:',
      '  hm_rf_transmitter: rf_transmitter   # cambiá por el id de tu componente',
      '  hm_rf_receiver: rf_receiver   # cambiá por el id de tu componente',
      '',
      'packages:',
      `  homemanager_rf: github://Delpoo/homemanager/esphome/homemanager-rf.yaml@v${version}`,
    ].join('\n'),
  );
  await substitutions.getByRole('button', { name: 'Copiar 2 líneas' }).click();
  await expect(devices.getByText(/Copiado\.|Seleccionado: copialo con Ctrl\+C\./)).toBeVisible();
  // ESPHome Builder opens inside Home Assistant, without reloading it.
  await sensor.getByRole('button', { name: 'Abrir ESPHome Builder' }).click();
  expect(await page.evaluate(() => location.pathname)).toBe('/hassio/ingress/5c53de3b_esphome');
  await page.evaluate(() => history.back());

  // The board with the package can be the default receiver and be checked.
  await athom.getByRole('button', { name: 'Usar para aprender RF' }).click();
  await expect(athom.getByRole('button', { name: 'Receptor RF por defecto' })).toHaveAttribute('aria-pressed', 'true');
  await athom.getByRole('button', { name: 'Probar recepción RF' }).click();
  await page.evaluate(() => window.rfServer.heard({ confirmed: true }));
  await expect(athom.getByText('✓ Recibe bien: tipo 1, tamaño 24, pulso 400 µs.')).toBeVisible();
});

test.describe('the published card', () => {
  test.use({ cardBuild: 'published' });
  test('speed stops send on tap, including the current stop, and once per drag', async ({ page }) => {
    await page.goto('/tests/browser/fixtures/card.html');
    await page.waitForFunction(() => window.testHarnessReady);
    await page.evaluate(async () => {
      const { openPanel } = await import('/.work/panels/native-panel.js');
      const entity = {
        state: 'on',
        attributes: {
          friendly_name: 'Ventilador RF',
          supported_features: 1 | 16 | 32,
          percentage: 33,
          percentage_step: 100 / 6,
          assumed_state: true,
          homemanager_remote: 'ventilador',
        },
        last_updated: new Date().toISOString(),
      };
      window.sent = [];
      window.assumed = [];
      openPanel({
        panel: null,
        device: {
          id: 'fan',
          roomId: null,
          kind: 'fan',
          position: { x: 0.5, y: 0.5 },
          mobility: 'fixed',
          display: { label: 'Ventilador RF', icon: 'mdi:fan' },
          bindings: { entityId: 'fan.ventilador', primaryAction: null, advancedPopupId: null },
          state: { value: 'unknown', confidence: 'unknown' },
        },
        state: {
          value: 'on',
          confidence: 'estimated',
          observedAt: null,
          sourceEntityId: 'fan.ventilador',
          command: null,
        },
        configuration: { actions: {}, panels: {}, stateSources: {} },
        availability: () => ({ available: false }),
        onAction: async () => {},
        getEntity: () => entity,
        entityAvailability: () => ({ available: true }),
        onEntityCommand: async command => window.sent.push(command),
        onAssume: async isOn => window.assumed.push(isOn),
      });
    });
    const dialog = page.locator('homemanager-task-screen[open]');
    const stops = dialog.locator('.steps');
    await expect(stops.getByRole('button')).toHaveCount(7);
    await expect(stops.getByRole('button', { name: 'Velocidad 2' })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.locator('[data-control-id=speed] output')).toHaveText('2/6');

    // Tapping the current stop sends it again (re-synchronizes the device).
    await stops.getByRole('button', { name: 'Velocidad 2' }).click();
    await stops.getByRole('button', { name: 'Velocidad 5' }).click();
    // Dragging from 1 to 4 sends a single command on release.
    const from = await stops.getByRole('button', { name: 'Velocidad 1' }).boundingBox();
    const to = await stops.getByRole('button', { name: 'Velocidad 4' }).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect
      .poll(() => page.evaluate(() => window.sent))
      .toEqual([
        { service: 'set_percentage', data: { percentage: 33 } },
        { service: 'set_percentage', data: { percentage: 83 } },
        { service: 'set_percentage', data: { percentage: 66 } },
      ]);

    // Correcting the assumed state sends nothing; it only reports the real state.
    await dialog.getByRole('button', { name: 'Marcar como apagado', exact: true }).click();
    expect(await page.evaluate(() => window.assumed)).toEqual([false]);
    expect(await page.evaluate(() => window.sent.length)).toBe(3);
  });
});

test('Test sends each button, asks whether it reacted and tunes one setting at a time (0.13)', async ({ page }) => {
  const rf = await setup(page, { remotes: [ceiling()] });
  await rf.locator('[data-open=techo]').click();
  // 0.16 (mockup v23): the control's page has Edit, Test and Duplicate.
  await rf.locator('.acts19 [data-command=test]').click();
  await rf.getByRole('button', { name: 'Enviar Apagar', exact: true }).click();
  await expect
    .poll(async () => (await calls(page, 'homemanager/remotes/diagnostics/rf_test')).at(-1))
    .toMatchObject({ remote_id: 'techo', button_id: 'off' });
  await rf.getByRole('button', { name: 'Sí, reaccionó', exact: true }).click();
  await expect(rf.getByText('Funcionó', { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await calls(page, 'homemanager/remotes/diagnostics/note')).at(-1))
    .toMatchObject({ button_id: 'off', response: 'confirmed', trial_id: 'demo-test' });
  await rf.getByRole('button', { name: 'Enviar Velocidad 1', exact: true }).click();
  await rf.getByRole('button', { name: 'No reaccionó', exact: true }).click();
  // A failed button offers the transmission settings, one step each.
  await rf.getByRole('button', { name: 'Pulso más largo', exact: true }).click();
  await expect.poll(async () => (await calls(page, 'homemanager/rf/remote/save')).at(-1)?.remote.pulse_us).toBe(425);
  await rf.getByRole('button', { name: 'Más repeticiones', exact: true }).click();
  await expect.poll(async () => (await calls(page, 'homemanager/rf/remote/save')).at(-1)?.remote.repeats).toBe(6);
  // The optional checks open the technical sheet of the last button tried.
  await rf.getByRole('button', { name: 'Cámara' }).click();
  await expect(
    page.locator('homemanager-signal-workbench').getByRole('button', { name: 'Respuestas', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});
