import * as THREE from 'three';
import { tables, previews } from '../generated/scene-layout.json';

const assets = import.meta.glob('../generated/*.{glb,webp}', {
  eager: true, query: '?url', import: 'default',
});

// The only images needed to start are tiny, embedded in the JS bundle.
export async function createSceneStream() {
  // Download the decoder alongside the first models. The basic scene and
  // navigation can finish without waiting for any of them.
  const loader = import('./model-loader.js');
  const models = new Map();
  const pending = [];
  const upgrades = [];

  function model(name) {
    if (!models.has(name)) {
      const url = assets[`../generated/${name}.glb`];
      const bytes = fetch(url).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      });
      models.set(name, Promise.all([loader, bytes]).then(([{ parseModel }, buffer]) => parseModel(buffer)).catch(error => {
        console.warn(`Failed to load model ${name}`, error);
        return null;
      }));
    }
    return models.get(name);
  }

  // Request the most visible furniture before the higher-resolution surface maps.
  for (const name of Object.keys(tables)) model(name);

  const images = {};
  await Promise.all(Object.entries(previews).map(async ([name, src]) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    images[name] = image;
  }));

  function mount(name, attach, companion) {
    Promise.all([model(name), companion && model(companion)]).then(([mesh, extra]) => {
      if (mesh) pending.push({ name, attach: () => attach(mesh, extra) });
    });
  }

  // Keep a burst of cached downloads from turning into one long frame.
  function flush() {
    // Downloads often complete together. Spread the texture uploads over
    // several frames and avoid attaching every cached model to the first render.
    for (let i = 0; i < 3 && upgrades.length; i++) upgrades.shift()();
    if (!pending.length) return false;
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
    return true;
  }

  function pixel(color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return canvas;
  }

  const defaults = { nor: pixel('#8080ff'), arm: pixel('#ffdd00') };
  const imageLoader = new THREE.ImageLoader();
  // Repeated wood and stone materials differ only in UV transform. Share
  // Three's Source so they also share the GPU allocation after upgrading.
  const maps = new Map();
  function texture(name, channel) {
    const file = channel ? `${name}-${channel}` : name;
    if (!maps.has(file)) {
      const views = [];
      maps.set(file, views);
      imageLoader.load(assets[`../generated/${file}.webp`], image => {
        upgrades.push(() => {
          const source = new THREE.TextureSource(image);
          for (const view of views) {
            view.dispose();
            view.source = source;
            view.needsUpdate = true;
          }
        });
      });
    }
    const views = maps.get(file);
    const texture = views.length ? views[0].clone() : new THREE.Texture(defaults[channel] || images[name]);
    texture.needsUpdate = true;
    views.push(texture);
    return texture;
  }

  return { mount, flush, texture };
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
