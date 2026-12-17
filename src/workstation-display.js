import { createAirMail } from './air-mail.js';
import { shortcuts } from './desktop-icons.js';
import { winterScene } from './winter.js';
import * as T from 'three';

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
const iconX = 152,
  firstIconY = 160,
  rowHeight = 200;
export function desktop() {
  const map = canvasMap(W, H);
  const c = map.image.getContext('2d');
  c.imageSmoothingEnabled = false;
  // Keep moving pixels on their own small texture. No large uploads for
  // snowfall, chimney smoke or the flight between keystrokes.
  const motion = canvasMap(320, 224);
  motion.generateMipmaps = false;
  motion.minFilter = T.LinearFilter;
  motion.magFilter = T.NearestFilter;
  motion.anisotropy = 1;
  const sky = motion.image.getContext('2d');
  sky.imageSmoothingEnabled = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = new Map();
  let mode = 'home',
    lit = true,
    hovered = null,
    zones = [],
    nextMinute = 0,
    lastFrame = -Infinity,
    dirty = true;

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
  function zone(x, y, w, h, key, label, iconY) {
    zones.push({ x, y, w, h, key, label, iconY });
  }

  function drawShortcuts() {
    c.save();
    c.lineJoin = 'round';
    c.lineWidth = 14;
    c.strokeStyle = '#101938';
    c.font = '700 50px ' + sans;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'white';
    for (const [i, { key, label, draw }] of shortcuts.entries()) {
      const y = firstIconY + i * rowHeight;
      draw(c, iconX, y, 4);
      c.strokeText(label, iconX, y + 94);
      c.fillText(label, iconX, y + 94);
      // The icon and its caption share a target. Leave a gap between rows.
      const w = Math.max(236, Math.ceil(c.measureText(label).width) + 32);
      const title = key === 'air-mail' ? 'Air Mail · typing game' : label;
      zone(iconX - w / 2, y - 68, w, rowHeight - 8, key, title, y);
    }
    c.restore();
  }

  function hover(item) {
    const next = item?.iconY ?? null;
    if (next === hovered) return;
    hovered = next;
    dirty = true;
  }

  function paint() {
    zones = [];
    const playing = mode === 'air-mail';
    const key = playing ? 'flight' : lit ? 'lit' : 'dark';
    if (!scenes.has(key)) scenes.set(key, winterScene(lit, playing));
    c.drawImage(scenes.get(key), 0, playing ? 96 : 80, W, playing ? 336 : H - 80);
    const silver = c.createLinearGradient(0, 0, 0, 80);
    silver.addColorStop(0, '#fffcff');
    silver.addColorStop(0.48, '#ddd9ec');
    silver.addColorStop(0.55, '#cec9dc');
    silver.addColorStop(1, '#b3adc5');
    rect(0, 0, W, playing ? 96 : 80, silver);
    rect(0, playing ? 91 : 76, W, 5, ink);
    if (playing) {
      game.draw();
    } else {
      rect(54, 15, 58, 40, white, ink, 5);
      rect(61, 21, 44, 28, ink);
      rect(75, 54, 16, 6, ink);
      rect(64, 60, 40, 4, ink);
      text('Jonathan’s Desktop', 141, 42, 44);
      const now = new Date();
      nextMinute = (Math.floor(now.getTime() / 60000) + 1) * 60000;
      text(
        now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        1210,
        43,
        40,
        700,
        'right',
        ink,
        mono,
      );
      zone(0, 0, W, 80, 'home', 'Desktop');
      drawShortcuts();
    }
    map.needsUpdate = true;
    dirty = true;
  }

  function animate(now) {
    const playing = mode === 'air-mail';
    if (!playing && Date.now() >= nextMinute) paint();
    const interval = playing && game.flying() ? 40 : 125;
    if (!dirty && (now - lastFrame < interval || reduced.matches)) return;
    dirty = false;
    const dt = Math.min(0.12, (now - lastFrame) / 1000);
    lastFrame = now;
    const t = reduced.matches ? 0 : now / 1000;
    sky.clearRect(0, 0, 320, 224);
    const h = playing ? 84 : 204,
      top = playing ? 24 : 20;
    if (!playing) {
      for (let i = 0; i < 10; i++) {
        const u = (t * 0.24 + i / 10) % 1;
        const x = 238 - 20 * u + 2 * Math.sin(u * 10 + t * 0.9);
        const y = 63 - u * 38;
        const r = Math.ceil(1.5 + 5 * u);
        sky.fillStyle = 'rgba(197,215,244,' + 0.39 * (1 - u) + ')';
        sky.fillRect(Math.round(x) - r, Math.round(y) - 1, r * 2, 4);
        sky.fillRect(Math.round(x) - r + 1, Math.round(y) - 2, r * 2 - 2, 1);
      }
    }
    for (let i = 0; i < (playing ? 46 : 114); i++) {
      const x = Math.floor((i * 117 + t * 3 + 3 * Math.sin(i + t * 0.88) + 320) % 320);
      const y = Math.floor((i * 71 + t * (8 + (i % 13))) % h);
      if (!playing && x < 74) continue;
      sky.fillStyle = i % 4 ? '#d0edffa6' : '#fffdf0ed';
      const n = i % 9 ? 1 : 2;
      sky.fillRect(x, y + top, n, n);
    }
    if (playing) game.fly(sky, dt, reduced.matches);
    else if (hovered !== null) {
      // A pixel cursor on the small overlay keeps hover off the large texture.
      for (let j = -7; j <= 7; j++) {
        const w = 10 - Math.abs(j);
        sky.fillStyle = ink;
        sky.fillRect(3, hovered / 4 + j, w, 1);
        if (w <= 4) continue;
        sky.fillStyle = '#ffe48a';
        sky.fillRect(5, hovered / 4 + j, w - 4, 1);
      }
    }
    motion.needsUpdate = true;
  }

  const game = createAirMail({ c, text, rect, zone, paint, open });
  const hit = (uv) =>
    zones.find(
      (b) => uv.x * W >= b.x && uv.x * W < b.x + b.w && (1 - uv.y) * H >= b.y && (1 - uv.y) * H < b.y + b.h,
    );
  function open(key) {
    if (mode === 'air-mail') {
      if (game.action(key)) return;
      game.leave();
    }
    if (key === 'air-mail') {
      mode = key;
      game.enter();
      return;
    }
    mode = 'home';
    paint();
  }
  function lamp(on) {
    if (lit === on) return;
    lit = on;
    if (mode === 'home') paint();
  }
  return { map, motion, hit, hover, open, paint, lamp, animate };
}
