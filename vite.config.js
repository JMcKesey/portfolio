import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import packageInfo from './package.json' with { type: 'json' };
import { defineConfig } from 'vite';

const roomData = '/@cabin-room-data';

// Encode a tiny YCbCr 4:2:0 base mip from the composited overview region of
// src/room.webp so Frame 1 draws synchronously while the full atlas decodes.
async function encodeRoomMip0(webpBuffer, mw = 128, mh = 36, qY = 3, qC = 3) {
  const meta = await sharp(webpBuffer).metadata();
  const { data } = await sharp(webpBuffer)
    .extract({ left: 0, top: 0, width: meta.width, height: 432 })
    .resize(mw, mh, { kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const cw = mw >> 1;
  const ch = mh >> 1;
  const Y = new Uint8Array(mw * mh);
  const Cb = new Uint8Array(cw * ch);
  const Cr = new Uint8Array(cw * ch);
  const q = (v, sh) => Math.max(0, Math.min(255 >> sh, Math.round(v / (1 << sh))));
  for (let i = 0, p = 0; i < data.length; i += 3, p++) {
    Y[p] = q(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2], qY);
  }
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = ((y * 2 + dy) * mw + (x * 2 + dx)) * 3;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
      }
      r /= 4;
      g /= 4;
      b /= 4;
      Cb[y * cw + x] = q(128 - 0.168736 * r - 0.331264 * g + 0.5 * b, qC);
      Cr[y * cw + x] = q(128 + 0.5 * r - 0.418688 * g - 0.081312 * b, qC);
    }
  }
  const delta = (plane, w, h) => {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let prev = 0;
      for (let x = 0; x < w; x++) {
        const v = plane[y * w + x];
        out[y * w + x] = (v - prev) & 255;
        prev = v;
      }
    }
    return out;
  };
  return Buffer.concat([
    Buffer.from([mw & 255, mw >> 8, mh & 255, mh >> 8, qY, qC]),
    Buffer.from(delta(Y, mw, mh)),
    Buffer.from(delta(Cb, cw, ch)),
    Buffer.from(delta(Cr, cw, ch)),
  ]).toString('base64');
}

// This site has one route. Serve its small stylesheet with the HTML and let
// the browser fetch the scene module in parallel with the navigation script.
export default defineConfig({
  build: {
    copyPublicDir: false,
    // The page inlines the entire stylesheet below. Lazy desk and shelf
    // modules share entry code, but shouldn't fetch the CSS and fonts again.
    cssCodeSplit: false,
    rolldownOptions: { input: ['index.html', 'src/room.js'] },
  },
  plugins: [{
    name: 'cabin-room-dev',
    apply: 'serve',
    resolveId(id) {
      if (id === roomData) return id;
    },
    async load(id) {
      if (id === roomData) {
        const [atlas, mesh] = await Promise.all([readFile('src/room.webp'), readFile('src/room.bin')]);
        const mip0 = await encodeRoomMip0(atlas);
        return `
          import '/src/room.js';
          if (self.cabinRoom) {
            self.cabinRoom.first(${JSON.stringify(mesh.toString('base64'))}, ${JSON.stringify(mip0)});
            self.cabinRoom.atlas(${JSON.stringify(atlas.toString('base64'))});
          }`;
      }
    },
    transformIndexHtml() {
      return [
        { tag: 'script', attrs: { type: 'module', src: roomData }, injectTo: 'head-prepend' },
      ];
    },
  }, {
    name: 'cabin-runtime-assets',
    apply: 'build',
    async writeBundle({ dir }) {
      // Keep the original scans and photography as build inputs only.
      const sources = new Set(['public/assets/models', 'public/assets/textures', 'public/assets/backdrop', 'public/assets/photo']);
      await cp('public', dir, { recursive: true, filter: path => !sources.has(path.replaceAll('\\', '/')) });
      const fonts = Object.keys(packageInfo.devDependencies).filter(name => name.startsWith('@fontsource/'));
      const licenses = await Promise.all(fonts.map(name => readFile(join('node_modules', name, 'LICENSE'), 'utf8')));
      await writeFile(join(dir, 'font-licenses.txt'), licenses.join('\n\n'));
    },
  }, {
    name: 'cabin-first-paint',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        const files = Object.values(bundle);
        const room = files.find(chunk => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/src/room.js'));
        if (!room || room.imports.length) throw Error('The initial room mesh must be self-contained');
        delete bundle[room.fileName];
        const scene = files.find(chunk => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/src/main.js'));
        const css = files.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
        let style = '';
        if (css) {
          html = html.replace(/<link rel="stylesheet"[^>]+>/, tag => {
            if (!tag.includes(css.fileName)) return tag;
            style = `<style>${css.source}</style>`;
            return '';
          });
        }
        // Stream the compact setup, mesh and base mip directly after the canvas
        // so Frame 1 draws synchronously before the first compositor commit.
        // The full stylesheet and sharp atlas follow at the end of the body.
        const [atlas, mesh] = await Promise.all([readFile('src/room.webp'), readFile('src/room.bin')]);
        const mip0 = await encodeRoomMip0(atlas);
        const canvas = /<canvas id="scene-canvas"[^>]*><\/canvas>/;
        if (!canvas.test(html)) throw Error('The room needs the scene canvas');
        html = html.replace(canvas, tag => tag
          + '<script>(()=>{' + room.code + '})()</script>'
          + `<script>cabinRoom.first("${mesh.toString('base64')}","${mip0}")</script>`);
        html = html.replace('</body>', () => style
          + `<script>cabinRoom.atlas("${atlas.toString('base64')}")</script></body>`);
        const modules = new Set();
        function preload(chunk) {
          if (!chunk || chunk.isEntry || modules.has(chunk.fileName)) return;
          modules.add(chunk.fileName);
          for (const name of chunk.imports) preload(bundle[name]);
        }
        preload(scene);
        return {
          html,
          tags: [...modules].map(name => ({
            tag: 'link', injectTo: 'head-prepend',
            attrs: { rel: 'modulepreload', fetchpriority: 'high', href: '/' + name },
          })),
        };
      },
    },
  }],
});
