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
    // Only the built-in overview materials and inline previews belong in this LOD.
    if (/\.(glb|bin|webp)$/.test(path) && !path.includes('/generated/preview/')) return;
    return route.continue();
  });
  await page.goto(url);
  const { groups, width, height, pixels } = await page.evaluate(bake);
  const data = encodeRoom(groups);
  const verts = groups.reduce((n, g) => n + g.verts.length / 3, 0);
  const tris = groups.reduce((n, g) => n + g.indices.length / 3, 0);
  console.log(verts, 'vertices,', tris, 'triangles,', groups.length, 'charts,', width, 'x', height, ',', data.length, 'B mesh');
  await writeFile('src/room.bin', data);
  await sharp(Buffer.from(pixels, 'base64'), { raw: { width, height, channels: 4 } })
    .removeAlpha().webp({ quality: 74, effort: 6 }).toFile('src/room.webp');
} finally {
  await browser.close();
  await server.close();
}

function encodeRoom(groups) {
  let vCount = 0;
  let iCount = 0;
  for (const g of groups) {
    vCount += g.verts.length / 3;
    iCount += g.indices.length;
  }
  if (vCount > 65535 || iCount > 65535) throw Error('Initial geometry exceeds 16-bit storage');
  const meta = new Int16Array(groups.length * 4);
  const coords = [new Int16Array(vCount), new Int16Array(vCount), new Int16Array(vCount)];
  const deltas = new Int32Array(iCount);
  let vo = 0, io = 0, hi = 0;
  groups.forEach((g, idx) => {
    const n = g.verts.length / 3;
    meta.set([g.tx, g.ty, g.ts, n], idx * 4);
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) {
        const value = g.verts[k * 3 + c];
        if (value < -32768 || value > 32767) throw Error('Initial geometry exceeds 16-bit storage');
        coords[c][vo + k] = value;
      }
    }
    for (const index of g.indices) {
      const v = vo + index;
      deltas[io++] = v - hi;
      if (v > hi) hi = v;
    }
    vo += n;
  });
  const header = Buffer.alloc(6);
  header.writeUInt16LE(groups.length, 0);
  header.writeUInt16LE(vCount, 2);
  header.writeUInt16LE(iCount, 4);
  const encoded = [];
  const pushVarint = signed => {
    let u = ((signed << 1) ^ (signed >> 31)) >>> 0;
    while (u >= 128) {
      encoded.push((u & 127) | 128);
      u >>>= 7;
    }
    encoded.push(u);
  };
  for (const axis of coords) {
    for (let i = 0, prev = 0; i < axis.length; i++) {
      pushVarint(axis[i] - prev);
      prev = axis[i];
    }
  }
  for (let i = 0; i < deltas.length; i++) pushVarint(deltas[i]);
  return Buffer.concat([header, Buffer.from(meta.buffer), Buffer.from(encoded)]);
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
  const baseMeshes = [];
  const lettering = [];
  // Bake the opaque room into one composited overview layer, keeping the real
  // 3D depth for window snow, firebox flames and vertical breathing motion.
  // Give small painted lettering surfaces dedicated 2x tiles below the room.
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
      [indices] = simplify.simplify(indices, points.array, 3, 12, 0.018, ['ErrorAbsolute', 'Sparse']);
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
    const map = mesh.material.map;
    const isLettering = w * h < 6000 && map && (map.isCanvasTexture || map.image instanceof HTMLCanvasElement);
    if (isLettering) {
      lettering.push({ mesh, u: u * 2, v: v * 2, w: w * 2, h: h * 2, points, indices });
    } else {
      baseMeshes.push({ mesh, points, indices });
    }
  });

  const groups = [];
  const baseVerts = [];
  const baseIndices = [];
  for (const item of baseMeshes) {
    const remap = new Map();
    for (const i of item.indices) {
      if (!remap.has(i)) {
        remap.set(i, baseVerts.length / 3);
        const pos = new THREE.Vector3().fromBufferAttribute(item.points, i).multiplyScalar(500).round();
        baseVerts.push(pos.x, pos.y, -pos.z);
      }
      baseIndices.push(remap.get(i));
    }
  }
  groups.push({ tx: W / 2, ty: H / 2, ts: H / 2, verts: baseVerts, indices: baseIndices });

  const width = W;
  let x = 2, y = H + 4, row = 0;
  for (const c of lettering.sort((a, b) => b.h - a.h)) {
    if (x + c.w + 2 > width) {
      x = 2;
      y += row + 4;
      row = 0;
    }
    const dx = x - c.u, dy = y - c.v;
    const verts = [], indices = [];
    const remap = new Map();
    for (const i of c.indices) {
      if (!remap.has(i)) {
        remap.set(i, verts.length / 3);
        const pos = new THREE.Vector3().fromBufferAttribute(c.points, i).multiplyScalar(500).round();
        verts.push(pos.x, pos.y, -pos.z);
      }
      indices.push(remap.get(i));
    }
    groups.push({ tx: dx + W, ty: dy + H, ts: H, verts, indices });
    c.left = x;
    c.bottom = y;
    c.dx = dx;
    c.dy = dy;
    x += c.w + 4;
    row = Math.max(row, c.h);
  }
  const height = row ? y + row + 2 : H;
  renderer.setSize(width, height);
  renderer.autoClear = false;
  renderer.setViewport(0, 0, width, height);
  renderer.setScissorTest(false);
  renderer.setClearColor(0, 0);
  renderer.clear();

  // Pass 1: composite the opaque overview into [0..W, 0..H].
  renderer.setViewport(0, 0, W, H);
  renderer.setScissor(0, 0, W, H);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);

  // Pass 2: render each lettering surface into its dedicated 2x tile.
  for (const item of baseMeshes) item.mesh.visible = false;
  for (const c of lettering) c.mesh.visible = false;
  for (const c of lettering) {
    c.mesh.visible = true;
    renderer.setViewport(c.dx, c.dy, W * 2, H * 2);
    renderer.setScissor(c.left, c.bottom, c.w, c.h);
    renderer.setScissorTest(true);
    renderer.clearDepth();
    renderer.render(scene, camera);
    c.mesh.visible = false;
  }

  const gl = renderer.getContext();
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  if (gl.getError() !== gl.NO_ERROR) throw Error('Could not read room lightmaps');
  const colors = new Uint32Array(pixels.buffer);
  // Clamp the top border of the base layer before padding lettering islands.
  for (let rowOffset = 0; rowOffset < 2 && H + rowOffset < height; rowOffset++) {
    colors.copyWithin((H + rowOffset) * width, (H - 1) * width, H * width);
  }
  for (let k = 0; k < 2; k++) {
    const src = colors.slice();
    for (let p = (H + 2) * width; p < colors.length; ++p) {
      if (!src[p]) colors[p] = src[p - 1] || src[p + 1] || src[p - width] || src[p + width];
    }
  }
  return { groups, width, height, pixels: pixels.toBase64() };
}
