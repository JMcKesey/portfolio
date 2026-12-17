import { inkLine } from './handwriting.js';

// The face of each keepsake has its own print dimensions. The reverse still
// uses the same lined sheet so the career notes have a consistent reading size.
const ink = '#19243b';
const red = '#b52632';
const cream = '#fff9e6';

function box(c, color, x, y, w, h, radius = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
}

function dot(c, color, x, y, r) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
}

function path(c, d, fill, stroke, width = 4) {
  const shape = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(shape);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(shape);
  }
}

function print(c, text, x, y, font, max, color = ink) {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font;
  c.fillText(text, x, y, max);
}

function pen(c, text, x, y, size, max, color) {
  print(c, text, x, y, '700 ' + size + 'px Caveat, cursive', max, color);
}

function logo(c, img, x, y, w) {
  if (!img.naturalWidth) return;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}

function graph(c, image) {
  for (let x = 0; x < 480; x += 24) box(c, '#668bbb54', x, 0, 1.7, 440);
  for (let y = 0; y < 440; y += 24) box(c, '#668bbb54', 0, y, 480, 1.7);
  box(c, '#d3606080', 49, 0, 2, 440);
  for (let y = 21; y < 440; y += 40) {
    box(c, '#8a664a', 7, y, 18, 15, 4);
    box(c, '#fff8d5', 5, y + 15, 19, 3);
  }
  logo(c, image, 254, 127, 360);
  path(c, 'M91 215 Q93 312 90 378 L425 378 M83 223 L91 209 99 224 M413 370 L427 378 414 386', null, ink, 5);
  for (let i = 0; i < 24; i++) {
    const x = 115 + i * 12;
    const y = 358 - (x - 110) * 0.47 + Math.sin(i * 8) * 26 + Math.sin(i * 5) * 11;
    dot(c, '#305d9b', x, y, 5.5);
  }
  path(c, 'M104 362 Q246 299 410 217', null, red, 7);
  pen(c, 'y = mx + b', 184, 244, 45, 146);
}

function badge(c, image, photo) {
  const blue = '#154eba';
  box(c, '#cde0f7', 180, 11, 144, 26, 12);
  box(c, '#69452a', 183, 13, 138, 21, 10);
  box(c, '#e2ebfd', 22, 42, 460, 410, 7);
  if (photo.naturalWidth) c.drawImage(photo, 28, 47, 448, 336);
  // White footer on the pass keeps the full group photo unobstructed.
  box(c, '#f9fbff', 22, 383, 460, 69, 3);
  logo(c, image, 172, 418, 247);
  print(c, 'INTERN', 390, 402, 'bold 32px Menlo, monospace', 134, blue);
  for (let x = 321; x < 455; x += 7) box(c, ink, x, 419, 1 + (x % 5), 22);
}

function verilyNote(c, image) {
  logo(c, image, 230, 146, 382);

  // Keep the pen lines legible when the doodle is printed in the bottom margin.
  const black = '#121212';
  const paper = '#fffefa';
  const sketch = (d, width = 6, fill) => path(c, d, fill, black, width * 1.35);
  c.save();
  c.translate(148, 228);
  c.scale(0.46, 0.46);
  c.rotate(-0.035);

  // Ears, paws and the little tail peeking round the edge.
  sketch('M72 68 C21 64 33 4 67 14 Q92 18 89 46 M245 43 C258 -3 315 25 300 58 Q291 82 265 71');
  sketch('M70 51 Q42 40 61 31 Q70 26 78 40 M260 44 C274 22 301 44 275 57', 6, black);
  sketch('M109 286 Q66 306 81 324 Q102 334 129 304 M218 304 Q233 335 254 323 Q266 306 234 286', 5);
  sketch('M94 327 L100 317 M110 322 L113 314 M238 324 L235 314 M249 323 L246 315', 3);
  sketch('M270 241 C351 168 326 274 270 277 M293 242 L313 252 M304 229 L320 242', 5);

  sketch(
    'M60 150 Q52 124 55 101 C52 45 118 19 166 20 C242 15 287 65 282 122 L284 157 Q290 246 271 278 C248 317 192 317 148 313 Q69 309 60 252 Q51 198 60 150Z',
    7,
    paper,
  );
  sketch(
    'M58 128 Q39 47 137 22 M185 19 Q260 14 280 83 M63 177 Q44 271 100 302 M166 317 Q260 330 278 273',
    2.5,
  );
  sketch(
    'M57 173 Q30 177 23 203 C24 224 49 205 64 189 M283 170 C314 175 332 201 308 208 Q288 206 274 183',
    6,
    paper,
  );
  sketch('M24 201 L36 196 M31 208 L41 201 M310 205 L303 196 M318 199 L308 190', 3);

  // One eye is a little bigger, the other has a retraced outline.
  sketch('M165 103 C169 166 56 169 64 95 Q67 49 118 52 C150 55 172 77 165 103Z', 6);
  sketch('M166 93 Q173 45 220 50 C285 52 296 149 222 151 Q161 153 166 93Z', 7);
  sketch('M81 135 Q42 92 87 60 M172 79 Q205 13 263 70 M269 118 Q256 157 211 148', 3);
  sketch(
    'M131 92 Q148 94 144 113 C140 138 108 128 112 106 Q115 89 131 92 M207 92 C182 91 181 130 202 128 Q224 128 221 106 Q217 93 207 92',
    4,
    black,
  );
  dot(c, paper, 134, 102, 5);
  dot(c, paper, 211, 102, 4);
  sketch('M153 177 L154 210 189 208 187 178 M171 181 L170 206', 5, paper);
  sketch('M135 166 C134 130 210 131 205 168 Q202 187 173 178 Q135 190 135 166Z', 5, paper);
  sketch('M150 147 Q149 131 174 132 C214 132 178 176 156 156Z', 3, black);
  sketch('M113 158 L102 170 M123 159 L115 168 M220 160 L211 172 M232 159 L222 172', 3);
  // A few rushed hatch marks and a scribble where it meets the page.
  sketch(
    'M270 208 l-11 20 M271 223 l-14 22 M269 238 l-21 35 M263 258 l-20 28 M246 279 l-8 10 M89 281 l-13 -24 M96 277 l-8 -16',
    3.5,
  );
  sketch('M31 335 Q79 325 139 329 L91 334 M171 331 L283 330 217 336 M42 340 L262 338', 3);
  c.restore();
}

function receipt(c, image) {
  box(c, '#fc6997', 0, 0, 374, 13);
  logo(c, image, 187, 139, 185);
  for (const y of [222, 354, 494]) {
    for (let i = 24; i < 352; i += 18) box(c, '#72334d', i, y, 11, 3);
  }
  const type = 'bold 27px Menlo, monospace';
  print(c, 'TRIP  #04     00:00', 187, 254, type, 320, '#732143');
  path(c, 'M51 288 L51 331', null, '#bb2469', 5);
  dot(c, '#c72d80', 51, 290, 9);
  box(c, ink, 43, 321, 16, 16);
  print(c, 'Forecasting', 187, 292, type, 238);
  print(c, 'Splunk logs', 187, 329, type, 238);
  c.save();
  // Use the postcard's pen strokes with separate baselines and pen angles.
  c.translate(24, 419);
  c.rotate(-0.055);
  c.strokeStyle = '#16141a';
  inkLine(c, 'debugging at', 0, 0, 2.15, 2.1);
  c.rotate(0.037);
  inkLine(c, 'midnight again', 4, 57, 1.9, 2.2);
  c.restore();
  for (let i = 0; i < 14; i++) box(c, '#b67580', 7 + i * 27, 508, 12, 5);
}

function polaroid(c, image, photo) {
  // Preserve the whole 4:3 team photo. The sticker sits over the blank wall.
  box(c, '#463b32', 25, 52, 454, 342);
  if (photo.naturalWidth) c.drawImage(photo, 28, 55, 448, 336);
  c.save();
  c.translate(77, 81);
  c.rotate(-0.22);
  box(c, '#30161660', -61, -56, 124, 124, 18);
  box(c, '#fffcf4', -63, -63, 124, 124, 18);
  logo(c, image, 0, 0, 112);
  c.restore();
  c.save();
  c.translate(218, 443);
  c.rotate(-0.037);
  pen(c, 'see you in NYC!', 0, 0, 67, 355);
  path(c, 'M214 24 Q170 -12 195 -21 Q208 -25 214 -4 Q236 -39 242 -14 Q245 -4 214 24Z', red);
  c.restore();
}

// Physical size and drawing units share a scale of one thousand units per metre.
const prints = {
  '42macros': [480, 440, '#fff6df', graph],
  intuit: [504, 468, '#154eba', badge],
  verily: [460, 410, '#fffefa', verilyNote],
  lyft: [374, 514, '#ffd2e1', receipt],
  notion: [504, 500, '#fff9ed', polaroid],
};

export function printSpec(id) {
  const [w, h, paper, paint] = prints[id];
  return { w: w / 1000, h: h / 1000, paper, paint };
}

// Ink is part of the note, so the scribbles move with the paper when dragged.
export function drawSticky(c, note) {
  const w = note.w * 1000;
  const h = note.h * 1000;
  const paper = c.createLinearGradient(0, 0, 0, h);
  paper.addColorStop(0, '#e9b952');
  paper.addColorStop(0.16, '#ffda72');
  paper.addColorStop(0.83, '#ffe990');
  paper.addColorStop(1, '#fff2af');
  box(c, paper, 0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(-0.04);
  if (note.id === 'sticky-start') {
    pen(c, 'linear regression', 0, -42, 70, 420);
    pen(c, 'is the GOAT', 0, 32, 74, 390);
    path(c, 'M-1 77 Q67 57 169 69 L49 78', null, red, 5);
  } else if (note.id === 'sticky-intuit') {
    pen(c, 'first Big Tech', 0, -63, 54, 270);
    pen(c, 'internship!!', -3, -5, 61, 265);
    path(c, 'M-76 49 C-39 97 12 44 -17 35 C-52 23 -28 116 112 43 M63 43 L116 41 92 79', null, '#264c8a', 6);
  }
  c.restore();
}

// These scraps sit under the moving papers. Paint them directly into the cork
// so leaving the board in view costs no extra meshes or texture uploads.
function tape(c, x, y, angle, w, h, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(w / 100, h / 30);
  path(c, 'M-50 -15 L50 -15 48 -9 50 -5 48 4 49 8 47 15 -49 15 -47 10 -50 7 -48 1 -50 -7 -48 -9 Z', color);
  box(c, '#fff8e24a', -46, -15, 94, 1);
  box(c, '#673b211c', -44, 14, 90, 1);
  c.restore();
}

function skyline(c) {
  c.save();
  c.translate(869, 183);
  c.rotate(0.145);
  box(c, '#210f0866', -115, -84, 242, 185);
  box(c, cream, -120, -90, 240, 184);
  const sky = c.createLinearGradient(0, -82, 0, 69);
  sky.addColorStop(0, '#193260');
  sky.addColorStop(0.53, '#5167ae');
  sky.addColorStop(0.95, '#ffc784');
  box(c, sky, -110, -80, 220, 160);
  path(c, 'M-49 -67 A22 22 0 1 0 -29 -38 A26 26 0 0 1 -49 -67', '#ffe78a');
  for (let i = 0; i < 18; i++) dot(c, cream, ((i * 79) % 201) - 97, ((i * 23) % 62) - 70, 1.6);
  const blue = '#152248';
  for (let i = 0; i < 11; i++) {
    const x = -110 + i * 20;
    const top = i === 5 ? -21 : ((i * 27) % 55) - 6;
    box(c, blue, x, top, 20, 80 - top);
    if (i === 5) {
      box(c, blue, -7, -34, 14, 18);
      box(c, blue, -4, -45, 8, 13);
      box(c, blue, -1, -62, 2, 20);
      dot(c, '#ff7070', 0, -61, 2.4);
    }
    for (let y = top + 7; y < 72; y += 9) {
      for (let j = 0; j < 2; j++) {
        if ((y * 7 + i + j * 11) % 5 < 2) box(c, '#ffdc7a', x + 4 + j * 8, y, 4, 5);
      }
    }
  }
  tape(c, -81, -85, -0.15, 108, 33, '#ffefbea8');
  c.restore();

  c.save();
  c.translate(825, 586);
  c.rotate(0.105);
  box(c, '#210f0877', -126, -48, 268, 116, 6);
  box(c, '#ffcf48', -130, -54, 268, 116, 6);
  box(c, blue, -130, -42, 268, 21);
  print(c, 'RETURN', -72, -31, 'bold 16px Menlo, monospace', 92, cream);
  print(c, 'NYC', -49, 13, '900 65px Arial', 134, blue);
  print(c, 'SUMMER ’27', -49, 46, 'bold 19px Menlo, monospace', 130, blue);
  for (let i = -51; i < 60; i += 11) box(c, blue, 39, i, 2, 6);
  for (let x = 55; x < 125; x += 6) box(c, blue, x, -9, 1 + (x % 5), 53);
  c.restore();
}

function pin(c, x, y, color) {
  dot(c, '#1b0c0880', x + 4, y + 6, 9);
  dot(c, '#3d241d', x + 1, y + 2, 8.5);
  dot(c, color, x, y, 8);
  dot(c, '#fff7d7b3', x - 3, y - 3, 2.5);
}

export function drawCorkDetails(c) {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  tape(c, 214, 58, -0.04, 374, 68, '#ffecbbeb');
  c.save();
  c.translate(214, 54);
  c.rotate(-0.052);
  pen(c, 'how did I get here?', 0, 0, 49, 334);
  path(c, 'M62 30 Q119 19 163 27', null, red, 3);
  c.restore();

  // A white pencil flight path, like the plane that landed on the desk.
  c.save();
  c.setLineDash([9, 11]);
  path(
    c,
    'M128 686 C247 755 488 739 461 641 C443 579 355 663 460 676 Q504 683 524 654',
    null,
    '#ffedb9be',
    3.5,
  );
  c.restore();
  c.save();
  c.translate(-25, 15);
  path(c, 'M524 600 L604 581 570 653 554 623 Z', '#fff4d6', '#352b23', 3);
  path(c, 'M554 623 L604 581 551 613 543 637 Z', '#ceae87', '#352b23', 3);
  c.restore();
  skyline(c);

  // Worn tape, a torn page under the sketch and the tacks left behind.
  tape(c, 483, 106, -0.63, 107, 37, '#ffeab071');
  tape(c, 65, 325, 0.36, 70, 24, '#fff3cd55');
  c.save();
  c.translate(495, 465);
  c.rotate(0.087);
  box(c, '#2a140855', -112, -89, 224, 206);
  box(c, '#69a48e', -118, -98, 224, 206);
  box(c, '#b1d2b8', -107, -92, 207, 193);
  for (let y = -72; y < 98; y += 13) box(c, '#35645770', -104, y, 184, 1.2);
  c.restore();
  pin(c, 463, 51, '#b63630');
  pin(c, 491, 58, '#ddad44');
  pin(c, 973, 53, '#79a392');
  pin(c, 50, 682, '#ddad44');
  pin(c, 77, 676, '#277d93');
  pin(c, 814, 538, '#cb3027');

  // A partly unbent brass paperclip.
  c.translate(497, 207);
  c.rotate(0.32);
  const clip = 'M12 0 L12 47 C12 72 -19 74 -19 47 L-19 -8 C-19 -26 3 -25 3 -8 L3 44 Q-4 58 -10 44 L-10 2';
  path(c, clip, null, '#44270e', 6);
  path(c, clip, null, '#ffd284', 3.5);
  c.restore();
}
