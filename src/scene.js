import { touchDevice } from './device.js';
import * as THREE from 'three';
import { batchFixedMeshes } from './batch.js';
import photoPreviewUrl from '../generated/preview/photo.webp';
import wallPhotoUrl from './wall-photo.webp';
import { createSceneStream, tablePlaceholder } from './scene-stream.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PORTFOLIO_DATA } from './portfolio-data.js';
import {
  createJournalFrontCoverTexture,
  createCigarBoxLabelTexture,
} from './journal-pages.js';
import { buildDetectiveWorkBoard } from './detective-board.js';
import { buildAboutPostcard } from './about-postcard.js';
import { buildRadioFrequencySheet } from './contact-sheet.js';
import {
  createLinenCurtainPBR,
  createMantelPlaqueTexture,
  createCorkboardMapTexture,
  createSoftGlowTexture,
} from './textures.js';

function tagInteractive(root, meta) {
  root.userData.interactive = meta;
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.interactive = meta;
    }
  });
}

function enableShadows(root, cast = true, receive = true) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
}

/**
 * Loads a Poly Haven scanned PBR texture set (diff, nor, arm)
 * ARM texture packs: R = AO, G = Roughness, B = Metalness
 */
function loadPolyHavenPBR(stream, basePath, { repeatX = 1, repeatY = 1, rotation = 0, color = '#ffffff', roughness = 1.0, metalness = 0.05, normalScale = 1.0, anisotropy = 8 } = {}) {
  const prep = (channel, isColor) => {
    const t = stream.texture(basePath, channel);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    if (rotation) {
      t.center.set(0.5, 0.5);
      t.rotation = rotation;
    }
    t.anisotropy = anisotropy;
    return t;
  };
  const map = prep('diff', true);
  const normalMap = prep('nor', false);
  const armMap = prep('arm', false);
  return new THREE.MeshStandardMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: armMap,
    aoMap: armMap,
    aoMapIntensity: 0.75,
    roughness,
    metalness,
  });
}

/**
 * Auto-normalizes any Poly Haven GLTF model so it sits perfectly flush on y=0
 * at exact real-world dimensions, centered in X/Z.
 */
function placeNormalizedModel(gltfScene, { targetHeight, targetWidth, targetDepth, maxDim, position = [0, 0, 0], rotationY = 0, parent, castShadow = true, receiveShadow = true }) {
  const wrapper = new THREE.Group();
  const model = gltfScene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let scale = 1;
  if (targetHeight && size.y > 0.0001) scale = targetHeight / size.y;
  else if (targetWidth && size.x > 0.0001) scale = targetWidth / size.x;
  else if (targetDepth && size.z > 0.0001) scale = targetDepth / size.z;
  else if (maxDim) scale = maxDim / Math.max(size.x, size.y, size.z, 0.0001);

  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
      if (obj.material && obj.material.map) {
        obj.material.map.anisotropy = 8;
      }
    }
  });

  wrapper.add(model);
  wrapper.position.set(position[0], position[1], position[2]);
  wrapper.rotation.y = rotationY;
  if (parent) parent.add(wrapper);

  return {
    wrapper,
    model,
    scaledSize: size.clone().multiplyScalar(scale),
  };
}

/**
 * Photorealistic Blue-Hour Snowy Forest Window Shader
 * Grades the real public-domain boreal spruce forest photograph into deep twilight blue hour,
 * adds a warm distant cabin light twinkling among the pines, subtle wind-blown snow streaks,
 * and an Easter-egg crimson-eyed night visitor silhouette passing through the distant trees!
 */
function createForestWindowShader(forestTex) {
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uMap: { value: forestTex },
      uTime: { value: 0 },
      uBlizzard: { value: 0 },
      uVisitor: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uBlizzard;
      uniform float uVisitor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        // Subtle organic wind rustle in the upper snowy pine branches
        float gust = sin(uTime * (1.2 + uBlizzard * 2.5) + vUv.y * 9.0) * (0.0012 + uBlizzard * 0.0035) * vUv.y;
        vec2 uv = clamp(vUv + vec2(gust, 0.0), 0.002, 0.998);

        vec3 raw = texture2D(uMap, uv).rgb;
        float lum = dot(raw, vec3(0.299, 0.587, 0.114));

        // Cinematic Blue-Hour Twilight Grading: deep indigo spruce shadows + cool silver-blue snow
        vec3 shadowTint = vec3(0.032, 0.058, 0.125);
        vec3 midTint = vec3(0.095, 0.175, 0.305);
        vec3 snowTint = vec3(0.46, 0.64, 0.84);

        vec3 graded = mix(shadowTint, midTint, smoothstep(0.08, 0.48, lum));
        graded = mix(graded, snowTint, smoothstep(0.46, 0.92, lum));

        // Upper twilight sky gradient & misty winter depth
        float skyFade = smoothstep(0.55, 1.0, vUv.y);
        graded = mix(graded, vec3(0.06, 0.11, 0.22), skyFade * 0.42);
        // Subtle horizon winter mist
        float mist = exp(-pow((vUv.y - 0.68) * 3.2, 2.0)) * 0.14;
        graded += vec3(0.18, 0.28, 0.42) * mist;

        // Subtle frosted vignette along outer glass corners
        vec2 edge = abs(vUv - 0.5) * 2.0;
        float frost = smoothstep(0.74, 1.04, max(edge.x, edge.y));
        graded = mix(graded, vec3(0.32, 0.45, 0.62), frost * 0.16);

        gl_FragColor = vec4(graded, 1.0);
      }
    `,
  });
}

/**
 * Photorealistic Domain-Warped Blackbody GLSL Fireplace Flame Shader
 * Uses NormalBlending (never blows out into a white additive blob!) with 2-pass convective curl
 * domain warping, sharp licking flame tongues, subtle blue oxygen-base rim, and crimson tips.
 */
function createFireShaderMaterial(seedOffset = 0, speedMul = 1.0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uSeed: { value: seedOffset },
      uSpeed: { value: speedMul },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSeed;
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float h = clamp(uv.y, 0.0, 1.0);
        float t = uTime * uSpeed;
        pos.x += sin(t * 4.8 + h * 6.2 + uSeed) * 0.042 * h * h * uIntensity;
        pos.z += cos(t * 3.9 + h * 5.1 + uSeed * 1.6) * 0.032 * h * h * uIntensity;
        pos.y *= (0.94 + 0.1 * sin(t * 7.2 + uSeed)) * (0.88 + 0.2 * uIntensity);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSeed;
      uniform float uSpeed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * uSpeed;

        // Horizontal taper: wider at glowing log base, slender sharp licking tip at top
        float xCentered = (uv.x - 0.5) * 2.0;
        float widthAtH = mix(0.95, 0.22, pow(uv.y, 0.72));
        float radial = 1.0 - abs(xCentered) / max(widthAtH, 0.05);

        // Two-pass convective domain warping for authentic curling licks & detached wisps
        vec2 p = vec2(uv.x * 3.4 + uSeed * 3.7, uv.y * 2.8 - t * 2.35);
        vec2 warp = vec2(
          fbm(p + vec2(0.0, -t * 0.7)) - 0.5,
          fbm(p + vec2(4.2, 1.7 - t * 1.1)) - 0.5
        );
        float turb = fbm(p * 1.35 + warp * 2.15 + vec2(0.0, -t * 1.45));
        float detail = noise(p * 5.2 + warp * 3.0 - vec2(0.0, t * 4.5));

        // Base silhouette + sharp turbulent flame tongues
        float verticalEnv = smoothstep(0.0, 0.14, uv.y) * pow(max(0.0, 1.0 - uv.y), 0.82);
        float density = radial * 0.78 + verticalEnv * 0.58 + (turb - 0.48) * 1.28 + (detail - 0.5) * 0.28;
        density *= (0.88 + 0.16 * uIntensity);

        // Crisp organic flame boundary (not muddy fog!)
        float mask = smoothstep(0.46, 0.62, density);
        if (mask < 0.01) discard;

        // Core heat temperature field (hotter near base center, cooler crimson at outer licking edges & tips)
        float heat = clamp((density - 0.48) * 1.45 * (1.0 - uv.y * 0.52), 0.0, 1.0);

        // True Blackbody Fireplace Palette (linear HDR values tailored for AgX tone mapping)
        vec3 deepCrimson = vec3(0.68, 0.045, 0.004);
        vec3 richOrange  = vec3(1.55, 0.34, 0.015);
        vec3 honeyGold   = vec3(2.35, 1.05, 0.14);
        vec3 brightCore  = vec3(2.95, 2.05, 0.88);

        vec3 col = mix(deepCrimson, richOrange, smoothstep(0.0, 0.36, heat));
        col = mix(col, honeyGold, smoothstep(0.32, 0.7, heat));
        col = mix(col, brightCore, smoothstep(0.68, 0.98, heat) * (1.0 - uv.y * 0.72));

        // Subtle realistic cobalt-blue oxygen-ignition hint right at the lowest glowing base
        float blueRim = smoothstep(0.18, 0.02, uv.y) * smoothstep(0.45, 0.75, radial) * 0.32;
        col = mix(col, vec3(0.28, 0.46, 1.4), blueRim);

        // Alpha is solid in hot core, softly translucent at wispy crimson tips
        float alpha = mask * mix(0.52, 0.94, smoothstep(0.05, 0.65, heat)) * smoothstep(1.0, 0.78, uv.y);
        gl_FragColor = vec4(col * (0.9 + 0.22 * uIntensity), alpha);
      }
    `,
  });
}

/**
 * Subtle Rising Woodsmoke / Heat Wisps drifting into the chimney flue above the flames
 */
function createSmokeShaderMaterial(seedOffset = 0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seedOffset },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        float n = noise(vec2(uv.x * 3.5 + uSeed, uv.y * 3.0 - uTime * 0.9)) * 0.65
                + noise(vec2(uv.x * 7.2 - uSeed, uv.y * 5.8 - uTime * 1.6)) * 0.35;
        float rad = 1.0 - abs(uv.x - 0.5) * 2.0;
        float a = smoothstep(0.15, 0.85, rad) * smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.35, uv.y) * smoothstep(0.35, 0.85, n) * 0.22;
        if (a < 0.005) discard;
        // Faintly warm-lit dark soot smoke
        vec3 smokeCol = mix(vec3(0.06, 0.04, 0.03), vec3(0.26, 0.11, 0.04), (1.0 - uv.y) * 0.6);
        gl_FragColor = vec4(smokeCol, a);
      }
    `,
  });
}

export async function buildCabinScene(scene, crtTv, maxAnisotropy = 8, prepareShelf, afterFirstFrame = Promise.resolve(), initialTapeId = null) {
  scene.background = new THREE.Color('#080c15');
  scene.fog = new THREE.FogExp2('#0b0908', 0.026);

  const texLoader = new THREE.TextureLoader();
  const stream = await createSceneStream(afterFirstFrame);
  let streamedPropsPromise = null;
  const loadStreamedProps = () => (streamedPropsPromise ??= import('./streamed-props.js'));
  let createSpreadFn = null;
  let spreadPromise = null;
  const loadSpreads = () => (spreadPromise ??= import('./journal-spreads.js').then(m => (createSpreadFn = m.createJournalSpreadTextures)));
  afterFirstFrame.then(loadSpreads);
  // Leave opportunities for nav input and paint while constructing the room,
  // especially on slower CPUs. Nothing is attached to the render loop yet.
  let sliceStart = performance.now();
  async function yieldIfBusy() {
    if (performance.now() - sliceStart < 24) return;
    if (globalThis.scheduler?.yield) await scheduler.yield();
    else await new Promise(resolve => setTimeout(resolve, 0));
    sliceStart = performance.now();
  }
  const forestTex = stream.texture('forest');
  forestTex.colorSpace = THREE.SRGBColorSpace;
  forestTex.anisotropy = maxAnisotropy;

  // =========================================================================
  // 1. REAL SCANNED POLY HAVEN PBR MATERIALS
  // =========================================================================
  const matFloor = loadPolyHavenPBR(stream, 'plank_flooring_02', {
    repeatX: 4.5,
    repeatY: 4.2,
    color: '#9e8470',
    roughness: 0.88,
    metalness: 0.04,
    normalScale: 1.15,
    anisotropy: maxAnisotropy,
  });

  const matWall = loadPolyHavenPBR(stream, 'raw_plank_wall', {
    repeatX: 3.4,
    repeatY: 2.0,
    color: '#6b5444',
    roughness: 0.94,
    metalness: 0.02,
    normalScale: 1.3,
    anisotropy: maxAnisotropy,
  });

  // Rich Poly Haven 2K dark oiled mahogany/walnut for architectural trim, casing & frames
  const matWalnut = loadPolyHavenPBR(stream, 'dark_wood', {
    repeatX: 1.8,
    repeatY: 1.0,
    color: '#6b4c39',
    roughness: 0.78,
    metalness: 0.04,
    normalScale: 1.45,
    anisotropy: maxAnisotropy,
  });

  // Poly Haven 2K hand-hewn rough alpine timber (grain oriented lengthwise horizontally for mantel & windowsill slabs)
  const matHewnTimberHoriz = loadPolyHavenPBR(stream, 'rough_wood', {
    repeatX: 0.75,
    repeatY: 2.3,
    rotation: Math.PI / 2,
    color: '#5f4634',
    roughness: 0.94,
    metalness: 0.02,
    normalScale: 2.15,
    anisotropy: maxAnisotropy,
  });

  // Vertical-grain hand-hewn timber for sculpted corbels & side brackets
  const matHewnTimberVert = loadPolyHavenPBR(stream, 'rough_wood', {
    repeatX: 0.65,
    repeatY: 1.6,
    rotation: 0,
    color: '#543d2d',
    roughness: 0.94,
    metalness: 0.02,
    normalScale: 2.05,
    anisotropy: maxAnisotropy,
  });

  // Poly Haven 2K weathered saddle leather for the open engineering journal cover & desk blotter
  const matLeatherCover = loadPolyHavenPBR(stream, 'brown_leather', {
    repeatX: 1.4,
    repeatY: 1.4,
    color: '#6b3e24',
    roughness: 0.74,
    metalness: 0.05,
    normalScale: 1.65,
    anisotropy: maxAnisotropy,
  });

  const matLeatherBlotter = loadPolyHavenPBR(stream, 'brown_leather', {
    repeatX: 2.6,
    repeatY: 1.5,
    color: '#3a2419',
    roughness: 0.82,
    metalness: 0.04,
    normalScale: 1.35,
    anisotropy: maxAnisotropy,
  });

  // Sculpted hand-hewn solid timber beam geometry (flat top for flush prop seating, organic adze-cut front & chamfered arrises)
  function createHandHewnBeam(width, height, depth, seed = 1) {
    const geo = new THREE.BoxGeometry(width, height, depth, 28, 4, 6);
    const pos = geo.attributes.position;
    const hw = width * 0.5;
    const hh = height * 0.5;
    const hd = depth * 0.5;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const nx = x / hw;
      const ny = y / hh;
      const nz = z / hd;

      // Subtle hand-planed organic undulation along the beam length (keep top plane flat so clock/plant sit flush!)
      const adze =
        (Math.sin(x * 7.3 + seed * 1.7) * 0.45 +
          Math.sin(x * 16.9 - y * 9.0 + seed * 3.1) * 0.35 +
          Math.cos(x * 29.4 + z * 11.0 + seed) * 0.2) *
        0.0042;

      // Soft hand-chamfered arris along the front & bottom corners
      const frontEdge = Math.max(0, nz - 0.85) / 0.15;
      const sideEdge = Math.max(0, Math.abs(nx) - 0.92) / 0.08;
      const botEdge = Math.max(0, -ny - 0.72) / 0.28;
      const topEdge = Math.max(0, ny - 0.82) / 0.18;

      if (nz > 0.4) {
        z += adze * (1 - topEdge * 0.5);
        // Gently round the front-bottom & front-top corners like aged hand-hewn oak
        z -= (botEdge * 0.009 + topEdge * 0.006) * frontEdge;
      }
      if (ny < 0.75) {
        y += adze * 0.65 * (1 - Math.abs(ny) * 0.3);
      }
      // Subtle weathered chamfer at beam ends
      if (sideEdge > 0) {
        z -= sideEdge * frontEdge * 0.01;
        x -= Math.sign(x) * sideEdge * (botEdge * 0.007 + topEdge * 0.005);
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  // Carved architectural S-scroll ogee timber corbel (replaces flat blocky rectangular corbels)
  function createCarvedCorbelGeo(width, height, depth) {
    const shape = new THREE.Shape();
    // Profile in (z, y) plane: back against stone/wall at x=0, top under shelf at y=0, dropping to y=-height
    shape.moveTo(0, 0);
    shape.lineTo(depth, 0);
    shape.lineTo(depth, -height * 0.16);
    shape.bezierCurveTo(
      depth * 0.96, -height * 0.44,
      depth * 0.48, -height * 0.42,
      depth * 0.42, -height * 0.72
    );
    shape.bezierCurveTo(
      depth * 0.38, -height * 0.88,
      depth * 0.2, -height,
      0, -height
    );
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 10,
    });
    // Orient so width is along X (centered), depth projects along +Z, height drops down along -Y
    extrude.translate(0, 0, -width * 0.5);
    extrude.rotateY(-Math.PI / 2);
    extrude.computeVertexNormals();
    return extrude;
  }

  const matStoneChimney = loadPolyHavenPBR(stream, 'stone_brick_wall_001', {
    repeatX: 1.5,
    repeatY: 1.9,
    color: '#9b9187',
    roughness: 0.95,
    metalness: 0.03,
    normalScale: 1.85,
    anisotropy: maxAnisotropy,
  });

  const matStonePillar = loadPolyHavenPBR(stream, 'stone_brick_wall_001', {
    repeatX: 0.62,
    repeatY: 0.98,
    color: '#9b9187',
    roughness: 0.95,
    metalness: 0.03,
    normalScale: 1.85,
    anisotropy: maxAnisotropy,
  });

  const matStoneLintel = loadPolyHavenPBR(stream, 'stone_brick_wall_001', {
    repeatX: 1.9,
    repeatY: 0.38,
    color: '#9b9187',
    roughness: 0.95,
    metalness: 0.03,
    normalScale: 1.85,
    anisotropy: maxAnisotropy,
  });

  const matSlateHearth = loadPolyHavenPBR(stream, 'slate_floor_02', {
    repeatX: 2.2,
    repeatY: 1.0,
    color: '#5a5856',
    roughness: 0.82,
    metalness: 0.06,
    normalScale: 1.4,
    anisotropy: maxAnisotropy,
  });

  const matFirebrick = loadPolyHavenPBR(stream, 'dark_brick_wall', {
    repeatX: 1.4,
    repeatY: 1.2,
    color: '#4c3e38',
    roughness: 0.96,
    metalness: 0.02,
    normalScale: 1.6,
    anisotropy: maxAnisotropy,
  });

  const matBurnedAsh = loadPolyHavenPBR(stream, 'burned_ground_01', {
    repeatX: 1.4,
    repeatY: 1.2,
    color: '#453935',
    roughness: 0.98,
    metalness: 0.0,
    normalScale: 1.5,
    anisotropy: maxAnisotropy,
  });

  const matDarkTimber = new THREE.MeshStandardMaterial({ color: '#1f140e', roughness: 0.82, metalness: 0.04 });
  const matBrass = new THREE.MeshStandardMaterial({ color: '#d4a656', roughness: 0.26, metalness: 0.88 });
  const matAgedBrass = new THREE.MeshStandardMaterial({ color: '#9c783c', roughness: 0.38, metalness: 0.82 });
  const matCastIron = new THREE.MeshStandardMaterial({ color: '#212327', roughness: 0.52, metalness: 0.78 });
  const matBrushedAlum = new THREE.MeshStandardMaterial({ color: '#a0a6ae', roughness: 0.28, metalness: 0.86 });
  const matAnodizedSlate = new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.36, metalness: 0.62 });

  // Select the final material variants now. Paint their canvases while the
  // renderer is compiling those shaders, before submitting the first frame.
  const painters = [];
  function queuePaint(draw, textures, stations, scale = 0.25) {
    const sizes = textures.map(tex => [tex.image.width, tex.image.height]);
    const job = { stations, draw, textures, full: false };
    job.resize = full => {
      const ratio = full ? 1 : scale;
      textures.forEach((tex, i) => {
        const cv = tex.image;
        const [w, h] = sizes[i];
        tex.dispose();
        cv.width = w * ratio;
        cv.height = h * ratio;
        cv.getContext('2d').scale(ratio, ratio);
        tex.needsUpdate = true;
      });
      job.full = full;
    };
    job.resize(false);
    job.initialVersion = textures[0].version;
    painters.push(job);
  }
  async function paintTextures(renderer) {
    sliceStart = performance.now();
    for (const { draw, textures, initialVersion } of painters) {
      // An image or font callback may already have painted this canvas.
      if (textures[0].version === initialVersion) draw();
      for (const texture of textures) renderer.initTexture(texture);
      await yieldIfBusy();
    }
    await stream.initTextures(renderer);
    for (const texture of [linenPBR.map, linenPBR.bumpMap, glowTex, fringeTex, whiteMapTex, flatBumpTex]) {
      renderer.initTexture(texture);
    }
  }

  // A card may have several synchronized maps. Resize them together,
  // upgrading one card per frame as the camera moves in.
  let lastStation;
  let releaseAt;
  let upgrade = [];
  let release = [];
  function updatePaint(station) {
    if (lastStation !== station) {
      lastStation = station;
      releaseAt = performance.now() + 1250;
      upgrade = painters.filter(job => !job.full && job.stations.includes(station));
      release = painters.filter(job => job.full && !job.stations.includes(station));
    }
    const expanding = upgrade.length > 0;
    if (!expanding && (!release.length || performance.now() < releaseAt)) return;
    const job = expanding ? upgrade.shift() : release.shift();
    job.resize(expanding);
    job.draw();
  }

  const linenPBR = createLinenCurtainPBR(maxAnisotropy);
  const plaquePBR = createMantelPlaqueTexture(maxAnisotropy, queuePaint);
  const corkPBR = createCorkboardMapTexture(maxAnisotropy, queuePaint);
  const glowTex = createSoftGlowTexture();

  const matLinen = new THREE.MeshStandardMaterial({
    map: linenPBR.map,
    bumpMap: linenPBR.bumpMap,
    bumpScale: 0.015,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const interactiveTargets = [];
  const hoverGroups = new Map();

  function registerInteractive(id, root, label, actionType, payload = {}) {
    tagInteractive(root, { id, label, actionType, ...payload });
    interactiveTargets.push(root);
    const matEntries = [];
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ('emissive' in m) {
          matEntries.push({
            mat: m,
            baseEmissive: m.emissive.clone(),
            baseIntensity: m.emissiveIntensity ?? 1,
            isDark: m.emissive.r + m.emissive.g + m.emissive.b < 0.05,
          });
        }
      }
    });
    hoverGroups.set(id, {
      mats: matEntries,
      hoverLerp: 0,
      hoverColor: new THREE.Color('#3b220e'),
    });
  }

  await yieldIfBusy();

  // =========================================================================
  // 3. CABIN ARCHITECTURE (REAL SCANNED PLANKS, STONE, RAFTERS, RUG)
  // =========================================================================
  const archGroup = new THREE.Group();
  // Draw the room shell after foreground objects so early depth rejection
  // skips the lighting and texture work behind the desk and fireplace.
  archGroup.renderOrder = 1;
  scene.add(archGroup);

  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.0), matFloor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  archGroup.add(floorMesh);

  // Load real Met Museum CC0 Antique Persian Carpet + Poly Haven scanned wool carpet pile maps
  const persianDiff = stream.texture('persian_rug', 'diff');
  persianDiff.colorSpace = THREE.SRGBColorSpace;
  persianDiff.anisotropy = maxAnisotropy;
  const persianNor = stream.texture('persian_rug', 'nor');
  persianNor.wrapS = persianNor.wrapT = THREE.RepeatWrapping;
  persianNor.repeat.set(5, 3);
  persianNor.anisotropy = maxAnisotropy;
  const persianArm = stream.texture('persian_rug', 'arm');
  persianArm.wrapS = persianArm.wrapT = THREE.RepeatWrapping;
  persianArm.repeat.set(5, 3);
  persianArm.anisotropy = maxAnisotropy;

  // Delicate cotton fringe strip texture for both short ends of the Persian rug
  const fringeCanvas = document.createElement('canvas');
  fringeCanvas.width = 512;
  fringeCanvas.height = 64;
  const fCtx = fringeCanvas.getContext('2d');
  fCtx.clearRect(0, 0, 512, 64);
  fCtx.lineWidth = 2.2;
  for (let pass = 0; pass < 2; pass++) {
    fCtx.strokeStyle = pass === 0 ? 'rgba(204, 186, 154, 0.85)' : 'rgba(176, 158, 128, 0.72)';
    fCtx.beginPath();
    for (let x = 2 + pass * 5; x < 512; x += 10) {
      const len = 38 + Math.sin(x * 1.7) * 10 + (x % 7);
      const sway = Math.cos(x * 0.9) * 3;
      fCtx.moveTo(x, 0);
      fCtx.quadraticCurveTo(x + sway * 0.5, len * 0.5, x + sway, len);
    }
    fCtx.stroke();
  }
  const fringeTex = new THREE.CanvasTexture(fringeCanvas);
  fringeTex.colorSpace = THREE.SRGBColorSpace;
  fringeTex.anisotropy = maxAnisotropy;

  const rugW = 4.18;
  const rugD = 2.38; // Matches real 1600x907 Persian carpet ratio (1.756) with zero stretch!
  const rugGroup = new THREE.Group();
  rugGroup.position.set(-0.38, 0.007, -1.08);
  archGroup.add(rugGroup);

  const rugSideMat = new THREE.MeshStandardMaterial({ color: '#3b1e19', roughness: 0.96 });
  const rugTopMat = new THREE.MeshStandardMaterial({
    color: '#c9bfb4', // Subtle vintage warmth so it settles naturally into the dark firelit timber floor
    map: persianDiff,
    normalMap: persianNor,
    normalScale: new THREE.Vector2(0.75, 0.75),
    aoMap: persianArm,
    aoMapIntensity: 0.55,
    roughnessMap: persianArm,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12, // Keep wool pile rich & plushly matte (no glossy window glare on cloth!)
  });
  const rugMesh = new THREE.Mesh(
    new THREE.BoxGeometry(rugW, 0.014, rugD),
    [rugSideMat, rugSideMat, rugTopMat, rugSideMat, rugSideMat, rugSideMat]
  );
  rugMesh.receiveShadow = true;
  rugGroup.add(rugMesh);

  // Subtle woven cotton fringe along left & right short ends (matte cotton threads;
  // MeshBasicMaterial reuses the transparent mapped basic shader variant)
  const fringeMat = new THREE.MeshBasicMaterial({
    map: fringeTex,
    color: '#8f7b62',
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const leftFringe = new THREE.Mesh(new THREE.PlaneGeometry(rugD, 0.085), fringeMat);
  leftFringe.rotation.x = -Math.PI / 2;
  leftFringe.rotation.z = Math.PI / 2;
  leftFringe.position.set(-rugW / 2 - 0.04, -0.004, 0);
  leftFringe.receiveShadow = true;
  rugGroup.add(leftFringe);

  const rightFringe = new THREE.Mesh(new THREE.PlaneGeometry(rugD, 0.085), fringeMat);
  rightFringe.rotation.x = -Math.PI / 2;
  rightFringe.rotation.z = -Math.PI / 2;
  rightFringe.position.set(rugW / 2 + 0.04, -0.004, 0);
  rightFringe.receiveShadow = true;
  rugGroup.add(rightFringe);

  // Back Wall framed cleanly around BIG PANORAMIC SNOWY WINDOW (X = 0.88 to 4.02, Y = 1.02 to 3.42)
  const backLeftWall = new THREE.Mesh(new THREE.BoxGeometry(5.85, 4.45, 0.24), matWall);
  backLeftWall.position.set(-2.04, 2.22, -4.08);
  backLeftWall.receiveShadow = true;
  archGroup.add(backLeftWall);

  const backRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.45, 0.24), matWall);
  backRightWall.position.set(4.5, 2.22, -4.08);
  backRightWall.receiveShadow = true;
  archGroup.add(backRightWall);

  const backWinBelow = new THREE.Mesh(new THREE.BoxGeometry(3.18, 1.04, 0.24), matWall);
  backWinBelow.position.set(2.45, 0.52, -4.08);
  backWinBelow.receiveShadow = true;
  archGroup.add(backWinBelow);

  const backWinAbove = new THREE.Mesh(new THREE.BoxGeometry(3.18, 1.0, 0.24), matWall);
  backWinAbove.position.set(2.45, 3.94, -4.08);
  backWinAbove.receiveShadow = true;
  archGroup.add(backWinAbove);

  // Left & Right Walls
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.45, 10.0), matWall);
  leftWall.position.set(-4.84, 2.22, 0.6);
  leftWall.receiveShadow = true;
  archGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.45, 10.0), matWall);
  rightWall.position.set(4.88, 2.22, 0.6);
  rightWall.receiveShadow = true;
  archGroup.add(rightWall);

  // Ceiling & Exposed Dark Cedar Rafters
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 10.0), matDarkTimber);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 4.35, 0.5);
  archGroup.add(ceiling);

  const beamGeo = new RoundedBoxGeometry(9.8, 0.24, 0.22, 1, 0.025);
  for (let z = -3.4; z <= 2.6; z += 1.55) {
    const beam = new THREE.Mesh(beamGeo, matDarkTimber);
    beam.position.set(0, 4.22, z);
    beam.castShadow = true;
    beam.receiveShadow = true;
    archGroup.add(beam);
  }

  // Timber Baseboards & Corner Posts
  const baseBack = new THREE.Mesh(new RoundedBoxGeometry(9.8, 0.16, 0.06, 1, 0.012), matDarkTimber);
  baseBack.position.set(0, 0.08, -3.95);
  archGroup.add(baseBack);

  const postGeo = new RoundedBoxGeometry(0.24, 4.4, 0.24, 1, 0.024);
  for (const [px, pz] of [
    [-4.68, -3.9],
    [4.72, -3.9],
    [-4.68, 0.6],
    [4.72, 0.6],
  ]) {
    const post = new THREE.Mesh(postGeo, matDarkTimber);
    post.position.set(px, 2.2, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    archGroup.add(post);
  }

  // =========================================================================
  // 4. BIG PANORAMIC SNOWY BOREAL FOREST WINDOW (REAL PHOTO + BLIZZARD + VISITOR)
  // =========================================================================
  batchFixedMeshes(archGroup);
  beamGeo.dispose();
  postGeo.dispose();
  const windowGroup = new THREE.Group();
  windowGroup.position.set(2.45, 2.22, -3.98);
  scene.add(windowGroup);

  const winW = 3.12;
  const winH = 2.4;

  // Hand-Hewn Reclaimed Timber Windowsill Shelf, Recessed Apron Molding, Carved Brackets & Dark Alpine Casing
  const sill = new THREE.Mesh(createHandHewnBeam(winW + 0.36, 0.088, 0.38, 17), matHewnTimberHoriz);
  sill.position.set(0, -winH / 2 - 0.04, 0.06);
  sill.castShadow = true;
  sill.receiveShadow = true;
  windowGroup.add(sill);

  // Recessed beveled timber apron molding tucked directly beneath the windowsill lip
  const sillApron = new THREE.Mesh(new RoundedBoxGeometry(winW + 0.2, 0.068, 0.12, 2, 0.01), matWalnut);
  sillApron.position.set(0, -winH / 2 - 0.112, 0.03);
  sillApron.castShadow = true;
  sillApron.receiveShadow = true;
  windowGroup.add(sillApron);

  // Sculpted carved ogee under-sill support corbels tucked cleanly inside the curtain edges
  const sillCorbelGeo = createCarvedCorbelGeo(0.068, 0.135, 0.16);
  for (const cx of [-winW / 2 + 0.04, winW / 2 - 0.04]) {
    const sc = new THREE.Mesh(sillCorbelGeo, matHewnTimberVert);
    sc.position.set(cx, -winH / 2 - 0.082, 0.04);
    sc.castShadow = true;
    sc.receiveShadow = true;
    windowGroup.add(sc);
  }

  // Stepped dark timber window header & mitered jamb casings (with subtle crown lip)
  const topCasing = new THREE.Mesh(createHandHewnBeam(winW + 0.32, 0.115, 0.28, 9), matHewnTimberHoriz);
  topCasing.position.set(0, winH / 2 + 0.045, 0.03);
  topCasing.castShadow = true;
  topCasing.receiveShadow = true;
  windowGroup.add(topCasing);

  const headerCrown = new THREE.Mesh(new RoundedBoxGeometry(winW + 0.38, 0.036, 0.32, 2, 0.008), matWalnut);
  headerCrown.position.set(0, winH / 2 + 0.112, 0.045);
  windowGroup.add(headerCrown);

  const jambGeo = new RoundedBoxGeometry(0.11, winH + 0.12, 0.28, 2, 0.014);
  for (const sx of [-winW / 2 - 0.055, winW / 2 + 0.055]) {
    const jamb = new THREE.Mesh(jambGeo, matWalnut);
    jamb.position.set(sx, 0, 0.03);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    windowGroup.add(jamb);
  }

  // Architectural Paned Mullions (3 columns x 2 rows)
  const vmGeo = new RoundedBoxGeometry(0.05, winH, 0.08, 1, 0.01);
  for (const vx of [-winW / 6, winW / 6]) {
    const vm = new THREE.Mesh(vmGeo, matDarkTimber);
    vm.position.x = vx;
    windowGroup.add(vm);
  }
  const hm = new THREE.Mesh(new RoundedBoxGeometry(winW, 0.05, 0.08, 1, 0.01), matDarkTimber);
  hm.position.y = 0.28;
  windowGroup.add(hm);

  // Subtle Glass Pane (clickable to toggle Blizzard Mode!)
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.04, winH - 0.04),
    new THREE.MeshStandardMaterial({
      color: '#a8cbe8',
      transparent: true,
      opacity: 0.12,
      roughness: 0.08,
      metalness: 0.08,
      envMapIntensity: 1.8,
    })
  );
  glassPane.position.z = -0.02;
  windowGroup.add(glassPane);
  registerInteractive('forest-window', glassPane, 'LOOK OUTSIDE', 'station', { station: 'window' });

  // Brass Curtain Rod, Wall Brackets, Rings & Physically Draped Pleated Heavy Linen Curtains
  const rodY = winH / 2 + 0.2;
  const rodZ = 0.215;
  const rodLen = winW + 0.96;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, rodLen, 24), matBrass);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, rodY, rodZ);
  rod.castShadow = true;
  windowGroup.add(rod);

  const finGeo = new THREE.SphereGeometry(0.04, 14, 10);
  for (const fx of [-rodLen / 2, rodLen / 2]) {
    const fin = new THREE.Mesh(finGeo, matBrass);
    fin.position.set(fx, rodY, rodZ);
    windowGroup.add(fin);
  }
  // Wall mounting brackets anchoring the rod cleanly to the timber wall
  const armGeo = new THREE.CylinderGeometry(0.009, 0.009, rodZ + 0.04, 12);
  const collarGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.016, 16);
  for (const bx of [-(winW / 2 + 0.44), winW / 2 + 0.44]) {
    const arm = new THREE.Mesh(armGeo, matBrass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(bx, rodY, (rodZ - 0.04) * 0.5);
    windowGroup.add(arm);
    const collar = new THREE.Mesh(collarGeo, matBrass);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(bx, rodY, -0.02);
    windowGroup.add(collar);
  }

  const smoothstep01 = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  // Continuous subdivided pleated cloth panel that physically rides forward and drapes OVER the walnut sill lip
  const buildCurtain = (sign) => {
    const g = new THREE.Group();
    const innerX = sign * (winW / 2 - 0.05);
    const outerX = sign * (winW / 2 + 0.43);
    const xMin = Math.min(innerX, outerX);
    const xMax = Math.max(innerX, outerX);
    const panelW = xMax - xMin;
    const yTop = rodY - 0.028;
    const yBot = -2.14; // Floor-skimming heavy alpine linen drape (world y ≈ 0.08)
    const panelH = yTop - yBot;

    const segX = 36;
    const segY = 16;
    const geo = new THREE.PlaneGeometry(panelW, panelH, segX, segY);
    const pos = geo.attributes.position;
    const pleatCount = 5;
    const sillHalfW = (winW + 0.36) * 0.5; // 1.74 — exact walnut sill half-width
    const sillTopY = -winH / 2 + 0.005;    // -1.195
    const sillBotY = -winH / 2 - 0.085;    // -1.285
    const sillFrontZ = 0.25;               // Front edge of projecting walnut sill lip

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      // Normalized horizontal u (0 = inner window edge, 1 = outer wall edge) & vertical v (0 = top rod, 1 = bottom hem)
      const uRaw = (lx + panelW * 0.5) / panelW;
      const u = sign > 0 ? uRaw : 1 - uRaw;
      const v = (panelH * 0.5 - ly) / panelH;

      const worldX = xMin + uRaw * panelW;
      const worldY = yTop - v * panelH;

      // Subtle natural gravity widening toward the bottom hem
      const flare = sign * v * v * 0.032 * (u - 0.15);
      const x = worldX + flare;

      // Deep realistic pinch-pleated folds along the panel width
      const pleatPhase = u * pleatCount * Math.PI * 2;
      const basePleatAmp = 0.032 + v * 0.008;

      // Smooth mask for fabric overlapping the projecting walnut window sill (|x| <= 1.74)
      const horizSillMask = 1 - smoothstep01(sillHalfW - 0.03, sillHalfW + 0.12, Math.abs(x));

      // Vertical drape envelope: gently rides forward above the sill, wraps smoothly OVER the walnut lip, then cascades down
      const approachTop = smoothstep01(sillTopY + 0.34, sillTopY - 0.01, worldY);
      const belowFalloff = smoothstep01(sillBotY - 0.02, sillBotY - 0.58, worldY);
      const lipContact = smoothstep01(sillTopY + 0.12, sillTopY, worldY) * (1 - smoothstep01(sillBotY, sillBotY - 0.18, worldY));

      // Compress pleat depth slightly right as fabric stretches across the wooden sill corner
      const pleatAmp = basePleatAmp * (1 - 0.36 * horizSillMask * lipContact);
      const pleatWave = Math.cos(pleatPhase) * pleatAmp;
      const secondaryRipple = Math.sin(pleatPhase * 2.0 + v * 2.4) * 0.0045;

      // Forward push carrying the cloth cleanly OVER the sill lip (z = 0.25) and gently relaxing below it
      const drapeForward = horizSillMask * approachTop * (0.088 - belowFalloff * 0.028);
      let z = rodZ + drapeForward + pleatWave + secondaryRipple;

      // Hard geometric clearance against the walnut sill lip so no pleat trough can ever clip inside the wood
      const inSillX = 1 - smoothstep01(sillHalfW + 0.005, sillHalfW + 0.055, Math.abs(x));
      const inSillY =
        smoothstep01(sillTopY + 0.06, sillTopY + 0.005, worldY) *
        (1 - smoothstep01(sillBotY - 0.005, sillBotY - 0.07, worldY));
      const minClearZ = sillFrontZ + 0.014;
      if (inSillX * inSillY > 0.01 && z < minClearZ) {
        z = THREE.MathUtils.lerp(z, minClearZ, inSillX * inSillY);
      }

      pos.setXYZ(i, x, worldY, z);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const cloth = new THREE.Mesh(geo, matLinen);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    g.add(cloth);

    // Brass curtain rings looping around the rod at each pleat crest
    const ringGeo = new THREE.TorusGeometry(0.026, 0.0045, 6, 14);
    for (let r = 0; r <= pleatCount; r++) {
      const uRing = r / pleatCount;
      const rx = THREE.MathUtils.lerp(innerX, outerX, uRing);
      const ring = new THREE.Mesh(ringGeo, matBrass);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(rx, rodY, rodZ);
      g.add(ring);
    }
    batchFixedMeshes(g);
    return g;
  };
  windowGroup.add(buildCurtain(-1), buildCurtain(1));

  // Real Snowy Boreal Forest Photo Backdrop Plane outside window
  batchFixedMeshes(windowGroup);
  sillCorbelGeo.dispose();
  jambGeo.dispose();
  vmGeo.dispose();
  finGeo.dispose();
  armGeo.dispose();
  collarGeo.dispose();
  const forestShaderMat = createForestWindowShader(forestTex);
  const forestPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.85), forestShaderMat);
  forestPlane.position.set(2.45, 2.2, -5.65);
  forestPlane.renderOrder = 2;
  scene.add(forestPlane);

  // Foreground 3D Parallax Falling Snowflakes outside the window glass
  const snowCount = 260;
  const snowPos = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = 2.45 + (Math.random() - 0.5) * 4.6;
    snowPos[i * 3 + 1] = 0.6 + Math.random() * 3.4;
    snowPos[i * 3 + 2] = -4.25 - Math.random() * 1.2;
    snowVel[i] = 0.28 + Math.random() * 0.38;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    map: glowTex,
    color: '#e2f1ff',
    size: 0.062,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  // =========================================================================
  // 5. STATION 1 (ABOUT): PHOTOREALISTIC POLY HAVEN STONE FIREPLACE & HEARTH
  // =========================================================================
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(-1.12, 0, -3.54);
  scene.add(hearthGroup);

  // Two-tier Beveled Dark Slate Hearthstone Slab (Poly Haven slate_floor_02)
  const hearthPlinth = new THREE.Mesh(new RoundedBoxGeometry(2.62, 0.11, 1.14, 1, 0.02), matStoneLintel);
  hearthPlinth.position.set(0, 0.055, 0.18);
  hearthPlinth.castShadow = true;
  hearthPlinth.receiveShadow = true;
  hearthGroup.add(hearthPlinth);

  const hearthSlab = new THREE.Mesh(new RoundedBoxGeometry(2.74, 0.065, 1.22, 1, 0.015), matSlateHearth);
  hearthSlab.position.set(0, 0.142, 0.2);
  hearthSlab.castShadow = true;
  hearthSlab.receiveShadow = true;
  hearthGroup.add(hearthSlab);

  // The front faces are flush, so the pillars must stop at the bottom of the
  // lintel to avoid drawing two stone patterns at the same depth.
  const pillarBase = 0.17;
  const lintelBase = 1.38;
  const lintelHeight = 0.36;
  const pillarGeo = new RoundedBoxGeometry(0.58, lintelBase - pillarBase, 0.98, 1, 0.03);
  for (const sx of [-0.94, 0.94]) {
    const pillar = new THREE.Mesh(pillarGeo, matStonePillar);
    pillar.position.set(sx, (pillarBase + lintelBase) / 2, -0.05);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    hearthGroup.add(pillar);
  }

  // Heavy Dressed Stone Lintel & Tapered Upper Chimney Breast
  const lintel = new THREE.Mesh(new RoundedBoxGeometry(2.48, lintelHeight, 0.98, 1, 0.03), matStoneLintel);
  lintel.position.set(0, lintelBase + lintelHeight / 2, -0.05);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  hearthGroup.add(lintel);

  const upperChimney = new THREE.Mesh(new RoundedBoxGeometry(2.08, 2.6, 0.82, 1, 0.035), matStoneChimney);
  upperChimney.position.set(0, 3.08, -0.12);
  upperChimney.castShadow = true;
  upperChimney.receiveShadow = true;
  hearthGroup.add(upperChimney);

  // Authentic Splayed Soot-Stained Firebrick Interior (Poly Haven dark_brick_wall!)
  const fireboxBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.24, 0.12), matFirebrick);
  fireboxBack.position.set(0, 0.78, -0.44);
  fireboxBack.receiveShadow = true;
  hearthGroup.add(fireboxBack);

  // Left & Right Angled Splay Cheeks (real masonry firebox geometry!)
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.24, 0.82), matFirebrick);
    cheek.position.set(side * 0.62, 0.78, -0.06);
    cheek.rotation.y = side * -0.18;
    cheek.receiveShadow = true;
    hearthGroup.add(cheek);
  }
  const fireboxRoof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.86), matFirebrick);
  fireboxRoof.position.set(0, 1.38, -0.08);
  hearthGroup.add(fireboxRoof);

  // Cast-iron decorative arched fireback plate catching flickering firelight
  const firebackPlate = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.78, 0.035, 2, 0.01), matCastIron);
  firebackPlate.position.set(0, 0.64, -0.36);
  hearthGroup.add(firebackPlate);

  // Hand-Hewn Reclaimed Alpine Timber Mantel Beam + Stepped Bed Molding + Carved S-Scroll Corbels + Forged Iron Straps
  // Stone surround front face is z = +0.44; mantel beam projects cleanly forward to z = +0.56 (12cm timber overhang)
  const mantelBeam = new THREE.Mesh(createHandHewnBeam(2.68, 0.145, 0.44, 3), matHewnTimberHoriz);
  mantelBeam.position.set(0, 1.828, 0.34);
  mantelBeam.castShadow = true;
  mantelBeam.receiveShadow = true;
  hearthGroup.add(mantelBeam);

  // Recessed shadow-gap timber bed molding beneath the heavy beam
  const mantelUnderTrim = new THREE.Mesh(new RoundedBoxGeometry(2.52, 0.052, 0.2, 2, 0.01), matWalnut);
  mantelUnderTrim.position.set(0, 1.735, 0.4);
  mantelUnderTrim.castShadow = true;
  mantelUnderTrim.receiveShadow = true;
  hearthGroup.add(mantelUnderTrim);

  // Sculpted S-curve ogee timber corbels projecting cleanly forward from the stone lintel (z = +0.44 -> +0.54)
  const mantelCorbelGeo = createCarvedCorbelGeo(0.13, 0.25, 0.17);
  const strapFrontGeo = new RoundedBoxGeometry(0.052, 0.156, 0.012, 1, 0.003);
  const strapTopGeo = new RoundedBoxGeometry(0.052, 0.009, 0.446, 1, 0.002);
  const strapBotGeo = new RoundedBoxGeometry(0.052, 0.01, 0.15, 1, 0.002);
  const boltGeo = new THREE.CylinderGeometry(0.009, 0.011, 0.012, 6);
  for (const cx of [-0.94, 0.94]) {
    const corbel = new THREE.Mesh(mantelCorbelGeo, matHewnTimberVert);
    corbel.position.set(cx, 1.755, 0.37);
    corbel.castShadow = true;
    corbel.receiveShadow = true;
    hearthGroup.add(corbel);

    // Hand-forged wrought-iron structural strap wrapping the timber mantel above each corbel
    const strapFront = new THREE.Mesh(strapFrontGeo, matCastIron);
    strapFront.position.set(cx, 1.828, 0.563);
    strapFront.castShadow = true;
    hearthGroup.add(strapFront);

    const strapTop = new THREE.Mesh(strapTopGeo, matCastIron);
    strapTop.position.set(cx, 1.901, 0.342);
    hearthGroup.add(strapTop);

    const strapBot = new THREE.Mesh(strapBotGeo, matCastIron);
    strapBot.position.set(cx, 1.754, 0.492);
    hearthGroup.add(strapBot);

    // Forged iron hex lag-bolt heads on front of each strap
    for (const ry of [1.792, 1.864]) {
      const bolt = new THREE.Mesh(boltGeo, matCastIron);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(cx, ry, 0.569);
      hearthGroup.add(bolt);
    }
  }

  // Hand-Carved Wood-Engraved Cabin Mantel Plaque ("Prompted by" in cursive + "Jonathan McKesey")
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 2.34, 0.33);
  hearthGroup.add(plaqueGroup);
  // Beveled dark-walnut backing board
  const plaqueBack = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.45, 0.052, 2, 0.016), matWalnut);
  plaqueBack.castShadow = true;
  plaqueBack.receiveShadow = true;
  plaqueGroup.add(plaqueBack);
  // Stepped inner carved timber slab
  const plaqueInset = new THREE.Mesh(new RoundedBoxGeometry(1.29, 0.395, 0.06, 2, 0.01), matHewnTimberHoriz);
  plaqueInset.castShadow = true;
  plaqueInset.receiveShadow = true;
  plaqueGroup.add(plaqueInset);
  // Engraved walnut face with real PBR height bump + matte-groove roughness
  const plaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 0.365),
    new THREE.MeshStandardMaterial({
      map: plaquePBR.map,
      bumpMap: plaquePBR.bumpMap,
      bumpScale: 0.022,
      roughness: 0.62,
      metalness: 0.03,
    })
  );
  plaqueFace.position.z = 0.031;
  plaqueFace.receiveShadow = true;
  plaqueGroup.add(plaqueFace);
  registerInteractive('about', plaqueGroup, 'MANTEL PLAQUE · ABOUT', 'station', { station: 'about' });

  // Real-Time Working Poly Haven Mantel Clock (synced live to user's local time!)
  let clockHourPivot = null;
  let clockMinPivot = null;
  let clockSecPivot = null;
  stream.mount('mantel_clock_01', (model, _, { createAntiqueClockDialTexture }) => {
    const clockRes = placeNormalizedModel(model, {
      targetHeight: 0.32,
      position: [-0.94, 1.9, 0.43],
      rotationY: 0.16,
      parent: hearthGroup,
    });

    // Attach clean vintage dial + 3 real moving 3D hands directly behind mantel_clock_01_glass
    // Glass node sits at local (0, 0.0915, 0.0565) with radius ~0.054 inside mantel_clock_01
    const dialHost = new THREE.Group();
    dialHost.position.set(0, 0.0915, 0.0538);
    clockRes.model.add(dialHost);

    // Clear crystal glass material so the live moving hands read sharply beneath warm reflections
    clockRes.model.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.name === 'mantel_clock_01_glass') {
        obj.material = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.16,
          roughness: 0.06,
          metalness: 0.08,
          envMapIntensity: 1.8,
        });
      }
    });

    const clockDialTex = createAntiqueClockDialTexture(maxAnisotropy);
    const dialDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.0515, 48),
      new THREE.MeshStandardMaterial({ map: clockDialTex, roughness: 0.58, metalness: 0.04 })
    );
    dialHost.add(dialDisc);

    const handSteelMat = new THREE.MeshStandardMaterial({ color: '#171412', roughness: 0.32, metalness: 0.72 });
    const handBrassMat = new THREE.MeshStandardMaterial({ color: '#c48f3d', roughness: 0.28, metalness: 0.85 });

    // Hour hand (pivots at z = 0.0008)
    clockHourPivot = new THREE.Group();
    clockHourPivot.position.z = 0.0008;
    const hourBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.028, 0.0009), handSteelMat);
    hourBlade.position.y = 0.011;
    clockHourPivot.add(hourBlade);
    dialHost.add(clockHourPivot);

    // Minute hand (pivots at z = 0.0016)
    clockMinPivot = new THREE.Group();
    clockMinPivot.position.z = 0.0016;
    const minBlade = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.039, 0.0009), handSteelMat);
    minBlade.position.y = 0.0165;
    clockMinPivot.add(minBlade);
    dialHost.add(clockMinPivot);

    // Second hand with counterbalance tail (pivots at z = 0.0023)
    clockSecPivot = new THREE.Group();
    clockSecPivot.position.z = 0.0023;
    const secBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0014, 0.046, 0.0008), handBrassMat);
    secBlade.position.y = 0.014;
    clockSecPivot.add(secBlade);
    dialHost.add(clockSecPivot);

    // Central brass cap nut
    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.003, 18), handBrassMat);
    centerCap.rotation.x = Math.PI / 2;
    centerCap.position.z = 0.0024;
    dialHost.add(centerCap);

    registerInteractive('mantel-clock', clockRes.wrapper, 'MANTEL CLOCK · INSPECT', 'station', { station: 'clock' });
  }, null, loadStreamedProps);

  // Potted Calathea Plant on right mantel: positioned cleanly forward & right of upperChimney (z=0.29, x=1.04) so zero leaves ever clip the stone!
  stream.mount('calathea_orbifolia_01', model => {
    const potGroup = new THREE.Group();
    potGroup.position.set(1.08, 1.9, 0.43);
    const potPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.085, 0),
      new THREE.Vector2(0.118, 0.08),
      new THREE.Vector2(0.112, 0.16),
      new THREE.Vector2(0.122, 0.18),
      new THREE.Vector2(0.1, 0.18),
    ];
    const potMesh = new THREE.Mesh(
      new THREE.LatheGeometry(potPts, 36),
      new THREE.MeshStandardMaterial({ color: '#7d412e', roughness: 0.68 })
    );
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    potGroup.add(potMesh);

    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(0.098, 24),
      new THREE.MeshStandardMaterial({ color: '#241811', roughness: 0.96 })
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.155;
    potGroup.add(soil);

    // The asset build keeps only the plant that sits on the mantel.
    const plantChild = model.children[0].clone();
    plantChild.position.set(0, 0, 0);
    const plantContainer = new THREE.Group();
    plantContainer.add(plantChild);
    const plantRes = placeNormalizedModel(plantContainer, {
      targetHeight: 0.34,
      position: [0.015, 0.13, 0.022],
      rotationY: -1.42,
      parent: potGroup,
    });
    // Subtle natural forward tilt toward room light so rear fronds clear the chimney stone face completely
    plantRes.wrapper.rotation.x = 0.08;
    hearthGroup.add(potGroup);
  });

  // Propped-Up Vintage Ontario Postcard resting on the mantel shelf (Front Photo + Back Bio!)
  const aboutPostcardCtrl = buildAboutPostcard({
    queuePaint,
    hearthGroup,
    portfolioData: PORTFOLIO_DATA,
    maxAnisotropy,
    registerInteractive,
  });

  // Interactive Firebox: Real Poly Haven Burned Ash Bed, Scanned Rock Embers, Forged Andirons, & Scanned Logs!
  const fireInteractiveGroup = new THREE.Group();
  fireInteractiveGroup.position.set(0, 0.175, 0.0);
  hearthGroup.add(fireInteractiveGroup);

  // Real scanned burned ash & soot hearth floor (Poly Haven burned_ground_01)
  const ashBed = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.78), matBurnedAsh);
  ashBed.position.set(0, 0.02, -0.04);
  ashBed.receiveShadow = true;
  fireInteractiveGroup.add(ashBed);

  // Glowing coal bed chunks built from real Poly Haven photoscanned rock_07
  const coalBedMat = new THREE.MeshStandardMaterial({
    color: '#22110b',
    emissive: '#ff3c06',
    emissiveIntensity: 1.05,
    roughness: 0.92,
  });
  const charRockMat = new THREE.MeshStandardMaterial({ color: '#1a1513', roughness: 0.96 });
  stream.mount('rock_07', rock => {
    const coals = new THREE.Group();
    for (let c = 0; c < 14; c++) {
      const angle = (c / 14) * Math.PI * 2 + (c % 3) * 0.35;
      const rad = 0.05 + ((c * 0.193) % 1) * 0.32;
      const rClone = rock.clone();
      rClone.traverse((o) => {
        if (o.isMesh) o.material = c % 2 === 0 ? coalBedMat : charRockMat;
      });
      placeNormalizedModel(rClone, {
        maxDim: 0.12 + (c % 3) * 0.035,
        position: [Math.cos(angle) * rad * 1.15, 0.025, Math.sin(angle) * rad * 0.62 - 0.04],
        rotationY: c * 1.3,
        parent: coals,
      });
    }
    // All fourteen scans share the same geometry. Preserve each original
    // transform, but submit only one instance group per surface.
    coals.updateMatrixWorld(true);
    for (const mat of [coalBedMat, charRockMat]) {
      const rocks = [];
      coals.traverse(o => { if (o.material === mat) rocks.push(o); });
      if (!rocks.length) continue;
      const bed = new THREE.InstancedMesh(rocks[0].geometry, mat, rocks.length);
      rocks.forEach((rock, i) => bed.setMatrixAt(i, rock.matrixWorld));
      bed.castShadow = bed.receiveShadow = true;
      fireInteractiveGroup.add(bed);
    }
  });

  // Classic Forged Cast-Iron Andirons & Cradle Grate
  const andPostGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.34, 16);
  const andFinialGeo = new THREE.SphereGeometry(0.032, 12, 10);
  const andBarGeo = new RoundedBoxGeometry(0.026, 0.026, 0.44, 1, 0.004);
  for (const ax of [-0.34, 0.34]) {
    const andiron = new THREE.Group();
    andiron.position.set(ax, 0.03, 0.16);
    const post = new THREE.Mesh(andPostGeo.clone(), matCastIron);
    post.position.y = 0.17;
    andiron.add(post);
    const finial = new THREE.Mesh(andFinialGeo, matAgedBrass);
    finial.position.y = 0.36;
    andiron.add(finial);
    const bar = new THREE.Mesh(andBarGeo.clone(), matCastIron);
    bar.position.set(0, 0.09, -0.2);
    andiron.add(bar);
    enableShadows(andiron, true, true);
    batchFixedMeshes(andiron);
    fireInteractiveGroup.add(andiron);
  }
  andPostGeo.dispose();
  andBarGeo.dispose();
  const grateBarGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.44, 10);
  for (let gx = -0.32; gx <= 0.32; gx += 0.16) {
    const grateBar = new THREE.Mesh(grateBarGeo, matCastIron);
    grateBar.rotation.x = Math.PI / 2;
    grateBar.position.set(gx, 0.11, -0.02);
    fireInteractiveGroup.add(grateBar);
  }

  // Real Poly Haven Photoscanned Gnarled Logs (dead_tree_trunk & dead_tree_trunk_02) stacked inside grate!
  const addHearthLog = (srcModel, { width, pos, rotY, rotZ = 0, rotX = 0, charred = true }) => {
    if (!srcModel) return;
    const logClone = srcModel.clone();
    logClone.traverse((o) => {
      if (o.isMesh && o.material) {
        const m = o.material.clone();
        if (charred) {
          m.color = new THREE.Color('#5a4638');
          m.emissive = new THREE.Color('#3b1204');
          m.emissiveIntensity = 0.45;
        }
        o.material = m;
      }
    });
    const res = placeNormalizedModel(logClone, {
      targetWidth: width,
      position: pos,
      rotationY: rotY,
      parent: fireInteractiveGroup,
    });
    res.wrapper.rotation.x = rotX;
    res.wrapper.rotation.z = rotZ;
  };

  stream.mount('dead_tree_trunk_02', log => addHearthLog(log, {
    width: 0.74,
    pos: [-0.02, 0.11, -0.12],
    rotY: 0.08,
    rotZ: 0.04,
  }));
  let firewood = null;
  stream.mount('dead_tree_trunk', log => {
    firewood = log;
    addHearthLog(log, {
      width: 0.72,
      pos: [-0.06, 0.14, 0.06],
      rotY: -0.22,
      rotZ: -0.08,
    });
    addHearthLog(log, {
      width: 0.66,
      pos: [0.06, 0.21, -0.02],
      rotY: 0.38,
      rotZ: 0.14,
      rotX: 0.08,
    });
    addHearthLog(log, {
      width: 0.56,
      pos: [-0.02, 0.26, -0.05],
      rotY: -0.52,
      rotZ: -0.18,
    });
  });

  // Real Poly Haven Hearthside Props: Overflowing Wicker Firewood Basket + Split Logs + Vintage Hatchet!
  const basketLogs = [];
  stream.mount('wicker_basket_01', (model, logs) => {
    const basketAnchor = new THREE.Group();
    basketAnchor.position.set(-1.78, 0.0, 0.62);
    basketAnchor.rotation.y = 0.38;
    hearthGroup.add(basketAnchor);
    placeNormalizedModel(model, {
      targetWidth: 0.66,
      position: [0, 0, 0],
      parent: basketAnchor,
    });
    // Generously mound 6 real Poly Haven firewood logs visibly inside & peeking above the woven basket rim
    if (logs) {
      const logLayout = [
        { pos: [0.0, 0.085, -0.08], rotY: 0.12, rotZ: 0.04, w: 0.56 },
        { pos: [0.02, 0.09, 0.07], rotY: -0.14, rotZ: -0.05, w: 0.54 },
        { pos: [-0.02, 0.145, -0.03], rotY: 0.22, rotZ: 0.08, w: 0.58 },
        { pos: [0.01, 0.155, 0.08], rotY: -0.18, rotZ: -0.06, w: 0.55 },
        { pos: [0.0, 0.21, -0.04], rotY: 0.08, rotZ: 0.1, w: 0.54 },
        { pos: [0.02, 0.23, 0.04], rotY: -0.25, rotZ: -0.09, w: 0.52 },
      ];
      for (const spec of logLayout) {
        const bLog = logs.clone();
        const res = placeNormalizedModel(bLog, {
          targetWidth: spec.w,
          position: spec.pos,
          rotationY: spec.rotY,
          parent: basketAnchor,
        });
        res.wrapper.rotation.z = spec.rotZ;
        basketLogs.push(res.wrapper);
      }
    }
    registerInteractive('firewood-basket', basketAnchor, 'FIREWOOD BASKET · TOSS LOG ON FIRE (F)', 'stoke');
  }, 'dead_tree_trunk');

  stream.mount('hatchet', model => {
    // Lean the hatchet naturally against the front face of the left stone pier (z = +0.44)
    // like a broom resting against a wall: handle butt planted on slate hearth (y = 0.175, z = 0.58)
    const hatchetLean = new THREE.Group();
    hatchetLean.position.set(-1.02, 0.174, 0.58);
    hatchetLean.rotation.x = -0.32; // Leans top backward by ~0.125m onto stone pier face (z = 0.455)
    hatchetLean.rotation.z = 0.06;  // Subtle natural casual angle
    hearthGroup.add(hatchetLean);

    placeNormalizedModel(model, {
      targetHeight: 0.4,
      position: [0, 0, 0],
      rotationY: Math.PI / 2, // Blade profile rests flat/parallel against the stone bricks
      parent: hatchetLean,
    });
  });

  // Forged Iron Fireplace Tool Stand on right hearthstone
  const toolsStand = new THREE.Group();
  toolsStand.position.set(1.12, 0.175, 0.52);
  const stBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.03, 28), matCastIron);
  stBase.position.y = 0.015;
  toolsStand.add(stBase);
  const stPost = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.66, 16), matCastIron);
  stPost.position.y = 0.34;
  toolsStand.add(stPost);
  for (const tx of [-0.036, 0.036]) {
    const toolRod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.58, 12), matCastIron);
    toolRod.position.set(tx, 0.31, 0.015);
    toolsStand.add(toolRod);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.095, 16), matAgedBrass);
    handle.position.set(tx, 0.59, 0.015);
    toolsStand.add(handle);
  }
  enableShadows(toolsStand, true, true);
  batchFixedMeshes(toolsStand);
  hearthGroup.add(toolsStand);
  batchFixedMeshes(hearthGroup);
  batchFixedMeshes(fireInteractiveGroup);
  pillarGeo.dispose();
  mantelCorbelGeo.dispose();
  strapFrontGeo.dispose();
  strapTopGeo.dispose();
  strapBotGeo.dispose();
  boltGeo.dispose();
  grateBarGeo.dispose();

  // Layered Volumetric-Feel Domain-Warped Flame Tongues wrapping naturally around the real Poly Haven logs
  const flameMats = [];
  const flameSpecs = [
    // Deep tall primary flame licking up behind & between the main logs
    { x: -0.02, y: 0.12, z: -0.08, w: 0.46, h: 0.78, rotY: 0.05, seed: 1.1, speed: 0.95 },
    { x: 0.06,  y: 0.14, z: -0.04, w: 0.38, h: 0.68, rotY: -0.58, seed: 3.4, speed: 1.08 },
    { x: -0.1,  y: 0.14, z: -0.02, w: 0.36, h: 0.64, rotY: 0.62, seed: 5.7, speed: 1.02 },
    // Medium dancing tongues curling out from the split log crevices
    { x: 0.18,  y: 0.12, z: -0.06, w: 0.28, h: 0.52, rotY: 0.32, seed: 7.9, speed: 1.18 },
    { x: -0.2,  y: 0.11, z: -0.03, w: 0.28, h: 0.50, rotY: -0.35, seed: 10.3, speed: 1.15 },
    // Low active bright ember licks kissing the front logs
    { x: 0.03,  y: 0.09, z: 0.05,  w: 0.26, h: 0.38, rotY: -0.18, seed: 12.6, speed: 1.25 },
    { x: -0.13, y: 0.08, z: 0.06,  w: 0.22, h: 0.34, rotY: 0.24, seed: 15.1, speed: 1.3 },
    { x: 0.14,  y: 0.09, z: 0.04,  w: 0.22, h: 0.32, rotY: -0.4, seed: 17.8, speed: 1.22 },
  ];
  for (const fc of flameSpecs) {
    const fm = createFireShaderMaterial(fc.seed, fc.speed);
    flameMats.push(fm);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(fc.w, fc.h, 14, 18), fm);
    plane.position.set(fc.x, fc.y + fc.h / 2, fc.z);
    plane.rotation.y = fc.rotY;
    fireInteractiveGroup.add(plane);
  }

  // Subtle dark-warm woodsmoke curls drifting up into the top flue above the flames
  const smokeMats = [];
  for (let s = 0; s < 2; s++) {
    const sm = createSmokeShaderMaterial(s * 4.3);
    smokeMats.push(sm);
    const sPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.58), sm);
    sPlane.position.set(s === 0 ? -0.04 : 0.05, 0.86, -0.1 + s * 0.05);
    sPlane.rotation.y = s === 0 ? 0.12 : -0.24;
    fireInteractiveGroup.add(sPlane);
  }

  // Rising Hearth Embers
  const emberCount = 56;
  const emberPos = new Float32Array(emberCount * 3);
  const emberLife = new Float32Array(emberCount);
  const emberSpeed = new Float32Array(emberCount);
  const emberDrift = new Float32Array(emberCount);
  function resetEmber(i, burst = false) {
    emberPos[i * 3] = (Math.random() - 0.5) * 0.65;
    emberPos[i * 3 + 1] = 0.24 + Math.random() * 0.16;
    emberPos[i * 3 + 2] = -0.12 + Math.random() * 0.28;
    emberLife[i] = burst ? 0 : Math.random();
    emberSpeed[i] = (burst ? 0.95 : 0.42) + Math.random() * 0.48;
    emberDrift[i] = (Math.random() - 0.5) * 0.32;
  }
  for (let i = 0; i < emberCount; i++) resetEmber(i, false);
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  fireInteractiveGroup.add(
    new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: '#ff9d42',
        size: 0.055,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  registerInteractive('hearth-fire', fireInteractiveGroup, 'FIREPLACE · STOKE FIRE (F)', 'stoke');

  await yieldIfBusy();

  // =========================================================================
  // 6. STATION 2 (WORK): FRAMED CORKBOARD MAP ON RIGHT WALL WITH 5 NODES (INCL. NOTION!)
  // =========================================================================
  const workGroup = new THREE.Group();
  workGroup.position.set(4.72, 1.98, -1.65);
  workGroup.rotation.y = -Math.PI / 2;
  scene.add(workGroup);

  const boardW = 2.12;
  const boardH = 1.56;
  const frameBack = new THREE.Mesh(new RoundedBoxGeometry(boardW + 0.14, boardH + 0.14, 0.06, 2, 0.015), matWalnut);
  frameBack.castShadow = true;
  frameBack.receiveShadow = true;
  workGroup.add(frameBack);

  const mapFace = new THREE.Mesh(
    new THREE.PlaneGeometry(boardW, boardH),
    new THREE.MeshStandardMaterial({
      map: corkPBR.map,
      bumpMap: corkPBR.bumpMap,
      bumpScale: 0.014,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  mapFace.position.z = 0.032;
  mapFace.receiveShadow = true;
  workGroup.add(mapFace);

  // Brass Gallery Picture Light
  const picLamp = new THREE.Group();
  picLamp.position.set(0, boardH / 2 + 0.18, 0.06);
  picLamp.add(new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.06, 0.04, 2, 0.01), matBrass));
  const pArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 16), matBrass);
  pArm.rotation.x = Math.PI / 2;
  pArm.position.set(0, 0, 0.12);
  picLamp.add(pArm);
  const pShade = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 24), matBrass);
  pShade.rotation.z = Math.PI / 2;
  pShade.position.set(0, -0.02, 0.24);
  picLamp.add(pShade);
  workGroup.add(picLamp);

  // Grounded Detective Corkboard: crumpled paper dossiers with printed company logos, static pushpins, draped red yarn & story sticky notes
  const detectiveBoardCtrl = buildDetectiveWorkBoard({
    queuePaint,
    workGroup,
    boardW,
    boardH,
    maxAnisotropy,
    matBrushedAlum,
    registerInteractive,
    workEntries: [PORTFOLIO_DATA.currently[0], PORTFOLIO_DATA.currently[1], ...PORTFOLIO_DATA.previously],
  });

  registerInteractive('work-board', frameBack, 'WORK DETECTIVE BOARD · EXPERIENCE', 'station', { station: 'work' });

  await yieldIfBusy();

  // =========================================================================
  // 6b. LEFT WALL GALLERY: USER PHOTO IN POLY HAVEN CARVED FRAME + 2000s DIGICAM FILTER
  // =========================================================================
  const photoWallGroup = new THREE.Group();
  photoWallGroup.position.set(-4.71, 2.02, -1.4);
  photoWallGroup.rotation.y = Math.PI / 2;
  scene.add(photoWallGroup);

  const digicamPhotoTex = new THREE.Texture();
  const photoSource = digicamPhotoTex.source;
  new THREE.ImageLoader().load(photoPreviewUrl, image => {
    photoSource.data = image;
    if (digicamPhotoTex.source === photoSource) digicamPhotoTex.needsUpdate = true;
  });
  stream.detail(digicamPhotoTex, 'photo', wallPhotoUrl);
  digicamPhotoTex.colorSpace = THREE.SRGBColorSpace;
  digicamPhotoTex.anisotropy = maxAnisotropy;

  stream.mount('fancy_picture_frame_01', model => {
    const frameRes = placeNormalizedModel(model, {
      targetWidth: 1.56,
      position: [0, -0.6, 0],
      parent: photoWallGroup,
    });
    const fSize = frameRes.scaledSize;
    frameRes.wrapper.position.set(0, -fSize.y * 0.5, fSize.z * 0.5);

    // Warm antique gilt wood patina matching the alpine cabin & hide default padded canvas mesh
    frameRes.model.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (obj.material.name === 'fancy_picture_frame_01_canvas') {
        obj.visible = false;
      } else {
        obj.material.color.set('#a8895e');
        obj.material.roughness = 0.56;
        obj.material.metalness = 0.28;
      }
    });

    // Mount our crisp 4:3 digicam-filtered photo recessed cleanly inside the carved Poly Haven molding
    const photoPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.544, 0.404),
      new THREE.MeshStandardMaterial({
        map: digicamPhotoTex,
        roughness: 0.52,
        metalness: 0.02,
      })
    );
    photoPlane.position.set(-0.0004, -0.001, 0.0074);
    photoPlane.receiveShadow = true;
    frameRes.model.add(photoPlane);

    // Subtle museum framing glass sheet recessed inside the frame bezel
    const frameGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.544, 0.404),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.09,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 0.9,
      })
    );
    frameGlass.position.set(-0.0004, -0.001, 0.0115);
    frameRes.model.add(frameGlass);

    // Matching Brass Gallery Picture Lamp above the carved frame
    const leftPicLamp = new THREE.Group();
    leftPicLamp.position.set(0, fSize.y * 0.5 + 0.14, 0.05);
    leftPicLamp.add(new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.055, 0.036, 2, 0.008), matBrass));
    const lpArm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 14), matBrass);
    lpArm.rotation.x = Math.PI / 2;
    lpArm.position.set(0, 0, 0.12);
    leftPicLamp.add(lpArm);
    const lpShade = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 24), matBrass);
    lpShade.rotation.z = Math.PI / 2;
    lpShade.position.set(0, -0.018, 0.22);
    leftPicLamp.add(lpShade);
    enableShadows(leftPicLamp, true, true);
    photoWallGroup.add(leftPicLamp);

    registerInteractive('wall-photo', photoWallGroup, 'FRAMED PHOTO · INSPECT', 'station', {
      station: 'photo',
    });
  });
  tagInteractive(mapFace, { id: 'work-board', label: 'WORK DETECTIVE BOARD · EXPERIENCE', actionType: 'station', station: 'work' });
  interactiveTargets.push(mapFace);

  // =========================================================================
  // 7. STATION 3 (PROJECTS): REAL POLY HAVEN WOODEN WORKBENCH + SCANNED PROPS
  // =========================================================================
  const benchGroup = new THREE.Group();
  benchGroup.position.set(1.25, 0, -0.78);
  benchGroup.rotation.y = -0.22;
  scene.add(benchGroup);

  const deskPlaceholder = tablePlaceholder('WoodenTable_01', 2.48, benchGroup);
  const deskSurfaceY = deskPlaceholder.height;
  stream.mount('WoodenTable_01', model => {
    const tableRes = placeNormalizedModel(model, {
      targetWidth: 2.48,
      position: [0, 0, 0],
      parent: benchGroup,
    });
    // Hand-oiled satin cabin timber finish (eliminates harsh glossy moon/window mirror glare on the tabletop!)
    tableRes.model.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.roughnessMap = null;
        obj.material.roughness = 0.82;
        obj.material.metalness = 0.0;
        obj.material.envMapIntensity = 0.32;
        obj.material.needsUpdate = true;
      }
    });
    deskPlaceholder.remove();
    registerInteractive('workbench', tableRes.wrapper, 'WORKBENCH · PROJECTS', 'station', { station: 'projects' });
  });

  // Real Poly Haven Articulated Desk Lamp (desk_lamp_arm_01) — C-clamped cleanly onto the LEFT EDGE of WoodenTable_01
  // aiming straight right & slightly forward directly over the cassette deck, tape stack, cigar box, whisky & leather journal!
  const deskLampBulbMats = [];
  let deskLampBulbMesh = null;
  stream.mount('desk_lamp_arm_01', model => {
    const lampWrap = new THREE.Group();
    // WoodenTable_01 left edge is x = -1.24; model origin (0,0,0) IS the upper C-clamp tabletop contact!
    lampWrap.position.set(-1.235, deskSurfaceY, -0.12);
    lampWrap.rotation.y = -Math.PI / 2 - 0.16; // Turns model -Z (shade direction) -> +X / slightly +Z over desk items!
    const lampModel = model;
    lampModel.scale.setScalar(0.78);
    lampModel.position.set(0, 0, 0);
    lampModel.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material && obj.material.map) obj.material.map.anisotropy = 8;
        if (obj.material && obj.material.name === 'desk_lamp_arm_01_light') {
          obj.castShadow = false; // Never let the bulb mesh block its own spotlight!
          obj.material.emissive = new THREE.Color('#ffbd68');
          obj.material.emissiveIntensity = 1.8;
          deskLampBulbMats.push(obj.material);
          deskLampBulbMesh = obj;
        }
      }
    });
    lampWrap.add(lampModel);
    benchGroup.add(lampWrap);
    registerInteractive('desk-lamp', lampWrap, 'DESK LAMP · SWITCH OFF', 'desk-lamp');
    if (deskLampBulbMesh) {
      lampWrap.updateWorldMatrix(true, true);
      new THREE.Box3().setFromObject(deskLampBulbMesh).getCenter(deskLampLight.position);
      deskLampLight.position.y -= 0.055;
      deskLampLight.position.x += 0.045;
    }
    syncLightingState();
  });

  // Real Poly Haven Cassette Player with HINGED FLAP DOOR, EXACT RECESSED BAY, PICK-UP LIFT & 5 WORKING PIANO-KEY BUTTONS!
  const deckRestPos = new THREE.Vector3(-0.8, deskSurfaceY, 0.27);
  const deckWidePos = new THREE.Vector3(-0.84, deskSurfaceY + 0.14, 0.56);
  const deckPortraitPos = new THREE.Vector3(-1.05, deskSurfaceY + 0.24, 0.56);
  const deckPickedPos = deckWidePos.clone();
  const deckBayRotY = 0.24;
  const deckRestQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, deckBayRotY, 0, 'YXZ'));
  const deckPickedQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.16, 0.0, 0, 'YXZ'));
  const deckBayInCasWrapPos = new THREE.Vector3(0, 0.04, 0);
  let deckWrapRef = null;
  let polyHavenTapeMesh = null;
  let cassettePickedGoal = 0;
  let cassettePickedCurr = 0;
  let cassetteLift = 0;
  let deckBayFitScale = 0.72;
  let cassetteFlapHinge = null;
  let flapOpenTimer = 0; // > 0 holds flap open during physical swap
  let flapAngleCurrent = 0;

  // Interactive 3D mechanical piano-key buttons extracted directly from cassette_player_body
  let cassettePlaying = false;
  let cassettePaused = false;
  const cassetteButtons = {
    pause: { pivot: null, baseY: 0.036, baseZ: 0.079, curr: 0, pulse: 0 },
    prev: { pivot: null, baseY: 0.036, baseZ: 0.079, curr: 0, pulse: 0 },
    next: { pivot: null, baseY: 0.036, baseZ: 0.079, curr: 0, pulse: 0 },
    play: { pivot: null, baseY: 0.036, baseZ: 0.079, curr: 0, pulse: 0 },
    stop: { pivot: null, baseY: 0.036, baseZ: 0.079, curr: 0, pulse: 0 },
  };
  let reelFastSpinVel = 0; // Brief high-speed reel burst on Rewind / Fast-Forward

  stream.mount('cassette_player', (model, _, { splitCassetteButtons, createCassetteMeshBuilder }) => {
    const casWrap = new THREE.Group();
    casWrap.position.copy(deckRestPos);
    casWrap.quaternion.copy(deckRestQuat);
    deckWrapRef = casWrap;
    const casInner = placeNormalizedModel(model, {
      maxDim: 0.25,
      position: [0, 0, 0],
      parent: casWrap,
    });
    // Lay cassette player flat on its back so buttons face forward and tape flap opens upward
    casInner.wrapper.rotation.x = -Math.PI / 2;
    casInner.wrapper.position.set(0, casInner.scaledSize.z * 0.5, 0);
    benchGroup.add(casWrap);

    // Compute exact casWrap-local coordinates of the real built-in tape bay, hinge the real flap, & split all 5 piano keys!
    benchGroup.updateMatrixWorld(true);
    let bodyMesh = null;
    let builtinTapeMesh = null;
    let flapMesh = null;
    casInner.model.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (obj.material.name === 'cassette_player_body') bodyMesh = obj;
      if (obj.material.name === 'cassette_player_tape') builtinTapeMesh = obj;
      if (obj.material.name === 'cassette_player_flap') flapMesh = obj;
    });

    if (bodyMesh) {
      splitCassetteButtons(bodyMesh, cassetteButtons, tagInteractive, interactiveTargets);
    }

    if (builtinTapeMesh) {
      polyHavenTapeMesh = builtinTapeMesh;
      const bayBoxWorld = new THREE.Box3().setFromObject(builtinTapeMesh);
      const bayCenterWorld = new THREE.Vector3();
      const baySizeWorld = new THREE.Vector3();
      bayBoxWorld.getCenter(bayCenterWorld);
      bayBoxWorld.getSize(baySizeWorld);
      // Store exact bay center inside casWrap local space, nudged 5mm forward so the slim Poly Haven cassette sits flush right behind the clear acrylic door!
      casWrap.updateMatrixWorld(true);
      const invCas = new THREE.Matrix4().copy(casWrap.matrixWorld).invert();
      deckBayInCasWrapPos.copy(bayCenterWorld).applyMatrix4(invCas);
      deckBayInCasWrapPos.y += 0.0052;
      // Fit our cassette shell cleanly inside the real bay dimensions (with tiny clearance margin)
      const bayW = Math.max(baySizeWorld.x, baySizeWorld.z);
      deckBayFitScale = Math.min(0.72, (bayW * 0.94) / 0.148);
      // Hide static built-in placeholder tape so our real interactive cassette sits in its bay
      builtinTapeMesh.visible = false;
    }

    if (flapMesh && flapMesh.parent) {
      // Keep the hinged acrylic cassette window clean & clear so the Poly Haven cassette label reads sharply through it!
      if (flapMesh.material) {
        flapMesh.material.opacity = Math.min(flapMesh.material.opacity ?? 1, 0.36);
        flapMesh.material.transparent = true;
      }
      // Hinge flap along its rear edge (z = -0.0177, y = 0.045 in flap local space) so front opens upward!
      const flapParent = flapMesh.parent;
      const hingeZ = -0.0177;
      const hingeY = 0.045;
      cassetteFlapHinge = new THREE.Group();
      cassetteFlapHinge.position.set(0, hingeY, hingeZ);
      flapParent.add(cassetteFlapHinge);
      flapMesh.position.set(
        flapMesh.position.x,
        flapMesh.position.y - hingeY,
        flapMesh.position.z - hingeZ
      );
      cassetteFlapHinge.add(flapMesh);
    }

    // Tag ONLY the cassette player casing/flap (not the 5 separately interactive piano-key buttons!)
    const btnPivots = new Set(Object.values(cassetteButtons).map((b) => b.pivot).filter(Boolean));
    casWrap.traverse((obj) => {
      if (btnPivots.has(obj) || btnPivots.has(obj.parent)) return;
      if (obj.isMesh) {
        obj.userData.interactive = { id: 'cassette-deck', label: 'CASSETTE PLAYER · PICK UP', actionType: 'station', station: 'cassette' };
      }
    });
    interactiveTargets.push(casWrap);
    const buildCassetteMesh = createCassetteMeshBuilder({
      polyHavenTapeMesh,
      tapeW,
      tapeH,
      tapeD,
      maxAnisotropy,
      tapeDetails,
    });
    tapeSpecs.forEach((spec, idx) => addCassette(spec, idx, buildCassetteMesh));
  }, null, loadStreamedProps);

  // ---- PHYSICAL STACK OF POLY HAVEN 3D CASSETTE TAPES ----
  const tapeSpecs = PORTFOLIO_DATA.cassettes;

  const tapeH = 0.0165;
  const tapeW = 0.148;
  const tapeD = 0.095;
  const stackBasePos = new THREE.Vector3(-1.05, deskSurfaceY, 0.34);
  const stackSlotRotY = [0.05, -0.08, 0.09, -0.05, 0.07, -0.09];

  const cassetteTapes = new Map();
  let loadedTapeId = tapeSpecs.some((s) => s.id === initialTapeId) ? initialTapeId : tapeSpecs[0].id;
  let tapeStackOrder = tapeSpecs
    .filter((s) => s.id !== loadedTapeId)
    .map((s) => s.id)
    .reverse(); // index 0 = bottom, last = TOP of stack!

  const tapeDetails = [];
  let fullLabels = 0;

  const deckPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  const stackSlots = PORTFOLIO_DATA.cassettes.map((_, idx) => ({
    pos: new THREE.Vector3(
      stackBasePos.x + Math.sin(idx * 2.1) * 0.006,
      // Leave room for the reel hubs, which stand 1.3 mm above each shell.
      stackBasePos.y + tapeH / 2 + idx * (tapeH + 0.0015),
      stackBasePos.z + Math.cos(idx * 1.7) * 0.005
    ),
    quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), stackSlotRotY[idx % stackSlotRotY.length]),
    scale: 1,
  }));

  function getTapeRestPose(id) {
    if (id !== loadedTapeId) return stackSlots[Math.max(0, tapeStackOrder.indexOf(id))];
    deckPose.quat.copy(deckWrapRef?.quaternion ?? deckRestQuat);
    deckPose.pos.copy(deckBayInCasWrapPos).applyQuaternion(deckPose.quat).add(deckWrapRef?.position ?? deckRestPos);
    deckPose.scale = deckBayFitScale;
    return deckPose;
  }

  function addCassette(spec, idx, buildCassetteMesh) {
    const built = buildCassetteMesh(spec, idx);
    const pose = getTapeRestPose(spec.id);
    built.group.position.copy(pose.pos);
    built.group.quaternion.copy(pose.quat);
    built.group.scale.setScalar(pose.scale);
    benchGroup.add(built.group);

    cassetteTapes.set(spec.id, {
      id: spec.id,
      spec,
      group: built.group,
      reels: built.reels,
      anim: null,
    });

    registerInteractive(`tape-${spec.id}`, built.group, `TAPE · ${spec.sharpieTitle} (${spec.artist})`, 'cassette-tape', {
      tapeId: spec.id,
    });
  }

  function setCassettePickedUp(picked) {
    cassettePickedGoal = picked ? 1 : 0;
  }

  function selectTape(nextId) {
    if (!tapeSpecs.some(spec => spec.id === nextId)) return false;
    if (nextId === loadedTapeId) return false;

    const prevId = loadedTapeId;
    // Remove nextId from stack and place prevId cleanly on TOP of the stack!
    tapeStackOrder = tapeStackOrder.filter((id) => id !== nextId && id !== prevId);
    tapeStackOrder.push(prevId);
    loadedTapeId = nextId;

    // Pop open the real hinged cassette player door for the entire swap (~0.98s), then snap shut!
    flapOpenTimer = 0.98;

    // Launch realistic 4-stage mechanical choreography (dynamically targeting live bay pose even while picked up!):
    for (const [id, tape] of cassetteTapes.entries()) {
      const isOutgoing = id === prevId;
      const isIncoming = id === nextId;
      tape.anim = {
        t: 0,
        duration: isOutgoing ? 0.6 : isIncoming ? 0.62 : 0.4,
        delay: isOutgoing ? 0.14 : isIncoming ? 0.34 : 0.18,
        arcHeight: isOutgoing ? 0.13 : isIncoming ? 0.16 : 0.012,
        tiltZ: isOutgoing ? -0.18 : isIncoming ? 0.2 : 0,
        fromPos: tape.group.position.clone(),
        fromQuat: tape.group.quaternion.clone(),
        fromScale: tape.group.scale.x,
      };
    }
    return true;
  }

  function cycleNextTape() {
    const idx = tapeSpecs.findIndex((s) => s.id === loadedTapeId);
    const nextSpec = tapeSpecs[(idx + 1) % tapeSpecs.length];
    if (nextSpec) {
      selectTape(nextSpec.id);
      return nextSpec.id;
    }
    return loadedTapeId;
  }

  function cyclePrevTape() {
    const idx = tapeSpecs.findIndex((s) => s.id === loadedTapeId);
    const prevSpec = tapeSpecs[(idx - 1 + tapeSpecs.length) % tapeSpecs.length];
    if (prevSpec) {
      selectTape(prevSpec.id);
      return prevSpec.id;
    }
    return loadedTapeId;
  }

  function setCassetteTransport({ playing, paused, pulseButton } = {}) {
    if (typeof playing === 'boolean') cassettePlaying = playing;
    if (typeof paused === 'boolean') cassettePaused = paused;
    if (pulseButton && cassetteButtons[pulseButton]) {
      cassetteButtons[pulseButton].pulse = pulseButton === 'stop' ? 0.2 : 0.26;
      if (pulseButton === 'next') reelFastSpinVel = -14;
      if (pulseButton === 'prev') reelFastSpinVel = 14;
    }
  }

  await yieldIfBusy();

  // =========================================================================
  // 7b. HERO PROJECTS CENTERPIECE: HINGED LEATHER ENGINEERING JOURNAL (STARTS CLOSED!)
  //     + OPEN CEDAR CIGAR HUMIDOR BOX & CUT-CRYSTAL WHISKY GLASS TO ITS LEFT
  // =========================================================================
  const journalGroup = new THREE.Group();
  journalGroup.position.set(0.42, deskSurfaceY, 0.02);
  benchGroup.add(journalGroup);

  // Stitched Saddle-Leather Desk Blotter grounding the engineering study area on the right half of the desk
  const blotterW = 1.08;
  const blotterD = 0.6;
  const blotterH = 0.008;
  const blotter = new THREE.Mesh(new RoundedBoxGeometry(blotterW, blotterH, blotterD, 1, 0.0025), matLeatherBlotter);
  blotter.position.set(0.02, blotterH * 0.5, 0);
  blotter.receiveShadow = true;
  blotter.castShadow = true;
  journalGroup.add(blotter);

  // Subtle brass desk blotter corner accents
  const clipGeo = new RoundedBoxGeometry(0.046, 0.004, 0.046, 1, 0.001);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const clip = new THREE.Mesh(clipGeo, matAgedBrass);
      clip.position.set(0.02 + sx * (blotterW * 0.5 - 0.026), blotterH + 0.0012, sz * (blotterD * 0.5 - 0.026));
      journalGroup.add(clip);
    }
  }

  batchFixedMeshes(journalGroup);
  clipGeo.dispose();

  // Leather-Bound Field Journal — STARTS CLOSED (showing gold-foil leather front cover) and swings 180° OPEN!
  const bookRoot = new THREE.Group();
  bookRoot.position.set(-0.14, blotterH, 0.01);
  bookRoot.rotation.y = -0.05;
  journalGroup.add(bookRoot);

  const pageW = 0.27;
  const pageH = 0.35;
  const readingDistance = 0.56;
  const readingAngle = 0.72;
  const coverH = 0.01;
  const stackH = 0.02;

  // Natural open-book page arch profile (u clamped to [0,1] to guarantee zero Math.pow NaNs!)
  const bookArchY = (uRaw) => {
    const u = Math.max(0, Math.min(1, uRaw));
    return coverH + 0.004 + 0.018 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.88) + 0.011 * (1 - Math.exp(-u * 5.2));
  };

  // Cream layered paper edge block material
  const paperEdgeMat = new THREE.MeshStandardMaterial({
    color: '#d8cbb0',
    roughness: 0.92,
    metalness: 0.0,
  });

  // Generate high-res archival left & right spread textures + embossed gold-foil front cover
  const journalSpreads = new Array(PORTFOLIO_DATA.projects.length);
  function spread(index) {
    // On touch devices every entry shares the same pair of paper textures.
    if (touchDevice) index = 0;
    if (!createSpreadFn) {
      loadSpreads().then(() => {
        if (!journalOpenGoal) return;
        const pages = spread(currentJournalIdx);
        leftPageMat.map = pages.leftTex;
        rightPageMat.map = pages.rightTex;
        leftPageMat.needsUpdate = true;
        rightPageMat.needsUpdate = true;
      });
      return { leftTex: frontCoverTex, rightTex: frontCoverTex };
    }
    return journalSpreads[index] ??= createSpreadFn(
      PORTFOLIO_DATA.projects[index], index, journalSpreads.length, maxAnisotropy, touchDevice
    );
  }
  const frontCoverTex = createJournalFrontCoverTexture(maxAnisotropy, queuePaint);
  const matFrontCoverArt = new THREE.MeshStandardMaterial({
    map: frontCoverTex,
    normalMap: matLeatherCover.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    aoMap: matLeatherCover.aoMap,
    roughnessMap: matLeatherCover.roughnessMap,
    roughness: 0.78,
    metalness: 0.14,
  });

  let currentJournalIdx = 0;
  let journalOpenGoal = 0; // Starts CLOSED (0 = closed, 1 = open flat)
  let journalOpenCurr = 0;

  // RIGHT (Stationary Bottom) Leather Board + Brass Corner Protectors + Spine Bridge
  const boardGeo = new RoundedBoxGeometry(pageW + 0.026, coverH, pageH + 0.026, 1, 0.003);
  const guardGeo = new RoundedBoxGeometry(0.024, coverH + 0.003, 0.024, 1, 0.001);
  const rightBoard = new THREE.Mesh(boardGeo, matLeatherCover);
  rightBoard.position.set(pageW * 0.5 + 0.015, coverH * 0.5, 0);
  rightBoard.castShadow = true;
  rightBoard.receiveShadow = true;
  bookRoot.add(rightBoard);

  for (const sz of [-1, 1]) {
    const guard = new THREE.Mesh(guardGeo, matAgedBrass);
    guard.position.set(pageW + 0.018, coverH * 0.5 + 0.0005, sz * (pageH * 0.5 + 0.003));
    bookRoot.add(guard);
  }

  const spineBridge = new THREE.Mesh(
    new RoundedBoxGeometry(0.048, coverH * 1.4, pageH + 0.028, 2, 0.006),
    matLeatherCover
  );
  spineBridge.position.set(0, coverH + stackH * 0.45, 0);
  spineBridge.castShadow = true;
  spineBridge.receiveShadow = true;
  bookRoot.add(spineBridge);

  function buildCurvedPageGeo(side /* -1 left, +1 right */) {
    const segX = 16;
    const segZ = 6;
    const geo = new THREE.PlaneGeometry(pageW, pageH, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const rawX = pos.getX(i);
      const z = pos.getZ(i);
      const uNorm = Math.max(0, Math.min(1, (rawX + pageW * 0.5) / pageW));
      const distFromSpine = Math.max(0, Math.min(1, side > 0 ? uNorm : 1 - uNorm));
      const x = side > 0 ? distFromSpine * pageW : -distFromSpine * pageW;
      const y = bookArchY(distFromSpine);
      pos.setXYZ(i, x, y, z);
      uv.setXY(i, uNorm, 1 - (z + pageH * 0.5) / pageH);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  function buildCurvedPaperBlock(side) {
    const geo = new THREE.BoxGeometry(pageW - 0.003, stackH, pageH - 0.002, 14, 1, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const uNorm = Math.max(0, Math.min(1, (lx + (pageW - 0.003) * 0.5) / (pageW - 0.003)));
      const distFromSpine = side > 0 ? uNorm : 1 - uNorm;
      const x = side > 0 ? distFromSpine * (pageW - 0.003) + 0.0015 : -(distFromSpine * (pageW - 0.003) + 0.0015);
      const topY = bookArchY(distFromSpine) - 0.0018;
      const botY = coverH + 0.0005;
      const tY = (ly + stackH * 0.5) / stackH;
      const y = botY + tY * Math.max(0.002, topY - botY);
      pos.setXYZ(i, x, y, lz);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, paperEdgeMat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // Right stacked paper block & right active page
  const rightPaperBlock = buildCurvedPaperBlock(1);
  bookRoot.add(rightPaperBlock);

  const rightPageMat = new THREE.MeshStandardMaterial({
    map: frontCoverTex,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const rightPageMesh = new THREE.Mesh(buildCurvedPageGeo(1), rightPageMat);
  rightPageMesh.receiveShadow = true;
  rightPageMesh.castShadow = true;
  bookRoot.add(rightPageMesh);

  // LEFT HINGED COVER & LEFT PAGE HALF (rotates -PI closed -> 0 open flat!)
  const openHingeY = coverH + stackH * 0.72;
  const bookOpenPivot = new THREE.Group();
  bookOpenPivot.position.set(0, openHingeY, 0);
  bookOpenPivot.rotation.z = -Math.PI; // Start CLOSED!
  bookRoot.add(bookOpenPivot);

  // Left leather cover board (when closed at -PI, sits cleanly ON TOP of the right page block!)
  const leftBoard = new THREE.Mesh(boardGeo, matLeatherCover);
  leftBoard.position.set(-(pageW * 0.5 + 0.015), -openHingeY + coverH * 0.5, 0);
  leftBoard.castShadow = true;
  leftBoard.receiveShadow = true;
  bookOpenPivot.add(leftBoard);

  // Embossed gold-foil leather front cover artwork on the underside of leftBoard (faces UP when book is CLOSED!)
  const frontCoverPlate = new THREE.Mesh(new THREE.PlaneGeometry(pageW + 0.018, pageH + 0.018), matFrontCoverArt);
  // Rotate so normal faces -Y in open state -> faces +Y UPWARD when closed (rotation.z = -PI), right-side-up for viewer!
  frontCoverPlate.rotation.x = Math.PI / 2;
  frontCoverPlate.rotation.z = Math.PI;
  frontCoverPlate.position.set(-(pageW * 0.5 + 0.015), -openHingeY - 0.0006, 0);
  frontCoverPlate.receiveShadow = true;
  bookOpenPivot.add(frontCoverPlate);

  for (const sz of [-1, 1]) {
    const guard = new THREE.Mesh(guardGeo, matAgedBrass);
    guard.position.set(-(pageW + 0.018), -openHingeY + coverH * 0.5 + 0.0005, sz * (pageH * 0.5 + 0.003));
    bookOpenPivot.add(guard);
  }

  // Left page stack + left active page nested cleanly inside bookOpenPivot (tucks flat when closed!)
  const leftPagesHost = new THREE.Group();
  leftPagesHost.position.set(0, -openHingeY, 0);
  leftPagesHost.visible = false;
  bookOpenPivot.add(leftPagesHost);

  const leftPaperBlock = buildCurvedPaperBlock(-1);
  leftPagesHost.add(leftPaperBlock);

  const leftPageMat = new THREE.MeshStandardMaterial({
    map: frontCoverTex,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const leftPageMesh = new THREE.Mesh(buildCurvedPageGeo(-1), leftPageMat);
  leftPageMesh.receiveShadow = true;
  leftPageMesh.castShadow = true;
  leftPagesHost.add(leftPageMesh);

  // Crimson silk ribbon bookmark emerging from the center spine and peeking out the front edge (visible both closed & open!)
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.015, coverH + 0.004, -pageH * 0.42),
    new THREE.Vector3(0.022, coverH + 0.006, 0.04),
    new THREE.Vector3(0.032, coverH + 0.007, pageH * 0.5 + 0.008),
    new THREE.Vector3(0.044, coverH * 0.4, pageH * 0.5 + 0.038),
    new THREE.Vector3(0.058, 0.0025, pageH * 0.5 + 0.076),
  ]);
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: '#7c1c20',
    roughness: 0.58,
    metalness: 0.06,
  });
  const ribbonTube = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 28, 0.0045, 6, false), ribbonMat);
  ribbonTube.scale.y = 0.25;
  ribbonTube.castShadow = true;
  ribbonTube.receiveShadow = true;
  bookRoot.add(ribbonTube);

  // REAL 3D CURLING TURNING PAGE SHEET (animates dynamically 0° -> 180° across the center spine!)
  const turnSegX = 18;
  const turnSegZ = 8;
  const turnClearance = 0.0024;
  const turnHalfThick = 0.00035;
  const turnFrontGeo = new THREE.PlaneGeometry(pageW, pageH, turnSegX, turnSegZ);
  const turnBackGeo = new THREE.PlaneGeometry(pageW, pageH, turnSegX, turnSegZ);
  for (let i = 0, idx = turnBackGeo.index; i < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  const turnFrontMat = new THREE.MeshStandardMaterial({
    map: frontCoverTex,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12,
    side: THREE.FrontSide,
  });
  const turnBackMat = new THREE.MeshStandardMaterial({
    map: frontCoverTex,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12,
    side: THREE.FrontSide,
  });
  const turnFrontMesh = new THREE.Mesh(turnFrontGeo, turnFrontMat);
  const turnBackMesh = new THREE.Mesh(turnBackGeo, turnBackMat);
  turnFrontMesh.castShadow = false;
  turnBackMesh.castShadow = false;
  turnFrontMesh.receiveShadow = true;
  turnBackMesh.receiveShadow = true;
  turnFrontMesh.frustumCulled = false;
  turnBackMesh.frustumCulled = false;
  turnFrontMesh.renderOrder = 2;
  turnBackMesh.renderOrder = 2;
  turnFrontMesh.visible = false;
  turnBackMesh.visible = false;
  bookRoot.add(turnFrontMesh, turnBackMesh);

  let journalFlipAnim = null;
  const openPosition = new THREE.Vector3(0, blotterH + 0.24, 0.04);
  const openScale = new THREE.Vector3(1, 1, 1);

  // Frame the right leaf in the space below the site navigation. The camera
  // looks straight at the tilted paper, so a screen offset follows its Z axis.
  function fitJournalPage(width, height, offset, fov) {
    const depth = readingDistance - bookArchY(0.5) * 0.6;
    const perPixel = 2 * depth * Math.tan(THREE.MathUtils.degToRad(fov / 2)) / innerHeight;
    openScale.set(width * perPixel / pageW, 0.6, height * perPixel / pageH);
    openPosition.set(
      -width * perPixel / 2,
      blotterH + 0.24 - Math.sin(readingAngle) * offset * perPixel,
      0.04 + Math.cos(readingAngle) * offset * perPixel
    );
  }

  // Project the writing plane with the same camera and book transform as the
  // paper. The outer vertices of the curling sheet also define the reveal edge.
  const journalProjection = new THREE.Matrix4();
  const journalEye = new THREE.Vector3();
  const edgeHeight = bookArchY(1) + turnClearance + turnHalfThick;
  const journalFrame = {
    origin: new THREE.Vector4(), across: new THREE.Vector4(), down: new THREE.Vector4(),
    topEdge: new THREE.Vector3(), bottomEdge: new THREE.Vector3(),
    open: 0, direction: 0,
  };
  // Intersect a ray through a curled corner with the resting sheet. Using
  // page coordinates keeps the two layers aligned even during a camera move.
  function projectCorner(point, index) {
    point.fromBufferAttribute(turnFrontGeo.attributes.position, index);
    const scale = (journalEye.y - edgeHeight) / (journalEye.y - point.y);
    point.sub(journalEye).multiplyScalar(scale).add(journalEye);
    point.set(point.x / pageW, point.z / pageH + 0.5, 0);
  }

  function projectJournal(camera) {
    const frame = journalFrame;
    frame.open = journalOpenCurr;
    frame.direction = journalFlipAnim?.dir ?? 0;
    bookRoot.updateWorldMatrix(true, false);
    journalProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(bookRoot.matrixWorld);

    // Keep the homogeneous coordinates so the browser can apply perspective.
    frame.origin.set(0, bookArchY(0.5), -pageH / 2, 1).applyMatrix4(journalProjection);
    frame.across.set(pageW, 0, 0, 0).applyMatrix4(journalProjection);
    frame.down.set(0, 0, pageH, 0).applyMatrix4(journalProjection);
    if (journalFlipAnim) {
      bookRoot.worldToLocal(journalEye.copy(camera.position));
      projectCorner(frame.topEdge, turnSegX);
      projectCorner(frame.bottomEdge, turnFrontGeo.attributes.position.count - 1);
    }
    return frame;
  }

  function deformTurningPage(sweepRaw /* 0 = flat on right, 1 = flat on left */) {
    const sweep = Math.max(0, Math.min(1, sweepRaw));
    const fPos = turnFrontGeo.attributes.position;
    const fUv = turnFrontGeo.attributes.uv;
    const bPos = turnBackGeo.attributes.position;
    const bUv = turnBackGeo.attributes.uv;
    const sinSweep = Math.max(0, Math.sin(sweep * Math.PI));
    const baseTheta = sweep * Math.PI;
    const dirSign = journalFlipAnim?.dir >= 0 ? 1 : -1;

    let idx = 0;
    for (let iz = 0; iz <= turnSegZ; iz++) {
      const vz = iz / turnSegZ; // 0 = top edge (-pageH/2), 1 = bottom edge (+pageH/2)
      const z = (vz - 0.5) * pageH;
      for (let ix = 0; ix <= turnSegX; ix++) {
        const u = ix / turnSegX; // 0 = spine, 1 = outer edge
        // Gentle, natural paper curl lag + subtle bottom-corner thumb lead (guaranteed strictly within [0, PI] — zero kinks!)
        const cornerLead = (vz - 0.35) * 0.14 * sinSweep * u;
        const lag = sinSweep * 0.28 * u * u;
        const theta = Math.max(0, Math.min(Math.PI, baseTheta - (lag - cornerLead) * dirSign));

        const r = u * pageW;
        const x = Math.cos(theta) * r;
        // Strictly >= bookArchY(u) + 0.0024 at EVERY angle in [0, PI] so the turning sheet NEVER clips under either page!
        const archBase = bookArchY(u) + turnClearance;
        const sinT = Math.sin(theta);
        const y = archBase + sinT * (r * 0.84 + 0.015 * Math.sin(u * Math.PI));

        // Offset front & back along the true page normal so there is zero Z-fighting even vertical at 90°!
        const nx = -sinT;
        const ny = Math.cos(theta);
        fPos.setXYZ(idx, x + nx * turnHalfThick, y + ny * turnHalfThick, z);
        fUv.setXY(idx, u, 1 - vz);
        bPos.setXYZ(idx, x - nx * turnHalfThick, y - ny * turnHalfThick, z);
        bUv.setXY(idx, 1 - u, 1 - vz);
        idx++;
      }
    }
    fPos.needsUpdate = true;
    fUv.needsUpdate = true;
    bPos.needsUpdate = true;
    bUv.needsUpdate = true;
    turnFrontGeo.computeVertexNormals();
    turnBackGeo.computeVertexNormals();
    turnFrontGeo.computeBoundingBox();
    turnFrontGeo.computeBoundingSphere();
    turnBackGeo.computeBoundingBox();
    turnBackGeo.computeBoundingSphere();
  }

  function releasePageTextures(discard = false) {
    for (let i = 0; i < journalSpreads.length; i++) {
      const pair = journalSpreads[i];
      if (!pair) continue;
      for (const tex of [pair.leftTex, pair.rightTex]) {
        tex.dispose();
        // Free WebKit's canvas storage immediately after a page is put away.
        // Context recovery still needs its source pixels.
        if (discard) tex.image.width = 0;
      }
      if (discard) journalSpreads[i] = null;
    }
  }

  function setJournalOpen(isOpen) {
    journalOpenGoal = isOpen ? 1 : 0;
    if (isOpen && !journalLinkHit.parent) {
      bookRoot.add(journalLinkHit);
    }
    // The cover hides both pages until the journal starts to open. Reuse its
    // texture for shader warmup and paint the first spread on demand.
    if (isOpen && leftPageMat.map === frontCoverTex) {
      const pages = spread(currentJournalIdx);
      leftPageMat.map = pages.leftTex;
      rightPageMat.map = pages.rightTex;
    }
    if (!isOpen && journalFlipAnim) {
      currentJournalIdx = journalFlipAnim.toIdx;
      leftPageMat.map = spread(currentJournalIdx).leftTex;
      rightPageMat.map = spread(currentJournalIdx).rightTex;
      leftPageMat.needsUpdate = true;
      rightPageMat.needsUpdate = true;
      turnFrontMesh.visible = false;
      turnBackMesh.visible = false;
      journalFlipAnim = null;
    }
  }

  function turnJournalTo(targetIndex, { instant = false } = {}) {
    const count = journalSpreads.length;
    const nextIdx = ((targetIndex % count) + count) % count;
    if (nextIdx === currentJournalIdx && !journalFlipAnim) return false;

    if (instant || journalOpenCurr < 0.7) {
      currentJournalIdx = nextIdx;
      leftPageMat.map = spread(nextIdx).leftTex;
      rightPageMat.map = spread(nextIdx).rightTex;
      leftPageMat.needsUpdate = true;
      rightPageMat.needsUpdate = true;
      turnFrontMesh.visible = false;
      turnBackMesh.visible = false;
      journalFlipAnim = null;
      return true;
    }

    if (journalFlipAnim) {
      currentJournalIdx = journalFlipAnim.toIdx;
      leftPageMat.map = spread(currentJournalIdx).leftTex;
      rightPageMat.map = spread(currentJournalIdx).rightTex;
    }
    if (nextIdx === currentJournalIdx) return false;

    const dir = (nextIdx > currentJournalIdx && !(currentJournalIdx === 0 && nextIdx === count - 1)) ||
      (currentJournalIdx === count - 1 && nextIdx === 0)
      ? 1
      : -1;

    if (dir > 0) {
      turnFrontMat.map = spread(currentJournalIdx).rightTex;
      turnBackMat.map = spread(nextIdx).leftTex;
      rightPageMat.map = spread(nextIdx).rightTex;
    } else {
      turnBackMat.map = spread(currentJournalIdx).leftTex;
      turnFrontMat.map = spread(nextIdx).rightTex;
      leftPageMat.map = spread(nextIdx).leftTex;
    }
    turnFrontMat.needsUpdate = true;
    turnBackMat.needsUpdate = true;
    leftPageMat.needsUpdate = true;
    rightPageMat.needsUpdate = true;

    journalFlipAnim = { fromIdx: currentJournalIdx, toIdx: nextIdx, dir, t: 0, dur: touchDevice ? 0.44 : 0.72 };
    deformTurningPage(dir > 0 ? 0 : 1);
    turnFrontMesh.visible = true;
    turnBackMesh.visible = true;
    return true;
  }

  // Hand-turned Ebony & Brass Fountain Pen resting visibly beside the left edge of the open journal
  const penGroup = new THREE.Group();
  penGroup.position.set(-0.4, blotterH + 0.006, 0.06);
  penGroup.rotation.y = -0.18;
  const ebonyMat = new THREE.MeshStandardMaterial({ color: '#171412', roughness: 0.28, metalness: 0.12 });
  const penBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0044, 0.145, 16), ebonyMat);
  penBarrel.rotation.x = Math.PI / 2;
  penGroup.add(penBarrel);
  const penRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0056, 0.009, 16), matBrass);
  penRing.rotation.x = Math.PI / 2;
  penRing.position.z = 0.022;
  penGroup.add(penRing);
  const penNib = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.024, 12), matBrass);
  penNib.rotation.x = Math.PI / 2;
  penNib.position.z = 0.084;
  penGroup.add(penNib);
  const penClip = new THREE.Mesh(new RoundedBoxGeometry(0.0024, 0.003, 0.052, 1, 0.0006), matBrass);
  penClip.position.set(0, 0.006, -0.036);
  penGroup.add(penClip);
  enableShadows(penGroup, true, true);
  batchFixedMeshes(penGroup);
  journalGroup.add(penGroup);

  // Register interactive targets: closed cover opens Projects; left/right pages flip spreads once open!
  tagInteractive(leftBoard, { id: 'journal-cover', label: 'ENGINEERING LOG · OPEN PROJECTS', actionType: 'station', station: 'projects' });
  tagInteractive(rightBoard, { id: 'journal-cover', label: 'ENGINEERING LOG · OPEN PROJECTS', actionType: 'station', station: 'projects' });
  tagInteractive(spineBridge, { id: 'journal-cover', label: 'ENGINEERING LOG · OPEN PROJECTS', actionType: 'station', station: 'projects' });
  tagInteractive(frontCoverPlate, { id: 'journal-cover', label: 'ENGINEERING LOG · OPEN PROJECTS', actionType: 'station', station: 'projects' });
  tagInteractive(leftPageMesh, { id: 'journal-left', label: 'ENGINEERING JOURNAL · PREV PAGE (←)', actionType: 'journal-prev' });
  // Invisible clickable 3D hitbox right over the inline GitHub / Demo Link on the right page (rows 9..12).
  // Attached to bookRoot lazily on first open so compileAsync skips compiling its invisible MeshBasicMaterial.
  const journalLinkHit = new THREE.Mesh(
    new THREE.PlaneGeometry(pageW * 0.86, pageH * 0.22),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  journalLinkHit.rotation.x = -Math.PI / 2;
  journalLinkHit.position.set(pageW * 0.52, bookArchY(0.52) + 0.0045, pageH * 0.08);
  journalLinkHit.visible = false;

  tagInteractive(journalLinkHit, { id: 'journal-link', label: 'OPEN PROJECT LINK ↗', actionType: 'journal-link' });
  tagInteractive(rightPageMesh, { id: 'journal-right', label: 'ENGINEERING JOURNAL · NEXT PAGE (→)', actionType: 'journal-next' });
  tagInteractive(blotter, { id: 'journal-blotter', label: 'ENGINEERING JOURNAL · PROJECTS', actionType: 'station', station: 'projects' });
  interactiveTargets.push(frontCoverPlate, leftBoard, rightBoard, spineBridge, leftPageMesh, journalLinkHit, rightPageMesh, blotter);

  // =========================================================================
  // 7c. TO THE LEFT OF THE LEATHER DOSSIER: OPEN CEDAR CIGAR BOX & CRYSTAL WHISKY GLASS
  // =========================================================================
  // 1) Open Cedar-Lined Mahogany Cigar Humidor Box (x = -0.45, z = -0.14 — directly left of the leather blotter!)
  const cigarBoxGroup = new THREE.Group();
  cigarBoxGroup.position.set(-0.45, deskSurfaceY, -0.14);
  cigarBoxGroup.rotation.y = 0.24;
  benchGroup.add(cigarBoxGroup);

  const boxW = 0.21;
  const boxH = 0.052;
  const boxD = 0.155;
  const wallT = 0.011;
  const matCedar = new THREE.MeshStandardMaterial({ color: '#b57b4a', roughness: 0.86, metalness: 0.02 });
  const matMaduro = new THREE.MeshStandardMaterial({ color: '#3b2113', roughness: 0.78, metalness: 0.03 });
  const matCigarAshFoot = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.94 });
  const matBandCrimson = new THREE.MeshStandardMaterial({ color: '#7e1a18', roughness: 0.42, metalness: 0.15 });
  const matBandGold = new THREE.MeshStandardMaterial({ color: '#d8ab4c', roughness: 0.28, metalness: 0.84 });

  // Outer lacquered mahogany walls + cedar inner floor & inner lining
  const boxBase = new THREE.Mesh(new RoundedBoxGeometry(boxW, 0.012, boxD, 2, 0.002), matWalnut);
  boxBase.position.y = 0.006;
  cigarBoxGroup.add(boxBase);

  const cedarFloor = new THREE.Mesh(new THREE.BoxGeometry(boxW - wallT * 2, 0.006, boxD - wallT * 2), matCedar);
  cedarFloor.position.y = 0.014;
  cigarBoxGroup.add(cedarFloor);

  // 4 outer mahogany walls with warm Spanish cedar inner liners
  const wallFBGeo = new RoundedBoxGeometry(boxW, boxH, wallT, 1, 0.002);
  const linerFBGeo = new THREE.BoxGeometry(boxW - wallT * 2, boxH - 0.012, 0.003);
  for (const sz of [-1, 1]) {
    const wMesh = new THREE.Mesh(wallFBGeo, matWalnut);
    wMesh.position.set(0, boxH * 0.5, sz * (boxD * 0.5 - wallT * 0.5));
    cigarBoxGroup.add(wMesh);
    const liner = new THREE.Mesh(linerFBGeo, matCedar);
    liner.position.set(0, boxH * 0.5 + 0.002, sz * (boxD * 0.5 - wallT - 0.0015));
    cigarBoxGroup.add(liner);
  }
  const wallLRGeo = new RoundedBoxGeometry(wallT, boxH, boxD - wallT * 2, 1, 0.002);
  const linerLRGeo = new THREE.BoxGeometry(0.003, boxH - 0.012, boxD - wallT * 2);
  for (const sx of [-1, 1]) {
    const wMesh = new THREE.Mesh(wallLRGeo, matWalnut);
    wMesh.position.set(sx * (boxW * 0.5 - wallT * 0.5), boxH * 0.5, 0);
    cigarBoxGroup.add(wMesh);
    const liner = new THREE.Mesh(linerLRGeo, matCedar);
    liner.position.set(sx * (boxW * 0.5 - wallT - 0.0015), boxH * 0.5 + 0.002, 0);
    cigarBoxGroup.add(liner);
  }

  // Brass front clasp & rear quadrant hinges
  const clasp = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.016, 0.006, 1, 0.001), matAgedBrass);
  clasp.position.set(0, boxH * 0.72, boxD * 0.5 + 0.002);
  cigarBoxGroup.add(clasp);

  // Hinged Mahogany Lid (starts propped gracefully open at ~102° showing embossed Reserva Privada label!)
  let cigarLidOpen = true;
  let cigarLidAngleCurr = -1.78;
  const cigarLidPivot = new THREE.Group();
  cigarLidPivot.position.set(0, boxH, -boxD * 0.5 + wallT * 0.4);
  cigarLidPivot.rotation.x = cigarLidAngleCurr;
  cigarBoxGroup.add(cigarLidPivot);

  const lidTop = new THREE.Mesh(new RoundedBoxGeometry(boxW + 0.004, 0.014, boxD + 0.004, 2, 0.003), matWalnut);
  lidTop.position.set(0, 0.007, boxD * 0.5 - wallT * 0.4);
  cigarLidPivot.add(lidTop);

  // Vintage gold & crimson inner-lid lithograph label facing the viewer when open!
  const cigarLabelTex = createCigarBoxLabelTexture(maxAnisotropy, queuePaint);
  const lidLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(boxW - 0.03, boxD - 0.03),
    new THREE.MeshStandardMaterial({ map: cigarLabelTex, roughness: 0.72 })
  );
  lidLabel.rotation.x = Math.PI / 2;
  lidLabel.position.set(0, -0.0005, boxD * 0.5 - wallT * 0.4);
  cigarLidPivot.add(lidLabel);

  const hingeGeo = new RoundedBoxGeometry(0.02, 0.009, 0.012, 1, 0.001);
  for (const hx of [-0.064, 0.064]) {
    const hinge = new THREE.Mesh(hingeGeo, matAgedBrass);
    hinge.position.set(hx, 0.001, 0.002);
    cigarLidPivot.add(hinge);
  }

  // Share geometry across all 8 hand-rolled Maduro cigars inside the cedar humidor
  const cigarLen = 0.124;
  const cigarRad = 0.0092;
  const cigarBarrelGeo = new THREE.CylinderGeometry(cigarRad * 0.96, cigarRad, cigarLen, 14);
  const cigarCapGeo = new THREE.SphereGeometry(cigarRad * 0.96, 12, 10);
  const cigarFootGeo = new THREE.CylinderGeometry(cigarRad * 0.92, cigarRad * 0.92, 0.002, 12);
  const cigarBandGeo = new THREE.CylinderGeometry(cigarRad * 1.03, cigarRad * 1.03, 0.014, 14);
  const cigarTrimGeo = new THREE.CylinderGeometry(cigarRad * 1.045, cigarRad * 1.045, 0.0022, 14);

  function buildMaduroCigar() {
    const cg = new THREE.Group();
    const barrel = new THREE.Mesh(cigarBarrelGeo, matMaduro);
    barrel.rotation.x = Math.PI / 2;
    cg.add(barrel);
    // Rounded triple-cap head at -Z
    const cap = new THREE.Mesh(cigarCapGeo, matMaduro);
    cap.position.z = -cigarLen * 0.5;
    cap.scale.z = 0.85;
    cg.add(cap);
    // Open rolled tobacco foot at +Z
    const foot = new THREE.Mesh(cigarFootGeo, matCigarAshFoot);
    foot.rotation.x = Math.PI / 2;
    foot.position.z = cigarLen * 0.5;
    cg.add(foot);
    // Embossed crimson & gold cigar band
    const band = new THREE.Mesh(cigarBandGeo, matBandCrimson);
    band.rotation.x = Math.PI / 2;
    band.position.z = -cigarLen * 0.24;
    cg.add(band);
    for (const bo of [-0.0072, 0.0072]) {
      const trim = new THREE.Mesh(cigarTrimGeo, matBandGold);
      trim.rotation.x = Math.PI / 2;
      trim.position.z = -cigarLen * 0.24 + bo;
      cg.add(trim);
    }
    return cg;
  }

  // 6 hand-rolled Maduro cigars lined neatly inside the cedar humidor (bottom layer of 4 + 2 resting on top!)
  for (let i = 0; i < 6; i++) {
    const cigar = buildMaduroCigar();
    const xPos = -0.072 + i * 0.0245 + (i % 2) * 0.001;
    cigar.position.set(xPos, 0.027, 0.002 + ((i * 7) % 3 - 1) * 0.002);
    cigar.rotation.y = ((i % 3) - 1) * 0.018;
    cigarBoxGroup.add(cigar);
  }
  // 2 extra cigars stacked casually atop the row inside
  for (let j = 0; j < 2; j++) {
    const topCigar = buildMaduroCigar();
    topCigar.position.set(-0.048 + j * 0.03, 0.043, 0.004);
    topCigar.rotation.y = (j === 0 ? 0.04 : -0.03);
    cigarBoxGroup.add(topCigar);
  }
  enableShadows(cigarBoxGroup, true, true);
  registerInteractive('cigar-box', cigarBoxGroup, 'CEDAR HUMIDOR · TOGGLE LID', 'cigar-box');

  // 2) Heavy Cut-Crystal Rocks Glass of Amber Single-Malt Whisky on Stitched Leather Coaster (x = -0.29, z = +0.16)
  const whiskyGroup = new THREE.Group();
  whiskyGroup.position.set(-0.29, deskSurfaceY, 0.16);
  benchGroup.add(whiskyGroup);

  // Stitched round leather coaster with subtle brass rim
  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.005, 32), matLeatherBlotter);
  coaster.position.y = 0.0025;
  coaster.receiveShadow = true;
  coaster.castShadow = true;
  whiskyGroup.add(coaster);
  const coasterRim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0014, 8, 32), matAgedBrass);
  coasterRim.rotation.x = Math.PI / 2;
  coasterRim.position.y = 0.0045;
  whiskyGroup.add(coasterRim);

  // Heavy faceted cut-crystal rocks tumbler (crystal-clear specular glass that never hides or bends away the whisky/ice inside!)
  const glassBaseY = 0.005;
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#e8f0f6',
    transparent: true,
    opacity: 0.24,
    roughness: 0.04,
    metalness: 0.12,
    depthWrite: false,
    envMapIntensity: 2.2,
  });
  const crystalBaseMat = new THREE.MeshStandardMaterial({
    color: '#d8e4ec',
    transparent: true,
    opacity: 0.44,
    roughness: 0.06,
    metalness: 0.14,
    envMapIntensity: 2.2,
  });

  // Heavy solid crystal bottom puck (classic luxury old-fashioned tumbler weight)
  const glassBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.037, 0.022, 16), crystalBaseMat);
  glassBottom.position.y = glassBaseY + 0.011;
  glassBottom.renderOrder = 3;
  whiskyGroup.add(glassBottom);

  // Faceted 18-sided open crystal tumbler wall + crisp rim highlight
  const glassPts = [
    new THREE.Vector2(0.037, 0.0),
    new THREE.Vector2(0.04, 0.022),
    new THREE.Vector2(0.046, 0.104),
    new THREE.Vector2(0.043, 0.1055),
    new THREE.Vector2(0.0415, 0.104),
    new THREE.Vector2(0.0365, 0.024),
    new THREE.Vector2(0.0, 0.023),
  ];
  const glassWall = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 18), crystalMat);
  glassWall.position.y = glassBaseY;
  glassWall.renderOrder = 4;
  whiskyGroup.add(glassWall);

  const glassRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.0442, 0.0018, 10, 32),
    new THREE.MeshStandardMaterial({
      color: '#f2f7fb',
      transparent: true,
      opacity: 0.52,
      roughness: 0.04,
      metalness: 0.14,
      envMapIntensity: 2.2,
    })
  );
  glassRim.rotation.x = Math.PI / 2;
  glassRim.position.y = glassBaseY + 0.1045;
  glassRim.renderOrder = 5;
  whiskyGroup.add(glassRim);

  // Rich opaque amber single-malt whisky body + glowing golden-amber meniscus surface
  const whiskyLiquidMat = new THREE.MeshStandardMaterial({
    color: '#c95c0c',
    emissive: '#6e2800',
    emissiveIntensity: 0.58,
    roughness: 0.08,
    metalness: 0.08,
    envMapIntensity: 1.8,
  });
  const whiskyLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.0398, 0.036, 0.048, 28), whiskyLiquidMat);
  whiskyLiquid.position.y = glassBaseY + 0.022 + 0.024;
  whiskyLiquid.renderOrder = 1;
  whiskyGroup.add(whiskyLiquid);

  const meniscusMat = new THREE.MeshStandardMaterial({
    color: '#e8821a',
    emissive: '#873502',
    emissiveIntensity: 0.52,
    roughness: 0.04,
    metalness: 0.1,
    envMapIntensity: 2.1,
  });
  const whiskySurface = new THREE.Mesh(new THREE.CircleGeometry(0.04, 28), meniscusMat);
  whiskySurface.rotation.x = -Math.PI / 2;
  whiskySurface.position.y = glassBaseY + 0.0705;
  whiskySurface.renderOrder = 1;
  whiskyGroup.add(whiskySurface);

  // Two hand-cut frosted crystal ice cubes floating visibly in the amber whisky
  const iceMat = new THREE.MeshStandardMaterial({
    color: '#e4f0f8',
    emissive: '#6b3b14',
    emissiveIntensity: 0.24,
    roughness: 0.14,
    metalness: 0.08,
    envMapIntensity: 1.9,
  });
  const whiskyIceGroup = new THREE.Group();
  whiskyIceGroup.position.y = glassBaseY + 0.068;
  whiskyGroup.add(whiskyIceGroup);

  const ice1 = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.024, 0.026, 2, 0.005), iceMat);
  ice1.position.set(-0.009, 0.004, 0.006);
  ice1.rotation.set(0.26, 0.55, -0.2);
  ice1.renderOrder = 2;
  whiskyIceGroup.add(ice1);

  const ice2 = new THREE.Mesh(new RoundedBoxGeometry(0.023, 0.021, 0.023, 2, 0.0045), iceMat);
  ice2.position.set(0.013, 0.002, -0.008);
  ice2.rotation.set(-0.32, 1.15, 0.28);
  ice2.renderOrder = 2;
  whiskyIceGroup.add(ice2);

  let whiskySwirlVel = 0;
  registerInteractive('whisky-glass', whiskyGroup, 'SINGLE-MALT WHISKY · SWIRL ICE', 'whisky-glass');

  await yieldIfBusy();

  // =========================================================================
  // 8. STATION 4 (CONTACT RADIO) & PLAYABLE CRT TV UNDER THE BIG SNOWY WINDOW
  // =========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(2.55, 0, -3.32);
  consoleGroup.rotation.y = -0.1;
  scene.add(consoleGroup);

  const consolePlaceholder = tablePlaceholder('ClassicConsole_01', 1.95, consoleGroup);
  const consoleTopY = consolePlaceholder.height;
  stream.mount('ClassicConsole_01', model => {
    placeNormalizedModel(model, {
      targetWidth: 1.95,
      position: [0, 0, 0],
      parent: consoleGroup,
    });
    consolePlaceholder.remove();
  });

  // Real Poly Haven Vintage Radio Transceiver (right side of console -> 4 CONTACT + LIVE 3D TUNING & MORSE KEY!)
  let radioDialMesh = null;
  let radioDialBaseQuat = null;
  let morseKeyMesh = null;
  let morseKeyBaseQuat = null;
  // Reserve the light before shader compilation. Attaching a new light after
  // streaming the radio would invalidate every lit material in the room.
  const radioFaceLight = new THREE.PointLight('#ffaa42', 0, 0.72, 2);
  scene.add(radioFaceLight);
  let radioTargetMhz = 88.5;
  let radioCurrentMhz = 88.5;
  let radioSignalStrength = 1.0;
  let morseKeyDown = false;
  let morseKeyLerp = 0;

  stream.mount('vintage_radio_transceiver', model => {
    const radRes = placeNormalizedModel(model, {
      targetWidth: 0.56,
      position: [0.46, consoleTopY, 0.02],
      rotationY: -0.22,
      parent: consoleGroup,
    });

    // Grab the real separate rotatable 3D tuning dial wheel & hinged Morse telegraph key arm!
    radRes.model.traverse((obj) => {
      if (obj.name === 'vintage_radio_transceiver_dial') {
        radioDialMesh = obj;
        radioDialBaseQuat = obj.quaternion.clone();
      } else if (obj.name === 'vintage_radio_transceiver_morse_key_arm') {
        morseKeyMesh = obj;
        morseKeyBaseQuat = obj.quaternion.clone();
      }
    });

    // Subtle warm amber dial backlight wash illuminating the transceiver faceplate (NO floating sphere!)
    radioFaceLight.position.set(-0.02, radRes.scaledSize.y * 0.42, radRes.scaledSize.z * 0.42);
    radRes.wrapper.add(radioFaceLight);

    batchFixedMeshes(radRes.model, [radioDialMesh, morseKeyMesh]);
    registerInteractive('radio', radRes.wrapper, 'SHORTWAVE TRANSCEIVER · CONTACT & TUNER', 'station', {
      station: 'links',
    });

    // Make the real 3D Morse telegraph key independently clickable to tap CW beeps!
    if (morseKeyMesh) {
      tagInteractive(morseKeyMesh, {
        id: 'morse-key',
        label: 'MORSE TELEGRAPH KEY · TAP CW',
        actionType: 'morse-tap',
      });
    }

    // Make the real 3D rotating tuning dial wheel independently interactive (drag or scroll to tune!)
    if (radioDialMesh) {
      tagInteractive(radioDialMesh, {
        id: 'radio-dial',
        label: 'TUNING DIAL · DRAG OR SCROLL TO TUNE',
        actionType: 'radio-dial',
      });
    }
  });

  // Taped handwritten Sharpie frequency cheat-sheet sitting right beside the shortwave radio (lifts to left side in 4 Contact!)
  const radioSheetCtrl = buildRadioFrequencySheet({
    queuePaint,
    consoleGroup,
    consoleTopY,
    portfolioData: PORTFOLIO_DATA,
    maxAnisotropy,
    registerInteractive,
  });

  // Real Poly Haven Vintage CRT TV (left side of console -> LIVE YOUTUBE ANIME + REAL SPINNING 3D KNOBS!)
  let crtScreenMat = null;
  let crtScreenAnchor = null;
  let tvChannelKnobPivot = null;
  let tvVolumeKnobPivot = null;
  let tvPowerBtnPivot = null;
  let tvChannelAngleTarget = 0;
  let tvChannelAngleCurr = 0;
  let tvVolumeAngleTarget = -0.75;
  let tvVolumeAngleCurr = -0.75;
  let tvPowerBtnTargetZ = 0;
  let tvPowerBtnCurrZ = 0;
  const crtAnchorModelW = 0.406;
  const crtAnchorModelH = 0.313;

  const loadCrtTv = typeof crtTv === 'function' ? crtTv : () => crtTv;
  stream.mount('Television_01', (model, _, [tv, { splitTelevisionControls, buildCrtScreen }]) => {
    const tvRes = placeNormalizedModel(model, {
      targetHeight: 0.48,
      position: [-0.46, consoleTopY, 0.02],
      rotationY: 0.22,
      parent: consoleGroup,
    });
    ({ tvChannelKnobPivot, tvVolumeKnobPivot, tvPowerBtnPivot } = splitTelevisionControls(tvRes.model, tagInteractive, interactiveTargets));
    if (tvVolumeKnobPivot) tvVolumeKnobPivot.rotation.z = tvVolumeAngleCurr;

    const builtScreen = buildCrtScreen(tv);
    crtScreenMat = builtScreen.crtScreenMat;
    crtScreenAnchor = builtScreen.crtScreenAnchor;
    tvRes.model.add(builtScreen.screenMesh, crtScreenAnchor);

    // Tag ONLY the TV casing mesh (not our separately interactive rotary knobs/power button!)
    tvRes.model.traverse((obj) => {
      if (obj === tvChannelKnobPivot || obj === tvVolumeKnobPivot || obj === tvPowerBtnPivot) return;
      if (obj.parent === tvChannelKnobPivot || obj.parent === tvVolumeKnobPivot || obj.parent === tvPowerBtnPivot) return;
      if (obj.isMesh) {
        obj.userData.interactive = { id: 'cabin-tv', label: 'VINTAGE CRT TV · WATCH ANIME', actionType: 'station', station: 'tv' };
      }
    });
    interactiveTargets.push(tvRes.wrapper);
  }, null, () => Promise.all([loadCrtTv(), loadStreamedProps()]));

  // =========================================================================
  // 9. COZY FIRESIDE CORNER: REAL POLY HAVEN ARMCHAIR, LANTERN, COCONUT WATER, BOOKSHELF
  // =========================================================================
  stream.mount('ArmChair_01', model => {
    placeNormalizedModel(model, {
      targetHeight: 0.96,
      position: [-2.55, 0, -0.15],
      rotationY: 0.85,
      parent: scene,
    });
  });

  // Real Poly Haven Side / Coffee Table holding Oil Lantern
  const sideGroup = new THREE.Group();
  sideGroup.position.set(-1.38, 0, 0.32);
  scene.add(sideGroup);

  const sidePlaceholder = tablePlaceholder('CoffeeTable_01', 0.82, sideGroup, 0.25);
  const sideTopY = sidePlaceholder.height;
  stream.mount('CoffeeTable_01', model => {
    placeNormalizedModel(model, {
      targetWidth: 0.82,
      position: [0, 0, 0],
      rotationY: 0.25,
      parent: sideGroup,
    });
    sidePlaceholder.remove();
  });

  // Real Poly Haven Brass & Glass Lantern (Lantern_01) centered cleanly on the side table
  const lanternGlassMats = [];
  let lanternHalo = null;
  stream.mount('Lantern_01', model => {
    const lanRes = placeNormalizedModel(model, {
      targetHeight: 0.34,
      position: [0, sideTopY, 0],
      rotationY: 0.4,
      parent: sideGroup,
    });
    lanRes.model.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.name === 'Lantern_01_glass') {
        obj.material.emissive = new THREE.Color('#ff9d3b');
        obj.material.emissiveIntensity = 0.48;
        lanternGlassMats.push(obj.material);
      }
    });
    lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffb65c',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lanternHalo.scale.set(0.32, 0.32, 1);
    lanternHalo.position.set(0, 0.14, 0);
    lanRes.wrapper.add(lanternHalo);
    registerInteractive('lantern', lanRes.wrapper, 'BRASS LANTERN · TOGGLE LAMPS (L)', 'lantern');
    syncLightingState();
  });

  // Real Poly Haven Worn Wooden Bookshelf + Curated Interactive Library (CS Classics, Quant & Manga)
  const shelfAnchor = new THREE.Group();
  shelfAnchor.position.set(-3.55, 0, -3.62);
  shelfAnchor.rotation.y = 0.08;
  scene.add(shelfAnchor);
  let bookshelfCtrl = null;
  stream.mount('wooden_bookshelf_worn', (model, encyclopediaModel, { populateCuratedBookshelf }) => {
    const shRes = placeNormalizedModel(model, {
      targetHeight: 2.25,
      position: [0, 0, 0],
      parent: shelfAnchor,
    });
    // Tag the wooden bookshelf frame first so clicking anywhere on it zooms into the bookshelf station
    registerInteractive('cabin-bookshelf', shRes.wrapper, 'CABIN BOOKSHELF · BROWSE LIBRARY', 'station', {
      station: 'bookshelf',
    });
    // Populate exact measured shelf planks with 12 bespoke real-cover interactive books + Poly Haven scanned leather volumes
    bookshelfCtrl = populateCuratedBookshelf({
      shelfModel: shRes.model,
      encyclopediaModel,
      texLoader,
      detail: stream.detail,
      maxAnisotropy,
      tagInteractive,
      interactiveTargets,
    });
    prepareShelf(shRes.model);
  }, 'book_encyclopedia_set_01', () => import('./bookshelf.js'));
  shelfAnchor.updateMatrixWorld(true);

  // Floating Golden Dust Motes in Warm Light
  const dustCount = 68;
  const dustPos = new Float32Array(dustCount * 3);
  const dustPhase = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 7.8;
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 3.1;
    dustPos[i * 3 + 2] = -3.4 + Math.random() * 4.8;
    dustPhase[i] = Math.random() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  scene.add(
    new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: '#ffdfad',
        size: 0.038,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );

  await yieldIfBusy();

  // =========================================================================
  // 10. CINEMATIC LIGHTING RIG
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight('#84b4e2', '#3a2214', 0.42);
  scene.add(hemiLight);

  const hearthLight = new THREE.PointLight('#ff7c32', 7.4, 13.0, 1.5);
  hearthLight.position.set(-1.12, 0.68, -2.92);
  hearthLight.castShadow = true;
  // Each point light allocates six shadow faces.
  const shadowSize = touchDevice ? 256 : 512;
  hearthLight.shadow.mapSize.set(shadowSize, shadowSize);
  hearthLight.shadow.bias = -0.0008;
  hearthLight.shadow.normalBias = 0.025;
  scene.add(hearthLight);

  const mantelFill = new THREE.PointLight('#ffbd75', 1.3, 6.2, 1.7);
  mantelFill.position.set(-1.12, 3.05, -2.35);
  scene.add(mantelFill);

  const lanternLight = new THREE.PointLight('#ffaa4c', 2.9, 8.2, 1.6);
  lanternLight.position.set(-1.38, sideTopY + 0.28, 0.32);
  lanternLight.castShadow = true;
  lanternLight.shadow.mapSize.set(shadowSize, shadowSize);
  lanternLight.shadow.bias = -0.0008;
  lanternLight.shadow.normalBias = 0.02;
  scene.add(lanternLight);

  // Place deskLampLight strictly at the open UNDER-MOUTH of the red lamp shade (just below the real bulb mesh)
  // so light emanates downward from INSIDE the shade and NEVER illuminates the top outer cap of the shade!
  benchGroup.updateMatrixWorld(true);
  const bulbOriginWorld = new THREE.Vector3(-1.08, deskSurfaceY + 0.48, -0.1).applyMatrix4(benchGroup.matrixWorld);
  const deskTargetWorld = new THREE.Vector3(-0.16, deskSurfaceY, 0.1).applyMatrix4(benchGroup.matrixWorld);
  const deskLampLight = new THREE.SpotLight('#ffbf70', 8.4, 5.4, Math.PI * 0.43, 0.62, 1.45);
  deskLampLight.position.copy(bulbOriginWorld);
  deskLampLight.target.position.copy(deskTargetWorld);
  deskLampLight.castShadow = true;
  deskLampLight.shadow.mapSize.set(512, 512);
  deskLampLight.shadow.bias = -0.0006;
  deskLampLight.shadow.normalBias = 0.02;
  scene.add(deskLampLight, deskLampLight.target);

  const boardLight = new THREE.SpotLight('#ffd298', 3.2, 5.4, Math.PI * 0.48, 0.88, 1.45);
  boardLight.position.set(3.65, 2.72, -1.65);
  boardLight.target.position.set(4.72, 1.9, -1.65);
  scene.add(boardLight, boardLight.target);

  // Soft warm museum-gallery spotlight washing the framed digicam photo evenly (no harsh hotspot on top molding)
  const leftPhotoLight = new THREE.SpotLight('#ffd4a0', 3.1, 5.2, Math.PI * 0.46, 0.78, 1.45);
  leftPhotoLight.position.set(-3.88, 2.72, -1.4);
  leftPhotoLight.target.position.set(-4.71, 1.94, -1.4);
  scene.add(leftPhotoLight, leftPhotoLight.target);

  // Warm library reading spotlight gently illuminating the curated CS & Manga spines and held book covers
  const shelfLight = new THREE.SpotLight('#ffd8a8', 3.8, 5.6, Math.PI * 0.48, 0.76, 1.4);
  shelfLight.position.copy(new THREE.Vector3(0.22, 2.55, 2.15).applyMatrix4(shelfAnchor.matrixWorld));
  shelfLight.target.position.copy(new THREE.Vector3(0.0, 1.62, 0.15).applyMatrix4(shelfAnchor.matrixWorld));
  scene.add(shelfLight, shelfLight.target);

  // Cool Blue-Hour Snowlight spilling through the BIG Panoramic Window
  const moonLight = new THREE.DirectionalLight('#7eb2e8', 1.35);
  moonLight.position.set(3.2, 4.1, -7.8);
  moonLight.target.position.set(1.2, 0.35, -0.5);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2 * shadowSize, 2 * shadowSize);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 16;
  moonLight.shadow.camera.left = -4.8;
  moonLight.shadow.camera.right = 4.8;
  moonLight.shadow.camera.top = 4.8;
  moonLight.shadow.camera.bottom = -4.8;
  moonLight.shadow.bias = -0.0006;
  moonLight.shadow.normalBias = 0.025;
  scene.add(moonLight, moonLight.target);

  // Subtle CRT Glow Light spilling onto console
  const tvGlowLight = new THREE.PointLight('#6ce6d4', 0.65, 2.2, 1.8);
  tvGlowLight.position.set(2.08, consoleTopY + 0.34, -2.95);
  scene.add(tvGlowLight);

  // Soft warm diffuse overhead reading fill (positioned high & matte so zero specular glare hits the paper!)
  const journalReadLight = new THREE.PointLight('#ffe6c2', 0, 2.8, 1.4);
  journalReadLight.position.copy(
    new THREE.Vector3(0.42, deskSurfaceY + 1.04, 0.22).applyMatrix4(benchGroup.matrixWorld)
  );

  // Soft warm matte reading fill for inspecting flipped work experience papers up close
  const workReadLight = new THREE.PointLight('#ffe8c8', 0, 2.8, 1.35);
  workReadLight.position.set(1.96, 2.52, -1.65);

  // Soft warm front-top fill light when picking up the cassette player (even diffuse fill with zero beaming hotspot!)
  const cassetteReadLight = new THREE.PointLight('#ffe4be', 0, 2.8, 1.4);
  cassetteReadLight.position.copy(
    new THREE.Vector3(-0.84, deskSurfaceY + 0.56, 1.32).applyMatrix4(benchGroup.matrixWorld)
  );

  // Soft warm matte reading fill for inspecting the picked-up About postcard (Front Photo & Back Bio)
  const aboutReadLight = new THREE.PointLight('#ffe8c6', 0, 2.4, 1.35);
  aboutReadLight.position.set(-1.12, 2.38, -0.78);

  // Subtle warm fill for the shortwave radio & Sharpie frequency sheet when tuning in 4 Contact
  consoleGroup.updateMatrixWorld(true);
  const radioReadLight = new THREE.PointLight('#ffdfb8', 0, 2.2, 1.45);
  radioReadLight.position.copy(
    new THREE.Vector3(0.24, consoleTopY + 0.65, 0.56).applyMatrix4(consoleGroup.matrixWorld)
  );
  // Stations are mutually exclusive. Two live fills cover both sides of a
  // transition without running five extra point lights for every pixel.
  const fills = [journalReadLight, workReadLight, cassetteReadLight, aboutReadLight, radioReadLight];
  const liveFills = [new THREE.PointLight(0xffffff, 0), new THREE.PointLight(0xffffff, 0)];
  scene.add(...liveFills);

  function updateReadingLights() {
    fills.sort((a, b) => b.intensity - a.intensity);
    for (let i = 0; i < liveFills.length; i++) {
      const src = fills[i];
      const dest = liveFills[i];
      dest.intensity = src.intensity;
      if (src.intensity === 0) continue;
      dest.position.copy(src.position);
      dest.color.copy(src.color);
      dest.distance = src.distance;
      dest.decay = src.decay;
    }
  }

  let radioFocusGoal = 0;
  let radioFocusCurr = 0;

  // =========================================================================
  // 11. CURATED CAMERA PRESETS (INCLUDING CRT TV & CASSETTE DECK!)
  // =========================================================================
  const cameraPresets = {
    overview: {
      pos: new THREE.Vector3(-0.35, 2.15, 4.28),
      target: new THREE.Vector3(0.32, 1.38, -2.05),
    },
    about: {
      // Centered straight-on view of the cozy stone fireplace & mantel while holding the About postcard (no sidebar!)
      pos: new THREE.Vector3(-1.12, 1.96, -0.78),
      target: new THREE.Vector3(-1.12, 1.86, -3.54),
    },
    work: {
      // Centered full-screen dead-on view of the right-wall detective corkboard (no sidebar!)
      pos: new THREE.Vector3(1.88, 1.98, -1.65),
      target: new THREE.Vector3(4.72, 1.96, -1.65),
    },
    projects: {
      // Full-screen dead-center reading view aimed perpendicularly at the picked-up, tilted open journal (no sidebar!)
      pos: new THREE.Vector3(
        0.42,
        deskSurfaceY + blotterH + 0.24 + readingDistance * Math.cos(readingAngle),
        0.06 + readingDistance * Math.sin(readingAngle)
      ).applyMatrix4(benchGroup.matrixWorld),
      target: new THREE.Vector3(0.42, deskSurfaceY + blotterH + 0.24, 0.06).applyMatrix4(benchGroup.matrixWorld),
    },
    links: {
      // Centered full-screen view framing the Sharpie frequency sheet on the left & the Poly Haven shortwave transceiver on the right, cleanly above #radio-hud!
      pos: new THREE.Vector3(0.28, consoleTopY + 0.44, 1.06).applyMatrix4(consoleGroup.matrixWorld),
      target: new THREE.Vector3(0.32, consoleTopY + 0.04, 0.08).applyMatrix4(consoleGroup.matrixWorld),
    },
    tv: {
      // Centered straight-on close-up of the vintage CRT TV & physical dials (no sidebar!)
      pos: new THREE.Vector3(2.22, consoleTopY + 0.27, -2.30),
      target: new THREE.Vector3(2.09, consoleTopY + 0.25, -3.34),
    },
    cassette: {
      // Dead-center close-up of the picked-up cassette player (pulled close, clear of top nav & lamp glare) with the tape stack visible on the left!
      pos: new THREE.Vector3(-0.84, deskSurfaceY + 0.39, 1.11).applyMatrix4(benchGroup.matrixWorld),
      target: new THREE.Vector3(-0.84, deskSurfaceY + 0.235, 0.56).applyMatrix4(benchGroup.matrixWorld),
    },
    cassettePortrait: {
      pos: new THREE.Vector3(-1.05, deskSurfaceY + 0.55, 1.11).applyMatrix4(benchGroup.matrixWorld),
      target: new THREE.Vector3(-1.05, deskSurfaceY + 0.35, 0.56).applyMatrix4(benchGroup.matrixWorld),
    },
    cassetteLandscape: {
      pos: new THREE.Vector3(-0.91, deskSurfaceY + 0.44, 1.11).applyMatrix4(benchGroup.matrixWorld),
      target: new THREE.Vector3(-0.91, deskSurfaceY + 0.265, 0.56).applyMatrix4(benchGroup.matrixWorld),
    },
    window: {
      pos: new THREE.Vector3(2.45, 2.26, -2.18),
      target: new THREE.Vector3(2.45, 2.22, -5.65),
    },
    photo: {
      // Unobstructed straight-on gallery close-up of the framed digicam photo & brass picture lamp (clear of top nav)
      pos: new THREE.Vector3(-2.18, 2.08, -1.4),
      target: new THREE.Vector3(-4.71, 2.12, -1.4),
    },
    bookshelfPortrait: {
      pos: new THREE.Vector3(-0.36, 1.76, 1.63).applyMatrix4(shelfAnchor.matrixWorld),
      target: new THREE.Vector3(-0.36, 1.76, 0.08).applyMatrix4(shelfAnchor.matrixWorld),
    },
    radioPortrait: {
      pos: new THREE.Vector3(0.42, consoleTopY + 0.44, 1.06).applyMatrix4(consoleGroup.matrixWorld),
      target: new THREE.Vector3(0.46, consoleTopY + 0.105, 0.08).applyMatrix4(consoleGroup.matrixWorld),
    },
    bookshelf: {
      // Centered full-screen eye-level library close-up framing all curated shelves (no sidebar!)
      pos: new THREE.Vector3(0.0, 1.62, 1.94).applyMatrix4(shelfAnchor.matrixWorld),
      target: new THREE.Vector3(0.0, 1.58, 0.08).applyMatrix4(shelfAnchor.matrixWorld),
    },
    clock: {
      // Straight-on intimate close-up of the working Poly Haven mantel clock so you can read the live hands directly
      pos: new THREE.Vector3(-1.96, 2.08, -2.49),
      target: new THREE.Vector3(-2.06, 2.06, -3.1),
    },
  };

  // =========================================================================
  // 12. STATE CONTROLLERS & PER-FRAME ANIMATION
  // =========================================================================
  let lanternOn = true;
  let deskLampOn = true;
  let blizzardMode = false;
  let blizzardLerp = 0;
  let visitorProgress = 0; // 0 = hidden, >0 animates across pines
  let nextRandomVisitor = 28;
  let hoveredId = null;
  let selectedDeviceIndex = -1;
  let selectedMapNodeId = null;
  let stokeEnergy = 0;
  let stokeTarget = 0;
  const tossedLogs = [];

  function syncLightingState() {
    lanternLight.intensity = lanternOn ? 2.9 : 0;
    deskLampLight.intensity = deskLampOn ? 8.2 : 0;
    boardLight.intensity = lanternOn || deskLampOn ? 3.2 : 1.0;
    leftPhotoLight.intensity = lanternOn || deskLampOn ? 3.1 : 1.0;
    shelfLight.intensity = lanternOn || deskLampOn ? 3.8 : 1.35;
    if (lanternHalo) lanternHalo.visible = lanternOn;
    for (const m of lanternGlassMats) m.emissiveIntensity = lanternOn ? 0.48 : 0.02;
    for (const m of deskLampBulbMats) m.emissiveIntensity = deskLampOn ? 1.8 : 0.02;
    const activeCount = (lanternOn ? 1 : 0) + (deskLampOn ? 1 : 0);
    hemiLight.intensity = activeCount === 2 ? 0.42 : activeCount === 1 ? 0.33 : 0.24;

    // Update dynamic hover tooltips so they reflect live ON/OFF state like Felix's lamp
    for (const root of interactiveTargets) {
      if (root.userData?.interactive?.id === 'desk-lamp') {
        const lbl = deskLampOn ? 'DESK LAMP · SWITCH OFF' : 'DESK LAMP · SWITCH ON';
        tagInteractive(root, { ...root.userData.interactive, label: lbl });
      } else if (root.userData?.interactive?.id === 'lantern') {
        const lbl = lanternOn ? 'BRASS LANTERN · SWITCH OFF' : 'BRASS LANTERN · SWITCH ON';
        tagInteractive(root, { ...root.userData.interactive, label: lbl });
      }
    }
  }

  function setDeskLampOn(val) {
    deskLampOn = Boolean(val);
    syncLightingState();
    return deskLampOn;
  }

  function setLanternOn(val) {
    lanternOn = Boolean(val);
    syncLightingState();
    return lanternOn;
  }

  function setLampsOn(val) {
    lanternOn = Boolean(val);
    deskLampOn = Boolean(val);
    syncLightingState();
    return lanternOn && deskLampOn;
  }

  function setBlizzard(val) {
    blizzardMode = Boolean(val);
    if (blizzardMode && visitorProgress <= 0) {
      visitorProgress = 0.01; // Subtle night visitor peeks out during blizzard!
    }
    return blizzardMode;
  }

  function triggerVisitor() {
    if (visitorProgress <= 0) visitorProgress = 0.01;
  }

  function triggerStokeFire({ onImpact = () => {}, onFlare = () => {} } = {}) {
    if (!firewood) {
      stokeTarget = 1.25;
      for (let i = 0; i < 34; i++) resetEmber(i, true);
      onFlare();
      return;
    }

    // Spawn a real Poly Haven firewood log lifting off the top of the wicker basket & tossing into the grate!
    const clone = firewood.clone();
    const logMats = [];
    clone.traverse((o) => {
      if (o.isMesh && o.material) {
        const m = o.material.clone();
        m.emissive = new THREE.Color('#ff3d08');
        m.emissiveIntensity = 0.0;
        o.material = m;
        logMats.push(m);
      }
    });

    const startPos = new THREE.Vector3(-1.74, 0.28, 0.62);
    const endPos = new THREE.Vector3(
      (Math.random() - 0.5) * 0.16,
      0.43 + Math.random() * 0.04,
      -0.02 + (Math.random() - 0.5) * 0.06
    );
    // Curved 3D toss trajectory that swings cleanly IN FRONT of the left stone pillar (z = +0.96 >> +0.44)
    // and enters dead-center through the open firebox mouth (never clipping the masonry!)
    const tossCurve = new THREE.CatmullRomCurve3([
      startPos,
      new THREE.Vector3(-0.92, 0.86, 0.98),
      new THREE.Vector3(-0.14, 0.76, 0.58),
      endPos,
    ]);

    const res = placeNormalizedModel(clone, {
      targetWidth: 0.52,
      position: [startPos.x, startPos.y, startPos.z],
      rotationY: 0.2,
      parent: hearthGroup,
    });

    // Briefly dip the top basket log as if we just picked it up, then replenish smoothly
    const topBasketLog = basketLogs[basketLogs.length - 1];
    if (topBasketLog) {
      topBasketLog.visible = false;
      setTimeout(() => {
        topBasketLog.visible = true;
      }, 650);
    }

    tossedLogs.push({
      wrapper: res.wrapper,
      mats: logMats,
      curve: tossCurve,
      endPos,
      startRot: new THREE.Euler(0, 0.2, -0.09),
      endRot: new THREE.Euler(
        (Math.random() - 0.5) * 0.14,
        (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 0.16
      ),
      elapsed: 0,
      flightDur: 0.66,
      flareDelay: 1.04, // Impact at 0.66s -> brief 0.38s catch pause -> flame flares up!
      burnEnd: 7.5,
      impacted: false,
      flared: false,
      onImpact,
      onFlare,
    });
  }

  function setHoveredId(id) {
    hoveredId = id;
  }

  function setSelectedDevice(idx) {
    selectedDeviceIndex = idx;
  }

  function setSelectedMapNode(nodeId) {
    selectedMapNodeId = nodeId;
  }

  function setRadioFrequency(mhz, signalStrength = 1.0) {
    radioTargetMhz = Math.max(86, Math.min(110, mhz));
    radioSignalStrength = Math.max(0, Math.min(1, signalStrength));
  }

  function setMorseKeyPressed(isDown) {
    morseKeyDown = Boolean(isDown);
  }

  const tmpRotation = new THREE.Quaternion();
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const X_AXIS = new THREE.Vector3(1, 0, 0);

  function update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.05);
    if (crtScreenMat) crtScreenMat.uniforms.uTime.value = elapsed;

    // Smooth delayed stoke flare-up rise & warm natural decay
    if (stokeTarget > 0) {
      stokeEnergy += (stokeTarget - stokeEnergy) * Math.min(1, safeDt * 4.5);
      stokeTarget = Math.max(0, stokeTarget - safeDt * 0.42);
    } else if (stokeEnergy > 0) {
      stokeEnergy = Math.max(0, stokeEnergy - safeDt * 0.32);
    }

    // Animate tossed Poly Haven firewood logs flying from basket -> landing -> catching fire -> burning down
    for (let i = tossedLogs.length - 1; i >= 0; i--) {
      const tl = tossedLogs[i];
      tl.elapsed += safeDt;

      if (tl.elapsed < tl.flightDur) {
        const u = tl.elapsed / tl.flightDur;
        // Follow 3D spline cleanly in front of left stone pier & straight into open firebox mouth
        tl.curve.getPoint(u, tl.wrapper.position);
        // Natural tumbling wood spin in mid-air, leveling cleanly as it enters the firebox
        const airSpin = Math.sin(u * Math.PI);
        tl.wrapper.rotation.x = tl.startRot.x + (tl.endRot.x - tl.startRot.x) * u + airSpin * 0.85;
        tl.wrapper.rotation.y = tl.startRot.y + (tl.endRot.y - tl.startRot.y) * u + airSpin * 1.1;
        tl.wrapper.rotation.z = tl.startRot.z + (tl.endRot.z - tl.startRot.z) * u + airSpin * 0.45;
      } else {
        if (!tl.impacted) {
          tl.impacted = true;
          tl.wrapper.position.copy(tl.endPos);
          tl.wrapper.rotation.copy(tl.endRot);
          // Splash sparks on landing
          for (let e = 0; e < 18; e++) resetEmber(e, true);
          tl.onImpact();
        }
        // Subtle landing settle bounce
        const sinceImpact = tl.elapsed - tl.flightDur;
        if (sinceImpact < 0.16) {
          tl.wrapper.position.y = tl.endPos.y + Math.sin((sinceImpact / 0.16) * Math.PI) * 0.025;
        } else {
          tl.wrapper.position.y = tl.endPos.y;
        }

        // After brief realistic catch pause, flare up the fire!
        if (!tl.flared && tl.elapsed >= tl.flareDelay) {
          tl.flared = true;
          stokeTarget = Math.min(1.55, stokeTarget + 1.25);
          for (let e = 0; e < 42; e++) resetEmber(e, true);
          tl.onFlare();
        }

        // Fresh log gradually chars & glows hot orange underneath as it burns into the coals
        const charFactor = Math.min(1, Math.max(0, (tl.elapsed - tl.flightDur) / 1.4));
        for (const m of tl.mats) {
          m.emissiveIntensity = charFactor * 0.72;
        }

        // Gently sink & burn away after ~5.5s so repeated stokes never overcrowd the grate
        if (tl.elapsed > 5.4) {
          const sinkU = Math.min(1, (tl.elapsed - 5.4) / (tl.burnEnd - 5.4));
          tl.wrapper.position.y = tl.endPos.y - sinkU * 0.18;
          tl.wrapper.scale.setScalar(1 - sinkU * 0.45);
        }
        if (tl.elapsed >= tl.burnEnd) {
          hearthGroup.remove(tl.wrapper);
          tossedLogs.splice(i, 1);
        }
      }
    }

    // Smooth blizzard & secret night visitor shader uniforms
    blizzardLerp += ((blizzardMode ? 1 : 0) - blizzardLerp) * Math.min(1, safeDt * 2.4);
    forestShaderMat.uniforms.uTime.value = elapsed;
    forestShaderMat.uniforms.uBlizzard.value = blizzardLerp;

    if (visitorProgress > 0) {
      visitorProgress += safeDt * 0.14;
      if (visitorProgress >= 1) visitorProgress = 0;
    } else if (elapsed > nextRandomVisitor) {
      visitorProgress = 0.01;
      nextRandomVisitor = elapsed + 38 + Math.random() * 26;
    }
    forestShaderMat.uniforms.uVisitor.value = visitorProgress;

    // 1. Fireplace Flames & Flicker
    const flicker = Math.sin(elapsed * 7.2) * 0.08 + Math.sin(elapsed * 13.8 + 1.3) * 0.05;
    const fireBoost = 1.0 + stokeEnergy * 0.65;
    hearthLight.intensity = (7.4 + flicker * 2.5) * fireBoost;
    // Keep the shadow origin fixed. Intensity and emissive maps provide the flicker.
    coalBedMat.emissiveIntensity = (1.15 + flicker * 0.45) * fireBoost;
    for (const fm of flameMats) {
      fm.uniforms.uTime.value = elapsed;
      fm.uniforms.uIntensity.value = fireBoost;
    }
    for (const sm of smokeMats) {
      sm.uniforms.uTime.value = elapsed;
    }

    // 1b. Sync Mantel Clock Hands Live to User's Local Time
    if (clockHourPivot && clockMinPivot && clockSecPivot) {
      const now = new Date();
      const secs = now.getSeconds();
      const mins = now.getMinutes() + secs / 60;
      const hrs = (now.getHours() % 12) + mins / 60;
      clockHourPivot.rotation.z = -(hrs / 12) * Math.PI * 2;
      clockMinPivot.rotation.z = -(mins / 60) * Math.PI * 2;
      clockSecPivot.rotation.z = -(secs / 60) * Math.PI * 2;
    }

    // 2. Rising Hearth Embers
    const eAttr = emberGeo.attributes.position;
    for (let i = 0; i < emberCount; i++) {
      emberLife[i] += safeDt * emberSpeed[i] * (1 + stokeEnergy * 0.45);
      if (emberLife[i] >= 1) resetEmber(i, false);
      else {
        eAttr.array[i * 3] += Math.sin(elapsed * 3.1 + i) * emberDrift[i] * safeDt;
        eAttr.array[i * 3 + 1] += emberSpeed[i] * safeDt * 0.72;
      }
    }
    eAttr.needsUpdate = true;

    // 3. Foreground 3D Falling Snow Outside Window (whips sideways in Blizzard!)
    const sAttr = snowGeo.attributes.position;
    const windPush = 0.18 + blizzardLerp * 2.2;
    const fallMul = 1.0 + blizzardLerp * 2.1;
    snowMat.size = 0.062 + blizzardLerp * 0.032;
    for (let i = 0; i < snowCount; i++) {
      sAttr.array[i * 3 + 1] -= snowVel[i] * fallMul * safeDt;
      sAttr.array[i * 3] -= (windPush + Math.sin(elapsed * 1.2 + snowPhase[i]) * 0.18) * safeDt;
      if (sAttr.array[i * 3 + 1] < 0.6 || sAttr.array[i * 3] < 0.1) {
        sAttr.array[i * 3 + 1] = 3.9 + Math.random() * 0.3;
        sAttr.array[i * 3] = 2.45 + (Math.random() - 0.35) * 4.6;
      }
    }
    sAttr.needsUpdate = true;

    // 4. Floating Dust Motes
    const dAttr = dustGeo.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      dAttr.array[i * 3 + 1] += Math.sin(elapsed * 0.55 + dustPhase[i]) * 0.025 * safeDt;
    }
    dAttr.needsUpdate = true;

    // 5. Detective Corkboard updated via updateDetectiveBoard(dt, camera, pointerSmooth) after camera sync!

    // 7. Live 3D Shortwave Transceiver Dial Spin, Tapping Morse Key, Warm Faceplate Glow & CRT Game
    radioCurrentMhz += (radioTargetMhz - radioCurrentMhz) * Math.min(1, safeDt * 12);
    if (radioDialMesh && radioDialBaseQuat) {
      // Spin real Poly Haven 3D tuning wheel smoothly around its local +X axle across 86..110 MHz!
      const dialAngle = ((radioCurrentMhz - 86) / 24) * Math.PI * 3.2;
      const qSpin = tmpRotation.setFromAxisAngle(X_AXIS, -dialAngle);
      radioDialMesh.quaternion.copy(radioDialBaseQuat).multiply(qSpin);
    }

    morseKeyLerp += ((morseKeyDown ? 1 : 0) - morseKeyLerp) * Math.min(1, safeDt * 28);
    if (morseKeyMesh && morseKeyBaseQuat) {
      const qTap = tmpRotation.setFromAxisAngle(Z_AXIS, -morseKeyLerp * 0.14);
      morseKeyMesh.quaternion.copy(morseKeyBaseQuat).multiply(qTap);
    }

    if (radioFaceLight.parent !== scene) {
      const lockBoost = radioSignalStrength * 0.55;
      const morseFlash = morseKeyLerp * 1.1;
      radioFaceLight.intensity = 0.32 + lockBoost + morseFlash + Math.sin(elapsed * 4.5) * 0.04;
      radioFaceLight.color.setHex(morseKeyLerp > 0.2 ? 0xff4d2e : radioSignalStrength > 0.7 ? 0xffb852 : 0x8fb8de);
    }
    radioFocusCurr += (radioFocusGoal - radioFocusCurr) * Math.min(1, safeDt * 6);
    radioReadLight.intensity = radioFocusCurr * 0.85;
    // (CRT TV YouTube stream + backing updated from main animation loop)

    // 7b. Smoothly lift & tilt the cassette player toward the viewer when picked up.
    if (cassettePickedGoal || hoveredId === 'cassette-deck' || hoveredId?.startsWith('tape-')) {
      if (fullLabels < tapeDetails.length) tapeDetails[fullLabels++](1024);
    } else if (!cassettePickedCurr && fullLabels) {
      tapeDetails[--fullLabels](256);
    }
    cassettePickedCurr += (cassettePickedGoal - cassettePickedCurr) * Math.min(1, safeDt * 6.4);
    if (Math.abs(cassettePickedGoal - cassettePickedCurr) < 0.001) cassettePickedCurr = cassettePickedGoal;
    cassetteLift = cassettePickedCurr * cassettePickedCurr * (3 - 2 * cassettePickedCurr);
    if (deckWrapRef) {
      deckWrapRef.position.lerpVectors(deckRestPos, deckPickedPos, cassetteLift);
      deckWrapRef.quaternion.slerpQuaternions(deckRestQuat, deckPickedQuat, cassetteLift);
    }
    cassetteReadLight.intensity = cassetteLift * 0.45;

    if (cassetteFlapHinge) {
      if (flapOpenTimer > 0) flapOpenTimer = Math.max(0, flapOpenTimer - safeDt);
      const targetFlapAngle = flapOpenTimer > 0 ? -1.02 : 0; // Opens ~58 deg upward when swapping
      const flapSpeed = flapOpenTimer > 0 ? 15 : 18;
      flapAngleCurrent += (targetFlapAngle - flapAngleCurrent) * Math.min(1, safeDt * flapSpeed);
      cassetteFlapHinge.rotation.x = flapAngleCurrent;
    }

    let tapeSeated = false;
    for (const [id, tape] of cassetteTapes.entries()) {
      const rest = getTapeRestPose(id);
      if (tape.anim) {
        const a = tape.anim;
        if (a.delay > 0) {
          a.delay = Math.max(0, a.delay - safeDt);
          // If this tape is sitting inside the bay waiting for the flap to pop open, ride along with the deck!
          if (id === loadedTapeId && a.t === 0 && a.fromScale < 0.85) {
            tape.group.position.copy(rest.pos);
            tape.group.quaternion.copy(rest.quat);
            a.fromPos.copy(rest.pos);
            a.fromQuat.copy(rest.quat);
          }
        } else {
          a.t = Math.min(1, a.t + safeDt / a.duration);
          // Smooth cubic ease in-out
          const u = a.t < 0.5 ? 4 * a.t * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 3) / 2;
          const arc = Math.sin(u * Math.PI) * a.arcHeight;
          tape.group.position.lerpVectors(a.fromPos, rest.pos, u);
          tape.group.position.y += arc;
          tape.group.quaternion.slerpQuaternions(a.fromQuat, rest.quat, u);
          if (a.tiltZ !== 0) {
            tmpRotation.setFromAxisAngle(Z_AXIS, Math.sin(u * Math.PI) * a.tiltZ);
            tape.group.quaternion.multiply(tmpRotation);
          }
          const sc = a.fromScale + (rest.scale - a.fromScale) * u;
          tape.group.scale.setScalar(sc);
          if (a.t >= 1) {
            tape.group.position.copy(rest.pos);
            tape.group.quaternion.copy(rest.quat);
            tape.group.scale.setScalar(rest.scale);
            tape.anim = null;
          }
        }
      } else if (id === loadedTapeId) {
        // Lock loaded cassette flush inside the recessed bay as the cassette player lifts & tilts!
        tape.group.position.copy(rest.pos);
        tape.group.quaternion.copy(rest.quat);
        tape.group.scale.setScalar(rest.scale);
      } else {
        // Slide lower tapes forward in their slot. Only the top tape can lift.
        const isHovered = hoveredId === `tape-${id}`;
        const canLift = isHovered && id === tapeStackOrder.at(-1);
        const targetY = rest.pos.y + (canLift ? 0.012 : 0);
        const targetZ = rest.pos.z + (isHovered ? 0.018 : 0);
        tape.group.position.x += (rest.pos.x - tape.group.position.x) * Math.min(1, safeDt * 12);
        tape.group.position.y += (targetY - tape.group.position.y) * Math.min(1, safeDt * 10);
        tape.group.position.z += (targetZ - tape.group.position.z) * Math.min(1, safeDt * 10);
        tape.group.quaternion.slerp(rest.quat, Math.min(1, safeDt * 12));
        tape.group.scale.setScalar(rest.scale);
      }

      if (id === loadedTapeId && !tape.anim) {
        tapeSeated = true;
        const spinSpeed = Math.abs(reelFastSpinVel) > 0.2 ? reelFastSpinVel : cassettePlaying ? -2.4 : 0;
        if (spinSpeed !== 0) {
          for (const reel of tape.reels) {
            reel.rotation.y += safeDt * spinSpeed;
          }
        }
      }
    }
    if (Math.abs(reelFastSpinVel) > 0.05) {
      reelFastSpinVel *= Math.exp(-safeDt * 6.5);
    } else {
      reelFastSpinVel = 0;
    }

    // 7c. Physical 3D Cassette Deck Piano-Key Button Latching & Momentary Depression!
    for (const [key, b] of Object.entries(cassetteButtons)) {
      if (!b.pivot) continue;
      if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - safeDt);
      // Release Play on eject and latch it with the reels when the new tape seats.
      const pressed = key === 'play'
        ? tapeSeated && cassettePlaying
        : b.pulse > 0 || (key === 'pause' && cassettePaused);
      const target = pressed ? 1 : 0;
      b.curr += (target - b.curr) * Math.min(1, safeDt * 22);
      b.pivot.rotation.x = b.curr * 0.28; // Depresses front of piano key down into slot!
      b.pivot.position.y = b.baseY - b.curr * 0.0055;
      b.pivot.position.z = b.baseZ - b.curr * 0.0018;
    }

    // 7c-1. Leather Engineering Journal Pick-Up, Tilt & Cover Open Hinge Animation
    journalOpenCurr += (journalOpenGoal - journalOpenCurr) * Math.min(1, safeDt * 5.8);
    if (Math.abs(journalOpenGoal - journalOpenCurr) < 0.001) journalOpenCurr = journalOpenGoal;
    // The closed cover hides the pages. Release both their canvas backing
    // stores and GPU mip chains once the hinge finishes, even mid-page-turn.
    if (journalOpenCurr === 0 && !journalOpenGoal && leftPageMat.map !== frontCoverTex) {
      leftPageMat.map = rightPageMat.map = turnFrontMat.map = turnBackMat.map = frontCoverTex;
      releasePageTextures(true);
    }
    bookOpenPivot.rotation.z = -Math.PI * (1 - journalOpenCurr);
    // Smoothly lift the journal up off the blotter and tilt it squarely toward the viewer for crisp reading!
    const liftEase = journalOpenCurr * journalOpenCurr * (3 - 2 * journalOpenCurr);
    bookRoot.position.set(-0.14, blotterH, 0.01).lerp(openPosition, liftEase);
    bookRoot.scale.set(1, 1, 1).lerp(openScale, liftEase);
    bookRoot.rotation.x = liftEase * readingAngle;
    bookRoot.rotation.y = THREE.MathUtils.lerp(-0.05, 0.0, liftEase);
    journalReadLight.intensity = liftEase * (touchDevice ? 1.4 : 0.95);
    journalLinkHit.visible = journalOpenCurr > 0.75;
    // Spine wraps vertically around the closed book, then flattens cleanly underneath the open center pages!
    spineBridge.position.y = THREE.MathUtils.lerp(coverH + stackH * 0.65, coverH * 0.52, journalOpenCurr);
    spineBridge.scale.y = THREE.MathUtils.lerp(2.2, 0.85, journalOpenCurr);
    // Keep left pages tucked neatly until cover starts swinging open past ~22°
    leftPagesHost.visible = journalOpenCurr > 0.12;
    if (leftPagesHost.visible) {
      leftPagesHost.scale.y = Math.min(1, (journalOpenCurr - 0.12) / 0.35);
    }

    // 7c-2. Open Leather Engineering Journal 3D Curling Page-Turn Animation
    if (journalFlipAnim) {
      journalFlipAnim.t = Math.min(1, journalFlipAnim.t + safeDt / journalFlipAnim.dur);
      const t = journalFlipAnim.t;
      // A gentler midpoint keeps the shorter mobile turn legible at low FPS.
      const easeT = touchDevice ? t * t * (3 - 2 * t)
        : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const sweep = journalFlipAnim.dir > 0 ? easeT : 1 - easeT;
      deformTurningPage(sweep);
      if (t >= 1) {
        currentJournalIdx = journalFlipAnim.toIdx;
        leftPageMat.map = spread(currentJournalIdx).leftTex;
        rightPageMat.map = spread(currentJournalIdx).rightTex;
        leftPageMat.needsUpdate = true;
        rightPageMat.needsUpdate = true;
        turnFrontMesh.visible = false;
        turnBackMesh.visible = false;
        journalFlipAnim = null;
      }
    }

    // 7c-3. Cigar Humidor Lid Hinge & Whisky Ice Cube Gentle Bobbing / Swirl
    const targetLidAngle = cigarLidOpen ? -1.78 : 0;
    cigarLidAngleCurr += (targetLidAngle - cigarLidAngleCurr) * Math.min(1, safeDt * 7.5);
    cigarLidPivot.rotation.x = cigarLidAngleCurr;

    if (Math.abs(whiskySwirlVel) > 0.02) {
      whiskyIceGroup.rotation.y += safeDt * whiskySwirlVel;
      whiskySwirlVel *= Math.exp(-safeDt * 2.4);
    } else {
      whiskyIceGroup.rotation.y += safeDt * 0.14;
    }
    whiskyIceGroup.position.y = glassBaseY + 0.066 + Math.sin(elapsed * 1.9) * 0.0012;
    ice1.rotation.x = 0.24 + Math.sin(elapsed * 1.4) * 0.04;
    ice2.rotation.z = 0.28 + Math.cos(elapsed * 1.7) * 0.04;

    // 7d. Physical 3D CRT TV Rotary Dials & Power Button spring detent animation
    if (tvChannelKnobPivot) {
      tvChannelAngleCurr += (tvChannelAngleTarget - tvChannelAngleCurr) * Math.min(1, safeDt * 14);
      tvChannelKnobPivot.rotation.z = tvChannelAngleCurr;
    }
    if (tvVolumeKnobPivot) {
      tvVolumeAngleCurr += (tvVolumeAngleTarget - tvVolumeAngleCurr) * Math.min(1, safeDt * 12);
      tvVolumeKnobPivot.rotation.z = tvVolumeAngleCurr;
    }
    if (tvPowerBtnPivot) {
      tvPowerBtnCurrZ += (tvPowerBtnTargetZ - tvPowerBtnCurrZ) * Math.min(1, safeDt * 16);
      tvPowerBtnPivot.position.z = 0.197 + tvPowerBtnCurrZ;
    }

    // 8. Hover Emissive Highlight
    for (const [id, info] of hoverGroups.entries()) {
      const target = id === hoveredId ? 1 : 0;
      if (target === info.hoverLerp) continue;
      info.hoverLerp += (target - info.hoverLerp) * Math.min(1, safeDt * 10);
      if (Math.abs(target - info.hoverLerp) < 0.001) info.hoverLerp = target;
      for (const entry of info.mats) {
        if (entry.mat === coalBedMat || lanternGlassMats.includes(entry.mat)) continue;
        if (entry.isDark) {
          entry.mat.emissive.lerpColors(entry.baseEmissive, info.hoverColor, info.hoverLerp);
          entry.mat.emissiveIntensity = 1.0;
        } else {
          entry.mat.emissiveIntensity = entry.baseIntensity + info.hoverLerp * 0.25;
        }
      }
    }
  }

  const crtTmpPos = new THREE.Vector3();
  const crtTmpQuat = new THREE.Quaternion();
  const crtTmpScale = new THREE.Vector3();
  const crtTmpFwd = new THREE.Vector3();
  const crtTmpToCam = new THREE.Vector3();
  const crtFrustum = new THREE.Frustum();
  const crtProjection = new THREE.Matrix4();
  const crtBounds = new THREE.Sphere();

  const tubeCenter = new THREE.Vector3();
  const tubeX = new THREE.Vector3();
  const tubeY = new THREE.Vector3();
  const oppositeEdge = new THREE.Vector3();

  function syncCrtScreen(targetCrtTv, cam, activeStationId) {
    if (!targetCrtTv) return;
    // Only stream video on touch devices while looking directly at the TV.
    if (!crtScreenAnchor || (touchDevice && activeStationId !== 'tv')) {
      targetCrtTv.setVisibility(0);
      return;
    }
    crtScreenAnchor.updateWorldMatrix(true, false);
    crtScreenAnchor.matrixWorld.decompose(crtTmpPos, crtTmpQuat, crtTmpScale);

    const worldW = crtAnchorModelW * crtTmpScale.x;
    const worldH = crtAnchorModelH * crtTmpScale.y;

    // Show the player only in views where the TV sits cleanly in-frame & unobstructed (overview, tv, about)
    crtTmpFwd.set(0, 0, 1).applyQuaternion(crtTmpQuat);
    crtTmpToCam.subVectors(cam.position, crtTmpPos).normalize();
    const facing = crtTmpFwd.dot(crtTmpToCam);
    const allowedStation = activeStationId === 'overview' || activeStationId === 'tv' || activeStationId === 'about';
    // A narrow screen or a turned camera can also put the entire TV out of view.
    const vis = allowedStation ? THREE.MathUtils.smoothstep(facing, 0.56, 0.74) : 0;
    crtBounds.set(crtTmpPos, Math.hypot(worldW, worldH) / 2);
    crtFrustum.setFromProjectionMatrix(crtProjection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    if (!vis || !crtFrustum.intersectsSphere(crtBounds)) {
      targetCrtTv.setVisibility(0);
      return;
    }

    // Safari can flatten a nested perspective transform on video layers.
    // Project the center and edge midpoints here, then use only a 2D CSS
    // transform for the entire clipped player, including the iframe.
    crtProjection.multiply(crtScreenAnchor.matrixWorld);
    tubeCenter.set(0, 0, 0).applyMatrix4(crtProjection);
    tubeX.set(crtAnchorModelW / 2, 0, 0).applyMatrix4(crtProjection);
    tubeX.sub(oppositeEdge.set(-crtAnchorModelW / 2, 0, 0).applyMatrix4(crtProjection));
    tubeY.set(0, -crtAnchorModelH / 2, 0).applyMatrix4(crtProjection);
    tubeY.sub(oppositeEdge.set(0, crtAnchorModelH / 2, 0).applyMatrix4(crtProjection));

    const sx = innerWidth / 2, sy = innerHeight / 2;
    const a = sx * tubeX.x / targetCrtTv.width;
    const b = -sy * tubeX.y / targetCrtTv.width;
    const c = sx * tubeY.x / targetCrtTv.height;
    const d = -sy * tubeY.y / targetCrtTv.height;
    const x = sx * (1 + tubeCenter.x - (tubeX.x + tubeY.x) / 2);
    const y = sy * (1 - tubeCenter.y + (tubeX.y + tubeY.y) / 2);
    targetCrtTv.rootEl.style.transform = `matrix(${a},${b},${c},${d},${x},${y})`;
    targetCrtTv.setVisibility(vis);
  }

  function setTvKnobState({ channelIndex, muted, poweredOn } = {}) {
    if (typeof channelIndex === 'number') {
      // Classic 12-position VHF rotary click detent (clockwise step per channel)
      tvChannelAngleTarget = -channelIndex * (Math.PI / 3);
    }
    if (typeof muted === 'boolean') {
      tvVolumeAngleTarget = muted ? -0.75 : 0.72;
    }
    if (typeof poweredOn === 'boolean') {
      tvPowerBtnTargetZ = poweredOn ? 0 : -0.0055;
    }
  }

  function updateDetails(dt, cam, pointerSmooth, activeStationId) {
    const nearby = hoveredId === 'wall-photo' ? 'photo'
      : hoveredId === 'cabin-bookshelf' ? 'bookshelf' : null;
    const held = activeStationId === 'bookshelf' && bookshelfCtrl?.getInspectedBook();
    stream.focus(activeStationId, touchDevice && held ? 'cover-' + held.id : nearby);
    updatePaint(activeStationId);
    if (!bookshelfCtrl) return;
    const bookHover = activeStationId === 'bookshelf' ? hoveredId : null;
    bookshelfCtrl.update(dt, cam, bookHover, pointerSmooth, activeStationId === 'bookshelf');
  }

  function updateDetectiveBoard(dt, cam, pointerSmooth) {
    detectiveBoardCtrl.update(dt, cam, pointerSmooth);
    const amt = detectiveBoardCtrl.getInspectAmount();
    workReadLight.intensity = amt * 1.15;
    if (cam && amt > 0.01) {
      // Gently track camera overhead so the flipped back side is warmly & evenly illuminated with zero glare
      workReadLight.position.set(cam.position.x + 0.14, cam.position.y + 0.42, cam.position.z);
    }
  }

  function updateAboutPostcard(dt, cam, pointerSmooth) {
    aboutPostcardCtrl.update(dt, cam, pointerSmooth);
    const amt = aboutPostcardCtrl.getPickAmount();
    aboutReadLight.intensity = amt * 1.15;
    if (cam && amt > 0.01) {
      aboutReadLight.position.set(cam.position.x, cam.position.y + 0.38, cam.position.z + 0.08);
    }
  }

  function updateContactSheet(dt, cam, pointerSmooth) {
    radioSheetCtrl.update(dt, cam, pointerSmooth);
    const amt = radioSheetCtrl.getPickAmount();
    if (cam && amt > 0.01) {
      // Position warm diffuse reading light gently above/between the held left sheet and the shortwave radio
      radioReadLight.position.set(cam.position.x - 0.12, cam.position.y + 0.32, cam.position.z - 0.18);
    }
  }

  // Unify receiveShadow and fold plain / map-only opaque standard materials
  // into the map+bump shader variant (using neutral 1x1 DataTextures with
  // bumpScale = 0 -> mathematically identical, cutting 2 full 91 KB PBR
  // shader compiles from initial startup).
  const whiteMapTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  whiteMapTex.colorSpace = THREE.SRGBColorSpace;
  whiteMapTex.needsUpdate = true;
  const flatBumpTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  flatBumpTex.colorSpace = THREE.NoColorSpace;
  flatBumpTex.needsUpdate = true;
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasUv = Boolean(obj.geometry?.attributes?.uv);
    for (const m of mats) {
      if (!m?.isMeshStandardMaterial || m.transparent) continue;
      if (hasUv && !m.normalMap && !m.roughnessMap && !m.aoMap && !m.alphaTest && !m.bumpMap) {
        if (!m.map) m.map = whiteMapTex;
        m.bumpMap = flatBumpTex;
        m.bumpScale = 0;
      }
    }
    if (!obj.receiveShadow && mats.every(m => m?.isMeshStandardMaterial && !m.transparent)) {
      obj.receiveShadow = true;
    }
  });

  return {
    interactiveTargets,
    updateReadingLights,
    attachReadyModels: stream.flush,
    releasePageTextures,
    paintTextures,
    cameraPresets,
    update,
    updateDetails,
    updateDetectiveBoard,
    updateAboutPostcard,
    postcardHolder: aboutPostcardCtrl.cardHolder,
    // The open stretch of wood between the cassette player and glass.
    planeLanding: benchGroup.localToWorld(new THREE.Vector3(-0.51, deskSurfaceY + 0.004, 0.218)),
    updateContactSheet,
    setAboutPostcardPicked: (picked, opts) => aboutPostcardCtrl.setPicked(picked, opts),
    toggleAboutPostcardFlip: () => aboutPostcardCtrl.toggleFlip(),
    isAboutPostcardShowingBack: () => aboutPostcardCtrl.isShowingBack(),
    inspectWorkPaper: (id, cbs) => detectiveBoardCtrl.inspectPaper(id, cbs),
    getInspectedWorkPaper: () => detectiveBoardCtrl.getInspectedId(),
    pickBook: (bookId) => (bookshelfCtrl ? bookshelfCtrl.pickBook(bookId) : null),
    getInspectedBook: () => (bookshelfCtrl ? bookshelfCtrl.getInspectedBook() : null),
    getBookshelfCatalog: () => (bookshelfCtrl ? bookshelfCtrl.books : []),
    syncCrtScreen,
    setTvKnobState,
    setLampsOn,
    setDeskLampOn,
    setLanternOn,
    isLampsOn: () => lanternOn || deskLampOn,
    isDeskLampOn: () => deskLampOn,
    isLanternOn: () => lanternOn,
    getActiveLampCount: () => (lanternOn ? 1 : 0) + (deskLampOn ? 1 : 0),
    setBlizzard,
    isBlizzard: () => blizzardMode,
    triggerVisitor,
    triggerStokeFire,
    setHoveredId,
    setSelectedDevice,
    setJournalOpen,
    fitJournalPage,
    projectJournal,
    turnJournalTo,
    getJournalIndex: () => currentJournalIdx,
    toggleCigarBox: () => {
      cigarLidOpen = !cigarLidOpen;
      return cigarLidOpen;
    },
    swirlWhisky: () => {
      whiskySwirlVel = 7.5;
    },
    setSelectedMapNode,
    getBoardDragPlane: () => detectiveBoardCtrl.getBoardPlane(),
    boardBeginDrag: (id, worldPt) => detectiveBoardCtrl.beginDrag(id, worldPt),
    boardDragTo: (worldPt) => detectiveBoardCtrl.dragTo(worldPt),
    boardEndDrag: (cbs) => detectiveBoardCtrl.endDrag(cbs),
    isBoardDragging: () => detectiveBoardCtrl.isDragging(),
    setRadioFrequency,
    setRadioInspectFocus: (focused) => {
      radioFocusGoal = focused ? 1 : 0;
      radioSheetCtrl.setPicked(focused);
    },
    setMorseKeyPressed,
    selectTape,
    cycleNextTape,
    cyclePrevTape,
    setCassettePickedUp,
    getCassetteLift: () => cassetteLift,
    frameMobileCassette(portrait, ease) {
      // Keep the player above the tapes in portrait and alongside them in landscape.
      deckPickedPos.lerp(portrait ? deckPortraitPos : deckWidePos, ease);
      return portrait ? cameraPresets.cassettePortrait : cameraPresets.cassetteLandscape;
    },
    setCassetteTransport,
    getLoadedTapeId: () => loadedTapeId,
  };
}
