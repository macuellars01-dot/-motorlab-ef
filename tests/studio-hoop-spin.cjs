const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => window.catalogReady && window.reviewStudioDiagram);

    // «Conejos en la Cueva»: two relay lanes, active runners carry a hoop
    // spinning around their waist while going out and back.
    const fixture = {
      format: 'ludomundo-diagram-v1',
      gameId: '120j-025',
      items: [
        { kind: 'blue', x: 80, y: 100, path: [{ x: 300, y: 100 }, { x: 80, y: 100 }] },
        { kind: 'blue', x: 60, y: 140, path: [] },
        { kind: 'red', x: 80, y: 200, path: [{ x: 300, y: 200 }, { x: 80, y: 200 }] },
        { kind: 'red', x: 60, y: 240, path: [] },
        { kind: 'hoop', x: 80, y: 100, path: [] },
        { kind: 'hoop', x: 80, y: 200, path: [] },
      ],
      actions: [
        { player: 0, action: 'run', from: 0, to: 100 },
        { player: 0, action: 'hoop_spin', from: 0, to: 100 },
        { player: 2, action: 'run', from: 0, to: 100 },
        { player: 2, action: 'hoop_spin', from: 0, to: 100 },
      ],
      transports: [
        { item: 4, player: 0, from: 0, to: 100 },
        { item: 5, player: 2, from: 0, to: 100 },
      ],
    };
    await page.evaluate(p => window.reviewStudioDiagram(p), fixture);
    const studio = page.locator('#studioView');
    await studio.locator('[data-ai-apply]').click();
    await studio.locator('[data-play]').click();
    const panel = studio.locator('.studio-3d-panel');
    await panel.locator('canvas').waitFor({ state: 'visible', timeout: 30000 });
    await panel.evaluate(p => { p.dataset.inspectPositions = '1'; });
    async function seek(value) {
      await studio.locator('[data-time]').evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
      return panel.evaluate(p => JSON.parse(p.dataset.positions));
    }
    const outbound = await seek(250), far = await seek(500), returning = await seek(750);
    const pos = (snapshot, index) => snapshot[index].position;
    for (const [runner, hoop] of [[0, 4], [2, 5]]) {
      for (const snapshot of [outbound, far, returning]) {
        const a = pos(snapshot, runner), b = pos(snapshot, hoop);
        assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.12, JSON.stringify({ runner, hoop, a, b }));
        assert.ok(b[1] > 0.45 && b[1] < 0.65, JSON.stringify({ runner, hoop, b }));
      }
      assert.ok(pos(far, runner)[0] > pos(outbound, runner)[0] + 1, 'runner must travel out and back');
      assert.ok(pos(returning, runner)[0] < pos(far, runner)[0] - 1, 'runner must return to the start');
    }
    // A hoop spin without a linked hoop must be rejected.
    const invalid = await page.evaluate(p => {
      try { window.reviewStudioDiagram({ ...p, transports: [] }); return ''; } catch (error) { return error.message; }
    }, fixture);
    assert.match(invalid, /giro de aro/);
    assert.deepEqual(errors, []);
    console.log('OK hoop_spin: runners carry hoops around the waist out and back in 3D');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
