import * as THREE from 'three';
import { touchDevice } from './device.js';
import { createPaperInk } from './paper-ink.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Draws a tactile torn yellow/cream Sharpie frequency cheat-sheet taped next to the shortwave radio,
 * listing all 5 live frequencies (Email, GitHub, LinkedIn, X, OTU Ring) so visitors know where to tune
 * without any sidebar UI.
 */
function createFrequencySheetTexture(stations, maxAniso, queuePaint) {
  const w = 640;
  const h = 512;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  let lifted = false;

  function render() {
    // 1. Warm aged yellow notepad / index-card scrap base
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f0dea0');
    g.addColorStop(0.55, '#e8cf83');
    g.addColorStop(1, '#dac06e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Organic paper fiber speckles (batched by fillStyle; lighter on overview LOD)
    const speckles = cv.width < w ? 240 : 1600;
    ctx.fillStyle = 'rgba(84, 60, 20, 0.05)';
    for (let i = 0; i < speckles; i += 2) {
      ctx.fillRect(hash2(i, 2.1) * w, hash2(i, 7.9) * h, 2, 1.5);
    }
    ctx.fillStyle = 'rgba(255, 252, 228, 0.08)';
    for (let i = 1; i < speckles; i += 2) {
      ctx.fillRect(hash2(i, 2.1) * w, hash2(i, 7.9) * h, 2, 1.5);
    }

    // Subtle faint ruled notepad lines
    ctx.strokeStyle = 'rgba(104, 118, 138, 0.24)';
    ctx.lineWidth = 1.4;
    const rowStart = 138;
    const rowStep = 66;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const y = rowStart + i * rowStep + 14;
      ctx.moveTo(32, y);
      ctx.lineTo(w - 32, y);
    }
    ctx.stroke();

    // Translucent piece of masking tape across top-center holding the scrap to the console
    ctx.save();
    ctx.translate(w * 0.5, 22);
    ctx.rotate(-0.03);
    ctx.fillStyle = 'rgba(248, 242, 224, 0.62)';
    ctx.fillRect(-98, -18, 196, 38);
    ctx.strokeStyle = 'rgba(140, 120, 86, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-98, -18, 196, 38);
    ctx.restore();

    if (lifted) {
      tex.needsUpdate = true;
      return;
    }

    // At overview distance this slip occupies ~20px on the console table; sketch
    // the header and frequency lines cheaply and paint full Sharpie copy on focus.
    if (cv.width < w) {
      ctx.fillStyle = '#1f1814';
      ctx.fillRect(150, 68, w - 300, 14);
      ctx.fillStyle = '#9e211b';
      ctx.fillRect(148, 95, w - 296, 4);
      for (let idx = 0; idx < stations.length; idx++) {
        const y = rowStart + idx * rowStep;
        ctx.fillStyle = '#9c201a';
        ctx.fillRect(46, y - 10, 74, 14);
        ctx.fillStyle = '#201915';
        ctx.fillRect(236, y - 10, 190 + (idx % 3) * 42, 14);
      }
      tex.needsUpdate = true;
      return;
    }

    // Handwritten Sharpie header: "FREQUENCIES"
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1f1814';
    ctx.font = '700 46px "Caveat", "Permanent Marker", cursive';
    ctx.fillText('SHORTWAVE FREQS', w * 0.5, 86);
    // Quick Sharpie underline
    ctx.strokeStyle = '#9e211b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(148, 98);
    ctx.quadraticCurveTo(w * 0.5, 102, w - 148, 96);
    ctx.stroke();
    ctx.restore();

    // 5 handwritten frequency rows (MHz in crimson Sharpie on left, station name in dark Sharpie on right)
    stations.forEach((st, idx) => {
      const y = rowStart + idx * rowStep;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9c201a';
      ctx.font = '700 40px "Caveat", "Shadows Into Light", cursive';
      ctx.fillText(`${st.mhz.toFixed(1)}`, 44, y + 6);

      ctx.fillStyle = 'rgba(42, 32, 24, 0.5)';
      ctx.font = '600 24px ui-monospace, Menlo, monospace';
      ctx.fillText('MHz', 132, y + 4);

      // Drawn Sharpie arrow avoids system fallback font lookup for '→' on initial paint.
      ctx.strokeStyle = '#201915';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(198, y - 6);
      ctx.lineTo(222, y - 6);
      ctx.moveTo(215, y - 12);
      ctx.lineTo(222, y - 6);
      ctx.lineTo(215, y);
      ctx.stroke();

      ctx.fillStyle = '#201915';
      ctx.font = '700 42px "Caveat", "Shadows Into Light", cursive';
      ctx.fillText(st.sheetLabel, 236, y + 6);
    });

    // Subtle bottom scribble hint
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(44, 34, 24, 0.58)';
    ctx.font = '700 26px "Caveat", cursive';
    ctx.fillText('(click a frequency or spin the dial)', w - 34, h - 18);

    // Gentle edge patina
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, w * 0.66);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(72, 48, 16, 0.16)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    tex.needsUpdate = true;
  }

  queuePaint(render, [tex], touchDevice ? [] : ['links']);
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load('700 44px "Caveat"'), document.fonts.ready])
      .then(() => { if (cv.width >= w) render(); })
      .catch(() => {});
  }

  return {
    tex,
    setLifted(value) {
      if (lifted === value) return;
      lifted = value;
      render();
    },
  };
}

/**
 * Places a realistic taped Sharpie frequency cheat-sheet right on the wooden console beside
 * the Poly Haven shortwave transceiver, with 5 individually clickable 3D frequency rows!
 */
export function buildRadioFrequencySheet({
  queuePaint,
  consoleGroup,
  consoleTopY,
  portfolioData,
  maxAnisotropy,
  registerInteractive,
}) {
  const stations = [
    ...portfolioData.socials.map((s) => ({
      id: s.id,
      mhz: parseFloat(s.freq),
      sheetLabel: s.id === 'x' ? 'X / Twitter' : s.label,
    })),
    {
      id: 'otu',
      mhz: parseFloat(portfolioData.webring.freq),
      sheetLabel: 'OTU Webring',
    },
  ];

  const sheetW = 0.22;
  const sheetH = 0.176;

  // Positioned cleanly on the console tabletop right beside the left side of the shortwave radio!
  const anchorGroup = new THREE.Group();
  anchorGroup.position.set(0.04, consoleTopY + 0.0025, 0.14);
  anchorGroup.rotation.y = 0.09;
  consoleGroup.add(anchorGroup);

  const sheetHolder = new THREE.Group();
  anchorGroup.add(sheetHolder);

  // Subtly curled paper geometry so corners gently lift 1-2mm off the oak console
  const geo = new THREE.PlaneGeometry(sheetW, sheetH, 12, 10);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = x / sheetW + 0.5;
    const v = z / sheetH + 0.5; // 0 = top taped edge, 1 = bottom edge
    const curl = Math.pow(Math.max(0, v - 0.25), 2.1) * (0.0022 + Math.pow(Math.abs(u - 0.5) * 2, 1.8) * 0.0042);
    pos.setY(i, curl);
  }
  geo.computeVertexNormals();

  const ink = touchDevice ? createPaperInk('frequency-ink') : null;
  const sheet = createFrequencySheetTexture(stations, maxAnisotropy, queuePaint);
  const sheetMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: sheet.tex,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.12,
    })
  );
  sheetMesh.receiveShadow = true;
  sheetMesh.castShadow = true;
  sheetHolder.add(sheetMesh);

  // 5 individually clickable invisible row hitboxes aligned directly to the handwritten frequency lines!
  // Reuse the transparent mapped MeshBasicMaterial variant so compileAsync avoids an extra opaque basic shader.
  const hitMat = new THREE.MeshBasicMaterial({ map: sheet.tex, transparent: true, visible: false });
  const rowStepZ = (66 / 512) * sheetH;
  const rowStartZ = (138 / 512 - 0.5) * sheetH;
  const hitGeo = new THREE.PlaneGeometry(sheetW * 0.92, rowStepZ * 0.92);

  stations.forEach((st, idx) => {
    if (ink) {
      const row = document.createElement('li');
      const frequency = document.createElement('b');
      frequency.textContent = st.mhz.toFixed(1);
      row.append(frequency, '→  ' + st.sheetLabel);
      ink.page.querySelector('ol').append(row);
    }
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.rotation.x = -Math.PI / 2;
    hit.position.set(0, 0.006, rowStartZ + idx * rowStepZ);
    sheetHolder.add(hit);
    registerInteractive(
      `radio-freq-${st.id}`,
      hit,
      `TUNE ${st.mhz.toFixed(1)} MHz · ${st.sheetLabel.toUpperCase()}`,
      'radio-freq-preset',
      { mhz: st.mhz, stationId: st.id }
    );
  });

  // Base sheet click enters Contact radio station if clicked from Cabin Overview
  registerInteractive('radio-sheet', sheetMesh, 'FREQUENCY SHEET · SHORTWAVE CONTACT', 'station', {
    station: 'links',
  });

  // Smooth pick-up animation: lets the camera arrive at the console first, then gently lifts the sheet into your left hand!
  let picked = false;
  let pickDelay = 0;
  let pickT = 0; // linear 0..1 progress driven at controlled duration, eased with cubic-in-out

  const tmpInvMat = new THREE.Matrix4();
  const tmpInvQuat = new THREE.Quaternion();
  const tmpCamLocalPos = new THREE.Vector3();
  const tmpTargetWorldPos = new THREE.Vector3();
  const tmpTargetLocalPos = new THREE.Vector3();
  const tmpTiltEuler = new THREE.Euler();
  const tmpTiltQuat = new THREE.Quaternion();
  const tmpTargetLocalQuat = new THREE.Quaternion();
  const tmpIdentityQuat = new THREE.Quaternion();
  const tmpZeroVec = new THREE.Vector3(0, 0, 0);
  const FLAT_TO_FACING_QUAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

  function setPicked(isPicked) {
    const next = Boolean(isPicked);
    if (next && !picked) {
      // Wait briefly while the camera glides over to the radio console before lifting the paper off the desk
      pickDelay = 0.52;
    } else if (!next) {
      pickDelay = 0;
    }
    picked = next;
  }

  function update(dt, camera, pointerSmooth) {
    const safeDt = Math.min(dt, 0.05);
    if (picked) {
      if (pickDelay > 0) {
        pickDelay = Math.max(0, pickDelay - safeDt);
      } else {
        pickT = Math.min(1, pickT + safeDt / 0.78);
      }
    } else {
      pickT = Math.max(0, pickT - safeDt / 0.48);
    }

    // Smooth cubic ease-in-out (starts & ends at zero velocity — completely gentle and unhurried!)
    const ease = pickT < 0.5 ? 4 * pickT * pickT * pickT : 1 - Math.pow(-2 * pickT + 2, 3) / 2;
    if (camera && ease > 0.001) {
      anchorGroup.updateWorldMatrix(true, false);
      tmpInvMat.copy(anchorGroup.matrixWorld).invert();
      anchorGroup.getWorldQuaternion(tmpInvQuat).invert();

      // Hold the Sharpie frequency sheet cleanly on the LEFT side of the viewport, above #radio-hud and clear of the radio!
      const stacked = camera.aspect < 1.1;
      const viewHeight = 2 * 0.54 / camera.projectionMatrix.elements[5];
      if (ink) {
        sheet.setLifted(true);
        const width = stacked ? Math.min(innerWidth * 0.74, innerHeight * 0.36, 380)
          : Math.min(innerWidth * 0.42, innerHeight * 0.64, 390);
        const height = Math.min(width * 0.8, innerHeight * (stacked ? 0.27 : 0.425));
        ink.size(width, height);
        const units = viewHeight / innerHeight;
        sheetHolder.scale.set(
          THREE.MathUtils.lerp(1, units * width / sheetW, ease), 1,
          THREE.MathUtils.lerp(1, units * height / sheetH, ease)
        );
        const top = stacked ? Math.max(100, innerHeight * 0.27 - height / 2) : innerHeight * 0.17;
        tmpCamLocalPos.set(stacked ? 0 : -0.205, viewHeight / 2 - units * (top + height / 2), -0.54);
      } else {
        const fit = stacked ? Math.min(viewHeight * camera.aspect * 0.72 / sheetW, viewHeight * 0.25 / sheetH) : 1;
        sheetHolder.scale.setScalar(THREE.MathUtils.lerp(1, fit, ease));
        if (stacked) tmpCamLocalPos.set(0, viewHeight * 0.23, -0.54);
        else tmpCamLocalPos.set(-0.205, 0.055, -0.54);
      }
      tmpTargetWorldPos.copy(tmpCamLocalPos).applyMatrix4(camera.matrixWorld);
      tmpTargetLocalPos.copy(tmpTargetWorldPos).applyMatrix4(tmpInvMat);

      const liftArc = Math.sin(ease * Math.PI) * 0.065;
      sheetHolder.position.lerpVectors(tmpZeroVec, tmpTargetLocalPos, ease);
      sheetHolder.position.y += liftArc;

      // Natural slight inward angle as if held in your left hand while tuning the radio on the right
      const px = (pointerSmooth?.x || 0) * 0.045 * ease;
      const py = -(pointerSmooth?.y || 0) * 0.035 * ease;
      tmpTiltEuler.set(py, (stacked ? 0 : 0.14) + px, -0.025, 'YXZ');
      tmpTiltQuat.setFromEuler(tmpTiltEuler);

      tmpTargetLocalQuat
        .copy(tmpInvQuat)
        .multiply(camera.quaternion)
        .multiply(tmpTiltQuat)
        .multiply(FLAT_TO_FACING_QUAT);
      sheetHolder.quaternion.slerpQuaternions(tmpIdentityQuat, tmpTargetLocalQuat, ease);
      ink?.project(camera, sheetHolder, sheetW, sheetH, ease);
    } else {
      if (ink) {
        ink.hide();
        sheet.setLifted(false);
      }
      sheetHolder.scale.setScalar(1);
      sheetHolder.position.set(0, 0, 0);
      sheetHolder.quaternion.identity();
    }
  }

  return {
    sheetGroup: anchorGroup,
    stations,
    setPicked,
    getPickAmount: () => easeFromT(pickT),
    update,
  };
}

function easeFromT(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
