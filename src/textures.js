import woodUrl from '../generated/dark_wood-diff.webp';
import * as THREE from 'three';

function finalizeTexture(canvas, { isColor = true, repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeClampTexture(canvas, { isColor = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Smooth 2D value noise for organic stone, wood, leather, and fabric
function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += smoothNoise(x * freq, y * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

/**
 * 1024x1024 High-Resolution PBR Wood Planks (Color + Bump + Roughness)
 */
export function createWoodPBR({
  baseRGB = [74, 46, 30],
  darkRGB = [34, 20, 12],
  lightRGB = [108, 70, 44],
  planks = 6,
  repeatX = 3,
  repeatY = 3,
  satin = 0.58,
  anisotropy = 8,
} = {}) {
  const size = 512;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cColor.width = cBump.width = cRough.width = size;
  cColor.height = cBump.height = cRough.height = size;

  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');

  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  const plankH = size / planks;

  // Per-plank tonal variation & offset
  const plankOffsets = [];
  const plankTones = [];
  const plankJoints = [];
  for (let p = 0; p < planks; p++) {
    plankOffsets.push(hash2(p, 11.3) * 40);
    plankTones.push((hash2(p, 29.7) - 0.5) * 0.22);
    plankJoints.push(Math.floor((0.18 + hash2(p, 47.1) * 0.64) * size));
  }

  for (let y = 0; y < size; y++) {
    const pIdx = Math.min(planks - 1, Math.floor(y / plankH));
    const localY = (y - pIdx * plankH) / plankH;
    const pOff = plankOffsets[pIdx];
    const pTone = plankTones[pIdx];
    const jointX = plankJoints[pIdx];

    // Smooth chamfered bevel along horizontal plank seam
    const edgeDistY = Math.min(localY, 1 - localY) * plankH;
    const seamFactorY = Math.min(1, edgeDistY / 3.2);

    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const distJoint = Math.abs(x - jointX);
      const seamFactorX = Math.min(1, distJoint / 2.6);
      const seam = Math.min(seamFactorY, seamFactorX);

      // Elongated organic wood grain
      const nx = x / size;
      const ny = (y + pOff * 13) / size;
      const warp = fbm(nx * 3.5 + pOff, ny * 18.0, 3) * 0.65;
      const ring = Math.sin((ny * 58 + warp * 9.5) * Math.PI);
      const fine = smoothNoise(nx * 140 + pOff, ny * 26);
      const grain = Math.max(0, Math.min(1, 0.5 + ring * 0.32 + (fine - 0.5) * 0.24));

      // Blend dark -> base -> light with plank variation
      const t = Math.max(0, Math.min(1, grain + pTone));
      let r, g, b;
      if (t < 0.5) {
        const k = t * 2;
        r = darkRGB[0] + (baseRGB[0] - darkRGB[0]) * k;
        g = darkRGB[1] + (baseRGB[1] - darkRGB[1]) * k;
        b = darkRGB[2] + (baseRGB[2] - darkRGB[2]) * k;
      } else {
        const k = (t - 0.5) * 2;
        r = baseRGB[0] + (lightRGB[0] - baseRGB[0]) * k;
        g = baseRGB[1] + (lightRGB[1] - baseRGB[1]) * k;
        b = baseRGB[2] + (lightRGB[2] - baseRGB[2]) * k;
      }

      // Darken recessed seam grooves
      const seamShade = 0.28 + 0.72 * seam;
      imgC.data[idx] = Math.round(r * seamShade);
      imgC.data[idx + 1] = Math.round(g * seamShade);
      imgC.data[idx + 2] = Math.round(b * seamShade);
      imgC.data[idx + 3] = 255;

      // Bump height: grain pores + bevel dip
      const bumpVal = Math.round((0.15 + (0.45 + grain * 0.4) * seam) * 255);
      imgB.data[idx] = imgB.data[idx + 1] = imgB.data[idx + 2] = bumpVal;
      imgB.data[idx + 3] = 255;

      // Roughness: smoother on satin grain highs, rougher inside seams & pores
      const roughVal = Math.round(
        Math.max(0.22, Math.min(0.96, satin + (1 - grain) * 0.18 + (1 - seam) * 0.32)) * 255
      );
      imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = roughVal;
      imgR.data[idx + 3] = 255;
    }
  }

  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  return {
    map: finalizeTexture(cColor, { isColor: true, repeatX, repeatY, anisotropy }),
    bumpMap: finalizeTexture(cBump, { isColor: false, repeatX, repeatY, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { isColor: false, repeatX, repeatY, anisotropy }),
  };
}

/**
 * High-Resolution Dressed Alpine Fieldstone Masonry (Color + Bump + Roughness)
 */
export function createStonePBR(anisotropy = 8) {
  const size = 512;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cColor.width = cBump.width = cRough.width = size;
  cColor.height = cBump.height = cRough.height = size;

  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');

  // Recessed lime mortar bed
  ctxC.fillStyle = '#25211e';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#1d1d1d';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#e8e8e8';
  ctxR.fillRect(0, 0, size, size);

  const stoneTones = [
    [94, 86, 78],
    [76, 72, 68],
    [108, 97, 86],
    [68, 66, 67],
    [86, 77, 68],
    [102, 92, 82],
  ];

  const rows = 8;
  const rowH = size / rows;

  const drawRoundedStone = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  for (let row = 0; row < rows; row++) {
    const yBase = row * rowH;
    let xCursor = (row % 2 === 0 ? 0 : -46) + (hash2(row, 3.1) - 0.5) * 18;

    let col = 0;
    while (xCursor < size + 24) {
      const w = 78 + Math.floor(hash2(row * 17 + col, 7.9) * 58);
      const h = rowH - 7;
      const tone = stoneTones[Math.floor(hash2(row, col * 11.3) * stoneTones.length)];
      const shade = 0.86 + hash2(col, row * 5.7) * 0.28;

      const drawAt = (ox) => {
        const sx = ox + 3.5;
        const sy = yBase + 3.5;
        const sw = w - 7;
        const sh = h;

        // Color face with subtle directional gradient
        const gradC = ctxC.createLinearGradient(sx, sy, sx + sw * 0.3, sy + sh);
        gradC.addColorStop(
          0,
          `rgb(${Math.min(255, Math.round(tone[0] * shade * 1.12))}, ${Math.min(
            255,
            Math.round(tone[1] * shade * 1.12)
          )}, ${Math.min(255, Math.round(tone[2] * shade * 1.1))})`
        );
        gradC.addColorStop(
          1,
          `rgb(${Math.round(tone[0] * shade * 0.78)}, ${Math.round(tone[1] * shade * 0.78)}, ${Math.round(
            tone[2] * shade * 0.78
          )})`
        );
        drawRoundedStone(ctxC, sx, sy, sw, sh, 10);
        ctxC.fillStyle = gradC;
        ctxC.fill();

        // Bump pillowed elevation
        const gradB = ctxB.createRadialGradient(
          sx + sw * 0.45,
          sy + sh * 0.45,
          4,
          sx + sw * 0.5,
          sy + sh * 0.5,
          Math.max(sw, sh) * 0.65
        );
        gradB.addColorStop(0, '#efefef');
        gradB.addColorStop(0.75, '#b8b8b8');
        gradB.addColorStop(1, '#585858');
        drawRoundedStone(ctxB, sx, sy, sw, sh, 10);
        ctxB.fillStyle = gradB;
        ctxB.fill();

        // Roughness
        const roughByte = Math.round((0.72 + hash2(col * 3, row * 9) * 0.18) * 255);
        drawRoundedStone(ctxR, sx, sy, sw, sh, 10);
        ctxR.fillStyle = `rgb(${roughByte},${roughByte},${roughByte})`;
        ctxR.fill();
      };

      drawAt(xCursor);
      if (xCursor < 0) drawAt(xCursor + size);
      if (xCursor + w > size) drawAt(xCursor - size);

      xCursor += w;
      col++;
    }
  }

  // Mineral speckle overlay for tactile realism
  const imgC = ctxC.getImageData(0, 0, size, size);
  const imgB = ctxB.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = fbm(x * 0.045, y * 0.045, 3);
      const micro = (hash2(x, y) - 0.5) * 16;
      const mul = 0.86 + n * 0.28;
      imgC.data[i] = Math.max(0, Math.min(255, imgC.data[i] * mul + micro));
      imgC.data[i + 1] = Math.max(0, Math.min(255, imgC.data[i + 1] * mul + micro));
      imgC.data[i + 2] = Math.max(0, Math.min(255, imgC.data[i + 2] * mul + micro));
      imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = Math.max(
        0,
        Math.min(255, imgB.data[i] + (n - 0.5) * 42 + micro * 0.7)
      );
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  return {
    map: finalizeTexture(cColor, { isColor: true, repeatX: 2, repeatY: 2.2, anisotropy }),
    bumpMap: finalizeTexture(cBump, { isColor: false, repeatX: 2, repeatY: 2.2, anisotropy }),
    roughnessMap: finalizeTexture(cRough, { isColor: false, repeatX: 2, repeatY: 2.2, anisotropy }),
  };
}

/**
 * Woven Wool Cabin Rug PBR (Color + Bump)
 */
export function createWoolRugPBR(anisotropy = 8) {
  const w = 1024;
  const h = 768;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cColor.width = cBump.width = w;
  cColor.height = cBump.height = h;
  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');

  // Deep espresso/burgundy wool base
  ctxC.fillStyle = '#331c1a';
  ctxC.fillRect(0, 0, w, h);

  // Subtle inner field
  ctxC.fillStyle = '#472521';
  ctxC.fillRect(48, 48, w - 96, h - 96);

  // Minimalist warm cream & ochre Nordic cabin border stripes
  ctxC.strokeStyle = '#c9a679';
  ctxC.lineWidth = 10;
  ctxC.strokeRect(72, 72, w - 144, h - 144);

  ctxC.strokeStyle = '#7e3b2e';
  ctxC.lineWidth = 22;
  ctxC.strokeRect(104, 104, w - 208, h - 208);

  ctxC.strokeStyle = '#d6b68a';
  ctxC.lineWidth = 4;
  ctxC.strokeRect(128, 128, w - 256, h - 256);

  // Subtle geometric diamond centerpiece
  ctxC.save();
  ctxC.translate(w / 2, h / 2);
  ctxC.strokeStyle = 'rgba(218, 184, 134, 0.45)';
  ctxC.lineWidth = 6;
  const drawDiamond = (rx, ry) => {
    ctxC.beginPath();
    ctxC.moveTo(0, -ry);
    ctxC.lineTo(rx, 0);
    ctxC.lineTo(0, ry);
    ctxC.lineTo(-rx, 0);
    ctxC.closePath();
    ctxC.stroke();
  };
  drawDiamond(240, 150);
  drawDiamond(150, 92);
  ctxC.fillStyle = 'rgba(186, 132, 74, 0.22)';
  ctxC.beginPath();
  ctxC.moveTo(0, -92);
  ctxC.lineTo(150, 0);
  ctxC.lineTo(0, 92);
  ctxC.lineTo(-150, 0);
  ctxC.closePath();
  ctxC.fill();
  ctxC.restore();

  // Tactile woven yarn crosshatch + bump
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) {
    ctxC.fillStyle = y % 8 === 0 ? 'rgba(255,240,220,0.035)' : 'rgba(0,0,0,0.05)';
    ctxC.fillRect(0, y, w, 2);
    ctxB.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#585858';
    ctxB.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 6) {
    ctxC.fillStyle = x % 12 === 0 ? 'rgba(255,240,220,0.025)' : 'rgba(0,0,0,0.04)';
    ctxC.fillRect(x, 0, 2, h);
    ctxB.fillStyle = x % 12 === 0 ? 'rgba(220,220,220,0.45)' : 'rgba(40,40,40,0.45)';
    ctxB.fillRect(x, 0, 2, h);
  }

  return {
    map: finalizeClampTexture(cColor, { isColor: true, anisotropy }),
    bumpMap: finalizeClampTexture(cBump, { isColor: false, anisotropy }),
  };
}

/**
 * Rich Aged Leather PBR for Fireside Armchair
 */
export function createLeatherPBR(anisotropy = 8) {
  const size = 512;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cColor.width = cBump.width = size;
  cColor.height = cBump.height = size;
  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');

  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const macro = fbm(x * 0.015, y * 0.015, 3);
      const pebble = fbm(x * 0.14, y * 0.14, 2);
      const tone = 0.78 + macro * 0.34 + (pebble - 0.5) * 0.12;
      imgC.data[i] = Math.min(255, Math.round(78 * tone));
      imgC.data[i + 1] = Math.min(255, Math.round(42 * tone));
      imgC.data[i + 2] = Math.min(255, Math.round(28 * tone));
      imgC.data[i + 3] = 255;

      const b = Math.round((0.35 + pebble * 0.55) * 255);
      imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = b;
      imgB.data[i + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  return {
    map: finalizeTexture(cColor, { isColor: true, repeatX: 2, repeatY: 2, anisotropy }),
    bumpMap: finalizeTexture(cBump, { isColor: false, repeatX: 2, repeatY: 2, anisotropy }),
  };
}

/**
 * Fine Heavy Linen Curtain Fabric PBR
 */
export function createLinenCurtainPBR(anisotropy = 8) {
  const size = 256;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cColor.width = cBump.width = size;
  cColor.height = cBump.height = size;
  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxC.fillStyle = '#4e443b';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 3) {
    const shade = i % 6 === 0 ? 'rgba(255,244,230,0.05)' : 'rgba(0,0,0,0.06)';
    ctxC.fillStyle = shade;
    ctxC.fillRect(0, i, size, 1);
    ctxC.fillRect(i, 0, 1, size);

    ctxB.fillStyle = i % 6 === 0 ? '#9c9c9c' : '#646464';
    ctxB.fillRect(0, i, size, 1);
    ctxB.fillRect(i, 0, 1, size);
  }

  return {
    map: finalizeTexture(cColor, { isColor: true, repeatX: 4, repeatY: 6, anisotropy }),
    bumpMap: finalizeTexture(cBump, { isColor: false, repeatX: 4, repeatY: 6, anisotropy }),
  };
}

/**
 * High-DPI Hand-Carved / Wood-Engraved Cabin Mantel Plaque (Diffuse + Bump + Roughness PBR)
 * "Prompted by" in flowing cursive script above "Jonathan McKesey" in chiseled serif,
 * V-carved directly into warm oiled cabin timber with real Poly Haven wood grain, recessed
 * groove shadows, warm bevel catchlights, and live bump/roughness depth.
 */
export function createMantelPlaqueTexture(anisotropy = 8, queuePaint = draw => draw()) {
  const w = 1600;
  const h = 520;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bctx = cBump.getContext('2d');

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rctx = cRough.getContext('2d');

  const map = finalizeClampTexture(cColor, { isColor: true, anisotropy });
  const bumpMap = finalizeClampTexture(cBump, { isColor: false, anisotropy });
  const roughnessMap = finalizeClampTexture(cRough, { isColor: false, anisotropy });

  let woodImg = null;

  function drawRoundedRectPath(g, x, y, rw, rh, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + rw - r, y);
    g.quadraticCurveTo(x + rw, y, x + rw, y + r);
    g.lineTo(x + rw, y + rh - r);
    g.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
    g.lineTo(x + r, y + rh);
    g.quadraticCurveTo(x, y + rh, x, y + rh - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  function drawCarvedFlourishes(g, strokeCol, width, dy = 0) {
    g.save();
    g.strokeStyle = strokeCol;
    g.fillStyle = strokeCol;
    g.lineWidth = width;
    g.lineCap = 'round';
    // Graceful horizontal side rules flanking "Prompted by"
    for (const dir of [-1, 1]) {
      const x1 = w / 2 + dir * 270;
      const x2 = w / 2 + dir * 485;
      const y = 168 + dy;
      g.beginPath();
      g.moveTo(x1, y);
      g.lineTo(x2, y);
      g.stroke();
      // Small carved diamond accent
      const dx = x1 - dir * 18;
      g.beginPath();
      g.moveTo(dx, y - 6);
      g.lineTo(dx + 7, y);
      g.lineTo(dx, y + 6);
      g.lineTo(dx - 7, y);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function drawEngravedCopy(g, { color, dx = 0, dy = 0, strokeWidth = 0, strokeColor = null, blur = 0 }) {
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (blur > 0) g.filter = `blur(${blur}px)`;

    // 1. "Crafted by" in classic flowing cursive script
    g.font = '400 112px "Great Vibes", "Snell Roundhand", "Brush Script MT", "Apple Chancery", cursive';
    if (strokeWidth > 0 && strokeColor) {
      g.strokeStyle = strokeColor;
      g.lineWidth = strokeWidth;
      g.lineJoin = 'round';
      g.strokeText('Crafted by', w / 2 + dx, 174 + dy);
    }
    g.fillStyle = color;
    g.fillText('Crafted by', w / 2 + dx, 174 + dy);

    // 2. "Jonathan McKesey" in chiseled heirloom serif
    g.font = '700 118px "Cormorant Garamond", Georgia, "Times New Roman", serif';
    if (strokeWidth > 0 && strokeColor) {
      g.strokeStyle = strokeColor;
      g.lineWidth = strokeWidth;
      g.lineJoin = 'round';
      g.strokeText('Jonathan McKesey', w / 2 + dx, 336 + dy);
    }
    g.fillStyle = color;
    g.fillText('Jonathan McKesey', w / 2 + dx, 336 + dy);

    g.restore();
  }

  function renderPlaque() {
    // ---- 1. BASE TIMBER BOARD (Poly Haven 2K dark_wood grain + deeper oiled walnut patina) ----
    if (woodImg && woodImg.complete && woodImg.naturalWidth > 0) {
      ctx.drawImage(woodImg, 0, 0, w, h);
      // Rich oiled dark-walnut stain matching the hand-hewn mantel beam & walnut frame
      ctx.fillStyle = 'rgba(66, 38, 20, 0.52)';
      ctx.fillRect(0, 0, w, h);
    } else {
      const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0, '#4f3421');
      baseGrad.addColorStop(0.5, '#5d3e28');
      baseGrad.addColorStop(1, '#442c1c');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        const wave = Math.sin(y * 0.065) * 0.5 + 0.5;
        const streak = hash2(y * 0.37, 4.1);
        ctx.fillStyle =
          streak > 0.52
            ? `rgba(26, 14, 7, ${0.09 + wave * 0.09})`
            : `rgba(156, 110, 68, ${0.04 + wave * 0.05})`;
        ctx.fillRect(0, y, w, 2);
      }
    }

    // Subtle warm center firelight sheen & dark oiled perimeter vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, w * 0.58);
    vig.addColorStop(0, 'rgba(245, 198, 144, 0.08)');
    vig.addColorStop(0.72, 'rgba(18, 9, 4, 0.16)');
    vig.addColorStop(1, 'rgba(10, 5, 2, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // ---- 2. ROUTED WOOD BORDER GROOVE (V-CARVED DOUBLE FRAME) ----
    ctx.save();
    drawRoundedRectPath(ctx, 36, 36 + 2.5, w - 72, h - 72, 24);
    ctx.strokeStyle = 'rgba(214, 166, 112, 0.46)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    drawRoundedRectPath(ctx, 36, 36, w - 72, h - 72, 24);
    ctx.strokeStyle = '#120904';
    ctx.lineWidth = 6.5;
    ctx.stroke();
    drawRoundedRectPath(ctx, 54, 54 + 1.5, w - 108, h - 108, 16);
    ctx.strokeStyle = 'rgba(204, 156, 102, 0.26)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawRoundedRectPath(ctx, 54, 54, w - 108, h - 108, 16);
    ctx.strokeStyle = 'rgba(18, 9, 4, 0.88)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // ---- 3. V-CARVED / WOOD-ENGRAVED LETTERING ("Crafted by" + "Jonathan McKesey") ----
    // Pass A: Warm lower-right chisel-edge highlight catching overhead mantel light
    drawCarvedFlourishes(ctx, 'rgba(222, 174, 118, 0.58)', 3.5, 2.5);
    drawEngravedCopy(ctx, {
      color: 'rgba(226, 178, 120, 0.62)',
      dx: 1.5,
      dy: 3.0,
      strokeWidth: 2.6,
      strokeColor: 'rgba(226, 178, 120, 0.48)',
    });

    // Pass B: Soft charred/routed outer V-bevel transition
    drawCarvedFlourishes(ctx, 'rgba(30, 15, 7, 0.72)', 6.5, 0);
    drawEngravedCopy(ctx, {
      color: 'rgba(32, 16, 8, 0.78)',
      dx: 0,
      dy: 0,
      strokeWidth: 6.5,
      strokeColor: 'rgba(28, 14, 6, 0.62)',
      blur: 1.5,
    });

    // Pass C: Deep upper-lip occluded shadow inside the carved groove
    drawEngravedCopy(ctx, {
      color: '#0b0502',
      dx: -0.8,
      dy: -1.8,
      strokeWidth: 2.2,
      strokeColor: '#080401',
    });

    // Pass D: Deep charred-walnut engraved wood core with faint aged-gold rub so it stays effortlessly readable
    drawCarvedFlourishes(ctx, '#160b05', 4.0, 0);
    drawEngravedCopy(ctx, {
      color: '#170c06',
      dx: 0,
      dy: 0,
    });
    // Ultra-delicate warm amber-wood inner V-ridge glint (recessed raw cedar grain catching firelight)
    drawEngravedCopy(ctx, {
      color: 'rgba(218, 168, 108, 0.24)',
      dx: 0.6,
      dy: 0.8,
    });

    // Four recessed dark-bronze corner mounting studs
    const studs = [
      [78, 78],
      [w - 78, 78],
      [78, h - 78],
      [w - 78, h - 78],
    ];
    for (const [sx, sy] of studs) {
      ctx.beginPath();
      ctx.arc(sx, sy + 2, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      const sg = ctx.createRadialGradient(sx - 3, sy - 3, 1.5, sx, sy, 9.5);
      sg.addColorStop(0, '#a88352');
      sg.addColorStop(0.55, '#594228');
      sg.addColorStop(1, '#261a10');
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fillStyle = sg;
      ctx.fill();
    }

    // ---- 4. MATCHING 3D HEIGHT / BUMP MAP (White = surface wood, Black = deeply carved groove!) ----
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(0, 0, w, h);
    // Fine horizontal wood grain micro-relief
    for (let y = 0; y < h; y += 2) {
      const v = Math.round(205 + hash2(y * 0.43, 8.2) * 32);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(0, y, w, 2);
    }
    // Recessed routed border grooves in bump map
    bctx.save();
    bctx.filter = 'blur(2px)';
    drawRoundedRectPath(bctx, 36, 36, w - 72, h - 72, 24);
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 8;
    bctx.stroke();
    drawRoundedRectPath(bctx, 54, 54, w - 108, h - 108, 16);
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 4;
    bctx.stroke();
    bctx.restore();
    // Soft V-bevel sloped walls + deep dark center in bump map so firelight rakes across the carved edges!
    drawCarvedFlourishes(bctx, '#242424', 6, 0);
    drawEngravedCopy(bctx, {
      color: '#1a1a1a',
      strokeWidth: 7,
      strokeColor: '#666666',
      blur: 2.2,
    });
    drawEngravedCopy(bctx, {
      color: '#060606',
    });

    // ---- 5. MATCHING ROUGHNESS MAP (Satin oiled timber surface = 0.56, matte carved raw wood = 0.96) ----
    rctx.fillStyle = '#929292'; // ~0.57 satin oiled walnut sheen
    rctx.fillRect(0, 0, w, h);
    drawCarvedFlourishes(rctx, '#f2f2f2', 6, 0);
    drawEngravedCopy(rctx, {
      color: '#f5f5f5',
      strokeWidth: 5,
      strokeColor: '#e2e2e2',
    });

    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
    roughnessMap.needsUpdate = true;
  }

  queuePaint(renderPlaque, [map, bumpMap, roughnessMap], ['about', 'clock'], 0.375);

  // Upgrade seamlessly once the wood texture loads
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    woodImg = img;
    renderPlaque();
  };
  img.src = woodUrl;

  // Upgrade seamlessly when both typefaces have loaded.
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([
      document.fonts.load('400 108px "Great Vibes"'),
      document.fonts.load('700 116px "Cormorant Garamond"'),
      document.fonts.ready,
    ])
      .then(() => renderPlaque())
      .catch(() => {});
  }

  return { map, bumpMap, roughnessMap };
}

/**
 * Photorealistic Natural Granular Corkboard Surface (Diffuse + Bump PBR)
 * Warm, pin-pricked organic cork sheet for the right-wall detective career board.
 */
export function createCorkboardMapTexture(anisotropy = 8, queuePaint = draw => draw()) {
  const w = 1024;
  const h = 768;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bctx = cBump.getContext('2d');

  const map = finalizeClampTexture(c, { isColor: true, anisotropy });
  const bumpMap = finalizeClampTexture(cBump, { isColor: false, anisotropy });
  queuePaint(() => paintCork(ctx, bctx, w, h), [map, bumpMap], ['work'], 0.5);
  return { map, bumpMap };
}

function paintCork(ctx, bctx, w, h) {
  // Rich warm natural cork base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#7c5737');
  bg.addColorStop(0.5, '#724f31');
  bg.addColorStop(1, '#614127');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Layered multi-scale organic cork bark granules (coarse chips + medium flecks + fine pores)
  const granulePalette = [
    '#8f6844',
    '#9c744c',
    '#66452a',
    '#573921',
    '#835d3b',
    '#4c301a',
    '#a67f56',
  ];
  const grains = ctx.canvas.width < w ? 5600 : 16500;
  for (let i = 0; i < grains; i++) {
    const px = hash2(i, 1.37) * w;
    const py = hash2(i, 7.91) * h;
    const sz = i < 4500 ? 5 + hash2(i, 3.3) * 7 : i < 11000 ? 2.5 + hash2(i, 5.1) * 4 : 1.5 + hash2(i, 9.7) * 2;
    const sh = sz * (0.55 + hash2(i, 2.7) * 0.65);
    const colIdx = Math.floor(hash2(i, 4.9) * granulePalette.length);
    ctx.fillStyle = granulePalette[colIdx];
    ctx.globalAlpha = i < 4500 ? 0.36 : 0.42;
    ctx.fillRect(px, py, sz, sh);

    const bv = Math.round(70 + hash2(i, 8.3) * 130);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.globalAlpha = 0.45;
    bctx.fillRect(px, py, sz, sh);
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  // Faint old pinholes scattered across the lived-in corkboard
  for (let p = 0; p < 85; p++) {
    const hx = 40 + hash2(p, 11.1) * (w - 80);
    const hy = 40 + hash2(p, 17.7) * (h - 80);
    ctx.beginPath();
    ctx.arc(hx, hy, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(22, 11, 4, 0.58)';
    ctx.fill();
    bctx.beginPath();
    bctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
    bctx.fillStyle = '#181818';
    bctx.fill();
  }

  // Natural recessed shadow vignette right inside the walnut wooden frame
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.34, w / 2, h / 2, w * 0.66);
  vig.addColorStop(0, 'rgba(255, 224, 180, 0.04)');
  vig.addColorStop(0.75, 'rgba(28, 15, 6, 0.14)');
  vig.addColorStop(1, 'rgba(16, 8, 3, 0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle top-left masking tape strip label ("CAREER TIMELINE")
  ctx.save();
  ctx.translate(154, 44);
  ctx.rotate(-0.025);
  ctx.fillStyle = 'rgba(228, 212, 174, 0.86)';
  ctx.fillRect(-114, -18, 228, 36);
  ctx.fillStyle = '#2a1f16';
  ctx.font = '700 18px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WORK // TIMELINE', 0, 1);
  ctx.restore();
}

/**
 * High-DPI Illuminated Vintage Shortwave Radio Dial
 */
export function createRadioDialTexture(anisotropy = 8) {
  const w = 1024;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm backlit amber glass
  const grad = ctx.createRadialGradient(w / 2, h * 0.48, 30, w / 2, h / 2, w * 0.56);
  grad.addColorStop(0, '#ffd48a');
  grad.addColorStop(0.55, '#d48d3a');
  grad.addColorStop(1, '#683914');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal scan hairline
  ctx.strokeStyle = 'rgba(40, 18, 5, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, h * 0.52);
  ctx.lineTo(w - 44, h * 0.52);
  ctx.stroke();

  // Precision MHz tick marks
  const startX = 64;
  const endX = w - 64;
  const span = endX - startX;
  for (let i = 0; i <= 60; i++) {
    const x = startX + (i / 60) * span;
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(38, 17, 4, 0.85)' : 'rgba(38, 17, 4, 0.42)';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, major ? 150 : 168);
    ctx.lineTo(x, 204);
    ctx.stroke();
  }

  // Station callouts aligned with tuning norms (0.08, 0.30, 0.52, 0.74, 0.92)
  const markers = [
    { norm: 0.08, freq: '88.5', label: 'EMAIL' },
    { norm: 0.30, freq: '94.2', label: 'GITHUB' },
    { norm: 0.52, freq: '101.4', label: 'LINKEDIN' },
    { norm: 0.74, freq: '106.8', label: 'X' },
    { norm: 0.92, freq: '108.0', label: 'OTU' },
  ];

  ctx.textAlign = 'center';
  for (const m of markers) {
    const mx = startX + m.norm * span;
    ctx.fillStyle = '#241104';
    ctx.font = '700 28px ui-monospace, Menlo, monospace';
    ctx.fillText(m.freq, mx, 118);

    ctx.fillStyle = '#5c1808';
    ctx.font = '700 22px ui-monospace, Menlo, monospace';
    ctx.fillText(m.label, mx, 256);

    ctx.beginPath();
    ctx.arc(mx, 204, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#7a1f0b';
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(42, 18, 4, 0.65)';
  ctx.font = '600 18px ui-monospace, Menlo, monospace';
  ctx.fillText('FM · SHORTWAVE TRANSCEIVER  ·  MHz', w / 2, 326);

  return finalizeClampTexture(c, { isColor: true, anisotropy });
}

/**
 * Fine Vintage Brass & Umber Woven Speaker Cloth
 */
export function createSpeakerClothTexture(anisotropy = 8) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b2016';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#785a36' : '#4a3621';
      ctx.fillRect(x + 1, y + 1, 5, 2);
      ctx.fillStyle = '#1b130d';
      ctx.fillRect(x + 1, y + 4, 5, 3);
    }
  }
  return finalizeTexture(c, { isColor: true, repeatX: 3, repeatY: 2.2, anisotropy });
}

/**
 * Grounded Project Device 1: NLE Video Editing Deck Display (Cursor for Video Editing)
 */
export function createVideoDeckScreenTexture(anisotropy = 8) {
  const w = 1024;
  const h = 640;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#121318';
  ctx.fillRect(0, 0, w, h);

  // Top bar
  ctx.fillStyle = '#1b1d24';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath();
  ctx.arc(32, 27, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ede8e0';
  ctx.font = '600 22px ui-monospace, Menlo, monospace';
  ctx.fillText('CURSOR // VIDEO STUDIO', 56, 35);
  ctx.fillStyle = '#8f96a6';
  ctx.fillText('00:01:42:18', w - 210, 35);

  // Video preview pane (warm cinematic frame)
  const pvGrad = ctx.createLinearGradient(28, 76, 620, 350);
  pvGrad.addColorStop(0, '#1e2c42');
  pvGrad.addColorStop(0.55, '#422c26');
  pvGrad.addColorStop(1, '#c9723c');
  ctx.fillStyle = pvGrad;
  ctx.fillRect(28, 76, 610, 274);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 76, 610, 274);

  // Subtle mountain silhouette in preview
  ctx.fillStyle = 'rgba(14, 15, 22, 0.72)';
  ctx.beginPath();
  ctx.moveTo(28, 350);
  ctx.lineTo(180, 210);
  ctx.lineTo(310, 275);
  ctx.lineTo(470, 178);
  ctx.lineTo(638, 290);
  ctx.lineTo(638, 350);
  ctx.closePath();
  ctx.fill();

  // Right-side AI Prompt panel
  ctx.fillStyle = '#181a21';
  ctx.fillRect(658, 76, 338, 274);
  ctx.strokeStyle = 'rgba(255, 107, 107, 0.35)';
  ctx.strokeRect(658, 76, 338, 274);
  ctx.fillStyle = '#ff7b7b';
  ctx.font = '600 18px ui-monospace, Menlo, monospace';
  ctx.fillText('AI EDIT PROMPT', 680, 114);
  ctx.fillStyle = '#e4ddd2';
  ctx.font = '400 20px -apple-system, sans-serif';
  ctx.fillText('> Trim dead air &', 680, 158);
  ctx.fillText('  sync cuts to beat', 680, 188);
  ctx.fillText('> Grade warm 35mm', 680, 232);
  ctx.fillStyle = '#5eead4';
  ctx.font = '500 17px ui-monospace, Menlo, monospace';
  ctx.fillText('✓ 14 edits applied', 680, 314);

  // Multi-track timeline
  ctx.fillStyle = '#15171d';
  ctx.fillRect(28, 372, 968, 236);
  const tracks = [
    { y: 396, color: '#e06469', clips: [[48, 220], [282, 310], [608, 340]] },
    { y: 462, color: '#f0a25a', clips: [[48, 410], [472, 480]] },
    { y: 528, color: '#4db8b0', clips: [[48, 890]] },
  ];
  for (const tr of tracks) {
    for (const [cx, cw] of tr.clips) {
      ctx.fillStyle = tr.color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(cx, tr.y, cw, 46);
      ctx.globalAlpha = 1;
      // Audio/video bars inside clip
      ctx.fillStyle = 'rgba(15, 16, 22, 0.35)';
      for (let bx = cx + 10; bx < cx + cw - 10; bx += 14) {
        const bh = 10 + hash2(bx, tr.y) * 28;
        ctx.fillRect(bx, tr.y + (46 - bh) / 2, 6, bh);
      }
    }
  }

  // Glowing playhead line
  ctx.strokeStyle = '#fff1d6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(418, 370);
  ctx.lineTo(418, 608);
  ctx.stroke();

  return finalizeClampTexture(c, { isColor: true, anisotropy });
}

/**
 * Grounded Project Device 2: Creator Macro-Pad OLED (AI Workflows for Creators)
 */
export function createMacroDeckOledTexture(anisotropy = 8) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#091516';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(46, 196, 182, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Stylized geometric chameleon emblem
  ctx.fillStyle = '#2ec4b6';
  ctx.beginPath();
  ctx.arc(78, 128, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#091516';
  ctx.beginPath();
  ctx.arc(88, 120, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#99f6e4';
  ctx.beginPath();
  ctx.arc(90, 118, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#7bf0e2';
  ctx.font = '700 26px ui-monospace, Menlo, monospace';
  ctx.fillText('CHAMELEON // FLOW', 138, 102);

  ctx.fillStyle = '#d4f5f1';
  ctx.font = '500 20px ui-monospace, Menlo, monospace';
  ctx.fillText('AI CREATOR PIPELINE', 138, 144);

  // Node status pills
  const pills = ['SCRIPT', 'VOICE', 'CUT', 'SHIP'];
  pills.forEach((p, idx) => {
    const px = 138 + idx * 86;
    ctx.fillStyle = idx < 3 ? 'rgba(46, 196, 182, 0.25)' : 'rgba(255, 196, 107, 0.28)';
    ctx.fillRect(px, 168, 76, 36);
    ctx.strokeStyle = idx < 3 ? '#2ec4b6' : '#f4c95d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, 168, 76, 36);
    ctx.fillStyle = '#f2fffe';
    ctx.font = '600 14px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p, px + 38, 191);
  });

  return finalizeClampTexture(c, { isColor: true, anisotropy });
}

/**
 * Grounded Project Device 3: C++ Hardware Encryptor OLED (Multi-Threaded C++ File Encryptor)
 */
export function createEncryptorOledTexture(anisotropy = 8) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(100, 149, 237, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#7baaf7';
  ctx.font = '700 24px ui-monospace, Menlo, monospace';
  ctx.fillText('C++20 // AES-256-GCM', 28, 62);

  ctx.fillStyle = '#dce8ff';
  ctx.font = '600 20px ui-monospace, Menlo, monospace';
  ctx.fillText('16 WORKER THREADS  ·  LOCKED', 28, 106);

  // Thread utilization bars
  for (let i = 0; i < 16; i++) {
    const bx = 28 + i * 28.5;
    const bh = 36 + Math.floor(hash2(i, 9.2) * 44);
    ctx.fillStyle = 'rgba(100, 149, 237, 0.22)';
    ctx.fillRect(bx, 130, 20, 82);
    ctx.fillStyle = i % 3 === 0 ? '#93c5fd' : '#6495ed';
    ctx.fillRect(bx, 212 - bh, 20, bh);
  }

  return finalizeClampTexture(c, { isColor: true, anisotropy });
}

/**
 * Grounded Project Device 4: Bench Oscilloscope Volatility Display (Black-Scholes Visualizer)
 */
export function createBlackScholesScreenTexture(anisotropy = 8) {
  const w = 1024;
  const h = 768;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Deep CRT phosphor dark olive/charcoal
  const bg = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.6);
  bg.addColorStop(0, '#10241b');
  bg.addColorStop(1, '#070f0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Graticule grid
  ctx.strokeStyle = 'rgba(116, 224, 168, 0.14)';
  ctx.lineWidth = 1.5;
  for (let x = 64; x <= w - 64; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, h - 64);
    ctx.stroke();
  }
  for (let y = 64; y <= h - 64; y += 64) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(w - 64, y);
    ctx.stroke();
  }

  // Projected 3D Black-Scholes Option Surface Wireframe
  const cols = 16;
  const rows = 12;
  const proj = (u, v) => {
    // u: moneyness (-1..1), v: time to expiry (0..1)
    const callVal = Math.max(0, u * 0.65) + 0.34 * Math.exp(-u * u * 1.9) * (0.35 + v * 0.65);
    const sx = w * 0.52 + u * 270 - (v - 0.5) * 190;
    const sy = h * 0.66 - callVal * 260 + (v - 0.5) * 135 + u * 42;
    return [sx, sy];
  };

  ctx.lineWidth = 2.6;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    ctx.strokeStyle = `rgba(244, 201, 93, ${0.42 + v * 0.52})`;
    ctx.beginPath();
    for (let k = 0; k <= cols; k++) {
      const u = (k / cols) * 2 - 1;
      const [px, py] = proj(u, v);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  for (let k = 0; k <= cols; k++) {
    const u = (k / cols) * 2 - 1;
    ctx.strokeStyle = 'rgba(94, 234, 180, 0.52)';
    ctx.beginPath();
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const [px, py] = proj(u, v);
      if (r === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Telemetry header & Greeks readout
  ctx.fillStyle = '#f4c95d';
  ctx.font = '700 28px ui-monospace, Menlo, monospace';
  ctx.fillText('BLACK-SCHOLES  //  CALL SURFACE C(S, t)', 64, 108);

  ctx.fillStyle = '#7bf0c2';
  ctx.font = '600 24px ui-monospace, Menlo, monospace';
  ctx.fillText('Δ 0.618    Γ 0.039    Θ -0.024    ν 0.187    σ 24.5%', 64, h - 78);

  return finalizeClampTexture(c, { isColor: true, anisotropy });
}

/**
 * Smooth Radial Glow Sprite (embers, snow, dust motes)
 */
export function createSoftGlowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 244, 224, 0.72)');
  g.addColorStop(0.62, 'rgba(255, 210, 150, 0.18)');
  g.addColorStop(1, 'rgba(255, 200, 140, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
