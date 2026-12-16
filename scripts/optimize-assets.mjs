// Keep the source scans intact. Vite fingerprints the generated files for immutable caching.
import { mkdir, readdir } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const source = 'public/assets';
await mkdir('generated', { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

async function directories(path) {
  const entries = await readdir(path, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
}

for (const name of await directories(`${source}/models`)) {
  const model = await io.read(`${source}/models/${name}/${name}_1k.gltf`);
  // These scans are repeated many times as small pieces of firewood.
  if (name.startsWith('dead_tree_trunk')) {
    await model.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.18, error: 0.005 }));
  }
  await model.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
  );
  // Preserve original node transforms: the bookshelf and cassette deck detach
  // individual meshes and rely on their original local coordinate systems.
  model.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(`generated/${name}.glb`, model);
}

for (const name of await directories(`${source}/textures`)) {
  await Promise.all(['diff', 'arm', 'nor'].map(channel => {
    const size = channel === 'diff' ? 1024 : 512;
    return sharp(`${source}/textures/${name}/${channel}.jpg`)
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(`generated/${name}-${channel}.webp`);
  }));
}
