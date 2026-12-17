import * as THREE from 'three';

const RULE_START_Y = 186;
const RULE_STEP_Y = 55;
const RULE_COUNT = 19;

/**
 * Draws authentic high-DPI warm cream college-ruled lined notebook paper
 * with delicate slate-blue horizontal rules, soft crimson vertical margin rule,
 * subtle paper fiber grain, and a realistic bound center-gutter crease shadow.
 */
function drawNotebookPaper(ctx, w, h, side, ruled = true) {
  // Warm cream archival notebook paper base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f4ebd8');
  bg.addColorStop(0.55, '#ede1c8');
  bg.addColorStop(1, '#e3d3b6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic paper fiber grain speckles
  ctx.fillStyle = 'rgba(110, 86, 56, 0.036)';
  for (let i = 0; i < 950; i++) {
    const px = ((i * 197.3) % 1) * w;
    const py = ((i * 353.7) % 1) * h;
    const r = 0.9 + (i % 3) * 0.7;
    ctx.fillRect(px, py, r, r);
  }

  if (ruled) {
    const lineLeft = side === 'left' ? 48 : 38;
    const lineRight = side === 'left' ? w - 38 : w - 48;
    ctx.strokeStyle = 'rgba(84, 114, 150, 0.30)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let r = 0; r < RULE_COUNT; r++) {
      const ry = RULE_START_Y + r * RULE_STEP_Y;
      ctx.moveTo(lineLeft, ry);
      ctx.lineTo(lineRight, ry);
    }
    ctx.stroke();

    const marginX = side === 'left' ? 132 : 142;
    ctx.strokeStyle = 'rgba(176, 82, 78, 0.30)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(marginX, 40);
    ctx.lineTo(marginX, h - 40);
    ctx.stroke();
  }

  // Realistic soft spine-gutter crease shadow along the bound inner edge
  const gutterW = 104;
  const g =
    side === 'left'
      ? ctx.createLinearGradient(w - gutterW, 0, w, 0)
      : ctx.createLinearGradient(0, 0, gutterW, 0);
  if (side === 'left') {
    g.addColorStop(0, 'rgba(34, 22, 12, 0)');
    g.addColorStop(0.65, 'rgba(34, 22, 12, 0.11)');
    g.addColorStop(1, 'rgba(24, 15, 8, 0.40)');
    ctx.fillStyle = g;
    ctx.fillRect(w - gutterW, 0, gutterW, h);
  } else {
    g.addColorStop(0, 'rgba(24, 15, 8, 0.40)');
    g.addColorStop(0.35, 'rgba(34, 22, 12, 0.11)');
    g.addColorStop(1, 'rgba(34, 22, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, gutterW, h);
  }

  // Soft outer deckled-edge warmth
  const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.36, w * 0.5, h * 0.5, w * 0.78);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(92, 64, 34, 0.12)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draws crisp, effortlessly readable #2 HB graphite pencil handwriting with subtle lead grain.
 */
function drawPencilText(ctx, text, x, y, size = 42, { align = 'left', alpha = 0.94, color = null } = {}) {
  ctx.save();
  ctx.textAlign = align;
  ctx.font = `400 ${size}px "Shadows Into Light", "Caveat", "Bradley Hand", cursive`;
  ctx.fillStyle = color || `rgba(42, 38, 34, ${alpha})`;
  ctx.fillText(text, x, y);
  // Subtle dry-graphite tooth micro-offset for authentic hand-written pencil weight
  ctx.fillStyle = color ? `rgba(42, 38, 34, ${alpha * 0.22})` : `rgba(68, 63, 56, ${alpha * 0.36})`;
  ctx.fillText(text, x + 0.9, y + 0.55);
  ctx.restore();
}

function drawPencilUnderline(ctx, x, y, width, color = 'rgba(48, 44, 39, 0.58)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 2, y);
  ctx.quadraticCurveTo(x + width * 0.5, y + 3.5, x + width, y - 0.5);
  ctx.stroke();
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
 * Renders a high-res (1024x1320) 2-page lined notebook spread in #2 graphite pencil:
 *  - Left page: Project title + Jonathan's personal penciled write-up on college-ruled lines
 *  - Right page: Penciled Stack list + clickable GitHub / YouTube Demo link in the exact same pencil handwriting!
 */
export function createJournalSpreadTextures(project, idx, total, maxAnisotropy = 8, paperOnly = false) {
  const w = 1024;
  const h = 1320;
  const scale = paperOnly ? 0.25 : 1;

  const leftCv = document.createElement('canvas');
  leftCv.width = w * scale;
  leftCv.height = h * scale;
  const lctx = leftCv.getContext('2d');
  lctx.scale(scale, scale);

  const rightCv = document.createElement('canvas');
  rightCv.width = w * scale;
  rightCv.height = h * scale;
  const rctx = rightCv.getContext('2d');
  rctx.scale(scale, scale);

  const leftTex = new THREE.CanvasTexture(leftCv);
  leftTex.colorSpace = THREE.SRGBColorSpace;
  leftTex.anisotropy = maxAnisotropy;

  const rightTex = new THREE.CanvasTexture(rightCv);
  rightTex.colorSpace = THREE.SRGBColorSpace;
  rightTex.anisotropy = maxAnisotropy;

  // The mobile reader scrolls its own rules and ink together over the paper.
  if (paperOnly) {
    drawNotebookPaper(lctx, w, h, 'left');
    drawNotebookPaper(rctx, w, h, 'right', false);
    return { leftTex, rightTex };
  }

  function render() {
    // ---- LEFT LINED PAGE: TITLE + JONATHAN'S PERSONAL WRITE-UP ----
    drawNotebookPaper(lctx, w, h, 'left');

    const leftTextX = 158;
    const leftMaxW = w - leftTextX - 110;

    // Penciled project title on Line 1
    drawPencilText(lctx, project.displayTitle, leftTextX, RULE_START_Y - 10, 56, { alpha: 0.96 });
    lctx.save();
    lctx.font = '400 56px "Shadows Into Light", "Caveat", cursive';
    const titleW = Math.min(leftMaxW, lctx.measureText(project.displayTitle).width + 16);
    lctx.restore();
    drawPencilUnderline(lctx, leftTextX, RULE_START_Y + 5, titleW);

    // Personal penciled notes starting on Line 3
    const leftRaw = project.journalPages?.left || '';
    const leftCapacity = RULE_COUNT - 2;
    let overflowLines = [];
    if (leftRaw.trim()) {
      lctx.font = '400 41px "Shadows Into Light", "Caveat", cursive';
      const lines = wrapParagraphs(lctx, leftRaw, leftMaxW);
      lines.slice(0, leftCapacity).forEach((line, i) => {
        const row = 2 + i;
        if (line) drawPencilText(lctx, line, leftTextX, RULE_START_Y + row * RULE_STEP_Y - 10, 41);
      });
      if (lines.length > leftCapacity) {
        overflowLines = lines.slice(leftCapacity);
      }
    }

    // Subtle penciled page number & prev-page cue at bottom
    drawPencilText(lctx, '← prev page', 58, h - 42, 32, { alpha: 0.6 });
    drawPencilText(lctx, `${idx * 2 + 1}`, w - 96, h - 42, 32, { align: 'right', alpha: 0.55 });

    // ---- RIGHT LINED PAGE: STACK + CLICKABLE GITHUB / YOUTUBE LINKS (SAME PENCIL FONT!) ----
    drawNotebookPaper(rctx, w, h, 'right');

    const rightTextX = 166;
    const rightMaxW = w - rightTextX - 78;

    // Spread counter penciled neatly in upper-right margin
    drawPencilText(rctx, `0${idx + 1} / 0${total}`, w - 74, 122, 34, { align: 'right', alpha: 0.58 });

    let row = 0;

    // If any left-page text spilled over, continue it naturally first
    if (overflowLines.length > 0) {
      overflowLines.forEach((line) => {
        if (row >= RULE_COUNT) return;
        if (line) drawPencilText(rctx, line, rightTextX, RULE_START_Y + row * RULE_STEP_Y - 10, 41);
        row++;
      });
      row += 1;
    }

    // 1. STACK SECTION (penciled on lined rows)
    const stackHeadingY = RULE_START_Y + row * RULE_STEP_Y - 10;
    drawPencilText(rctx, 'Stack', rightTextX, stackHeadingY, 50, { alpha: 0.96 });
    rctx.save();
    rctx.font = '400 50px "Shadows Into Light", "Caveat", cursive';
    const stackHW = rctx.measureText('Stack').width + 14;
    rctx.restore();
    drawPencilUnderline(rctx, rightTextX, stackHeadingY + 14, stackHW);
    row += 2;

    const stackItems = project.stack || [project.tag];
    rctx.font = '400 40px "Shadows Into Light", "Caveat", cursive';
    for (const item of stackItems) {
      const wrapped = wrapParagraphs(rctx, `- ${item}`, rightMaxW);
      for (const wl of wrapped) {
        if (row >= 8) break;
        drawPencilText(rctx, wl, rightTextX + 8, RULE_START_Y + row * RULE_STEP_Y - 10, 40);
        row++;
      }
    }

    // 2. INLINE CLICKABLE LINK SECTION (no box — clean penciled "Click to open links" cue above inline GitHub / Demo Link!)
    const linkStartRow = Math.max(row + 2, 9);
    drawPencilText(rctx, 'Click to open links', rightTextX, RULE_START_Y + linkStartRow * RULE_STEP_Y - 10, 34, {
      alpha: 0.62,
    });

    const inlineRow = linkStartRow + 1;
    const prefix = project.linkKind === 'YouTube Demo' ? 'Demo Link: ' : 'GitHub: ';
    const urlText = `${project.linkDisplay || project.url.replace(/^https?:\/\/(www\.)?/, '')} ↗`;
    const fullLine = `${prefix}${urlText}`;
    const linkFontSize = fullLine.length > 44 ? 33 : 37;

    rctx.save();
    rctx.font = `400 ${linkFontSize}px "Shadows Into Light", "Caveat", cursive`;
    const prefixW = rctx.measureText(prefix).width;
    const urlW = rctx.measureText(urlText).width;
    rctx.restore();

    const lineY = RULE_START_Y + inlineRow * RULE_STEP_Y - 10;
    // Penciled label ("Demo Link: " or "GitHub: ") inline at left margin
    drawPencilText(rctx, prefix, rightTextX, lineY, linkFontSize, { alpha: 0.96 });

    let nextRowAfterLink = inlineRow + 1;
    if (prefixW + urlW <= rightMaxW) {
      // Fits cleanly inline on the exact same ruled line!
      drawPencilText(rctx, urlText, rightTextX + prefixW, lineY, linkFontSize, {
        color: 'rgba(34, 58, 98, 0.96)',
      });
      drawPencilUnderline(rctx, rightTextX + prefixW, lineY + 10, urlW, 'rgba(34, 58, 98, 0.55)');
    } else {
      // Long repo URL: split cleanly at '/' so host stays inline with "GitHub: " and repo path continues neatly on next line!
      const slashIdx = urlText.indexOf('/');
      const part1 = slashIdx > 0 ? urlText.slice(0, slashIdx + 1) : urlText;
      const part2 = slashIdx > 0 ? urlText.slice(slashIdx + 1) : '';
      rctx.save();
      rctx.font = `400 ${linkFontSize}px "Shadows Into Light", "Caveat", cursive`;
      const p1W = rctx.measureText(part1).width;
      const p2W = rctx.measureText(part2).width;
      rctx.restore();

      drawPencilText(rctx, part1, rightTextX + prefixW, lineY, linkFontSize, {
        color: 'rgba(34, 58, 98, 0.96)',
      });
      drawPencilUnderline(rctx, rightTextX + prefixW, lineY + 10, p1W, 'rgba(34, 58, 98, 0.55)');
      if (part2) {
        const line2Y = RULE_START_Y + (inlineRow + 1) * RULE_STEP_Y - 10;
        drawPencilText(rctx, part2, rightTextX + 16, line2Y, linkFontSize, {
          color: 'rgba(34, 58, 98, 0.96)',
        });
        drawPencilUnderline(rctx, rightTextX + 16, line2Y + 10, Math.min(rightMaxW - 16, p2W), 'rgba(34, 58, 98, 0.55)');
        nextRowAfterLink = inlineRow + 2;
      }
    }

    // Any extra custom right-page notes below if Jonathan adds them later
    const rightRaw = project.journalPages?.right || '';
    if (rightRaw.trim()) {
      let extraRow = nextRowAfterLink + 1;
      rctx.font = '400 38px "Shadows Into Light", "Caveat", cursive';
      const extraLines = wrapParagraphs(rctx, rightRaw, rightMaxW);
      for (const el of extraLines) {
        if (extraRow >= RULE_COUNT) break;
        if (el) drawPencilText(rctx, el, rightTextX, RULE_START_Y + extraRow * RULE_STEP_Y - 10, 38);
        extraRow++;
      }
    }

    // Subtle penciled page number & next-page cue at bottom
    drawPencilText(rctx, `${idx * 2 + 2}`, 110, h - 42, 32, { alpha: 0.55 });
    drawPencilText(rctx, 'next page →', w - 58, h - 42, 32, { align: 'right', alpha: 0.6 });

    leftTex.needsUpdate = true;
    rightTex.needsUpdate = true;
  }

  render();
  const handwriting = '400 56px "Shadows Into Light"';
  if (document.fonts && !document.fonts.check(handwriting)) {
    document.fonts.load(handwriting)
      .then(() => render())
      .catch(() => {});
  }

  return { leftTex, rightTex };
}
