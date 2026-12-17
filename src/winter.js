// Draw the two views on a small pixel grid. Only the weather and the paper
// planes move. The landscape can stay cached until a cabin light changes.
const navy = '#10142e';
const ice = '#dbf6ff';

export function winterScene(lit, flight = false) {
  const image = document.createElement('canvas');
  image.width = 320;
  image.height = flight ? 84 : 204;
  const c = image.getContext('2d');
  let seed = 603;
  function rand(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((n * seed) / 4294967296);
  }
  function box(color, x, y, w = 1, h = 1) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function line(color, x, y, endX, endY, thickness = 1) {
    const n = Math.max(Math.abs(endX - x), Math.abs(endY - y), 1);
    for (let i = 0; i <= n; i++) box(color, x + ((endX - x) * i) / n, y + ((endY - y) * i) / n, 1, thickness);
  }
  // Scanline fill keeps the silhouettes crisp even on the steep gables.
  function shape(color, ...points) {
    const ys = points.filter((_, i) => i % 2);
    const bottom = Math.max(...ys);
    for (let y = Math.min(...ys); y < bottom; y++) {
      const cuts = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const a = points[i + 1],
          b = points[j + 1];
        if (a > y === b > y) continue;
        cuts.push(Math.round(points[i] + ((points[j] - points[i]) * (y - a)) / (b - a)));
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k < cuts.length; k += 2) box(color, cuts[k], y, cuts[k + 1] - cuts[k]);
    }
  }
  function glow(x, y, w, h, color) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = light;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function pine(x, bottom, height, palette) {
    const [dark, bough, snow, tint] = palette;
    const y = bottom - height;
    box(dark, x - 1, y, 2, height);
    for (let j = 1; j <= 10; j++) {
      const base = y + Math.round(j * height * 0.087);
      const step = Math.max(2, Math.round(height * 0.094));
      for (const side of [-1, 1]) {
        const width = Math.max(1, Math.round((j + 2) * height * 0.016) + rand(3) - 1);
        for (let i = 0; i <= width; i++) {
          const col = x + i * side;
          const top = Math.max(y, Math.round(base + step * (i / width - 1.38)) + rand(2));
          const n = Math.max(1, Math.round(step * (1.4 - (0.47 * i) / width)) + rand(3));
          box(dark, col, top, 1, n);
          box(bough, col, top, 1, Math.max(1, Math.floor(n * 0.59)));
          if (snow && (j % 3 !== 0 || rand(4))) {
            box(snow, col, top, 1, Math.max(1, Math.floor(n * 0.35)));
            if (tint && (side < 0 || rand(3) === 0))
              box(tint, col, top, 1, Math.max(1, Math.floor(n * 0.14)));
          }
        }
      }
    }
  }

  const horizon = flight ? 63 : 120;
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#101636');
  sky.addColorStop(0.43, '#253879');
  sky.addColorStop(0.75, '#5969ae');
  sky.addColorStop(1, '#e2a1a8');
  box(sky, 0, 0, 320, image.height);
  const mx = flight ? 73 : 123,
    my = flight ? 18 : 37,
    r = flight ? 9 : 15;
  glow(mx, my, r * 4, r * 4, '#84d7ff9c');
  glow(mx, my, r * 1.6, r * 1.6, '#fff6d6c9');
  for (let i = 0; i < 128; i++) {
    const x = rand(320),
      y = rand(horizon - 20);
    if (i % 20 === 0) {
      box('#bddbff99', x - 1, y, 3);
      box('#bddbff99', x, y - 2, 1, 5);
    }
    box(i % 4 ? '#b7cfff99' : ice, x, y);
  }
  for (let y = -r; y <= r; y++) {
    const half = Math.round(Math.sqrt(r * r - y * y));
    box('#fff4d3', mx - half, my + y, 2 * half + 1);
    if (half > 3 && rand(3) === 1) box('#f4dfbf', mx - half + rand(half), my + y, rand(4) + 1);
  }
  for (let j = 0; j < 11; j++) {
    const x = rand(300),
      y = rand(horizon - 22) + 20;
    for (let i = 0; i < 15; i++) box('#b9bbff19', x + rand(36) - 24, y + rand(6), 6 + rand(29));
  }

  // Moonlit ridges, distant firs, then the far bank of the lake.
  const mountain = (x, y, w, shade, light) => {
    shape(
      shade,
      x - w,
      horizon,
      x - 13,
      y + 8,
      x - 7,
      y + 7,
      x,
      y,
      x + 14,
      y + 10,
      x + 17,
      y + 10,
      x + w,
      horizon,
    );
    shape(
      light,
      x - w,
      horizon,
      x - 13,
      y + 8,
      x - 7,
      y + 7,
      x,
      y,
      x + 7,
      y + 9,
      x + 1,
      y + 5,
      x - 8,
      y + 18,
      x - 6,
      y + 10,
      x - 19,
      y + 19,
    );
    line('#b2c9e4', x - 7, y + 7, x, y);
  };
  const peak = flight ? 25 : 56;
  mountain(159, peak + 9, 88, '#555897', '#97aedc');
  mountain(90, peak, 76, '#3d4b89', '#849fdb');
  mountain(217, peak - 3, 88, '#324882', '#7696d0');
  mountain(23, peak + 1, 93, '#273d77', '#6384ba');
  for (let i = 0; i < 320; i++) {
    const top = horizon - 12 - Math.floor(Math.cos(i / 32) * 5) - rand(5);
    box('#465c9a', i, top, 1, horizon - top);
  }
  for (let i = -4; i < 325; i += 3 + rand(5)) {
    const h = (flight ? 9 : 14) + rand(12) + Math.round(6 * Math.cos(i / 35));
    pine(i, horizon + 2, h, ['#243b74', '#344e8a']);
  }
  const medium = ['#142858', '#203976', '#4561a0', '#7e9dd9'];
  const near = ['#0b1635', '#102451', '#2f4e91', '#7795d1'];
  if (flight) {
    box('#a3c7f2', 0, 63, 320, 21);
    for (let i = 0; i < 120; i++) box('#7195cd', rand(320), 64 + rand(20), 1 + rand(16));
    for (let x = -3; x < 330; x += 4 + rand(9)) {
      pine(x, 70 + rand(5), 9 + rand(14), medium);
    }
    shape('#c5e4ff', 0, 73, 88, 80, 170, 73, 211, 76, 274, 65, 320, 66, 320, 84, 0, 84);
    for (const x of [2, 15, 123, 134, 240, 251, 311, 319]) pine(x, 83, 19 + rand(24), near);
    return image;
  }

  box('#637fba', 0, 119, 320, 85);
  for (let i = 0; i < 350; i++) {
    const y = 120 + rand(46);
    const x = rand(184);
    box(
      Math.abs(x - mx) < 8 + rand(10) ? '#ceeaff' : ['#41568d', '#94b9ee', '#728dc7'][i % 3],
      x,
      y,
      1 + rand(15),
    );
  }
  for (const [x, h] of [
    [8, 92],
    [29, 64],
    [45, 77],
    [62, 51],
    [159, 69],
    [183, 98],
    [209, 79],
    [257, 86],
    [278, 72],
    [302, 95],
    [319, 124],
  ]) {
    pine(x, 137 + rand(12), h, medium);
  }
  shape('#96bdf0', 0, 160, 61, 152, 100, 155, 134, 137, 262, 117, 320, 126, 320, 204, 0, 204);
  shape('#506cab', 0, 165, 91, 156, 140, 166, 185, 163, 289, 139, 320, 141, 320, 204, 0, 204);
  shape('#84abe5', 0, 177, 75, 164, 147, 174, 236, 160, 320, 154, 320, 204, 0, 204);
  shape('#b3d4fa', 0, 181, 110, 169, 134, 179, 203, 171, 302, 156, 320, 175, 212, 185, 161, 204, 0, 204);
  for (let i = 0; i < 400; i++)
    box(i % 2 ? '#4562ae52' : '#d6f7ff92', rand(320), 156 + rand(48), 1 + rand(6));
  for (const [x, y, h] of [
    [81, 147, 55],
    [106, 150, 39],
    [130, 157, 97],
    [18, 171, 73],
    [53, 169, 55],
    [272, 147, 101],
    [300, 148, 138],
  ])
    pine(x, y, h, near);

  // Snow-packed path and the long blue shadow behind the building.
  shape('#6988c4', 192, 159, 209, 160, 197, 174, 150, 186, 128, 204, 73, 204, 126, 182, 173, 171);
  for (let i = 0; i < 15; i++) {
    const x = 198 - i * 7 + (i % 2) * 5;
    const y = 162 + Math.round(2.65 * i);
    box('#506ca6', x, y, 3 + Math.floor(i / 4), 2);
    box('#a0b9df', x, y + 2, 3 + Math.floor(i / 4));
  }
  shape('#2b4076', 117, 155, 145, 140, 265, 133, 305, 148, 224, 169, 145, 166);
  // Two walls of the log cabin, built in perspective.
  shape('#502538', 139, 112, 182, 72, 226, 112, 226, 162, 139, 156);
  shape('#291e38', 226, 112, 274, 93, 274, 143, 226, 162);
  for (let j = 0; j < 10; j++) {
    const y = 115 + 4 * j;
    line('#904334', 139, y, 225, y + 5, 2);
    line('#391f34', 139, y + 2, 225, y + 7);
    line('#493047', 226, y + 5, 273, y - 13, 2);
    box('#be7042', 137, y, 5, 2);
    box('#b15939', 222, y + 5, 6, 2);
  }
  line(navy, 137, 154, 225, 160, 4);
  line(navy, 225, 160, 275, 141, 4);
  // A lamp in the front window and dimmer firelight upstairs.
  function windowPane(x, y, w, h, on) {
    if (on) glow(x + w / 2, y + h / 2, w * 1.4, h * 1.55, '#ff8121c7');
    box('#2b192c', x - 3, y - 3, w + 6, h + 6);
    box(on ? '#e26922' : '#456593', x - 1, y - 1, w + 2, h + 2);
    box(on ? '#ffc052' : '#182143', x, y, w, h);
    box(on ? '#ffe892' : '#283966', x, y + 3, w, h - 4);
    box(on ? '#ffad34' : '#456086', x, y + h - 3, w, 3);
    box('#603032', x + Math.floor(w / 2) - 1, y, 2, h);
    box('#643034', x, y + Math.floor(h / 2), w, 1);
    box('#bbd5ef', x - 3, y + h + 2, w + 6, 2);
  }
  windowPane(175, 93, 13, 13, true);
  windowPane(152, 121, 26, 22, lit);
  if (lit) {
    box('#783b27', 159, 136, 1, 7);
    shape('#ec6231', 155, 137, 157, 132, 162, 132, 164, 137);
    glow(164, 152, 46, 19, '#ff9f489d');
  }
  for (const x of [235, 256]) {
    const y = x === 235 ? 121 : 113;
    windowPane(x, y, 10, 16, true);
  }
  box('#21162b', 192, 120, 23, 40);
  box('#7b3830', 195, 122, 17, 36);
  box('#442333', 197, 138, 13, 18);
  box('#ffc755', 197, 125, 13, 10);
  box('#69302c', 203, 125, 1, 10);
  box('#69302c', 197, 130, 13);
  box('#f7b947', 208, 142, 2, 2);
  for (let i = 0; i < 3; i++) {
    box('#592938', 189 - 2 * i, 157 + 4 * i, 28 + 3 * i, 4);
    box('#f6c093', 189 - 2 * i, 157 + 4 * i, 28 + 3 * i, 2);
  }
  glow(189, 130, 22, 29, '#ff882acc');
  box('#351728', 185, 120, 6, 11);
  box('#fff29b', 186, 122, 4, 7);
  glow(193, 164, 30, 12, '#ffac6197');

  // Deep eaves, layered banks of snow and a red brick chimney.
  shape('#11152d', 181, 70, 226, 56, 284, 95, 284, 106, 230, 125);
  shape('#6489ca', 181, 65, 226, 51, 282, 94, 230, 115);
  shape('#a1c4ee', 181, 65, 226, 51, 237, 60, 228, 64, 258, 80, 248, 84, 265, 88, 230, 104);
  for (let i = 0; i < 78; i++) {
    const x = rand(38),
      y = rand(36);
    box(i % 3 ? '#e1f7ff60' : '#3b5da562', 190 + x + y, 67 - Math.round(x * 0.32) + y, 2 + rand(4));
  }
  line('#3b589f', 230, 113, 282, 94, 5);
  line('#cde9ff', 230, 111, 282, 92, 4);
  line('#ddf5ff', 181, 65, 226, 51, 3);
  line('#20182a', 130, 114, 181, 66, 9);
  line('#20182a', 181, 66, 231, 114, 9);
  for (const s of [-1, 1]) {
    line('#af6039', 181, 73, 181 + s * 48, 118, 3);
    line('#5c82cb', 181, 66, 181 + s * 51, 113, 6);
    line('#e1f6ff', 181, 63, 181 + s * 51, 110, 5);
    for (let j = 0; j < 6; j++) {
      const x = 183 + s * (9 + j * 8),
        y = 85 + j * 7;
      box('#ffbd59', x, y, 2, 2);
    }
  }
  for (let i = 0; i < 15; i++) box('#bde1ff', 231 + i * 3, 114 - i, 1, 1 + rand(5));
  box('#48243b', 232, 48, 13, 28);
  box('#974b47', 232, 48, 8, 28);
  for (let i = 0; i < 6; i++) box('#d67458', 232 + (i % 2) * 3, 50 + 4 * i, 4, 2);
  box('#20213e', 230, 46, 17, 5);
  box(ice, 230, 44, 17, 3);
  line(ice, 230, 76, 239, 78, 2);
  line('#d4eeff', 239, 78, 246, 75, 2);

  // A mailbox beside the path, framed by near pines.
  for (const [x, y, h] of [
    [8, 199, 111],
    [41, 186, 72],
    [61, 187, 44],
    [283, 178, 88],
    [313, 192, 163],
    [257, 180, 45],
  ])
    pine(x, y, h, near);
  shape('#405d9f', 0, 175, 62, 182, 103, 204, 0, 204);
  shape('#779ad4', 0, 173, 55, 177, 103, 204, 62, 189, 0, 186);
  shape('#3b5496', 180, 204, 230, 186, 320, 166, 320, 204);
  shape('#8eb0ec', 180, 204, 230, 182, 320, 165, 320, 169, 235, 189);
  box('#402339', 229, 172, 5, 20);
  box('#a4553c', 229, 172, 2, 19);
  box('#291a37', 221, 165, 20, 10);
  box('#c1483d', 222, 165, 18, 8);
  box('#832b3c', 222, 167, 6, 6);
  box('#edeaff', 221, 163, 20, 3);
  box('#e54536', 233, 158, 2, 12);
  box('#ff6143', 234, 158, 6, 4);
  box(ice, 225, 190, 13, 2);
  return image;
}
