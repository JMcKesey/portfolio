import { drawNote, preparePhoto } from './postcard-art.js';
import { PORTFOLIO_DATA } from './portfolio-data.js';

const welcome = document.querySelector('#welcome');
const seenKey = 'cabin:postcard-read';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let sound, launch;

export function connectWelcome(audio, fly) {
  launch = fly;
  sound = audio;
}

export function showWelcome(replay = false) {
  try {
    if (!replay && localStorage.getItem(seenKey)) return;
  } catch {
    /* Storage can be disabled. The card still works for this visit. */
  }

  const letter = document.querySelector('#letter');
  const photo = letter.querySelector('.letter-photo');
  const note = letter.querySelector('.letter-note');
  const header = document.querySelector('.hud-top');
  const message = PORTFOLIO_DATA.aboutPostcard;
  const copy = message.greeting + ' ' + message.message;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const enter = document.getElementById('enter-cabin');
  let skipFlight;
  let phase = 'front';
  let turn;
  let frame;
  let write;
  let progress = 0;
  let scratch;

  function fit() {
    welcome.style.setProperty('--welcome-top', header.offsetHeight + 12 + 'px');
    if (phase === 'front' || phase === 'closed') return;
    const width = Math.min(1650, Math.round(letter.offsetWidth * Math.min(3, devicePixelRatio * 1.5)));
    const height = Math.round((width * letter.offsetHeight) / letter.offsetWidth);
    if (width === note.width && height === note.height && write) return;
    note.width = width;
    note.height = height;
    write = drawNote(note, message, true);
    write(progress);
  }

  function stop() {
    cancelAnimationFrame(frame);
    turn?.cancel();
    turn = null;
    scratch?.stop();
    scratch = null;
  }

  function finish() {
    stop();
    phase = 'read';
    letter.dataset.face = 'note';
    letter.classList.remove('turning');
    progress = 1;
    write(1);
    letter.setAttribute('aria-label', copy + ' Explore the cabin.');
    welcome.querySelector('p').textContent = copy;
  }

  function flip() {
    phase = 'flipping';
    letter.setAttribute('aria-label', 'Finish writing the note');
    fit();
    sound?.playPaperTwist(1, 0.64);
    if (reduced.matches) return finish();

    letter.classList.add('turning');
    turn = letter.animate(
      [
        { transform: 'translate3d(0,0,0) rotateZ(-2.3deg) rotateY(0deg) rotateX(2deg)' },
        { transform: 'translate3d(-2%,-3%,55px) rotateZ(-5deg) rotateY(72deg) rotateX(6deg)', offset: 0.38 },
        { transform: 'translate3d(1%,-1%,23px) rotateZ(2deg) rotateY(169deg) rotateX(-2deg)', offset: 0.8 },
        { transform: 'translate3d(0,0,0) rotateZ(1deg) rotateY(180deg) rotateX(0deg)' },
      ],
      { duration: 635, easing: 'cubic-bezier(.3,.03,.14,1)' },
    );

    // Explicitly switch faces at the edge. Safari may show both sides of a 3D button.
    function edge() {
      if (turn.effect.getComputedTiming().progress >= 0.458) letter.dataset.face = 'note';
      else frame = requestAnimationFrame(edge);
    }
    frame = requestAnimationFrame(edge);
    turn.onfinish = () => {
      if (phase !== 'flipping') return;
      cancelAnimationFrame(frame);
      letter.dataset.face = 'note';
      letter.classList.remove('turning');
      phase = 'writing';
      const start = performance.now();
      scratch = sound?.startHandwriting();
      function tick(now) {
        progress = Math.min(1, (now - start) / 5100);
        if (progress === 1) return finish();
        const down = write(progress);
        scratch?.stroke(down, progress);
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    };
  }

  function close(animate) {
    if (phase === 'closed') return;
    if (phase === 'flying') return skipFlight();
    if (animate && !reduced.matches && launch && (phase === 'read' || phase === 'writing')) {
      // Finish any remaining strokes before transferring both faces to WebGL.
      finish();
      observer.disconnect();
      skipFlight = launch(note, photo, cleanup);
      if (skipFlight) {
        phase = 'flying';
        letter.inert = true;
        enter.textContent = 'Skip flight →';
        welcome.classList.add('flying');
        enter.focus({ preventScroll: true });
        return;
      }
    }
    cleanup();
  }

  function cleanup() {
    phase = 'closed';
    stop();
    observer.disconnect();
    lifetime.abort();
    try {
      localStorage.setItem(seenKey, '1');
    } catch {}
    document.documentElement.classList.remove('welcoming');
    if (welcome.contains(document.activeElement))
      document.getElementById('btn-home').focus({ preventScroll: true });
    welcome.hidden = true;
    welcome.classList.remove('flying');
    photo.width = note.width = 1;
  }

  enter.textContent = 'Explore the cabin →';
  letter.inert = false;
  letter.setAttribute('aria-label', 'Greetings from Ontario. Flip the postcard');
  delete letter.dataset.face;
  letter.classList.remove('turning');
  welcome.querySelector('p').textContent = '';
  photo.width = 1080;
  document.documentElement.classList.add('welcoming');
  welcome.hidden = false;
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(header);
  observer.observe(letter);

  // Match the detached canvas used for the mantel texture, including font rasterization.
  const art = document.createElement('canvas');
  art.width = 1080;
  art.height = 720;
  preparePhoto(
    art,
    (draw) => draw(),
    () => {
      if (!signal.aborted) photo.getContext('2d').drawImage(art, 0, 0);
    },
  );
  // Touch browsers may retarget the delayed click that picked up the plane
  // to this newly opened layer. Only accept new taps or keyboard activation.
  let pressed = !replay;
  welcome.addEventListener(
    'pointerdown',
    () => {
      pressed = true;
    },
    { once: true, signal },
  );
  welcome.addEventListener(
    'click',
    (event) => {
      if (!pressed && event.detail) return;
      if (phase === 'flying') return close(false);
      if (!letter.contains(event.target)) return close(true);
      if (phase === 'front') flip();
      else if (phase === 'read') close(true);
      else finish();
    },
    { signal },
  );
  header.addEventListener(
    'click',
    (event) => {
      if (event.target.closest('button')) close(false);
    },
    { capture: true, signal },
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape' || /^[1-4of]$/i.test(event.key)) close(false);
    },
    { capture: true, signal },
  );
  reduced.addEventListener(
    'change',
    () => {
      if (!reduced.matches) return;
      if (phase === 'flying') close(false);
      else if (phase === 'writing' || phase === 'flipping') finish();
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && (phase === 'writing' || phase === 'flipping')) finish();
    },
    { signal },
  );
}
