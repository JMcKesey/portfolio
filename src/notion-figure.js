import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasMap } from './workstation-display.js';
import { batchFixedMeshes } from './batch.js';

// All the printing shares one transparent atlas, including the back and the record label.
function printing() {
  const map = canvasMap(1024, 512);
  const c = map.image.getContext('2d');
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillStyle = '#101113';
  c.font = '500 60px Arial, sans-serif';
  c.fillText('Jonathan McKesey', 522, 82);
  const logo = new Image();
  logo.onload = () => {
    c.drawImage(logo, 40, 33, 90, 90);
    map.needsUpdate = true;
  };
  logo.src = '/assets/logos/notion.svg';

  c.fillStyle = '#fff';
  c.font = '54px Arial, sans-serif';
  for (const [text, y] of [
    ['Joined', 210],
    ['September 2026', 269],
    ['Fall 2026', 361],
    ['Intern', 420],
  ]) {
    c.fillText(text, 256, y, 470);
  }

  // Round, outlined lettering on the back of the jacket.
  c.save();
  c.translate(530, 176);
  c.fillStyle = '#e91c15';
  c.fillRect(0, 0, 210, 210);
  c.translate(22, 104);
  c.transform(1, 0, -0.25, 1, 0, 0);
  c.lineCap = c.lineJoin = 'round';
  const letters = new Path2D(
    'M4 -26 V26 H24 M67 -26 H44 V26 H67 M44 0 H62 M117 -15 Q117 -30 101 -26 Q85 -25 85 -1 V11 Q85 31 105 26 Q118 24 118 2 H107 M138 -9 Q138 -28 152 -28 Q168 -28 168 -9 V9 Q168 28 152 28 Q138 28 138 9 Z',
  );
  for (const [width, color] of [
    [41, '#ffd61b'],
    [31, '#121214'],
    [18, '#fff'],
  ]) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(letters);
  }
  c.restore();

  c.save();
  c.translate(882, 288);
  c.beginPath();
  c.arc(0, 0, 108, 0, 2 * Math.PI);
  c.fillStyle = '#f4a227';
  c.fill();
  c.clip();
  c.fillStyle = '#ea4539';
  c.fillRect(-110, 51, 220, 58);
  c.fillStyle = '#ffd142';
  c.fillRect(-55, -61, 110, 101);
  c.fillRect(-29, -75, 58, 22);
  c.lineWidth = 5;
  c.strokeStyle = '#2d1916';
  c.fillStyle = '#201210';
  for (const x of [-25, 25]) {
    c.beginPath();
    c.ellipse(x, -24, 6, 9, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.arc(0, -15, 32, 0.24 * Math.PI, 0.76 * Math.PI);
  c.stroke();
  c.restore();
  return map;
}

// One unit is the pitch between adjacent studs. The origin is the centre of
// the whole keepsake so the base and figure turn together in the viewer.
function model(map, detailed) {
  const group = new T.Group();
  const plastic = (color, roughness = 0.28) => new T.MeshStandardMaterial({ color, roughness });
  const white = plastic(0xf5f5f1);
  const blue = plastic(0x034bc5);
  const black = plastic(0x10121b, 0.24);
  const rubber = plastic(0x23242a, 0.44);
  const skin = plastic(0x995534, 0.36);
  const gold = plastic(0xfad82b);
  const print = new T.MeshStandardMaterial({ map, alphaTest: 0.4, roughness: 0.4 });
  const n = detailed ? 40 : 12;

  function part(mat, geometry, x, y, z) {
    const o = new T.Mesh(geometry, mat);
    o.position.set(x, y - 3.65, z);
    group.add(o);
    return o;
  }
  function box(mat, x, y, z, w, h, d, r = 0) {
    const geom = r && detailed ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
    return part(mat, geom, x, y, z);
  }
  function cylinder(mat, x, y, z, r, h, sides = n) {
    return part(mat, new T.CylinderGeometry(r, r, h, sides), x, y, z);
  }
  function span(mat, a, b, r) {
    const start = new T.Vector3(...a);
    const end = new T.Vector3(...b);
    const middle = start.clone().lerp(end, 0.5);
    const o = cylinder(mat, ...middle.toArray(), r, start.distanceTo(end), detailed ? 24 : 9);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize());
    return o;
  }
  function lathe(mat, x, y, z, profile, segments = n) {
    const path = profile.map((p) => new T.Vector2(...p));
    return part(mat, new T.LatheGeometry(path, segments), x, y, z);
  }
  function decal(x, y, z, w, h, u, v, width, height) {
    const geometry = new T.PlaneGeometry(w, h);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < 4; i++) {
      uv.setXY(i, (u + uv.getX(i) * width) / 1024, 1 - (v + (1 - uv.getY(i)) * height) / 512);
    }
    return part(print, geometry, x, y, z);
  }
  function stud(mat, x, y, z) {
    if (detailed) {
      lathe(
        mat,
        x,
        y,
        z,
        [
          [0.3, 0],
          [0.3, 0.18],
          [0.294, 0.211],
          [0.276, 0.22],
          [0, 0.22],
        ],
        22,
      );
    } else cylinder(mat, x, y + 0.11, z, 0.3, 0.22, 9);
  }

  // Rear rails, the open channel underneath, and the studded white plate.
  for (const z of [-1.5, -0.5, 1.5]) {
    if (!detailed) {
      box(white, 0, 0.6, z, 8, 1.2, 0.994);
      continue;
    }
    // Hollow brick undersides with moulded ribs and clutch pins.
    box(white, 0, 1.126, z, 8, 0.148, 0.994, 0.01);
    for (const sign of [-1, 1]) {
      box(white, 0, 0.54, z + sign * 0.419, 8, 1.08, 0.156, 0.01);
      box(white, sign * 3.92, 0.54, z, 0.16, 1.08, 0.702, 0.01);
    }
    for (let i = -3; i <= 3; i++) {
      lathe(
        white,
        i,
        0,
        z,
        [
          [0.105, 1.1],
          [0.105, 0.035],
          [0.154, 0.035],
          [0.154, 1.1],
        ],
        18,
      );
      if (i % 2 === 0) box(white, i, 0.61, z, 0.047, 0.92, 0.708);
    }
  }
  box(white, 0, 1.4, 0, 8, 0.4, 4, 0.021);
  decal(0, 0.6, 2.001, 8, 1.2, 0, 0, 1024, 154);
  for (let x = -3.5; x < 4; x++) {
    stud(white, x, 1.6, -1.5);
    if (x > 0) stud(white, x, 1.6, -0.5);
  }
  for (const z of [-0.5, 0.5, 1.5]) box(black, -2, 1.8, z, 3.997, 0.4, 0.998, 0.022);
  for (const x of [-3.5, -0.5]) stud(black, x, 2, 0.5);
  box(blue, 2, 2.8, 1, 4, 2.4, 2, 0.028);
  decal(2, 2.8, 2.001, 4, 2.4, 0, 162, 512, 307);
  for (const x of [0.5, 1.5]) for (const z of [0.5, 1.5]) stud(blue, x, 4, z);

  // The small record on the blue brick.
  lathe(
    black,
    3,
    4,
    1,
    [
      [0.88, 0],
      [0.88, 0.23],
      [0.975, 0.28],
      [0.98, 0.35],
      [0.945, 0.396],
      [0, 0.396],
    ],
    detailed ? 60 : 20,
  );
  if (detailed) {
    for (const radius of [0.52, 0.61, 0.71, 0.795, 0.87]) {
      lathe(
        black,
        3,
        4.396,
        1,
        [
          [radius + 0.009, 0],
          [radius, 0.005],
          [radius - 0.009, 0],
        ],
        56,
      );
    }
  }
  const label = decal(3, 4.398, 1, 0.956, 0.956, 768, 174, 228, 228);
  label.rotation.set(-Math.PI / 2, 0, -0.44);
  cylinder(black, 3, 4.402, 1, 0.063, 0.01, 14);

  const x = -2,
    z = 0.5;
  const pitch = detailed ? 24 : 10;
  // Boots, hip bar and the two recessed holes on the back of each leg.
  for (const dx of [-0.5, 0.5]) {
    const leg = x + dx;
    if (detailed) {
      const shape = new T.Shape();
      shape.moveTo(-0.475, 0);
      shape.lineTo(0.475, 0);
      shape.lineTo(0.475, 1.74);
      shape.lineTo(-0.475, 1.74);
      shape.closePath();
      for (const y of [0.45, 1.35]) {
        const hole = new T.Path();
        hole.absarc(0, y, 0.295, 0, 2 * Math.PI, true);
        shape.holes.push(hole);
      }
      const geo = new T.ExtrudeGeometry(shape, {
        depth: 0.53,
        bevelSegments: 2,
        bevelThickness: 0.014,
        bevelSize: 0.014,
        curveSegments: 12,
      });
      part(black, geo, leg, 2.015, 0.024);
      box(black, leg, 2.875, 0.73, 0.98, 1.75, 0.42, 0.03);
    } else box(black, leg, 2.875, z, 0.98, 1.75, 0.92);
    box(black, leg, 2.249, 1.032, 0.98, 0.498, 0.35, 0.034);
    cylinder(black, leg, 3.54, z, 0.49, 0.97, pitch).rotation.z = Math.PI / 2;
  }
  box(black, x, 3.86, z, 1.98, 0.32, 1, 0.049);
  const torso = box(black, x, 4.78, z, 1.98, 1.56, 1, 0.056);
  const positions = torso.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setX(i, positions.getX(i) * (1 - 0.158 * (positions.getY(i) + 0.78)));
  }
  box(gold, x, 4.105, z, 1.922, 0.061, 1.008, 0.012);
  cylinder(black, x, 5.565, z, 0.44, 0.18);
  box(gold, x, 5.52, z, 0.63, 0.035, 1.003);
  decal(x, 4.866, -0.004, 1.22, 1.22, 530, 176, 210, 210).rotation.y = Math.PI;
  if (detailed) {
    box(rubber, x, 4.84, 1.003, 0.035, 1.36, 0.009);
    box(white, x - 0.35, 5.1, 1.005, 0.24, 0.066, 0.009);
    box(rubber, x + 0.35, 4.89, 1.005, 0.38, 0.028, 0.009);
  }
  // The grip is the shared origin for the wrist, fingers and umbrella.
  // The palm points back toward the sleeve, perpendicular to the shaft.
  const grip = new T.Vector3(x - 1.265, 4.015, 1.362);
  const tilt = -0.365;
  const shaft = new T.Vector3(Math.cos(tilt), Math.sin(tilt), 0);
  const up = new T.Vector3(-shaft.y, shaft.x, 0);
  const palm = up.clone().multiplyScalar(0.8).setZ(-0.6);
  const gripRadius = 0.15;
  for (const side of [-1, 1]) {
    const shoulder = [x + side * 0.814, 5.208, 0.5];
    const elbow = [x + side * 1.148, 4.733, 0.52];
    const cuff = side < 0 ? grip.clone().addScaledVector(palm, 0.53).toArray() : [x + 1.233, 4.222, 0.807];
    for (const point of [shoulder, elbow])
      part(black, new T.SphereGeometry(0.32, pitch, pitch / 2), ...point);
    span(black, shoulder, elbow, 0.32);
    span(black, elbow, cuff, 0.317);
    if (side < 0) {
      span(skin, cuff, grip.clone().addScaledVector(palm, 0.265).toArray(), 0.17);
      // A C-shaped clip with a cylindrical bore through the full width of the hand.
      const bevel = detailed ? 0.06 : 0;
      const fingerRadius = 0.104 - bevel;
      const middle = gripRadius + 0.104;
      const angle = 0.58;
      const dx = middle * Math.cos(angle);
      const dy = -middle * Math.sin(angle);
      const clip = new T.Shape();
      clip.absarc(0, 0, middle + fingerRadius, -angle, Math.PI + angle, false);
      clip.absarc(-dx, dy, fingerRadius, Math.PI + angle, 2 * Math.PI + angle, false);
      clip.absarc(0, 0, gripRadius + bevel, Math.PI + angle, -angle, true);
      clip.absarc(dx, dy, fingerRadius, Math.PI - angle, 2 * Math.PI - angle, false);
      clip.closePath();
      const depth = 0.38 - 2 * bevel;
      const fingers = new T.ExtrudeGeometry(clip, {
        depth,
        curveSegments: detailed ? 16 : 5,
        bevelEnabled: detailed,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 3,
      });
      fingers.translate(0, 0, -depth / 2);
      const across = new T.Vector3().crossVectors(palm, shaft);
      part(skin, fingers, ...grip.toArray()).setRotationFromMatrix(
        new T.Matrix4().makeBasis(across, palm, shaft),
      );
      continue;
    }
    span(skin, cuff, [x + side * 1.252, 4.009, 0.968], 0.194);
    const hand = part(
      skin,
      new T.TorusGeometry(0.259, 0.112, detailed ? 12 : 6, detailed ? 40 : 14, 4.75),
      x + side * 1.25,
      3.977,
      1.04,
    );
    hand.scale.z = 1.75;
    hand.rotation.set(-0.22, side * 0.22, -0.81);
  }

  // Black racing helmet with an open visor, moulded brow and chin guard.
  cylinder(skin, x, 6.19, z, 0.607, 1.014, n);
  const rim = [
    [0.56, 0.04],
    [0.663, 0.08],
    [0.749, 0.203],
    [0.754, 0.347],
    [0.735, 0.39],
    [0.59, 0.39],
  ];
  const chin = lathe(black, x, 5.57, z, rim, n);
  const vertices = chin.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const front = Math.max(0, vertices.getZ(i));
    vertices.setZ(i, vertices.getZ(i) + 0.42 * front * front);
  }
  const cheeks = [
    [0.601, 0.19],
    [0.735, 0.19],
    [0.775, 0.65],
    [0.782, 1.04],
    [0.6, 1.04],
    [0.601, 0.19],
  ];
  part(
    black,
    new T.LatheGeometry(
      cheeks.map((p) => new T.Vector2(...p)),
      n,
      1.01,
      2 * Math.PI - 2.02,
    ),
    x,
    5.57,
    z,
  );
  lathe(
    black,
    x,
    5.57,
    z,
    [
      [0.53, 0.975],
      [0.76, 0.975],
      [0.79, 1.024],
      [0.783, 1.151],
      [0.726, 1.316],
      [0.63, 1.467],
      [0.496, 1.594],
      [0.341, 1.677],
      [0.161, 1.727],
      [0, 1.74],
    ],
    detailed ? 56 : 16,
  );
  for (const side of [-1, 1]) {
    cylinder(black, x + side * 0.759, 6.39, z + 0.043, 0.14, 0.074, pitch).rotation.z = Math.PI / 2;
    if (detailed)
      cylinder(rubber, x + side * 0.8, 6.39, z + 0.043, 0.082, 0.017, pitch).rotation.z = Math.PI / 2;
    const eye = part(black, new T.SphereGeometry(0.066, pitch, 8), x + side * 0.229, 6.328, z + 0.562);
    eye.scale.set(0.95, 1.2, 0.22);
    eye.rotation.y = side * 0.39;
  }
  const smile = part(black, new T.TorusGeometry(0.231, 0.022, 6, 14, 1.62), x, 6.324, z + 0.602);
  smile.rotation.z = -Math.PI / 2 - 0.81;

  // The hook meets the shaft tangentially just outside the hand.
  const hookRadius = 0.295;
  const bend = grip.clone().addScaledVector(shaft, -0.38).addScaledVector(up, hookRadius);
  const arc = Math.PI + 0.2;
  const hook = part(black, new T.TorusGeometry(hookRadius, 0.089, 8, pitch, arc), ...bend.toArray());
  hook.rotation.z = tilt - Math.PI / 2 - arc;
  const end = bend
    .clone()
    .addScaledVector(shaft, Math.sin(0.2) * hookRadius)
    .addScaledVector(up, Math.cos(0.2) * hookRadius);
  part(black, new T.SphereGeometry(0.089, 10, 6), ...end.toArray());
  const handle = lathe(
    black,
    ...grip.toArray(),
    [
      [0.089, -0.38],
      [0.089, -0.31],
      [gripRadius, -0.255],
      [gripRadius, 0.25],
      [0.091, 0.285],
      [0.076, 2.7],
      [0, 2.7],
    ],
    pitch,
  );
  handle.rotation.z = tilt - Math.PI / 2;
  const fold = lathe(
    rubber,
    ...grip.toArray(),
    [
      [0.085, 0.285],
      [0.205, 0.83],
      [0.258, 1.58],
      [0.234, 1.96],
      [0.138, 2.41],
      [0.074, 2.5],
    ],
    detailed ? 24 : 8,
  );
  fold.rotation.z = handle.rotation.z;
  if (detailed) {
    const ribs = fold.geometry.attributes.position;
    for (let i = 0; i < ribs.count; i++) {
      if (Math.floor(i / 6) % 2) continue;
      ribs.setX(i, ribs.getX(i) * 0.833);
      ribs.setZ(i, ribs.getZ(i) * 0.833);
    }
    fold.geometry.computeVertexNormals();
  }
  batchFixedMeshes(group);
  return group;
}

export function buildNotionFigure(bench, surface, register) {
  const ink = printing();
  const place = new T.Group();
  const unit = 0.019;
  place.position.set(-0.657, surface + 3.65 * unit, -0.035);
  place.rotation.y = 0.26;
  place.scale.setScalar(unit);
  bench.add(place);
  const toy = model(ink, false);
  place.add(toy);
  // Keep gaps between the arms, feet and sign easy to tap at desk scale.
  const target = new T.Mesh(new T.BoxGeometry(8, 4.4, 4), toy.children[0].material);
  target.position.y = -1.45;
  target.visible = false;
  toy.add(target);
  register('notion-figure', toy, 'NOTION MINIFIGURE · PICK UP', 'notion-figure');

  const map = canvasMap(192, 128);
  const c = map.image.getContext('2d');
  c.shadowBlur = 10;
  c.shadowColor = 'black';
  c.fillRect(23, 26, 146, 76);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(11, 7.4),
    new T.MeshBasicMaterial({
      color: 0x2b1305,
      transparent: true,
      opacity: 0.66,
      map,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.594;
  place.add(shadow);
  return { place, toy, shadow, detail: () => model(ink, true) };
}
