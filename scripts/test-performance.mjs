// Smoke-test the production bundle with Chrome. Keep machine-dependent times
// informational and enforce budgets on actual WebGL work and transfer size.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const models = (await readdir('dist/assets')).filter(file => file.endsWith('.glb'));
assert.ok(models.length > 0, 'Run npm run build before the smoke test');
const server = await preview({ preview: { host: '127.0.0.1', open: false, port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Failed to (attach|load model)|Could not start|WebGLProgram|WebGL: INVALID|Using original HDR/.test(msg.text())) {
      errors.push(msg.text());
    }
  });
  const url = server.resolvedUrls.local[0];
  const scene = Promise.withResolvers();
  const assets = Promise.withResolvers();
  let received = 0;
  page.on('response', response => {
    if (response.url().endsWith('.glb') && response.ok()) received++;
  });
  await page.route('**/*', async route => {
    const path = route.request().url();
    if (!path.startsWith(url)) return route.abort();
    if (/\/main-.*\.js$/.test(path)) await scene.promise;
    if (/\.(glb|bin)$/.test(path)) await assets.promise;
    return route.continue();
  });

  await page.addInitScript(() => {
    // Count draws between animation frames without shipping instrumented code.
    let calls = 0;
    window.samples = [];
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const proto = WebGL2RenderingContext.prototype;
      const original = proto[name];
      proto[name] = function (...args) {
        if (this.canvas.id === 'scene-canvas') calls++;
        return original.apply(this, args);
      };
    }
    function measure(time) {
      if (calls) window.samples.push({ time, calls });
      calls = 0;
      requestAnimationFrame(measure);
    }
    requestAnimationFrame(measure);
    // Check playback requests without relying on an external video service.
    window.YT = {
      Player: class {
        constructor(el, options) {
          queueMicrotask(() => options.events.onReady({ target: this }));
        }
        playVideo() { window.playing = true; }
        pauseVideo() { window.playing = false; }
        mute() {}
      },
    };
  });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const station = id => page.locator(`[data-station="${id}"]`);
  await station('work').click();
  await page.locator('#station-preview a').first().waitFor();
  assert.equal(await page.evaluate(() => window.samples.length), 0);
  scene.resolve();
  const live = page.locator('body:not(.preview)');
  await live.waitFor();
  assert.equal(received, 0);
  await page.locator('[data-station="work"].is-active').waitFor();
  await page.keyboard.press('Escape');
  assets.resolve();
  await page.waitForFunction(n => performance.getEntriesByType('resource')
    .filter(r => r.name.endsWith('.glb')).length >= n, models.length);
  await page.waitForFunction(() => window.playing === true);
  assert.equal(received, models.length);
  // Allow the last uploads, shadow refresh and the interaction rate boost to finish.
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.samples.length = 0; });
  await page.waitForFunction(() => window.samples.length >= 25);
  const { draws, fps, bytes } = await page.evaluate(() => {
    const counts = window.samples.map(s => s.calls).sort((a, b) => a - b);
    const duration = window.samples.at(-1).time - window.samples[0].time;
    return {
      draws: counts[Math.floor(counts.length / 2)],
      fps: Math.round((counts.length - 1) * 1000 / duration),
      bytes: performance.getEntriesByType('resource').reduce((sum, r) => sum + r.encodedBodySize, 0),
    };
  });
  console.log({ models: received, draws, fps, bytes });
  assert.ok(draws > 100 && draws < 600, 'Unexpected overview draw count');
  assert.ok(fps <= 26, 'Idle frame cap exceeded');
  assert.ok(bytes < 13_000_000, 'Scene resource budget exceeded');

  for (const id of ['about', 'work', 'projects', 'links']) {
    await station(id).click();
    await page.locator(`[data-station="${id}"].is-active`).waitFor();
    await page.waitForTimeout(800);
    if (id === 'projects') {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(900);
    }
  }
  assert.equal(await page.evaluate(() => window.playing), false);
  await page.evaluate(() => {
    const gl = document.querySelector('#scene-canvas').getContext('webgl2');
    window.loss = gl.getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await page.locator('body.preview #station-preview a').first().waitFor();
  await station('about').click();
  await page.evaluate(() => window.loss.restoreContext());
  await live.waitFor();
  await page.locator('[data-station="about"].is-active').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.playing === true);
  await page.waitForTimeout(600);
  assert.deepEqual(errors, []);
  console.log('Progressive navigation, idle rendering, TV visibility and WebGL recovery passed.');
} finally {
  await browser?.close();
  await server.close();
}
