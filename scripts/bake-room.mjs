// Bake the first level of detail from the actual cabin, before streamed
// furniture attaches. Run locally after changing the room or overview camera.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const server = await createServer({
  server: { port: 0, host: '127.0.0.1', open: false },
  plugins: [{
    name: 'room-bake',
    resolveId(id) {
      if (id === '/bake.js') return id;
    },
    load(id) {
      if (id === '/bake.js') return `
        export * as THREE from 'three';
        export { MeshoptSimplifier } from 'meshoptimizer';
        export { buildCabinScene } from '/src/scene.js';
        export { loadEnvironment } from '/src/environment.js';
        export { optimizeCabinLighting } from '/src/lighting.js';`;
    },
  }],
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const url = server.resolvedUrls.local[0];
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
  await page.route('**/*', route => {
    const path = route.request().url();
    if (path === url) return route.fulfill({ contentType: 'text/html', body: '<link rel="stylesheet" href="/src/style.css">' });
    if (!path.startsWith(url)) return route.abort();
    // Only the built-in overview materials belong in this LOD.
    if (/\.(glb|bin|webp)$/.test(path)) return;
    return route.continue();
  });
  await page.goto(url);
  const { vertices, indices, width, height, pixels } = await page.evaluate(bake);
  if (vertices.length / 6 > 65535 || vertices.some(value => value < -32768 || value > 32767)) {
    throw Error('Initial geometry exceeds 16-bit storage');
  }
  const data = Buffer.alloc(8 + vertices.length * 2 + indices.length * 2);
  data.writeUInt32LE(vertices.length * 2, 0);
  data.writeUInt32LE(indices.length, 4);
  new Int16Array(data.buffer, 8, vertices.length).set(vertices);
  new Uint16Array(data.buffer, 8 + vertices.length * 2, indices.length).set(indices);
  console.log(vertices.length / 6, 'vertices,', indices.length / 3, 'triangles,', width, 'x', height);
  await writeFile('src/room.bin', data);
  await sharp(Buffer.from(pixels, 'base64'), { raw: { width, height, channels: 4 } })
    .removeAlpha().webp({ quality: 76, effort: 6 }).toFile('src/room.webp');
} finally {
  await browser.close();
  await server.close();
}

async function bake() {
  const { THREE, MeshoptSimplifier: simplify, buildCabinScene, loadEnvironment, optimizeCabinLighting } = await import('/bake.js');
  await simplify.ready;
  optimizeCabinLighting();
  const renderer = new THREE.WebGLRenderer({ alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.24;
  const scene = new THREE.Scene();
  loadEnvironment(scene);
  const cabin = await buildCabinScene(scene, {}, 4);
  await cabin.paintTextures(renderer);
  await document.fonts.ready;
  const W = 1536, H = 432;
  const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 45);
  camera.position.copy(cabin.cameraPresets.overview.pos);
  camera.lookAt(cabin.cameraPresets.overview.target);
  camera.updateMatrixWorld();
  cabin.update(0, 0);
  scene.updateMatrixWorld();
  scene.background = null;
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(vp);
  const charts = [];
  // Bake a separate lightmap for each opaque mesh. Decimate the geometry,
  // preserving its real silhouette and depth. Glass and particles stay dynamic.
  scene.traverseVisible(mesh => {
    if (!mesh.geometry) return;
    if (!mesh.isMesh || mesh.material.transparent || mesh.material.side === THREE.BackSide || !frustum.intersectsObject(mesh)) {
      mesh.visible = false;
      return;
    }
    if (mesh.material.isShaderMaterial) {
      mesh.material.fragmentShader = mesh.material.fragmentShader.replace('gl_FragColor = vec4(graded, 1.0);',
        'gl_FragColor = vec4(graded * .88, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>');
    }
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const points = geometry.attributes.position;
    const remap = simplify.generatePositionRemap(points.array, 3);
    let indices = geometry.index ? Uint32Array.from(geometry.index.array, i => remap[i]) : remap;
    if (indices.length > 36) {
      [indices] = simplify.simplify(indices, points.array, 3, 12, 0.009, ['ErrorAbsolute', 'Sparse']);
    }
    // Cull triangles facing away from the overview camera.
    if (mesh.material.side !== THREE.DoubleSide) {
      const visible = [];
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < indices.length; i += 3) {
        a.fromBufferAttribute(points, indices[i]);
        b.fromBufferAttribute(points, indices[i + 1]);
        c.fromBufferAttribute(points, indices[i + 2]);
        if (b.sub(a).cross(c.sub(a)).dot(a) < 0) visible.push(indices[i], indices[i + 1], indices[i + 2]);
      }
      indices = visible;
    }
    const box = new THREE.Box3();
    for (const i of indices) {
      const v = new THREE.Vector3().fromBufferAttribute(points, i);
      v.z = Math.min(v.z, -0.1);
      box.expandByPoint(v.applyMatrix4(camera.projectionMatrix));
    }
    const u = Math.max(0, Math.floor((box.min.x + 1) * W / 2));
    const v = Math.max(0, Math.floor((box.min.y + 1) * H / 2));
    const w = Math.min(W, Math.ceil((box.max.x + 1) * W / 2)) - u;
    const h = Math.min(H, Math.ceil((box.max.y + 1) * H / 2)) - v;
    if (w <= 0 || h <= 0 || w * h < 24 || !indices.length) {
      mesh.visible = false;
      return;
    }
    // Spend more of the atlas on lettering than on walls or the floor.
    const scale = w * h < 6000 && mesh.material.map ? 2 : 1;
    charts.push({ mesh, u: u * scale, v: v * scale, w: w * scale, h: h * scale, scale, points, indices });
  });
  const width = 1600;
  const vertices = [], indices = [];
  let x = 2, y = 2, row = 0;
  for (const c of charts.sort((a, b) => b.h - a.h)) {
    if (x + c.w + 2 > width) {
      x = 2;
      y += row + 4;
      row = 0;
    }
    const dx = x - c.u, dy = y - c.v;
    const remap = new Map();
    for (const i of c.indices) {
      if (!remap.has(i)) {
        remap.set(i, vertices.length / 6);
        const pos = new THREE.Vector3().fromBufferAttribute(c.points, i).multiplyScalar(1000).round();
        vertices.push(pos.x, pos.y, -pos.z, dx + W * c.scale / 2, dy + H * c.scale / 2, H * c.scale / 2);
      }
      indices.push(remap.get(i));
    }
    const left = x, bottom = y;
    c.mesh.onBeforeRender = () => {
      renderer.setViewport(dx, dy, W * c.scale, H * c.scale);
      renderer.setScissor(left, bottom, c.w, c.h);
      renderer.setScissorTest(true);
    };
    x += c.w + 4;
    row = Math.max(row, c.h);
  }
  const height = y + row + 2;
  renderer.setSize(width, height);
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  if (gl.getError() !== gl.NO_ERROR) throw Error('Could not read room lightmaps');
  // Pad lightmap islands for bilinear filtering and chroma subsampling.
  const colors = new Uint32Array(pixels.buffer);
  for (let k = 0; k < 2; k++) {
    const src = colors.slice();
    for (let p = 0; p < colors.length; ++p) {
      if (!src[p]) colors[p] = src[p - 1] || src[p + 1] || src[p - width] || src[p + width];
    }
  }
  return { vertices, indices, width, height, pixels: pixels.toBase64() };
}
