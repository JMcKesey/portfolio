import * as T from 'three';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

// Reuse the cabin's renderer and film pass. Only draw the room during the
// lift and return. A small, defocused copy fills the background while held.
export function createFigureViewer({ figure, composer, roomPass, bloomPass, renderer, audio, reduced }) {
  const { place, toy, shadow } = figure;
  const stage = new T.Scene();
  stage.environment = roomPass.scene.environment;
  stage.environmentIntensity = 0.18;
  stage.environmentRotation.y = 1.35;
  const lens = new T.PerspectiveCamera(24, 1, 0.1, 100);
  const pass = new RenderPass(stage, lens);
  pass.clearDepth = true;
  pass.enabled = false;
  composer.insertPass(pass, composer.passes.indexOf(bloomPass) + 1);
  const item = figure.detail();
  stage.add(item);
  for (const part of item.children) part.castShadow = part.receiveShadow = true;
  stage.add(new T.HemisphereLight(0xf4f7ff, 0xffdfbc, 0.69));
  function light(color, strength, x, y, z) {
    const source = new T.DirectionalLight(color, strength);
    source.position.set(x, y, z);
    stage.add(source);
    return source;
  }
  const key = light(0xffefdd, 2.15, -7, 12, -12);
  key.target = item;
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 36 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 3.5;
  stage.onBeforeRender = () => {
    renderer.shadowMap.needsUpdate = true;
  };
  light(0xd3e3ff, 0.78, 4, 1, 3);
  light(0xd5e5ff, 2.2, 2, 4, -4);

  const snapshot = new T.WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { room: { value: snapshot.texture }, amount: { value: 0 } },
      vertexShader: `varying vec2 vUv;
      void main(){vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.);}`,
      fragmentShader: `uniform sampler2D room;
      uniform float amount;
      varying vec2 vUv;
      void main(){
        vec3 col = textureLod(room, vUv, 4.).rgb;
        gl_FragColor = vec4(col * 0.29, amount);
      }`,
    }),
  );
  backdrop.frustumCulled = false;
  stage.add(backdrop);

  const dialog = document.createElement('dialog');
  dialog.className = 'figure-view';
  dialog.setAttribute(
    'aria-label',
    'Jonathan McKesey’s Notion minifigure. Joined September 2026. Fall 2026 Intern.',
  );
  dialog.setAttribute(
    'aria-description',
    'Drag or use the arrow keys to rotate. Click outside the figure or press Escape to put it back.',
  );
  dialog.innerHTML = '<span>Drag to rotate</span><button type="button">Put figure down</button>';
  document.body.append(dialog);
  const pick = new T.Raycaster();
  const pointer = new T.Vector2();
  const start = new T.Vector3();
  const from = new T.Quaternion();
  const to = new T.Quaternion();
  const angles = new T.Euler(0, 0, 0, 'XYZ');
  let progress = 0,
    returning = false,
    drag = null;
  let yaw, pitch, velocity, size, width, height;
  let dirty = true;
  function putDown() {
    if (!dialog.open) return;
    pass.enabled = false;
    roomPass.enabled = bloomPass.enabled = true;
    toy.visible = true;
    shadow.material.opacity = 0.66;
    snapshot.dispose();
    document.documentElement.classList.remove('holding-figure');
    dialog.close();
  }
  function close() {
    if (returning) return;
    returning = true;
    drag = null;
    velocity = 0;
    dialog.classList.remove('held', 'spinning');
    audio.playBackClick();
  }
  function turn(dx, dy) {
    dialog.classList.add('turned');
    yaw += dx;
    pitch = T.MathUtils.clamp(pitch + dy, -Math.PI / 2, Math.PI / 2);
    dirty = true;
  }
  dialog.querySelector('button').onclick = close;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (!e.key.startsWith('Arrow') || returning) return;
    e.preventDefault();
    velocity = 0;
    const step = Math.PI / 12;
    if (e.key === 'ArrowLeft') turn(-step, 0);
    if (e.key === 'ArrowRight') turn(step, 0);
    if (e.key === 'ArrowUp') turn(0, step);
    if (e.key === 'ArrowDown') turn(0, -step);
  });
  dialog.addEventListener('pointerdown', (e) => {
    if (drag || returning || e.button !== 0 || e.target.closest('button')) return;
    dialog.setPointerCapture(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    pointer.set((2 * x) / width - 1, 1 - (2 * y) / height);
    pick.setFromCamera(pointer, lens);
    drag = {
      id: e.pointerId,
      x,
      y,
      t: e.timeStamp,
      moved: false,
      onToy: pick.intersectObject(item, true).length > 0,
    };
    velocity = 0;
  });
  dialog.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    dialog.classList.add('spinning');
    const angle = (dx * 0.59) / size;
    turn(angle, (dy * 0.41) / size);
    velocity = reduced.matches
      ? 0
      : T.MathUtils.clamp((1000 * angle) / Math.max(10, e.timeStamp - drag.t), -5.5, 5.5);
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.t = e.timeStamp;
  });
  dialog.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return;
    const outside = !drag.moved && !drag.onToy;
    if (e.timeStamp - drag.t > 65) velocity = 0;
    drag = null;
    dialog.classList.remove('spinning');
    if (outside) close();
  });
  dialog.addEventListener('pointercancel', () => {
    drag = null;
    velocity = 0;
    dialog.classList.remove('spinning');
  });
  document.addEventListener('visibilitychange', () => {
    dirty = true;
  });

  function capture(w, h) {
    width = w;
    height = h;
    size = Math.min(w * 0.097, h * 0.079, 107);
    const downscale = 512 / Math.max(w, h);
    snapshot.setSize(Math.round(w * downscale), Math.round(h * downscale));
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(snapshot);
      renderer.render(roomPass.scene, roomPass.camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
    dirty = true;
  }
  return {
    open() {
      if (dialog.open) return;
      dialog.showModal();
      toy.visible = false;
      shadow.material.opacity = 0;
      try {
        capture(innerWidth, innerHeight);
      } catch (error) {
        putDown();
        throw error;
      }
      progress = velocity = 0;
      yaw = -0.115;
      pitch = 0.14;
      drag = null;
      returning = false;
      pass.enabled = true;
      dialog.classList.remove('turned');
      document.documentElement.classList.add('holding-figure');
      dialog.focus({ preventScroll: true });
      audio.playFocusChime();
    },
    putDown,
    update(dt, w, h) {
      if (!dialog.open) return true;
      if (w !== width || h !== height) capture(w, h);
      if (!drag && Math.abs(velocity) > 0.03) {
        turn(velocity * dt, 0);
        velocity *= Math.exp(-dt * 6.7);
      }
      if (!returning && progress === 1 && !dirty) return false;
      dirty = false;
      const delta = reduced.matches ? 1 : dt * (returning ? 2.6 : 2.15);
      progress = T.MathUtils.clamp(progress + (returning ? -delta : delta), 0, 1);
      if (returning && !progress) {
        putDown();
        return true;
      }
      const t = T.MathUtils.smootherstep(progress, 0, 1);
      roomPass.enabled = bloomPass.enabled = progress !== 1;
      pass.clear = !roomPass.enabled;
      if (progress === 1 && !dialog.classList.contains('held')) dialog.classList.add('held');
      backdrop.material.uniforms.amount.value = t;
      shadow.material.opacity = 0.66 * Math.max(0, 1 - t * 5);

      // Keep the first and last frame aligned with the actual desk, including
      // the user's pan, the orientation of the bench and any cabin zoom.
      const camera = roomPass.camera;
      place.getWorldPosition(start);
      const distance = -start.applyMatrix4(camera.matrixWorldInverse).z;
      const initialPixels = (place.scale.x * camera.projectionMatrix.elements[5] * h) / (2 * distance);
      start.applyMatrix4(camera.projectionMatrix);
      place.getWorldQuaternion(from);
      to.copy(camera.quaternion).invert();
      from.premultiply(to);
      to.setFromEuler(angles.set(pitch, yaw, 0));
      lens.aspect = w / h;
      lens.fov = T.MathUtils.lerp(camera.getEffectiveFOV(), 23, t);
      lens.updateProjectionMatrix();
      const halfHeight = 20 / lens.projectionMatrix.elements[5];
      item.position.set(
        start.x * halfHeight * lens.aspect * (1 - t),
        halfHeight * (start.y * (1 - t) + 0.135 * Math.sin(Math.PI * t)),
        -20,
      );
      item.quaternion.slerpQuaternions(from, to, t);
      item.scale.setScalar((2 * halfHeight * T.MathUtils.lerp(initialPixels, size, t)) / h);
      return true;
    },
  };
}
