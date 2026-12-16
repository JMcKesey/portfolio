// Run locally after changing the HDR or upgrading Three. Deploy the baked map,
// so clients don't each run the same GGX convolution on their GPU.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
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
    const output = [];
    for (const [lod, { width: size }] of env.texture.mipmaps.entries()) {
      for (const face of [1, 0, 2, 3, 4, 5]) {
        renderer.setRenderTarget(env, face, lod);
        const pixels = new Float32Array(size * size * 4);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, pixels);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Cannot read HDR cube');
        // WebGL render targets and imported cube maps have opposite X conventions.
        // Store the three half-float channels as deltas to improve compression.
        for (let c = 0; c < 3; c++) {
          let previous = 0;
          for (let i = 0; i < size * size; i++) {
            const half = THREE.DataUtils.toHalfFloat(pixels[(i ^ (size - 1)) * 4 + c]);
            const value = Math.round(half / 16); // retain exponent and 6 fraction bits
            output.push(value - previous);
            previous = value;
          }
        }
      }
    }
    return new Uint8Array(new Uint16Array(output).buffer).toBase64();
  }, { width, height, raw: Buffer.from(data.buffer).toString('base64') });
  const bytes = Buffer.from(baked, 'base64');
  await writeFile('src/fireplace.bin', gzipSync(bytes, { level: 9 }));
} finally {
  await browser.close();
}
