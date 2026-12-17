import { lidArt, palmRestArt } from './lid-art.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { batchFixedMeshes } from './batch.js';
import { canvasMap, desktop } from './workstation-display.js';

function logo(id) {
  const img = new Image();
  img.src = '/assets/logos/' + id + '.svg';
  return img;
}
const logos = { notion: logo('notion'), lyft: logo('lyft'), intuit: logo('intuit'), verily: logo('verily') };
const plastic = (color, opts = {}) =>
  new T.MeshStandardMaterial({ color, roughness: 0.87, envMapIntensity: 0.28, ...opts });
const unlit = (color, opts = {}) => new T.MeshBasicMaterial({ color, ...opts });
function part(parent, geo, mat, x, y, z) {
  const o = new T.Mesh(geo, mat);
  o.castShadow = !!mat.isMeshStandardMaterial;
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function block(parent, m, x, y, z, w, h, d, r = 0) {
  return part(parent, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
}
function label(p, x, y, z, w, h, paint, angle = 0, logoId = null) {
  const map = canvasMap(512, Math.round((512 * h) / w));
  const ctx = map.image.getContext('2d');
  function repaint() {
    ctx.clearRect(0, 0, map.image.width, map.image.height);
    paint(ctx, map.image.width, map.image.height);
    map.needsUpdate = true;
  }
  repaint();
  if (logoId) logos[logoId].addEventListener('load', repaint);
  const o = part(p, new T.PlaneGeometry(w, h), plastic('#ffffff', { map, alphaTest: 0.3 }), x, y, z);
  o.rotation.z = angle;
  return o;
}
function shade(p, x, z, w, d, alpha) {
  const map = canvasMap(192, 96),
    c = map.image.getContext('2d');
  c.shadowColor = 'black';
  c.shadowBlur = 12;
  c.shadowOffsetX = 192;
  c.fillRect(-174, 16, 156, 64);
  const o = part(
    p,
    new T.PlaneGeometry(w, d),
    unlit('#1b0f08', { map, transparent: true, opacity: alpha, depthWrite: false }),
    x,
    0.001,
    z,
  );
  o.rotation.x = -Math.PI / 2;
}

export function hangStudioPass(lamp, register) {
  // The upper arm ends in a narrow pivot behind the shade. Anchor the loop
  // in the lamp model's coordinates, keeping the card at its real desk scale.
  const hanger = new T.Group();
  lamp.updateMatrix();
  hanger.position.set(0, 0.7078, -0.09).applyMatrix4(lamp.matrix);
  lamp.parent.add(hanger);

  // A folded fabric strap straddles the pivot and tapers into the clip.
  const band = new T.Shape();
  band.moveTo(-0.002, -0.222);
  band.lineTo(-0.009, -0.026);
  band.lineTo(-0.009, -0.003);
  band.quadraticCurveTo(-0.009, 0.003, -0.004, 0.003);
  band.lineTo(0.004, 0.003);
  band.quadraticCurveTo(0.009, 0.003, 0.009, -0.003);
  band.lineTo(0.009, -0.026);
  band.lineTo(0.002, -0.222);
  band.lineTo(0.006, -0.026);
  band.lineTo(0.006, 0);
  band.lineTo(-0.006, 0);
  band.lineTo(-0.006, -0.026);
  band.closePath();
  const strap = new T.ExtrudeGeometry(band, { depth: 0.012, bevelEnabled: false, curveSegments: 4 });
  // Follow the sloping top of the pivot without tilting the hanging sides.
  strap.translate(0, 0, -0.006);
  strap.applyMatrix4(new T.Matrix4().makeShear(0, 0, 0, 0, 0, 0.536));
  part(hanger, strap, plastic('#686b79'), 0, 0, 0);

  const card = new T.Group();
  hanger.add(card);
  card.position.y = -0.308;
  card.rotation.y = 2.26;
  block(card, plastic('#453f39'), 0, 0.078, 0, 0.03, 0.035, 0.007, 0.005);
  block(card, plastic('#90897b'), 0, 0.073, 0.003, 0.025, 0.018, 0.009, 0.003);
  block(card, plastic('#d1cdb8'), 0, 0, 0, 0.114, 0.149, 0.004, 0.002);
  label(
    card,
    0,
    0,
    0.0022,
    0.113,
    0.148,
    (c, w, h) => {
      c.fillStyle = '#fffdf4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1c1c1b';
      c.fillRect(0, h - 84, w, 84);
      c.fillRect(202, 19, 108, 17);
      if (logos.notion.naturalWidth) c.drawImage(logos.notion, 44, 88, 128, 128);
      c.font = 'bold 82px Helvetica';
      c.fillText('Notion', 186, 169);
      c.fillRect(46, 265, 412, 5);
      c.font = 'bold 74px Helvetica';
      c.fillText('Jonathan', 38, 377);
      c.fillText('McKesey', 38, 453);
      c.font = 'bold 34px Menlo';
      c.fillText('ENGINEERING', 44, 535);
      c.fillStyle = 'white';
      c.font = 'bold 41px Menlo';
      c.fillText('INTERN', 178, h - 26);
    },
    0,
    'notion',
  );
  register('studio-pass', hanger, 'NOTION · MY WORK', 'computer', { command: 'notion' });
}

function keyboard(pc, m) {
  const rows = [
    ['~', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'delete'],
    ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
    ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'return'],
    ['shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'shift'],
    ['ctrl', 'alt', '⌘', ' ', '⌘', 'alt', '←', '↓', '↑', '→'],
  ];
  rows.unshift(['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'power']);
  const map = canvasMap(1400, 560),
    ctx = map.image.getContext('2d');
  ctx.fillStyle = '#f7f0db';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Same baseline for every keycap, so the entire legend is one draw call.
  block(pc, m.charcoal, 0, 0.056, 0.191, 0.602, 0.008, 0.238, 0.004);
  for (const [j, row] of rows.entries()) {
    const weights = row.map((k) =>
      k === ' '
        ? 6
        : k === 'shift'
          ? 2.28
          : k === 'delete' || k === 'return'
            ? 1.87
            : k.length > 1 && j !== 0
              ? 1.5
              : 1,
    );
    const unit = 0.58 / weights.reduce((a, b) => a + b, 0);
    const z = j === 0 ? 0.094 : 0.128 + (j - 1) * 0.038;
    let x = -0.29;
    row.forEach((k, i) => {
      const w = unit * weights[i];
      const color =
        k === 'esc' ? m.red : k === 'power' ? m.teal : j === 0 || j === 5 || k.length > 1 ? m.mod : m.key;
      block(pc, color, x + w / 2, 0.062, z, w - 0.003, 0.013, j === 0 ? 0.025 : 0.034, 0.004);
      ctx.font = 'bold ' + (k.length > 2 ? 18 : j === 0 ? 20 : 27) + 'px Menlo,monospace';
      ctx.fillText(
        k,
        ((x + w / 2) / 0.6 + 0.5) * 1400,
        ((z - 0.19) / 0.24 + 0.5) * 560,
        ((w - 0.007) * 1400) / 0.6,
      );
      x += w;
    });
  }
  part(
    pc,
    new T.PlaneGeometry(0.6, 0.24),
    unlit('#fffdef', { map, alphaTest: 0.36 }),
    0,
    0.069,
    0.19,
  ).rotation.x = -Math.PI / 2;
}
function barrel(parent, m, x, y, z, r, w) {
  const o = part(parent, new T.CylinderGeometry(r, r, w, 32), m, x, y, z);
  o.rotation.z = Math.PI / 2;
  return o;
}
function base(pc, m) {
  const add = (mat, ...args) => block(pc, mat, ...args);
  add(m.ink, 0, 0.011, 0.214, 0.604, 0.021, 0.425, 0.01);
  add(m.taupe, 0, 0.027, 0.223, 0.653, 0.036, 0.477, 0.013);
  add(m.ink, 0, 0.038, 0.225, 0.655, 0.008, 0.478, 0.004);
  add(m.cream, 0, 0.047, 0.225, 0.661, 0.02, 0.48, 0.009);
  // A lip for the catch, disk slot, indicator lens and cooling slots.
  add(m.ink, 0, 0.047, 0.463, 0.094, 0.013, 0.005, 0.002);
  add(m.taupe, 0, 0.048, 0.467, 0.072, 0.008, 0.006, 0.002);
  add(m.ink, 0.195, 0.025, 0.462, 0.207, 0.021, 0.006, 0.003);
  add(m.charcoal, 0.189, 0.026, 0.466, 0.17, 0.006, 0.003);
  add(m.caps, 0.286, 0.024, 0.466, 0.016, 0.011, 0.003, 0.001);
  for (let i = 0; i < 12; i++) add(m.ink, -0.288 + 0.009 * i, 0.024, 0.461, 0.004, 0.017, 0.003);
  add(m.ink, -0.126, 0.025, 0.462, 0.041, 0.009, 0.004, 0.002);
  const led = add(unlit('#ff8040'), -0.137, 0.025, 0.465, 0.012, 0.005, 0.003);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) add(m.ink, 0.326 * side, 0.024, 0.066 + i * 0.009, 0.002, 0.018, 0.004);
    add(m.taupe, 0.246 * side, 0.062, 0.008, 0.132, 0.033, 0.064, 0.012);
    barrel(pc, m.ink, 0.244 * side, 0.092, 0, 0.027, 0.139);
    barrel(pc, m.cream, 0.244 * side, 0.092, 0, 0.028, 0.127);
    for (const x of [-0.059, 0.059]) barrel(pc, m.taupe, 0.244 * side + x, 0.092, 0, 0.0285, 0.004);
    for (let i = 0; i < 7; i++) add(m.ink, side * 0.214, 0.057, 0.034 + i * 0.005, 0.138, 0.0014, 0.0023);
    add(m.taupe, side * 0.156, 0.058, 0.035, 0.01, 0.002, 0.053, 0.001);
  }
  keyboard(pc, m);
  // Recessed trackball and sculpted click paddles.
  add(m.taupe, 0, 0.056, 0.377, 0.18, 0.005, 0.12, 0.002);
  add(m.cream, 0, 0.059, 0.377, 0.175, 0.004, 0.115, 0.001);
  function ring(mat, r, y) {
    part(pc, new T.CylinderGeometry(r, r, 0.004, 36), mat, 0, y, 0.369);
  }
  ring(m.ink, 0.046, 0.062);
  ring(m.charcoal, 0.039, 0.064);
  part(pc, new T.SphereGeometry(0.034, 28, 14), plastic('#657689', { roughness: 0.37 }), 0, 0.039, 0.369);
  for (const side of [-1, 1]) {
    add(m.ink, 0.064 * side, 0.061, 0.37, 0.033, 0.005, 0.077, 0.002);
    add(m.caps, 0.064 * side, 0.064, 0.37, 0.029, 0.008, 0.072, 0.003);
    add(m.mod, 0.038 * side, 0.062, 0.422, 0.072, 0.007, 0.016, 0.003);
  }
  const sticker = part(
    pc,
    new T.PlaneGeometry(0.168, 0.168),
    plastic('#ffffff', { map: palmRestArt(), roughness: 0.43, alphaTest: 0.3 }),
    0.221,
    0.0577,
    0.386,
  );
  sticker.rotation.set(-Math.PI / 2, 0, 0.11);
  sticker.castShadow = false;
  return led;
}
function cover(hinge, m, screen) {
  const add = (mat, ...args) => block(hinge, mat, ...args);
  add(m.cream, 0, 0.23, -0.008, 0.66, 0.466, 0.033, 0.015);
  add(m.ink, 0, 0.23, 0.004, 0.659, 0.46, 0.011, 0.005);
  add(m.cream, 0, 0.231, 0.015, 0.66, 0.461, 0.017, 0.008);
  add(m.taupe, 0, 0.244, 0.023, 0.602, 0.407, 0.005, 0.0024);
  add(m.charcoal, 0, 0.244, 0.025, 0.592, 0.398, 0.005, 0.0024);
  const display = part(
    hinge,
    new T.PlaneGeometry(0.58, 0.388),
    unlit('#ffffff', { map: screen.map }),
    0,
    0.244,
    0.0279,
  );
  const weather = part(
    display, display.geometry,
    unlit('#ffffff', { map: screen.motion, transparent: true, depthWrite: false }),
    0, 0, 0,
  );
  weather.raycast = () => {};
  // The cabin already has a frame clock. Skip the animation when the
  // screen is dark, closed, or outside the camera's view.
  display.onBeforeRender = () => {
    if (weather.visible) screen.animate(performance.now());
  };
  // Decals sit on the back of the same lid that carries the display.
  const decal = part(
    hinge,
    new T.PlaneGeometry(0.624, 0.426),
    plastic('#ffffff', {
      map: lidArt(logos),
      // Satin vinyl catches a narrower highlight than the ABS shell.
      roughness: 0.43,
      envMapIntensity: 0.39,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.04,
    }),
    0,
    0.231,
    -0.0251,
  );
  decal.rotation.x = Math.PI;
  decal.castShadow = false;
  add(m.taupe, 0, 0.462, 0, 0.092, 0.006, 0.028, 0.002);
  add(m.ink, 0, 0.458, 0.022, 0.048, 0.005, 0.007, 0.002);
  for (const side of [-1, 1]) {
    add(m.ink, 0.316 * side, 0.426, 0.023, 0.013, 0.023, 0.004, 0.002);
    add(m.ink, 0.316 * side, 0.063, 0.023, 0.013, 0.019, 0.004, 0.002);
    add(m.taupe, 0.317 * side, 0.23, 0.023, 0.005, 0.155, 0.002, 0.001);
    add(m.mod, 0.317 * side, side === -1 ? 0.216 : 0.259, 0.024, 0.01, 0.019, 0.006, 0.002);
  }
  for (let i = 0; i < 4; i++) add(m.ink, -0.15 + i * 0.014, 0.018, 0.023, 0.009, 0.005, 0.003, 0.001);
  batchFixedMeshes(hinge, [display]);
  return { display, weather };
}
export function buildComputer(bench, y, register) {
  const desk = new T.Group();
  desk.position.y = y;
  bench.add(desk);
  const pc = new T.Group();
  const cx = -0.18,
    cz = -0.193;
  desk.add(pc);
  pc.position.set(cx, 0, cz);
  const m = {
    cream: plastic('#d1cdb8'),
    taupe: plastic('#90897b'),
    caps: plastic('#b3af9c'),
    charcoal: plastic('#191b22'),
    ink: plastic('#453f39'),
    mod: plastic('#4b4d58'),
    key: plastic('#30333c'),
    teal: plastic('#207775'),
    red: plastic('#cf4c2e'),
  };
  const led = base(pc, m);
  const hinge = new T.Group();
  hinge.name = 'Laptop hinge';
  hinge.position.set(0, 0.092, 0);
  pc.add(hinge);
  const screen = desktop();
  const { display, weather } = cover(hinge, m, screen);
  batchFixedMeshes(pc, [led]);
  shade(desk, cx, 0.028, 0.884, 0.69, 0.92);
  const glowLight = new T.PointLight('#fff1d5', 0.43, 1.6, 1.5);
  glowLight.position.set(-0.06, 0.8, 0.45);
  desk.add(glowLight);
  register('workstation', pc, 'OPEN DESKTOP', 'computer');
  display.userData.interactive = {
    id: 'desktop-display',
    label: 'OPEN DESKTOP',
    actionType: 'computer',
    display: true,
  };
  const angle = 0.245;
  const screenY = 0.092 + 0.244 * Math.cos(angle) + 0.0279 * Math.sin(angle);
  const screenZ = cz - 0.244 * Math.sin(angle) + 0.0279 * Math.cos(angle);
  const pose = (x, h, z) => bench.localToWorld(new T.Vector3(x, y + h, z));
  const idle = {},
    close = {},
    top = {};
  function view(aspect, focus = false) {
    const out = focus ? close : idle;
    if (out.aspect === aspect) return out;
    out.aspect = aspect;
    const wide = T.MathUtils.smoothstep(aspect, 0.66, 1.52);
    if (focus) {
      const d = Math.max(0.704, 0.618 / (0.828 * aspect));
      out.target = pose(cx, screenY, screenZ);
      out.pos = pose(cx, screenY + d * Math.sin(angle), screenZ + d * Math.cos(angle));
    } else {
      const d = Math.max(1.315, 0.825 / (0.828 * aspect));
      out.target = pose(cx - 0.099 * wide, 0.198, -0.028);
      out.pos = pose(cx - 0.099 * wide + 0.184 * d * wide, 0.494, -0.028 + d);
    }
    return out;
  }
  function approach(aspect) {
    if (top.aspect === aspect) return top;
    top.aspect = aspect;
    const wide = T.MathUtils.smoothstep(aspect, 0.62, 1.43);
    const d = Math.max(1.069, (1.263 - 0.092 * wide) / (0.828 * aspect));
    const x = cx - 0.193 + 0.051 * wide;
    top.target = pose(x, 0.075, 0.109);
    top.pos = pose(x + d * (0.11 + 0.096 * wide), 0.075 + d * 0.813, 0.109 + d * 0.534);
    return top;
  }
  // Opening angles are relative to the hinge, independent of the camera.
  let opened, light;
  function lift(progress) {
    if (opened === progress) return;
    opened = progress;
    hinge.rotation.x = Math.PI / 2 - (Math.PI / 2 + angle) * progress;
  }
  function brightness(next) {
    if (light === next) return;
    light = next;
    led.material.color.set(next > 0.1 ? '#7cffac' : '#ec883d');
    display.material.color.setScalar(0.0003 + 0.8 * next);
    weather.visible = next > 0.01;
    weather.material.color.copy(display.material.color);
    glowLight.intensity = 0.34 + 0.16 * next;
  }
  lift(0);
  brightness(0);
  const right = new T.Vector3(1, 0, 0).transformDirection(bench.matrixWorld);
  return { screen, view, approach, lift, brightness, display, right };
}
