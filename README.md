# Jonathan McKesey — Interactive 3D Cabin Portfolio

An interactive photorealistic Three.js alpine cabin portfolio built with Vite, Poly Haven CC0 photogrammetry assets, custom GLSL shaders, a silent CRT television, interactive shortwave radio, mechanical cassette deck with blank tapes, leather engineering journal, curated 3D bookshelf, and detective career corkboard.

## Local Development

```bash
npm install
npm run dev
```

Each visit starts on the front of the Ontario postcard. Flip it to read the note. Tap the writing to finish it early. Click outside the note to fold it into a plane. As it lands on the desk, the laptop opens. Select the plane to replay the intro. About unfolds the plane from the desk. Leaving About folds it back into the same spot.

From the desk, use the bottom-right expand icon for a wider view. For a quick preview, open `/?ready` to start with the laptop closed or `/?desk` to start with it open.

The laptop shortcuts take you to the Bookshelf, the Work board, and the Projects journal. Click an icon or its label directly from the desk. Click the wallpaper to get a closer look. Switch the desk lamp to see the cabin window change.

Open Air Mail and type the message to fly a paper plane to the mailbox. Use Backspace to correct mistakes. After delivery, press Left to race your saved best or Right for the next flight.

Pick up the Notion figure between the cassette player and the laptop. On narrow screens, drag the desk to the right to reveal it. Drag or use the arrow keys to turn and tilt it. Tap outside or press Escape to put it down.

Escape and the header links skip the intro. Reduced motion skips the animation.

## Production Build

```bash
npm run build
```

## Startup and performance checks

The HTML includes the navigation font, styles and a simplified 3D mesh of the cabin with precomputed lighting. WebGL draws the room while the browser fetches Three.js. The full renderer takes over the same canvas and streams in furniture and surface textures. Navigation opens working links while the renderer starts or if WebGL becomes unavailable. The scene picks up the selected station once it can handle input.

The overview uses maps sized for the projected surfaces. Moving to a station brings in detailed artwork and full-resolution material maps. The room releases those textures after the return animation. Idle rendering is capped at 24 fps, and input raises the limit to 60 fps.

`npm run build` generates the compressed models and textures under `generated/`. Larger scans get an additional gzip-compressed `.bin` file when it saves at least 8 KB. Browsers with `DecompressionStream` inflate these as they download. Other browsers and failed transfers fall back to the regular optimized GLBs. The production output excludes the original source scans. Vercel only needs the regular build.

To test a production build, install Google Chrome locally and run the following commands with Node 22.13 or newer.

```bash
npm run build
node --test scripts/test-paper-plane.mjs
npm run test:perf
npm run test:mobile
npm run bench:startup
```

The test starts its own local server, delays the scene and model downloads, checks navigation and simulates WebGL context loss. It verifies that the full book covers load on approach. At 1280 × 800 with a device pixel ratio of 2, the overview should stay below 4.8 MB of resources, 315 WebGL draw calls and 200,000 triangles per idle frame. The test estimates GPU texture storage from WebGL allocations. It checks the initial 155 MB budget and verifies that close-up textures are released when the camera returns to the overview. The test stubs video playback and excludes third-party streams.

`npm run test:mobile` uses Chrome with touch input. To run the same checks in WebKit, run `npx playwright-core install webkit` once, then `npm run test:mobile -- --webkit`. The test uses the real local audio decoder and simulates the muted TV player. It checks sound toggles, all 12 book spines, the TV frame, navigation and rotation. A physical iPhone is still needed to test iOS memory pressure and live media playback.

On phones the TV loads when opened, book covers load on selection and radio loops load on entering Contact. The shorter mobile audio loops are committed under `public/assets/audio/mobile`. After changing the original recordings, run `npm run bake:mobile-audio` locally with FFmpeg installed. Vercel uses the prebuilt loops.

`npm run bench:startup` measures seven cold navigations in Chrome at 1280 × 800 with a device pixel ratio of 2, 55 ms of emulated latency and 20 Mbps download speed. It reports the first captured frame showing the cabin and the time when the full scene controls become available. The frame check uses contrast in the center of the viewport to ignore the header and blank canvas. Results depend on GPU speed and Chrome's capture cadence. Use `npm run bench:startup -- --local` to measure without network throttling.

After a Three.js upgrade, check the light loops in `src/lighting.js`. The optimization depends on Three's shader chunks. The test checks that all three light types still use the guards and that Chrome can compile the shaders.

The following commands use local Chrome to regenerate assets in `src/`. Run `npm run build` once on a clean checkout to prepare the source assets. Include the regenerated files with the corresponding changes.

- Run `npm run bake:lighting` to rebuild `fireplace.webp` after changing the HDR or upgrading Three.js.
- Run `npm run bake:photo` to rebuild `wall-photo.webp` after replacing the wall photo.
- Run `npm run bake:room` to rebuild `room.bin` and `room.webp` after changing the room geometry, lighting or overview camera. Rebuild the production bundle and check the transition to the full renderer.

The social preview in `public/portfolio.jpg` is a 1200 × 630 screenshot of the fully furnished room with the interface hidden. Only the sharing metadata in `index.html` references it.
