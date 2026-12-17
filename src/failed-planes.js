import * as T from 'three';
import { inkLine } from './handwriting.js';
import { foldedSheet } from './paper-plane.js';
import { canvasMap } from './workstation-display.js';
import { touchDevice } from './device.js';

const drafts = [
  {
    lines: ['I’m a passionate software', 'engineer who loves solving', 'complex problems...'],
    comment: 'absolutely not.',
    paper: '#fffae9',
    x: -0.76,
    z: 0.55,
    yaw: -0.51,
    length: 0.36,
    fold: 1.7,
    bend: 0.52,
  },
  {
    lines: ['I live and breathe code.'],
    comment: 'I have hobbies. I swear.',
    paper: '#ffe8a4',
    x: -0.37,
    z: 0.29,
    yaw: 3.87,
    length: 0.32,
    fold: 1.19,
    bend: 0,
  },
  {
    lines: ['I like to keep things', 'simple.'],
    comment: 'so I built a whole cabin.',
    paper: '#e6f0f5',
    x: -0.34,
    z: 0.73,
    yaw: 1.37,
    length: 0.32,
    fold: 1.58,
    bend: -0.76,
  },
];
const greeting = 'Hey, I’m Jonathan.';
const rugY = 0.016;
const { smootherstep, lerp } = T.MathUtils;

// Both resolutions use the same UVs. The little sheets on the rug only
// need a thumbnail, and the selected sheet borrows the dialog's canvas.
function writeDraft(canvas, index) {
  const { lines, comment, paper } = drafts[index];
  const c = canvas.getContext('2d');
  c.save();
  c.scale(canvas.width / 1000, canvas.height / 750);
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = paper;
  c.fillRect(0, 0, 1000, 750);
  c.fillStyle = '#46669042';
  for (let y = 99; y < 750; y += 91) c.fillRect(0, y, 1000, 1.8);
  c.fillStyle = '#ba454548';
  c.fillRect(94, 0, 2, 750);

  const blue = '#1b2c42',
    red = '#a23026';
  c.strokeStyle = blue;
  inkLine(c, greeting, 130, 178, 3.55);
  const start = lines.length === 3 ? 269 : 360;
  for (const [i, text] of lines.entries()) {
    c.save();
    c.translate(136 + 3 * Math.sin(i * 9), start + i * 91);
    c.rotate([-0.009, 0.006, -0.012][i]);
    const w = inkLine(c, text, 0, 0, 2.62);
    c.strokeStyle = '#162537cd';
    c.lineWidth = 3.7;
    c.beginPath();
    c.moveTo(-12, -11);
    c.quadraticCurveTo(w * 0.46, -35 + 9 * i, w + 7, -19);
    c.lineTo(w - 42, -22);
    c.quadraticCurveTo(w * 0.61, -13, 19, -25);
    c.stroke();
    c.restore();
  }

  c.strokeStyle = red;
  c.lineWidth = 3.4;
  c.save();
  c.translate(711, 72);
  c.rotate(0.055);
  const labelWidth = inkLine(c, 'draft', 0, 0, 1.97);
  c.translate(labelWidth + 27, 0);
  c.font = '700 53px Caveat, cursive';
  c.fillStyle = red;
  c.fillText('0' + (index + 1), 0, 0);
  c.stroke(new Path2D('M51 -41 C-14 -62 -37 23 34 14 C84 10 71 -54 25 -49'));
  c.restore();

  c.save();
  c.translate(index === 0 ? 346 : 168, 625);
  c.rotate(-0.058);
  const width = inkLine(c, comment, 0, 0, index === 0 ? 3.5 : 2.66, 1.95);
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(width * 0.46, 25);
  c.quadraticCurveTo(width * 0.71, 15, width + 5, 22);
  c.lineTo(width * 0.72, 30);
  c.stroke();
  c.restore();

  if (canvas.width > 200) {
    // A pressed-in ridge and catchlight along the actual center and nose folds.
    for (const angle of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 8, -Math.PI / 8]) {
      c.save();
      c.translate(1000, 375);
      c.rotate(angle);
      const crease = c.createLinearGradient(0, -22, 0, 22);
      crease.addColorStop(0, '#49322000');
      crease.addColorStop(0.46, '#4932201e');
      crease.addColorStop(0.5, '#49322028');
      crease.addColorStop(0.52, '#ffffff86');
      crease.addColorStop(1, '#ffffff00');
      c.fillStyle = crease;
      c.fillRect(-1010, -22, 1010, 44);
      c.restore();
    }
    c.fillStyle = '#5532210e';
    for (let i = 0; i < 3200; i++) c.fillRect((i * 257) % 1000, (i * i * 13.73) % 750, 1.8, 1.4);
  }
  c.restore();
}

function shadowMap() {
  const map = canvasMap(96, 72);
  const c = map.image.getContext('2d');
  c.shadowBlur = 8;
  c.shadowColor = 'black';
  c.fill(new Path2D('M10 13 L85 36 10 59Z'));
  return map;
}

function addScrap(bench) {
  // Crinkle the paper at shared corners, keeping the facets sharp.
  const geometry = new T.IcosahedronGeometry(0.065, 2);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const r = 0.87 + 0.23 * Math.sin(x * 171 + y * 371 + z * 270);
    points.setXYZ(i, x * r, y * r * 0.88, z * r);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const scrap = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: 0xfff3db, roughness: 1 }));
  scrap.position.set(-0.66, rugY - geometry.boundingBox.min.y, 0.21);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.059, 12),
    new T.MeshBasicMaterial({
      color: 0x1b0e06,
      transparent: true,
      depthWrite: false,
      opacity: 0.49,
    }),
  );
  shadow.position.set(scrap.position.x, rugY, scrap.position.z);
  shadow.rotation.x = -Math.PI / 2;
  bench.add(shadow, scrap);
}

function makePlane(bench, register, shade, index) {
  const draft = drafts[index];
  const { geometry, fold } = foldedSheet(4 / 3);
  fold(draft.fold, draft.bend);
  const thumbnail = canvasMap(160, 120);
  writeDraft(thumbnail.image, index);
  const plane = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map: thumbnail,
      vertexColors: true,
      side: T.DoubleSide,
      color: 0xaeb4bf,
    }),
  );
  plane.position.set(draft.x, rugY, draft.z);
  plane.rotation.set(-Math.PI / 2, draft.yaw, 0, 'YXZ');
  plane.scale.setScalar(draft.length);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(draft.length * 1.34, draft.length),
    new T.MeshBasicMaterial({
      map: shade,
      color: 0x1b0e06,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  shadow.position.set(draft.x + 0.012, rugY - 0.001, draft.z + 0.018);
  shadow.quaternion.copy(plane.quaternion);
  bench.add(shadow, plane);

  // An edge-on wing can be just a few pixels high on a phone. Leave space
  // between the targets so neighboring planes are still picked separately.
  const hit = new T.Mesh(new T.BoxGeometry(0.91, 0.68, 0.36), plane.material);
  if (!touchDevice) hit.scale.set(0.93, 0.8, 0.76);
  hit.position.z = 0.1;
  hit.visible = false;
  plane.add(hit);
  register('failed-plane-' + index, plane, 'DISCARDED DRAFT · UNFOLD', 'draft', { draftIndex: index });
  return {
    plane,
    shadow,
    thumbnail,
    fold,
    draft,
    rest: plane.position.clone(),
    rotation: plane.quaternion.clone(),
  };
}

export function buildFailedPlanes(bench, register) {
  addScrap(bench);
  const shade = shadowMap();
  const planes = drafts.map((_, i) => makePlane(bench, register, shade, i));
  document.querySelector('#draft-shortcuts').replaceChildren(
    ...planes.map((_, i) => {
      const shortcut = document.createElement('button');
      shortcut.type = 'button';
      shortcut.value = String(i);
      shortcut.textContent = 'Unfold draft ' + (i + 1);
      return shortcut;
    }),
  );
  const dialog = document.querySelector('#draft-view');
  const button = dialog.querySelector('button');
  const sheet = dialog.querySelector('canvas');
  const target = new T.Vector3();
  const facing = new T.Quaternion();
  const arc = new T.Vector3(-0.088, 0.54, 0.6);
  const white = new T.Color(0xffffff);
  const tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 90);
  let held = null;

  // Draw the paper at native resolution once it is facing the reader. Only
  // the trip to and from the floor needs a moving WebGL mesh.
  function pose(progress) {
    const { plane, shadow, rest, rotation, draft, fold, camera } = held;
    const lift = smootherstep(progress, 0, 0.94);
    const flat = smootherstep(progress, 0.29, 1);
    const depth = 0.56;
    target.set(0, 0, -depth).applyMatrix4(camera.matrixWorld);
    bench.worldToLocal(target);
    bench.getWorldQuaternion(facing).invert().multiply(camera.quaternion).multiply(tilt);
    // Swing clear of the desk and lift the nose toward the center of the view.
    plane.position.lerpVectors(rest, target, lift).addScaledVector(arc, Math.sin(Math.PI * lift));
    plane.quaternion.slerpQuaternions(rotation, facing, smootherstep(progress, 0.12, 0.89));
    const width = ((button.offsetWidth / innerWidth) * 2 * depth) / camera.projectionMatrix.elements[0];
    // Leave room for the wingtips as the sheet spreads on narrow screens.
    const clearance = 1 - 0.17 * Math.sin(Math.PI * flat);
    plane.scale.setScalar(lerp(draft.length, width, flat) * clearance);
    plane.material.color.setHex(0xaeb4bf).lerp(white, lift);
    fold(draft.fold * (1 - flat), draft.bend);
    shadow.material.opacity = 0.52 * (1 - smootherstep(progress, 0, 0.18));
  }

  function reset() {
    if (!held) return;
    const { plane, thumbnail, texture } = held;
    pose(0);
    plane.material.map = thumbnail;
    plane.visible = true;
    texture.dispose();
    sheet.width = sheet.height = 0;
    dialog.classList.remove('reading');
    held = null;
    dialog.close();
  }

  function returnDraft() {
    if (!held || held.returning) return;
    held.audio.playPaperTwist(-1, 0.36);
    held.returning = true;
    held.plane.visible = true;
    dialog.classList.remove('reading');
    if (held.reduced) reset();
  }

  dialog.oncancel = (e) => {
    e.preventDefault();
    returnDraft();
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  // Ignore the synthetic click following the pointerup that opened the dialog.
  let pressed = false;
  dialog.onpointerdown = () => {
    pressed = true;
  };
  dialog.onpointercancel = () => {
    pressed = false;
  };
  dialog.onclick = (e) => {
    if (pressed || e.detail === 0) returnDraft();
  };

  return {
    open(index, camera, audio, reduced) {
      if (held) return;
      const { lines, comment } = drafts[index];
      sheet.width = touchDevice ? 1080 : 1440;
      sheet.height = sheet.width * 0.75;
      writeDraft(sheet, index);
      const texture = new T.CanvasTexture(sheet);
      texture.colorSpace = T.SRGBColorSpace;
      held = { ...planes[index], texture, camera, audio, reduced, progress: 0, returning: false };
      held.plane.material.map = texture;
      pressed = false;
      dialog.setAttribute('aria-label', 'Discarded draft ' + (index + 1));
      dialog.setAttribute('aria-description', [greeting, 'Crossed out.', ...lines, comment].join(' '));
      dialog.showModal();
      dialog.focus({ preventScroll: true });
      audio.playPaperTwist(1, 0.4);
    },
    update(dt) {
      if (!held) return;
      const speed = held.returning ? -1 / 0.68 : 1 / 0.95;
      const p = (held.progress = held.reduced ? 1 : T.MathUtils.clamp(held.progress + speed * dt, 0, 1));
      if (p === 0 && held.returning) return reset();
      if (p === 1) {
        held.plane.visible = false;
        dialog.classList.add('reading');
      } else pose(p);
    },
    reset,
  };
}
