import { canvasMap } from './workstation-display.js';

// Groudon illustration from https://github.com/PokeAPI/sprites/blob/master/sprites/pokemon/other/official-artwork/383.png
import groudonUrl from './stickers/groudon.webp';
import yosemiteUrl from './stickers/yosemite.webp';
import goldenGateUrl from './stickers/golden-gate.webp';

function loadPrint(url) {
  const image = new Image();
  image.src = url;
  return image;
}

const paper = '#fff8e6';
const groudon = loadPrint(groudonUrl);
const yosemite = loadPrint(yosemiteUrl);
const goldenGate = loadPrint(goldenGateUrl);

function drawSticker(c, img, w, h, pad) {
  // Trace a die-cut white outline around the printed silhouette.
  if (!img.naturalWidth) return;
  const mask = document.createElement('canvas');
  mask.width = w + 2 * pad;
  mask.height = h + 2 * pad;
  const g = mask.getContext('2d');
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20;
    g.drawImage(img, pad + pad * Math.cos(a), pad + pad * Math.sin(a), w, h);
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = paper;
  g.fillRect(0, 0, mask.width, mask.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(img, pad, pad, w, h);
  c.drawImage(mask, -mask.width / 2, -mask.height / 2);
}

export function palmRestArt() {
  const map = canvasMap(256, 256);
  const c = map.image.getContext('2d');
  c.translate(128, 128);
  c.scale(-1, 1); // Face the trackball on the right palm rest.
  function paint() {
    drawSticker(c, groudon, 236, 236, 10);
    map.needsUpdate = true;
  }
  if (groudon.complete) paint();
  else groudon.addEventListener('load', paint, { once: true });
  return map;
}

// One transparent decal sheet for the entire cover, including the fine print.
export function lidArt(logos) {
  const map = canvasMap(1536, 1024);
  const c = map.image.getContext('2d');
  const ink = '#22222b';
  function rect(x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function poly(col, ...coords) {
    c.beginPath();
    for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  }
  function type(str, x, y, font, color) {
    c.fillStyle = color;
    c.font = font;
    c.textAlign = 'center';
    c.fillText(str, x, y);
  }
  function patch(x, y, deg, draw) {
    c.save();
    c.translate(x, y);
    c.rotate((deg * Math.PI) / 180);
    c.shadowColor = '#24140599';
    c.shadowBlur = 3;
    c.shadowOffsetX = 2;
    c.shadowOffsetY = 3;
    draw(() => {
      c.shadowColor = 'transparent';
    });
    c.restore();
  }
  function souvenir(img, x, y, degrees, width) {
    if (!img.naturalWidth) return;
    const height = width * img.naturalHeight / img.naturalWidth;
    patch(x, y, degrees, () => c.drawImage(img, -width / 2, -height / 2, width, height));
  }

  function paint() {
    c.clearRect(0, 0, 1536, 1024);
    patch(307, 247, -13, () => drawSticker(c, logos.lyft, 350, 248, 20));
    souvenir(yosemite, 308, 714, -12, 480);
    patch(781, 514, 7, () => drawSticker(c, logos.notion, 374, 374, 21));
    patch(1218, 206, 11, (flat) => {
      rect(-248, -88, 496, 176, 38, paper);
      flat();
      if (logos.verily.naturalWidth) c.drawImage(logos.verily, -235, -83, 470, 165);
    });
    patch(1207, 823, -9, (flat) => {
      rect(-245, -76, 490, 152, 76, paper);
      flat();
      if (logos.intuit.naturalWidth) c.drawImage(logos.intuit, -197, -40, 394, 80);
    });
    souvenir(goldenGate, 1241, 518, 5, 490);
    // A piece of masking tape with the owner's name, just above the latch.
    patch(744, 866, -5, (flat) => {
      poly(
        '#f4e4a9',
        -182,
        -52,
        180,
        -52,
        174,
        -41,
        183,
        -24,
        175,
        -11,
        180,
        9,
        171,
        26,
        180,
        50,
        -182,
        50,
        -171,
        31,
        -183,
        17,
        -176,
        0,
        -182,
        -16,
        -174,
        -37,
      );
      flat();
      type('Jonathan M.', 0, 19, 'italic bold 54px "Bradley Hand", "Caveat", cursive', ink);
    });
    // Small paper airplane with a looped trail.
    patch(728, 142, -8, (flat) => {
      c.beginPath();
      c.setLineDash([12, 11]);
      c.strokeStyle = '#4a505d';
      c.lineWidth = 5;
      c.moveTo(-217, 40);
      c.bezierCurveTo(-104, 119, -12, 1, -85, -26);
      c.bezierCurveTo(-149, -40, -107, 139, 57, 10);
      c.stroke();
      c.setLineDash([]);
      poly(paper, 4, -26, 225, -77, 125, 68, 83, 46, 51, 69, 58, 17);
      flat();
      poly('#1c344a', 21, -22, 207, -68, 123, 56, 84, 34, 61, 51, 68, 10);
      poly('#fbf5e6', 42, -17, 180, -55, 73, 3);
      poly('#75b5d3', 76, 12, 171, -43, 82, 22, 69, 37);
      poly(paper, 89, 25, 187, -49, 120, 43);
    });
    map.needsUpdate = true;
  }
  // Decode concurrently and upload once, even if one of the images is missing.
  const prints = [yosemite, goldenGate, ...Object.values(logos)];
  Promise.allSettled(prints.map((img) => img.decode())).then(paint);
  return map;
}
