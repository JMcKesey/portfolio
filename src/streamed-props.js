import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Draws a realistic hand-torn strip of painter's tape, masking tape, or scrappy lined paper
 */
function drawTornTapeStrip(ctx, x, y, w, h, tapeKind, seed) {
  const palettes = {
    'painters-blue': { fill: '#5b8cc4', edge: '#3d699c', grain: 'rgba(255,255,255,0.08)', lines: false },
    'masking-cream': { fill: '#dfd2b3', edge: '#b7a681', grain: 'rgba(90,70,40,0.08)', lines: false },
    'masking-warm': { fill: '#e6cfa3', edge: '#ba9f6d', grain: 'rgba(90,65,30,0.08)', lines: false },
    'scrap-lined': { fill: '#eae6dc', edge: '#bdb6a8', grain: 'rgba(60,55,48,0.05)', lines: true },
  };
  const p = palettes[tapeKind] || palettes['masking-cream'];

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((Math.sin(seed * 9.7) * 0.042));
  ctx.translate(-w / 2, -h / 2);

  // Drop shadow where torn tape meets plastic shell
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  // Hand-torn jagged left & right paper edges
  const steps = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  for (let i = 1; i <= steps; i++) {
    const ty = (i / steps) * h;
    const jag = Math.sin(seed * 13.1 + i * 4.7) * 7 - 2;
    ctx.lineTo(w + jag, ty);
  }
  ctx.lineTo(0, h);
  for (let i = steps - 1; i >= 0; i--) {
    const ty = (i / steps) * h;
    const jag = Math.cos(seed * 17.3 + i * 5.3) * 7 + 2;
    ctx.lineTo(jag, ty);
  }
  ctx.closePath();
  ctx.fillStyle = p.fill;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Subtle paper/crepe tape texture inside clip
  ctx.clip();
  for (let i = 0; i < w; i += 5) {
    ctx.fillStyle = i % 10 === 0 ? p.grain : 'rgba(0,0,0,0.03)';
    ctx.fillRect(i, 0, 2, h);
  }
  if (p.lines) {
    // Scrappy ruled notebook lines
    ctx.strokeStyle = 'rgba(78, 128, 190, 0.34)';
    ctx.lineWidth = 2;
    for (let ly = h * 0.28; ly < h; ly += h * 0.32) {
      ctx.beginPath();
      ctx.moveTo(-10, ly);
      ctx.lineTo(w + 10, ly);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = p.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// Pool of 5 distinct authentic Sharpie / felt-tip marker handwriting fonts so every mixtape looks hand-labeled differently!
export const SHARPIE_FONT_POOL = [
  { family: 'Permanent Marker', weight: '400', topSize: 39, topLong: 33, spineSize: 43, spineLong: 36, yOff: 4, spineY: 0, ink: '#141418' },
  { family: 'Rock Salt', weight: '400', topSize: 27, topLong: 22, spineSize: 30, spineLong: 24, yOff: 6, spineY: 2, ink: '#1b1a1f' },
  { family: 'Caveat Brush', weight: '400', topSize: 50, topLong: 42, spineSize: 54, spineLong: 46, yOff: 6, spineY: 2, ink: '#13244a' },
  { family: 'Sedgwick Ave', weight: '400', topSize: 45, topLong: 38, spineSize: 49, spineLong: 41, yOff: 6, spineY: 2, ink: '#191416' },
  { family: 'Gloria Hallelujah', weight: '400', topSize: 37, topLong: 31, spineSize: 41, spineLong: 34, yOff: 5, spineY: 1, ink: '#1f1916' },
];

/**
 * Front Spine Texture (facing viewer when stacked!): Torn Painter's Tape / Scrappy Paper + Varied Sharpie Marker Title!
 */
function createCassetteSpineTexture(spec, seed, anisotropy = 8, markerStyle = SHARPIE_FONT_POOL[0]) {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;

  const isLong = spec.sharpieTitle.length > 10;
  const spineSize = isLong ? markerStyle.spineLong : markerStyle.spineSize;

  function render() {
    ctx.fillStyle = spec.shellColor || '#22201f';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);

    drawTornTapeStrip(ctx, 26, 16, w - 52, h - 32, spec.tapeKind, seed + 3.1);

    ctx.save();
    ctx.translate(w / 2, h / 2 + 15 + markerStyle.spineY);
    ctx.rotate(Math.sin((seed + 3.1) * 9.7) * 0.04);
    ctx.textAlign = 'center';
    ctx.fillStyle = spec.inkColor || markerStyle.ink;
    ctx.font = `${markerStyle.weight} ${spineSize}px "${markerStyle.family}", "Marker Felt", cursive`;
    ctx.shadowColor = 'rgba(12, 12, 16, 0.28)';
    ctx.shadowBlur = 1.6;
    ctx.fillText(spec.sharpieTitle, 0, 0);
    ctx.globalAlpha = 0.56;
    ctx.fillText(spec.sharpieTitle, 1.1, 0.8);
    ctx.restore();

    t.needsUpdate = true;
  }

  render();
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([
      document.fonts.load(`${markerStyle.weight} ${spineSize}px "${markerStyle.family}"`),
      document.fonts.ready,
    ])
      .then(() => render())
      .catch(() => {});
  }

  return t;
}

/**
 * Antique Roman-Numeral Parchment Clock Dial (mounted behind mantel_clock_01_glass
 * so real 3D moving hour, minute, and second hands sync cleanly to user's local time)
 */
export function createAntiqueClockDialTexture(anisotropy = 8) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.5);
  grad.addColorStop(0, '#eee3cc');
  grad.addColorStop(0.75, '#dfd0b2');
  grad.addColorStop(1, '#bda884');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#332920';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 206 : 214;
    const r1 = 230;
    ctx.strokeStyle = isHour ? '#1f1812' : '#4a3d31';
    ctx.lineWidth = isHour ? 4.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#1b1510';
  ctx.font = '700 36px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  romans.forEach((num, idx) => {
    const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
    const r = 166;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(num, 0, 0);
    ctx.restore();
  });

  ctx.strokeStyle = 'rgba(42, 32, 22, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function buildSubsetGeo(geo, tris, triList, pivot = null) {
  const sub = new THREE.BufferGeometry();
  const remap = new Map();
  const usedVerts = [];
  const newIndices = [];
  for (const ti of triList) {
    for (const vi of tris[ti]) {
      let ni = remap.get(vi);
      if (ni === undefined) {
        ni = usedVerts.length;
        remap.set(vi, ni);
        usedVerts.push(vi);
      }
      newIndices.push(ni);
    }
  }
  for (const [attrName, attr] of Object.entries(geo.attributes)) {
    const itemSize = attr.itemSize;
    const Ctor = attr.array.constructor;
    const arr = new Ctor(usedVerts.length * itemSize);
    for (let i = 0; i < usedVerts.length; i++) {
      const oi = usedVerts[i];
      for (let k = 0; k < itemSize; k++) {
        let val = attr.array[oi * itemSize + k];
        if (attrName === 'position' && pivot) val -= pivot[k];
        arr[i * itemSize + k] = val;
      }
    }
    sub.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize, attr.normalized));
  }
  sub.setIndex(newIndices);
  sub.computeBoundingBox();
  sub.computeBoundingSphere();
  return sub;
}

function extractConnectedIslands(geo) {
  const pos = geo.attributes.position;
  const idx = geo.index;
  const triCount = idx.count / 3;

  const posToTris = new Map();
  const tris = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const a = idx.getX(t * 3);
    const b = idx.getX(t * 3 + 1);
    const c = idx.getX(t * 3 + 2);
    tris[t] = [a, b, c];
    for (const vi of tris[t]) {
      const key = `${Math.round(pos.getX(vi) * 10000)},${Math.round(pos.getY(vi) * 10000)},${Math.round(pos.getZ(vi) * 10000)}`;
      let list = posToTris.get(key);
      if (!list) {
        list = [];
        posToTris.set(key, list);
      }
      list.push(t);
    }
  }

  const visited = new Uint8Array(triCount);
  const islands = [];
  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const queue = [t];
    visited[t] = 1;
    const comp = [];
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    while (queue.length) {
      const cur = queue.pop();
      comp.push(cur);
      for (const vi of tris[cur]) {
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
        const neighbors = posToTris.get(key);
        if (neighbors) {
          for (const nxt of neighbors) {
            if (!visited[nxt]) {
              visited[nxt] = 1;
              queue.push(nxt);
            }
          }
        }
      }
    }
    islands.push({ comp, minX, maxX, minY, maxY, minZ, maxZ });
  }
  return { tris, islands };
}

export function splitCassetteButtons(bodyMesh, cassetteButtons, tagInteractive, interactiveTargets) {
  if (!bodyMesh || !bodyMesh.geometry || !bodyMesh.geometry.index) return;
  const geo = bodyMesh.geometry;
  const { tris, islands } = extractConnectedIslands(geo);
  const bodyTris = [];
  const btnIslands = [];

  for (const isl of islands) {
    if (isl.minZ > 0.075 && isl.maxZ > 0.104 && isl.minY > 0.02 && isl.comp.length >= 40 && isl.comp.length <= 70) {
      btnIslands.push({ comp: isl.comp, cx: (isl.minX + isl.maxX) * 0.5 });
    } else {
      bodyTris.push(...isl.comp);
    }
  }

  if (btnIslands.length !== 5) return;
  btnIslands.sort((a, b) => a.cx - b.cx);

  bodyMesh.geometry = buildSubsetGeo(geo, tris, bodyTris);
  const parent = bodyMesh.parent;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const keySpecs = [
    { key: 'pause', id: 'cas-btn-pause', label: 'CASSETTE · PAUSE REELS (❚❚)', actionType: 'cassette-btn', btn: 'pause' },
    { key: 'next', id: 'cas-btn-next', label: 'CASSETTE · NEXT TAPE (►►)', actionType: 'cassette-btn', btn: 'next' },
    { key: 'prev', id: 'cas-btn-prev', label: 'CASSETTE · PREVIOUS TAPE (◄◄)', actionType: 'cassette-btn', btn: 'prev' },
    { key: 'play', id: 'cas-btn-play', label: 'CASSETTE · SPIN REELS (►)', actionType: 'cassette-btn', btn: 'play' },
    { key: 'stop', id: 'cas-btn-stop', label: 'CASSETTE · STOP (■)', actionType: 'cassette-btn', btn: 'stop' },
  ];

  btnIslands.forEach((isl, i) => {
    const spec = keySpecs[i];
    const pivotPos = [isl.cx, 0.036, 0.079];
    const pivot = new THREE.Group();
    pivot.position.set(pivotPos[0], pivotPos[1], pivotPos[2]);

    const keyMesh = new THREE.Mesh(buildSubsetGeo(geo, tris, isl.comp, pivotPos), bodyMesh.material);
    keyMesh.castShadow = true;
    keyMesh.receiveShadow = true;
    pivot.add(keyMesh);

    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.026, 0.034), hitMat);
    hitbox.position.set(0, 0.002, 0.015);
    pivot.add(hitbox);

    tagInteractive(pivot, { id: spec.id, label: spec.label, actionType: spec.actionType, btn: spec.btn });
    interactiveTargets.push(pivot);
    parent.add(pivot);
    cassetteButtons[spec.key].pivot = pivot;
    cassetteButtons[spec.key].baseY = pivotPos[1];
    cassetteButtons[spec.key].baseZ = pivotPos[2];
  });
}

function createPolyHavenTapeDiffTex(spec, seed, markerStyle, polyHavenTapeMesh, maxAnisotropy, tapeDetails) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.scale(0.25, 0.25);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = maxAnisotropy;

  const paletteByKind = {
    'painters-blue': { tape: '#6c91bc', tint: 'rgba(56, 98, 152, 0.42)' },
    'masking-cream': { tape: '#e6d8b4', tint: 'rgba(116, 76, 158, 0.34)' },
    'scrap-lined': { tape: '#e8e0cf', tint: 'rgba(58, 72, 92, 0.38)' },
    'masking-warm': { tape: '#ebd29d', tint: 'rgba(208, 114, 38, 0.22)' },
  };
  const pal = paletteByKind[spec.tapeKind] || paletteByKind['masking-cream'];

  function drawTapeStrip(cx, cy, sw, sh, angle, flipped180) {
    ctx.save();
    ctx.translate(cx, cy);
    if (flipped180) ctx.rotate(Math.PI);
    ctx.rotate(angle);

    ctx.fillStyle = pal.tape;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.5, -sh * 0.48);
    ctx.lineTo(sw * 0.5, -sh * 0.5);
    for (let i = 0; i <= 5; i++) {
      ctx.lineTo(sw * 0.5 - (i % 2 === 0 ? 5 : 0), -sh * 0.5 + (i / 5) * sh);
    }
    ctx.lineTo(-sw * 0.5, sh * 0.5);
    for (let i = 5; i >= 0; i--) {
      ctx.lineTo(-sw * 0.5 + (i % 2 === 0 ? 5 : 0), -sh * 0.5 + (i / 5) * sh);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(24, 16, 10, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const titleFont = markerStyle?.title || '"Permanent Marker", cursive';
    const titleScale = markerStyle?.scale || 1.0;
    const baseSize = spec.sharpieTitle.length > 14 ? 32 : 38;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = spec.inkColor || '#191614';
    ctx.font = `700 ${Math.round(baseSize * titleScale)}px ${titleFont}`;
    ctx.fillText(spec.sharpieTitle, 0, -4);

    ctx.font = `600 18px "Caveat", cursive`;
    ctx.fillStyle = 'rgba(30, 24, 18, 0.72)';
    ctx.fillText(spec.sharpieSub, 0, 22);
    ctx.restore();
  }

  function render() {
    ctx.fillStyle = '#22201e';
    ctx.fillRect(0, 0, 1024, 1024);
    const tapeBaseDiffImg = polyHavenTapeMesh.material.map?.image;
    if (tapeBaseDiffImg) {
      ctx.drawImage(tapeBaseDiffImg, 0, 0, 1024, 1024);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = pal.tint;
    ctx.fillRect(26, 248, 578, 268);
    ctx.fillRect(26, 706, 578, 268);
    ctx.restore();

    const tilt = ((seed * 17) % 1 - 0.5) * 0.04;
    drawTapeStrip(330, 296, 448, 76, tilt, false);
    drawTapeStrip(290, 912, 448, 76, -tilt, true);

    tex.needsUpdate = true;
  }

  render();
  tapeDetails.push(size => {
    tex.dispose();
    cv.width = cv.height = size;
    ctx.scale(size / 1024, size / 1024);
    render();
  });
  if (document.fonts?.status === 'loading') document.fonts.ready.then(render);
  return tex;
}

export function createCassetteMeshBuilder({ polyHavenTapeMesh, tapeW, tapeH, tapeD, maxAnisotropy, tapeDetails }) {
  const shuffledSharpieFonts = [...SHARPIE_FONT_POOL];
  for (let i = shuffledSharpieFonts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledSharpieFonts[i], shuffledSharpieFonts[j]] = [shuffledSharpieFonts[j], shuffledSharpieFonts[i]];
  }

  return function buildCassetteMesh(spec, idx) {
    const g = new THREE.Group();
    const markerStyle = shuffledSharpieFonts[idx % shuffledSharpieFonts.length];

    if (polyHavenTapeMesh && polyHavenTapeMesh.geometry) {
      const customDiff = createPolyHavenTapeDiffTex(spec, idx + 1.3, markerStyle, polyHavenTapeMesh, maxAnisotropy, tapeDetails);
      const baseMat = polyHavenTapeMesh.material;
      const mat = baseMat.clone();
      mat.map = customDiff;
      mat.roughness = 0.72;
      mat.metalness = 0.14;
      mat.needsUpdate = true;

      const shell = new THREE.Mesh(polyHavenTapeMesh.geometry, mat);
      shell.scale.set(tapeW / 0.1005, tapeH / 0.00709, tapeD / 0.06472);
      shell.castShadow = true;
      shell.receiveShadow = true;
      g.add(shell);
    } else {
      const shellMat = new THREE.MeshStandardMaterial({
        color: spec.shellColor,
        roughness: 0.42,
        metalness: 0.08,
      });
      const body = new THREE.Mesh(new RoundedBoxGeometry(tapeW, tapeH, tapeD, 1, 0.003), shellMat);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
    }

    const spineTex = createCassetteSpineTexture(spec, idx + 1.3, maxAnisotropy, markerStyle);
    const spineMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.85, metalness: 0.0 });
    const frontSpine = new THREE.Mesh(new THREE.PlaneGeometry(tapeW * 0.92, tapeH * 0.84), spineMat);
    frontSpine.position.set(0, 0, tapeD / 2 + 0.0008);
    g.add(frontSpine);

    const reels = [];
    for (const rx of [-0.031, 0.031]) {
      const reelG = new THREE.Group();
      reelG.position.set(rx, tapeH / 2 + 0.0005, -0.002);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0068, 0.0068, 0.0016, 6),
        new THREE.MeshStandardMaterial({ color: '#e6dfd3', roughness: 0.38 })
      );
      reelG.add(hub);
      g.add(reelG);
      reels.push(reelG);
    }

    return { group: g, reels };
  };
}

export function splitTelevisionControls(tvRoot, tagInteractive, interactiveTargets) {
  let tvMesh = null;
  tvRoot.traverse((o) => {
    if (o.isMesh && !tvMesh) tvMesh = o;
  });
  if (!tvMesh || !tvMesh.geometry || !tvMesh.geometry.index) {
    return { tvChannelKnobPivot: null, tvVolumeKnobPivot: null, tvPowerBtnPivot: null };
  }

  const geo = tvMesh.geometry;
  const { tris, islands } = extractConnectedIslands(geo);
  const buckets = { body: [], topKnob: [], botKnob: [], pwrBtn: [] };

  for (const isl of islands) {
    if (isl.minZ > 0.194 && isl.minX > 0.185 && isl.maxX < 0.24 && isl.minY > 0.315) {
      buckets.topKnob.push(...isl.comp);
    } else if (isl.minZ > 0.194 && isl.minX > 0.185 && isl.maxX < 0.24 && isl.minY > 0.235 && isl.maxY < 0.295) {
      buckets.botKnob.push(...isl.comp);
    } else if (isl.minZ > 0.188 && isl.minX > 0.235 && isl.maxY < 0.218) {
      buckets.pwrBtn.push(...isl.comp);
    } else {
      buckets.body.push(...isl.comp);
    }
  }

  if (!buckets.topKnob.length || !buckets.botKnob.length) {
    return { tvChannelKnobPivot: null, tvVolumeKnobPivot: null, tvPowerBtnPivot: null };
  }

  tvMesh.geometry = buildSubsetGeo(geo, tris, buckets.body);
  const parent = tvMesh.parent || tvRoot;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const mountControl = (triList, pivotPos, hitRadius, hitDepth, meta) => {
    const pivot = new THREE.Group();
    pivot.position.set(pivotPos[0], pivotPos[1], pivotPos[2]);
    const ctrlMesh = new THREE.Mesh(buildSubsetGeo(geo, tris, triList, pivotPos), tvMesh.material);
    ctrlMesh.castShadow = true;
    ctrlMesh.receiveShadow = true;
    pivot.add(ctrlMesh);

    const hitbox = new THREE.Mesh(new THREE.CylinderGeometry(hitRadius, hitRadius, hitDepth, 16), hitMat);
    hitbox.rotation.x = Math.PI / 2;
    hitbox.position.z = 0.006;
    pivot.add(hitbox);

    tagInteractive(pivot, meta);
    interactiveTargets.push(pivot);
    parent.add(pivot);
    return pivot;
  };

  const tvChannelKnobPivot = mountControl(
    buckets.topKnob,
    [0.21215, 0.34495, 0.202],
    0.036,
    0.028,
    { id: 'tv-knob-channel', label: 'CHANNEL DIAL · NEXT ANIME', actionType: 'tv-channel-knob' }
  );

  const tvVolumeKnobPivot = mountControl(
    buckets.botKnob,
    [0.21215, 0.26495, 0.202],
    0.036,
    0.028,
    { id: 'tv-knob-volume', label: 'VOLUME DIAL · TV AUDIO ON/OFF', actionType: 'tv-volume-knob' }
  );

  let tvPowerBtnPivot = null;
  if (buckets.pwrBtn.length) {
    tvPowerBtnPivot = mountControl(
      buckets.pwrBtn,
      [0.24735, 0.20435, 0.197],
      0.017,
      0.024,
      { id: 'tv-power-btn', label: 'TV POWER · ON / OFF', actionType: 'tv-power-btn' }
    );
  }

  return { tvChannelKnobPivot, tvVolumeKnobPivot, tvPowerBtnPivot };
}

export function buildCrtScreen(tv) {
  const cx = -0.06595;
  const cy = 0.25895;
  const sw = 0.406;
  const sh = 0.313;
  const crtGeo = new THREE.PlaneGeometry(sw, sh, 28, 22);
  const cPos = crtGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const lx = cPos.getX(i);
    const ly = cPos.getY(i);
    const nx = lx / (sw * 0.5);
    const ny = ly / (sh * 0.5);
    const dome = Math.max(0, 1 - nx * nx) * Math.max(0, 1 - ny * ny);
    const z = 0.1726 + 0.0228 * dome;
    cPos.setXYZ(i, cx + lx, cy + ly, z);
  }
  crtGeo.computeVertexNormals();
  crtGeo.computeBoundingBox();
  crtGeo.computeBoundingSphere();

  const crtScreenMat = new THREE.ShaderMaterial({
    uniforms: {
      uScreenTex: { value: tv.backingTexture },
      uTime: { value: 0 },
    },
    transparent: false,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uScreenTex;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        vec3 col = texture2D(uScreenTex, vUv).rgb;
        float scan = 0.8 + 0.2 * sin(vUv.y * 200.0 * 3.14159);
        col *= scan * (1.0 - dot(p, p) * 0.22);
        float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.0);
        col += vec3(0.14, 0.19, 0.24) * fresnel * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const screenMesh = new THREE.Mesh(crtGeo, crtScreenMat);
  const crtScreenAnchor = new THREE.Object3D();
  crtScreenAnchor.position.set(cx, cy, 0.19);
  return { screenMesh, crtScreenMat, crtScreenAnchor };
}
