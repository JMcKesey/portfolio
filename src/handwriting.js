// Advance width followed by one or more hand-drawn stroke variants.
// prettier-ignore
const mark={
  a:[13,'M.2 10 Q5 -.5 10 4 C6 0 -2 11 2 14 Q6 16 10 3 Q7 20 13 10','M0 9 C3 5 5 1 10 4 C5 -1 -3 15 2 14 C6 14 9 6 10 4 C7 16 11 15 13 10'],
  b:[12,'M0 10 C8 -5 7 -10 5 -9 C2 -9 1 10 1 14 C8 -6 17 10 5 14 Q1 14 4 11 Q7 15 12 10','M0 10 Q8 -15 4 -8 Q2 -4 1 14 C9 -9 17 12 3 14 Q8 16 12 10'],
  c:[11,'M0 10 C4 3 9 -1 9 5 Q9 0 4 4 C-1 9 0 20 11 10','M0 10 C5 2 7 2 10 4 C4 -1 -6 23 11 10'],
  d:[13,'M0 10 Q5 1 10 4 C6 0 -3 13 2 14 C8 15 13 -9 12 -9 Q6 23 13 10','M0 9 C5 1 11 2 9 4 C1 -1 -2 17 4 13 Q10 10 13 -10 Q5 21 13 10'],
  e:[10,'M0 10 C10 6 10 0 6 3 C-1 6 0 21 11 9','M0 9 Q8 8 8 3 C6 -2 0 9 2 13 Q4 17 11 10'],
  f:[10,'M0 10 C13 -11 6 -15 4 -5 C1 13 2 26 5 22 C8 17 1 8 11 9'],
  g:[13,'M0 9 Q6 1 10 4 C6 0 -2 12 2 14 Q5 16 10 4 C9 32 -7 29 3 18 Q8 15 13 9'],
  h:[14,'M0 10 C12 -10 3 -14 3 -4 L1 14 C7 -2 11 0 10 8 Q8 19 14 9','M1 14 L5 -9 Q3 -6 1 14 Q13 -7 10 10 Q9 16 14 11'],
  i:[6,'M0 10 L4 3 Q0 21 7 9 M4 -2 L5 -4','M0 10 Q6 -2 3 6 Q1 18 6 10 M4 -3 L5 -3.7'],
  j:[7,'M0 10 L5 3 C5 30 -6 28 -1 19 L8 10 M5 -4L5 -3'],
  k:[13,'M0 10 Q12 -15 5 -7 L1 14 M2 10 C13 -6 15 4 4 8 C9 7 8 18 13 11'],
  l:[7,'M0 9 C10 -7 5 -14 3 -6 Q-2 22 8 9','M0 10 Q9 -7 5 -9 C2 -11 -1 24 8 10'],
  m:[20,'M0 10 Q5 -5 2 14 C9 -2 11 -1 9 14 C13 3 19 -2 16 9 Q15 18 20 10'],
  n:[14,'M0 10 Q6 -6 2 14 C9 -1 12 -1 10 9 Q8 18 14 10','M0 9 L3 2 L2 14 C16 -11 5 24 14 10'],
  o:[12,'M0 10 C3 -1 13 1 9 9 C5 18 -1 14 2 7 Q5 -2 12 6','M0 9 Q5 -1 9 4 C14 9 3 18 2 12 C0 8 5 -1 8 4 L12 6'],
  p:[13,'M0 10 L4 2 L1 23 M3 11 C8 -2 16 1 9 11 Q4 15 4 12 Q8 16 13 9'],
  r:[11,'M0 10 Q5 -2 4 5 L2 14 Q5 1 10 4','M0 10 Q5 1 4 2 L3 13 Q5 1 10 3'],
  s:[10,'M0 10 Q7 4 7 1 C3 2 14 14 4 14 Q-1 14 2 12 L10 10','M1 8 C4 2 10 1 8 4 Q2 2 4 7 C14 14 1 16 1 12'],
  t:[9,'M0 10 Q7 -4 6 -5 Q-1 24 10 10 M-1 5 Q7 3 12 3','M5 -6 C4 -3 -2 23 10 10 M-1 5 L12 2'],
  u:[14,'M0 10 L4 3 C-1 21 5 16 11 3 Q7 20 14 10','M0 10 Q5 1 4 3 Q0 24 11 3 Q8 21 14 9'],
  v:[12,'M0 10 Q3 0 3 4 L5 14 Q14 1 10 2 Q8 6 13 6'],
  w:[18,'M0 10 Q4 0 4 4 Q0 23 10 5 C7 26 20 0 16 3 Q14 6 19 7'],
  x:[13,'M0 4 C4 0 8 18 13 13 M11 2 L1 15'],
  y:[13,'M0 9 L4 3 Q-1 24 11 3 C10 31 -8 29 4 18 L13 10'],
  H:[21,'M-2 2 Q7 -16 5 -2 L1 15 M18 -9 C18 -5 10 24 21 10 M-1 7 Q13 2 23 2'],
  I:[11,'M-3 -5 Q3 -7 13 -7 M6 -6 Q3 8 4 13 M-2 15 Q6 12 12 13','M-2 -4 L14 -8 M8 -6 L3 13 M-2 15 L11 11'],
  J:[17,'M0 -4 Q17 -10 20 -7 M14 -8 C12 19 4 25 0 16 Q-3 12 17 6'],
  O:[20,'M15 -5 C6 -10 -4 11 5 14 C17 18 23 -11 11 -8 Q6 -7 6 0'],
  T:[19,'M-4 -3 Q1 -8 23 -8 M11 -7 Q6 6 6 15'],
  C:[19,'M14 0 C25 -14 4 -8 1 7 Q0 21 17 9'],
  P:[17,'M5 -6 L2 16 M-1 -1 C7 -13 30 -5 9 4 L5 5'],
  S:[16,'M16 -3 Q22 -11 8 -6 C-10 3 24 4 10 13 Q4 16 -1 12'],
  '!':[8,'M5 -8 Q3 1 3 7 M2 13 L3 14'],
  '.':[6,'M2 13 Q4 12 3 14'],
  ',':[6,'M4 13 L1 19'],
  '’':[5,'M4 -8 L1 -2'],
  ' ':[8,'']
};
const cache = {},
  guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');
function glyph(ch, rand) {
  const variants = mark[ch];
  const path = variants[1 + Math.floor(rand() * (variants.length - 1))];
  if (cache[path]) return cache[path];
  const strokes = path
    .split('M')
    .slice(1)
    .map((line) => {
      guide.setAttribute('d', 'M' + line);
      const length = guide.getTotalLength(),
        n = Math.ceil(length / 0.96);
      return Array.from({ length: n + 1 }, (_, i) => guide.getPointAtLength((length * i) / n));
    });
  return (cache[path] = { size: variants[0], strokes });
}

// Static notes can use the same pen as the postcard without sampling or
// animating every stroke. Return the ink width for hand-drawn strikeouts.
export function inkLine(ctx, line, x, baseline, unit, weight = 1.65) {
  ctx.save();
  ctx.translate(x, baseline);
  ctx.scale(unit, unit);
  let advance = 0;
  for (const ch of line) {
    if (!mark[ch]) {
      ctx.font = '600 29px Caveat, cursive';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(ch, advance, 0);
      advance += ctx.measureText(ch).width;
      continue;
    }
    const [width, ...variants] = mark[ch];
    const wobble = Math.sin(advance + baseline);
    ctx.save();
    ctx.translate(advance, Math.sin(advance * 0.09) + wobble);
    ctx.transform(1, 0.08 * wobble, -0.21 + wobble * 0.1, 1 + wobble * 0.07, 0, 0);
    ctx.translate(0, -14);
    ctx.lineWidth = weight + 0.16 * wobble;
    ctx.stroke(new Path2D(variants.at(wobble > 0 ? -1 : 0)));
    ctx.restore();
    advance += width + 0.8 + wobble;
  }
  ctx.restore();
  return advance * unit;
}

// Draw each stroke only once. Group delayed dots and crossbars by word.
export function writeNote(ctx, { greeting, message }, tall) {
  let seed = 7617;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const [school, story = '', ps = ''] = message.split('\n');
  const lines = [greeting, school, ''];
  for (const word of story.split(' ')) {
    const line = (lines.at(-1) + ' ' + word).trim();
    if (line.length > (tall ? 28 : 43)) lines.push(word);
    else lines[lines.length - 1] = line;
  }
  lines.push(ps);
  const handwriting = '#000';
  const drawing = [];
  let full = 0;
  ctx.lineWidth = 1.32;
  ctx.strokeStyle = '#90643f79';

  const row = tall ? [249, 346, 460, 548, 636, 724, 812, 936] : [162, 232, 313, 381, 449, 540];
  // If the bio is edited to include a glyph without a stroke path, keep all of it readable.
  if (lines.length > row.length || lines.some(line => Array.from(line).some(ch => !mark[ch]))) {
    ctx.fillStyle = handwriting;
    ctx.font = '600 ' + (tall ? 60 : 42) + 'px Caveat, cursive';
    lines.forEach((line, i) => ctx.fillText(line, 66, row[0] + i * (row.at(-1)-row[0])/(lines.length-1), 850));
    return () => false;
  }
  const width = (line) => Array.from(line).reduce((n, ch) => n + mark[ch][0] + 0.72, 0);
  const unit = Math.min(tall ? 3.34 : 2.3, 851 / Math.max(...lines.map(width)));
  function push(x, y, bold, paint, cost) {
    full += cost;
    drawing.push({ x, y, bold, paint, t: full });
  }
  lines.forEach((line, index) => {
    const head = index === 0,
      last = index === lines.length - 1,
      base = row[index];
    let x = (tall ? 71 : 64) + (head ? 4 : last ? 23 : rand() * 13);
    const letters = Array.from(line, (ch) => {
      const { size, strokes } = glyph(ch, rand);
      const advance = size * (0.91 + 0.18 * rand()) + (ch === ' ' ? 1 + rand() * 4 : 0.22 + rand() * 0.95);
      return { ch, strokes, advance };
    });
    const right = tall && head ? 811 : 925;
    const k = Math.min(
      unit * (head ? 1.37 : last ? 1.07 : 1),
      (right - x) / letters.reduce((sum, l) => sum + l.advance, 0),
    );
    ctx.beginPath();
    ctx.moveTo(62, base + 8);
    ctx.lineTo(937, base + 8);
    ctx.stroke();
    let prev = '',
      pending = [],
      slant = 0.26,
      off = 0,
      pen = 1;
    function renderStroke(points, join = false) {
      const last = drawing.at(-1),
        first = points[0];
      if (join && last && Math.hypot(last.x - first.x, last.y - first.y) < 7 * k) {
        for (let step = 1; step < 5; step++) {
          const s = step / 5;
          push(
            last.x + (first.x - last.x) * s,
            last.y + (first.y - last.y) * s - k * Math.sin(Math.PI * s) * 0.5,
            k * 1.02,
            true,
            1.35 * k,
          );
        }
      } else join = false;
      points.forEach((p, i) => push(p.x, p.y, p.bold, i > 0 || join, i > 0 ? 1.58 * k : 9));
    }
    function dots() {
      pending.forEach((stroke) => renderStroke(stroke));
      pending = [];
    }
    if (index) push(x, base - 8 * k, 0, false, last ? 1610 : 1120);
    for (const { ch, strokes, advance } of letters) {
      if (!prev || prev === ' ') {
        slant = 0.16 + 0.29 * rand();
        off = 1.6 * (rand() - 0.5);
        pen = 0.91 + rand() * 0.19;
      }
      if (!strokes.length) {
        dots();
        push(x, base, 0, false, 80);
      }
      const tilt = (ch === 'I' ? 0.17 : slant) + (rand() - 0.5) * 0.21;
      const sx = k * (0.93 + 0.16 * rand()),
        sy = k * (0.89 + 0.23 * rand());
      const lift = k * (off + 1.35 * Math.sin(x / 72 + index) + 1.95 * (rand() - 0.5));
      const pitch = (rand() - 0.52) * 0.24;
      const start = rand() * 6.28;
      strokes.forEach((stroke, j) => {
        const points = stroke.map(({ x: dx, y: dy }, i) => {
          const dn = i > 0 ? dy - stroke[i - 1].y : 0;
          const bx =
            x + sx * (dx - (dy - 13) * tilt + 0.18 * Math.sin(start + i * 0.38) + 0.075 * (rand() - 0.5));
          const by = base + sy * (dy - 14 + pitch * (dx - 5) + 0.12 * Math.cos(i * 0.4 + start)) + lift;
          const pressure = 1.36 + 0.36 * dn + 0.1 * Math.sin(start + i * 0.28) + rand() * 0.095;
          return { x: bx, y: by, bold: k * pressure * pen * (head ? 1.13 : 1) };
        });
        if (j > 0 && 'tij'.includes(ch)) {
          pending.push(points);
          return;
        }
        const joined =
          j === 0 &&
          'abcdeghiklmnopstuvwy'.includes(prev) &&
          prev.length > 0 &&
          ch >= 'a' &&
          ch <= 'z' &&
          points[0].y > base - 9 * k;
        renderStroke(points, joined);
      });
      x += k * advance;
      prev = ch;
    }
    dots();
    if (last) {
      const w = Math.min(x - 70, width('tapes.') * k);
      for (let j = 0; j <= 110; j++) {
        const t = j / 110;
        push(
          x - w + t * (w + 14),
          base + 17 + 6 * (1 - t) - 3.5 * Math.sin(t * 3.18) + 0.3 * Math.sin(j * 0.22),
          k * (1.38 - 0.68 * t),
          j > 0,
          4,
        );
      }
    }
  });
  let nextPoint = 0;
  return function paint(f) {
    const p = ctx;
    p.strokeStyle = handwriting;
    p.lineCap = p.lineJoin = 'round';
    let n = nextPoint;
    while (n < drawing.length && drawing[n].t <= full * f) {
      const a = drawing[n - 1],
        b = drawing[n];
      if (b.paint && a) {
        p.lineWidth = b.bold;
        p.beginPath();
        p.moveTo(a.x, a.y);
        p.lineTo(b.x, b.y);
        p.stroke();
      }
      n++;
    }
    nextPoint = n;
    const sample = drawing[Math.min(n, drawing.length - 1)];
    return sample?.paint;
  };
}
