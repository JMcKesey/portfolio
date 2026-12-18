import { watchPaperScroll } from './paper-ink.js';
import { journalInsert } from './journal-art.js';

// Keep the writing at native screen resolution, even when the WebGL render
// scale drops. Only the ink and touch targets are HTML. The paper is 3D.
export function createMobileJournal(projects, turn) {
  const page = document.querySelector('#project-page');
  const sheet = page.querySelector('.project-sheet');
  const writing = page.querySelector('.project-writing');
  const link = page.querySelector('#project-link');
  const stack = page.querySelector('.project-stack');
  const header = document.querySelector('.hud-top');
  let viewportWidth, viewportHeight;
  let width, height, left, top;
  let active = false;
  let moving = false;
  let previous = null;

  watchPaperScroll(writing, page.querySelector('.project-lines'));

  function write(index) {
    page.classList.remove('is-readable');
    const project = projects[index];
    page.querySelector('#project-title').textContent = project.displayTitle;
    sheet.classList.toggle('cabin-note', project.id === 'cabin');
    link.hidden = !project.url;
    if (project.url) {
      link.href = project.url;
      link.textContent = project.linkKind === 'YouTube Demo' ? 'Watch demo ↗' : 'View on GitHub ↗';
      link.setAttribute('aria-label', project.linkLabel);
    } else {
      link.removeAttribute('href');
      link.removeAttribute('aria-label');
      link.textContent = '';
    }
    const notes = page.querySelector('#project-notes');
    notes.textContent = [project.journalPages.left, project.journalPages.right].filter(Boolean).join('\n\n');
    // Keep the old sheet's images in the inert clone until the turn ends.
    sheet.querySelector('.journal-insert')?.remove();
    link.after(journalInsert(project));
    stack.hidden = !project.stack;
    stack.querySelector('span').textContent = project.stack?.join(' · ') ?? '';
    page.querySelector('#project-number').textContent = (index + 1) + ' / ' + projects.length;
    writing.scrollTop = 0;
  }

  function fit(cabin, fov) {
    if (page.hidden) return;
    viewportWidth = innerWidth;
    viewportHeight = innerHeight;
    const margin = header.offsetHeight + 14;
    const bottom = viewportHeight <= 480 ? 18 : 36;
    width = Math.min(viewportWidth * 0.91, 660);
    height = Math.max(1, Math.min(viewportHeight - margin - bottom, width * 1.86, 960));
    const offset = (margin - bottom) / 2;
    left = (viewportWidth - width) / 2;
    top = (viewportHeight - height) / 2 + offset;
    page.style.width = width + 'px';
    page.style.height = height + 'px';
    cabin.fitJournalPage(width, height, offset, fov);
    moving = true;
  }

  // Keep the previous entry, including its scroll position, on the other
  // sheet during a turn. Only the live entry has IDs or interactive controls.
  function turnTo(index) {
    const scroll = writing.scrollTop;
    previous = sheet.cloneNode(true);
    previous.inert = true;
    previous.setAttribute('aria-hidden', 'true');
    for (const node of previous.querySelectorAll('[id]')) node.removeAttribute('id');
    page.append(previous);
    previous.querySelector('.project-writing').scrollTop = scroll;
    sheet.style.opacity = '0';
    write(index);
    moving = true;
  }

  function finishTurn() {
    if (!previous) return;
    previous.remove();
    previous = null;
    sheet.removeAttribute('style');
  }

  // Map the fixed spine and the two projected outer corners to a perspective
  // transform. Clip the ink underneath along the same edge to avoid overlap.
  function curl({ direction, topEdge: { x: x1, y: y1 }, bottomEdge: { x: x2, y: y2 } }) {
    const turning = direction > 0 ? previous : sheet;
    const under = direction > 0 ? sheet : previous;
    under.style.opacity = '1';
    const slope = (x2 - x1) / (y2 - y1);
    const clip = x => Math.max(0, Math.min(1, x)) * 100;
    under.style.clipPath = `polygon(${clip(x1 - y1 * slope)}% 0, 100% 0, 100% 100%, ${clip(x2 + (1 - y2) * slope)}% 100%)`;

    // The front of the sheet is no longer visible once it passes the spine.
    if (Math.min(x1, x2) <= 0.01) {
      turning.style.opacity = '0';
      return;
    }
    const ratio = x1 / x2;
    const depth = 1 / (1 - y1 + ratio * (y2 - 1));
    const skew = depth * (ratio - 1);
    // Feather the last few pixels instead of stretching ink around the fold.
    turning.style.opacity = String(Math.min(1, Math.min(x1, x2) * 8));
    turning.style.transform = `matrix3d(
      ${x1 * depth}, ${y1 * depth * height / width}, 0, ${(depth - 1) / width},
      0, ${1 + skew}, 0, ${skew / height},
      0, 0, 1, 0, 0, 0, 0, 1)`;
  }

  function update(cabin, camera) {
    if (!moving) return;
    const frame = cabin.projectJournal(camera);
    const { open, origin, across, down } = frame;
    if (open <= 0.5 || origin.w <= 0) {
      page.style.opacity = '0';
      if (!active) {
        page.hidden = true;
        moving = false;
      }
      return;
    }
    // Convert camera clip space to CSS pixels as the book lifts off the desk.
    // At rest, return to unscaled, natively scrollable text and stop updating.
    const sx = viewportWidth / (2 * origin.w);
    const sy = viewportHeight / (2 * origin.w);
    const x = (origin.x + origin.w) * sx;
    const y = (origin.w - origin.y) * sy;
    const settled = active && open === 1 && Math.abs(x - left) < 0.5 && Math.abs(y - top) < 0.5;
    page.style.transform = settled ? `translate(${left}px, ${top}px)` : `matrix3d(
      ${(across.x + across.w) * sx / width}, ${(across.w - across.y) * sy / width}, 0, ${across.w / origin.w / width},
      ${(down.x + down.w) * sx / height}, ${(down.w - down.y) * sy / height}, 0, ${down.w / origin.w / height},
      0, 0, 1, 0, ${x}, ${y}, 0, 1)`;
    page.style.opacity = String(Math.min(1, (open - 0.5) * 3));
    if (previous && frame.direction) curl(frame);
    else finishTurn();
    page.classList.toggle('is-readable', active && !previous && open > 0.99);
    if (settled && !previous) moving = false;
  }

  page.querySelector('#project-prev').addEventListener('click', () => turn(-1));
  page.querySelector('#project-next').addEventListener('click', () => turn(1));

  // Let Safari handle vertical scrolling, pinches and gestures at the edges.
  let start;
  page.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    start = event.touches.length === 1 && touch.clientX > 24 && touch.clientX < innerWidth - 24
      ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: true });
  page.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  page.addEventListener('touchend', event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.7)) turn(dx < 0 ? 1 : -1);
  }, { passive: true });

  return {
    fit,
    update,
    turnTo,
    get turning() { return Boolean(previous); },
    show(open, index) {
      if (active === open) return;
      active = open;
      moving = true;
      page.inert = !open;
      finishTurn();
      if (open) {
        page.hidden = false;
        page.style.opacity = '0';
        write(index);
      } else {
        page.classList.remove('is-readable');
      }
    },
  };
}
