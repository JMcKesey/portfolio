// Use the same transparent prints on the turning WebGL sheets and the phone
// reader. Setting src here keeps the art off the initial cabin request path.
export function journalInsert(project) {
  const image = new Image(960, 580);
  image.alt = project.artwork;
  image.draggable = false;
  image.className = 'journal-insert';
  image.src = new URL(`./journal-art/journal-${project.id}.webp`, import.meta.url).href;
  return image;
}
