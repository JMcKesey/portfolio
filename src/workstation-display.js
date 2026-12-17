import * as T from 'three';
import { PORTFOLIO_DATA as data } from './portfolio-data.js';

export function canvasMap(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const W = 1280,
  H = 896;
const ink = '#101826',
  white = '#fffbf0';
const mono = 'Menlo, monospace',
  sans = 'Helvetica Neue, Helvetica, Arial, sans-serif';
function wallpaper() {
  const cv = document.createElement('canvas');
  cv.width = 320;
  cv.height = 224;
  const c = cv.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 0, 194);
  for (const [t, col] of [
    [0, '#163a77'],
    [0.5, '#5397c7'],
    [0.72, '#ffc793'],
    [1, '#d58378'],
  ])
    grad.addColorStop(t, col);
  c.fillStyle = grad;
  c.fillRect(0, 0, 320, 224);
  let seed = 129;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 80; i++) {
    const x = (random() * 320) | 0,
      y = (random() * 108) | 0;
    c.fillStyle = 'rgba(255,255,236,' + (0.17 + random() * 0.8) + ')';
    c.fillRect(x, y, 1, 1);
    if (i % 10 === 0) {
      c.fillRect(x - 1, y, 3, 1);
      c.fillRect(x, y - 1, 1, 3);
    }
  }
  c.fillStyle = '#fff2c3';
  c.beginPath();
  c.arc(48, 64, 12, 0, 7);
  c.fill();
  for (let j = 0; j < 4; j++) {
    c.fillStyle = ['#8b80a2', '#546497', '#384c7b', '#1d355e'][j];
    let drift = 0;
    for (let x = 0; x < 320; x++) {
      drift = 0.85 * drift + (random() - 0.5) * 2;
      const y = Math.floor(
        119 + j * 13 + Math.sin(x * 0.062 + j * 1.75) * 9 + Math.cos(x * 0.115 + j) * 4 + drift,
      );
      c.fillRect(x, y, 1, 224 - y);
    }
  }
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#183e64', '#102e49', '#081c34'][j];
    for (let x = -8; x < 337; x += Math.floor(random() * 9) + 3) {
      const height = (18 + random() * 28 + j * 13) | 0;
      const base = 188 + j * 21;
      c.fillRect(x, base - height, 2, height + 24);
      for (let y = 0; y < height - 5; y++) {
        const half = Math.floor(y * 0.22 * (0.75 + random() * 0.35) * (1 - ((height - y) % 11) * 0.04));
        c.fillRect(x - half, base - height + y, 2 * half + 1, 1);
      }
    }
  }
  return cv;
}

export function desktop(logo) {
  const map = canvasMap(W, H);
  const c = map.image.getContext('2d');
  const bg = wallpaper();
  let mode = 'home',
    project = 0,
    zones = [];
  function rect(x, y, w, h, fill, line = ink, n = 0) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    if (n) {
      c.strokeStyle = line;
      c.lineWidth = n;
      c.strokeRect(x, y, w, h);
    }
  }
  function text(t, x, y, px, weight = 700, align = 'left', fill = ink, font = sans, max = 1250) {
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font = weight + ' ' + px + 'px ' + font;
    c.fillStyle = fill;
    c.fillText(t, x, y, max);
  }
  function zone(x, y, w, h, key, label) {
    zones.push({ x, y, w, h, key, label });
  }
  function titlebar(title) {
    rect(83, 177, 898, 590, ink);
    rect(70, 163, 898, 590, white, ink, 9);
    for (let i = 0; i < 6; i++) rect(90, 181 + 10 * i, 855, 4, ink);
    const tw = title.length * 26 + 46;
    rect(516 - tw / 2, 175, tw, 62, white);
    text(title, 516, 207, 43, 700, 'center', ink, mono);
    rect(99, 177, 70, 57, white);
    rect(113, 184, 41, 41, '#fffef5', ink, 6);
    rect(72, 241, 895, 7, ink);
    zone(70, 162, 120, 90, 'home', 'Desktop');
  }
  function btn(t, x, y, w, key) {
    rect(x + 7, y + 7, w, 76, ink);
    rect(x, y, w, 76, '#fffdf7', ink, 6);
    text(t, x + w * 0.5, y + 40, 40, 700, 'center', ink, sans, w - 24);
    zone(x - 9, y - 9, w + 18, 94, key, t);
  }
  function folder(x, y, name, key, index) {
    c.save();
    c.translate(x - 66, y);
    c.scale(4, 4);
    if (index === 0) {
      rect(1, 10, 33, 20, ink);
      rect(1, 4, 31, 24, '#f4ad36', ink, 1.5);
      rect(1, 2, 14, 6, '#ffc35c', ink, 1.5);
      rect(2, 5, 13, 5, '#ffc35c');
      rect(7, 5, 22, 13, white, ink, 1);
      rect(1, 10, 32, 18, '#ffd569', ink, 1.5);
      rect(2, 11, 30, 2, '#fff3b1');
      rect(2, 26, 30, 1, '#d79431');
    } else if (index === 1) {
      rect(0, 3, 33, 26, ink);
      rect(1, 3, 30, 23, white, ink, 1.3);
      rect(3, 5, 26, 16, '#88c7f2');
      rect(21, 6, 5, 5, '#ffe881');
      for (let j = 0; j < 11; j++)
        rect(12 - j, 10 + j, Math.min(17, 2 * j + 1), 1, j < 4 ? '#fff' : '#1a6d6b');
      for (let j = 0; j < 8; j++) rect(22 - j, 13 + j, Math.min(j + 7, 2 * j + 1), 1, '#345384');
    } else {
      rect(0, 5, 33, 24, ink);
      rect(1, 5, 30, 21, white, ink, 1.3);
      for (let j = 0; j < 13; j++) {
        rect(2 + j, 6 + j, 2, 1, ink);
        rect(29 - j, 6 + j, 2, 1, ink);
      }
      rect(2, 23, 28, 2, '#b3c4db');
    }
    c.restore();
    rect(x - 107, y + 134, 214, 60, '#142543');
    text(name, x, y + 164, 42, 700, 'center', '#ffffff', sans, 205);
    zone(993, y - 31, 281, 245, key, name);
  }
  function paragraph(t, x, y, w, px = 42, max = 4) {
    c.font = '500 ' + px + 'px ' + sans;
    let line = '',
      lines = 0;
    for (const word of t.split(' ')) {
      if (c.measureText(line + ' ' + word).width > w && line) {
        text(line, x, y, px, 500);
        line = '';
        y += px * 1.19;
        if (++lines >= max) return;
      }
      line += (line ? ' ' : '') + word;
    }
    if (line) text(line, x, y, px, 500);
  }
  function paint() {
    zones = [];
    c.imageSmoothingEnabled = false;
    c.drawImage(bg, 0, 0, W, H);
    c.imageSmoothingEnabled = true;
    rect(0, 0, W, 81, white);
    rect(0, 76, W, 6, ink);
    rect(58, 17, 55, 37, white, ink, 5);
    rect(65, 23, 41, 25, ink);
    rect(78, 54, 16, 6, ink);
    rect(66, 59, 40, 4, ink);
    text('Jonathan’s Desktop', 141, 42, 44, 700);
    text(
      new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      1210,
      43,
      40,
      700,
      'right',
      ink,
      mono,
    );
    zone(0, 0, W, 90, 'home', 'Desktop');
    folder(1120, 127, 'Projects', 'projects', 0);
    folder(1120, 373, 'About', 'about', 1);
    folder(1120, 621, 'Contact', 'links', 2);
    if (mode === 'home') {
      titlebar('Work');
      if (logo.naturalWidth) c.drawImage(logo, 177, 294, 164, 164);
      else text('N', 260, 382, 150, 900, 'center', ink, 'Georgia');
      text('Notion', 380, 389, 162, 750, 'left', '#101318', sans, 507);
      text('Software Engineering Intern', 520, 527, 59, 700, 'center', ink, sans, 820);
      btn('My work  →', 335, 616, 367, 'work');
      zone(70, 250, 900, 510, 'work', 'My work at Notion');
    } else if (mode === 'work') {
      titlebar('Notion');
      text('Desktop memory', 120, 325, 73, 750);
      paragraph(
        'I built memory telemetry and an agent harness to help the Notion desktop app use less memory.',
        120,
        419,
        795,
        44,
        4,
      );
      btn('←  Desktop', 121, 628, 300, 'home');
      btn('All experience  →', 489, 628, 422, 'board');
    } else if (mode === 'projects') {
      titlebar('Projects');
      data.projects.forEach((p, i) => {
        const y = 272 + i * 113;
        rect(101, y + 98, 826, 3, '#abaaa2');
        rect(126, y + 13, 63, 64, p.accent, ink, 4);
        text(['▶', '✦', '{}', '∿'][i], 157, y + 47, 36, 700, 'center', white, mono);
        text(p.shortTitle, 228, y + 46, 54, 700, 'left', ink, sans, 598);
        text('→', 860, y + 46, 54);
        zone(80, y, 866, 108, 'app' + i, p.shortTitle);
      });
    } else if (mode === 'detail') {
      const p = data.projects[project];
      titlebar('Projects');
      text(p.shortTitle, 118, 326, 69, 750, 'left', ink, sans, 800);
      paragraph(p.summary, 118, 421, 790, 43, 4);
      btn('←  Projects', 115, 628, 321, 'projects');
      btn(p.linkKind.includes('YouTube') ? 'Demo  ↗' : 'GitHub  ↗', 614, 628, 292, 'external');
    }
    const glass = c.createRadialGradient(W * 0.46, H * 0.45, 260, W * 0.5, H * 0.47, 795);
    glass.addColorStop(0, '#dbfcff00');
    glass.addColorStop(0.76, '#5294ee09');
    glass.addColorStop(1, '#06103e44');
    rect(0, 0, W, H, glass);
    for (let y = 0; y < H; y += 4) rect(0, y, W, 1, '#0b16321a');
    map.needsUpdate = true;
  }
  paint();
  logo.addEventListener('load', paint);
  const hit = (uv) =>
    zones.find(
      (b) => uv.x * W >= b.x && uv.x * W < b.x + b.w && (1 - uv.y) * H >= b.y && (1 - uv.y) * H < b.y + b.h,
    );
  function open(key) {
    if (key === 'external') {
      window.open(data.projects[project].url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (key?.startsWith('app')) {
      project = +key[3];
      mode = 'detail';
    } else mode = key || 'home';
    paint();
  }
  return { map, hit, open, paint };
}
