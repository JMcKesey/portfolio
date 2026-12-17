import * as THREE from 'three';

/**
 * Embossed Gold-Foil Leather Hardcover Texture (visible when the journal starts closed)
 */
export function createJournalFrontCoverTexture(maxAnisotropy = 8, queuePaint = draw => draw()) {
  const w = 768;
  const h = 1024;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  function render() {
    // Deep cognac-espresso aged leather base
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#3e2315');
    bg.addColorStop(0.5, '#331c10');
    bg.addColorStop(1, '#24120a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle leather pebble grain & worn edge patina
    ctx.fillStyle = 'rgba(255, 220, 175, 0.025)';
    const grains = cv.width < w ? 260 : 1600;
    for (let i = 0; i < grains; i++) {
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

    tex.needsUpdate = true;
  }

  queuePaint(render, [tex], ['projects']);
  return tex;
}

/**
 * Vintage Embossed Inner-Lid Cigar Humidor Lithograph Label
 */
export function createCigarBoxLabelTexture(maxAnisotropy = 8, queuePaint = draw => draw()) {
  const w = 512;
  const h = 340;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  function render() {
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
    if (cv.width < w) {
      ctx.fillStyle = '#2d1a10';
      ctx.fillRect(110, 192, w - 220, 16);
      ctx.fillStyle = '#7a1f1b';
      ctx.fillRect(140, 234, w - 280, 10);
      tex.needsUpdate = true;
      return;
    }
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

    tex.needsUpdate = true;
  }

  queuePaint(render, [tex], ['projects'], 0.25);
  return tex;
}
