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

    // «Conejos en la Cueva» real: dos calles, dos compañeros sostienen sendos
    // aros verticales por calle y el corredor se aproxima, se agacha, atraviesa
    // cada aro y continúa la vuelta por fuera de las cuevas.
    const runnerPath = p => p.map(q => ({ x: q.x, y: q.y + 115 }));
    const lane = [0, 1].map(p => [
      { x: 100, y: 110 + p * 115 },
      { x: 262, y: 110 + p * 115 },
      { x: 415, y: 110 + p * 115 },
      { x: 530, y: 110 + p * 115 },
      { x: 530, y: 96 + p * 115 },
      { x: 100, y: 96 + p * 115 },
      { x: 100, y: 110 + p * 115 },
    ]);
    const fixture = {
      format: 'ludomundo-diagram-v1',
      gameId: '120j-025',
      items: [
        { kind: 'blue', x: 100, y: 110, path: lane[0].slice(1) },
        { kind: 'blue', x: 262, y: 130, path: [], angle: 180 },
        { kind: 'blue', x: 415, y: 130, path: [], angle: 180 },
        { kind: 'blue', x: 80, y: 100, path: [] },
        { kind: 'blue', x: 80, y: 120, path: [] },
        { kind: 'blue', x: 60, y: 110, path: [] },
        { kind: 'red', x: 100, y: 225, path: lane[1].slice(1) },
        { kind: 'red', x: 262, y: 245, path: [], angle: 180 },
        { kind: 'red', x: 415, y: 245, path: [], angle: 180 },
        { kind: 'red', x: 80, y: 215, path: [] },
        { kind: 'red', x: 80, y: 235, path: [] },
        { kind: 'red', x: 60, y: 225, path: [] },
        { kind: 'hoop', x: 262, y: 110, path: [] },
        { kind: 'hoop', x: 415, y: 110, path: [] },
        { kind: 'hoop', x: 262, y: 225, path: [] },
        { kind: 'hoop', x: 415, y: 225, path: [] },
      ],
      actions: [
        ...[0, 6].flatMap(p => [
          { player: p, action: 'approach_hoop', from: 0, to: 12 },
          { player: p, action: 'duck_hoop', from: 13, to: 23 },
          { player: p, action: 'pass_through_hoop', from: 16, to: 20 },
          { player: p, action: 'duck_hoop', from: 30, to: 40 },
          { player: p, action: 'pass_through_hoop', from: 33, to: 37 },
          { player: p, action: 'continue_after_hoop', from: 41, to: 100 },
        ]),
        { player: 1, action: 'hold_hoop_vertical', from: 0, to: 100 },
        { player: 2, action: 'hold_hoop_vertical', from: 0, to: 100 },
        { player: 7, action: 'hold_hoop_vertical', from: 0, to: 100 },
        { player: 8, action: 'hold_hoop_vertical', from: 0, to: 100 },
      ],
      transports: [
        { item: 12, player: 1, from: 0, to: 100 },
        { item: 13, player: 2, from: 0, to: 100 },
        { item: 14, player: 7, from: 0, to: 100 },
        { item: 15, player: 8, from: 0, to: 100 },
      ],
    };
    // Coordinación obligatoria: atravesar sin un compañero que sostenga el aro
    // vertical y cerca del recorrido debe rechazarse.
    const unlinked = await page.evaluate(p => {
      try { window.reviewStudioDiagram(p); return ''; } catch (error) { return error.message; }
    }, { ...fixture, transports: [], actions: fixture.actions.filter(a => a.action !== 'hold_hoop_vertical') });
    assert.match(unlinked, /sostenga vertical|transportes|Acciones/);
    const farHolder = await page.evaluate(p => {
      const q = JSON.parse(JSON.stringify(p));
      q.items[1].y = 320; q.items[2].y = 320; q.items[12].y = 300; q.items[13].y = 300;
      try { window.reviewStudioDiagram(q); return ''; } catch (error) { return error.message; }
    }, fixture);
    assert.match(farHolder, /sostenga vertical|Acciones|transporte/i);

    await page.evaluate(p => window.reviewStudioDiagram(p), fixture);
    const studio = page.locator('#studioView');
    await studio.locator('[data-ai-apply]').click();
    await studio.locator('[data-play]').click();
    const panel = studio.locator('.studio-3d-panel');
    await panel.locator('canvas').waitFor({ state: 'visible', timeout: 45000 });
    await panel.evaluate(p => { p.dataset.inspectPositions = '1'; p.dataset.inspectCarry = '1'; p.dataset.inspectMotion = '1'; });
    assert.equal(await panel.getAttribute('data-realistic-engine'), 'v08-rigged', 'GLB realista v0.8 debe cargarse en Studio');
    async function seek(value) {
      await studio.locator('[data-time]').evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
      await page.waitForTimeout(120);
      return panel.evaluate(p => ({ pos: JSON.parse(p.dataset.positions), carry: JSON.parse(p.dataset.carryPose), motion: JSON.parse(p.dataset.motionPose) }));
    }
    const p0 = await seek(20), p1 = await seek(185), p2 = await seek(350), p3 = await seek(520), p4 = await seek(720);
    const pos = (snap, id) => snap.pos.find(o => o.id === id).position;
    for (const [runner, hoops] of [[1, [13, 14]], [7, [15, 16]]]) {
      assert.ok(pos(p0, runner)[0] < pos(p1, runner)[0] - 0.8, 'el corredor avanza hacia el primer aro');
      for (const [snap, hoopId] of [[p1, hoops[0]], [p2, hoops[1]]]) {
        const r = pos(snap, runner), h = pos(snap, hoopId);
        assert.ok(Math.abs(r[0] - h[0]) < 0.55 && Math.abs(r[2] - h[2]) < 0.55, JSON.stringify({ runner, hoopId, r, h }));
        // El aro vertical se apoya en el suelo: su centro queda a (.39+.05)·escala.
        assert.ok(h[1] > 0.35 && h[1] < 0.55, 'el aro vertical no se apoya en el suelo a la altura del tronco: ' + h[1]);
      }
      assert.ok(pos(p3, runner)[0] > pos(p2, runner)[0] + 0.8, 'el corredor continúa tras el segundo aro');
      assert.ok(pos(p4, runner)[0] < pos(p2, runner)[0] - 0.5 && pos(p4, runner)[2] < pos(p2, runner)[2] - 0.2, 'el corredor vuelve por fuera sin volver a cruzar');
    }
    for (const hoop of p1.carry) {
      assert.ok(Math.abs(hoop.ring[0]) < 1e-6, 'el aro sostenido debe estar vertical (rotation.x=0)');

    }
    // Agacharse y atravesar se superponen sin conflicto de canales; el tronco
    // y las piernas se flexionan de forma apreciable al cruzar el aro.
    const crouch = p1.motion[0];
    assert.ok(crouch.legs[0][0] < -0.55 && crouch.legs[1][0] < -0.55, 'el corredor flexiona las piernas al agacharse');
    assert.ok(crouch.arms[0][0] < 0.15 && crouch.arms[1][0] < 0.15, 'los brazos acompañan el paso agachado');
    // El portador mantiene los brazos elevados sujetando el aro.
    const holder = p4.motion[1];
 const holder2 = p4.motion[7];
 assert.ok(holder2.arms[0][0] < -0.4 && holder2.arms[1][0] < -0.4, 'los dos portadores sostienen el aro');
    assert.ok(holder.arms[0][0] < -0.4 && holder.arms[1][0] < -0.4, 'quien sostiene el aro mantiene los brazos en alto');
    assert.deepEqual(errors, []);
    console.log('OK hoop_cave: aros verticales sostenidos, aproximación, cuclillas, paso y vuelta con GLB realista v0.8');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
