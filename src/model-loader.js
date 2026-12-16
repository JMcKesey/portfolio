import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// The generated GLBs are self-contained, including their WebP textures.
export async function parseModel(buffer) {
  return (await loader.parseAsync(buffer, '')).scene;
}
