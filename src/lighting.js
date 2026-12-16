import { ShaderChunk, ShaderLib } from 'three';

// The cabin has multiple short-range lights. Three normally evaluates the full
// physical BRDF even for a light with zero attenuation or behind the surface.
// Guard its existing shadow and direct-light code inside each unrolled loop.
// An independently mapped clear coat can face the light when the base doesn't.
export function optimizeCabinLighting() {
  const lights = ShaderChunk.lights_fragment_begin.replace(
    /(get(?:Point|Spot|Directional)LightInfo\([^;]+;)([\s\S]*?RE_Direct\( directLight,[^;]+;)/g,
    `$1
      if (directLight.visible && (
        dot(geometryNormal, directLight.direction) > 0.0
        #ifdef USE_CLEARCOAT
          || dot(geometryClearcoatNormal, directLight.direction) > 0.0
        #endif
      )) {
        $2
      }
    `
  );
  // Only specialize the two PBR shaders. Other materials keep their own
  // lighting models, and unmatched versions retain Three's original code.
  for (const shader of [ShaderLib.standard, ShaderLib.physical]) {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
  }
}

// Runs after Three updates world transforms and before it renders the shadow
// maps. A camera pan, scrolling, or a keyboard shortcut alone moves no caster.
export function watchShadowCasters(scene) {
  const records = new WeakMap();
  let lastCheck = -Infinity;
  let previousCount = 0;
  let count, dirty;

  function check(object) {
    if (!object.castShadow || (!object.isMesh && !object.isLight)) return;
    count++;
    const matrix = object.matrixWorld.elements;
    const geometry = object.geometry;
    const record = records.get(object);
    if (!record) {
      records.set(object, { matrix: matrix.slice(), geometry });
      dirty = true;
      return;
    }
    // Compare against the last shadow pose, so small deltas accumulate.
    // Ignore sub-millimeter drift at the end of an easing animation.
    for (let i = 0; i < 16; i++) {
      if (record.geometry !== geometry || Math.abs(matrix[i] - record.matrix[i]) > 0.0005) {
        record.geometry = geometry;
        for (let j = 0; j < 16; j++) record.matrix[j] = matrix[j];
        dirty = true;
        break;
      }
    }
  }

  scene.onBeforeRender = renderer => {
    const now = performance.now();
    if (now - lastCheck < 150 && !renderer.shadowMap.needsUpdate) return;
    lastCheck = now;
    count = 0;
    dirty = false;
    scene.traverseVisible(check);
    if (dirty || count !== previousCount) renderer.shadowMap.needsUpdate = true;
    previousCount = count;
  };
}
