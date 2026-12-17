import * as THREE from 'three';
import { touchDevice } from './device.js';
import { createPaperInk } from './paper-ink.js';
import { preparePhoto, drawNote } from './postcard-art.js';

function postcardTexture(maxAniso) {
  const cv = document.createElement('canvas');
  cv.width = 1080;
  cv.height = 720;
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  return texture;
}

function createPostcardFrontTexture(maxAniso, queuePaint) {
  const tex = postcardTexture(maxAniso);
  preparePhoto(tex.image, draw => queuePaint(draw, [tex], ['about', 'clock']), () => { tex.needsUpdate = true; });
  return tex;
}

function createPostcardBackTexture({ aboutPostcard }, maxAniso, queuePaint, ink) {
  const tex = postcardTexture(maxAniso);
  if (ink) {
    // On touch devices keep the ink at display resolution outside the WebGL pass.
    const page = ink.page;
    page.querySelector('p').textContent = aboutPostcard.message;
    const surface = page.querySelector('canvas');
    const observer = new ResizeObserver(() => {
      if (!page.clientWidth) return;
      const tall = page.clientHeight > page.clientWidth;
      surface.width = tall ? 960 : 1320;
      surface.height = Math.round(surface.width * page.clientHeight / page.clientWidth);
      drawNote(surface, aboutPostcard, false)(1);
    });
    observer.observe(page);
  }
  queuePaint(() => {
    const cv = tex.image;
    if (!ink && cv.width === 1080) drawNote(cv, aboutPostcard, false)(1);
    else {
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#efdebc';
      ctx.fillRect(0, 0, 1080, 720);
    }
    tex.needsUpdate = true;
  }, [tex], ink ? [] : ['about'], 0.0625);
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
  const frontTex = createPostcardFrontTexture(maxAnisotropy, queuePaint);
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
    cardHolder,
    setPicked,
    toggleFlip,
    isPicked: () => picked,
    isShowingBack: () => flippedToBack,
    getPickAmount: () => pickLerp,
    update,
  };
}
