import * as THREE from 'three';
import fireplaceUrl from './fireplace.webp';

// Same layout as Three's PMREMGenerator for a 1024x512 equirectangular HDR.
// Bind the final cube layout immediately to avoid recompiling every PBR shader
// when the image arrives. The GPU allocates storage but skips the initial upload.
export async function loadEnvironment(scene, afterFirstFrame = Promise.resolve()) {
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
    const image = new Image();
    image.src = fireplaceUrl;
    await Promise.all([image.decode(), afterFirstFrame]);
    if (image.naturalWidth !== 256 || image.naturalHeight !== 2048) throw new Error('Invalid reflection map');
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    // Invert the bake's log curve once per code value, not per pixel.
    const half = Uint16Array.from({ length: 256 }, (_, i) =>
      THREE.DataUtils.toHalfFloat((2 ** (i * 20 / 255) - 1) / 1024));
    let offset = 0;
    for (let level = 0; level < faces[0].mipmaps.length; level++) {
      for (const face of faces) {
        const mip = face.mipmaps[level];
        const data = new Uint16Array(mip.width * mip.height * 4);
        for (let i = 0; i < data.length; i += 4, offset += 4) {
          data[i] = half[pixels[offset]];
          data[i + 1] = half[pixels[offset + 1]];
          data[i + 2] = half[pixels[offset + 2]];
          data[i + 3] = 0x3c00; // half-float 1
        }
        mip.data = data;
      }
    }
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
