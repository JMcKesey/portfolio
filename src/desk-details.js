import * as T from 'three';
import { batchFixedMeshes } from './batch.js';
import { canvasMap } from './workstation-display.js';
import { buildTodo } from './todo.js';
import { buildFailedPlanes } from './failed-planes.js';

function part(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function glaze() {
  const map = canvasMap(512, 160);
  const c = map.image.getContext('2d');
  const red = c.createLinearGradient(0, 0, 0, 160);
  red.addColorStop(0, '#8c1e22');
  red.addColorStop(0.45, '#bf3231');
  red.addColorStop(0.93, '#891921');
  red.addColorStop(1, '#511218');
  c.fillStyle = red;
  c.fillRect(0, 0, 512, 160);
  c.fillStyle = c.strokeStyle = '#ffebc6';
  c.fillRect(0, 0, 512, 6);
  for (const y of [39, 117]) {
    c.fillRect(0, y, 512, 3);
    for (let i = 0; i < 512; i += 8) c.fillRect(i, y < 80 ? 32 : 124, 4, 3);
  }
  // Eight-pointed winter stars in the band around the cup.
  // Draw the star on the seam in both halves.
  for (let x = 0; x <= 512; x += 128) {
    c.save();
    c.translate(x, 80);
    c.lineWidth = 4;
    c.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      c.stroke(new Path2D('M0 0 L0 30 M-7 18 L0 11 L7 18'));
      c.rotate(Math.PI / 4);
    }
    c.fill(new Path2D('M42 0 L64 -16 L86 0 L64 16 Z M55 0 L64 7 L73 0 L64 -7 Z'), 'evenodd');
    c.restore();
  }
  c.fillStyle = '#240b0747';
  for (let i = 0; i < 970; i++) c.fillRect(Math.random() * 512, 5 + Math.random() * 155, 1.2, 1.2);
  return map;
}

const toppings = [
  [-31, 8, 0.23],
  [9, 23, -0.32],
  [24, -19, 0.17],
];

function chocolate() {
  const map = canvasMap(256, 256);
  const c = map.image.getContext('2d');
  c.scale(2, 2);
  const drink = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  drink.addColorStop(0, '#743820');
  drink.addColorStop(0.8, '#481c0b');
  drink.addColorStop(0.93, '#b96b34');
  drink.addColorStop(1, '#50210e');
  c.fillStyle = drink;
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 550; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 63 - Math.random() ** 2 * 21;
    const x = 64 + Math.cos(a) * r,
      y = 64 + Math.sin(a) * r;
    const size = 0.2 + Math.random() ** 3 * 1.5;
    c.beginPath();
    c.arc(x, y, size, 0, 2 * Math.PI);
    c.fillStyle = '#441f0d91';
    c.fill();
    c.strokeStyle = '#efba7cab';
    c.lineWidth = 0.45;
    c.stroke();
    c.fillStyle = '#fff7d6ab';
    c.fillRect(x - size * 0.55, y - size * 0.55, size * 0.55, size * 0.45);
  }
  // Bake a soft contact shadow around each marshmallow into the drink.
  for (const [x, z] of toppings) {
    const u = 64 + (x * 64) / 73.5,
      v = 64 + (z * 64) / 73.5;
    const shade = c.createRadialGradient(u, v, 12, u, v, 24);
    shade.addColorStop(0, '#200900f0');
    shade.addColorStop(0.38, '#30140872');
    shade.addColorStop(1, '#30140800');
    c.fillStyle = shade;
    c.fillRect(u - 24, v - 24, 48, 48);
  }
  return map;
}

// Both wisps share a single transparent quad and the cabin's existing clock.
function steamMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 st;
      void main() {
        st = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec2 st;
      uniform float time;
      float wisp(float phase) {
        float y = st.y;
        float t = y * (9. + phase) - time * (1.8 + phase * .23) + phase;
        float x = st.x - .5 + .105 * cos(phase) + (.04 + .1 * y) * sin(t);
        x += .035 * cos(2.3 * t + time * .4);
        float spread = .022 + y * .093;
        return exp(-x * x / (spread * spread)) * (.65 + .35 * sin(t * .88 + phase));
      }
      void main() {
        float fade = smoothstep(0., .12, st.y) * (1. - smoothstep(.12, 1., st.y));
        gl_FragColor = vec4(1., .94, .85, .12 * fade * (wisp(0.) + wisp(2.4)));
      }`,
  });
}

function buildMug(parent, register) {
  const cup = new T.Group();
  cup.position.set(0.287, 0, -0.115);
  cup.rotation.y = -0.17;
  // The lathe profile, handle and toppings are specified in millimetres.
  cup.scale.setScalar(0.001);
  parent.add(cup);
  const profile = [
    [0, 0],
    [54, 0],
    [58, 1],
    [60, 5],
    [60, 8],
    [68, 11],
    [75, 18],
    [79, 30],
    [81, 53],
    [82, 132],
    [83, 144],
    [82, 148],
    [80, 150],
    [77, 150],
    [74, 148],
    [73, 144],
    [73, 34],
  ];
  const body = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    48,
  );
  const { uv } = body.attributes;
  for (let i = 0; i < uv.count; i++) {
    const row = i % profile.length;
    uv.setY(i, row >= 12 ? 1 : profile[row][1] / 150);
  }
  part(cup, body, new T.MeshStandardMaterial({ map: glaze(), roughness: 0.28, envMapIntensity: 0.5 }));
  const curve = new T.CatmullRomCurve3(
    [
      [75, 117],
      [99, 121],
      [123, 111],
      [128, 86],
      [121, 61],
      [101, 42],
      [75, 35],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
  );
  const grip = new T.Group();
  cup.add(grip);
  part(
    grip,
    new T.TubeGeometry(curve, 24, 10.8, 10),
    new T.MeshStandardMaterial({
      color: 0xab2927,
      roughness: 0.22,
    }),
  );
  // The surface stays horizontal as the ceramic tilts around it.
  const liquid = new T.Group();
  liquid.position.y = 141;
  cup.add(liquid);
  const cocoa = part(
    liquid,
    new T.CircleGeometry(73.5, 48),
    new T.MeshBasicMaterial({
      map: chocolate(),
    }),
  );
  cocoa.rotation.x = -Math.PI / 2;

  const marshmallows = new T.Group();
  liquid.add(marshmallows);
  const vanilla = new T.MeshStandardMaterial({ color: 0xffedd1, roughness: 0.85 });
  const puff = [
    [0, -12],
    [13, -12],
    [17, -9],
    [17, 8],
    [16.6, 11.5],
    [15.2, 14],
    [13, 15],
    [0, 15.5],
  ];
  for (const [x, z, tilt] of toppings) {
    const g = new T.LatheGeometry(
      puff.map(([r, y]) => new T.Vector2(r, y)),
      24,
    );
    const m = part(marshmallows, g, vanilla, x, 3, z);
    m.rotation.set(tilt, 0, -tilt * 1.1);
  }
  batchFixedMeshes(marshmallows);
  part(grip, new T.CylinderGeometry(83, 78, 150, 16), vanilla, 0, 75).visible = false;
  register('cocoa', grip, 'HOT CHOCOLATE · TAKE A SIP', 'cocoa');

  const map = canvasMap(96, 96);
  const c = map.image.getContext('2d');
  const gradient = c.createRadialGradient(48, 48, 20, 48, 48, 48);
  gradient.addColorStop(0, '#000');
  gradient.addColorStop(0.45, '#0008');
  gradient.addColorStop(1, '#0000');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 96, 96);
  const shadow = part(
    parent,
    new T.PlaneGeometry(0.225, 0.225),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      color: 0x190c0a,
      opacity: 0.8,
    }),
    cup.position.x + 0.005,
    0.0006,
    cup.position.z + 0.004,
  );
  shadow.rotation.x = -Math.PI / 2;
  const steam = part(liquid, new T.PlaneGeometry(175, 218), steamMaterial(), 0, 108, 0);
  steam.rotation.y = 0.17;
  return { cup, cocoa, liquid, steam, shadow };
}

export function buildDeskDetails(bench, height, register) {
  const surface = new T.Group();
  surface.position.y = height;
  bench.add(surface);
  const { cup, cocoa, liquid, steam, shadow } = buildMug(surface, register);
  const readTodo = buildTodo(surface, register);
  const drafts = buildFailedPlanes(bench, register);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rest = cup.position.clone();
  const restYaw = cup.rotation.y;
  const rim = new T.Vector3();
  const offset = new T.Vector3();
  const button = document.querySelector('#sip-cocoa');
  button.disabled = false;
  let sip = null;

  function putDown() {
    if (!sip) return;
    sip = null;
    cup.position.copy(rest);
    cup.rotation.set(0, restYaw, 0, 'YXZ');
    shadow.material.opacity = 0.8;
    liquid.rotation.x = 0;
    cocoa.scale.y = 1;
    button.removeAttribute('aria-busy');
  }

  function drink(time) {
    const { camera, start, level, audio } = sip;
    const t = time - start;
    const ease = T.MathUtils.smootherstep;
    const reducedMotion = reduced.matches;
    const swallow = reducedMotion ? 0 : 0.72;
    if (!sip.heard && t >= swallow && t < swallow + 0.39) {
      audio.playSip();
      sip.heard = true;
    }
    const amount = ease(t, swallow, swallow + 0.39);
    // Take progressively smaller sips as the mug empties.
    liquid.position.y = T.MathUtils.lerp(level, 96, amount * 0.36);
    if (t >= (reducedMotion ? 0.45 : 1.88)) return putDown();
    if (reducedMotion) return;

    const lift = ease(t, 0, 0.78) * (1 - ease(t, 1.1, 1.88));
    const tip = ease(t, 0.49, 0.8) * (1 - ease(t, 1.09, 1.42));
    // At the steepest angle the liquid just reaches the near lip. The
    // horizontal cross section of the tilted cylinder is an ellipse.
    const pitch = tip * Math.atan2(148 - liquid.position.y, 73);
    liquid.rotation.x = -pitch;
    cocoa.scale.y = 1 / Math.cos(pitch);
    shadow.material.opacity = 0.8 * (1 - ease(lift, 0, 0.23));

    // Pivot at the near lip, keeping it steady at mouth height as the
    // handle rises. On phones the sides can extend beyond the viewport.
    const projection = camera.projectionMatrix.elements;
    const depth = Math.max(0.15, 0.062 * projection[5], Math.min(0.224, 0.048 * projection[0]));
    rim.set(-0.004, (-0.67 * depth) / projection[5], -depth);
    rim.applyMatrix4(camera.matrixWorld);
    surface.worldToLocal(rim);
    const yaw =
      Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]) - bench.rotation.y;
    cup.rotation.set(pitch, T.MathUtils.lerp(restYaw, yaw, lift), 0, 'YXZ');
    offset.set(0, 0.15, 0.074).applyQuaternion(cup.quaternion);
    cup.position.lerpVectors(rest, rim.sub(offset), lift);
    cup.position.y += 0.065 * Math.sin(Math.PI * lift);
  }

  return {
    update(time, dt) {
      drafts.update(dt);
      if (!reduced.matches) steam.material.uniforms.time.value = time;
      if (sip) drink(time);
    },
    sip(time, camera, audio) {
      if (sip) return;
      sip = { start: time, camera, audio, level: liquid.position.y, heard: false };
      button.setAttribute('aria-busy', 'true');
    },
    get sipping() {
      return !!sip;
    },
    putDown,
    drafts,
    read(camera, audio) {
      readTodo(camera, audio, reduced);
    },
  };
}
