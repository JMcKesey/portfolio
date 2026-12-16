import * as THREE from 'three';

const RULE_START_Y = 160;
const RULE_STEP_Y = 44;
const RULE_COUNT = 19;

/**
 * Draws authentic warm cream college-ruled lined notebook paper (no images, no grid clutter)
 * with delicate slate-blue horizontal rules, a soft crimson vertical margin rule,
 * subtle paper fiber grain, and a realistic bound center-gutter crease shadow.
 */
function drawLinedNotebookPaper(ctx, w, h, side /* 'left' | 'right' */) {
  // Warm cream archival notebook paper base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f2e8d4');
  bg.addColorStop(0.55, '#ebdec4');
  bg.addColorStop(1, '#e1d1b3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic paper fiber grain speckles
  ctx.fillStyle = 'rgba(110, 86, 56, 0.038)';
  for (let i = 0; i < 720; i++) {
    const px = ((i * 197.3) % 1) * w;
    const py = ((i * 353.7) % 1) * h;
    const r = 0.8 + (i % 3) * 0.7;
    ctx.fillRect(px, py, r, r);
  }

  // Classic horizontal college-ruled lines across the full page width
  const lineLeft = side === 'left' ? 42 : 34;
  const lineRight = side === 'left' ? w - 34 : w - 42;
  ctx.strokeStyle = 'rgba(88, 118, 152, 0.30)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  for (let r = 0; r < RULE_COUNT; r++) {
    const ry = RULE_START_Y + r * RULE_STEP_Y;
    ctx.moveTo(lineLeft, ry);
    ctx.lineTo(lineRight, ry);
  }
  ctx.stroke();

  // Faint crimson vertical left margin rule
  const marginX = side === 'left' ? 116 : 124;
  ctx.strokeStyle = 'rgba(176, 82, 78, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(marginX, 34);
  ctx.lineTo(marginX, h - 34);
  ctx.stroke();

  // Realistic soft spine-gutter crease shadow along the bound inner edge
  const gutterW = 92;
  const g =
    side === 'left'
      ? ctx.createLinearGradient(w - gutterW, 0, w, 0)
      : ctx.createLinearGradient(0, 0, gutterW, 0);
  if (side === 'left') {
    g.addColorStop(0, 'rgba(34, 22, 12, 0)');
    g.addColorStop(0.65, 'rgba(34, 22, 12, 0.12)');
    g.addColorStop(1, 'rgba(24, 15, 8, 0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(w - gutterW, 0, gutterW, h);
  } else {
    g.addColorStop(0, 'rgba(24, 15, 8, 0.42)');
    g.addColorStop(0.35, 'rgba(34, 22, 12, 0.12)');
    g.addColorStop(1, 'rgba(34, 22, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, gutterW, h);
  }

  // Soft outer deckled-edge warmth
  const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.34, w * 0.5, h * 0.5, w * 0.78);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(92, 64, 34, 0.13)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draws text in a realistic #2 HB graphite pencil style with soft lead grain & slight stroke texture.
 */
function drawPencilText(ctx, text, x, y, size = 34, { align = 'left', alpha = 0.86 } = {}) {
  ctx.save();
  ctx.textAlign = align;
  ctx.font = `400 ${size}px "Shadows Into Light", "Caveat", "Bradley Hand", cursive`;
  // Main graphite lead stroke
  ctx.fillStyle = `rgba(58, 54, 49, ${alpha})`;
  ctx.fillText(text, x, y);
  // Subtle dry-graphite tooth offset for authentic pencil feel
  ctx.fillStyle = `rgba(88, 82, 74, ${alpha * 0.28})`;
  ctx.fillText(text, x + 0.8, y + 0.5);
  ctx.restore();
}

/**
 * Wraps user-authored multi-line notes (preserving explicit blank lines & paragraphs) onto the ruled lines.
 */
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
 * Renders a clean 2-page lined notebook spread for a project — zero diagrams, zero AI-generated text.
 * Writes the project's title in graphite pencil at the top of the left page and renders whatever
 * personal notes Jonathan adds in `project.journalPages.left` / `project.journalPages.right`
 * directly onto the college-ruled lines in pencil handwriting!
 */
export function createJournalSpreadTextures(project, idx, total, maxAnisotropy = 8) {
  const w = 840;
  const h = 1080;

  const leftCv = document.createElement('canvas');
  leftCv.width = w;
  leftCv.height = h;
  const lctx = leftCv.getContext('2d');

  const rightCv = document.createElement('canvas');
  rightCv.width = w;
  rightCv.height = h;
  const rctx = rightCv.getContext('2d');

  const leftTex = new THREE.CanvasTexture(leftCv);
  leftTex.colorSpace = THREE.SRGBColorSpace;
  leftTex.anisotropy = maxAnisotropy;

  const rightTex = new THREE.CanvasTexture(rightCv);
  rightTex.colorSpace = THREE.SRGBColorSpace;
  rightTex.anisotropy = maxAnisotropy;

  function render() {
    // ---- LEFT LINED PAGE ----
    drawLinedNotebookPaper(lctx, w, h, 'left');

    const leftTextX = 136;
    const leftMaxW = w - leftTextX - 96;

    // Penciled project title resting cleanly on Line 1 with a light hand-sketched graphite underline
    const titleY = RULE_START_Y - 8;
    drawPencilText(lctx, project.displayTitle, leftTextX, titleY, 46, { alpha: 0.9 });

    // Light hand-drawn pencil underline beneath the title
    lctx.save();
    lctx.font = '400 46px "Shadows Into Light", "Caveat", cursive';
    const titleW = Math.min(leftMaxW, lctx.measureText(project.displayTitle).width + 14);
    lctx.strokeStyle = 'rgba(62, 58, 52, 0.52)';
    lctx.lineWidth = 2.2;
    lctx.lineCap = 'round';
    lctx.beginPath();
    lctx.moveTo(leftTextX - 2, RULE_START_Y + 4);
    lctx.quadraticCurveTo(leftTextX + titleW * 0.5, RULE_START_Y + 7, leftTextX + titleW, RULE_START_Y + 3);
    lctx.stroke();
    lctx.restore();

    // Render Jonathan's own left-page penciled notes starting on Line 3 (with automatic spillover to right page if needed!)
    const leftRaw = project.journalPages?.left || '';
    const leftCapacity = RULE_COUNT - 2; // rows 2 .. RULE_COUNT-1
    let overflowLines = [];
    if (leftRaw.trim()) {
      lctx.font = '400 33px "Shadows Into Light", "Caveat", cursive';
      const lines = wrapParagraphs(lctx, leftRaw, leftMaxW);
      lines.slice(0, leftCapacity).forEach((line, i) => {
        const row = 2 + i;
        if (line) drawPencilText(lctx, line, leftTextX, RULE_START_Y + row * RULE_STEP_Y - 8, 33);
      });
      if (lines.length > leftCapacity) {
        overflowLines = lines.slice(leftCapacity);
      }
    }

    // Subtle penciled page number & prev-page cue at bottom
    drawPencilText(lctx, '← prev', 52, h - 36, 26, { alpha: 0.55 });
    drawPencilText(lctx, `${idx * 2 + 1}`, w - 82, h - 36, 26, { align: 'right', alpha: 0.5 });

    // ---- RIGHT LINED PAGE ----
    drawLinedNotebookPaper(rctx, w, h, 'right');

    const rightTextX = 144;
    const rightMaxW = w - rightTextX - 72;

    // Subtle penciled spread index at top-right margin
    drawPencilText(rctx, `0${idx + 1} / 0${total}`, w - 68, 108, 28, { align: 'right', alpha: 0.52 });

    // Render any overflow from left page followed by explicit right-page notes
    const rightRaw = project.journalPages?.right || '';
    const rightLines = [...overflowLines];
    if (rightRaw.trim()) {
      if (rightLines.length > 0) rightLines.push('');
      rctx.font = '400 33px "Shadows Into Light", "Caveat", cursive';
      rightLines.push(...wrapParagraphs(rctx, rightRaw, rightMaxW));
    }
    rightLines.forEach((line, i) => {
      if (i >= RULE_COUNT) return;
      if (line) drawPencilText(rctx, line, rightTextX, RULE_START_Y + i * RULE_STEP_Y - 8, 33);
    });

    // Subtle penciled page number & next-page cue at bottom
    drawPencilText(rctx, `${idx * 2 + 2}`, 96, h - 36, 26, { alpha: 0.5 });
    drawPencilText(rctx, 'next →', w - 54, h - 36, 26, { align: 'right', alpha: 0.55 });

    leftTex.needsUpdate = true;
    rightTex.needsUpdate = true;
  }

  render();
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([
      document.fonts.load('400 46px "Shadows Into Light"'),
      document.fonts.load('400 34px "Shadows Into Light"'),
      document.fonts.ready,
    ])
      .then(() => render())
      .catch(() => {});
  }

  return { leftTex, rightTex };
}

/**
 * Embossed Gold-Foil Leather Hardcover Texture (visible when the journal starts closed)
 */
export function createJournalFrontCoverTexture(maxAnisotropy = 8) {
  const w = 768;
  const h = 1024;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  // Deep cognac-espresso aged leather base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#3e2315');
  bg.addColorStop(0.5, '#331c10');
  bg.addColorStop(1, '#24120a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle leather pebble grain & worn edge patina
  ctx.fillStyle = 'rgba(255, 220, 175, 0.025)';
  for (let i = 0; i < 1600; i++) {
    const px = ((i * 223.7) % 1) * w;
    const py = ((i * 419.3) % 1) * h;
    ctx.fillRect(px, py, 2, 2);
  }
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(130, 74, 38, 0.14)');
  vig.addColorStop(1, 'rgba(12, 6, 3, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Spine rib shadow along left edge
  const spineGrad = ctx.createLinearGradient(0, 0, 72, 0);
  spineGrad.addColorStop(0, 'rgba(10, 5, 2, 0.72)');
  spineGrad.addColorStop(0.55, 'rgba(16, 8, 4, 0.22)');
  spineGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 72, h);

  // Double blind-tooled & gold-foil frame
  ctx.strokeStyle = 'rgba(218, 174, 96, 0.65)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(72, 68, w - 134, h - 136);
  ctx.strokeStyle = 'rgba(218, 174, 96, 0.3)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(86, 82, w - 162, h - 164);

  // Subtle gold-foil alpine ridge emblem above title
  ctx.strokeStyle = 'rgba(222, 180, 104, 0.75)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, 326);
  ctx.lineTo(w * 0.44, 270);
  ctx.lineTo(w * 0.50, 302);
  ctx.lineTo(w * 0.57, 254);
  ctx.lineTo(w * 0.68, 326);
  ctx.stroke();

  // Embossed gold-foil serif title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9ae62';
  ctx.font = '700 48px Georgia, serif';
  ctx.fillText('ENGINEERING', w * 0.51, 422);
  ctx.fillText('LOG', w * 0.51, 482);

  // Ornamental gold rule
  ctx.strokeStyle = 'rgba(217, 174, 98, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, 526);
  ctx.lineTo(w * 0.72, 526);
  ctx.stroke();

  ctx.fillStyle = 'rgba(226, 188, 118, 0.85)';
  ctx.font = '600 22px ui-monospace, Menlo, monospace';
  ctx.fillText('JONATHAN MCKESEY', w * 0.51, 582);

  ctx.fillStyle = 'rgba(204, 164, 96, 0.65)';
  ctx.font = '500 18px ui-monospace, Menlo, monospace';
  ctx.fillText('PROJECTS & FIELD NOTES · VOL. IV', w * 0.51, h - 132);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Vintage Embossed Inner-Lid Cigar Humidor Lithograph Label
 */
export function createCigarBoxLabelTexture(maxAnisotropy = 8) {
  const w = 512;
  const h = 340;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = '#ead9b7';
  ctx.fillRect(0, 0, w, h);

  // Vintage crimson & gold lithograph border
  ctx.strokeStyle = '#7a1f1b';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#b98937';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Medallion crest
  ctx.fillStyle = '#7a1f1b';
  ctx.beginPath();
  ctx.arc(w / 2, 118, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d4a64c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#f2d38a';
  ctx.font = '700 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('JM', w / 2, 127);

  ctx.fillStyle = '#2d1a10';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('RESERVA PRIVADA', w / 2, 206);

  ctx.fillStyle = '#7a1f1b';
  ctx.font = '700 16px ui-monospace, Menlo, monospace';
  ctx.fillText('HECHO A MANO · SELECCIÓN MADURO', w / 2, 244);

  ctx.fillStyle = '#6c5234';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('Alpine Study Humidor · Cedar Aged', w / 2, 282);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
