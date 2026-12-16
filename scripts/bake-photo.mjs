// This filter is deterministic, so apply it once to the source image instead
// of processing 1.2 million pixels on each visitor's main thread.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const photo = await readFile('public/assets/photo/wall_photo.jpg');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async url => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = 1280;
    const h = 960;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');

    // 1. Center-crop source image cleanly to 4:3
    const srcAspect = img.width / img.height;
    const dstAspect = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (srcAspect > dstAspect) {
      sw = img.height * dstAspect;
      sx = (img.width - sw) * 0.5;
    } else {
      sh = img.width / dstAspect;
      sy = (img.height - sh) * 0.5;
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

    // 2. Classic 2000s CCD digicam dreamy highlight halation bloom
    const bloomCv = document.createElement('canvas');
    bloomCv.width = 320;
    bloomCv.height = 240;
    const bctx = bloomCv.getContext('2d');
    bctx.filter = 'blur(5px) brightness(1.12) contrast(1.35)';
    bctx.drawImage(cv, 0, 0, 320, 240);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(bloomCv, 0, 0, w, h);
    ctx.restore();

    // 3. Early-2000s CCD color science, subtle radial CA, lifted cool shadows,
    //    warm sunlit highlights, fine ISO luma/chroma sensor grain & compact lens vignette
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;

    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return ((seed >>> 8) & 0xffff) / 65535 - 0.5;
    };

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR2 = cx * cx + cy * cy;

    for (let y = 0; y < h; y++) {
      const dy = y - cy;
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const r2 = (dx * dx + dy * dy) / maxR2;

        // Subtle compact digicam lens radial chromatic aberration
        const caShift = r2 * 2.2;
        const rx = Math.max(0, Math.min(w - 1, Math.round(x + (dx / w) * caShift * 2.0)));
        const bx = Math.max(0, Math.min(w - 1, Math.round(x - (dx / w) * caShift * 2.0)));

        const i = (y * w + x) * 4;
        const ir = (y * w + rx) * 4;
        const ib = (y * w + bx) * 4;

        let r = src[ir] / 255;
        let g = src[i + 1] / 255;
        let b = src[ib + 2] / 255;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowW = Math.max(0, 1 - lum * 2.2);
        const highW = Math.max(0, (lum - 0.45) * 1.8);

        // Punchy 2000s CCD contrast, slightly lifted cool-teal shadow floor & warm highlight rolloff
        r = r * 1.06 + highW * 0.045 - shadowW * 0.01 + 0.018;
        g = g * 1.04 + highW * 0.032 + shadowW * 0.014 + 0.016;
        b = b * 1.02 - highW * 0.018 + shadowW * 0.032 + 0.022;

        const sat = 1.08;
        const nLum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = nLum + (r - nLum) * sat;
        g = nLum + (g - nLum) * sat;
        b = nLum + (b - nLum) * sat;

        const vig = 1.0 - r2 * 0.28;
        r *= vig;
        g *= vig;
        b *= vig;

        const lumaN = rand() * 0.052;
        const chromaR = rand() * 0.024;
        const chromaB = rand() * 0.028;

        dst[i] = Math.max(0, Math.min(255, (r + lumaN + chromaR) * 255));
        dst[i + 1] = Math.max(0, Math.min(255, (g + lumaN * 0.85) * 255));
        dst[i + 2] = Math.max(0, Math.min(255, (b + lumaN + chromaB) * 255));
        dst[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle nostalgic warm digicam sheen sweep
    const sheen = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.75);
    sheen.addColorStop(0, 'rgba(255, 240, 210, 0.06)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(1, 'rgba(18, 28, 38, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    return cv.toDataURL('image/webp', 0.95).split(',')[1];
  }, 'data:image/jpeg;base64,' + photo.toString('base64'));
  await writeFile('src/wall-photo.webp', Buffer.from(result, 'base64'));
} finally {
  await browser.close();
}
