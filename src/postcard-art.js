import forestUrl from '../generated/forest.webp';
import { previews } from '../generated/scene-layout.json';
import { writeNote } from './handwriting.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Draws the vintage glossy-matte scenic Front Photo side of the mantel postcard
 * using our real alpine twilight forest photo with warm Kodachrome grading & cream borders.
 */
export function preparePhoto(cv, schedule, painted) {
  const w = cv.width, h = cv.height;
  const ctx = cv.getContext('2d');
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

    painted();
  }

  schedule(render);
  // Use the room's embedded thumbnail while the original photograph travels.
  const preview = new Image();
  preview.onload = () => {
    if (!photoImg) {
      photoImg = preview;
      render();
    }
  };
  preview.src = previews.forest;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    photoImg = img;
    render();
  };
  img.src = forestUrl;

  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all([document.fonts.load('400 84px "Great Vibes"'), document.fonts.ready])
      .then(() => render())
      .catch(() => {});
  }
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

// Both the introductory animation and the in-room postcard use this surface.
// Draw at a fixed logical scale so the handwriting stays sharp on high-DPI screens.
export function drawNote(canvas, message, intro) {
  const tall = canvas.height > canvas.width;
  const ctx = canvas.getContext('2d');
  const h = tall ? 1124 : 654;
  ctx.setTransform(canvas.width / 1000, 0, 0, canvas.height / h, 0, 0);
  const paper = ctx.createLinearGradient(0, 0, 1000, h);
  paper.addColorStop(0, '#fceacc');
  paper.addColorStop(1, '#ecd1a4');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1000, h);
  ctx.fillStyle = 'rgba(89, 49, 7, .07)';
  for (let i = 0; i < 8400; i++) ctx.fillRect(hash2(i, 4) * 1000, hash2(i, 5) * h, 1.4, 1);
  const inset = tall ? 30 : 20;
  ctx.strokeStyle = '#83512469';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(inset, inset, 1000 - inset * 2, h - inset * 2);
  ctx.save();
  ctx.font = 'bold ' + (tall ? 39 : 24) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#503420';
  ctx.fillText('P O S T C A R D', tall ? 400 : 500, tall ? 126 : 73);
  ctx.translate(960, tall ? 34 : 14);
  ctx.rotate(0.058);
  const scale = tall ? .91 : .76;
  ctx.scale(scale, scale);
  ctx.translate(0, -38);
  drawPostage(ctx, 42);
  ctx.restore();
  ctx.textAlign = tall ? 'center' : 'right';
  ctx.font = '600 ' + (tall ? 49 : 34) + 'px Caveat, Georgia, serif';
  ctx.fillStyle = '#120f0b';
  const action = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  const hint = intro ? action + ' outside the card to explore the cabin →' : action + ' to flip · ' + action + ' outside to put it down';
  ctx.fillText(hint, tall ? 500 : 940, h - (tall ? 64 : 43), 875);
  return writeNote(ctx, message, tall);
}
