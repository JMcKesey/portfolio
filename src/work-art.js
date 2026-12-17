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
  logo(c, image, 254, 114, 346);

  // Abandon the high-order polynomial for the straight line below it.
  c.save();
  c.translate(251, 217);
  c.rotate(-0.038);
  pen(c, 'y = a₀ + a₁x + a₂x² + ⋯ + aₙxⁿ', 0, 0, 39, 357);
  path(c, 'M-177 -7 Q-66 11 174 -10 Q16 2 -166 8 Q-72 -12 160 7', null, red, 4);
  c.restore();
  path(c, 'M425 215 Q469 266 388 295 M403 274 L385 296 414 301', null, red, 5);

  path(c, 'M86 272 Q88 315 85 388 L253 388 M79 280 L86 266 94 279 M244 381 L256 388 243 395', null, ink, 4);
  for (let i = 0; i < 17; i++) {
    const x = 101 + i * 8.4;
    const y = 372 - (x - 98) * 0.64 + Math.sin(i * 2.3) * 18 + Math.cos(i * 5) * 9;
    dot(c, '#305d9b', x, y, 4.6);
  }
  path(c, 'M96 376 Q160 333 245 280', null, red, 5.5);
  c.save();
  c.translate(344, 339);
  c.rotate(0.045);
  pen(c, 'y = mx + b', 0, 0, 53, 192);
  path(c, 'M-82 37 Q-12 27 83 33 L-32 41', null, ink, 3);
  c.restore();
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

  // A margin doodle, with both runners just off the ground.
  c.save();
  c.translate(292, 304);
  c.rotate(-0.21);
  c.scale(0.67, 0.67);
  c.translate(-226, -300);
  const black = '#121212';
  const paper = '#fffefa';
  const sketch = (d, width = 4, fill) => path(c, d, fill, black, width * 1.15);

  // Speed lines, a trailing tail and two feet mid-stride.
  sketch('M45 254 L104 253 M24 273 L86 271 M46 284 L71 283 M24 332 L49 331', 3.2);
  sketch('M113 306 C83 284 70 303 77 314 Q86 326 110 325 M83 303 L95 318 M93 303 L103 315', 3.4);
  sketch('M131 340 Q114 367 85 361 L78 349 C66 328 56 344 65 365 Q67 375 80 373 Q127 381 151 347', 4, paper);
  sketch('M161 346 Q181 352 201 373 C224 381 243 349 222 354 L211 358 Q197 338 177 331', 4, paper);
  sketch('M70 346 L71 354 M77 347 L77 353 M224 359 L219 364 M229 364 L224 368', 2.5);

  // The back paw swings out while the front paw reaches for the file.
  sketch(
    'M127 276 C99 260 74 281 92 289 Q101 294 119 293 M212 291 Q243 287 257 270 C273 260 279 277 261 294 Q240 312 202 312',
    4,
    paper,
  );
  sketch('M89 282 L98 282 M91 287 L99 286 M265 269 L262 275 M270 274 L265 279', 2.4);
  sketch('M126 248 C99 237 122 204 143 228 M207 234 C220 211 251 235 229 254', 4, paper);
  sketch('M128 240 Q117 228 134 232 M217 237 Q232 230 226 246', 4, black);
  sketch(
    'M110 294 Q117 276 124 250 C135 213 206 207 223 246 Q240 265 211 315 C201 338 180 363 134 350 Q91 340 110 294Z',
    4.5,
    paper,
  );
  sketch(
    'M128 239 Q149 208 196 222 M108 302 Q93 335 133 353 M117 314 l8 13 M117 324 l5 7 M126 321 l5 8',
    2.2,
  );

  // Eyes looking ahead, with a retraced outline and crooked front teeth.
  sketch('M188 256 C194 287 136 294 136 257 Q137 232 162 232 C179 231 189 243 188 256Z', 4);
  sketch('M189 252 C197 219 244 241 230 270 Q225 284 204 281 Q184 277 189 252Z', 4);
  sketch('M141 275 Q128 251 145 237 M191 244 Q203 225 226 242', 2);
  for (const x of [172, 215]) {
    dot(c, black, x, 257, 8.8);
    dot(c, paper, x + 2, 254, 2.4);
  }
  sketch('M180 291 L177 307 194 309 198 291 M187 294 L185 307', 3.2, paper);
  sketch('M173 285 C177 269 210 272 208 289 Q205 297 190 293 Q170 297 173 285Z', 3, paper);
  sketch('M181 277 Q184 270 195 272 C215 273 192 297 182 282Z', 2, black);
  sketch('M158 287 l-5 5 M164 287 l-5 5 M101 232 l-10 -10 M104 221 l-3 -10', 3);

  // A dog-eared document making a break for it.
  sketch('M263 238 L316 236 M281 253 L304 252 M292 288 L313 287', 3);
  sketch('M341 318 Q336 348 310 347 L302 335 M361 319 L382 350 399 340', 5);
  sketch('M302 337 Q296 322 305 329 L310 346 M394 344 Q412 331 405 343 L384 351', 3, black);
  sketch('M331 227 L380 226 403 251 386 324 310 323 Q319 290 331 227Z', 4.5, paper);
  sketch('M380 227 L374 252 402 251 M338 267 L380 266 M335 283 L376 282 M331 299 L356 298', 4);
  sketch('M405 227 L417 216 M410 236 L428 231', 3.5);
  sketch('M54 389 Q98 383 166 386 L108 391 M194 387 L240 386 M307 366 L393 365 355 370', 2.8);
  c.restore();
}

// Uneven stain where the cup sat. Keep it identical across texture repaints.
function coffeeRing(c) {
  c.save();
  c.translate(38, 77);
  c.rotate(-0.25);
  c.scale(1, 0.92);
  c.globalCompositeOperation = 'multiply';
  const stain = c.createRadialGradient(0, 0, 67, 0, 0, 92);
  stain.addColorStop(0, '#88401a0d');
  stain.addColorStop(0.62, '#92430f2b');
  stain.addColorStop(0.8, '#85420852');
  stain.addColorStop(1, '#b45d0a00');
  dot(c, stain, 0, 0, 92);
  for (let i = 0; i < 46; i++) {
    const angle = i * 0.24;
    c.beginPath();
    c.arc(0, 0, 86 + Math.sin(i * 11) * 2, angle, angle + 0.07 + (i % 6) * 0.039);
    c.strokeStyle = '#7d390e47';
    c.lineWidth = 1 + (i % 5);
    c.stroke();
  }
  for (const [x, y, r] of [
    [89, 57, 5],
    [107, 50, 2.5],
    [95, 65, 1.7],
    [-16, 104, 6],
    [-21, 119, 2],
  ]) {
    dot(c, '#883e0d68', x, y, r);
  }
  c.restore();
}

function receipt(c, image) {
  box(c, '#fc6997', 0, 0, 374, 13);
  logo(c, image, 187, 139, 185);
  coffeeRing(c);
  for (const y of [222, 354, 494]) {
    for (let i = 24; i < 352; i += 18) box(c, '#72334d', i, y, 11, 3);
  }
  const type = 'bold 27px Menlo, monospace';
  print(c, 'TRIP #04', 94, 252, type, 137, '#732143');
  print(c, '11:59 PM', 277, 252, type, 145, '#732143');
  path(c, 'M202 249 Q253 259 349 244 L211 259', null, red, 4.4);
  path(c, 'M36 288 L36 331', null, '#bb2469', 5);
  dot(c, '#c72d80', 36, 290, 8);
  box(c, ink, 29, 321, 14, 14);
  print(c, 'Forecasting', 125, 292, type, 142);
  print(c, 'Splunk logs', 125, 329, type, 142);
  c.save();
  c.translate(278, 301);
  c.rotate(-0.15);
  pen(c, '12:43 AM', 0, 0, 44, 147, '#172349');
  path(c, 'M-61 24 Q1 18 64 22', null, '#172349', 3);
  c.restore();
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

// The last frame of the chase is on the back of the Verily sheet.
function fileHug(c) {
  const pen = (d, weight = 3, fill) => path(c, d, fill, '#241d17', weight);
  const paper = '#fff7df';
  // Tail, ears and feet.
  pen('M70 114 C26 80 23 132 69 135 M47 108 l13 19 M42 118 l10 10', 2.6);
  pen('M76 46 C42 37 65 3 88 25 M149 25 C177 3 193 42 168 49');
  pen('M77 36 Q62 30 75 27 L82 32 M158 31 Q171 21 171 33 L164 39', 2.5, '#241d17');
  pen('M91 147 Q56 159 74 168 Q86 173 108 154 M144 151 Q152 173 171 165 Q178 156 160 148');
  pen('M77 167 l5 -6 M86 167 l3 -5 M157 166 l-3 -5 M166 166 l-4 -6', 1.8);
  pen('M71 83 C64 31 85 16 120 16 C163 14 179 37 173 82 Q184 148 150 153 C75 169 56 149 71 83Z', 3.6);
  pen('M64 126 Q63 159 115 158 M73 44 Q83 11 129 14', 1.5);
  // Closed eyes, cheeks and buck teeth.
  pen(
    'M121 53 C121 88 74 84 76 53 C78 22 121 24 121 53Z M122 55 C121 23 166 20 168 52 C170 82 125 85 122 55Z',
  );
  pen('M87 57 Q98 46 111 56 M133 55 Q144 43 157 54', 3.7);
  pen('M89 81 l-4 5 M96 81 l-4 6 M149 80 l-4 5 M156 79 l-4 6', 2);
  pen('M115 86 L116 98 131 97 130 84 M123 88 L123 97', 2.4);
  pen('M106 78 Q106 68 124 69 C149 66 141 95 123 87 Q105 92 106 78Z', 2.6, paper);
  pen('M114 71 Q113 65 123 66 Q140 65 128 76 Q117 82 114 71Z', 2, '#241d17');
  // The same folded corner, with the paws drawn over the page.
  pen('M94 103 L151 90 171 103 182 145 107 161 Z', 3, paper);
  pen('M151 90 L155 108 171 103 M113 116 L146 109 M116 127 L155 118 M122 137 L145 132', 2.5);
  pen(
    'M78 108 Q89 120 111 116 C126 112 137 131 112 135 Q82 138 72 121 M173 100 Q167 111 150 112 C132 116 137 137 157 129 Q185 120 179 105',
    3.4,
    '#f3e3c9',
  );
  pen('M122 121 l-7 2 M123 128 l-7 1 M142 118 l6 1 M141 124 l7 1', 1.8);
  pen('M52 173 Q111 168 189 172 L130 174', 2);
  pen('M207 46 C179 23 204 11 209 28 C222 6 240 27 207 46Z', 3);
}

function climbingGrade(c) {
  // A few climbing holds and a pencilled route on the back of the pass.
  const pencil = '#34344a';
  c.save();
  c.translate(119, 88);
  c.rotate(-0.14);
  c.setLineDash([4, 7]);
  path(c, 'M-91 54 Q-34 33 -74 8 T-61 -41 Q-26 -52 -10 -46', null, pencil, 2.5);
  c.setLineDash([]);
  for (const [x, y, angle] of [
    [-88, 54, -0.2],
    [-59, 26, 0.85],
    [-89, -8, -0.32],
    [-61, -42, -0.46],
  ]) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    path(c, 'M-13 3 C-18 -4 5 -13 12 -5 Q16 1 6 7 Q-10 12 -13 3Z', '#c1b7a3', pencil, 2.6);
    dot(c, pencil, 2, 0, 1.8);
    c.restore();
  }
  path(c, 'M-19 -55 L-7 -45 -22 -40', null, pencil, 2.7);
  pen(c, 'V?', 42, 0, 67, 81, pencil);
  path(c, 'M87 -34 C37 -70 -43 16 19 38 C77 55 136 -31 64 -46 Q47 -49 26 -40', null, pencil, 2.8);
  c.restore();
}

// Physical size and drawing units share a scale of one thousand units per metre.
const prints = {
  '42macros': [480, 440, '#fff6df', graph],
  intuit: [504, 468, '#154eba', badge, climbingGrade],
  verily: [460, 410, '#fffefa', verilyNote, fileHug],
  lyft: [374, 514, '#ffd2e1', receipt],
  notion: [504, 500, '#fff9ed', polaroid],
};

export function printSpec(id) {
  const [w, h, paper, paint, doodle] = prints[id];
  return { w: w / 1000, h: h / 1000, paper, paint, doodle };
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
