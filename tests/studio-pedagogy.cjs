/* Flujo de persistencia pedagógica de Studio (fase 52) sobre la interfaz
 * real y aislada: compilar, deshacer/rehacer, guardar, recargar, actualizar,
 * reabrir, rechazar una ficha editada sin compilar, sincronizar y conservar
 * representaciones antiguas sin pedagogía. Usa el compilador y el validador
 * Python reales; no contacta con el NAS, PostgreSQL ni proveedores externos. */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const prelude = [
  'import json, sys',
  `sys.path.insert(0, ${JSON.stringify(root)})`,
  `sys.path.insert(0, ${JSON.stringify(path.join(root, 'backend'))})`
].join('\n');
const python = (body, input) => execFileSync('python3', ['-c', prelude + '\n' + body], {
  input, encoding: 'utf8', cwd: root
});
const fixtures = JSON.parse(python(`
from tests.test_pedagogical_persistence import model, scene
record = scene(with_pedagogy=False)
ball = record['objects'][2]
ball.pop('carryCues')
ball['x'] = 120
print(json.dumps({'model': model(), 'record': record}, ensure_ascii=False))
`));
const validateScene = data => python(`
from tests.test_pedagogical_persistence import server
server.validate_scene(json.load(sys.stdin))
`, JSON.stringify(data));

(async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.LUDO_CHROMIUM || undefined });
  try {
    const page = await browser.newPage(process.argv.includes("--tablet") ? {viewport:{width:1024,height:1366},hasTouch:true,isMobile:true} : {});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.route('**/*', route => {
      const request = route.request();
      if (request.url().endsWith('/catalog-studio.json')) {
        return route.fulfill({ path: path.join(root, 'catalog-studio.json') });
      }
      if (request.url() === 'http://localhost/') {
        return route.fulfill({ body: html, contentType: 'text/html' });
      }
      if (request.url().endsWith('/compile-pedagogical')) {
        const result = JSON.parse(python(`
from pedagogical_sequence import compilar_solicitud
print(json.dumps(compilar_solicitud(json.load(sys.stdin)), ensure_ascii=False))
`, JSON.stringify(request.postDataJSON())));
        return route.fulfill({ json: result });
      }
      return route.abort();
    });
    const load = async () => {
      await page.goto('http://localhost/');
      await page.evaluate(() => {
        window.switchView = () => {};
        window.games = [{ id: '120j-001', title: 'Juego' }];
        window.norm = value => String(value).toLowerCase();
        window.getSettings = () => ({ url: '/api', token: 'local-test' });
      });
      for (const file of ['catalog-client',
        ...['engine', 'contract', 'actions', 'state', 'navigation', 'materials', 'sequence']
          .map(name => 'studio-engine/' + name)]) {
        await page.addScriptTag({ path: path.join(root, file + '.js') });
      }
      const source = fs.readFileSync(path.join(root, 'studio-editor.js'), 'utf8');
      const cut = source.lastIndexOf('})();');
      assert.ok(cut > 0, 'cierre de studio-editor.js no encontrado');
      await page.addScriptTag({ content: source.slice(0, cut)
        + 'window.demo={openRecord,q,save,controls,play,get progress(){return progress}};})();' });
      assert.deepEqual(errors, []);
    };
    const edit = data => page.locator('[data-pedagogical-model]').evaluate((field, value) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }, JSON.stringify(data));
    const collect = () => page.evaluate(() => studioSync.collect());

    await load();
    await page.evaluate(async () => {
      const original=window.studioAutoGenerate, calls=[], out=document.createElement('p');
      window.studioAutoGenerate=async id=>{calls.push(id);return {message:"Lista"}};
      const g={id:"120j-007",title:"El espejo"};
      try {
        if(!window.studioAutoEnabled())throw Error("3D desactivado por defecto");
        await window.studioAutoAfterSave([g],out);
        if(out.textContent!=="El espejo: Lista")throw Error("Estado incorrecto");
        await window.studioAutoAfterSave([{...g,needsReview:true}],out);
        const box=document.querySelector('[data-auto3d-enabled]');
        box.click();
        await window.studioAutoAfterSave([g],out);
        if(calls.length!==1||calls[0]!==g.id||window.studioAutoEnabled())throw Error("Preferencias o revisión");
        box.click();
      } finally {window.studioAutoGenerate=original}
    });
    const legacy = fixtures.record;
    const model = fixtures.model;
    await page.evaluate(record => demo.openRecord(record), legacy);
    await page.evaluate(()=>{document.querySelector('[data-render-mode]').value='2d';demo.play.click()});
    await page.waitForFunction(()=>demo.progress>0,null,{timeout:5000});
    await page.evaluate(()=>demo.play.click());
    const paused=await page.evaluate(()=>demo.progress);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>demo.progress),paused);
    await page.evaluate(()=>demo.controls.querySelector('[data-reset]').click());
    assert.equal(await page.evaluate(()=>demo.progress),0);
    const field = page.locator('[data-pedagogical-model]');
    await edit(model);
    await page.evaluate(() => demo.q('[data-pedagogical-compile]').onclick());
    assert.match(await page.locator('[data-pedagogical-status]').textContent(), /Secuencia aplicada/);
    await page.locator('#studioView [data-act="undo"]').click();
    assert.equal(await field.inputValue(), '');
    await page.locator('#studioView [data-act="redo"]').click();
    assert.deepEqual(JSON.parse(await field.inputValue()), model);

    assert.equal(await page.evaluate(() => demo.save(false)), true);
    let rows = await collect();
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].data.pedagogy.model, model);
    validateScene(rows[0].data);

    await load();
    assert.deepEqual(await collect(), rows);
    await page.evaluate(record => demo.openRecord(record), rows[0].data);
    assert.deepEqual(JSON.parse(await field.inputValue()), model);
    assert.deepEqual(JSON.parse(await page.locator('[data-pedagogical-plan]').textContent()),
      rows[0].data.pedagogy.plan);
    await page.evaluate(() => {
      demo.q('[data-name]').value = 'Actualizada';
      demo.save(true);
    });
    rows = await collect();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].data.name, 'Actualizada');
    assert.deepEqual(rows[0].data.pedagogy.model, model);

    await edit({ ...model, nota: 'cambio' });
    assert.equal(await page.evaluate(() => demo.save(true)), false);
    assert.equal(await page.evaluate(() => demo.save(false)), false);
    assert.deepEqual(await collect(), rows);

    await page.evaluate(() => localStorage.clear());
    await load();
    await page.evaluate(saved => studioSync.apply(saved), rows);
    assert.deepEqual(await collect(), rows);
    await page.evaluate(record => demo.openRecord(record), legacy);
    assert.equal(await field.inputValue(), '');

    await edit(model);
    await page.evaluate(() => {
      window.running = demo.q('[data-pedagogical-compile]').onclick();
      demo.q('[data-pedagogical-model]').value = '{}';
    });
    await page.evaluate(() => window.running);
    assert.equal(await field.inputValue(), '{}');
    assert.match(await page.locator('[data-pedagogical-status]').textContent(), /cambió/);
    assert.deepEqual(errors, []);
    console.log('pedagogía: compilar, guardar, recargar, reabrir y sincronizar verificados');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
