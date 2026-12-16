import { Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Only call for fixed siblings. Preserve the original material, UVs and
// shadow flags. Avoid flattening subtrees so interactive pivots remain intact.
export function batchFixedMeshes(group, exclude = []) {
  const buckets = new Map();
  for (const mesh of group.children) {
    if (!mesh.isMesh || !mesh.visible || mesh.children.length || exclude.includes(mesh) ||
        mesh.material.transparent || Array.isArray(mesh.material) || mesh.userData.interactive) continue;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, !!mesh.geometry.index].join('/');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  }
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    const { material, castShadow, receiveShadow } = meshes[0];
    const combined = new Mesh(geometry, material);
    combined.castShadow = castShadow;
    combined.receiveShadow = receiveShadow;
    group.remove(...meshes);
    group.add(combined);
  }
}
