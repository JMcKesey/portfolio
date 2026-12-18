// Produce transparent paper inserts once, so the desk and touch views can use
// the same lettering, texture and ink without loading a drawing library.
// The three film frames are the public previews of the linked project demo
// (i.ytimg.com/vi/t0zHzwyXm_Q/mq{1,2,3}.jpg). The photos are local prototypes.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const inputs = {};
for (const name of ['frame-1', 'frame-2', 'frame-3', 'empty-desk', 'sticker-test']) {
  const data = await readFile('scripts/journal-source/' + name + '.jpg');
  inputs[name] = 'data:image/jpeg;base64,' + data.toString('base64');
}
const font = await readFile('node_modules/@fontsource/caveat/files/caveat-latin-700-normal.woff2');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const illustrations = await page.evaluate(drawInserts, { inputs, font: font.toString('base64') });
  await mkdir('src/journal-art', { recursive: true });
  for (const [name, data] of Object.entries(illustrations)) {
    const image = await sharp(Buffer.from(data, 'base64')).webp({ quality: 91, effort: 6 }).toBuffer();
    await writeFile('src/journal-art/journal-' + name + '.webp', image);
  }
} finally {
  await browser.close();
}

async function drawInserts({ inputs, font }) {
  const photos = {};
  for (const [name, url] of Object.entries(inputs)) {
    const img = new Image();
    img.src = url;
    await img.decode();
    photos[name] = img;
  }
  const pen = new FontFace('Journal', 'url(data:font/woff2;base64,' + font + ')');
  document.fonts.add(await pen.load());
  const output = {};
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  const blue = '#233956',
    red = '#a32c27',
    ink = '#392e28',
    cream = '#fff7db';
  let seed = 42;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function page(name, draw) {
    canvas.width = 960;
    canvas.height = 580;
    seed = 42;
    c.lineJoin = c.lineCap = 'round';
    c.textAlign = 'center';
    draw();
    output[name] = canvas.toDataURL().split(',')[1];
  }
  function at(x, y, angle, paint) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    paint();
    c.restore();
  }
  function line(path, color = ink, width = 5, fill) {
    const p = new Path2D(path);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  function note(text, x, y, size, color, width, angle = 0) {
    at(x, y, angle, () => {
      c.font = size + 'px Journal';
      c.fillStyle = color;
      c.fillText(text, 0, 0, width);
    });
  }
  function box(x, y, w, h, color, radius = 0) {
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fillStyle = color;
    c.fill();
  }
  function shadow(draw) {
    c.save();
    c.shadowBlur = 13;
    c.shadowColor = '#39190064';
    c.shadowOffsetY = 9;
    c.shadowOffsetX = 3;
    draw();
    c.restore();
  }
  function tape(x, y, angle, color = '#d8ab5cb8') {
    at(x, y, angle, () => {
      const strip = new Path2D(
        'M-101 -33 L100 -31 l-5 8 6 6 -7 9 6 8 -4 5 6 4 -6 6 5 10 -5 6 -197 -2 4 -8 -5 -11 5 -7 -5 -6 6 -8 -6 -7 5 -6 Z',
      );
      c.fillStyle = color;
      c.fill(strip);
      c.clip(strip);
      for (let i = 0; i < 170; i++) box(rand() * 200 - 110, rand() * 64 - 32, 28 * rand(), 1, '#fff7d122');
    });
  }
  function skull() {
    line('M-25 17 C-72 -50 63 -67 27 13 L15 18 15 34 -14 34 -14 19Z M-4 25v9 M6 25v9', red, 5, cream);
    line(
      'M-21 -6 a9 11 0 1 0 18 -1 a9 11 0 1 0 -18 1 M5 -7 a9 10 0 1 0 18 1 a9 10 0 1 0 -18 -1 M0 5 l-5 9h10Z',
      red,
      0,
      red,
    );
  }
  function film() {
    at(480, 225, -0.072, () => {
      shadow(() => box(-431, -124, 862, 248, '#201d1d', 4));
      for (let i = 0; i < 29; i++) {
        for (const y of [-112, 95]) box(-420 + i * 29.4, y, 17, 17, '#ebdbb9', 3);
      }
      for (let i = 0; i < 3; i++) {
        const x = -409 + i * 277;
        const shot = photos['frame-' + (i + 1)];
        c.drawImage(shot, 0, 0, 320, 180, x, -80, 264, 160);
        box(x, -80, 264, 160, '#ba72200e');
        c.fillStyle = '#eeb871';
        c.font = 'bold 15px monospace';
        c.fillText('0' + (i + 1) + ' ▶', x + 124, 94);
      }
      tape(-357, -95, -0.6);
      tape(367, 99, -0.56);
    });
    note('“soft disqualified”', 488, 478, 84, red, 595, -0.045);
    line('M260 514 Q393 480 735 489 Q575 490 462 512', red, 5);
    at(830, 446, 0.18, skull);
    line('M208 481 Q87 505 112 389 M91 410 L113 380 127 413', red, 5);
  }

  // Trace each continuous pen stroke with changing pressure. Little stops,
  // overlaps and the shading are drawn into the individual sketches below.
  const guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  function scribble(d, width = 5, color = '#202938') {
    for (const stroke of d.split('M').slice(1)) {
      guide.setAttribute('d', 'M' + stroke);
      const len = guide.getTotalLength();
      let last = guide.getPointAtLength(0);
      const start = rand() * 50;
      c.strokeStyle = color;
      for (let s = 4; s < len + 4; s += 4) {
        const p = guide.getPointAtLength(Math.min(s, len));
        p.x += Math.sin(start + s * 0.08) * 1.35 + rand() - 0.5;
        p.y += Math.cos(start + s * 0.16) * 0.94 + rand() - 0.5;
        c.lineWidth = width * (0.86 + 0.21 * Math.sin(start + s / 18) + rand() * 0.17);
        c.beginPath();
        c.moveTo(last.x, last.y);
        c.lineTo(p.x, p.y);
        c.stroke();
        last = p;
      }
    }
  }

  function chameleon() {
    at(4, 23, -0.044, () => {
      // Curled tail, back, little ridges, and the crooked crest.
      scribble(
        'M145 307 C56 295 12 365 37 423 C61 478 147 454 132 398 C124 363 76 371 80 401 Q83 420 98 410 C87 387 121 395 111 418 C83 461 18 394 83 357 Q112 344 148 356',
      );
      scribble('M85 333 Q122 315 142 336 M86 343 l-11 2 M56 373 q-18 44 16 61', 2.5);
      scribble(
        'M112 302 Q126 256 146 245 L143 231 158 233 159 218 172 224 177 206 190 213 197 195 212 202 222 190 234 197 254 194',
      );
      scribble(
        'M261 224 Q251 189 247 151 Q295 168 313 162 C349 164 358 191 379 225 Q396 254 343 271 L307 286 Q285 292 274 287',
      );
      scribble('M249 151 Q263 193 269 202 M347 184 L381 232 M334 267 Q303 291 272 288', 2.9);
      scribble('M296 243 Q322 264 384 238 M365 224 l3 1 M303 244 l-7 -4', 4.4);
      // A single big eye, looking toward the cup.
      scribble('M325 183 C286 178 276 228 311 236 C344 244 359 192 319 182 M290 211 Q302 174 335 191', 4.5);
      scribble('M330 206 C316 197 307 222 327 222 Q340 219 327 207 M327 214 l-6 2', 7);
      scribble('M295 216 Q297 232 319 231 M355 241 L361 235 M343 245 l7 -8', 2.6);
      // Feet on the edge of a ruled line. The nearer hand holds the trophy.
      scribble(
        'M187 304 C136 249 106 351 177 363 L169 405 Q167 417 193 414 Q219 419 203 408 L186 401 L204 346 184 326 M158 344 Q168 330 184 328',
      );
      scribble(
        'M195 361 Q226 365 255 350 M266 308 L250 356 Q235 371 263 387 L295 408 Q322 415 305 399 L280 389 264 363 Q287 337 307 284',
      );
      scribble(
        'M247 296 Q249 325 293 332 L346 320 M235 310 Q256 367 339 334 M336 324 Q366 313 349 327 Q365 331 343 337',
        5.3,
      );
      scribble(
        'M250 356 Q244 371 261 378 M146 286 Q130 305 145 336 M173 400 l6 -35 M130 413 Q206 418 322 408 M107 424 L244 421 M185 432 L209 429',
        2.9,
      );
      scribble(
        'M188 241 l-19 35 31 -41 -21 44 31 -46 -19 45 M236 223 l-18 37 26 -29 -17 36 21 -23 M236 344 l-16 7 8 -14 -22 17 8 -19 -18 14',
        3.9,
      );
      // An undersized, very homemade prize.
      at(398, 324, 0.19, () => {
        scribble('M-47 -35 Q-34 20 2 15 Q40 12 46 -51 M-52 -43 Q-29 -57 46 -53 Q60 -35 -45 -34Z');
        scribble(
          'M-44 -26 Q-81 -48 -62 -13 Q-58 -4 -29 2 M43 -39 Q83 -57 59 -22 Q40 -3 33 -13 M-6 17 L-9 43 -28 51 31 48 17 40 8 15',
        );
        scribble('M-10 -19 L0 -27 2 -4 M-5 -3 L10 -4 M-19 -5 L-9 6 M-28 -14 L-20 4 M16 28 l5 9', 3.6);
        scribble('M58 -66 l13 -18 M26 -68 l-1 -14 M75 -48 l18 -6', 4);
      });
      scribble('M302 109 Q297 77 315 108 Q336 73 324 117Z', 4.5, red);
    });
    at(715, 216, 0.044, () => {
      note('hackathon win rate', 4, -53, 57, ink, 454, -0.058);
      // Work the fraction out in the margin, by hand.
      scribble(
        'M-176 -3 l26 -24 -9 58 M-193 49 Q-153 42 -124 46 M-181 88 l29 -25 -8 64 M-97 30 l43 -2 M-98 55 l43 -3',
      );
      scribble(
        'M-18 29 L19 -6 6 82 M53 72 C2 47 88 -56 81 12 Q81 67 51 72 M110 73 C77 58 99 -9 127 -11 C158 -10 137 76 110 76 M146 78 Q170 47 214 -17 M172 -9 C155 -19 137 20 155 24 C172 28 179 -7 168 -9 M209 37 C189 36 187 76 202 75 C224 70 219 32 206 38',
        6,
      );
      scribble('M-9 108 Q38 95 217 95 L67 110 172 105', 3.7);
      note('sample size: 1', 27, 232, 49, red, 303, -0.11);
      scribble('M-114 235 Q-190 223 -165 158 M-179 174 l15 -22 8 24', 4.4, red);
    });
  }

  function stain() {
    at(737, 159, -0.32, () => {
      for (let i = 0; i < 46; i++) {
        c.beginPath();
        c.ellipse(
          rand() * 8,
          rand() * 7,
          160 + rand() * 15,
          130 + rand() * 12,
          0.04 * rand(),
          0.2 + rand(),
          6.3 - rand() * 0.7,
        );
        c.strokeStyle = '#87400c14';
        c.lineWidth = 0.5 + rand() * 4;
        c.stroke();
      }
      for (let i = 0; i < 65; i++) {
        const a = rand() * Math.PI * 2;
        const r = rand() ** 4 * 7 + 1;
        box(Math.cos(a) * (164 + rand() * 36), Math.sin(a) * (142 + rand() * 30), r, r, '#97490859', r / 2);
      }
    });
  }
  function threads() {
    at(463, 316, -0.049, () => {
      line('M-403 -95 L-292 -93 -251 -48 -253 92 -405 89Z M-292 -92 L-294 -49 -252 -48', ink, 5, '#f7f1d6');
      for (let i = 0; i < 4; i++) line('M-380 ' + (-34 + i * 26) + ' q38 3 92 0', blue, 4);
      note('file', -327, 155, 50, blue, 130);
      const routes = [
        'M-243 -40 C-105 -25 -206 -180 -49 -160 M-73 -175 L-45 -159 -72 -146',
        'M-243 3 C-96 52 -212 -39 -48 -3 M-68 -20 L-43 -2 -71 9',
        'M-245 47 C-118 27 -196 190 -54 161 M-73 147 L-49 162 -66 179',
      ];
      routes.forEach((d, i) => {
        line(d, blue, 6);
        at(45, 160 * (i - 1), [0.038, -0.043, 0.025][i], () => {
          line('M-74 -37 Q-12 -41 77 -36 L74 35 Q23 41 -78 36 Z', blue, 5, '#efe4c4');
          note('worker ' + (i + 1), -2, 14, 41, ink, 143);
        });
      });
      line(
        'M133 -168 C256 -185 122 181 315 59 M134 157 C320 144 145 -175 312 -30 M141 6 C364 -18 108 103 200 -40 Q243 -80 314 12',
        blue,
        5,
      );
      line('M284 -27 l31 -4 -10 -22 M295 -4 l21 19 -27 5 M291 56 l26 1 -5 23', blue, 5);
      line('M349 -16 Q341 -97 405 -83 Q441 -72 431 -12', ink, 10);
      line('M333 -25 L446 -19 438 66 332 64Z', ink, 6, '#edb648');
      line('M386 30 v-21 M385 13 l1 1', ink, 10);
      line('M280 -89 C172 -156 123 87 244 99 C315 113 315 -110 259 -102', red, 4);
      note('wait for everyone!', 211, 222, 48, red, 404, -0.03);
      line('M303 173 Q264 170 259 112 M243 133 L258 110 276 129', red, 4);
    });
    stain();
  }

  function quant() {
    at(68, 28, -0.045, () => {
      // Rough perspective grid, traced one contour at a time.
      scribble(
        'M38 110 Q36 255 44 300 L162 404 Q440 412 803 397 M19 135 L37 103 49 132 M765 383 l43 13 -35 17 M149 409 L34 307',
        4.9,
      );
      note('vol.', 30, 82, 46, ink, 80, -0.12);
      note('strike', 741, 449, 47, ink, 151, 0.04);
      note('time', 43, 399, 43, ink, 105, 0.64);
      const curves = [
        'M76 139 Q269 391 655 98',
        'M100 169 Q303 405 675 127',
        'M125 193 Q320 431 694 155',
        'M147 211 Q344 450 718 183',
        'M171 228 Q364 484 739 209',
        'M193 245 Q403 520 762 230',
      ];
      for (const [i, curve] of curves.entries()) scribble(curve, i === 5 ? 6 : 3.7);
      for (let j = 0; j <= 12; j++) {
        const t = j / 12;
        const [start, end] = [0, 5].map((i) => {
          guide.setAttribute('d', curves[i]);
          return guide.getPointAtLength(t * guide.getTotalLength());
        });
        const dx = end.x - start.x,
          dy = end.y - start.y;
        scribble(
          'M' +
            (start.x - 3) +
            ' ' +
            (start.y - 5) +
            ' q' +
            (dx * 0.43 + rand() * 16) +
            ' ' +
            dy * 0.69 +
            ' ' +
            (dx + 6) +
            ' ' +
            (dy + 9),
          j === 0 || j === 12 ? 5 : 3.1,
        );
      }
      // A very short career in quant research.
      scribble('M103 95 q24 32 65 55 M140 80 q34 32 81 56 M201 165 l21 5 M168 85 l37 22', 3.6);
      scribble('M284 180 C317 157 353 203 326 225 C288 254 256 206 281 181 Q291 171 308 176', 5.4);
      scribble(
        'M292 201 l11 -5 M321 193 l6 3 M306 218 q1 -14 13 -5 M293 166 l-9 -14 M345 180 l21 -14 M350 194 l29 2',
        4,
      );
      scribble(
        'M279 211 L218 198 Q204 176 213 140 M217 198 L191 184 162 186 M260 211 L265 159 243 130 M262 209 Q231 224 212 212 M205 137 L212 146 228 136 M164 187 l-6 -14',
        6.4,
      );
      scribble('M244 224 Q266 246 340 242 M231 231 L285 248', 3.2);
      note('maybe quant isn’t for me.', 430, 512, 61, red, 662, 0.013);
      scribble('M618 536 L744 526 659 539', 4, red);
    });
  }

  function prototypes() {
    function print(x, y, angle, image, source, caption) {
      at(x, y, angle, () => {
        shadow(() => box(-202, -165, 404, 339, '#fff9ec', 2));
        c.drawImage(photos[image], ...source, -188, -151, 376, 254);
        note(caption, -1, 153, 43, blue, 359, -0.027);
        tape(-24, -156, -0.07);
      });
    }
    print(255, 244, -0.117, 'empty-desk', [127, 70, 832, 562], 'something’s missing…');
    print(698, 300, 0.105, 'sticker-test', [236, 80, 862, 582], 'first sticker layout');
    line('M180 452 Q214 540 455 484 M422 473 L463 482 435 510', red, 5);
    note('add a laptop!', 310, 558, 46, red, 277, -0.03);
    line('M596 254 C602 209 696 230 659 279 C630 309 572 284 599 247', red, 5);
    line('M639 226 Q662 99 784 77 M654 208 l-16 22 -9 -29', red, 5);
    note('swap for Yosemite', 760, 59, 43, red, 344, -0.05);
  }

  page('cursor-video', film);
  page('ai-workflows', chameleon);
  page('cpp-encryptor', threads);
  page('black-scholes', quant);
  page('cabin', prototypes);
  return output;
}
