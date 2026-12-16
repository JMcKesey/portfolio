// Run locally after changing the HDR or upgrading Three. Deploy the baked map,
// so clients don't each run the same GGX convolution on their GPU.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { build } from 'vite';

const result = await build({
  configFile: false,
  build: { write: false, lib: { entry: 'node_modules/three/build/three.module.js', formats: ['iife'], name: 'THREE' } },
});
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: result[0].output[0].code });
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const file = await readFile('public/assets/hdri/fireplace_1k.hdr');
  const { width, height, data } = new HDRLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const baked = await page.evaluate(({ width, height, raw }) => {
    const { WebGLRenderer, PMREMGenerator, DataTexture, RGBAFormat, HalfFloatType, LinearFilter } = window.THREE;
    const renderer = new WebGLRenderer();
    const source = new DataTexture(new Uint16Array(Uint8Array.fromBase64(raw).buffer), width, height, RGBAFormat, HalfFloatType);
    source.flipY = true;
    source.magFilter = source.minFilter = LinearFilter;
    source.needsUpdate = true;
    const env = new PMREMGenerator(renderer).fromEquirectangular(source);
    const gl = renderer.getContext();
    // One RGB strip, including all six faces and mip levels and 128 padding pixels.
    const output = new Uint8Array(256 * 2048 * 3);
    let offset = 0;
    for (const [lod, { width: size }] of env.texture.mipmaps.entries()) {
      for (const face of [1, 0, 2, 3, 4, 5]) {
        renderer.setRenderTarget(env, face, lod);
        const pixels = new Float32Array(size * size * 4);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, pixels);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Cannot read HDR cube');
        // WebGL render targets and imported cube maps have opposite X conventions.
        // Log encoding preserves highlights up to 1023 and resolves near-black values
        // to 0.000054. Lossless WebP then compresses neighboring RGB samples together.
        for (let i = 0; i < size * size; i++) {
          const pixel = (i ^ (size - 1)) * 4;
          for (let c = 0; c < 3; c++) {
            const intensity = Math.min(1023, Math.max(0, pixels[pixel + c]));
            output[offset++] = Math.round(Math.log2(1 + intensity * 1024) * 255 / 20);
          }
        }
      }
    }
    if (offset !== (256 * 2048 - 128) * 3) throw new Error('Unexpected PMREM size');
    return output.toBase64();
  }, { width, height, raw: Buffer.from(data.buffer).toString('base64') });
  await sharp(Buffer.from(baked, 'base64'), { raw: { width: 256, height: 2048, channels: 3 } })
    .webp({ lossless: true, effort: 6 })
    .toFile('src/fireplace.webp');
} finally {
  await browser.close();
}
