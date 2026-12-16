// Keep the source scans intact. Vite fingerprints the generated files for immutable caching.
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, simplify, simplifyPrimitive, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { PORTFOLIO_DATA } from '../src/portfolio-data.js';

const source = 'public/assets';
const tables = {};
const previews = {};
const detail = 'generated/detail';
await mkdir(detail, { recursive: true });
await mkdir('generated/packed', { recursive: true });

// Size the mip chain for the projected UV density at the overview camera.
// Scans with a dedicated inspection view get a separate full-size map.
const modelSizes = {
  dead_tree_trunk: 192, dead_tree_trunk_02: 192, hatchet: 192,
  calathea_orbifolia_01: 256, desk_lamp_arm_01: 320, Lantern_01: 320,
  fancy_picture_frame_01: 256, mantel_clock_01: 256,
  cassette_player: 256, Television_01: 256, vintage_radio_transceiver: 192,
};
const detailStations = {
  fancy_picture_frame_01: ['photo'], mantel_clock_01: ['about', 'clock'],
  cassette_player: ['cassette'], Television_01: ['tv'], vintage_radio_transceiver: ['links'],
  desk_lamp_arm_01: ['projects', 'cassette'], calathea_orbifolia_01: ['about'],
  forest: ['window', 'tv', 'links'], stone_brick_wall_001: ['about', 'clock'],
  rough_wood: ['about', 'clock', 'window'], brown_leather: ['projects', 'cassette'],
  dark_wood: ['photo', 'work', 'window', 'clock', 'about'],
  slate_floor_02: ['about'], dark_brick_wall: ['about'], burned_ground_01: ['about'],
};

async function preview(name, path, width) {
  const bytes = await sharp(path).resize({ width }).webp({ quality: 60 }).toBuffer();
  previews[name] = 'data:image/webp;base64,' + bytes.toString('base64');
}

await mkdir('generated/preview', { recursive: true });

// The distant spines show only a sliver of the artwork. One shared atlas
// handles that view while the individual covers remain available on approach.
const covers = (await readdir(source + '/books')).filter(file => file.endsWith('.jpg')).sort();
const tiles = await Promise.all(covers.map(async (name, i) => ({
  input: await sharp(source + '/books/' + name).resize(80, 112, { fit: 'fill' }).png().toBuffer(),
  left: i * 80, top: 0,
})));
await sharp({ create: { width: 80 * covers.length, height: 112, channels: 3, background: 'black' } })
  .composite(tiles).webp({ quality: 83 }).toFile('generated/preview/covers.webp');
await sharp('src/wall-photo.webp').resize(320).webp({ quality: 86 }).toFile('generated/preview/photo.webp');

// Inline only the glyphs used for the navigation and cabin controls.
const face = await readFile('node_modules/@fontsource/calistoga/files/calistoga-latin-400-normal.woff2');
const hudText = (await readFile('index.html', 'utf8')).replace(/<[^>]*>/g, ' ');
// Hover labels come from scene objects and use the full uppercase alphabet.
const glyphs = [...new Set(hudText + ' Sound On Off Back ← → 0123456789 / ABCDEFGHIJKLMNOPQRSTUVWXYZ ()—-:')].join('');
await writeFile('generated/navigation.woff2', await subsetFont(face, glyphs, { targetFormat: 'woff2' }));

// Subset the display faces to the lettering on the tapes, mantel and postcard.
// Tape titles can be drawn in any of the five marker styles.
const labels = PORTFOLIO_DATA.cassettes.map(tape => tape.sharpieTitle).join(' ');
const fonts = ['caveat-brush', 'gloria-hallelujah', 'permanent-marker', 'rock-salt', 'sedgwick-ave'];
const styles = [];
const faces = [
  ...fonts.map(font => [font, 400, labels]),
  ['great-vibes', 400, 'Crafted by Greetings from Ontario'],
  ['cormorant-garamond', 700, 'Jonathan McKesey P O S T C A R D CANADA'],
];
for (const [font, weight, sample] of faces) {
  const dir = 'node_modules/@fontsource/' + font;
  const input = await readFile(dir + '/files/' + font + '-latin-' + weight + '-normal.woff2');
  const subset = await subsetFont(input, sample, { targetFormat: 'woff2' });
  await writeFile('generated/' + font + '.woff2', subset);
  const css = await readFile(dir + '/latin-' + weight + '.css', 'utf8');
  styles.push(css.replace(/src:[^;]+;/, `src: url('./${font}.woff2?no-inline') format('woff2');`));
}
await writeFile('generated/display-fonts.css', styles.join('\n'));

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
  // Only the second of the five scanned plants is placed on the mantel.
  if (name === 'calathea_orbifolia_01') {
    const plants = root.listScenes()[0].listChildren();
    for (const plant of plants) if (plant !== plants[1]) plant.dispose();
    await model.transform(prune());
  }
  // Only the brass housing was exported with transmission. Its separate glass
  // is already alpha blended. Opaque brass avoids a second MSAA scene render.
  if (name === 'Lantern_01') {
    root.listMaterials().find(m => m.getName() === 'Lantern_01_brass')
      .setExtension('KHR_materials_transmission', null);
  }
  if (name === 'rock_07') {
    // The fireplace supplies its own emissive and charred materials.
    for (const texture of root.listTextures()) texture.dispose();
    for (const mesh of root.listMeshes()) {
      for (const part of mesh.listPrimitives()) {
        part.setAttribute('TEXCOORD_0', null);
        part.setAttribute('TANGENT', null);
      }
    }
  }
  // Error bounds relative to the scan. Repeated small props dominate the
  // triangle count. Keep mechanical controls intact for component extraction.
  const error = {
    rock_07: 0.009, dead_tree_trunk: 0.006, dead_tree_trunk_02: 0.005,
    book_encyclopedia_set_01: 0.001, wicker_basket_01: 0.0045,
    Lantern_01: 0.0028, desk_lamp_arm_01: 0.0014,
    CoffeeTable_01: 0.002, ClassicConsole_01: 0.00085, ArmChair_01: 0.002,
    wooden_bookshelf_worn: 0.00045, hatchet: 0.0025, calathea_orbifolia_01: 0.001,
    vintage_radio_transceiver: 0.00115, mantel_clock_01: 0.00075,
  }[name];
  if (error) {
    await model.transform(weld(), simplify({ simplifier: MeshoptSimplifier, error }));
  }
  if (name === 'book_encyclopedia_set_01') {
    // Thousands of disconnected UV seams on the edges of the paper defeated
    // normal simplification. Keep the covers and gold tooling untouched.
    const paper = {
      simplify: (indices, positions, stride, target, error) =>
        MeshoptSimplifier.simplify(indices, positions, stride, target, error, ['Permissive', 'PreserveFolds']),
    };
    for (const mesh of root.listMeshes()) {
      for (const part of mesh.listPrimitives()) {
        if (part.getMaterial().getName().endsWith('_paper')) {
          simplifyPrimitive(part, { simplifier: paper, error: 0.0005 });
        }
      }
    }
  }
  if (!['cassette_player', 'Television_01'].includes(name)) {
    // Snap to a binary grid in the original coordinate system. This gives
    // meshopt compressible deltas without changing node scales or pivots.
    const positions = new Set(root.listMeshes().flatMap(mesh =>
      mesh.listPrimitives().map(part => part.getAttribute('POSITION'))));
    for (const attr of positions) {
      const min = attr.getMin([]);
      const maxExtent = Math.max(...attr.getMax([]).map((v, i) => v - min[i]));
      if (!maxExtent) continue;
      const scale = 2 ** (15 - Math.floor(Math.log2(maxExtent)));
      const values = attr.getArray();
      for (let i = 0; i < values.length; i++) values[i] = Math.round(values[i] * scale) / scale;
    }
    await model.transform(quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_0)$/, quantizeTexcoord: 13, quantizeNormal: 11 }));
  }
  const size = modelSizes[name] ?? 512;
  // Tape artwork is repainted onto a canvas, so keep its source scan
  // intact. Only the player's casing and flap use swappable maps.
  if (name === 'cassette_player') {
    await model.transform(textureCompress({
      pattern: /cassette_player_tape/, encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82,
    }));
  }
  if (detailStations[name]) {
    await Promise.all(root.listTextures().map(async (texture, i) => {
      if (texture.getMimeType() === 'image/webp') return;
      const key = `${name}-${i}`;
      texture.setName(key);
      await sharp(texture.getImage()).resize(512, 512, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 }).toFile(`${detail}/${key}.webp`);
    }));
  }
  await model.transform(
    textureCompress({ formats: /jpeg|png/, encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 }),
    dedup({ propertyTypes: ['Texture'] }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
  );
  model.createExtension(EXTMeshoptCompression).setRequired(true);
  // Meshopt removes redundancy within each attribute. Transport compression
  // still helps scans with repeated components, especially the radio and books.
  const bytes = await io.writeBinary(model);
  await writeFile(`generated/${name}.glb`, bytes);
  const packed = gzipSync(bytes, { level: 9 });
  if (bytes.length - packed.length >= 8000) {
    await writeFile(`generated/packed/${name}.bin`, packed);
  } else {
    await rm(`generated/packed/${name}.bin`, { force: true });
  }
}

async function surface(file, path, size, fullSize) {
  const image = sharp(path);
  const make = (dir, width) => image.clone()
    .resize(width, width, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: file === 'forest' && width === fullSize ? 84 : 82 }).toFile(`${dir}/${file}.webp`);
  await Promise.all([make('generated', size), size < fullSize && make(detail, fullSize)]);
}

for (const name of await directories(`${source}/textures`)) {
  await preview(name, `${source}/textures/${name}/diff.jpg`, 64);
  const insideFirebox = name === 'burned_ground_01' || name === 'dark_brick_wall';
  await Promise.all(['diff', 'arm', 'nor'].map(channel => {
    const full = channel === 'diff' && !insideFirebox ? 1024 : 512;
    const limit = insideFirebox ? 256 : name === 'dark_wood' ? 512 : 384;
    return surface(`${name}-${channel}`, `${source}/textures/${name}/${channel}.jpg`,
      detailStations[name] ? Math.min(limit, full) : full, full);
  }));
}

const forest = `${source}/backdrop/forest_a.jpg`;
await preview('forest', forest, 160);
await surface('forest', forest, 1024, 1920);
await writeFile('generated/scene-layout.json', JSON.stringify({ tables, previews, covers, detailStations }));
