// Time the first visible cabin frame separately from navigation and scene controls.
// Collect frames during startup, then inspect them after closing the page.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { preview } from 'vite';

const local = process.argv.includes('--local');
const runs = 7;
const target = 160;

async function measure(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const client = await page.context().newCDPSession(page);
  if (!local) {
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false, latency: 55, downloadThroughput: 2_500_000, uploadThroughput: 1_000_000,
    });
  }
  await page.addInitScript(() => {
    if (window !== top) return;
    const observer = new MutationObserver(changes => {
      if (changes.some(({ target }) => target.id === 'scene-canvas' && !target.inert)) {
        performance.mark('controls-ready');
        observer.disconnect();
      }
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['inert'] });
  });

  const frames = [];
  client.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
    client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    frames.push({ time: metadata.timestamp * 1000, data });
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 640, maxHeight: 400 });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => performance.getEntriesByName('controls-ready').length > 0);
  const timings = await page.evaluate(() => ({
    origin: performance.timeOrigin,
    controls: Math.round(performance.getEntriesByName('controls-ready')[0].startTime),
  }));
  // Allow the compositor to present the scene even on a slow GPU.
  await page.waitForTimeout(250);
  await client.send('Page.stopScreencast');
  await page.close();

  for (const { time, data } of frames) {
    if (time <= timings.origin) continue;
    // The header, controls and a blank canvas don't count. Sample the middle
    // of the viewport for the contrast between the cabin walls and window.
    const pixels = await sharp(Buffer.from(data, 'base64'))
      .resize(48, 30).extract({ left: 0, top: 7, width: 48, height: 16 })
      .greyscale().raw().toBuffer();
    if (Math.max(...pixels) - Math.min(...pixels) > 40) {
      return { cabin: Math.round(time - timings.origin), controls: timings.controls };
    }
  }
  throw new Error('No visible cabin in the captured frames');
}

const server = await preview({
  configFile: false, build: { outDir: process.env.BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
});
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
  console.log('Cold navigation in ms,', local ? 'unthrottled localhost' : '55 ms latency, 20 Mbps down');
  const results = [];
  for (let i = 0; i < runs; i++) results.push(await measure(browser, server.resolvedUrls.local[0]));
  console.table(results);
  const median = key => results.map(r => r[key]).sort((a, b) => a - b)[Math.floor(runs / 2)];
  console.log('Median (ms)', { cabin: median('cabin'), controls: median('controls') });
  console.log('First cabin frame within', target, 'ms in', results.filter(r => r.cabin <= target).length, 'of', runs, 'runs');
} finally {
  await browser?.close();
  await server.close();
}
