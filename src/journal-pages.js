import * as THREE from 'three';

const PROJECT_NOTES = {
  'cursor-video': {
    fig: 'FIG. 01 · TIMELINE ENGINE',
    stamp: 'YOUTUBE DEMO',
    highlights: [
      'Prompt-driven edits applied directly to video timelines',
      'Cursor-inspired inline command palette for cuts & pacing',
      'Fast iterative preview loop designed for video creators',
    ],
    stack: ['TypeScript', 'FFmpeg', 'AI Agents', 'Timeline UI'],
    caption: 'Prompt-to-cut timeline architecture & audio waveform sync.',
  },
  'ai-workflows': {
    fig: 'FIG. 02 · CREATOR PIPELINES',
    stamp: 'YOUTUBE DEMO',
    highlights: [
      'Chameleon-branded automated end-to-end content workflows',
      'Modular stages chaining transcription, editing & formatting',
      'Built to remove repetitive production bottlenecks at scale',
    ],
    stack: ['Python', 'LLMs', 'Automation', 'Media Pipelines'],
    caption: 'Directed multi-stage creator automation graph.',
  },
  'cpp-encryptor': {
    fig: 'FIG. 03 · CONCURRENT CIPHER',
    stamp: 'GITHUB SOURCE',
    highlights: [
      'Parallel worker thread pool encrypting file chunks concurrently',
      'Lock-free work queue minimizing synchronization overhead',
      'High-throughput native C++ systems engineering & I/O',
    ],
    stack: ['C++17', 'Multithreading', 'Systems', 'Cryptography'],
    caption: 'Worker thread pool fanning file blocks across CPU cores.',
  },
  'black-scholes': {
    fig: 'FIG. 04 · QUANT SURFACE',
    stamp: 'GITHUB SOURCE',
    highlights: [
      'Interactive 3D options pricing surfaces across strike & expiry',
      'Live implied volatility & Greeks sensitivity (Δ, Γ, Θ, ν)',
      'Clean analytical visual explorer built in Python',
    ],
    stack: ['Python', 'NumPy', 'Quant Finance', 'Visualization'],
    caption: 'Call/Put pricing manifold & Greeks sensitivity contours.',
  },
};

function drawArchivalPaperBase(ctx, w, h, side /* 'left' | 'right' */) {
  // Warm aged cream engineering paper base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#efe5d1');
  bg.addColorStop(0.55, '#e8dcc3');
  bg.addColorStop(1, '#dfd0b3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic paper fiber grain speckles
  ctx.fillStyle = 'rgba(110, 86, 56, 0.035)';
  for (let i = 0; i < 650; i++) {
    const px = ((i * 197.3) % 1) * w;
    const py = ((i * 353.7) % 1) * h;
    const r = 0.8 + (i % 3) * 0.7;
    ctx.fillRect(px, py, r, r);
  }

  // Classic 5mm sepia/slate engineering graph-paper grid inside margins
  const padX = 64;
  const padTop = 84;
  const padBot = 76;
  const gridStep = 28;
  ctx.strokeStyle = 'rgba(84, 72, 56, 0.11)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = padX; x <= w - padX; x += gridStep) {
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, h - padBot);
  }
  for (let y = padTop; y <= h - padBot; y += gridStep) {
    ctx.moveTo(padX, y);
    ctx.lineTo(w - padX, y);
  }
  ctx.stroke();

  // Outer fine rule border
  ctx.strokeStyle = 'rgba(72, 58, 42, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(padX, padTop, w - padX * 2, h - padTop - padBot);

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
  edgeGrad.addColorStop(1, 'rgba(92, 64, 34, 0.14)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);
}

function drawTapedPrintSchematic(ctx, project, x, y, w, h) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.018);

  // Subtle paper drop shadow under the taped dark photographic print
  ctx.fillStyle = 'rgba(28, 18, 10, 0.24)';
  ctx.fillRect(-w / 2 + 6, -h / 2 + 10, w, h);

  // Matte photo print border
  ctx.fillStyle = '#f6f0e4';
  ctx.fillRect(-w / 2, -h / 2, w, h);

  // Deep charcoal darkroom schematic canvas inside the print
  const inset = 16;
  const iw = w - inset * 2;
  const ih = h - inset * 2;
  const ox = -iw / 2;
  const oy = -ih / 2;

  const pbg = ctx.createLinearGradient(ox, oy, ox, oy + ih);
  pbg.addColorStop(0, '#14191e');
  pbg.addColorStop(1, '#0d1014');
  ctx.fillStyle = pbg;
  ctx.fillRect(ox, oy, iw, ih);

  // Subtle dark blueprint grid inside the print
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = ox + 28; gx < ox + iw; gx += 28) {
    ctx.moveTo(gx, oy);
    ctx.lineTo(gx, oy + ih);
  }
  for (let gy = oy + 28; gy < oy + ih; gy += 28) {
    ctx.moveTo(ox, gy);
    ctx.lineTo(ox + iw, gy);
  }
  ctx.stroke();

  const accent = project.accent || '#f2a65a';

  if (project.id === 'cursor-video') {
    // AI-native video timeline + waveform + prompt command bar
    ctx.fillStyle = 'rgba(255, 107, 107, 0.14)';
    ctx.fillRect(ox + 26, oy + 28, iw - 52, 46);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(ox + 26, oy + 28, iw - 52, 46);
    ctx.fillStyle = '#f8ece0';
    ctx.font = '600 18px ui-monospace, Menlo, monospace';
    ctx.fillText('> trim dead air & match warm 35mm grade', ox + 42, oy + 57);

    // Multi-track timeline clips
    const tracks = [
      { y: 112, h: 48, clips: [[26, 175, '#e85d5d'], [212, 220, '#d97b43'], [444, 140, '#e85d5d']] },
      { y: 176, h: 42, clips: [[64, 240, '#3a8fb7'], [316, 268, '#2ec4b6']] },
      { y: 234, h: 52, clips: [[26, 558, '#273540']] },
    ];
    for (const tr of tracks) {
      for (const [cx, cw, col] of tr.clips) {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(ox + cx, oy + tr.y, Math.min(cw, iw - cx - 26), tr.h);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.strokeRect(ox + cx, oy + tr.y, Math.min(cw, iw - cx - 26), tr.h);
      }
    }
    // Audio waveform on bottom track
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let sx = 34; sx < iw - 34; sx += 5) {
      const amp = 4 + Math.abs(Math.sin(sx * 0.14) * Math.cos(sx * 0.043)) * 20;
      ctx.moveTo(ox + sx, oy + 260 - amp);
      ctx.lineTo(ox + sx, oy + 260 + amp);
    }
    ctx.stroke();

    // Glowing razor playhead
    const px = ox + iw * 0.44;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px, oy + 94);
    ctx.lineTo(px, oy + ih - 24);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(px - 10, oy + 92);
    ctx.lineTo(px + 10, oy + 92);
    ctx.lineTo(px, oy + 108);
    ctx.closePath();
    ctx.fill();
  } else if (project.id === 'ai-workflows') {
    // Connected Chameleon AI creator automation node graph
    const nodes = [
      { x: 96, y: 112, title: 'RAW FOOTAGE', sub: 'Ingest' },
      { x: 310, y: 84, title: 'WHISPER ASR', sub: 'Transcript' },
      { x: 310, y: 214, title: 'SCENE DETECT', sub: 'Vision' },
      { x: 515, y: 150, title: 'CREATOR CUT', sub: 'Export 4K' },
    ];
    const edges = [[0, 1], [0, 2], [1, 3], [2, 3]];
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    for (const [a, b] of edges) {
      const na = nodes[a], nb = nodes[b];
      ctx.beginPath();
      ctx.moveTo(ox + na.x + 68, oy + na.y);
      ctx.bezierCurveTo(
        ox + (na.x + nb.x) / 2, oy + na.y,
        ox + (na.x + nb.x) / 2, oy + nb.y,
        ox + nb.x - 68, oy + nb.y
      );
      ctx.stroke();
    }
    for (const n of nodes) {
      ctx.fillStyle = '#1b262c';
      ctx.fillRect(ox + n.x - 68, oy + n.y - 32, 136, 64);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(ox + n.x - 68, oy + n.y - 32, 136, 64);
      ctx.fillStyle = '#f2f7f6';
      ctx.font = '700 13px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(n.title, ox + n.x, oy + n.y - 4);
      ctx.fillStyle = accent;
      ctx.font = '500 12px ui-monospace, Menlo, monospace';
      ctx.fillText(n.sub, ox + n.x, oy + n.y + 16);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(46, 196, 182, 0.72)';
    ctx.font = '600 14px ui-monospace, Menlo, monospace';
    ctx.fillText('CHAMELEON ENGINE · AUTOMATED PIPELINE', ox + 28, oy + ih - 24);
  } else if (project.id === 'cpp-encryptor') {
    // Parallel worker thread pool cipher schematic
    ctx.fillStyle = '#9bb8f5';
    ctx.font = '700 15px ui-monospace, Menlo, monospace';
    ctx.fillText('C++ WORKER THREAD POOL · CHUNKED CIPHER', ox + 26, oy + 40);

    for (let t = 0; t < 6; t++) {
      const ty = oy + 68 + t * 38;
      ctx.fillStyle = 'rgba(100, 149, 237, 0.16)';
      ctx.fillRect(ox + 26, ty, 96, 26);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(ox + 26, ty, 96, 26);
      ctx.fillStyle = '#dce8ff';
      ctx.font = '600 13px ui-monospace, Menlo, monospace';
      ctx.fillText(`THREAD 0${t}`, ox + 36, ty + 18);

      // Animated-style progress bar segments
      const segW = 240 + ((t * 53) % 140);
      ctx.fillStyle = 'rgba(100, 149, 237, 0.65)';
      ctx.fillRect(ox + 144, ty + 4, segW, 18);
      ctx.fillStyle = '#f2a65a';
      ctx.fillRect(ox + 144 + segW + 6, ty + 4, 22, 18);
    }
    ctx.fillStyle = '#74e8b4';
    ctx.font = '700 15px ui-monospace, Menlo, monospace';
    ctx.fillText('LOCK-FREE QUEUE · ZERO-COPY FILE I/O', ox + 26, oy + ih - 22);
  } else {
    // Black-Scholes 3D Implied Volatility & Call Price Wireframe Manifold
    ctx.fillStyle = '#f4c95d';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText('C(S,t) = S·N(d₁) − K·e⁻ʳᵀ·N(d₂)', ox + 28, oy + 42);

    const rows = 10;
    const cols = 14;
    const projPt = (u, v) => {
      const zVal = Math.exp(-Math.pow((u - 0.52) * 2.3, 2)) * (0.28 + 0.72 * v) + u * 0.35;
      const px = ox + iw * 0.16 + u * iw * 0.56 + v * iw * 0.2;
      const py = oy + ih * 0.78 - v * ih * 0.24 - zVal * ih * 0.44;
      return [px, py];
    };
    ctx.strokeStyle = 'rgba(244, 201, 93, 0.72)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const [px, py] = projPt(c / cols, r / rows);
        if (c === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(242, 166, 90, 0.35)';
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const [px, py] = projPt(c / cols, r / rows);
        if (r === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#e8dcc3';
    ctx.font = '600 14px ui-monospace, Menlo, monospace';
    ctx.fillText('Δ 0.624   Γ 0.041   Θ −0.118   ν 0.285', ox + 28, oy + ih - 22);
  }

  // Translucent archival masking tape strips holding the top-left & bottom-right corners!
  const drawTape = (tx, ty, rot) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(232, 214, 174, 0.72)';
    ctx.fillRect(-52, -16, 104, 32);
    ctx.strokeStyle = 'rgba(140, 114, 76, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-52, -16, 104, 32);
    ctx.restore();
  };
  drawTape(-w / 2 + 24, -h / 2 + 12, -0.58);
  drawTape(w / 2 - 22, h / 2 - 12, -0.52);

  ctx.restore();
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function createJournalSpreadTextures(project, idx, total, maxAnisotropy = 8) {
  const w = 840;
  const h = 1080;
  const meta = PROJECT_NOTES[project.id] || {
    fig: `FIG. 0${idx + 1}`,
    stamp: 'PROJECT LINK',
    highlights: [project.summary],
    stack: [project.tag],
    caption: project.displayTitle,
  };

  // ---- LEFT PAGE: VISUAL SCHEMATIC & TAPED PRINT ----
  const leftCv = document.createElement('canvas');
  leftCv.width = w;
  leftCv.height = h;
  const lctx = leftCv.getContext('2d');
  drawArchivalPaperBase(lctx, w, h, 'left');

  // Running header
  lctx.fillStyle = '#5a4736';
  lctx.font = '700 19px ui-monospace, Menlo, monospace';
  lctx.fillText('JONATHAN MCKESEY · FIELD LOG', 66, 62);
  lctx.textAlign = 'right';
  lctx.fillStyle = '#8b6a47';
  lctx.fillText(meta.fig, w - 66, 62);
  lctx.textAlign = 'left';

  // Taped-in matte blueprint schematic print
  drawTapedPrintSchematic(lctx, project, 82, 134, w - 164, 410);

  // Caption & hand-inked schematic divider
  lctx.fillStyle = '#4a3a2b';
  lctx.font = 'italic 23px Georgia, serif';
  const capLines = wrapLines(lctx, meta.caption, w - 168);
  capLines.forEach((line, i) => lctx.fillText(line, 86, 608 + i * 32));

  // Tech stack inked stamps on lower-left page
  lctx.fillStyle = '#7b5e42';
  lctx.font = '700 18px ui-monospace, Menlo, monospace';
  lctx.fillText('STACK & TOOLING', 86, 720);

  let sx = 86;
  let sy = 750;
  lctx.font = '600 20px ui-monospace, Menlo, monospace';
  for (const tag of meta.stack) {
    const tw = lctx.measureText(tag).width + 32;
    if (sx + tw > w - 86) {
      sx = 86;
      sy += 52;
    }
    lctx.fillStyle = 'rgba(72, 52, 34, 0.08)';
    lctx.fillRect(sx, sy, tw, 38);
    lctx.strokeStyle = 'rgba(72, 52, 34, 0.42)';
    lctx.lineWidth = 1.6;
    lctx.strokeRect(sx, sy, tw, 38);
    lctx.fillStyle = '#2d2118';
    lctx.fillText(tag, sx + 16, sy + 26);
    sx += tw + 14;
  }

  // Subtle corner page navigation cue on bottom-left
  lctx.fillStyle = '#7b5e42';
  lctx.font = '700 19px ui-monospace, Menlo, monospace';
  lctx.fillText(`← PREV PAGE`, 66, h - 34);
  lctx.textAlign = 'right';
  lctx.fillStyle = 'rgba(90, 71, 54, 0.65)';
  lctx.fillText(`P. ${idx * 2 + 1}`, w - 66, h - 34);

  // ---- RIGHT PAGE: EDITORIAL SPEC SHEET & NOTES ----
  const rightCv = document.createElement('canvas');
  rightCv.width = w;
  rightCv.height = h;
  const rctx = rightCv.getContext('2d');
  drawArchivalPaperBase(rctx, w, h, 'right');

  // Top index header
  rctx.fillStyle = '#8b6a47';
  rctx.font = '700 19px ui-monospace, Menlo, monospace';
  rctx.fillText(`PROJECT 0${idx + 1} / 0${total}`, 66, 62);
  rctx.textAlign = 'right';
  rctx.fillStyle = '#5a4736';
  rctx.fillText(project.tag.toUpperCase(), w - 66, 62);
  rctx.textAlign = 'left';

  // Bold inked serif title
  rctx.fillStyle = '#1e1610';
  rctx.font = '700 50px Georgia, serif';
  const titleLines = wrapLines(rctx, project.displayTitle, w - 168);
  let cursorY = 176;
  for (const line of titleLines) {
    rctx.fillText(line, 86, cursorY);
    cursorY += 58;
  }

  // Hand-drawn fountain-pen double rule under title
  rctx.strokeStyle = project.accent || '#8c4b27';
  rctx.lineWidth = 4;
  rctx.beginPath();
  rctx.moveTo(86, cursorY - 12);
  rctx.lineTo(w - 110, cursorY - 12);
  rctx.stroke();

  // Overview paragraph
  cursorY += 34;
  rctx.fillStyle = '#33261c';
  rctx.font = '400 27px Georgia, serif';
  const descLines = wrapLines(rctx, project.summary, w - 172);
  for (const line of descLines) {
    rctx.fillText(line, 86, cursorY);
    cursorY += 40;
  }

  // Engineering notes bullets
  cursorY += 30;
  rctx.fillStyle = '#7b5e42';
  rctx.font = '700 19px ui-monospace, Menlo, monospace';
  rctx.fillText('ENGINEERING NOTES', 86, cursorY);
  cursorY += 38;

  rctx.fillStyle = '#291e16';
  rctx.font = '400 24px Georgia, serif';
  for (const item of meta.highlights) {
    rctx.fillStyle = project.accent || '#9c4d24';
    rctx.fillText('◆', 86, cursorY);
    rctx.fillStyle = '#291e16';
    const bLines = wrapLines(rctx, item, w - 208);
    for (const bl of bLines) {
      rctx.fillText(bl, 120, cursorY);
      cursorY += 35;
    }
    cursorY += 14;
  }

  // Rubber-ink reference stamp near bottom
  const stampY = h - 186;
  rctx.save();
  rctx.translate(226, stampY);
  rctx.rotate(-0.045);
  rctx.strokeStyle = '#8e2d24';
  rctx.lineWidth = 3.2;
  rctx.strokeRect(-138, -32, 276, 64);
  rctx.strokeStyle = 'rgba(142, 45, 36, 0.45)';
  rctx.lineWidth = 1.2;
  rctx.strokeRect(-132, -26, 264, 52);
  rctx.fillStyle = '#8e2d24';
  rctx.font = '700 22px ui-monospace, Menlo, monospace';
  rctx.textAlign = 'center';
  rctx.fillText(`${meta.stamp} ↗`, 0, 8);
  rctx.restore();

  // Bottom-right page turn cue
  rctx.textAlign = 'left';
  rctx.fillStyle = 'rgba(90, 71, 54, 0.65)';
  rctx.font = '700 19px ui-monospace, Menlo, monospace';
  rctx.fillText(`P. ${idx * 2 + 2}`, 66, h - 34);
  rctx.textAlign = 'right';
  rctx.fillStyle = '#7b5e42';
  rctx.fillText('NEXT PAGE →', w - 66, h - 34);

  const makeTex = (cv) => {
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    leftTex: makeTex(leftCv),
    rightTex: makeTex(rightCv),
  };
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
