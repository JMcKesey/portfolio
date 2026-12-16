import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import packageInfo from './package.json' with { type: 'json' };
import { defineConfig } from 'vite';

// This site has one route. Serve its small stylesheet with the HTML and let
// the browser fetch the scene module in parallel with the navigation script.
export default defineConfig({
  build: {
    copyPublicDir: false,
    rolldownOptions: { input: ['index.html', 'src/room.js'] },
  },
  plugins: [{
    name: 'cabin-room-dev',
    apply: 'serve',
    transformIndexHtml() {
      return [{ tag: 'script', attrs: { type: 'module', src: '/src/room.js' }, injectTo: 'head-prepend' }];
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
      handler(html, { bundle }) {
        const files = Object.values(bundle);
        const room = files.find(chunk => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/src/room.js'));
        if (!room || room.imports.length) throw Error('The initial room mesh must be self-contained');
        // This pass can render before either external module finishes loading.
        html = html.replace('</body>', () => '<script>(()=>{' + room.code + '})()</script></body>');
        delete bundle[room.fileName];
        const scene = files.find(chunk => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/src/main.js'));
        const css = files.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
        if (css) {
          html = html.replace(/<link rel="stylesheet"[^>]+>/, tag =>
            tag.includes(css.fileName) ? `<style>${css.source}</style>` : tag);
        }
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
