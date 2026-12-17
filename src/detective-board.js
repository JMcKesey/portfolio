import * as THREE from 'three';
import { touchDevice } from './device.js';
import { createPaperInk } from './paper-ink.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Deterministic paper crumple displacement field (0 at pin spot top-center, gentle organic creases & corner curl).
 */
function sampleCrumpleHeight(u, v, seed) {
  // u in [0, 1] (left -> right), v in [0, 1] (bottom -> top)
  // Distance from top-center pushpin anchor (0.5, 0.90) so paper stays pinned flush under the pushpin!
  const dx = u - 0.5;
  const dy = v - 0.9;
  const pinDist = Math.hypot(dx, dy);
  const pinMask = Math.min(1, pinDist * 2.6);

  // Soft diagonal paper fold ridges & subtle crumple dimples
  const fold1 = Math.sin((u * 3.8 + v * 2.9) * Math.PI + seed * 1.7) * 0.0028;
  const fold2 = Math.cos((u * 6.2 - v * 5.1) * Math.PI + seed * 3.1) * 0.0018;
  const fold3 = Math.sin((u * 10.4 + v * 8.7) * Math.PI + seed * 5.3) * 0.0009;

  // Natural gravity lift & curl on the bottom corners
  const botCurl = Math.pow(Math.max(0, 1 - v), 2.1) * (0.0045 + Math.pow(Math.abs(u - 0.5) * 2, 1.8) * 0.009);
  return Math.max(0, (fold1 + fold2 + fold3 + 0.0038) * pinMask + botCurl);
}

/**
 * Builds a subdivided crumpled paper mesh with real 3D crease folds & curled bottom corners.
 */
function createCrumpledPaperGeometry(w, h, seed) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / w + 0.5;
    const v = y / h + 0.5;
    const z = sampleCrumpleHeight(u, v, seed);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the matching back-side crumpled paper mesh offset slightly behind the front face,
 * with horizontally mirrored UVs so when the paper flips 180° around Y, penciled back notes
 * read cleanly left-to-right and right-side-up.
 */
function createCrumpledPaperBackGeometry(frontGeo) {
  const geo = frontGeo.clone();
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, pos.getZ(i) - 0.0007);
    uv.setX(i, 1 - uv.getX(i));
  }
  const index = geo.index;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function drawBackPencilText(ctx, text, x, y, size = 34, { align = 'left', alpha = 0.92 } = {}) {
  ctx.save();
  ctx.textAlign = align;
  ctx.font = `400 ${size}px "Shadows Into Light", "Caveat", "Bradley Hand", cursive`;
  ctx.fillStyle = `rgba(40, 35, 30, ${alpha})`;
  ctx.fillText(text, x, y);
  ctx.fillStyle = `rgba(68, 60, 52, ${alpha * 0.32})`;
  ctx.fillText(text, x + 0.85, y + 0.5);
  ctx.restore();
}

function wrapBackParagraphs(ctx, rawText, maxWidth) {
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

function workNotes(spec, workEntry) {
  const orgTitle = workEntry?.displayOrg || spec.displayName;
  const roleSubtitle =
    workEntry?.period && workEntry.period !== 'Previously' && workEntry.period !== 'Software'
      ? `${workEntry.role} · ${workEntry.period}`
      : spec.roleLine.toLowerCase();
  const notesText = workEntry?.backNotes || '';
  return { orgTitle, roleSubtitle, notesText };
}

/**
 * Renders the matte lined back side of each pinned work experience sheet in #2 graphite pencil,
 * ready for Jonathan's personal notes on what he did at each role/internship.
 */
function createDossierBackTexture(spec, { orgTitle, roleSubtitle, notesText }, maxAniso) {
  const w = 960;
  const h = 840;
  const cv = document.createElement('canvas');
  const scale = touchDevice ? 0.5 : 1;
  cv.width = w * scale;
  cv.height = h * scale;
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const marginL = 94;
  function drawWriting() {
    // Subtle college-ruled horizontal lines across the back of the sheet
    const ruleStartY = 212;
    const ruleStepY = 48;
    const ruleCount = 12;
    const marginR = w - 68;

    ctx.strokeStyle = 'rgba(84, 114, 150, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let r = 0; r < ruleCount; r++) {
      const ry = ruleStartY + r * ruleStepY;
      ctx.moveTo(56, ry);
      ctx.lineTo(w - 56, ry);
    }
    ctx.stroke();

    // Top-right small dossier index tag
    ctx.fillStyle = 'rgba(72, 54, 38, 0.55)';
    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`FILE #0${spec.order} · NOTES`, w - 58, 72);

    // Penciled Company Heading + hand-drawn underline
    drawBackPencilText(ctx, orgTitle, marginL, 134, 54, { alpha: 0.96 });
    ctx.save();
    ctx.font = '400 54px "Shadows Into Light", "Caveat", cursive';
    const titleW = Math.min(marginR - marginL, ctx.measureText(orgTitle).width + 14);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(48, 44, 39, 0.56)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(marginL - 2, 146);
    ctx.quadraticCurveTo(marginL + titleW * 0.5, 149.5, marginL + titleW, 145.5);
    ctx.stroke();
    ctx.restore();

    // Penciled Role / Term subtitle seated cleanly on ruled line 0
    drawBackPencilText(ctx, roleSubtitle, marginL, ruleStartY - 9, 31, { alpha: 0.72 });

    // Jonathan's penciled role write-up starting cleanly on ruled line 2 (one blank line breathing room!)
    const bodyMaxW = marginR - marginL;
    if (notesText.trim()) {
      ctx.save();
      ctx.font = '400 34px "Shadows Into Light", "Caveat", cursive';
      const lines = wrapBackParagraphs(ctx, notesText, bodyMaxW);
      ctx.restore();
      const startRow = lines.length > ruleCount - 2 ? 1 : 2;
      const bodyCap = ruleCount - startRow;
      lines.slice(0, bodyCap).forEach((line, idx) => {
        if (line) {
          drawBackPencilText(ctx, line, marginL, ruleStartY + (startRow + idx) * ruleStepY - 9, 34, { alpha: 0.94 });
        }
      });
    }

    // Subtle penciled cue along bottom right edge
    drawBackPencilText(ctx, 'click anywhere to pin back', w - 62, h - 34, 28, {
      align: 'right',
      alpha: 0.52,
    });
  }

  function render() {
    // 1. Warm aged cream dossier rag paper base matching the front side
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f0e6d2');
    bg.addColorStop(0.55, '#e8dbc2');
    bg.addColorStop(1, '#dccaa9');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Fine organic paper fiber speckles (batched by fillStyle)
    ctx.fillStyle = 'rgba(84, 62, 38, 0.045)';
    for (let i = 0; i < 2400; i++) {
      if (i % 3 === 0) continue;
      ctx.fillRect(hash2(i + spec.seed * 41, 2.7) * w, hash2(i + spec.seed * 23, 6.1) * h, 2, 1.5);
    }
    ctx.fillStyle = 'rgba(255, 250, 240, 0.075)';
    for (let i = 0; i < 2400; i += 3) {
      ctx.fillRect(hash2(i + spec.seed * 41, 2.7) * w, hash2(i + spec.seed * 23, 6.1) * h, 2, 1.5);
    }

    // Gentle aged perimeter patina
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.28, w * 0.5, h * 0.5, w * 0.68);
    vig.addColorStop(0, 'rgba(255, 252, 244, 0.04)');
    vig.addColorStop(0.78, 'rgba(128, 96, 58, 0.06)');
    vig.addColorStop(1, 'rgba(72, 48, 24, 0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Faint vertical crimson margin line
    ctx.strokeStyle = 'rgba(176, 82, 78, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(marginL - 16, 48);
    ctx.lineTo(marginL - 16, h - 52);
    ctx.stroke();

    // Pushpin hole ring at top center (matching front puncture)
    ctx.beginPath();
    ctx.arc(w * 0.5, 52, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 28, 16, 0.28)';
    ctx.fill();

    if (!touchDevice) drawWriting();

    // Subtle paper crease shading matching the front creases (mirrored horizontally)
    for (let k = 0; k < 5; k++) {
      const x1 = w - hash2(spec.seed * 11 + k, 2.3) * w;
      const y1 = hash2(spec.seed * 13 + k, 4.7) * h;
      const ang = Math.PI - (hash2(spec.seed * 19 + k, 8.1) - 0.5) * Math.PI * 1.4;
      const len = 180 + hash2(spec.seed * 23 + k, 3.1) * 320;
      const x2 = x1 + Math.cos(ang) * len;
      const y2 = y1 + Math.sin(ang) * len;

      ctx.save();
      ctx.strokeStyle = 'rgba(54, 36, 18, 0.055)';
      ctx.lineWidth = 10 + (k % 3) * 3;
      ctx.lineCap = 'round';
      ctx.filter = 'blur(5px)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }

    tex.needsUpdate = true;
  }

  render();
  if (!touchDevice && document.fonts && !document.fonts.check('400 42px "Shadows Into Light"')) {
    document.fonts.load('400 42px "Shadows Into Light"')
      .then(() => render())
      .catch(() => {});
  }

  return tex;
}

/**
 * Creates a realistic crumpled-paper dossier texture + matching crumple bumpMap
 * with the real company SVG logo printed directly onto the paper (multiply ink filter + crease lighting!).
 */
function createDossierPaperPBR(spec, maxAniso, queuePaint) {
  const w = 640;
  const h = 560;
  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const ctx = cCol.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bctx = cBump.getContext('2d');

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAniso;

  let logoImg = null;

  function render() {
    // 1. Aged cream/manila cotton-rag paper base
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#ebe0cc');
    bg.addColorStop(0.55, '#e2d4bc');
    bg.addColorStop(1, '#d6c4a7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Fine organic paper fiber speckles (batched by fillStyle)
    const speckles = cCol.width < w ? 240 : 3800;
    ctx.fillStyle = 'rgba(84, 62, 38, 0.065)';
    for (let i = 0; i < speckles; i++) {
      if (i % 3 === 0) continue;
      ctx.fillRect(hash2(i + spec.seed * 31, 1.9) * w, hash2(i + spec.seed * 17, 7.3) * h, 2 + (i % 2), 1.5);
    }
    ctx.fillStyle = 'rgba(255, 250, 240, 0.09)';
    for (let i = 0; i < speckles; i += 3) {
      ctx.fillRect(hash2(i + spec.seed * 31, 1.9) * w, hash2(i + spec.seed * 17, 7.3) * h, 2 + (i % 2), 1.5);
    }

    // Subtle aged edge darkening & faint handling patina
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.25, w * 0.5, h * 0.5, w * 0.66);
    vig.addColorStop(0, 'rgba(255, 252, 244, 0.04)');
    vig.addColorStop(0.75, 'rgba(128, 96, 58, 0.07)');
    vig.addColorStop(1, 'rgba(72, 48, 24, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Pushpin hole ring at top-center
    ctx.beginPath();
    ctx.arc(w * 0.5, 52, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 28, 16, 0.32)';
    ctx.fill();

    // 2. PRINTED REAL COMPANY LOGO ON PAPER — logo only, centered cleanly below the pushpin!
    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      const maxW = w * Math.min(0.8, (spec.logoScaleW || 0.68) * 1.15);
      const maxH = h * Math.min(0.62, (spec.logoScaleH || 0.38) * 1.45);
      const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
      let dw = maxW;
      let dh = dw / aspect;
      if (dh > maxH) {
        dh = maxH;
        dw = dh * aspect;
      }
      const lx = (w - dw) * 0.5;
      const ly = h * 0.53 - dh * 0.5;

      // Render logo onto offscreen canvas with subtle ink-on-paper filter (slightly toned contrast & warm photocopy feel)
      const tmp = document.createElement('canvas');
      tmp.width = Math.ceil(dw);
      tmp.height = Math.ceil(dh);
      const tctx = tmp.getContext('2d');
      tctx.filter = 'saturate(0.84) contrast(0.96) sepia(0.14)';
      tctx.drawImage(logoImg, 0, 0, tmp.width, tmp.height);

      ctx.save();
      // Multiply blends white areas seamlessly into the aged cream paper and inks colors naturally into the fibers!
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.92;
      ctx.drawImage(tmp, lx, ly, dw, dh);
      ctx.restore();
    }

    // 3. REALISTIC CRUMPLED PAPER FOLDS OVERLAY (drawn ON TOP of the printed logo so creases visibly bend & shade the ink!)
    // Also populate matching height/bumpMap from the exact same crumple field!
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    // Draw subtle diagonal fold crease lines & soft shadow/highlight gradients
    const full = cCol.width >= w;
    const creaseCount = 6;
    for (let k = 0; k < creaseCount; k++) {
      const x1 = hash2(spec.seed * 11 + k, 2.3) * w;
      const y1 = hash2(spec.seed * 13 + k, 4.7) * h;
      const ang = (hash2(spec.seed * 19 + k, 8.1) - 0.5) * Math.PI * 1.4;
      const len = 180 + hash2(spec.seed * 23 + k, 3.1) * 340;
      const x2 = x1 + Math.cos(ang) * len;
      const y2 = y1 + Math.sin(ang) * len;

      // Soft shadowed side of paper crease
      ctx.save();
      ctx.strokeStyle = full ? 'rgba(54, 36, 18, 0.085)' : 'rgba(54, 36, 18, 0.065)';
      ctx.lineWidth = 10 + (k % 3) * 4;
      ctx.lineCap = 'round';
      if (full) ctx.filter = 'blur(5px)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Thin bright catchlight ridge along fold crest
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.22)';
      ctx.lineWidth = 2.2;
      if (full) ctx.filter = 'blur(1px)';
      ctx.beginPath();
      ctx.moveTo(x1 + 2.5, y1 + 2.5);
      ctx.lineTo(x2 + 2.5, y2 + 2.5);
      ctx.stroke();
      ctx.restore();

      // Mirror the crease into the bump map!
      bctx.save();
      bctx.strokeStyle = k % 2 === 0 ? '#444444' : '#bcbcbc';
      bctx.lineWidth = 12;
      bctx.lineCap = 'round';
      if (full) bctx.filter = 'blur(4px)';
      bctx.beginPath();
      bctx.moveTo(x1, y1);
      bctx.lineTo(x2, y2);
      bctx.stroke();
      bctx.restore();
    }

    // Subtle mottled paper grain over bumpMap (batched by fillStyle)
    const bumpGrains = full ? 2400 : 200;
    bctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < bumpGrains; i += 2) {
      bctx.fillRect(hash2(i + spec.seed * 7, 5.1) * w, hash2(i + spec.seed * 29, 9.7) * h, 3, 3);
    }
    bctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 1; i < bumpGrains; i += 2) {
      bctx.fillRect(hash2(i + spec.seed * 7, 5.1) * w, hash2(i + spec.seed * 29, 9.7) * h, 3, 3);
    }

    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
  }

  queuePaint(render, [map, bumpMap], ['work']);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    logoImg = img;
    render();
  };
  img.src = spec.logoUrl;

  return { map, bumpMap };
}

/**
 * Creates a realistic handwritten pale-yellow detective sticky note with a hand-drawn arrow!
 */
function createStickyNoteTexture(textLines, arrowDir, maxAniso, queuePaint = draw => draw()) {
  const w = 512;
  const h = 240;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  function render() {
    // Warm aged yellow sticky-note paper
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f0db8b');
    g.addColorStop(0.6, '#e7cd73');
    g.addColorStop(1, '#d9ba58');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle top adhesive band tint & paper fiber grain (batched by fillStyle)
    const full = cv.width >= w;
    ctx.fillStyle = 'rgba(130, 96, 30, 0.08)';
    ctx.fillRect(0, 0, w, 32);
    const grains = full ? 900 : 120;
    ctx.fillStyle = 'rgba(90,65,20,0.05)';
    for (let i = 0; i < grains; i += 2) {
      ctx.fillRect(hash2(i, 3.1) * w, hash2(i, 9.2) * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(255,252,225,0.08)';
    for (let i = 1; i < grains; i += 2) {
      ctx.fillRect(hash2(i, 3.1) * w, hash2(i, 9.2) * h, 2, 2);
    }

    // Translucent piece of masking/scotch tape at top center
    ctx.save();
    ctx.translate(w * 0.5, 16);
    ctx.rotate(-0.04);
    ctx.fillStyle = 'rgba(246, 240, 222, 0.58)';
    ctx.fillRect(-68, -14, 136, 32);
    ctx.restore();

    // Handwritten marker caption ("where it all started" / "where we're at now")
    if (full) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#241b16';
      ctx.font = '700 58px "Caveat", "Bradley Hand", "Marker Felt", cursive';
      const baseY = textLines.length === 1 ? 132 : 106;
      textLines.forEach((line, idx) => {
        ctx.fillText(line, w * 0.5, baseY + idx * 58);
      });
    } else {
      ctx.fillStyle = '#241b16';
      ctx.fillRect(108, 92, w - 216, 16);
      if (textLines.length > 1) ctx.fillRect(148, 148, w - 296, 16);
    }

    // Hand-drawn curved detective Sharpie arrow pointing toward the pinned company paper!
    ctx.save();
    ctx.strokeStyle = '#9e1f1c';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (arrowDir === 'up-left') {
      ctx.beginPath();
      ctx.moveTo(106, 98);
      ctx.quadraticCurveTo(64, 62, 54, 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(36, 44);
      ctx.lineTo(54, 22);
      ctx.lineTo(74, 42);
      ctx.stroke();
    } else if (arrowDir === 'up-right') {
      ctx.beginPath();
      ctx.moveTo(w - 104, 98);
      ctx.quadraticCurveTo(w - 64, 62, w - 54, 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w - 74, 42);
      ctx.lineTo(w - 54, 22);
      ctx.lineTo(w - 36, 44);
      ctx.stroke();
    } else {
      // Point straight up toward the paper right above
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + 14, 72);
      ctx.quadraticCurveTo(w * 0.5 + 4, 44, w * 0.5 - 2, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 18, 38);
      ctx.lineTo(w * 0.5 - 2, 16);
      ctx.lineTo(w * 0.5 + 16, 36);
      ctx.stroke();
    }
    ctx.restore();

    tex.needsUpdate = true;
  }

  queuePaint(render, [tex], ['work']);
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load('700 58px "Caveat"'), document.fonts.ready])
      .then(() => { if (cv.width >= w) render(); })
      .catch(() => {});
  }

  return tex;
}

/**
 * Builds a realistic lathe-turned static pushpin (flared thumb grip, pinched waist for yarn, collar & steel needle).
 */
function createRealisticPushpinGeometry() {
  const pts = [
    new THREE.Vector2(0.0, 0.0),      // base collar center resting on paper
    new THREE.Vector2(0.014, 0.0),    // flat collar rim against paper
    new THREE.Vector2(0.014, 0.004),  // collar thickness
    new THREE.Vector2(0.0075, 0.008), // pinched waist where red yarn wraps!
    new THREE.Vector2(0.0075, 0.018), // upper waist
    new THREE.Vector2(0.0155, 0.023), // flared thumb grip rim
    new THREE.Vector2(0.0155, 0.027), // thumb grip top rim
    new THREE.Vector2(0.011, 0.0285), // slightly beveled top
    new THREE.Vector2(0.0, 0.0275),   // shallow concave thumb dimple
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  // Rotate so the pin points straight out along +Z from the corkboard!
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Populates the framed right-wall corkboard as a grounded, tactile detective story board:
 *  - Chronological story arc connected by draped crimson yarn: 42 Macros -> Intuit -> Verily -> Lyft -> Notion
 *  - Crumpled 3D paper dossier sheets with real official company SVG logos printed onto the paper
 *  - Realistic static lathe-turned pushpins (zero sci-fi pulsing or glowing rings!)
 *  - Handwritten sticky notes: "where it all started" beside 42 Macros & "where we're at now" beside Notion
 */
export function buildDetectiveWorkBoard({
  queuePaint,
  workGroup,
  boardW,
  boardH,
  maxAnisotropy,
  matBrushedAlum,
  registerInteractive,
  workEntries = [],
}) {
  const ink = touchDevice ? createPaperInk('work-ink') : null;
  const workById = new Map(workEntries.map((e) => [e.id, e]));
  // Chronological story arc from bottom-left -> top-left -> center -> top-right -> right!
  const storyCards = [
    {
      id: '42macros',
      order: 1,
      displayName: '42 Macros LLC',
      roleLine: 'QUANT MACRO RESEARCH',
      tag: 'START',
      logoUrl: '/assets/logos/42macros.svg',
      logoScaleW: 0.7,
      logoScaleH: 0.34,
      x: -0.7,
      y: -0.14,
      w: 0.4,
      h: 0.35,
      rotZ: 0.065,
      pinColor: '#a8221e',
      seed: 1.1,
      label: '42 MACROS LLC · WHERE IT ALL STARTED',
    },
    {
      id: 'intuit',
      order: 2,
      displayName: 'Intuit',
      roleLine: 'SOFTWARE ENGINEERING',
      tag: 'FINTECH',
      logoUrl: '/assets/logos/intuit.svg',
      logoScaleW: 0.72,
      logoScaleH: 0.24,
      x: -0.44,
      y: 0.36,
      w: 0.41,
      h: 0.34,
      rotZ: -0.055,
      pinColor: '#a8221e',
      seed: 2.7,
      label: 'INTUIT · SOFTWARE',
    },
    {
      id: 'verily',
      order: 3,
      displayName: 'Alphabet — Verily',
      roleLine: 'SOFTWARE ENGINEERING',
      tag: 'HEALTH TECH',
      logoUrl: '/assets/logos/verily.svg',
      logoScaleW: 0.68,
      logoScaleH: 0.32,
      x: 0.03,
      y: -0.18,
      w: 0.41,
      h: 0.35,
      rotZ: 0.042,
      pinColor: '#a8221e',
      seed: 4.3,
      label: 'ALPHABET — VERILY · WORK',
    },
    {
      id: 'lyft',
      order: 4,
      displayName: 'Lyft',
      roleLine: 'SOFTWARE ENGINEERING',
      tag: 'MOBILITY',
      logoUrl: '/assets/logos/lyft.svg',
      logoScaleW: 0.46,
      logoScaleH: 0.36,
      x: 0.34,
      y: 0.35,
      w: 0.39,
      h: 0.34,
      rotZ: -0.048,
      pinColor: '#a8221e',
      seed: 5.9,
      label: 'LYFT · SOFTWARE',
    },
    {
      id: 'notion',
      order: 5,
      displayName: 'Notion',
      roleLine: 'SWE INTERN · FALL 26 / SUM 27',
      tag: 'CURRENT',
      logoUrl: '/assets/logos/notion.svg',
      logoScaleW: 0.38,
      logoScaleH: 0.38,
      x: 0.72,
      y: -0.1,
      w: 0.41,
      h: 0.36,
      rotZ: 0.052,
      pinColor: '#c92a22',
      seed: 7.4,
      label: 'NOTION · WHERE WE ARE NOW',
    },
  ];

  const pinGeo = createRealisticPushpinGeometry();
  const needleGeo = new THREE.CylinderGeometry(0.0018, 0.0012, 0.016, 8);
  needleGeo.rotateX(Math.PI / 2);

  // Soft contact-shadow material placed right behind each paper sheet on the corkboard
  const shadowCv = document.createElement('canvas');
  shadowCv.width = 128;
  shadowCv.height = 128;
  const sctx = shadowCv.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 24, 64, 64, 62);
  sg.addColorStop(0, 'rgba(12, 6, 2, 0.56)');
  sg.addColorStop(0.75, 'rgba(12, 6, 2, 0.32)');
  sg.addColorStop(1, 'rgba(12, 6, 2, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCv);

  const dragItems = new Map();
  const storyOrderIds = [];
  const boardFrontZ = 0.033;
  let zStackCounter = 0;

  for (const spec of storyCards) {
    const cardGroup = new THREE.Group();
    cardGroup.position.set(spec.x, spec.y, boardFrontZ);
    cardGroup.rotation.z = spec.rotZ;
    workGroup.add(cardGroup);

    // Subtle drop shadow right on the corkboard behind the paper
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(spec.w * 1.12, spec.h * 1.12), shadowMat);
    shadowPlane.position.set(0.008, -0.012, 0.0006);
    cardGroup.add(shadowPlane);

    // Slightly crumpled 3D paper sheet (front logo side + lined penciled back side) inside its own paperHolder
    // so clicking unpins & flips the paper up to the camera while the crimson thumbtack & red yarn stay on the corkboard!
    const paperHolder = new THREE.Group();
    cardGroup.add(paperHolder);

    const paperPBR = createDossierPaperPBR(spec, maxAnisotropy, queuePaint);
    const paperGeo = createCrumpledPaperGeometry(spec.w, spec.h, spec.seed);
    const paperMat = new THREE.MeshStandardMaterial({
      map: paperPBR.map,
      bumpMap: paperPBR.bumpMap,
      bumpScale: 0.0045,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.14,
      side: THREE.FrontSide,
    });
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.position.z = 0.002;
    paperMesh.castShadow = true;
    paperMesh.receiveShadow = true;
    paperHolder.add(paperMesh);

    const backGeo = createCrumpledPaperBackGeometry(paperGeo);
    const backMat = new THREE.MeshStandardMaterial({
      // The lined back is against the cork until the first flip. Share the
      // front map to keep the material compiled without five hidden canvases.
      map: paperPBR.map,
      bumpMap: paperPBR.bumpMap,
      bumpScale: 0.003,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.12,
      side: THREE.FrontSide,
    });
    const backPaperMesh = new THREE.Mesh(backGeo, backMat);
    backPaperMesh.position.z = 0.002;
    backPaperMesh.castShadow = true;
    backPaperMesh.receiveShadow = true;
    paperHolder.add(backPaperMesh);

    // Realistic static 3D pushpin pressed straight through top-center of the paper into the cork!
    const pinLocalY = spec.h * 0.4;
    const basePinRotX = 0.06 + (spec.order % 2 === 0 ? 0.04 : -0.02);
    const basePinRotY = (spec.order - 3) * 0.04;
    const pinGroup = new THREE.Group();
    pinGroup.position.set(0, pinLocalY, 0.004);
    pinGroup.rotation.x = basePinRotX;
    pinGroup.rotation.y = basePinRotY;

    const needle = new THREE.Mesh(needleGeo, matBrushedAlum);
    needle.position.z = -0.004;
    pinGroup.add(needle);

    const pinMat = new THREE.MeshStandardMaterial({
      color: spec.pinColor,
      roughness: 0.28,
      metalness: 0.06,
    });
    const pinHead = new THREE.Mesh(pinGeo, pinMat);
    pinHead.castShadow = true;
    pinGroup.add(pinHead);
    cardGroup.add(pinGroup);

    const item = {
      id: spec.id,
      hasPin: true,
      cardGroup,
      paperHolder,
      paperMesh,
      backPaperMesh,
      prepareBack() {
        const notes = workNotes(spec, workById.get(spec.id));
        if (ink) {
          ink.page.querySelector('.work-file').textContent = `File #0${spec.order} · Notes`;
          ink.page.querySelector('h2').textContent = notes.orgTitle;
          ink.page.querySelector('.work-role').textContent = notes.roleSubtitle;
          ink.page.querySelector('p').textContent = notes.notesText;
        }
        if (backMat.map === paperPBR.map) {
          backMat.map = createDossierBackTexture(spec, notes, maxAnisotropy);
        }
      },
      releaseBack() {
        if (backMat.map === paperPBR.map) return;
        backMat.map.dispose();
        backMat.map.image.width = 0;
        backMat.map = paperPBR.map;
      },
      shadowPlane,
      shadowMat,
      pinGroup,
      pinLocalY,
      basePinRotX,
      basePinRotY,
      w: spec.w,
      h: spec.h,
      x: spec.x,
      y: spec.y,
      targetX: spec.x,
      targetY: spec.y,
      velX: 0,
      velY: 0,
      baseRotZ: spec.rotZ,
      restZ: boardFrontZ + zStackCounter * 0.0005,
      phase: 'pinned', // 'pinned' | 'pulling' | 'dragging' | 'placing' | 'pushing' | 'inspecting' | 'returning'
      pinPull: 0,      // 0 = firmly pushed into cork, 1 = pulled out between fingers
      paperLift: 0,    // 0 = resting flat on cork, 1 = lifted off board while moving
      inspectLerp: 0,  // 0 = pinned on corkboard, 1 = flipped 180° & held up to camera
      onPinPushCb: null,
      onReturnRepinCb: null,
    };
    zStackCounter++;
    cardGroup.position.z = item.restZ;
    dragItems.set(spec.id, item);
    storyOrderIds.push(spec.id);

    registerInteractive(`pin-${spec.id}`, cardGroup, spec.label, 'work-pin', { workId: spec.id });
  }

  // ---- REAL 3D DRAPED CRIMSON DETECTIVE YARN (42 Macros -> Intuit -> Verily -> Lyft -> Notion) ----
  const yarnMat = new THREE.MeshStandardMaterial({
    color: '#9c1c18',
    roughness: 0.94,
    metalness: 0.0,
  });
  const knotGeo = new THREE.TorusGeometry(0.0085, 0.0032, 8, 16);
  const yarnStrands = [];
  const yarnKnots = [];

  for (let i = 0; i < storyOrderIds.length - 1; i++) {
    const strand = new THREE.Mesh(new THREE.BufferGeometry(), yarnMat);
    strand.castShadow = true;
    workGroup.add(strand);
    yarnStrands.push(strand);
  }
  for (let i = 0; i < storyOrderIds.length; i++) {
    const knot = new THREE.Mesh(knotGeo, yarnMat);
    workGroup.add(knot);
    yarnKnots.push(knot);
  }

  function getPinWaistBoardPos(item) {
    const rotZ = item.cardGroup.rotation.z;
    const cos = Math.cos(rotZ);
    const sin = Math.sin(rotZ);
    const lx = 0;
    const ly = item.pinLocalY;
    const wx = item.cardGroup.position.x + lx * cos - ly * sin;
    const wy = item.cardGroup.position.y + lx * sin + ly * cos;
    // Pin waist sits at local z = +0.013 inside pinGroup
    const wz = item.cardGroup.position.z + item.pinGroup.position.z + 0.013;
    return new THREE.Vector3(wx, wy, wz);
  }

  function rebuildYarnGeometry() {
    const pts = storyOrderIds.map((id) => getPinWaistBoardPos(dragItems.get(id)));
    // A moving pin affects only its immediate neighbors. Once it has
    // settled, looking around an open paper should allocate no new tubes.
    const moved = pts.map((point, i) => {
      const knot = yarnKnots[i].position;
      const z = point.z - 0.001;
      if (knot.x === point.x && knot.y === point.y && knot.z === z) return false;
      knot.set(point.x, point.y, z);
      return true;
    });
    for (let i = 0; i < pts.length - 1; i++) {
      if (!moved[i] && !moved[i + 1]) continue;
      const a = pts[i];
      const b = pts[i + 1];
      const dist = a.distanceTo(b);
      const mid = a.clone().lerp(b, 0.5);
      // Natural catenary sag proportional to span (tightens slightly when pulled taut across board!)
      const sag = Math.max(0.025, 0.04 + dist * 0.072);
      mid.y -= sag;
      mid.z = Math.max(a.z, b.z) + 0.011;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const nextGeo = new THREE.TubeGeometry(curve, 20, 0.0042, 7, false);
      if (yarnStrands[i].geometry) yarnStrands[i].geometry.dispose();
      yarnStrands[i].geometry = nextGeo;
    }
  }
  rebuildYarnGeometry();

  // ---- HANDWRITTEN STORY STICKY NOTES BESIDE START & CURRENT PINS (ALSO DRAGGABLE!) ----
  const notes = [
    {
      id: 'sticky-start',
      label: 'STICKY NOTE · DRAG TO MOVE',
      lines: ['where it all', 'started'],
      arrow: 'up',
      x: -0.68,
      y: -0.5,
      w: 0.34,
      h: 0.165,
      rotZ: -0.07,
      seed: 11.3,
    },
    {
      id: 'sticky-now',
      label: 'STICKY NOTE · DRAG TO MOVE',
      lines: ["where we're", 'at now'],
      arrow: 'up',
      x: 0.7,
      y: -0.49,
      w: 0.35,
      h: 0.168,
      rotZ: 0.06,
      seed: 15.8,
    },
  ];

  for (const n of notes) {
    const ng = new THREE.Group();
    const restZ = boardFrontZ + 0.003 + zStackCounter * 0.0005;
    zStackCounter++;
    ng.position.set(n.x, n.y, restZ);
    ng.rotation.z = n.rotZ;

    const nShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const nShadow = new THREE.Mesh(new THREE.PlaneGeometry(n.w * 1.1, n.h * 1.14), nShadowMat);
    nShadow.position.set(0.005, -0.008, -0.001);
    ng.add(nShadow);

    const nTex = createStickyNoteTexture(n.lines, n.arrow, maxAnisotropy, queuePaint);
    const nGeo = createCrumpledPaperGeometry(n.w, n.h, n.seed);
    const nMesh = new THREE.Mesh(
      nGeo,
      new THREE.MeshStandardMaterial({
        map: nTex,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.FrontSide,
      })
    );
    nMesh.castShadow = true;
    nMesh.receiveShadow = true;
    ng.add(nMesh);
    workGroup.add(ng);

    dragItems.set(n.id, {
      id: n.id,
      hasPin: false,
      cardGroup: ng,
      paperMesh: nMesh,
      shadowPlane: nShadow,
      shadowMat: nShadowMat,
      pinGroup: null,
      pinLocalY: 0,
      basePinRotX: 0,
      basePinRotY: 0,
      w: n.w,
      h: n.h,
      x: n.x,
      y: n.y,
      targetX: n.x,
      targetY: n.y,
      velX: 0,
      velY: 0,
      baseRotZ: n.rotZ,
      restZ,
      phase: 'pinned',
      pinPull: 0,
      paperLift: 0,
      onPinPushCb: null,
    });

    registerInteractive(n.id, ng, n.label, 'work-sticky', { stickyId: n.id });
  }

  // ---- INTERACTIVE PIN PULL-OUT -> MOVE PAPER -> PIN BACK IN + UNPIN/FLIP/INSPECT CONTROLLER ----
  let activeDragId = null;
  let inspectedId = null;
  let dragOffX = 0;
  let dragOffY = 0;
  const boardPlane = new THREE.Plane();
  const tmpPlanePt = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpInvMat = new THREE.Matrix4();
  const tmpLocalPt = new THREE.Vector3();
  const tmpCardInvMat = new THREE.Matrix4();
  const tmpCardInvQuat = new THREE.Quaternion();
  const tmpTargetWorldPos = new THREE.Vector3();
  const tmpTargetLocalPos = new THREE.Vector3();
  const tmpTiltEuler = new THREE.Euler();
  const tmpTiltQuat = new THREE.Quaternion();
  const tmpAlignFrontQuat = new THREE.Quaternion();
  const tmpFlipYQuat = new THREE.Quaternion();
  const tmpIdentityQuat = new THREE.Quaternion();
  const tmpZeroVec = new THREE.Vector3(0, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  function getBoardPlane() {
    workGroup.updateMatrixWorld(true);
    tmpPlanePt.set(0, 0, boardFrontZ).applyMatrix4(workGroup.matrixWorld);
    tmpNormal.set(0, 0, 1).transformDirection(workGroup.matrixWorld).normalize();
    boardPlane.setFromNormalAndCoplanarPoint(tmpNormal, tmpPlanePt);
    return boardPlane;
  }

  function worldToBoardLocal(worldPt) {
    workGroup.updateMatrixWorld(true);
    tmpInvMat.copy(workGroup.matrixWorld).invert();
    return tmpLocalPt.copy(worldPt).applyMatrix4(tmpInvMat);
  }

  function clampBoardPos(item, lx, ly) {
    const padX = item.w * 0.5 + 0.04;
    const padY = item.h * 0.5 + 0.04;
    return {
      x: THREE.MathUtils.clamp(lx, -boardW * 0.5 + padX, boardW * 0.5 - padX),
      y: THREE.MathUtils.clamp(ly, -boardH * 0.5 + padY, boardH * 0.5 - padY),
    };
  }

  function beginDrag(id, worldPt) {
    if (inspectedId) return false;
    const item = dragItems.get(id);
    if (!item || item.phase === 'inspecting' || item.phase === 'returning') return false;
    activeDragId = id;
    const local = worldToBoardLocal(worldPt);
    dragOffX = item.x - local.x;
    dragOffY = item.y - local.y;
    // Bring repinned item cleanly to top of paper stacking order
    zStackCounter++;
    item.restZ = boardFrontZ + Math.min(0.012, zStackCounter * 0.00045);
    item.phase = item.hasPin ? 'pulling' : 'dragging';
    item.onPinPushCb = null;
    return true;
  }

  function dragTo(worldPt) {
    if (!activeDragId) return;
    const item = dragItems.get(activeDragId);
    if (!item) return;
    const local = worldToBoardLocal(worldPt);
    const clamped = clampBoardPos(item, local.x + dragOffX, local.y + dragOffY);
    item.targetX = clamped.x;
    item.targetY = clamped.y;
  }

  function endDrag({ onPinPush } = {}) {
    if (!activeDragId) return;
    const item = dragItems.get(activeDragId);
    if (item) {
      item.phase = 'placing';
      item.onPinPushCb = onPinPush || null;
    }
    activeDragId = null;
  }

  function inspectPaper(id, { onUnpin, onRepin } = {}) {
    if (activeDragId) endDrag();

    // Closing currently inspected paper (toggle same id or pass null)
    if (!id || inspectedId === id) {
      if (inspectedId) {
        const cur = dragItems.get(inspectedId);
        if (cur) {
          cur.phase = 'returning';
          cur.onReturnRepinCb = onRepin || null;
        }
        inspectedId = null;
      }
      return null;
    }

    const nextItem = dragItems.get(id);
    if (!nextItem || !nextItem.hasPin || !nextItem.paperHolder) return inspectedId;

    // Return any previously inspected paper smoothly first
    if (inspectedId) {
      const prev = dragItems.get(inspectedId);
      if (prev) {
        prev.phase = 'returning';
        prev.onReturnRepinCb = null;
      }
    }

    nextItem.prepareBack();
    inspectedId = id;
    nextItem.phase = 'inspecting';
    nextItem.onReturnRepinCb = null;
    if (onUnpin) onUnpin(id);
    return inspectedId;
  }

  function getInspectAmount() {
    let maxAmt = 0;
    for (const item of dragItems.values()) {
      if (item.inspectLerp > maxAmt) maxAmt = item.inspectLerp;
    }
    return maxAmt;
  }

  function update(dt, camera, pointerSmooth) {
    const safeDt = Math.min(dt, 0.05);
    let yarnNeedsUpdate = false;

    for (const item of dragItems.values()) {
      if (item.phase === 'pinned') continue;

      if (item.phase === 'inspecting' || item.phase === 'returning') {
        const lastPull = item.pinPull;
        const isOpen = item.phase === 'inspecting';
        if (isOpen) {
          // 1. Pull thumbtack straight out of the cork first, then slip & flip the paper right up to the camera!
          item.pinPull += (0.85 - item.pinPull) * Math.min(1, safeDt * 13);
          if (item.pinPull > 0.849) item.pinPull = 0.85;
          if (item.pinPull > 0.24) {
            item.inspectLerp += (1 - item.inspectLerp) * Math.min(1, safeDt * 7.2);
            if (item.inspectLerp > 0.998) item.inspectLerp = 1;
          }
        } else {
          // 2. Flip paper cleanly back to its logo side and glide onto the corkboard, then drive thumbtack back in!
          item.inspectLerp += (0 - item.inspectLerp) * Math.min(1, safeDt * 8.2);
          if (item.inspectLerp < 0.16) {
            if (item.onReturnRepinCb) {
              item.onReturnRepinCb();
              item.onReturnRepinCb = null;
            }
            item.pinPull += (0 - item.pinPull) * Math.min(1, safeDt * 10.5);
          }
          if (item.inspectLerp < 0.004 && item.pinPull < 0.008) {
            item.inspectLerp = 0;
            item.pinPull = 0;
            item.phase = 'pinned';
            item.releaseBack();
          }
        }

        // Keep cardGroup grounded at its pinned spot on the corkboard so pinGroup + red yarn stay cleanly anchored!
        item.cardGroup.position.set(item.x, item.y, item.restZ);
        item.cardGroup.rotation.set(0, 0, item.baseRotZ);

        // Animate the thumbtack pulling out / pushing back into the corkboard
        if (item.pinGroup) {
          item.pinGroup.position.z = 0.004 + item.pinPull * 0.056;
          item.pinGroup.rotation.x = item.basePinRotX - item.pinPull * 0.34;
          item.pinGroup.rotation.y = item.basePinRotY + item.pinPull * 0.14;
        }

        // Fade contact shadow on corkboard as the paper lifts away
        const ease = item.inspectLerp * item.inspectLerp * (3 - 2 * item.inspectLerp);
        item.shadowPlane.position.set(0.008, -0.012, 0.0006);
        item.shadowPlane.scale.setScalar(1);
        item.shadowMat.opacity = Math.max(0, 0.9 * (1 - ease * 1.35));

        // Position & 180°-flip paperHolder smoothly in front of camera!
        if (item.paperHolder) {
          if (camera && ease > 0.001) {
            item.cardGroup.updateWorldMatrix(true, false);
            tmpCardInvMat.copy(item.cardGroup.matrixWorld).invert();
            item.cardGroup.getWorldQuaternion(tmpCardInvQuat).invert();

            const holdDistance = 0.54;
            let offset = 0;
            if (ink) {
              offset = ink.fit(item.paperHolder, camera, item.w, item.h, holdDistance, ease);
            } else {
              const width = 2 * holdDistance / camera.projectionMatrix.elements[0];
              const fit = Math.min(1, 0.88 * width / item.w);
              item.paperHolder.scale.setScalar(THREE.MathUtils.lerp(1, fit, ease));
            }
            tmpTargetWorldPos.set(0, -offset, -holdDistance).applyMatrix4(camera.matrixWorld);
            tmpTargetLocalPos.copy(tmpTargetWorldPos).applyMatrix4(tmpCardInvMat);

            // Subtle slight outward arc as paper slips off the pin & turns around
            const slipArc = Math.sin(ease * Math.PI) * 0.08;
            item.paperHolder.position.lerpVectors(tmpZeroVec, tmpTargetLocalPos, ease);
            item.paperHolder.position.z += slipArc;

            // Gentle tactile mouse parallax tilt while holding the flipped sheet
            const px = (pointerSmooth?.x || 0) * 0.08 * ease;
            const py = -(pointerSmooth?.y || 0) * 0.055 * ease;
            tmpTiltEuler.set(py, px, 0, 'YXZ');
            tmpTiltQuat.setFromEuler(tmpTiltEuler);

            // Align front cleanly to camera first (zero 180° slerp singularity), then rotate cleanly 180° around Y!
            tmpAlignFrontQuat.copy(tmpCardInvQuat).multiply(camera.quaternion).multiply(tmpTiltQuat);
            tmpFlipYQuat.setFromAxisAngle(Y_AXIS, Math.PI * ease);
            item.paperHolder.quaternion
              .slerpQuaternions(tmpIdentityQuat, tmpAlignFrontQuat, ease)
              .multiply(tmpFlipYQuat);
            if (ink && (!inspectedId || isOpen)) ink.project(camera, item.paperHolder, -item.w, item.h, ease);
          } else {
            if (!inspectedId) ink?.hide();
            item.paperHolder.scale.setScalar(1);
            item.paperHolder.position.set(0, 0, 0);
            item.paperHolder.quaternion.identity();
          }
        }

        if (item.hasPin && lastPull !== item.pinPull) yarnNeedsUpdate = true;
        continue;
      }

      const prevX = item.x;
      const prevY = item.y;

      if (item.phase === 'pulling') {
        // 1. Pull thumbtack out of the cork cleanly in sync with pin_pull.mp3 (~0.35s)
        item.pinPull += (1 - item.pinPull) * Math.min(1, safeDt * 12);
        if (item.pinPull > 0.35) {
          item.paperLift += (1 - item.paperLift) * Math.min(1, safeDt * 14);
        }
        if (item.pinPull > 0.92) {
          item.pinPull = 1;
          item.phase = 'dragging';
        }
        // Still follow cursor smoothly while pulling out so drag feels zero-latency!
        item.x += (item.targetX - item.x) * Math.min(1, safeDt * 16);
        item.y += (item.targetY - item.y) * Math.min(1, safeDt * 16);
      } else if (item.phase === 'dragging') {
        item.pinPull += (1 - item.pinPull) * Math.min(1, safeDt * 16);
        item.paperLift += (1 - item.paperLift) * Math.min(1, safeDt * 16);
        item.x += (item.targetX - item.x) * Math.min(1, safeDt * 22);
        item.y += (item.targetY - item.y) * Math.min(1, safeDt * 22);
      } else if (item.phase === 'placing') {
        // 2. Glide paper cleanly back onto the corkboard at its new spot
        item.x += (item.targetX - item.x) * Math.min(1, safeDt * 18);
        item.y += (item.targetY - item.y) * Math.min(1, safeDt * 18);
        item.paperLift += (0 - item.paperLift) * Math.min(1, safeDt * 16);
        if (item.paperLift < 0.22) {
          if (item.hasPin) {
            item.phase = 'pushing';
            // Fire real cork push-in audio right as the thumbtack begins driving into the corkboard!
            if (item.onPinPushCb) {
              item.onPinPushCb(true);
              item.onPinPushCb = null;
            }
          } else {
            item.paperLift = 0;
            item.x = item.targetX;
            item.y = item.targetY;
            item.phase = 'pinned';
            if (item.onPinPushCb) {
              item.onPinPushCb(false);
              item.onPinPushCb = null;
            }
          }
        }
      } else if (item.phase === 'pushing') {
        // 3. Drive the crimson thumbtack firmly straight back into the paper & corkboard in sync with pin_push.mp3!
        item.x += (item.targetX - item.x) * Math.min(1, safeDt * 20);
        item.y += (item.targetY - item.y) * Math.min(1, safeDt * 20);
        item.paperLift += (0 - item.paperLift) * Math.min(1, safeDt * 20);
        item.pinPull += (0 - item.pinPull) * Math.min(1, safeDt * 9.5);
        if (item.pinPull < 0.008 && item.paperLift < 0.008) {
          item.pinPull = 0;
          item.paperLift = 0;
          item.x = item.targetX;
          item.y = item.targetY;
          item.phase = 'pinned';
        }
      }

      // Compute smooth inertial drag sway
      const instVelX = safeDt > 0.001 ? (item.x - prevX) / safeDt : 0;
      const instVelY = safeDt > 0.001 ? (item.y - prevY) / safeDt : 0;
      item.velX += (instVelX - item.velX) * Math.min(1, safeDt * 14);
      item.velY += (instVelY - item.velY) * Math.min(1, safeDt * 14);

      const liftZ = item.paperLift * 0.032;
      item.cardGroup.position.set(item.x, item.y, item.restZ + liftZ);
      item.cardGroup.rotation.z = item.baseRotZ - THREE.MathUtils.clamp(item.velX * 0.065, -0.15, 0.15) * item.paperLift;
      item.cardGroup.rotation.x = THREE.MathUtils.clamp(item.velY * 0.04, -0.09, 0.09) * item.paperLift - item.paperLift * 0.04;

      // Cast softer, offset shadow down onto the corkboard surface while lifted!
      item.shadowPlane.position.set(
        0.008 + item.paperLift * 0.022,
        -0.012 - item.paperLift * 0.026,
        0.0006 - liftZ
      );
      item.shadowPlane.scale.setScalar(1 + item.paperLift * 0.12);
      item.shadowMat.opacity = 0.9 - item.paperLift * 0.36;

      // Animate thumbtack pulling OUT along +Z & tilting between fingers, then plunging cleanly back IN!
      if (item.pinGroup) {
        item.pinGroup.position.z = 0.004 + item.pinPull * 0.058;
        item.pinGroup.rotation.x = item.basePinRotX - item.pinPull * 0.36;
        item.pinGroup.rotation.y = item.basePinRotY + item.pinPull * 0.16;
      }

      if (item.hasPin) yarnNeedsUpdate = true;
    }

    if (yarnNeedsUpdate) {
      rebuildYarnGeometry();
    }
  }

  return {
    getBoardPlane,
    beginDrag,
    dragTo,
    endDrag,
    isDragging: () => activeDragId !== null,
    inspectPaper,
    getInspectedId: () => inspectedId,
    getInspectAmount,
    update,
  };
}
