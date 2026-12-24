const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright');

const FACEBOOK_LINK = 'https://www.facebook.com/share/r/1dVigQa3VJ/?mibextid=prueba';
const CANONICAL_LINK = 'https://www.facebook.com/share/r/1dVigQa3VJ';
const TITLE = 'Juego de Facebook simulado';

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [path.join(__dirname, 'video_ai_local_server.py'), '0'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('El servidor local de prueba no arrancó: ' + stderr)); }, 20000);
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('exit', code => { clearTimeout(timer); reject(new Error('Servidor local terminado antes de tiempo (' + code + '): ' + stderr)); });
    child.stdout.on('data', chunk => {
      buffer += chunk;
      const line = buffer.split('\n')[0];
      if (!buffer.includes('\n')) return;
      try {
        const config = JSON.parse(line);
        clearTimeout(timer);
        child.removeAllListeners('exit');
        resolve({ child, ...config });
      } catch (error) {
        clearTimeout(timer);
        child.kill();
        reject(error);
      }
    });
  });
}

async function state(base, token) {
  const response = await fetch(base + '/__test__/state', { headers: { 'X-MotorLab-Token': token } });
  assert.equal(response.status, 200);
  return response.json();
}

(async () => {
  const server = await startServer();
  const { url: base, token, child } = server;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addInitScript(t => sessionStorage.setItem('ludomundo_final_sync_settings', t), token);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.goto(base);
    await page.waitForFunction(() => window.catalogReady && window.studioSync && document.querySelector('#videoAiView'), {}, { timeout: 30000 });
    await page.locator('#syncStatus').filter({ hasText: 'Confirmado' }).waitFor({ timeout: 10000 });

    // LUDO Vídeo IA is visible from the main/home interface and as a main tab.
    const homeTile = page.locator('.studio-dashboard button', { hasText: 'LUDO Vídeo IA' });
    assert.ok(await homeTile.isVisible());
    assert.ok(await page.locator('.tabs [data-view=video-ai]').isVisible());
    await homeTile.click();
    assert.ok(await page.locator('#videoAiView').isVisible());
    assert.ok(await page.locator('#homeView').isHidden());

    const form = page.locator('#videoAiForm');
    await form.locator('[name=url]').fill(FACEBOOK_LINK);
    assert.equal(await form.locator('[name=kind]').inputValue(), 'social');
    assert.ok(await form.locator('[name=file]').isVisible());
    assert.ok(await form.locator('[name=authorized]').isVisible());
    await form.locator('[data-metadata]').filter({ hasText: 'Facebook' }).waitFor({ timeout: 10000 });
    await form.locator('[name=authorized]').check();
    await form.locator('[name=consent]').check();
    await form.getByRole('button', { name: 'Analizar vídeo y crear juego' }).click();

    const dialog = page.locator('dialog.video-ai-review');
    await dialog.waitFor({ timeout: 20000 });
    assert.equal(await dialog.locator('textarea').count(), 16);
    assert.equal(await dialog.locator('textarea').first().inputValue(), TITLE);
    assert.ok(await dialog.locator('svg').isVisible());
    assert.ok(await dialog.locator('svg circle').count() > 0);
    await dialog.getByRole('checkbox', { name: /He revisado/ }).check();
    await dialog.getByText('Guardar juego, vídeo y representación', { exact: true }).click();

    await page.locator('#gameDialog').waitFor({ state: 'visible', timeout: 15000 });
    const detail = await page.locator('#gameDialog').textContent();
    assert.ok(detail.includes(TITLE));
    assert.ok(detail.includes('LUDO Studio'));
    assert.ok(await page.locator('#gameDialog .detail-video-player').isVisible());
    await page.evaluate(() => gameDialog.close());
    assert.match(await page.locator('[data-video-status]').textContent(), /Guardado confirmado por el NAS/);

    // The imported Facebook video is incorporated into the game library.
    await page.locator('[data-view=library]').click();
    await page.evaluate(title => { clearAllFilters(); document.querySelector('#search').value = title; renderGames(); }, TITLE);
    const card = page.locator('#gameGrid .game-card').first();
    await card.waitFor();
    assert.ok((await card.textContent()).includes(TITLE));
    const saved = await page.evaluate(() => {
      const game = games.find(g => g.title === 'Juego de Facebook simulado');
      const scene = window.studioSync.collect().find(r => r.data?.gameId === game.id);
      const override = JSON.parse(localStorage.getItem('ludomundo_final_game_overrides'))[game.id];
      return { game, scene, override };
    });
    assert.ok(saved.game.id.startsWith('video-'));
    assert.equal(saved.game.videoSource, CANONICAL_LINK);
    assert.match(saved.game.videoUrl, /^\/media\/videos\/ludo-importados\/[0-9a-f]{64}\.mp4$/);
    assert.match(saved.game.imageUrls[0], /^\/media\/images\/ludo-importados\/[0-9a-f]{64}-poster\.jpg$/);
    assert.match(saved.game.source, /^Facebook · Vídeo autorizado/);
    assert.equal(saved.game.needsReview, true);
    assert.equal(saved.game.title, TITLE);
    assert.equal(saved.scene.data.objects.length, 42);
    assert.equal(saved.override.title, TITLE);
    for (const field of ['description', 'age', 'material', 'space', 'intensity', 'organization', 'development', 'rules', 'variants', 'adaptations', 'safety']) {
      assert.ok(String(saved.game[field] || '').trim(), 'campo persistido: ' + field);
    }
    for (const media of [saved.game.videoUrl, saved.game.imageUrls[0]]) {
      const response = await fetch(base + media);
      assert.equal(response.status, 200);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    }
    await page.evaluate(() => { clearAllFilters(); document.querySelector('#sourceFilters input[value="Facebook"]').checked = true; document.querySelector('#search').value = ''; renderGames(); });
    await page.locator('#gameGrid .game-card').filter({ hasText: TITLE }).waitFor();
    await page.waitForFunction(title => {
      const card = [...document.querySelectorAll('#gameGrid .game-card')].find(c => c.textContent.includes(title));
      return card?.querySelector('.video-thumb img')?.naturalWidth > 0;
    }, TITLE, { timeout: 10000 });
    assert.equal(await page.locator('#gameGrid .game-card').filter({ hasText: TITLE }).locator('.video-thumb .video-play').count(), 1);

    // After reload the game remains in the library, confirmed by the server.
    await page.reload();
    await page.waitForFunction(() => window.catalogReady && window.studioSync && document.querySelector('#videoAiView'), {}, { timeout: 30000 });
    await page.locator('#syncStatus').filter({ hasText: 'Confirmado' }).waitFor({ timeout: 10000 });
    const afterReload = await page.evaluate(({ title, link }) => {
      const game = games.find(g => g.title === title);
      return {
        id: game?.id,
        source: game?.videoSource,
        canonical: game?.videoSource === link,
        scenes: window.studioSync.collect().filter(r => r.data?.gameId === game?.id).length,
      };
    }, { title: TITLE, link: CANONICAL_LINK });
    assert.ok(afterReload.id.startsWith('video-'));
    assert.equal(afterReload.canonical, true);
    assert.equal(afterReload.scenes, 1);
    await page.locator('[data-view=library]').click();
    await page.evaluate(title => { clearAllFilters(); document.querySelector('#search').value = title; renderGames(); }, TITLE);
    assert.equal(await page.locator('#gameGrid .game-card').count(), 1);

    const firstState = await state(base, token);
    assert.equal(firstState.fetchCalls.length, 1);
    assert.equal(firstState.generateCalls.length, 1);
    assert.equal(firstState.records.filter(r => r.type === 'game').length, 1);
    assert.equal(firstState.records.filter(r => r.type === 'studio-representation').length, 1);
    assert.equal(firstState.videos.length, 1);
    assert.equal(firstState.images.length, 1);

    // Repeating the same Facebook link reuses the saved card without new quota or media retrieval.
    await page.evaluate(() => switchView('video-ai'));
    await form.locator('[name=url]').fill(CANONICAL_LINK);
    await form.locator('[data-metadata]').filter({ hasText: 'Facebook' }).waitFor({ timeout: 10000 });
    await form.locator('[name=authorized]').check();
    await form.locator('[name=consent]').check();
    await form.getByRole('button', { name: 'Analizar vídeo y crear juego' }).click();
    await page.locator('#gameDialog').waitFor({ state: 'visible', timeout: 15000 });
    assert.ok((await page.locator('#gameDialog').textContent()).includes(TITLE));
    assert.match(await page.locator('[data-video-status]').textContent(), /ya tiene una ficha: Juego de Facebook simulado/);
    const secondState = await state(base, token);
    assert.equal(secondState.fetchCalls.length, 1);
    assert.equal(secondState.generateCalls.length, 1);
    assert.deepEqual(errors, []);
    console.log('OK LUDO Vídeo IA: home access, Facebook link, simulated analysis, review, archive, library and reload persistence');
  } finally {
    await browser.close();
    child.kill();
  }
})().catch(error => { console.error(error); process.exit(1); });
