import * as THREE from 'three';

const { smoothstep, lerp } = THREE.MathUtils;
const PI = Math.PI;

// Coordinates on one half of a sheet. s runs from the nose to the tail,
// v from the spine to the wingtip, z out of the page. Each crease passes
// through the nose. A panel keeps its original UVs throughout every fold.
const creases = [PI / 4, PI / 8, 0.089];
const axes = creases.map((a) => new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
const spine = new THREE.Vector3(1, 0, 0);

function cutPanels(radius) {
  let panels = [
    {
      mask: 0,
      points: [
        [0, 0],
        [1, 0],
        [1, radius],
        [0, radius],
      ],
    },
  ];
  for (const [i, axis] of axes.entries()) {
    const next = [];
    for (const { mask, points } of panels) {
      // Locate this crease on the original sheet by undoing earlier folds.
      const normal = new THREE.Vector3(-axis.y, axis.x, 0);
      for (let j = i - 1; j >= 0; j--) {
        if (mask & (1 << j)) normal.applyAxisAngle(axes[j], PI);
      }
      const distance = ([s, v]) => normal.x * s + normal.y * v;
      for (const side of [-1, 1]) {
        const vertices = [];
        let a = points.at(-1);
        for (const b of points) {
          const da = distance(a) * side;
          const db = distance(b) * side;
          if (da * db < -1e-12) {
            const t = da / (da - db);
            vertices.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
          }
          if (db >= -1e-8) vertices.push(b);
          a = b;
        }
        if (vertices.length >= 3)
          next.push({
            mask: side === 1 ? mask | (1 << i) : mask,
            points: vertices,
          });
      }
    }
    panels = next;
  }
  return panels;
}

export function foldedSheet(aspect) {
  const portrait = aspect < 1;
  const radius = Math.min(aspect, 1 / aspect) / 2;
  const vertices = [];
  const uv = [];
  for (const { points, mask } of cutPanels(radius)) {
    for (const side of [-1, 1]) {
      for (let i = 1; i + 1 < points.length; i++) {
        const triangle = [points[0], points[i], points[i + 1]];
        if (side === 1) triangle.reverse();
        for (const [s, v] of triangle) {
          vertices.push({ s, v, mask, side });
          const t = 0.5 + (side * v) / (2 * radius);
          if (portrait) uv.push(1 - t, 1 - s);
          else uv.push(1 - s, t);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(vertices.length * 3), 3);
  const color = new THREE.BufferAttribute(new Float32Array(vertices.length * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', color);
  const p = new THREE.Vector3();
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();

  function fold(seconds) {
    const keel = smoothstep(seconds, 0.86, 1.37);
    const wings = smoothstep(seconds, 1.1, 1.68);
    for (let i = 0; i < vertices.length; i++) {
      const { s, v, mask, side } = vertices[i];
      const lag = side > 0 ? 0 : 0.105;
      p.set(s, v, 0);
      // Rotate rigid facets around their actual hinges. A small allowance
      // for thickness prevents the three layers of paper from z-fighting.
      if (mask & 1) p.applyAxisAngle(axes[0], (PI - 0.014) * smoothstep(seconds, lag, 0.46 + lag));
      if (mask & 2) p.applyAxisAngle(axes[1], -(PI - 0.035) * smoothstep(seconds, 0.46 + lag, 0.94 + lag));
      if (mask & 4) p.applyAxisAngle(axes[2], -1.28 * wings);
      p.applyAxisAngle(spine, 1.4 * keel);
      position.setXYZ(i, 0.5 - p.x, side * p.y, p.z);
    }
    for (let i = 0; i < vertices.length; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1).sub(a);
      c.fromBufferAttribute(position, i + 2).sub(a);
      const n = b.cross(c).normalize();
      const light =
        0.34 + 0.66 * Math.abs(n.z) + 0.2 * n.y - 0.12 * n.x + wings * (vertices[i].side * 0.13 - 0.05);
      for (let j = i; j < i + 3; j++) color.setXYZ(j, light * 1.21, light, light * 0.77);
    }
    position.needsUpdate = color.needsUpdate = true;
  }
  fold(0);
  return { geometry, fold };
}

function paperMaterial(canvas, side) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (side === THREE.BackSide) {
    map.repeat.x = -1;
    map.offset.x = 1;
  }
  return new THREE.MeshBasicMaterial({ map, vertexColors: true, side });
}

// The desk is already baked into the room's shadow maps. Use a small contact
// shadow that sharpens as the plane comes down instead of rebaking the lights.
function contactShadow(portrait) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  // Draw just the blurred shadow of the wings, offset from the desk lamp.
  const span = portrait ? 19 : 15;
  ctx.shadowOffsetX = 64;
  ctx.shadowColor = 'rgba(34,13,6,.54)';
  ctx.shadowBlur = 8;
  ctx.translate(-64, 32);
  ctx.beginPath();
  ctx.moveTo(55, 0);
  ctx.lineTo(10, -span);
  ctx.lineTo(10, span);
  ctx.closePath();
  ctx.fill();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: new THREE.CanvasTexture(canvas),
    }),
  );
  shadow.rotation.x = -PI / 2;
  return shadow;
}

const takeoff = 1.78;
const glide = 2.15;
const touchdown = takeoff + glide;
const duration = touchdown + 1.45;

export function createPaperFlight({ scene, camera, landing, note, photo, audio }) {
  const rect = note.getBoundingClientRect();
  const aspect = note.width / note.height;
  const { geometry, fold } = foldedSheet(aspect);
  const materials = [paperMaterial(note, THREE.FrontSide), paperMaterial(photo, THREE.BackSide)];
  const plane = new THREE.Mesh(geometry, materials);
  geometry.addGroup(0, geometry.attributes.position.count, 0);
  geometry.addGroup(0, geometry.attributes.position.count, 1);
  plane.frustumCulled = false;
  plane.name = 'Ontario postcard';
  const shadow = contactShadow(aspect < 1);
  // The folded edges are only a few pixels tall in the overview.
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.62, 0.43),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  shadow.visible = false;
  scene.add(plane, shadow);

  // Match the CSS sheet to the camera frustum at the moment of handoff.
  const eye = camera.position.clone(),
    facing = camera.quaternion.clone();
  const scale = 0.285;
  const pixelSize = Math.max(note.clientWidth, note.clientHeight);
  const depth = Math.max(0.36, (scale * innerHeight * camera.projectionMatrix.elements[5]) / (2 * pixelSize));
  const units = (2 * depth) / (camera.projectionMatrix.elements[5] * innerHeight);
  const start = new THREE.Vector3(
    (rect.x + rect.width / 2 - innerWidth / 2) * units,
    (innerHeight / 2 - rect.y - rect.height / 2) * units,
    -depth,
  ).applyMatrix4(camera.matrixWorld);
  const initial = facing
    .clone()
    .multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        (aspect < 1 ? PI / 2 : 0) - PI / 180,
      ),
    );
  // Make room for the nearer wing as the page tips away from the viewer.
  const launchPoint = start
    .clone()
    .add(new THREE.Vector3(0, 0, -Math.max(0.21, depth * 0.27)).applyQuaternion(facing));
  const from = (x, y, z) => launchPoint.clone().add(new THREE.Vector3(x, y, z));
  const near = (x, y, z) => landing.clone().add(new THREE.Vector3(x, y, z));
  const narrow = Math.min(1, camera.aspect);
  const runway = near(-0.034, 0, 0.031);
  const path = new THREE.CatmullRomCurve3([
    launchPoint,
    from(0.35 * narrow, 0.14, -0.49),
    new THREE.Vector3(0.18, 2.07, 2.36),
    new THREE.Vector3(-0.44, 1.81, 1.68),
    new THREE.Vector3(-0.36, 1.5, 0.87),
    near(-0.46, 0.35, 0.56),
    near(-0.21, 0.075, 0.19),
    runway,
  ]);
  const forward = new THREE.Vector3(),
    lateral = new THREE.Vector3(),
    top = new THREE.Vector3();
  const basis = new THREE.Matrix4(),
    rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const cameraTarget = new THREE.Vector3(),
    tracking = new THREE.Quaternion();
  const offset = new THREE.Vector3(0.02, 0.62, 1.08);
  const roll = new THREE.Quaternion();
  const cues = [0.04, 0.52, 0.99, 1.39, takeoff, touchdown];
  let nextCue = 0;
  let elapsed = 0;
  let landed = false;

  function pose(t, u) {
    const release = smoothstep(t, 0.8, takeoff);
    const launch = smoothstep(t, takeoff - 0.45, takeoff + 0.1);
    const end = smoothstep(t, touchdown - 0.28, touchdown);
    const slide = smoothstep(t, touchdown, touchdown + 0.23);
    const bank = (0.67 * Math.cos(u * PI * 2.45) + 0.11 * (1 - launch)) * (1 - end);
    const bounce = Math.sin(slide * PI);
    path.getPointAt(u, plane.position);
    if (t < takeoff) plane.position.lerpVectors(start, launchPoint, smoothstep(t, 0.13, takeoff));
    path.getTangentAt(u, forward);
    if (end > 0) {
      forward.y *= 1 - end;
      forward.normalize();
    }
    if (slide > 0) {
      plane.position.lerp(landing, slide);
      plane.position.y += 0.006 * bounce;
      forward.y = -0.03 * bounce;
      forward.normalize();
    }
    lateral.crossVectors(up, forward).normalize();
    top.crossVectors(forward, lateral);
    rotation.setFromRotationMatrix(basis.makeBasis(forward, lateral, top));
    rotation.multiply(roll.setFromAxisAngle(spine, bank));
    plane.quaternion.slerpQuaternions(initial, rotation, release);
    plane.scale.setScalar(lerp(pixelSize * units, scale, smoothstep(t, 0.15, takeoff)));

    const altitude = plane.position.y - landing.y;
    shadow.visible = altitude < 0.25;
    if (shadow.visible) {
      shadow.position.set(plane.position.x + 0.023, landing.y - 0.0007, plane.position.z + 0.024);
      shadow.material.opacity = 0.98 * (1 - smoothstep(altitude, 0, 0.25));
      shadow.scale.set(0.39 + altitude * 0.24, 0.32 + altitude * 0.24, 1);
      shadow.rotation.set(-PI / 2, 0, Math.atan2(-forward.z, forward.x), 'YXZ');
    }
  }

  function follow(t, u) {
    // Follow the last arc so the landing is readable even on a phone.
    // Leave the normal camera controller's current/goal positions untouched.
    const pullBack = smoothstep(t, touchdown + 0.45, duration);
    const followDistance = smoothstep(u, 0.18, 1);
    cameraTarget.copy(plane.position).add(offset);
    camera.position.lerpVectors(eye, cameraTarget, followDistance);
    tracking.setFromRotationMatrix(basis.lookAt(camera.position, plane.position, up));
    camera.quaternion.slerpQuaternions(facing, tracking, smoothstep(t, takeoff - 0.19, takeoff + 0.33));
    camera.position.lerp(eye, pullBack);
    camera.quaternion.slerp(facing, pullBack);
  }

  function update(dt) {
    elapsed += dt;
    while (nextCue < cues.length && elapsed >= cues[nextCue]) {
      if (nextCue === 4) audio.playPageFlip(1);
      else audio.playPaperTwist(nextCue % 2 ? -1 : 1, nextCue === 5 ? 0.36 : 0.19);
      nextCue++;
    }
    const t = THREE.MathUtils.clamp((elapsed - takeoff) / glide, 0, 1);
    const u = t * t * (2.78 - 1.78 * t);
    if (elapsed <= takeoff + dt) fold(elapsed);
    pose(elapsed, u);
    follow(elapsed, u);
    if (elapsed >= duration) settle();
  }

  function settle() {
    if (landed) return;
    landed = true;
    fold(takeoff);
    pose(duration, 1);
    geometry.computeBoundingSphere();
    plane.frustumCulled = true;
    plane.add(hitbox);
    // The parked plane needs only thumbnail maps. Keep the large bitmaps
    // out of the idle scene and out of WebGL context restoration.
    for (const material of materials) {
      const image = material.map.image;
      const thumbnail = document.createElement('canvas');
      thumbnail.width = 192;
      thumbnail.height = Math.round((192 * image.height) / image.width);
      thumbnail.getContext('2d').drawImage(image, 0, 0, thumbnail.width, thumbnail.height);
      material.map.dispose();
      material.map.image = thumbnail;
      material.map.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(plane, shadow);
    for (const material of [...materials, shadow.material]) {
      material.map.dispose();
      material.dispose();
    }
    geometry.dispose();
    hitbox.material.dispose();
    hitbox.geometry.dispose();
    shadow.geometry.dispose();
  }

  return {
    update,
    settle,
    dispose,
    plane,
    get landed() {
      return landed;
    },
  };
}
