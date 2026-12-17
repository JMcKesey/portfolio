const tracks = [
  ['i spent way too long', 'getting the play button', 'to pop back up'],
  ['a paper plane drifts', 'over the fire and lands', 'beside the keyboard'],
  ['the snow outside is', 'made of tiny points', 'pretending to be cold'],
];

const ink = '#122541',
  blue = '#1e568c',
  red = '#b13d35',
  paper = '#fff0c9';
const mono = 'Menlo, Consolas, monospace';
const sans = 'Helvetica Neue, Arial, sans-serif';
// Keep personal bests for the original three passages.
const storageKey = (i) => 'cabin:sigil:v1:' + i;

export function createAirMail({ c, text, rect, zone, paint, open }) {
  let track = 0,
    phrase,
    input,
    typed,
    attempts,
    misses,
    start,
    paused,
    splits,
    record,
    newBest,
    travel = 0;
  let active = false;
  const cache = new Map();
  const scene = document.querySelector('#scene-canvas');
  const elapsed = () => (start === null ? 0 : Math.max(0, (paused ?? performance.now()) - start));
  const words = (n, ms) => (ms > 0 ? Math.round((12000 * Math.max(n - 1, 0)) / ms) : 0);
  const done = () => typed === phrase;
  function readRecord() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(track)));
      if (
        Array.isArray(saved) &&
        saved.length === phrase.length &&
        saved.every((n, i) => Number.isFinite(n) && n >= (saved[i - 1] ?? 0)) &&
        saved.at(-1) > 0
      )
        return saved;
    } catch {}
    return cache.get(track);
  }

  // When the phone keyboard covers the desk, center the screen above it.
  function fit() {
    const viewport = window.visualViewport;
    const shift = viewport ? viewport.offsetTop + (viewport.height - innerHeight) / 2 : 0;
    scene.style.translate = shift < -45 ? '0 ' + shift + 'px' : '';
    document.documentElement.classList.toggle('typing-mobile', shift < -45);
  }
  // A touch generates a compatibility mousedown after pointerup. Avoid
  // letting that second event blur the keyboard we just opened.
  function keepFocus(e) {
    e.preventDefault();
  }
  function enter() {
    active = true;
    input = document.createElement('input');
    input.className = 'air-mail-input';
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.setAttribute('autocorrect', 'off');
    input.spellcheck = false;
    input.enterKeyHint = 'next';
    input.setAttribute('aria-label', 'Air Mail typing game');
    input.addEventListener('paste', (e) => e.preventDefault());
    input.addEventListener('drop', (e) => e.preventDefault());
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', pause);
    input.addEventListener('focus', resume);
    document.body.append(input);
    scene.addEventListener('mousedown', keepFocus);
    window.addEventListener('blur', pause);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', visibility);
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    reset();
  }
  function leave() {
    active = false;
    window.removeEventListener('blur', pause);
    window.removeEventListener('focus', resume);
    document.removeEventListener('visibilitychange', visibility);
    scene.removeEventListener('mousedown', keepFocus);
    window.visualViewport?.removeEventListener('resize', fit);
    window.visualViewport?.removeEventListener('scroll', fit);
    scene.style.translate = '';
    document.documentElement.classList.remove('typing-mobile');
    input.remove();
    input = null;
  }
  function reset() {
    travel = 0;
    phrase = tracks[track].join(' ');
    typed = '';
    attempts = misses = 0;
    start = paused = null;
    newBest = false;
    splits = [];
    record = readRecord();
    input.value = '';
    input.setAttribute('aria-description', phrase);
    input.focus({ preventScroll: true });
    fit();
    paint();
  }
  function visibility() {
    if (document.hidden) pause();
    else resume();
  }
  function pause() {
    if (!active || done() || paused !== null) return;
    paused = performance.now();
    paint();
  }
  function resume() {
    if (!active || document.hidden || document.activeElement !== input || paused === null || done()) return;
    if (start !== null) start += performance.now() - paused;
    paused = null;
    paint();
  }
  function onKey(e) {
    if (e.key === 'Tab') return;
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      open('home');
    } else if (done() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      action(e.key === 'ArrowRight' ? 'next' : 'retry');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (done()) reset();
      else if (phrase[typed.length] === ' ') {
        input.value = typed + ' ';
        onInput();
      }
    }
  }
  function onInput(e) {
    if (!active || e?.isComposing) return;
    if (done() || paused !== null) {
      input.value = typed;
      return;
    }
    const value = input.value.toLowerCase().replace(/\u00a0/g, ' ');
    const now = performance.now();
    if (value.length < typed.length && typed.startsWith(value)) {
      typed = value;
      splits.length = Math.min(splits.length, typed.length);
    } else if (value.startsWith(typed) && value.length === typed.length + 1) {
      attempts++;
      if (start === null) {
        start = now;
      }
      typed = value;
      if (phrase.startsWith(typed)) splits.push(Math.round(now - start));
      else misses++;
    }
    // Edits are always made at the end. Keep only the attempted first miss.
    typed = typed.slice(0, splits.length + 1);
    input.value = typed;
    input.setSelectionRange(typed.length, typed.length);
    if (done()) {
      newBest = !record || splits.at(-1) < record.at(-1);
      if (newBest) {
        cache.set(track, splits.slice());
        try {
          localStorage.setItem(storageKey(track), JSON.stringify(splits));
        } catch {}
      }
      if (matchMedia('(pointer:coarse)').matches) input.blur();
    }
    paint();
  }
  function action(key) {
    if (key === 'next' || key === 'retry') {
      if (key === 'next') track = (track + 1) % tracks.length;
      reset();
    } else if (key === 'focusRace') {
      if (!done()) {
        input.focus({ preventScroll: true });
        resume();
      }
    } else return false;
    return true;
  }

  function flying() {
    return (
      active &&
      paused === null &&
      (travel !== splits.length / phrase.length ||
        (record && start !== null && !done() && elapsed() < record.at(-1)))
    );
  }
  function fly(sky, dt, still) {
    const goal = splits.length / phrase.length;
    if (still) travel = goal;
    else if (paused === null) travel += (goal - travel) * (1 - Math.exp(-dt * 18));
    if (Math.abs(travel - goal) < 0.001) travel = goal;
    sky.save();
    sky.translate(0, 24);
    const x = (p) => Math.round(24 + p * 255);
    const y = (p) => Math.round(46 - Math.sin(p * 3.14) * 23 - Math.sin(p * 9.42) * 9);
    for (let i = 1; i <= 42; i++) {
      const u = i / 43;
      sky.fillStyle = u < travel ? '#ffef9e' : '#efffff80';
      sky.fillRect(x(u), y(u), 3, u < travel ? 2 : 1);
    }
    const stamp = (fill, x, y, w, h) => {
      sky.fillStyle = fill;
      sky.fillRect(x, y, w, h);
    };
    // Flag the mailbox as soon as the last letter reaches it.
    const delivered = travel === 1;
    stamp('#182443', 276, 63, 6, 15);
    stamp('#ad6648', 277, 64, 3, 14);
    stamp('#182443', 266, 53, 26, 14);
    stamp('#c43530', 268, 53, 22, 12);
    stamp('#ff7151', 268, 54, 22, 4);
    stamp('#421a31', 268, 55, 7, 10);
    stamp(ice, 266, 51, 26, 3);
    stamp('#ffbd4a', 282, 60, delivered ? 2 : 7, 2);
    if (delivered) {
      stamp('#ffbd4a', 282, 44, 2, 17);
      stamp('#ff4935', 284, 44, 8, 5);
    }
    if (record && start !== null && !done() && !still) {
      const ms = elapsed();
      let n = 0;
      while (n < record.length && record[n] <= ms) n++;
      const u = n / phrase.length;
      sky.globalAlpha = 0.52;
      drawPlane(sky, x(u), y(u) + 12, 0.55);
      sky.globalAlpha = 1;
    }
    if (!delivered) {
      drawPlane(sky, x(travel), y(travel), 0.85);
    } else {
      stamp(ink, 256, 54, 17, 12);
      stamp(paper, 257, 55, 15, 10);
      for (let i = 0; i < 7; i++) {
        stamp(blue, 258 + i, 56 + Math.floor(i * 0.7), 1, 1);
        stamp(blue, 270 - i, 56 + Math.floor(i * 0.7), 1, 1);
      }
    }
    sky.restore();
  }

  function draw() {
    const pos = splits.length;
    const ms = done() ? splits.at(-1) : elapsed();
    const speed = words(pos, ms);
    const accuracy = attempts ? Math.round((100 * (attempts - misses)) / attempts) : 100;
    const error = typed.length > pos;
    const prior = record?.at(-1);
    const label = (s, x, y, px, color = ink, font = sans) => text(s, x, y, px, 700, 'center', color, font);
    label('‹ Desktop', 155, 49, 49);
    label('Air Mail', 640, 50, 58, ink, 'Georgia,serif');
    label('Retry', 1145, 49, 49);
    zone(0, 0, 345, 100, 'home', 'Close Air Mail');
    zone(980, 0, 300, 100, 'retry', 'Retry');
    rect(0, 432, 1280, 464, paper);
    for (let x = -36; x < 1280; x += 69) {
      c.fillStyle = x % 2 === 0 ? red : blue;
      c.beginPath();
      c.moveTo(x, 447);
      c.lineTo(x + 36, 447);
      c.lineTo(x + 51, 432);
      c.lineTo(x + 15, 432);
      c.fill();
    }
    if (done()) {
      label(newBest && record ? 'New personal best!' : 'Delivered!', 640, 525, 82, blue, 'Georgia,serif');
      label(
        speed + ' wpm   ·   ' + accuracy + '%   ·   ' + (ms / 1000).toFixed(2) + ' s',
        640,
        635,
        52,
        ink,
        mono,
      );
      function button(x, s, key, fill, color) {
        rect(x + 6, 715, 505, 115, ink);
        rect(x, 708, 505, 115, fill, ink, 4);
        label(s, x + 252, 765, 54, color);
        zone(x - 24, 680, 553, 190, key, s);
      }
      button(112, '←  Race best', 'retry', '#fff9e7', ink);
      button(663, 'Next flight  →', 'next', blue, '#ffffff');
    } else {
      const gap = 43;
      let k = 0;
      for (const [j, line] of tracks[track].entries()) {
        const y = 518 + j * 92;
        const x0 = 640 - (gap * line.length) / 2;
        rect(72, y + 40, 1136, 2, '#cfbfa6');
        for (let i = 0; i <= line.length; i++, k++) {
          const x = x0 + (i + 0.5) * gap;
          const cursor = k === pos;
          if (cursor) rect(x - 21, y - 40, 43, 80, error ? red : blue);
          const ch = line[i] ?? ' ';
          if (cursor && ch === ' ') {
            rect(x - 13, y + 9, 26, 4, paper);
            rect(x - 13, y + 3, 4, 9, paper);
            rect(x + 9, y + 3, 4, 9, paper);
          } else if (ch !== ' ') {
            label(ch, x, y, 68, cursor ? '#fff' : k < pos ? '#468572' : ink, mono);
          }
        }
      }
      let hint = 'Type to launch';
      if (paused !== null || document.activeElement !== input) hint = 'Tap to resume';
      else if (error) hint = 'Backspace to fix';
      else if (start !== null) hint = accuracy + '% accuracy';
      else if (record) hint = 'Race your best';
      label(hint, 640, 815, 52, error ? red : blue);
      label((pos > 1 ? speed : '–') + ' wpm', 183, 815, 43, ink, mono);
      label('Best ' + (prior ? words(phrase.length, prior) : '–'), 1096, 815, 43, ink, mono);
      zone(0, 100, 1280, 796, 'focusRace', 'Type the message');
    }
  }
  return { enter, leave, action, draw, flying, fly };
}

const ice = '#f2faff';
// One folded-paper sprite serves as both the desktop shortcut and the courier.
let plane;
export function drawPlane(c, x, y, scale) {
  if (!plane) {
    plane = document.createElement('canvas');
    plane.width = 44;
    plane.height = 34;
    const p = plane.getContext('2d');
    p.lineJoin = 'round';
    p.lineWidth = 1.4;
    p.strokeStyle = ink;
    function fold(path, color) {
      const face = new Path2D(path);
      p.fillStyle = color;
      p.fill(face);
      p.stroke(face);
    }
    fold('M1 14 L42 2 L12 20 Z', '#fffef2');
    fold('M12 20 L42 2 L12 31 Z', '#6999d0');
    fold('M12 31 L17 21 L23 23 Z', '#365e9a');
    fold('M17 21 L42 2 L29 30 Z', ice);
    p.fillStyle = '#e14a3f';
    p.fill(new Path2D('M20 20 L22 18 L30 24 L29 27 Z'));
  }
  const w = Math.round(44 * scale),
    h = Math.round(34 * scale);
  c.drawImage(plane, x - Math.floor(w / 2), y - Math.floor(h / 2), w, h);
}
