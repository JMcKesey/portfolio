import assert from 'node:assert/strict';
import test from 'node:test';
import { Triangle, Vector3 } from 'three';
import { foldedSheet } from '../src/paper-plane.js';

function panels(position) {
  const result = [];
  for (let i = 0; i < position.count; i += 3) {
    const vertex = j => new Vector3().fromBufferAttribute(position, i + j);
    result.push(new Triangle(vertex(0), vertex(1), vertex(2)));
  }
  return result;
}

for (const aspect of [1.5, 0.89]) {
  test(`postcard at aspect ratio ${aspect} folds without stretching the artwork`, () => {
    const { geometry, fold } = foldedSheet(aspect);
    const { position, uv } = geometry.attributes;
    const initial = panels(position);
    const area = initial.reduce((sum, panel) => sum + panel.getArea(), 0);
    assert.ok(Math.abs(area - Math.min(aspect, 1 / aspect)) < 1e-6);
    assert.ok(initial.every(panel => panel.getNormal(new Vector3()).z > 0.999));
    const originalUV = uv.array.slice();
    assert.ok(originalUV.every(n => n >= -1e-7 && n <= 1 + 1e-7));
    const edges = ({ a, b, c }) => [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const flat = initial.flatMap(edges);
    for (const time of [0.1, 0.45, 0.8, 1.1, 1.45, 1.78]) {
      fold(time);
      const lengths = panels(position).flatMap(edges);
      assert.ok(lengths.every((edge, i) => Math.abs(edge - flat[i]) < 1e-6));
      assert.deepEqual(uv.array, originalUV);
    }
    // The spine rests on the table with both wings raised above it.
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    assert.ok(min.z >= -0.002 && min.z <= 0 && max.z > 0.1);
    assert.ok(min.y < -0.25 && max.y > 0.25);
    geometry.dispose();
  });
}
