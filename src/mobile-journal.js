// Keep the writing at native screen resolution, even when the WebGL render
// scale drops. Only the ink and touch targets are HTML. The paper is 3D.
export function createMobileJournal(projects, turn) {
  const page = document.querySelector('#project-page');
  const writing = page.querySelector('.project-writing');
  const link = page.querySelector('#project-link');
  const header = document.querySelector('.hud-top');

  // Long entries can scroll on shorter phones. Recheck after rotation and
  // font loading as well as when the user reaches the bottom of the page.
  function updateScrollCue() {
    const remaining = writing.scrollHeight - writing.clientHeight - writing.scrollTop;
    writing.classList.toggle('scrolled', writing.scrollTop > 2);
    writing.classList.toggle('has-more', remaining > 2);
  }
  const observer = new ResizeObserver(updateScrollCue);
  observer.observe(writing);
  observer.observe(page.querySelector('.project-lines'));
  writing.addEventListener('scroll', updateScrollCue, { passive: true });

  function write(index) {
    page.classList.remove('is-readable');
    const project = projects[index];
    page.querySelector('#project-title').textContent = project.displayTitle;
    link.href = project.url;
    link.textContent = project.linkKind === 'YouTube Demo' ? 'Watch demo ↗' : 'View on GitHub ↗';
    link.setAttribute('aria-label', project.linkLabel);
    page.querySelector('#project-notes').textContent =
      [project.journalPages.left, project.journalPages.right].filter(Boolean).join('\n\n');
    page.querySelector('.project-stack span').textContent = project.stack.join(' · ');
    page.querySelector('#project-number').textContent = (index + 1) + ' / ' + projects.length;
    writing.scrollTop = 0;
  }

  function fit(cabin, fov) {
    if (page.hidden) return;
    const top = header.offsetHeight + 14;
    const bottom = innerHeight <= 480 ? 18 : 36;
    const width = Math.min(innerWidth * 0.91, 660);
    const height = Math.max(1, Math.min(innerHeight - top - bottom, width * 1.86, 960));
    const offset = (top - bottom) / 2;
    page.style.width = width + 'px';
    page.style.height = height + 'px';
    page.style.top = (innerHeight - height) / 2 + offset + 'px';
    cabin.fitJournalPage(width, height, offset, fov);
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
    write,
    show(open, index) {
      page.hidden = !open;
      if (open) write(index);
    },
    setReadable(visible) {
      page.classList.toggle('is-readable', visible);
    },
  };
}
