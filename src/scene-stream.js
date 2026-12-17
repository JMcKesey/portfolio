import { touchDevice } from './device.js';
import * as THREE from 'three';
import { tables, previews, detailStations } from '../generated/scene-layout.json';

const packed = import.meta.glob('../generated/packed/*.bin', {
  eager: true, query: '?url', import: 'default',
});
const detailAssets = import.meta.glob('../generated/detail/*.webp', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const assets = import.meta.glob('../generated/*.{glb,webp}', {
  eager: true, query: '?url&no-inline', import: 'default',
});

// Decompress while the transfer is in progress. Keep the ordinary GLB for
// browsers without native streams and hosts that rewrite the gzip response.
async function fetchModel(url, compressed) {
  if (compressed && typeof DecompressionStream === 'function') {
    try {
      const response = await fetch(compressed);
      if (response.ok) {
        const raw = response.body.pipeThrough(new DecompressionStream('gzip'));
        return await new Response(raw).arrayBuffer();
      }
    } catch {
      // Fall through to the uncompressed variant.
    }
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.arrayBuffer();
}

// The only images needed to start are tiny, embedded in the JS bundle.
export async function createSceneStream(afterFirstFrame = Promise.resolve()) {
  // Download the decoder alongside the first models, but keep heavy GLTF/meshopt
  // parsing off the main thread until after the first interactive frame paints.
  const loader = afterFirstFrame.then(() => import('./model-loader.js'));
  const models = new Map();
  const pending = [];
  const upgrades = [];

  function model(name) {
    if (!models.has(name)) {
      const url = assets[`../generated/${name}.glb`];
      const compressed = packed[`../generated/packed/${name}.bin`];
      models.set(name, afterFirstFrame.then(() =>
        Promise.all([loader, fetchModel(url, compressed)])
      ).then(([{ parseModel }, buffer]) => parseModel(buffer)).catch(error => {
        console.warn(`Failed to load model ${name}`, error);
        return null;
      }));
    }
    return models.get(name);
  }

  // Request the most visible furniture before the higher-resolution surface maps.
  for (const name of Object.keys(tables)) model(name);

  const images = {};
  const previewsReady = Promise.all(Object.entries(previews).map(async ([name, src]) => {
    const image = new Image();
    image.src = src;
    images[name] = image;
    await image.decode().catch(() => {});
  }));

  function mount(name, attach, companion, loadExtra) {
    Promise.all([model(name), companion && model(companion)]).then(async ([mesh, extra]) => {
      if (!mesh) return;
      const mod = loadExtra ? await loadExtra() : null;
      pending.push({ name, attach() {
        attach(mesh, extra, mod);
        if (detailStations[name]) trackModel(name, mesh);
      } });
    });
  }

  // Keep a burst of cached downloads from turning into one long frame.
  function flush() {
    // Downloads often complete together. Spread the texture uploads over
    // several frames and avoid attaching every cached model to the first render.
    for (let i = 0; i < 3 && upgrades.length; i++) upgrades.shift()();
    if (!pending.length) return;
    let remaining = 2;
    const deadline = performance.now() + 3;
    do {
      const { name, attach } = pending.shift();
      try {
        attach();
      } catch (error) {
        console.error(`Failed to attach cabin model ${name}`, error);
      }
    } while (--remaining && pending.length && performance.now() < deadline);
  }

  const pixel = (r, g, b) => new ImageData(new Uint8ClampedArray([r, g, b, 255]), 1, 1);
  const defaults = { nor: pixel(128, 128, 255), arm: pixel(255, 221, 0) };
  const imageLoader = new THREE.ImageLoader();
  // Keep the overview source so that leaving a station can release its
  // large GPU allocation. Every UV transform of a map shares one source.
  const levels = [];
  let station = 'overview';
  let approach = null;

  function apply(level, source) {
    for (const view of level.views) {
      view.dispose();
      view.source = source;
      if (level.tile) {
        view.repeat.x = source === level.base ? level.tile.width : 1;
        view.offset.x = source === level.base ? level.tile.left : 0;
      }
      if (view.image) view.needsUpdate = true;
    }
  }

  function select(level) {
    const close = level.stations.includes(station) || level.stations.includes(approach);
    if (!close) {
      if (level.request && !level.timer) {
        // Keep both sides of a camera transition sharp. A fast return
        // cancels eviction without another decode or upload.
        level.timer = setTimeout(() => {
          level.timer = null;
          level.request = null;
          if (level.full) {
            level.full = false;
            upgrades.push(() => { if (!level.full) apply(level, level.base); });
          }
        }, 1400);
      }
      return;
    }
    clearTimeout(level.timer);
    level.timer = null;
    if (level.request) return;
    const token = level.request = {};
    imageLoader.load(level.url, image => {
      upgrades.push(() => {
        if (level.request !== token) return;
        level.full = true;
        apply(level, new THREE.TextureSource(image));
      });
    }, undefined, () => {
      if (level.request === token) level.request = null;
    });
  }

  function track(views, stations, url, tile) {
    const level = { views, stations, url, base: views[0].source, tile };
    if (url) {
      levels.push(level);
      select(level);
    }
    return level;
  }

  function focus(active, nearby) {
    if (station === active && approach === nearby) return;
    station = active;
    approach = nearby;
    for (const level of levels) select(level);
  }

  function trackModel(name, root) {
    const textures = new Set();
    root.traverse(object => {
      if (!object.isMesh || !object.visible) return;
      for (const value of Object.values(object.material)) {
        if (value?.isTexture) textures.add(value);
      }
    });
    for (const map of textures) {
      track([map], detailStations[name], detailAssets[`../generated/detail/${map.name}.webp`]);
    }
  }

  const maps = new Map();
  function texture(name, channel) {
    const file = channel ? `${name}-${channel}` : name;
    if (!maps.has(file)) {
      const view = new THREE.Texture(defaults[channel] || images[name]);
      view.needsUpdate = true;
      // The base PBR maps already cover a phone display. Reserve close-up
      // detail for the models, artwork and the interactive forest view.
      const level = track([view], detailStations[name], touchDevice && channel ? null : detailAssets[`../generated/detail/${file}.webp`]);
      maps.set(file, level);
      afterFirstFrame.then(() => {
        imageLoader.load(assets[`../generated/${file}.webp`], image => {
          upgrades.push(() => {
            level.base = new THREE.TextureSource(image);
            if (!level.full) apply(level, level.base);
          });
        });
      });
      return view;
    }
    const { views } = maps.get(file);
    const view = views[0].clone();
    views.push(view);
    return view;
  }

  function detail(view, stationId, url, tile) {
    track([view], [stationId], url, tile);
  }

  async function initTextures(renderer) {
    await previewsReady;
    for (const { views } of maps.values()) {
      const view = views[0];
      if (view.image) {
        view.needsUpdate = true;
        renderer.initTexture(view);
      }
    }
  }

  return { mount, flush, texture, detail, focus, initTextures };
}

// A table must support the journal, radio or lantern even on a failed download.
export function tablePlaceholder(name, width, parent, rotation = 0) {
  const [x, y, z] = tables[name];
  const height = width * y / x;
  const depth = width * z / x;
  const group = new THREE.Group();
  group.rotation.y = rotation;
  const material = new THREE.MeshStandardMaterial({ color: '#59331e', roughness: 0.83 });
  function board(w, h, d, px, py, pz) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(px, py, pz);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  board(width, 0.06, depth, 0, height - 0.03, 0);
  for (const px of [-0.42, 0.42]) {
    for (const pz of [-0.38, 0.38]) board(0.07, height, 0.07, width * px, height / 2, depth * pz);
  }
  parent.add(group);
  return {
    height,
    remove() {
      group.removeFromParent();
      for (const mesh of group.children) mesh.geometry.dispose();
      material.dispose();
    },
  };
}
