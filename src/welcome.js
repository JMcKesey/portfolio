import { drawNote, preparePhoto } from './postcard-art.js';
import { PORTFOLIO_DATA } from './portfolio-data.js';

const welcome = document.querySelector('#welcome');
const seenKey = 'cabin:postcard-read';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let sound;

export function connectWelcome(audio) {
  sound = audio;
}

export function showWelcome() {
  try {
    if (localStorage.getItem(seenKey)) return;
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
  let phase = 'front';
  let turn;
  let frame;
  let write;
  let progress = 0;
  let scratch;

  function fit() {
    welcome.style.setProperty('--welcome-top', header.offsetHeight + 12 + 'px');
    if (phase === 'front' || phase === 'closed') return;
    const tall = letter.offsetHeight > letter.offsetWidth;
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
    const played = animate && !reduced.matches && phase === 'read';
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
    if (played) {
      sound?.playPaperTwist(-1, 0.5);
      const exit = welcome.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240 });
      welcome.inert = true;
      exit.onfinish = cleanup;
    } else cleanup();
  }

  function cleanup() {
    welcome.hidden = true;
    photo.width = note.width = 1;
  }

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
  welcome.addEventListener(
    'click',
    (event) => {
      if (event.target.closest('#enter-cabin')) return close(false);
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
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && (phase === 'writing' || phase === 'flipping')) finish();
    },
    { signal },
  );
}
