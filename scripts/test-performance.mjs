// Smoke-test the production bundle with Chrome. Keep machine-dependent times
// informational and enforce budgets on actual WebGL work and transfer size.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { ShaderLib } from 'three';
import { preview } from 'vite';
import { optimizeCabinLighting } from '../src/lighting.js';

// A Three upgrade can change the shader chunks without breaking compilation.
optimizeCabinLighting();
for (const shader of [ShaderLib.standard, ShaderLib.physical]) {
  assert.equal(shader.fragmentShader.match(/if \(directLight\.visible && \(/g)?.length, 3,
    'Check the point, spot and directional light guards against this version of Three');
}

const files = await readdir('dist/assets');
assert.ok(!files.some(file => /^cabin-.*\.webp$/.test(file)), 'Cabin loading image shipped');
const models = files.filter(file => file.endsWith('.glb'));
assert.ok(models.length > 0, 'Run npm run build before the smoke test');
const server = await preview({ preview: { host: '127.0.0.1', open: false, port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Failed to (attach|load model)|Initial room mesh unavailable|Could not start|WebGLProgram|Texture marked for update|WebGL: INVALID|Using original HDR/.test(msg.text())) {
      errors.push(msg.text());
    }
  });
  const url = server.resolvedUrls.local[0];
  const scene = Promise.withResolvers();
  const assets = Promise.withResolvers();
  let received = 0;
  const journalArt = new Set();
  page.on('response', response => {
    if (/\.(glb|bin)$/.test(response.url()) && response.ok()) received++;
    if (/\/journal-.*\.webp$/.test(response.url()) && response.ok()) journalArt.add(response.url());
  });
  await page.route('**/*', async route => {
    const path = route.request().url();
    if (!path.startsWith(url)) return route.abort();
    if (/\/main-.*\.js$/.test(path)) await scene.promise;
    if (/\.(glb|bin)$|\/fireplace-[^/]+\.webp$/.test(path)) await assets.promise;
    return route.continue();
  });

  await page.addInitScript(() => {
    // Estimate immutable texture storage, including cubemaps and mip chains.
    // This is a regression budget, not a measurement of driver memory.
    const gl = WebGL2RenderingContext.prototype;
    const bound = new Map();
    const allocations = new Map();
    const { bindTexture, deleteTexture, texStorage2D } = gl;
    gl.bindTexture = function (target, texture) {
      bound.set(target, texture);
      return bindTexture.apply(this, arguments);
    };
    gl.deleteTexture = function (texture) {
      allocations.delete(texture);
      return deleteTexture.apply(this, arguments);
    };
    gl.texStorage2D = function (target, levels, format, width, height) {
      const pixelSize = format === this.RGBA16F ? 8 : 4;
      const faces = target === this.TEXTURE_CUBE_MAP ? 6 : 1;
      allocations.set(bound.get(target), width * height * faces * pixelSize * (levels > 1 ? 4 / 3 : 1));
      return texStorage2D.apply(this, arguments);
    };
    window.textureMB = () => Math.round([...allocations.values()].reduce((sum, n) => sum + n, 0) / 1e6);

    // Count draws between animation frames without shipping instrumented code.
    let calls = 0;
    let triangles = 0;
    window.samples = [];
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const proto = WebGL2RenderingContext.prototype;
      const original = proto[name];
      proto[name] = function (...args) {
        if (this.canvas.id === 'scene-canvas') {
          calls++;
          if (args[0] === this.TRIANGLES) {
            const count = name.startsWith('drawArrays') ? args[2] : args[1];
            triangles += count / 3 * (name.endsWith('Instanced') ? args.at(-1) : 1);
          }
        }
        return original.apply(this, args);
      };
    }
    function measure(time) {
      if (calls) window.samples.push({ time, calls, triangles });
      calls = triangles = 0;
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
  await page.locator('#scene-canvas').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.cabin-preview, #loader-veil').count(), 0);
  const station = id => page.locator(`[data-station="${id}"]`);
  await station('work').click();
  await page.locator('#station-links a').first().waitFor();
  // The first level of detail must really draw the 3D room, even when the
  // full Three.js module is still in transit. Navigation stays independent.
  await page.waitForFunction(() => window.samples.some(frame => frame.calls === 1 && frame.triangles > 500));
  const firstPass = await page.locator('#scene-canvas').evaluate(canvas => ({
    inert: canvas.inert,
    antialias: canvas.getContext('webgl2').getContextAttributes().antialias,
  }));
  assert.deepEqual(firstPass, { inert: true, antialias: false });
  scene.resolve();
  const live = page.locator('#scene-canvas:not([inert])');
  await live.waitFor();
  assert.equal(received, 0);
  await page.locator('[data-station="work"].is-active').waitFor();
  await page.keyboard.press('Escape');
  assets.resolve();
  await page.waitForFunction(n => performance.getEntriesByType('resource')
    .filter(r => /\.(glb|bin)$/.test(r.name)).length >= n, models.length);
  assert.equal(received, models.length);
  // Check all startup transfers before the first click in the live scene.
  // Exploring the cabin also requests the interactive sound recordings.
  await page.waitForTimeout(2500);
  const startupBytes = await page.evaluate(() =>
    performance.getEntriesByType('resource').reduce((sum, r) => sum + r.encodedBodySize, 0));
  assert.ok(startupBytes < 4_800_000, 'Startup resource budget exceeded');
  await page.locator('html.at-desk:not(.landing) #room-switch').click();
  await page.waitForFunction(() => window.playing === true);
  // Allow the last uploads, shadow refresh and the interaction rate boost to finish.
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.samples.length = 0; });
  await page.waitForFunction(() => window.samples.length >= 25);
  const { draws, triangles, fps, bytes, audioBytes } = await page.evaluate(() => {
    const median = window.samples.slice().sort((a, b) => a.calls - b.calls)[Math.floor(window.samples.length / 2)];
    const duration = window.samples.at(-1).time - window.samples[0].time;
    return {
      draws: median.calls,
      triangles: median.triangles,
      fps: Math.round((window.samples.length - 1) * 1000 / duration),
      bytes: performance.getEntriesByType('resource').reduce((sum, r) => sum + r.encodedBodySize, 0),
      audioBytes: performance.getEntriesByType('resource')
        .filter(r => r.name.includes('/assets/audio/')).reduce((sum, r) => sum + r.encodedBodySize, 0),
    };
  });
  const textureMB = await page.evaluate(() => window.textureMB());
  console.log({ models: received, draws, triangles, fps, startupBytes, bytes, audioBytes, textureMB });
  assert.ok(textureMB > 50 && textureMB < 155, 'Overview texture budget exceeded');
  assert.ok(triangles > 140_000 && triangles < 200_000, 'Unexpected overview triangle count');
  assert.ok(draws > 100 && draws < 315, 'Unexpected overview draw count');
  assert.ok(fps <= 26, 'Idle frame cap exceeded');
  assert.ok(bytes - audioBytes < 4_800_000, 'Scene resource budget exceeded');

  const coversLoaded = n => performance.getEntriesByType('resource')
    .filter(r => r.name.includes('/assets/books/')).length === n;
  assert.ok(await page.evaluate(coversLoaded, 0), 'Full book covers loaded before approaching the shelf');
  await page.mouse.click(102, 397);
  await page.waitForFunction(coversLoaded, 12);

  for (const id of ['about', 'work', 'projects', 'links']) {
    if (id === 'projects') assert.equal(journalArt.size, 0, 'Scrapbook art loaded before opening the journal');
    await station(id).click();
    await page.locator(`[data-station="${id}"].is-active`).waitFor();
    await page.waitForTimeout(800);
    if (id === 'work') {
      await page.mouse.click(639, 402);
      await page.waitForFunction(() => document.querySelector('#hover-tooltip').textContent.includes('PIN IT BACK'));
    }
    if (id === 'projects') {
      assert.equal(journalArt.size, 1, 'Only the first print should load on opening');
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(900);
      assert.equal(journalArt.size, 2, 'A page turn should fetch just the next print');
    }
  }
  assert.equal(await page.evaluate(() => window.playing), false);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.playing === true);
  // Detail maps stay alive for the return animation. After it settles the
  // journal, artwork and book textures should no longer occupy GPU memory.
  await page.waitForFunction(budget => window.textureMB() <= budget, textureMB + 3);
  console.log('Texture MB after returning to the overview', await page.evaluate(() => window.textureMB()));

  await station('work').click();
  await page.locator('[data-station="work"].is-active').waitFor();
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const gl = document.querySelector('#scene-canvas').getContext('webgl2');
    window.loss = gl.getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await page.locator('#scene-canvas[inert] ~ #station-links a').first().waitFor();
  await station('about').click();
  await page.evaluate(() => window.loss.restoreContext());
  await live.waitFor();
  await page.locator('[data-station="about"].is-active').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.playing === true);
  await page.waitForTimeout(2100);
  assert.deepEqual(errors, []);
  console.log('Progressive navigation, idle rendering, TV visibility and WebGL recovery passed.');
} finally {
  await browser?.close();
  await server.close();
}
