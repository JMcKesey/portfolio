import { BufferAttribute, BufferGeometry, Mesh } from 'three';

function mergeGeometries(parts) {
  const first = parts[0];
  const indexed = first.index !== null;
  const attrNames = Object.keys(first.attributes);
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of parts) {
    if ((g.index !== null) !== indexed) return null;
    const keys = Object.keys(g.attributes);
    if (keys.length !== attrNames.length) return null;
    for (const name of attrNames) {
      const a = first.attributes[name];
      const b = g.attributes[name];
      if (!b || a.itemSize !== b.itemSize || a.normalized !== b.normalized || a.array.constructor !== b.array.constructor) {
        return null;
      }
    }
    totalVerts += g.attributes[attrNames[0]].count;
    if (indexed) totalIndices += g.index.count;
  }

  const merged = new BufferGeometry();
  for (const name of attrNames) {
    const sample = first.attributes[name];
    const itemSize = sample.itemSize;
    const arr = new sample.array.constructor(totalVerts * itemSize);
    let offset = 0;
    for (const g of parts) {
      const attr = g.attributes[name];
      if (attr.isInterleavedBufferAttribute) {
        const src = attr.data.array;
        const stride = attr.data.stride;
        const base = attr.offset;
        for (let i = 0; i < attr.count; i++) {
          const s = i * stride + base;
          for (let k = 0; k < itemSize; k++) arr[offset++] = src[s + k];
        }
      } else {
        arr.set(attr.array, offset);
        offset += attr.array.length;
      }
    }
    merged.setAttribute(name, new BufferAttribute(arr, itemSize, sample.normalized));
  }
  if (indexed) {
    const idxArr = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
    let idxOff = 0;
    let vertOff = 0;
    for (const g of parts) {
      const src = g.index.array;
      for (let i = 0; i < src.length; i++) idxArr[idxOff++] = src[i] + vertOff;
      vertOff += g.attributes[attrNames[0]].count;
    }
    merged.setIndex(new BufferAttribute(idxArr, 1));
  }
  return merged;
}

// Only call for fixed siblings. Preserve the original material, UVs and
// shadow flags. Avoid flattening subtrees so interactive pivots remain intact.
export function batchFixedMeshes(group, exclude = []) {
  const buckets = new Map();
  const refCount = new Map();
  for (const mesh of group.children) {
    if (!mesh.isMesh) continue;
    refCount.set(mesh.geometry, (refCount.get(mesh.geometry) || 0) + 1);
    if (!mesh.visible || mesh.children.length || exclude.includes(mesh) ||
        mesh.material.transparent || Array.isArray(mesh.material) || mesh.userData.interactive) continue;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, !!mesh.geometry.index].join('/');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  }
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      const geo = refCount.get(mesh.geometry) > 1 ? mesh.geometry.clone() : mesh.geometry;
      geo.boundingBox = null;
      geo.boundingSphere = null;
      const { position: p, quaternion: q, scale: s } = mesh;
      const posAttr = geo.attributes.position;
      if (!posAttr.isInterleavedBufferAttribute && q.x === 0 && q.y === 0 && q.z === 0 && s.x === 1 && s.y === 1 && s.z === 1) {
        if (p.x !== 0 || p.y !== 0 || p.z !== 0) {
          const arr = posAttr.array;
          for (let i = 0; i < arr.length; i += 3) {
            arr[i] += p.x;
            arr[i + 1] += p.y;
            arr[i + 2] += p.z;
          }
        }
        return geo;
      }
      mesh.updateMatrix();
      return geo.applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    for (const part of parts) part.dispose();
    const { material, castShadow, receiveShadow } = meshes[0];
    const combined = new Mesh(geometry, material);
    combined.castShadow = castShadow;
    combined.receiveShadow = receiveShadow;
    group.remove(...meshes);
    group.add(combined);
  }
}
