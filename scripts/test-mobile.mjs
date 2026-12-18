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
      suspend() {
        this.lastSuspend = super.suspend();
        return this.lastSuspend;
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
    const cassette = window.cassette = { playing: false, volume: 0, url: null, levels: [], plays: 0 };
    const Events = { READY: 'ready', PLAY: 'play', FINISH: 'finish', ERROR: 'error' };
    window.SC = { Widget: Object.assign((el) => ({
      bind(event, handler) {
        cassette[event] = handler;
        if (event === Events.READY) {
          cassette.url = new URL(el.src).searchParams.get('url');
          queueMicrotask(() => handler());
        }
      },
      play() {
        if (cassette.volume < 0.5 || cassette.volume > 1) throw new Error('Unexpected mobile playback volume: ' + cassette.volume);
        cassette.plays++;
        cassette.playing = true;
        cassette.play?.();
      },
      pause() { cassette.playing = false; },
      setVolume(value) {
        cassette.volume = value;
        cassette.levels.push(value);
      },
      load(trackUrl, opts) {
        cassette.url = trackUrl;
        cassette.volume = 100;
        opts?.callback?.();
      },
    }), { Events }) };
    window.YT = { Player: class {
      constructor(el, options) {
        window.tvMuted = options.playerVars.mute === 1;
        this.frame = document.createElement('iframe');
        el.replaceWith(this.frame);
        queueMicrotask(() => options.events.onReady({ target: this }));
      }
      getIframe() { return this.frame; }
      loadVideoById({ videoId }) { window.videoId = videoId; }
      playVideo() {
        if (!window.tvMuted) throw new Error('TV started with audio');
        window.playing = true;
      }
      pauseVideo() { window.playing = false; }
      mute() { window.tvMuted = true; }
      unMute() { window.tvMuted = false; }
      setVolume(v) { window.tvVolume = v; }
    } };
  });

  const tap = selector => page.locator(selector).tap();
  async function exploreCabin() {
    await page.waitForSelector('html.at-desk:not(.welcoming):not(.landing) #room-switch');
    await tap('#room-switch');
    await page.waitForSelector('#btn-bookshelf:enabled');
    assert(await page.locator('#room-switch').isHidden(), 'Room view should have no Back to desk button');
    await page.waitForTimeout(1500);
  }
  async function inView(selector) {
    const { width, height } = page.viewportSize();
    const box = await page.locator(selector).boundingBox();
    assert(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1, selector + ' out of bounds ' + JSON.stringify(box));
    return box;
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#btn-bookshelf:enabled', { state: 'attached' });
  await inView('.letter-photo');
  assert(await page.locator('#enter-cabin').isHidden());
  await page.waitForFunction(() => ['suspended', 'interrupted'].includes(window.cabinContext?.state));
  assert.equal(await page.locator('#sound-label').textContent(), 'Play sound');
  assert.equal(await page.locator('#btn-sound').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#sc-cassette-iframe').count(), 0);
  await tap('#btn-sound');
  await page.waitForFunction(() => {
    const samples = new Float32Array(window.outputMeter.fftSize);
    window.outputMeter.getFloatTimeDomainData(samples);
    return window.cabinContext.state === 'running' && samples.some(value => Math.abs(value) > 0.001);
  });
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound On');
  assert.equal(await page.locator('#btn-sound').getAttribute('aria-pressed'), 'true');
  await page.waitForSelector('#sc-cassette-iframe', { state: 'attached' });
  assert.equal(await page.locator('#sc-cassette-iframe').getAttribute('allow'), "autoplay; encrypted-media 'none'");
  await page.waitForFunction(() => window.cassette.playing && window.cassette.volume === 0.5);
  console.log('First tap started cabin audio and requested 0.5% cassette volume');
  await tap('.letter-photo');
  await page.waitForSelector('#letter[data-face="note"]:not(.turning)');
  await inView('.letter-note');
  await tap('.letter-note');
  await page.waitForFunction(() => document.querySelector('#welcome [role="status"]').textContent.includes('Try swapping tapes.'));
  await tap('#enter-cabin');
  await page.waitForSelector('#welcome.flying');
  await page.waitForSelector('#welcome', { state: 'hidden' });
  await inView('#room-switch');
  // Launch from the actual icon on the laptop screen, then finish a delivery.
  await page.waitForSelector('html.at-desk:not(.landing):not(.welcoming)');
  await page.touchscreen.tap(99, 311);
  const mail = page.locator('.air-mail-input');
  await mail.waitFor({ state: 'attached' });
  assert(await mail.evaluate(el => el === document.activeElement), 'Air Mail did not focus the keyboard');
  const message = await mail.getAttribute('aria-description');
  await page.keyboard.type('zx');
  assert.equal(await mail.inputValue(), 'z');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(message);
  assert.equal(await mail.inputValue(), message);
  await page.waitForTimeout(1300);
  await page.touchscreen.tap(272, 507);
  assert.notEqual(await mail.getAttribute('aria-description'), message, 'Next flight did not load');
  await page.touchscreen.tap(55, 312);
  await mail.waitFor({ state: 'detached' });
  await page.waitForSelector('html.using-computer');
  assert(await page.locator('#room-switch').isHidden(), 'Laptop view should have no Back to desk button');
  await page.touchscreen.tap(195, 675);
  await page.waitForSelector('html.at-desk:not(.using-computer)');
  await inView('#room-switch');
  await page.waitForTimeout(1300);
  console.log('Air Mail launch, correction, delivery, next flight and exit passed');
  // The three shortcuts below Air Mail work directly from the desk.
  for (const [station, y] of [['bookshelf', 336], ['work', 373], ['projects', 410]]) {
    await page.touchscreen.tap(99, y);
    await page.waitForSelector('#room-switch', { state: 'hidden' });
    if (station === 'bookshelf') {
      assert.equal(await page.locator('.nav-pill.is-active').count(), 0);
    } else {
      await page.waitForSelector('.nav-pill[data-station="' + station + '"].is-active');
    }
    await page.waitForTimeout(1350);
    if (station === 'work') assert(await page.locator('#work-ink').isHidden(), 'Work should show the entire board');
    await tap('#btn-home');
    await page.waitForSelector('html.at-desk:not(.using-computer)');
    await page.waitForTimeout(1450);
  }
  console.log('Laptop shortcuts opened Bookshelf, Work and Projects');
  // Pan to the left edge of the desk and pick up the figure by its nameplate.
  async function drag(x, y, toX, toY) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(toX, toY, { steps: 8 });
    await page.mouse.up();
  }
  await drag(29, 418, 376, 418);
  await page.waitForTimeout(1300);
  async function tapBareDesk(x, y) {
    await page.touchscreen.tap(x, y);
    assert(await page.locator('html.at-desk:not(.welcoming):not(.using-computer)').count(),
      'Tapping the desk navigated away at ' + [x, y]);
    assert.equal(await page.locator('dialog[open], #sip-cocoa[aria-busy="true"]').count(), 0);
  }
  await tapBareDesk(194, 562); // Bare wood.
  await tapBareDesk(202, 505); // Gap between the cassette player and the figure.
  await page.touchscreen.tap(256, 509); // The old plane hitbox covered this part of the base.
  await page.waitForSelector('.figure-view.held');
  await page.touchscreen.tap(202, 537);
  assert(await page.locator('.figure-view.held').isVisible(), 'Tapping the nameplate put the figure down');
  await drag(236, 447, 42, 511);
  await page.waitForSelector('.figure-view.held.turned');
  await page.touchscreen.tap(32, 195);
  await page.waitForSelector('.figure-view', { state: 'hidden' });
  // Desk pan should survive the inspection. Pick the toy up again by its helmet.
  await page.touchscreen.tap(246, 458);
  await page.waitForSelector('.figure-view.held');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.figure-view', { state: 'hidden' });
  console.log('Notion figure pickup, rotation, click-away and Escape passed');
  // Pan across from the figure to the mug and the paper beside the keyboard.
  await drag(335, 420, 45, 420);
  await drag(335, 420, 45, 420);
  await page.waitForTimeout(1300);
  await tapBareDesk(276, 495); // Mat between the mug and the project book.
  await page.touchscreen.tap(202, 477);
  const sipping = '#sip-cocoa[aria-busy="true"]';
  await page.waitForSelector(sipping, { state: 'attached' });
  await page.touchscreen.tap(202, 524);
  assert(await page.locator('#todo-view').isHidden(), 'A second tap went through the lifted mug');
  await page.waitForSelector(sipping, { state: 'detached' });
  assert(await page.locator('html.at-desk').count(), 'Tapping the mug opened the journal behind it');
  await page.touchscreen.tap(202, 524);
  await page.waitForSelector('#todo-view.reading');
  await page.waitForTimeout(550);
  await inView('#todo-view canvas');
  await page.touchscreen.tap(32, 195);
  await page.waitForSelector('#todo-view', { state: 'hidden' });
  await page.touchscreen.tap(202, 524);
  await page.waitForSelector('#todo-view.reading');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#todo-view', { state: 'hidden' });
  console.log('Taking a sip, to-do pickup, click-away and Escape passed');
  await page.touchscreen.tap(353, 503);
  await page.waitForSelector('.nav-pill[data-station="projects"].is-active');
  await tap('#btn-home');
  await page.waitForSelector('html.at-desk');
  console.log('Bare desk and mat ignored taps, journal cover opened Projects');
  await exploreCabin();
  // The three folded drafts are close together on the rug. A tap must
  // unfold the right one without picking up the About plane on the desk.
  for (const [number, x, y] of [[1, 244, 740], [2, 324, 722], [3, 332, 761]]) {
    await page.touchscreen.tap(x, y);
    await page.waitForSelector('#draft-view.reading');
    assert.equal(await page.locator('#draft-view').getAttribute('aria-label'), 'Discarded draft ' + number);
    await inView('#draft-view canvas');
    if (number === 2) await page.keyboard.press('Escape');
    else await page.touchscreen.tap(32, 195);
    await page.waitForSelector('#draft-view', { state: 'hidden' });
  }
  console.log('Discarded paper planes unfolded individually and returned to the rug');
  // Only the right edge of the plaque is visible from the portrait overview.
  await page.touchscreen.tap(32, 272);
  await page.waitForSelector('#hud-audio-corner', { state: 'hidden' });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('[data-station="about"].is-active').count(), 0);
  assert(await page.locator('#postcard-ink').isHidden(), 'The plaque should not pick up the postcard');
  await page.touchscreen.tap(195, 422);
  assert(await page.locator('#hud-audio-corner').isHidden(), 'The plaque should stay centered when tapped');
  await page.touchscreen.tap(195, 640);
  await page.waitForSelector('#btn-bookshelf');
  await page.waitForTimeout(1500);
  console.log('Mantel plaque close-up and click-away passed');
  // The plane replaces the mantel card until the visitor picks it up again.
  await page.touchscreen.tap(250, 571);
  await page.waitForSelector('#welcome:not([hidden]) .letter-photo');
  await tap('.letter-photo');
  await page.waitForSelector('#letter[data-face="note"]:not(.turning)');
  await tap('#enter-cabin');
  await page.waitForSelector('#welcome.flying');
  await page.waitForSelector('#enter-cabin', { state: 'hidden' });
  await page.touchscreen.tap(190, 370);
  await page.waitForSelector('#welcome', { state: 'hidden' });
  await exploreCabin();
  console.log('Intro, flight to the desk, replay and skip passed');
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound On');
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
  async function changeVisibility(hidden) {
    await page.evaluate(hidden => {
      if (hidden) Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  }
  await changeVisibility(true);
  await page.waitForFunction(() => window.cabinContext.state !== 'running');
  assert.deepEqual(await page.evaluate(() => [window.cassette.playing, window.cassette.volume]), [false, 0]);
  await changeVisibility(false);
  await page.waitForFunction(() => window.cabinContext.state === 'running');
  assert.deepEqual(await page.evaluate(() => [window.cassette.playing, window.cassette.volume]), [true, 0.5]);
  const firstTrack = await page.evaluate(() => window.cassette.url);
  await page.evaluate(() => window.cassette.finish());
  assert.notEqual(await page.evaluate(() => window.cassette.url), firstTrack);
  assert.equal(await page.evaluate(() => window.cassette.volume), 0.5);
  await changeVisibility(true);
  await changeVisibility(false);
  // WebKit can still report the pre-switch 'running' state until the
  // asynchronous suspend completes. Wait for the actual resume before M.
  await page.evaluate(() => window.cabinContext.lastSuspend);
  await page.waitForFunction(() => window.cabinContext.state === 'running' &&
    document.getElementById('sound-label').textContent === 'Sound On');
  await page.keyboard.press('m');
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound Off');
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  await changeVisibility(true);
  await changeVisibility(false);
  await page.waitForFunction(() => window.cabinContext.state !== 'running');
  assert.equal(await page.locator('#sound-label').textContent(), 'Sound Off');
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  await tap('#btn-sound');
  await page.waitForFunction(() => window.cabinContext.state === 'running');
  assert.equal(await page.evaluate(() => window.cassette.playing), true);
  console.log('Cabin ambience, cassette visibility and mute shortcut passed');

  // Tap the actual 3D spines at their projected centers on the 390 x 844 viewport.
  await tap('#btn-bookshelf');
  await page.waitForTimeout(1650);
  assert.equal(await page.locator('#book-picker, .hud-bottom select').count(), 0);
  const spines = [
    ['ddia', 66, 273], ['clrs', 116, 276], ['ostep', 166, 274], ['csapp', 213, 271],
    ['crafting-interpreters', 258, 277], ['hull', 302, 273], ['hikaru-1', 57, 608],
    ['hikaru-2', 85, 607], ['kh-1', 113, 606], ['kh-2', 140, 608],
    ['fate-ubw', 169, 605], ['hellsing-deluxe', 200, 600],
  ];
  for (const [id, x, y] of spines) {
    // Mobile fetches the full cover only when its book is picked up.
    const [cover] = await Promise.all([
      page.waitForResponse(new URL('/assets/books/' + id + '.jpg', url).href),
      page.touchscreen.tap(x, y),
    ]);
    assert(cover.ok(), id);
    await page.waitForTimeout(430);
    await page.touchscreen.tap(194, 420);
    await page.waitForTimeout(590);
  }
  // Escape leaves the shelf in one press only if the last book was returned.
  await page.keyboard.press('Escape');
  await inView('#btn-bookshelf');
  console.log('All 12 book spines passed without a dropdown');

  // Tap the tiny keys in the overview, then the enlarged pause key and top tape.
  await page.waitForTimeout(1500);
  const playsBeforeLift = await page.evaluate(() => {
    window.cassette.levels = [];
    return window.cassette.plays;
  });
  await page.touchscreen.tap(225, 556);
  await page.waitForSelector('#hud-audio-corner[hidden]', { state: 'attached' });
  await page.waitForTimeout(1500);
  const levels = await page.evaluate(() => window.cassette.levels);
  assert(levels.length > 1 && levels.length <= 16);
  assert(levels.every((v, i) => v > (levels[i - 1] ?? 0.5)));
  assert.equal(levels.at(-1), 1);
  assert.equal(await page.evaluate(() => window.cassette.plays), playsBeforeLift);
  await changeVisibility(true);
  assert.equal(await page.evaluate(() => window.cassette.volume), 0);
  await changeVisibility(false);
  await page.waitForFunction(() => window.cabinContext.state === 'running');
  assert.equal(await page.evaluate(() => window.cassette.volume), 1);
  for (const [x, y] of [[122, 588], [192, 680]]) {
    await page.touchscreen.tap(x, y);
    assert(await page.locator('#hud-audio-corner').isHidden(), 'Tap missed the cassette close-up');
  }
  assert.equal(await page.evaluate(() => window.cassette.volume), 1);
  await page.touchscreen.tap(38, 405);
  await inView('#btn-tv');
  await page.waitForFunction(() => window.cassette.volume === 0.5);
  console.log('Cassette volume followed pickup, tape change and return to the desk');
  await tap('#btn-tv');
  await page.waitForFunction(() => window.playing);
  assert.equal(await page.evaluate(() => window.tvMuted), true);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => window.videoId), PORTFOLIO_DATA.crtChannels[1].videoId);
  assert.equal(await page.evaluate(() => window.tvMuted), true);
  await page.waitForTimeout(1550);
  const frame = await inView('.crt-css-frame');
  const video = await inView('.crt-player-mount iframe');
  assert(video.width > 200 && video.height > 150);
  assert(video.x >= frame.x - 1 && video.y >= frame.y - 1 &&
    video.x + video.width <= frame.x + frame.width + 1 &&
    video.y + video.height <= frame.y + frame.height + 1);
  assert.equal(await page.locator('.crt-click-shield').evaluate(el => getComputedStyle(el).pointerEvents), 'auto');
  const volKnobX = Math.round(frame.x + frame.width + 48);
  const volKnobY = Math.round(frame.y + frame.height * 0.5);
  await page.touchscreen.tap(volKnobX, volKnobY);
  assert.equal(await page.evaluate(() => window.tvMuted), false);
  assert.equal(await page.evaluate(() => window.tvVolume), 82);
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  assert((await page.locator('.crt-osd').textContent()).includes('VOL'));
  await page.touchscreen.tap(volKnobX, volKnobY);
  assert.equal(await page.evaluate(() => window.tvMuted), true);
  assert.equal(await page.evaluate(() => window.cassette.playing), true);
  assert((await page.locator('.crt-osd').textContent()).includes('MUTE'));
  await page.touchscreen.tap(volKnobX, volKnobY);
  assert.equal(await page.evaluate(() => window.tvMuted), false);
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  await tap('#btn-home');
  await page.waitForFunction(() => !window.playing);
  assert.equal(await page.evaluate(() => window.tvMuted), true);
  assert.equal(await page.evaluate(() => window.cassette.playing), true);
  assert.equal(await page.evaluate(() => window.cassette.volume), 0.5);
  assert.equal(await page.locator('.crt-static-burst').evaluate(el => el.classList.contains('is-active')), true);

  // Watch the actual lift and turn. At rest the letters should be rendered
  // at native size, with no remaining perspective scale on the text.
  await page.evaluate(() => {
    window.paperMotion = {};
    for (const paper of document.querySelectorAll('.paper-ink')) {
      const observer = new MutationObserver(() => {
        if (!paper.hidden && paper.style.transform.startsWith('matrix3d(') && +paper.style.opacity > 0) {
          window.paperMotion[paper.id] = true;
          observer.disconnect();
        }
      });
      observer.observe(paper, { attributes: true, attributeFilter: ['style'] });
    }
  });
  async function checkPaper(selector, text) {
    await page.waitForSelector(selector + '.is-readable');
    const paper = await inView(selector);
    const header = await inView('.hud-top');
    assert(paper.y > header.y + header.height);
    assert(await page.locator(selector).evaluate(el => el.style.transform.startsWith('translate(')));
    const notes = page.locator(selector + ' p');
    assert.equal(await notes.textContent(), text);
    if (selector === '#postcard-ink') {
      // The visible lettering is now drawn, with the text mirrored for screen readers.
      assert(await page.locator(selector + ' canvas').evaluate(c => {
        const ink = c.getContext('2d').getImageData(0, c.height * .22, c.width, c.height * .63);
        let black = 0;
        for (let i = 0; i < ink.data.length; i += 4) if (ink.data[i] < 45 && ink.data[i+3]) black++;
        return black > ink.width * ink.height * .015 && c.width >= c.clientWidth && c.height >= c.clientHeight;
      }), 'Missing or undersized ink on the About postcard');
      return;
    }
    assert(await notes.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16 &&
      el.scrollWidth <= el.clientWidth + 1));
  }
  await tap('[data-station="about"]');
  await checkPaper('#postcard-ink', PORTFOLIO_DATA.aboutPostcard.message);
  await page.touchscreen.tap(194, 420);
  await page.waitForSelector('#postcard-ink', { state: 'hidden' });
  await page.waitForTimeout(600);
  await page.touchscreen.tap(194, 420);
  await checkPaper('#postcard-ink', PORTFOLIO_DATA.aboutPostcard.message);
  // About must fold the note back onto the desk. The same tap should
  // still pick up the plane after reading and flipping both sides.
  await tap('#btn-home');
  await page.waitForSelector('#postcard-ink', { state: 'hidden' });
  await page.waitForTimeout(1100);
  await page.touchscreen.tap(250, 571);
  await page.waitForSelector('#welcome .letter-photo');
  await tap('[data-station="about"]');
  await checkPaper('#postcard-ink', PORTFOLIO_DATA.aboutPostcard.message);
  await tap('[data-station="work"]');
  await page.waitForTimeout(1500);
  const jobs = [...PORTFOLIO_DATA.currently, ...PORTFOLIO_DATA.previously];
  for (const [id, x, y] of [['42macros', 85, 440], ['intuit', 127, 363], ['verily', 199, 446],
    ['lyft', 249, 364], ['notion', 307, 436]]) {
    await page.touchscreen.tap(x, y);
    const job = jobs.find(entry => entry.id === id);
    await checkPaper('#work-ink', job.backNotes);
    assert.equal(await page.locator('#work-ink h2').textContent(), job.displayOrg);
    if (id === 'notion') {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.waitForSelector('.work-writing.has-more');
      const writing = page.locator('.work-writing');
      await writing.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await page.waitForSelector('.work-writing:not(.has-more)');
      const end = await inView('#work-ink p');
      assert(end.y + end.height <= (await inView('#work-ink footer')).y + 1);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(500);
    }
    await page.touchscreen.tap(190, 400);
    await page.waitForSelector('#work-ink', { state: 'hidden' });
    await page.waitForTimeout(650);
  }
  assert.deepEqual(await page.evaluate(() => window.paperMotion), { 'postcard-ink': true, 'work-ink': true });
  console.log('Postcard flip and all five work papers passed');
  await tap('#btn-home');
  await page.waitForTimeout(1000);

  async function checkProject(index) {
    await page.waitForSelector('#project-page.is-readable');
    // Touches work during the last bit of camera travel. Measure layout once
    // the sheet is flat so its opposite corners share the same baseline.
    await page.waitForFunction(() => document.getElementById('project-page').style.transform.startsWith('translate('));
    assert.equal(await page.locator('.project-sheet').count(), 1);
    const project = PORTFOLIO_DATA.projects[index];
    const paper = await inView('#project-page');
    const title = await inView('#project-title');
    assert(title.y < paper.y + paper.height / 4);
    assert.equal(await page.locator('#project-title').textContent(), project.displayTitle);
    const link = page.locator('#project-link');
    assert.equal(await link.getAttribute('href'), project.url ?? null);
    assert.equal(await link.isVisible(), Boolean(project.url));
    assert.equal(await page.locator('.project-stack').isVisible(), Boolean(project.stack));
    if (project.id === 'cabin') {
      assert.equal(await link.textContent(), '');
      assert.equal(await page.locator('.project-stack span').textContent(), '');
    }
    const inserts = page.locator('.project-sheet .journal-insert');
    assert.equal(await inserts.count(), 1);
    assert.equal(await inserts.first().getAttribute('alt'), project.artwork);
    await inserts.evaluateAll(images => Promise.all(images.map(img => img.decode())));
    assert(await inserts.evaluateAll(images => images.every(img => img.naturalWidth && img.clientHeight > 0)));
    assert.equal(await page.locator('#project-notes').textContent(), project.journalPages.left);
    assert(await page.locator('#project-notes').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 19));
    assert(await page.locator('.project-writing').evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollTop === 0));
    if (project.url) assert((await inView('#project-link')).height >= 44);
    for (const selector of ['#project-prev', '#project-next']) {
      assert((await inView(selector)).height >= 44);
    }
  }
  // Observe intermediate frames too. The final text alone cannot tell us if
  // the journal opened blank or the old entry disappeared before it turned.
  await page.evaluate(() => {
    const journal = document.querySelector('#project-page');
    const sheet = journal.querySelector('.project-sheet');
    const motion = window.journalMotion = { opening: false, next: false, prev: false, blank: false };
    let firstTitle;
    const observer = new MutationObserver(() => {
      if (journal.hidden) return;
      const old = journal.querySelector('.project-sheet[inert]');
      if (!old) {
        if (motion.opening || journal.classList.contains('is-readable') || +journal.style.opacity <= 0) return;
        // The camera may approach from the desk or pull back from a close-up.
        const title = journal.querySelector('h2').getBoundingClientRect();
        if (title.top < innerHeight && title.left < innerWidth && title.bottom > 0 && title.right > 0) {
          firstTitle ??= title;
          motion.opening = Math.hypot(title.x - firstTitle.x, title.y - firstTitle.y) > 8;
        }
        return;
      }
      if (+getComputedStyle(sheet).opacity === 0 && +getComputedStyle(old).opacity === 0) motion.blank = true;
      if (old.style.transform && sheet.style.clipPath) motion.next = true;
      if (sheet.style.transform && old.style.clipPath) motion.prev = true;
      if (motion.next && motion.prev) observer.disconnect();
    });
    observer.observe(journal, { attributes: true, attributeFilter: ['style'], subtree: true });
  });
  await tap('[data-station="projects"]');
  assert.equal(await page.locator('#journal-bottom-nav').count(), 0);
  for (let i = 0; i < PORTFOLIO_DATA.projects.length; i++) {
    await checkProject(i);
    await tap('#project-next');
  }
  await checkProject(0);
  assert.equal(await page.evaluate(() => window.journalMotion.opening), true);
  await tap('#project-prev');
  await checkProject(PORTFOLIO_DATA.projects.length - 1);
  assert.deepEqual(await page.evaluate(() => window.journalMotion),
    { opening: true, next: true, prev: true, blank: false });
  await tap('#project-next');
  await checkProject(0);
  console.log('Project ink followed opening and both page turns');
  await tap('#btn-home');

  for (const [width, height] of [[320, 568], [568, 320], [812, 375]]) {
    await page.setViewportSize({ width, height });
    for (const station of ['about', 'work', 'projects', 'links']) {
      const selector = '.nav-pill[data-station=' + station + ']';
      await inView(selector);
      await tap(selector);
      await page.waitForSelector(selector + '.is-active');
      await page.waitForTimeout(1300);
      if (station === 'about') await checkPaper('#postcard-ink', PORTFOLIO_DATA.aboutPostcard.message);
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
        await page.waitForSelector('#frequency-ink.is-readable');
        await inView('#frequency-ink');
        assert.equal(await page.locator('#frequency-ink li').count(), 5);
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
  assert.equal(await page.locator('#sc-cassette-iframe').count(), 1);
  assert.equal(navigations, 1);
  assert.deepEqual(errors, []);
  console.log('TV, station navigation, rotation and sound toggles passed without reloads');

  // Simulate phones where only the device's volume controls work.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true, get: () => 1, set() {},
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  // Returning visitors may still have the old dismissal flag.
  await page.evaluate(() => localStorage.setItem('cabin:postcard-read', '1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#welcome .letter-photo');
  assert(await page.locator('.letter-note').isHidden(), 'Reload should start on the photo side');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#btn-bookshelf:enabled', { state: 'attached' });
  await page.waitForFunction(() => ['suspended', 'interrupted'].includes(window.cabinContext?.state));
  await tap('#btn-sound');
  await page.waitForFunction(() => window.cabinContext.state === 'running');
  await exploreCabin();
  assert.equal(await page.locator('#sc-cassette-iframe').count(), 0);
  async function pickUpDeck() {
    await page.touchscreen.tap(225, 556);
    await page.waitForSelector('#hud-audio-corner[hidden]', { state: 'attached' });
    await page.waitForTimeout(1500);
  }
  await pickUpDeck();
  await page.waitForFunction(() => window.cassette.playing);
  assert.equal(await page.evaluate(() => window.cassette.volume), 1);
  const pickedTrack = await page.evaluate(() => window.cassette.url);
  await page.touchscreen.tap(38, 405);
  await inView('#btn-tv');
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  // Neither a late iframe event nor restoring a tab can restart music on the desk.
  await page.evaluate(() => { window.cassette.play(); window.cassette.finish(); });
  await changeVisibility(true);
  await changeVisibility(false);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  assert.equal(await page.evaluate(() => window.cabinContext.state), 'running');
  await pickUpDeck();
  assert.equal(await page.evaluate(() => window.cassette.playing), true);
  assert.equal(await page.evaluate(() => window.cassette.url), pickedTrack);
  await page.touchscreen.tap(122, 588);
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await pickUpDeck();
  assert.equal(await page.evaluate(() => window.cassette.playing), false, 'Manual pause must persist');
  await page.touchscreen.tap(215, 588);
  await page.waitForFunction(() => window.cassette.playing);
  await tap('#btn-home');
  assert.equal(await page.evaluate(() => window.cassette.playing), false);
  assert.deepEqual(errors, []);
  console.log('Locked-volume phones only play while held and preserve manual pause');
} finally {
  await browser?.close();
  await server.close();
}
