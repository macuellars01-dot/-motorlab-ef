const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => window.catalogReady && window.reviewStudioDiagram && window.LudoCatalog);
    const expected = require('../catalog-studio.json').materials.map(m => m.id).sort();
    assert.ok(expected.length >= 52);
    assert.equal(new Set(expected).size, expected.length);
    assert.deepEqual(await page.evaluate(() => window.LudoCatalog.materials().map(m => m.id).sort()), expected);
    assert.ok(await page.evaluate(() => window.LudoCatalog.actions().length) >= 37);
    assert.equal(await page.evaluate(() => window.LudoCatalog.diagnose('valla').available), true);
    assert.equal(await page.evaluate(() => window.LudoCatalog.diagnose('material_inexistente').available), false);

    const fixture = {
      format: 'ludomundo-diagram-v1', gameId: '120j-025',
      items: [
        { kind: 'blue', x: 100, y: 100, path: [{ x: 250, y: 100 }] },
        { kind: 'blue', x: 100, y: 190 },
        { kind: 'valla', x: 175, y: 100 },
        { kind: 'cuerda', x: 100, y: 190 }
      ],
      actions: [
        { player: 0, action: 'walk', from: 0, to: 30 },
        { player: 0, action: 'hurdle', from: 30, to: 70 },
        { player: 0, action: 'run', from: 70, to: 100 },
        { player: 1, action: 'jump_rope', from: 0, to: 100 }
      ],
      transports: [{ item: 3, player: 1, from: 0, to: 100 }]
    };
    await page.evaluate(p => window.reviewStudioDiagram(p), fixture);
    const studio = page.locator('#studioView');
    await studio.locator('[data-ai-apply]').click();
    assert.equal(await studio.locator('[data-game]').inputValue(), '120j-025');

    // Seleccionar la valla y editar medidas, peso, física y escala.
    const optionValue = await studio.locator('[data-object-picker] option').evaluateAll(options => {
      const option = options.find(o => o.textContent.startsWith('valla '));
      return option && option.value;
    });
    assert.ok(optionValue, 'la valla debe estar en el inspector');
    await studio.locator('[data-object-picker]').selectOption(optionValue);
    await studio.locator('[data-mat-width]').fill('1.2');
    await studio.locator('[data-mat-width]').dispatchEvent('change');
    await studio.locator('[data-mat-weight]').fill('3.5');
    await studio.locator('[data-mat-weight]').dispatchEvent('change');
    await studio.locator('[data-mat-soft]').check();
    await studio.locator('[data-mat-scale]').fill('1.5');
    await studio.locator('[data-mat-scale]').dispatchEvent('change');
    assert.match(await studio.locator('[data-material-info]').textContent(), /Valla/);

    // Añadir desde catálogo, duplicar, mover y eliminar.
    await studio.locator('[data-add-catalog]').selectOption('churro');
    await studio.locator('[data-add-catalog-button]').click();
    const before = await studio.locator('[data-object]').count();
    await studio.locator('[data-act=duplicate]').click();
    assert.equal(await studio.locator('[data-object]').count(), before + 1);
    await studio.locator('[data-pos-x]').fill('420');
    await studio.locator('[data-pos-apply]').click();
    assert.equal(await studio.locator('[data-pos-x]').inputValue(), '420');
    await studio.locator('[data-object-delete]').click();
    assert.equal(await studio.locator('[data-object]').count(), before);

    await studio.locator('[data-save]').click();
    const record = await page.evaluate(() => JSON.parse(localStorage.getItem('ludomundo_final_studio_v1')).at(-1));
    assert.equal(record.gameId, '120j-025');
    const valla = record.objects.find(o => o.kind === 'valla');
    assert.equal(valla.props.width, 1.2);
    assert.equal(valla.props.weightKg, 3.5);
    assert.equal(valla.props.soft, true);
    assert.equal(valla.scale, 1.5);
    const rope = record.objects.find(o => o.kind === 'cuerda');
    assert.equal(rope.carryCues[0].player, record.objects.find(o => o.kind === 'alumno' && o.y > 150).id);
    assert.ok(record.objects.find(o => o.kind === 'alumno').motionCues.some(c => c.action === 'hurdle'));

    // Exportación al contrato del motor realista separada de Three.js.
    const motion = await page.evaluate(() => window.studioEngineMotion());
    assert.equal(motion.schema, 'ludumundo.motion.v1');
    assert.equal(motion.players.length, 2);
    assert.ok(motion.props.some(p => p.kind === 'valla' && p.dimensions.width === 1.2));
    assert.ok(motion.timeline.some(e => e.source_action === 'jump_rope'));
    assert.ok(motion.timeline.some(e => e.action === 'attach'));
    assert.equal(motion.source.kind, 'ludo-studio');
    assert.equal(motion.studio.schema, 'ludomundo.realistic-engine-scene.v1');
    const bridgeSummary = JSON.parse(execFileSync('python3', ['-c',
      'import json,sys; sys.path.insert(0,"realistic-engine-v08"); from studio_bridge import validate_scene; print(json.dumps(validate_scene(json.load(sys.stdin))))'
    ], { input: JSON.stringify(motion), encoding: 'utf8' }));
    assert.equal(bridgeSummary.schema, 'ludumundo.motion.v1');
    assert.equal(bridgeSummary.players, 2);
    assert.ok(bridgeSummary.materials.includes('valla'));

    // Extensión sin tocar el núcleo y persistencia local.
    await page.evaluate(() => window.LudoCatalog.extend({
      materials: [{ id: 'material_prueba', label: 'Material de prueba', model: 'box', colors: ['#abcdef'] }],
      actions: [{ id: 'accion_prueba', label: 'Acción de prueba', channels: ['pose'], compatibleMaterials: ['material_prueba'] }]
    }));
    assert.equal(await page.evaluate(() => window.LudoCatalog.material('material_prueba').label), 'Material de prueba');
    assert.ok(await studio.locator('[data-add-catalog] option[value=material_prueba]').count() === 1);
    await page.reload();
    await page.waitForFunction(() => window.catalogReady && window.LudoCatalog);
    assert.equal(await page.evaluate(() => window.LudoCatalog.material('material_prueba')?.id), 'material_prueba');
    await page.evaluate(() => localStorage.removeItem('ludomundo_catalog_extensions_v1'));

    assert.deepEqual(errors, []);
    console.log('catálogo: materiales, acciones, props, extensión y export motor verificados');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
