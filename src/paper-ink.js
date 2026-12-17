import { Matrix4, MathUtils } from 'three';

export function watchPaperScroll(writing, content) {
  // Long entries can scroll on shorter phones. Recheck after rotation and
  // font loading as well as when the user reaches the bottom of the page.
  function updateScrollCue() {
    const remaining = writing.scrollHeight - writing.clientHeight - writing.scrollTop;
    writing.classList.toggle('scrolled', writing.scrollTop > 2);
    writing.classList.toggle('has-more', remaining > 2);
  }
  const observer = new ResizeObserver(updateScrollCue);
  observer.observe(writing);
  observer.observe(content);
  writing.addEventListener('scroll', updateScrollCue, { passive: true });
}

// The paper stays in the scene. Only the ink is drawn at the display's native
// resolution, outside the reduced-resolution WebGL and lens passes.
export function createPaperInk(id, onSize) {
  const page = document.getElementById(id);
  const header = document.querySelector('.hud-top');
  const clip = new Matrix4();
  const tabletop = id === 'frequency-ink' ? new Matrix4().makeRotationX(-Math.PI / 2) : null;
  const writing = page.querySelector('.work-writing');
  if (writing) watchPaperScroll(writing, writing.querySelector('.work-copy'));
  let screenW, screenH, width, height, offset;
  let lastProjectionX;
  let settled = false;

  function size(w, h) {
    if (screenW === innerWidth && screenH === innerHeight && width === Math.round(w) && height === Math.round(h)) return;
    screenW = innerWidth;
    screenH = innerHeight;
    width = Math.round(w);
    height = Math.round(h);
    page.style.width = width + 'px';
    page.style.height = height + 'px';
    page.style.marginLeft = -width / 2 + 'px';
    page.style.marginTop = -height / 2 + 'px';
    onSize?.(width, height);
    settled = false;
  }

  // Size the actual mesh to the reading area so the hit target, creases and
  // shadows travel with the text. Keep the photo side at its original ratio.
  function fit(holder, camera, w, h, depth, ease, back = 1) {
    if (screenW !== innerWidth || screenH !== innerHeight) {
      const top = header.offsetHeight + 12;
      const bottom = innerHeight < 480 ? 16 : 32;
      const available = Math.max(1, innerHeight - top - bottom);
      const card = id === 'postcard-ink';
      const wide = innerWidth > innerHeight || (card && innerWidth >= 600);
      const targetW = Math.min(innerWidth * 0.92, wide ? 660 : 510);
      const ratio = wide ? (card ? 0.65 : 0.85) : (card ? 1.2 : 1.6);
      size(card ? Math.min(targetW, available / ratio) : targetW, Math.min(available, targetW * ratio));
      offset = (top - bottom) / 2;
    }
    const units = 2 * depth / (screenH * camera.projectionMatrix.elements[5]);
    const front = Math.min(width / w, height / h);
    holder.scale.set(
      MathUtils.lerp(1, units * MathUtils.lerp(front, width / w, back), ease),
      MathUtils.lerp(1, units * MathUtils.lerp(front, height / h, back), ease),
      1
    );
    return offset * units;
  }

  function hide() {
    if (!page.hidden) {
      page.hidden = true;
      page.classList.remove('is-readable');
    }
    settled = false;
  }

  // Use the same perspective as the mesh during a flip. The local origin is
  // the centre of the sheet. A negative width reads the reverse of a plane.
  function project(camera, holder, w, h, progress) {
    if (progress <= (tabletop ? 0 : 0.5)) return hide();
    // The viewport, projection and zoom can change on separate frames during
    // rotation. Only the off-centre radio needs to keep tracking the lens.
    const projectionX = camera.projectionMatrix.elements[0];
    if (settled && progress === 1 && (!tabletop || projectionX === lastProjectionX)) return;
    lastProjectionX = projectionX;
    holder.updateWorldMatrix(true, false);
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(holder.matrixWorld);
    if (tabletop) clip.multiply(tabletop);
    const m = clip.elements;
    const depth = m[15];
    if (depth <= 0 || (m[0] * m[5] - m[1] * m[4]) * w < 0) return hide();
    const sx = screenW / 2, sy = screenH / 2;
    const u = w / (width * depth), v = -h / (height * depth);
    const x = m[12] * sx / depth, y = -m[13] * sy / depth;
    settled = progress === 1;
    if (page.hidden) {
      page.hidden = false;
      if (writing) writing.scrollTop = 0;
    }
    page.classList.toggle('is-readable', settled);
    page.style.opacity = String(Math.min(1, tabletop ? progress * 5 : (progress - 0.5) * 4));
    page.style.transform = settled && !tabletop ? `translate(${Math.round(x)}px, ${Math.round(y)}px)` : `matrix3d(
      ${m[0] * sx * u}, ${-m[1] * sy * u}, 0, ${m[3] * u},
      ${m[4] * sx * v}, ${-m[5] * sy * v}, 0, ${m[7] * v},
      0, 0, 1, 0, ${x}, ${y}, 0, 1)`;
  }

  return { page, size, fit, project, hide };
}
