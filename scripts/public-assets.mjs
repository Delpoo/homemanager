import { createHash } from 'node:crypto';
/** Exact, reviewed fictional screenshots only. Every byte change requires review. */
export function reviewedScreenshot(relative, bytes, manifest) {
  // The demo home's plan images: drawn by a script from the demo's invented spaces, a PNG or an SVG.
  if (/^tests\/fixtures\/plan-images\/(?:ground-floor-(?:light|dark)\.png|sketch-light\.svg)$/.test(relative)) {
    const entry =
      manifest?.schemaVersion === 1 && Array.isArray(manifest.assets)
        ? manifest.assets.find(asset => asset.path === relative)
        : undefined;
    const kind = relative.endsWith('.svg')
      ? bytes.subarray(0, 5).toString('latin1') === '<svg '
      : bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    return (
      entry?.source === 'tests/fixtures/plan-images/make.mjs' &&
      entry?.review === 'fictional-only' &&
      entry?.sha256 === createHash('sha256').update(bytes).digest('hex') &&
      kind
    );
  }
  const legacy =
    /^docs\/evidence\/0\.7\/(?:desktop|mobile)-(?:plan|room|alert|activity|menu|review|reference)\.png$/.test(relative);
  const picker =
    /^docs\/evidence\/0\.8-picker\/(?:desktop|mobile)-(?:devices|readings|binding|plan|advanced|dark|empty|reference-devices|reference-readings|reference-components)\.png$/.test(
      relative,
    );
  const deviceScreen =
    /^docs\/evidence\/0\.8-device-screen\/(?:desktop|mobile)-(?:plan|now|meter|climate|sensor|infrastructure|appearance|meter-dark|now-dark|alert|empty|reference-device|reference-now|reference-components)\.png$/.test(
      relative,
    );
  const rfDialogs =
    /^docs\/evidence\/0\.9-cp6\/(?:desktop|mobile)-(?:light|dark)-(?:list|new|remote|learn|candidate|trial|designer|widget|roles|settings|confirm|devices|yaml|new-home|empty-home|empty|reference-components|reference-rf|reference-dialogs)\.png$/.test(
      relative,
    );
  const alertRules =
    /^docs\/evidence\/0\.9-cp4\/(?:desktop|mobile)-(?:light|dark)-(?:now|device|alerts|inspector-(?:plant|meter|alarm|presence|rule)|reference-(?:categories|device|now|components))\.png$/.test(
      relative,
    );
  const activityHeights =
    /^docs\/evidence\/0\.9-activity-heights\/(?:desktop|mobile)-(?:light|dark)-(?:plan|activity|edit|inspector|sidebar|reference-plan|reference-edit)\.png$/.test(
      relative,
    );
  const redesignMockup =
    /^docs\/rediseno\/maqueta\/(?:1-ficha-ventilador|2-ficha-planta|3-agregar|4-telefono|5-reglas|6-alternativas)\.png$/.test(
      relative,
    );
  const editorDock =
    /^docs\/evidence\/rediseno-e01\/(?:(?:desktop|mobile)-(?:light|dark)-ficha|desktop-dark-sidebar|mobile-dark-ampliada)\.png$/.test(
      relative,
    );
  const taskScreens =
    /^docs\/evidence\/rediseno-e02\/(?:desktop|mobile)-(?:light|dark)-(?:activity|add|help|link-advanced|link-devices|link-readings|native|review|rf-learn|rf-widget|room|settings-actions|settings-connect|settings-health|settings-import|settings-panels|settings-pending|settings-rooms)\.png$/.test(
      relative,
    );
  const taskClosure =
    /^docs\/evidence\/rediseno-e02\/(?:desktop|mobile)-(?:light|dark)-(?:first-space|storage|zone-moves|zones)\.png$/.test(
      relative,
    );
  const redesignBatchOne =
    /^docs\/evidence\/rediseno-lote1\/(?:desktop|mobile)-(?:light|dark)-(?:plan|alerts|layers|settings|meter|readings|sensor|climate|reference-shell|reference-device)\.png$/.test(
      relative,
    );
  const redesignBatchFour =
    /^docs\/evidence\/rediseno-lote4\/(?:desktop|mobile|desktop-wide)-(?:light|dark)-(?:alternatives|now-editor|now-list|now|room|wall|reference-alternatives|reference-components|reference-room|before-room)\.png$/.test(
      relative,
    );
  const redesignBatchThree =
    /^docs\/evidence\/rediseno-lote3\/(?:desktop|mobile)-(?:light|dark)-(?:rf-designer|piece|ha-designer|control|learning-idle|learning-progress|learning-free|learning-offline|reference-components|reference-learning)\.png$/.test(
      relative,
    );
  const redesignBatchTwo =
    /^docs\/evidence\/rediseno-lote2\/(?:desktop|mobile)-(?:light|dark)-(?:modules|gestures|add|color|icons|rules|rule-new|rf-icons|reference-modules|reference-rules)\.png$/.test(
      relative,
    );
  if (
    !legacy &&
    !picker &&
    !deviceScreen &&
    !rfDialogs &&
    !alertRules &&
    !activityHeights &&
    !redesignMockup &&
    !editorDock &&
    !taskScreens &&
    !taskClosure &&
    !redesignBatchOne &&
    !redesignBatchTwo &&
    !redesignBatchThree &&
    !redesignBatchFour
  )
    return false;
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.assets)) return false;
  const entry = manifest.assets.find(asset => asset.path === relative);
  return (
    entry?.source ===
      (redesignBatchFour
        ? 'scripts/capture-redesign-lote4.mjs'
        : redesignBatchThree
          ? 'scripts/capture-redesign-lote3.mjs'
          : redesignBatchTwo
            ? 'scripts/capture-redesign-lote2.mjs'
            : redesignBatchOne
              ? 'scripts/capture-redesign-lote1.mjs'
              : taskClosure
                ? 'scripts/capture-redesign-e02.mjs'
                : taskScreens
                  ? 'tests/card/task-screens.browser.spec.mjs'
                  : editorDock
                    ? 'tests/card/editor-dock.browser.spec.mjs'
                    : redesignMockup
                      ? 'docs/rediseno/maqueta-modulos.html'
                      : /-reference(?:-devices|-readings|-components|-device|-now|-rf|-dialogs|-categories|-plan|-edit)?\.png$/.test(
                            relative,
                          )
                        ? 'docs/vision-mockup.html'
                        : picker
                          ? 'tests/browser/fixtures/picker.html'
                          : alertRules
                            ? 'tests/editor/alerts.browser.spec.mjs'
                            : rfDialogs
                              ? 'tests/rf/cp6.browser.spec.mjs'
                              : deviceScreen
                                ? 'tests/browser/fixtures/device-screen.html'
                                : 'tests/browser/fixtures/shell.html') &&
    entry?.review === 'fictional-only' &&
    entry?.sha256 === createHash('sha256').update(bytes).digest('hex') &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  );
}
