import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { PORTFOLIO_DATA } from '../src/portfolio-data.js';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
const url = server.resolvedUrls.local[0];
let browser;
try {
  browser = process.argv.includes('--webkit')
    ? await webkit.launch()
    : await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  let navigations = 0;
  page.on('pageerror', error => errors.push(error.message));
  page.on('crash', () => errors.push('Page crashed'));
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  await page.route('**/*', route => {
    const src = route.request().url();
    return src.startsWith(url) || src.startsWith('blob:' + url) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    if (self !== top) return;
    // Headless engines normally allow autoplay. Keep the actual audio graph
    // suspended until the first tap, as on a fresh visit with autoplay blocked.
    let activated = false;
    window.addEventListener('click', () => { activated = true; }, { capture: true, once: true });
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.cabinContext = this;
        this.suspend();
      }
      resume() {
        return activated ? super.resume() : new Promise(() => {});
      }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination) {
        window.outputMeter = this.context.createAnalyser();
        connect.call(this, window.outputMeter);
      }
      return connect.call(this, destination, ...args);
    };
    // Use native Web Audio, but keep third-party players out of the measurements.
    const stats = window.audioStats = { count: 0, bytes: 0, peak: 0, active: 0 };
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = async function (...args) {
      stats.peak = Math.max(stats.peak, ++stats.active);
      try {
        const buffer = await decode.apply(this, args);
        stats.bytes += buffer.length * buffer.numberOfChannels * 4;
        stats.count++;
        return buffer;
      } finally {
        stats.active--;
      }
    };
    const cassette = window.cassette = { playing: false, volume: 0 };
    const Events = { READY: 'ready', PLAY: 'play', FINISH: 'finish', ERROR: 'error' };
    window.SC = { Widget: Object.assign(() => ({
      bind(event, handler) { cassette[event] = handler; },
      play() { cassette.playing = true; },
      pause() { cassette.playing = false; },
      setVolume(value) { cassette.volume = value; },
    }), { Events }) };
    window.YT = { Player: class {
      constructor(el, options) {
        this.frame = document.createElement('iframe');
        el.replaceWith(this.frame);
        queueMicrotask(() => options.events.onReady({ target: this }));
      }
      getIframe() { return this.frame; }
      playVideo() { window.playing = true; }
      pauseVideo() { window.playing = false; }
      mute() {}
    } };
  });

  const tap = selector => page.locator(selector).tap();
  async function inView(selector) {
    const { width, height } = page.viewportSize();
    const box = await page.locator(selector).boundingBox();
    assert(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1, selector + ' out of bounds ' + JSON.stringify(box));
    return box;
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#btn-bookshelf:enabled');
  await page.waitForFunction(() => ['suspended', 'interrupted'].includes(window.cabinContext?.state));
  assert.equal(await page.locator('#sound-label').textContent(), 'Play sound');
  assert.equal(await page.locator('#btn-sound').getAttribute('aria-pressed'), 'false');
  await tap('#btn-sound');
  await page.waitForFunction(() => {
    const samples = new Float32Array(window.outputMeter.fftSize);
    window.outputMeter.getFloatTimeDomainData(samples);
    return window.cabinContext.state === 'running' && samples.some(value => Math.abs(value) > 0.001);
  });
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound On');
  assert.equal(await page.locator('#btn-sound').getAttribute('aria-pressed'), 'true');
  console.log('First tap started audible output after blocked autoplay');
  for (let i = 0; i < 8; i++) {
    await tap('#btn-sound');
    await page.waitForTimeout(130);
    assert.equal(await page.locator('#sound-label').textContent(), i % 2 ? 'Sound On' : 'Sound Off');
    assert.equal(await page.locator('#btn-sound').getAttribute('aria-pressed'), String(i % 2 === 1));
  }
  await page.waitForFunction(() => window.audioStats.count >= 17);
  const stats = await page.evaluate(() => window.audioStats);
  console.log('Sound On', stats);
  assert.equal(stats.peak, 1);
  assert(stats.bytes < 28e6);
  assert.equal(await page.locator('.crt-player-mount iframe').count(), 0);

  // Headless tabs can stay visible even with another page in front.
  async function changeVisibility(hidden, event) {
    return page.evaluate(({ hidden, event }) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
      if (event) window.cassette[event]();
      delete document.hidden;
      return [window.cassette.playing, window.cassette.volume];
    }, { hidden, event });
  }
  assert.deepEqual(await changeVisibility(true, 'ready'), [false, 0]);
  assert.deepEqual(await changeVisibility(false), [true, 2.5]);
  assert.deepEqual(await changeVisibility(true), [false, 0]);
  assert.deepEqual(await changeVisibility(false), [true, 2.5]);
  await page.waitForFunction(() => window.cabinContext.state === 'running' &&
    document.getElementById('sound-label').textContent === 'Sound On');
  await tap('#btn-sound');
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound Off');
  assert.deepEqual(await changeVisibility(true), [false, 0]);
  assert.deepEqual(await changeVisibility(false), [false, 0]);
  await tap('#btn-sound');
  console.log('Cassette visibility, volume and Sound Off passed');

  // Tap the actual 3D spines at their projected centers on the 390 x 844 viewport.
  await tap('#btn-bookshelf');
  await page.waitForTimeout(1650);
  const picker = page.locator('#book-picker');
  await inView('#book-picker');
  const spines = [
    ['ddia', 66, 273], ['clrs', 116, 276], ['ostep', 166, 274], ['csapp', 213, 271],
    ['crafting-interpreters', 258, 277], ['hull', 302, 273], ['hikaru-1', 57, 608],
    ['hikaru-2', 85, 607], ['kh-1', 113, 606], ['kh-2', 140, 608],
    ['fate-ubw', 169, 605], ['hellsing-deluxe', 200, 600],
  ];
  for (const [id, x, y] of spines) {
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(430);
    assert.equal(await picker.inputValue(), id);
    await page.touchscreen.tap(194, 420);
    await page.waitForTimeout(590);
    assert.equal(await picker.inputValue(), '');
  }
  console.log('All 12 book spines passed');
  await picker.selectOption('crafting-interpreters');
  await page.waitForTimeout(550);
  await page.touchscreen.tap(194, 420);
  assert.equal(await picker.inputValue(), '');
  await tap('#btn-home');
  await tap('#btn-tv');
  await page.waitForFunction(() => window.playing);
  await page.waitForTimeout(1550);
  const frame = await inView('.crt-css-frame');
  const video = await inView('.crt-player-mount iframe');
  assert(video.width > 200 && video.height > 150);
  assert(video.x >= frame.x - 1 && video.y >= frame.y - 1 &&
    video.x + video.width <= frame.x + frame.width + 1 &&
    video.y + video.height <= frame.y + frame.height + 1);
  await tap('#btn-home');
  await page.waitForFunction(() => !window.playing);

  async function checkProject(index) {
    await page.waitForSelector('#project-page.is-readable');
    const project = PORTFOLIO_DATA.projects[index];
    const paper = await inView('#project-page');
    const title = await inView('#project-title');
    assert(title.y < paper.y + paper.height / 4);
    assert.equal(await page.locator('#project-title').textContent(), project.displayTitle);
    assert.equal(await page.locator('#project-link').getAttribute('href'), project.url);
    assert.equal(await page.locator('#project-notes').textContent(), project.journalPages.left);
    assert(await page.locator('#project-notes').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 19));
    assert(await page.locator('.project-writing').evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollTop === 0));
    for (const selector of ['#project-prev', '#project-next', '#project-link']) {
      assert((await inView(selector)).height >= 44);
    }
  }
  await tap('[data-station="projects"]');
  assert.equal(await page.locator('#journal-bottom-nav').count(), 0);
  for (let i = 0; i < PORTFOLIO_DATA.projects.length; i++) {
    await checkProject(i);
    await tap('#project-next');
  }
  await checkProject(0);
  await tap('#btn-home');

  for (const [width, height] of [[320, 568], [568, 320], [812, 375]]) {
    await page.setViewportSize({ width, height });
    for (const station of ['about', 'work', 'projects', 'links']) {
      const selector = '.nav-pill[data-station=' + station + ']';
      await inView(selector);
      await tap(selector);
      await page.waitForSelector(selector + '.is-active');
      await page.waitForTimeout(1300);
      if (station === 'projects') {
        await checkProject(0);
        const writing = page.locator('.project-writing');
        await writing.evaluate(el => { el.scrollTop = el.scrollHeight; });
        await page.waitForSelector('.project-writing:not(.has-more)');
        const end = await inView('.project-stack');
        assert(end.y + end.height <= (await inView('#project-next')).y + 1);
        await tap('#project-prev');
        await checkProject(PORTFOLIO_DATA.projects.length - 1);
        await tap('#project-next');
        await checkProject(0);
      }
      if (station === 'links') {
        await page.waitForFunction(() => window.audioStats.count >= 19);
        await page.waitForSelector('.radio-open-link[href^="mailto:"]');
        await inView('#radio-hud');
        await inView('.radio-open-link');
        assert(await page.locator('#radio-stream-text').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      }
    }
    await tap('#btn-home');
    await page.waitForTimeout(1050);
  }
  assert.equal(await page.evaluate(() => window.audioStats.peak), 1);
  assert.equal(navigations, 1);
  assert.deepEqual(errors, []);
  console.log('TV, station navigation, rotation and sound toggles passed without reloads');
} finally {
  await browser?.close();
  await server.close();
}
