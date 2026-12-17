import * as T from 'three';
import { batchFixedMeshes } from './batch.js';
import { canvasMap } from './workstation-display.js';

const finish = (color, metalness = 0, roughness = 0.48) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
function mesh(parent, geometry, material, x, y, z) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function cord(parent, points, radius, material, segments) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return mesh(parent, new T.TubeGeometry(curve, segments, radius, 5), material, 0, 0, 0);
}

function shadow(parent, map, x, z, width, depth) {
  const mat = new T.MeshBasicMaterial({
    map,
    color: 0x210e09,
    transparent: true,
    depthWrite: false,
  });
  const plane = mesh(parent, new T.PlaneGeometry(width, depth), mat, x, 1, z);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}

// Model in millimetres. Each lead crosses the coil at a different height.
export function buildEarbuds(bench, surface) {
  const buds = new T.Group();
  buds.position.set(-1.08, surface, 0.01);
  buds.scale.setScalar(0.001);
  bench.add(buds);
  const white = finish(0xfffdfa);
  const grey = finish(0xbac0c8);
  const grill = finish(0x35383d);
  const map = canvasMap(320, 400);
  const c = map.image.getContext('2d');
  c.translate(160, 160);
  c.lineCap = 'round';
  c.shadowColor = '#000';
  c.shadowBlur = 6;
  c.globalAlpha = 0.42;
  function wire(path, radius) {
    const cable = cord(buds, path, radius, white, path.length * 5);
    c.beginPath();
    for (const p of cable.geometry.parameters.path.getPoints(path.length * 4)) c.lineTo(p.x + 2, p.z + 2);
    c.lineWidth = 2 * radius;
    c.stroke();
  }
  // A loose 3.5 mm plug stays on the wood when the deck is picked up.
  const plug = new T.Group();
  plug.position.set(45, 6, -58);
  plug.rotation.y = 0.4;
  buds.add(plug);
  function sleeve(x, length, r, mat) {
    mesh(plug, new T.CylinderGeometry(r, r, length, 10), mat, x, 0, 0).rotation.z = Math.PI / 2;
  }
  sleeve(0, 25, 5.7, white);
  sleeve(-16, 10, 3.5, grey);
  sleeve(25, 25, 2.7, finish(0xeac27f, 0.5));
  for (const x of [20, 27, 33]) sleeve(x, 1.7, 2.9, grill);
  c.fillRect(27, -61, 32, 8);

  wire(
    [
      [26, 6, -50],
      [-34, 4, -34],
      [-82, 3, 9],
      [-91, 3, 55],
      [-50, 3, 85],
      [11, 4, 65],
      [57, 3, 31],
      [65, 3, -12],
      [15, 3, -34],
      [-68, 4, -21],
      [-108, 3, 29],
      [-93, 3, 93],
      [-30, 3, 111],
      [22, 4, 97],
      [46, 4, 72],
      [6, 4, 19],
      [-37, 10, -33],
      [-86, 4, -25],
      [-70, 9, 23],
      [-32, 6, 42],
    ],
    2.7,
  );
  mesh(buds, new T.CylinderGeometry(4.8, 4.4, 17, 10), white, -26, 6, 45).quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    new T.Vector3(2, 0, 1).normalize(),
  );
  wire(
    [
      [-20, 6, 48],
      [2, 4, 55],
      [48, 9, 29],
      [85, 3, 48],
      [76, 3, 92],
      [31, 9, 110],
      [-31, 10, 84],
      [-65, 3, 97],
      [-72, 3, 129],
      [-46, 5, 147],
    ],
    2.2,
  );
  wire(
    [
      [-20, 6, 48],
      [4, 9, 89],
      [45, 3, 113],
      [19, 4, 139],
      [-18, 4, 145],
      [-32, 4, 166],
      [7, 5, 190],
      [48, 5, 166],
    ],
    2.2,
  );

  function bud(x, z, dx, dz, tilt) {
    const stem = new T.Vector3(dx, 8, dz);
    function piece(geometry, mat, fraction) {
      return mesh(buds, geometry, mat, x + fraction * dx, 5 + 8 * fraction, z + dz * fraction);
    }
    piece(new T.CylinderGeometry(5.8, 3.7, stem.length(), 10), white, 0.5).quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      stem.normalize(),
    );
    const shell = piece(new T.SphereGeometry(14, 14, 9), white, 1);
    shell.scale.y = 0.78;
    shell.rotation.x = tilt;
    const normal = new T.Vector3(0, 1, 0).applyQuaternion(shell.quaternion);
    for (const [r, h, mat] of [
      [11.8, 7.5, grey],
      [9.8, 9, white],
      [7.9, 9.8, grill],
    ]) {
      const disk = piece(new T.CylinderGeometry(r, r, 2, 16), mat, 1);
      disk.position.addScaledVector(normal, h);
      disk.rotation.x = tilt;
    }
    const port = piece(new T.SphereGeometry(2, 8, 5), grill, 1);
    port.position.x += 13;
    port.scale.z = 1.7;
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(x + dx, z + dz);
    c.lineWidth = 9;
    c.stroke();
    c.beginPath();
    c.arc(x + dx, z + dz, 13, 0, 2 * Math.PI);
    c.fill();
  }
  bud(-46, 147, 42, 18, 0.8);
  bud(48, 166, 43, -17, 0.38);
  shadow(buds, map, 0, 40, 320, 400);
  batchFixedMeshes(buds);
  batchFixedMeshes(plug);
}
