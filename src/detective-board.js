import * as THREE from 'three';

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
  const geo = new THREE.PlaneGeometry(w, h, 20, 20);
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
 * Creates a realistic crumpled-paper dossier texture + matching crumple bumpMap
 * with the real company SVG logo printed directly onto the paper (multiply ink filter + crease lighting!).
 */
function createDossierPaperPBR(spec, maxAniso) {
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

    // Fine organic paper fiber speckles
    for (let i = 0; i < 3800; i++) {
      const px = hash2(i + spec.seed * 31, 1.9) * w;
      const py = hash2(i + spec.seed * 17, 7.3) * h;
      const dark = i % 3 !== 0;
      ctx.fillStyle = dark ? 'rgba(84, 62, 38, 0.065)' : 'rgba(255, 250, 240, 0.09)';
      ctx.fillRect(px, py, 2 + (i % 2), 1.5);
    }

    // Subtle aged edge darkening & faint handling patina
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.25, w * 0.5, h * 0.5, w * 0.66);
    vig.addColorStop(0, 'rgba(255, 252, 244, 0.04)');
    vig.addColorStop(0.75, 'rgba(128, 96, 58, 0.07)');
    vig.addColorStop(1, 'rgba(72, 48, 24, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle vintage index-card ruled framing & dossier stamp header
    ctx.strokeStyle = 'rgba(72, 54, 38, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Subtle horizontal lined notepad rules near bottom metadata area
    ctx.strokeStyle = 'rgba(104, 128, 152, 0.2)';
    ctx.lineWidth = 1.5;
    for (const ly of [392, 438, 484]) {
      ctx.beginPath();
      ctx.moveTo(42, ly);
      ctx.lineTo(w - 42, ly);
      ctx.stroke();
    }

    // Top-left & top-right dossier filing metadata
    ctx.fillStyle = 'rgba(64, 48, 34, 0.78)';
    ctx.font = '700 20px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FILE #0${spec.order}`, 42, 62);
    ctx.textAlign = 'right';
    ctx.fillStyle = spec.order === 5 ? '#9c261d' : 'rgba(72, 54, 38, 0.72)';
    ctx.fillText(spec.tag.toUpperCase(), w - 42, 62);

    // Pushpin hole ring at top-center
    ctx.beginPath();
    ctx.arc(w * 0.5, 52, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 28, 16, 0.32)';
    ctx.fill();

    // 2. PRINTED REAL COMPANY LOGO ON PAPER (Multiply ink blend + slight print aging!)
    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      const maxW = w * (spec.logoScaleW || 0.68);
      const maxH = h * (spec.logoScaleH || 0.38);
      const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
      let dw = maxW;
      let dh = dw / aspect;
      if (dh > maxH) {
        dh = maxH;
        dw = dh * aspect;
      }
      const lx = (w - dw) * 0.5;
      const ly = 248 - dh * 0.5;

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
      ctx.globalAlpha = 0.9;
      ctx.drawImage(tmp, lx, ly, dw, dh);
      ctx.restore();
    } else {
      // Clean typographic fallback while SVG loads
      ctx.fillStyle = '#2a221c';
      ctx.font = '700 54px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(spec.displayName, w * 0.5, 240);
    }

    // 3. Typewriter company & role stamp below logo
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(40, 30, 22, 0.88)';
    ctx.font = '700 28px Georgia, "Times New Roman", serif';
    ctx.fillText(spec.displayName, w * 0.5, 424);

    ctx.fillStyle = 'rgba(72, 54, 38, 0.8)';
    ctx.font = '600 20px ui-monospace, Menlo, monospace';
    ctx.fillText(spec.roleLine, w * 0.5, 470);

    // 4. REALISTIC CRUMPLED PAPER FOLDS OVERLAY (drawn ON TOP of the printed logo so creases visibly bend & shade the ink!)
    // Also populate matching height/bumpMap from the exact same crumple field!
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    // Draw subtle diagonal fold crease lines & soft shadow/highlight gradients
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
      ctx.strokeStyle = 'rgba(54, 36, 18, 0.085)';
      ctx.lineWidth = 10 + (k % 3) * 4;
      ctx.lineCap = 'round';
      ctx.filter = 'blur(5px)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Thin bright catchlight ridge along fold crest
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.22)';
      ctx.lineWidth = 2.2;
      ctx.filter = 'blur(1px)';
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
      bctx.filter = 'blur(4px)';
      bctx.beginPath();
      bctx.moveTo(x1, y1);
      bctx.lineTo(x2, y2);
      bctx.stroke();
      bctx.restore();
    }

    // Subtle mottled paper grain over bumpMap
    for (let i = 0; i < 2400; i++) {
      const px = hash2(i + spec.seed * 7, 5.1) * w;
      const py = hash2(i + spec.seed * 29, 9.7) * h;
      bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      bctx.fillRect(px, py, 3, 3);
    }

    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
  }

  render();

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
function createStickyNoteTexture(textLines, arrowDir, maxAniso) {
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

    // Subtle top adhesive band tint & paper fiber grain
    ctx.fillStyle = 'rgba(130, 96, 30, 0.08)';
    ctx.fillRect(0, 0, w, 32);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(90,65,20,0.05)' : 'rgba(255,252,225,0.08)';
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
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#241b16';
    ctx.font = '700 58px "Caveat", "Bradley Hand", "Marker Felt", cursive';
    const baseY = textLines.length === 1 ? 132 : 106;
    textLines.forEach((line, idx) => {
      ctx.fillText(line, w * 0.5, baseY + idx * 58);
    });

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

  render();
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load('700 58px "Caveat"'), document.fonts.ready])
      .then(() => render())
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
  workGroup,
  boardW,
  boardH,
  maxAnisotropy,
  matBrushedAlum,
  registerInteractive,
}) {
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

    // Slightly crumpled 3D paper sheet with printed real company logo
    const paperPBR = createDossierPaperPBR(spec, maxAnisotropy);
    const paperGeo = createCrumpledPaperGeometry(spec.w, spec.h, spec.seed);
    const paperMat = new THREE.MeshStandardMaterial({
      map: paperPBR.map,
      bumpMap: paperPBR.bumpMap,
      bumpScale: 0.005,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.position.z = 0.002;
    paperMesh.castShadow = true;
    paperMesh.receiveShadow = true;
    cardGroup.add(paperMesh);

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
      paperMesh,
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
      phase: 'pinned', // 'pinned' | 'pulling' | 'dragging' | 'placing' | 'pushing'
      pinPull: 0,      // 0 = firmly pushed into cork, 1 = pulled out between fingers
      paperLift: 0,    // 0 = resting flat on cork, 1 = lifted off board while moving
      onPinPushCb: null,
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
    for (let i = 0; i < pts.length; i++) {
      yarnKnots[i].position.copy(pts[i]);
      yarnKnots[i].position.z -= 0.001;
    }
    for (let i = 0; i < pts.length - 1; i++) {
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

    const nTex = createStickyNoteTexture(n.lines, n.arrow, maxAnisotropy);
    const nGeo = createCrumpledPaperGeometry(n.w, n.h, n.seed);
    const nMesh = new THREE.Mesh(
      nGeo,
      new THREE.MeshStandardMaterial({
        map: nTex,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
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

  // ---- INTERACTIVE PIN PULL-OUT -> MOVE PAPER -> PIN BACK IN CONTROLLER ----
  let activeDragId = null;
  let dragOffX = 0;
  let dragOffY = 0;
  const boardPlane = new THREE.Plane();
  const tmpPlanePt = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpInvMat = new THREE.Matrix4();
  const tmpLocalPt = new THREE.Vector3();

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
    const item = dragItems.get(id);
    if (!item) return false;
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

  function update(dt) {
    const safeDt = Math.min(dt, 0.05);
    let yarnNeedsUpdate = false;

    for (const item of dragItems.values()) {
      if (item.phase === 'pinned') continue;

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
    update,
  };
}
