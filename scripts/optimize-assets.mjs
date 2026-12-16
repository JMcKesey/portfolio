// Keep the source scans intact. Vite fingerprints the generated files for immutable caching.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import subsetFont from 'subset-font';

const source = 'public/assets';
const tables = {};
const previews = {};

async function preview(name, path, width) {
  const bytes = await sharp(path).resize({ width }).webp({ quality: 60 }).toBuffer();
  previews[name] = 'data:image/webp;base64,' + bytes.toString('base64');
}

await mkdir('generated/preview', { recursive: true });
// Show the same framing in the first HTML paint, even on a slow connection.
await sharp('src/cabin.webp').resize({ width: 360 }).webp({ quality: 65 })
  .toFile('generated/preview/cabin.webp');

// Inline only the glyphs used for the navigation and cabin controls.
const face = await readFile('node_modules/@fontsource/calistoga/files/calistoga-latin-400-normal.woff2');
const glyphs = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789–·←→';
await writeFile('generated/navigation.woff2', await subsetFont(face, glyphs, { targetFormat: 'woff2' }));

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

async function directories(path) {
  const entries = await readdir(path, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
}

for (const name of await directories(`${source}/models`)) {
  const model = await io.read(`${source}/models/${name}/${name}_1k.gltf`);
  // Lay out props at their final height before the supporting meshes arrive.
  if (['WoodenTable_01', 'ClassicConsole_01', 'CoffeeTable_01'].includes(name)) {
    const { min, max } = getBounds(model.getRoot().listScenes()[0]);
    tables[name] = max.map((value, i) => value - min[i]);
  }
  const root = model.getRoot();
  // Only the brass housing was exported with transmission. Its separate glass
  // is already alpha blended. Opaque brass avoids a second MSAA scene render.
  if (name === 'Lantern_01') {
    root.listMaterials().find(m => m.getName() === 'Lantern_01_brass')
      .setExtension('KHR_materials_transmission', null);
  }
  if (name === 'rock_07') {
    // The fireplace supplies its own emissive and charred materials.
    for (const texture of root.listTextures()) texture.dispose();
  }
  // Error bounds relative to the scan. Repeated small props dominate the
  // triangle count. Keep mechanical controls intact for component extraction.
  const error = {
    rock_07: 0.004, dead_tree_trunk: 0.006, dead_tree_trunk_02: 0.005,
    book_encyclopedia_set_01: 0.001, wicker_basket_01: 0.001,
    Lantern_01: 0.001, desk_lamp_arm_01: 0.0006,
    vintage_radio_transceiver: 0.0004, mantel_clock_01: 0.0004,
  }[name];
  if (error) {
    await model.transform(weld(), simplify({ simplifier: MeshoptSimplifier, error }));
  }
  if (!['cassette_player', 'Television_01'].includes(name)) {
    // Never quantize POSITION. That changes the transforms used to detach props.
    await model.transform(quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_0)$/, quantizeTexcoord: 16, quantizeNormal: 12 }));
  }
  await model.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
  );
  model.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(`generated/${name}.glb`, model);
}

for (const name of await directories(`${source}/textures`)) {
  await preview(name, `${source}/textures/${name}/diff.jpg`, 64);
  await Promise.all(['diff', 'arm', 'nor'].map(channel => {
    const size = channel === 'diff' ? 1024 : 512;
    return sharp(`${source}/textures/${name}/${channel}.jpg`)
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(`generated/${name}-${channel}.webp`);
  }));
}

const forest = `${source}/backdrop/forest_a.jpg`;
await preview('forest', forest, 160);
await sharp(forest).resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 84 }).toFile('generated/forest.webp');
await writeFile('generated/scene-layout.json', JSON.stringify({ tables, previews }));
