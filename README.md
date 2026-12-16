# Jonathan McKesey — Interactive 3D Cabin Portfolio

An interactive photorealistic Three.js alpine cabin portfolio built with Vite, Poly Haven CC0 photogrammetry assets, custom GLSL shaders, CSS3D CRT television streaming, interactive shortwave radio, SoundCloud cassette deck, leather engineering journal, curated 3D bookshelf, and detective career corkboard.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Startup and performance checks

The HTML includes a small cabin image, navigation font and styles. The main scene and full preview load in parallel. Navigation works while the renderer starts and if WebGL becomes unavailable. The room uses temporary surfaces until the GLBs and full textures arrive.

`npm run build` generates the compressed models, textures and preview under `generated/`. The production output excludes the original source scans. Vercel only needs the regular build.

To test a production build, install Google Chrome locally and run the following commands with Node 22.13 or newer.

```bash
npm run build
npm run test:perf
```

The test starts its own local server, delays the scene and model downloads, checks navigation and simulates WebGL context loss. It checks the idle frame rate, actual WebGL draw count and resource size. It stubs video playback and excludes third-party streams.

Two precomputed files live in `src/`. Rebuild `fireplace.bin` with `npm run bake:lighting` after changing the HDR or upgrading Three.js. Rebuild `wall-photo.webp` with `npm run bake:photo` after replacing the wall photo. Both commands use local Chrome. Include the updated files with the corresponding changes.
