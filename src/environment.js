import * as THREE from 'three';
import fireplaceUrl from './fireplace.bin?url';

// Same layout as Three's PMREMGenerator for a 1024x512 equirectangular HDR.
// Bind the final cube layout immediately to avoid recompiling every PBR shader
// when the image arrives. The GPU allocates storage but skips the initial upload.
export async function loadEnvironment(scene) {
  const faces = Array.from({ length: 6 }, () => ({
    width: 256, height: 256,
    mipmaps: [256, 128, 64, 32, 16, 8].map(size => ({ width: size, height: size })),
  }));
  const env = new THREE.CompressedCubeTexture(faces, THREE.RGBAFormat, THREE.HalfFloatType);
  env.isPMREMTexture = true;
  env.colorSpace = THREE.LinearSRGBColorSpace;
  env.minFilter = THREE.LinearMipmapLinearFilter;
  env.source.dataReady = false;
  env.needsUpdate = true;
  scene.environment = env;
  scene.environmentIntensity = 0.44;

  try {
    const response = await fetch(fireplaceUrl);
    if (!response.ok) throw new Error('Missing reflection map');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const deltas = new Uint16Array(await new Response(stream).arrayBuffer());
    let offset = 0;
    for (let level = 0; level < faces[0].mipmaps.length; level++) {
      for (const face of faces) {
        const mip = face.mipmaps[level];
        const data = new Uint16Array(mip.width * mip.height * 4);
        for (let c = 0; c < 3; c++) {
          let previous = 0;
          for (let i = c; i < data.length; i += 4) {
            previous = (previous + deltas[offset++]) & 0xffff;
            data[i] = previous << 4;
          }
        }
        for (let i = 3; i < data.length; i += 4) data[i] = 0x3c00; // half-float 1
        mip.data = data;
      }
    }
    if (offset !== deltas.length) throw new Error('Invalid reflection map');
    env.source.dataReady = true;
    env.needsUpdate = true;
  } catch (error) {
    console.warn('Using original HDR instead of the baked map', error);
    const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
    const source = await new HDRLoader().loadAsync('/assets/hdri/fireplace_1k.hdr');
    source.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = source;
    env.dispose();
  }
}
