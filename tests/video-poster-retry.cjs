const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGMUqchjIAUwkaR6VAOtNAAAvaUBDMNoVeMAAAAASUVORK5CYII=', 'base64');
const SCRIPT = fs.readFileSync(path.resolve(__dirname, '..', 'video-poster.js'));
let allowMedia = false;
let mediaRequests = 0;

const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><div id="card" class="video-thumb" data-video-url="/media/videos/x.mp4" data-poster-url="/media/images/ludo-importados/x-poster.jpg"><img src="/media/images/ludo-importados/x-poster.jpg" alt="Miniatura del vídeo"></div>');
    return;
  }
  if (req.url === '/video-poster.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(SCRIPT);
    return;
  }
  if (req.url.startsWith('/media/images/ludo-importados/x-poster.jpg')) {
    mediaRequests++;
    if (!allowMedia) {
      res.writeHead(401, { 'Cache-Control': 'private, no-store' });
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' });
    res.end(PNG);
    return;
  }
  res.writeHead(404);
  res.end();
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.goto(base + '/');
    await page.addScriptTag({ url: base + '/video-poster.js' });
    await page.evaluate(() => {
      window.displayMedia = value => String(value || '');
      const card = document.querySelector('#card');
      hydrateVideoThumbnail(card, card.dataset.videoUrl);
    });
    await page.waitForFunction(() => document.querySelector('#card')?.textContent.includes('Pulsa para reproducir'));
    assert.equal(mediaRequests, 1, 'initial poster request is rejected before authentication');
    allowMedia = true;
    await page.evaluate(() => window.dispatchEvent(new Event('ludomundo:media-ready')));
    await page.waitForFunction(() => document.querySelector('#card img')?.naturalWidth > 0, null, { timeout: 5000 });
    assert.equal(await page.locator('#card .video-play').count(), 1);
    assert.ok(!(await page.locator('#card').textContent()).includes('Pulsa para reproducir'));
    console.log('OK poster retry after authenticated media event (' + mediaRequests + ' requests)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
