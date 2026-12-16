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

The HTML includes the navigation font, styles and the canvas. The browser fetches the scene in parallel with the navigation script and displays the first frame directly. Navigation opens working links while WebGL starts or if it becomes unavailable. The scene picks up the selected station once it can render. The room uses temporary surfaces until the GLBs and full textures arrive. The overview uses maps sized for the projected surfaces. Moving to a station brings in detailed artwork and full-resolution material maps. The room releases those textures after the return animation. Idle rendering is capped at 24 fps, and input raises the limit to 60 fps.

`npm run build` generates the compressed models and textures under `generated/`. Larger scans get an additional gzip-compressed `.bin` file when it saves at least 8 KB. Browsers with `DecompressionStream` inflate these as they download. Other browsers and failed transfers fall back to the regular optimized GLBs. The production output excludes the original source scans. Vercel only needs the regular build.

To test a production build, install Google Chrome locally and run the following commands with Node 22.13 or newer.

```bash
npm run build
npm run test:perf
```

The test starts its own local server, delays the scene and model downloads, checks navigation and simulates WebGL context loss. It verifies that the full book covers load on approach. At 1280 × 800 with a device pixel ratio of 2, the overview should stay below 4.8 MB of resources, 315 WebGL draw calls and 200,000 triangles per idle frame. The test estimates GPU texture storage from WebGL allocations. It checks the initial 155 MB budget and verifies that close-up textures are released when the camera returns to the overview. The test stubs video playback and excludes third-party streams.

After a Three.js upgrade, check the light loops in `src/lighting.js`. The optimization depends on Three's shader chunks. The test checks that all three light types still use the guards and that Chrome can compile the shaders.

Two precomputed files live in `src/`. Rebuild `fireplace.webp` with `npm run bake:lighting` after changing the HDR or upgrading Three.js. Rebuild `wall-photo.webp` with `npm run bake:photo` after replacing the wall photo. Both commands use local Chrome. Include the updated files with the corresponding changes.
