import forestUrl from '../generated/forest.webp';
import * as THREE from 'three';
import { touchDevice } from './device.js';
import { createPaperInk } from './paper-ink.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function drawPencilText(ctx, text, x, y, size = 34, { align = 'left', alpha = 0.92 } = {}) {
  ctx.save();
  ctx.textAlign = align;
  ctx.font = `400 ${size}px "Shadows Into Light", "Caveat", "Bradley Hand", cursive`;
  ctx.fillStyle = `rgba(38, 33, 28, ${alpha})`;
  ctx.fillText(text, x, y);
  ctx.fillStyle = `rgba(68, 60, 52, ${alpha * 0.32})`;
  ctx.fillText(text, x + 0.85, y + 0.5);
  ctx.restore();
}

function wrapParagraphs(ctx, rawText, maxWidth) {
  if (!rawText || !rawText.trim()) return [];
  const paragraphs = String(rawText).split('\n');
  const out = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && cur) {
        out.push(cur);
        cur = word;
      } else {
        cur = test;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

/**
 * Draws the vintage glossy-matte scenic Front Photo side of the mantel postcard
 * using our real alpine twilight forest photo with warm Kodachrome grading & cream borders.
 */
function createPostcardFrontTexture(photoUrl, maxAniso, queuePaint) {
  const w = 1080;
  const h = 720;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  let photoImg = null;

  function render() {
    // 1. Warm cream vintage postcard border stock
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f2e8d4');
    bg.addColorStop(0.55, '#eadcc2');
    bg.addColorStop(1, '#dfd0b2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Inner photo frame rectangle
    const pad = 34;
    const fx = pad;
    const fy = pad;
    const fw = w - pad * 2;
    const fh = h - pad * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();

    if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
      const srcAspect = photoImg.naturalWidth / photoImg.naturalHeight;
      const dstAspect = fw / fh;
      let sx = 0, sy = 0, sw = photoImg.naturalWidth, sh = photoImg.naturalHeight;
      if (srcAspect > dstAspect) {
        sw = photoImg.naturalHeight * dstAspect;
        sx = (photoImg.naturalWidth - sw) * 0.5;
      } else {
        sh = photoImg.naturalWidth / dstAspect;
        sy = (photoImg.naturalHeight - sh) * 0.5;
      }
      ctx.filter = 'contrast(1.06) saturate(1.12) sepia(0.14) brightness(0.95)';
      ctx.drawImage(photoImg, sx, sy, sw, sh, fx, fy, fw, fh);
      ctx.filter = 'none';
    } else {
      const sky = ctx.createLinearGradient(0, fy, 0, fy + fh);
      sky.addColorStop(0, '#1e3552');
      sky.addColorStop(0.55, '#3b5b7a');
      sky.addColorStop(1, '#1c2a30');
      ctx.fillStyle = sky;
      ctx.fillRect(fx, fy, fw, fh);
    }

    // Warm golden-hour Kodachrome bottom gradient for crisp vintage script contrast
    const shade = ctx.createLinearGradient(0, fy + fh * 0.52, 0, fy + fh);
    shade.addColorStop(0, 'rgba(18, 14, 12, 0)');
    shade.addColorStop(1, 'rgba(14, 11, 9, 0.62)');
    ctx.fillStyle = shade;
    ctx.fillRect(fx, fy, fw, fh);

    // Classic vintage postcard script title along the lower-left
    const full = cv.width >= w;
    ctx.save();
    if (full) {
      ctx.shadowColor = 'rgba(12, 8, 5, 0.72)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 3;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f6ebd4';
    ctx.font = '400 84px "Great Vibes", "Caveat", cursive';
    ctx.fillText('Greetings from Ontario', fx + 36, fy + fh - 56);
    ctx.restore();

    // Subtle vintage tracked location caption at bottom-right
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(244, 232, 206, 0.88)';
    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    ctx.fillText('ALPINE STUDY · CANADA', fx + fw - 32, fy + fh - 26);

    ctx.restore();

    // Thin inner dark ink hairline around the photo
    ctx.strokeStyle = 'rgba(66, 48, 30, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx, fy, fw, fh);

    // Subtle tactile paper fiber speckles across entire postcard face (batched by fillStyle)
    const speckles = full ? 2400 : 240;
    ctx.fillStyle = 'rgba(64, 46, 26, 0.035)';
    for (let i = 0; i < speckles; i += 2) {
      ctx.fillRect(hash2(i * 1.3, 4.7) * w, hash2(i * 2.1, 8.9) * h, 2, 1.5);
    }
    ctx.fillStyle = 'rgba(255, 250, 238, 0.05)';
    for (let i = 1; i < speckles; i += 2) {
      ctx.fillRect(hash2(i * 1.3, 4.7) * w, hash2(i * 2.1, 8.9) * h, 2, 1.5);
    }

    // Gentle aged perimeter patina
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.34, w * 0.5, h * 0.5, w * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(54, 36, 18, 0.16)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    tex.needsUpdate = true;
  }

  queuePaint(render, [tex], ['about', 'clock']);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    photoImg = img;
    render();
  };
  img.src = photoUrl;

  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load('400 84px "Great Vibes"'), document.fonts.ready])
      .then(() => render())
      .catch(() => {});
  }

  return tex;
}

/**
 * Draws a crisp stylized Canadian maple leaf icon inside the postage stamp.
 */
function drawMapleLeaf(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / 20, r / 20);
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(3.5, -10);
  ctx.lineTo(9, -12.5);
  ctx.lineTo(7, -5);
  ctx.lineTo(15, -6);
  ctx.lineTo(11, 0.5);
  ctx.lineTo(15, 4);
  ctx.lineTo(6, 5);
  ctx.lineTo(7.5, 10.5);
  ctx.lineTo(1.2, 8.5);
  ctx.lineTo(1.2, 17);
  ctx.lineTo(-1.2, 17);
  ctx.lineTo(-1.2, 8.5);
  ctx.lineTo(-7.5, 10.5);
  ctx.lineTo(-6, 5);
  ctx.lineTo(-15, 4);
  ctx.lineTo(-11, 0.5);
  ctx.lineTo(-15, -6);
  ctx.lineTo(-7, -5);
  ctx.lineTo(-9, -12.5);
  ctx.lineTo(-3.5, -10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPostage(ctx, w) {
  // ---- TOP-RIGHT PERFORATED VINTAGE CANADA STAMP ----
  const sx = w - 166;
  const sy = 50;
  const sw = 112;
  const sh = 132;

  // Cream stamp paper backing with scalloped perforation edge
  ctx.save();
  ctx.fillStyle = '#f5ecd9';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = 'rgba(66, 48, 32, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.setLineDash([]);

  // Crimson vintage engraved inner stamp plate
  ctx.fillStyle = '#8b241f';
  ctx.fillRect(sx + 10, sy + 10, sw - 20, sh - 20);
  ctx.strokeStyle = 'rgba(245, 232, 204, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx + 15, sy + 15, sw - 30, sh - 30);

  ctx.fillStyle = '#f3e5c8';
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('CANADA', sx + sw * 0.5, sy + 34);
  drawMapleLeaf(ctx, sx + sw * 0.5, sy + 70, 22);
  ctx.font = '700 14px ui-monospace, Menlo, monospace';
  ctx.fillText('26¢', sx + sw * 0.5, sy + sh - 22);
  ctx.restore();

  // ---- FADED CIRCULAR POSTMARK CANCELLATION OVER STAMP CORNER ----
  ctx.save();
  ctx.translate(sx - 28, sy + 74);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(42, 46, 54, 0.42)';
  ctx.fillStyle = 'rgba(42, 46, 54, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '700 11px ui-monospace, Menlo, monospace';
  ctx.fillText('ONTARIO, CA', 0, -14);
  ctx.fillText('DEC 2026', 0, 6);
  ctx.fillText('NORTH', 0, 22);

  // 4 classic wavy postal cancellation lines crossing onto the stamp
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const wy = -22 + k * 14;
    ctx.beginPath();
    ctx.moveTo(46, wy);
    ctx.bezierCurveTo(68, wy - 7, 88, wy + 7, 114, wy);
    ctx.bezierCurveTo(132, wy - 6, 146, wy + 6, 160, wy);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the classic divided-back vintage postcard (matte cardstock, perforated CANADA stamp,
 * ONTARIO postmark cancellation, handwritten personal bio on left, factual details on right).
 */
function createPostcardBackTexture(portfolioData, maxAniso, queuePaint, ink) {
  const w = 1080;
  const h = 720;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const { greeting, message: bioMessage } = portfolioData.aboutPostcard;
  const addressLines = [
    'Jonathan McKesey',
    'CS @ Ontario Tech Univ.',
    "SWE Intern · Notion ('26/'27)",
    'Lyft · Verily · Intuit · 42 Macro',
    'Ontario, Canada',
  ];

  if (ink) {
    ink.page.querySelector('h2').textContent = greeting;
    ink.page.querySelector('p').textContent = bioMessage;
    ink.page.querySelector('address').textContent = addressLines.join('\n');
    const stamp = ink.page.querySelector('canvas').getContext('2d');
    stamp.translate(0, -32);
    drawPostage(stamp, 286);
  }

  let fontsRequested = false;
  function render() {
    if (cv.width < w) {
      ctx.fillStyle = '#ebdfc6';
      ctx.fillRect(0, 0, w, h);
      tex.needsUpdate = true;
      return;
    }
    if (!fontsRequested && !ink && typeof document !== 'undefined' && document.fonts) {
      fontsRequested = true;
      Promise.all([
        document.fonts.load('400 40px "Shadows Into Light"'),
        document.fonts.load('700 32px "Cormorant Garamond"'),
        document.fonts.ready,
      ])
        .then(() => { if (cv.width >= w) render(); })
        .catch(() => {});
    }
    // 1. Aged cream cotton-rag postcard stock
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f3ebd8');
    bg.addColorStop(0.55, '#ebdfc6');
    bg.addColorStop(1, '#dfcfb1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle paper fiber speckles
    for (let i = 0; i < 2800; i++) {
      const px = hash2(i * 1.9, 2.3) * w;
      const py = hash2(i * 3.1, 6.7) * h;
      ctx.fillStyle = i % 3 !== 0 ? 'rgba(84, 62, 38, 0.045)' : 'rgba(255, 250, 240, 0.08)';
      ctx.fillRect(px, py, 2, 1.5);
    }

    // Soft edge aging
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, w * 0.68);
    vig.addColorStop(0, 'rgba(255, 252, 244, 0.03)');
    vig.addColorStop(0.78, 'rgba(120, 88, 52, 0.05)');
    vig.addColorStop(1, 'rgba(66, 44, 22, 0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    if (ink) {
      tex.needsUpdate = true;
      return;
    }

    // Outer subtle vintage hairline border
    ctx.strokeStyle = 'rgba(72, 54, 36, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Classic POST CARD vintage header
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(56, 42, 30, 0.82)';
    ctx.font = '700 32px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('P O S T   C A R D', w * 0.5, 68);

    ctx.fillStyle = 'rgba(84, 64, 44, 0.58)';
    ctx.font = '600 13px ui-monospace, Menlo, monospace';
    ctx.fillText('CORRESPONDENCE', w * 0.26, 98);
    ctx.fillText('ADDRESS', w * 0.75, 98);

    // Horizontal top rule & classic center vertical divider
    ctx.strokeStyle = 'rgba(66, 48, 32, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(46, 110);
    ctx.lineTo(w - 46, 110);
    ctx.moveTo(w * 0.525, 110);
    ctx.lineTo(w * 0.525, h - 54);
    ctx.stroke();

    drawPostage(ctx, w);

    // ---- LEFT HALF: CORRESPONDENCE / PERSONAL BIO (LINED FOR EASY READING) ----
    const leftX = 56;
    const leftMaxW = w * 0.525 - leftX - 28;
    const ruleStartY = 176;
    const ruleStepY = 48;
    const ruleCount = 10;

    ctx.strokeStyle = 'rgba(92, 118, 148, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let r = 0; r < ruleCount; r++) {
      const ry = ruleStartY + r * ruleStepY;
      ctx.moveTo(leftX, ry);
      ctx.lineTo(leftX + leftMaxW, ry);
    }
    ctx.stroke();

    // Greeting on line 0
    drawPencilText(ctx, greeting, leftX + 4, ruleStartY - 8, 40, { alpha: 0.96 });

    if (bioMessage.trim()) {
      ctx.save();
      ctx.font = '400 32px "Shadows Into Light", "Caveat", cursive';
      const lines = wrapParagraphs(ctx, bioMessage, leftMaxW - 8);
      ctx.restore();
      const startRow = lines.length > ruleCount - 2 ? 1 : 2;
      const cap = ruleCount - startRow;
      lines.slice(0, cap).forEach((line, i) => {
        if (line) {
          drawPencilText(ctx, line, leftX + 4, ruleStartY + (startRow + i) * ruleStepY - 8, 32, { alpha: 0.94 });
        }
      });
    }

    // ---- RIGHT HALF: CLASSIC POSTCARD ADDRESS LINES (FACTUAL SNAPSHOT) ----
    const rightX = w * 0.525 + 34;
    const rightEndX = w - 54;
    const addrStartY = 278;
    const addrStepY = 70;

    ctx.strokeStyle = 'rgba(72, 54, 36, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < addressLines.length; i++) {
      const ay = addrStartY + i * addrStepY;
      ctx.moveTo(rightX, ay);
      ctx.lineTo(rightEndX, ay);
    }
    ctx.stroke();

    addressLines.forEach((line, i) => {
      const ay = addrStartY + i * addrStepY - 12;
      drawPencilText(ctx, line, rightX + 6, ay, i === 0 ? 38 : 30, { alpha: i === 0 ? 0.96 : 0.88 });
    });

    // Subtle bottom penciled cues
    drawPencilText(ctx, 'click postcard to flip', leftX, h - 36, 24, { alpha: 0.54 });
    drawPencilText(ctx, 'click outside to set down', rightEndX, h - 36, 24, {
      align: 'right',
      alpha: 0.54,
    });

    tex.needsUpdate = true;
  }

  // The back faces the stone chimney on overview; only paint full ink when inspecting About.
  queuePaint(render, [tex], ink ? [] : ['about'], 0.0625);
  return tex;
}

/**
 * Builds the propped-up 3D vintage About postcard resting on the fireplace mantel shelf:
 *  - Front: scenic Kodachrome Ontario alpine postcard
 *  - Back: classic divided-back postcard with Canada stamp, postmark, personal bio & address facts
 *  - Picking it up glides dead-center in front of the camera and flips to the Back Bio;
 *    clicking the held postcard smoothly flips 180° between Front Photo <-> Back Bio!
 */
export function buildAboutPostcard({
  queuePaint,
  hearthGroup,
  portfolioData,
  maxAnisotropy,
  registerInteractive,
}) {
  const cardW = 0.255;
  const cardH = 0.17;
  const cardD = 0.0028;

  // Anchor resting cleanly on the walnut mantel shelf (y = 1.90) leaning slightly against the stone chimney!
  const anchorGroup = new THREE.Group();
  anchorGroup.position.set(0.18, 1.9 + cardH * 0.49, 0.365);
  anchorGroup.rotation.set(-0.21, -0.1, 0, 'YXZ');
  hearthGroup.add(anchorGroup);

  const cardHolder = new THREE.Group();
  anchorGroup.add(cardHolder);

  // Cream deckled cardstock edge core
  const edgeMat = new THREE.MeshStandardMaterial({
    color: '#dfd2b8',
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const cardCore = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, cardD), edgeMat);
  cardCore.castShadow = true;
  cardCore.receiveShadow = true;
  cardHolder.add(cardCore);

  // Front Photo face (+Z)
  const frontTex = createPostcardFrontTexture(forestUrl, maxAnisotropy, queuePaint);
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), frontMat);
  frontPlane.position.z = cardD * 0.5 + 0.0003;
  frontPlane.castShadow = true;
  frontPlane.receiveShadow = true;
  cardHolder.add(frontPlane);

  // Back Bio face (-Z, rotated Math.PI around Y so UVs read naturally un-mirrored!)
  const ink = touchDevice ? createPaperInk('postcard-ink') : null;
  const backTex = createPostcardBackTexture(portfolioData, maxAnisotropy, queuePaint, ink);
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), backMat);
  backPlane.rotation.y = Math.PI;
  backPlane.position.z = -cardD * 0.5 - 0.0003;
  backPlane.castShadow = true;
  backPlane.receiveShadow = true;
  cardHolder.add(backPlane);

  registerInteractive('about-postcard', cardHolder, 'ABOUT POSTCARD · PICK UP & FLIP', 'about-postcard');

  let picked = false;
  let flippedToBack = true; // Shows Back Bio when picked up; click toggles Front Photo <-> Back Bio!
  let pickLerp = 0;
  let flipAngle = 0; // 0 = front facing viewer, Math.PI = back facing viewer

  const tmpInvMat = new THREE.Matrix4();
  const tmpInvQuat = new THREE.Quaternion();
  const tmpTargetWorldPos = new THREE.Vector3();
  const tmpTargetLocalPos = new THREE.Vector3();
  const tmpTiltEuler = new THREE.Euler();
  const tmpTiltQuat = new THREE.Quaternion();
  const tmpAlignFrontQuat = new THREE.Quaternion();
  const tmpFlipQuat = new THREE.Quaternion();
  const tmpIdentityQuat = new THREE.Quaternion();
  const tmpZeroVec = new THREE.Vector3(0, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  function setPicked(isPicked, { showBack = true } = {}) {
    picked = Boolean(isPicked);
    if (picked) {
      flippedToBack = Boolean(showBack);
    } else {
      flippedToBack = false;
    }
  }

  function toggleFlip() {
    if (!picked) {
      picked = true;
      flippedToBack = true;
      return flippedToBack;
    }
    flippedToBack = !flippedToBack;
    return flippedToBack;
  }

  function update(dt, camera, pointerSmooth) {
    const safeDt = Math.min(dt, 0.05);
    const pickGoal = picked ? 1 : 0;
    pickLerp += (pickGoal - pickLerp) * Math.min(1, safeDt * 6.8);
    if (Math.abs(pickGoal - pickLerp) < 0.001) pickLerp = pickGoal;

    const flipGoal = picked && flippedToBack ? Math.PI : 0;
    flipAngle += (flipGoal - flipAngle) * Math.min(1, safeDt * 8.0);
    if (Math.abs(flipGoal - flipAngle) < 0.002) flipAngle = flipGoal;

    const ease = pickLerp * pickLerp * (3 - 2 * pickLerp);
    if (camera && ease > 0.001) {
      anchorGroup.updateWorldMatrix(true, false);
      tmpInvMat.copy(anchorGroup.matrixWorld).invert();
      anchorGroup.getWorldQuaternion(tmpInvQuat).invert();

      const holdDistance = 0.34;
      let offset = 0;
      if (ink) {
        // Change proportions edge-on, so the scenic front keeps its original shape.
        const back = THREE.MathUtils.smoothstep(flipAngle / Math.PI, 0.36, 0.64);
        offset = ink.fit(cardHolder, camera, cardW, cardH, holdDistance, ease, back);
      } else {
        const viewWidth = 2 * holdDistance / camera.projectionMatrix.elements[0];
        const fit = Math.min(1, 0.88 * viewWidth / cardW);
        cardHolder.scale.setScalar(THREE.MathUtils.lerp(1, fit, ease));
      }
      tmpTargetWorldPos.set(0, -offset, -holdDistance).applyMatrix4(camera.matrixWorld);
      tmpTargetLocalPos.copy(tmpTargetWorldPos).applyMatrix4(tmpInvMat);

      const liftArc = Math.sin(ease * Math.PI) * 0.055;
      cardHolder.position.lerpVectors(tmpZeroVec, tmpTargetLocalPos, ease);
      cardHolder.position.y += liftArc;

      // Subtle tactile mouse parallax while holding the postcard
      const px = (pointerSmooth?.x || 0) * 0.08 * ease;
      const py = -(pointerSmooth?.y || 0) * 0.055 * ease;
      tmpTiltEuler.set(py, px, 0, 'YXZ');
      tmpTiltQuat.setFromEuler(tmpTiltEuler);

      tmpAlignFrontQuat.copy(tmpInvQuat).multiply(camera.quaternion).multiply(tmpTiltQuat);
      tmpFlipQuat.setFromAxisAngle(Y_AXIS, flipAngle);
      cardHolder.quaternion
        .slerpQuaternions(tmpIdentityQuat, tmpAlignFrontQuat, ease)
        .multiply(tmpFlipQuat);
      ink?.project(camera, cardHolder, -cardW, cardH, Math.min(ease, flipAngle / Math.PI));
    } else {
      ink?.hide();
      cardHolder.position.set(0, 0, 0);
      cardHolder.quaternion.identity();
      cardHolder.scale.setScalar(1);
    }
  }

  return {
    setPicked,
    toggleFlip,
    isPicked: () => picked,
    isShowingBack: () => flippedToBack,
    getPickAmount: () => pickLerp,
    update,
  };
}
