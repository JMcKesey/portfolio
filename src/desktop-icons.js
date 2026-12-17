import { drawPlane } from './air-mail.js';

// Use the same 44 × 34 pixel grid as Air Mail. The screen enlarges these
// sprites with nearest-neighbor sampling, including the leather and gilt trim.
const outline = '#101932';
const gold = '#ffcb60';
const cream = '#fff5cf';

function sprite(paint) {
  let image;
  return (c, x, y, scale) => {
    if (!image) {
      image = document.createElement('canvas');
      image.width = 44;
      image.height = 34;
      const p = image.getContext('2d');
      paint((color, x, y, w, h = 1) => {
        p.fillStyle = color;
        p.fillRect(x, y, w, h);
      });
    }
    c.drawImage(image, x - 22 * scale, y - 17 * scale, 44 * scale, 34 * scale);
  };
}

const books = sprite((box) => {
  function volume(x, y, w, cover, light) {
    box(outline, x + 2, y, w - 2, 11);
    box(outline, x, y + 2, w - 2, 7);
    box(cover, x + 2, y + 2, w - 3, 7);
    box(light, x + 3, y + 2, w - 5, 2);
    box('#452337', x + 12, y + 3, w - 14, 5);
    box(cream, x + 13, y + 4, w - 15, 3);
    box('#cf9874', x + 13, y + 6, w - 19);
    for (const i of [4, 9]) box(gold, x + i, y + 2, 2, 6);
  }
  volume(3, 22, 37, '#3c6096', '#80c5ff');
  volume(6, 12, 36, '#167577', '#62e4c4');
  volume(4, 2, 34, '#b32e42', '#ff8169');
  box('#ac253a', 25, 7, 5, 8);
  box('#ff4c3d', 26, 7, 3, 6);
});

const briefcase = sprite((box) => {
  box(outline, 14, 1, 16, 3);
  for (const x of [12, 27]) {
    box(outline, x, 3, 5, 7);
    box('#c07945', x + 2, 3, 2, 6);
  }
  box('#ffcf84', 15, 3, 14, 2);
  box(outline, 4, 8, 36, 25);
  box(outline, 2, 10, 40, 21);
  box('#703044', 4, 10, 36, 21);
  box('#a34a2a', 5, 12, 33, 17);
  box(outline, 4, 17, 36, 5);
  box('#d8743b', 4, 10, 36, 9);
  box('#ffba6d', 5, 10, 34, 2);
  box('#ff9c5b', 4, 12, 2, 6);
  for (const x of [9, 30]) {
    box('#552438', x, 10, 5, 20);
    box('#913a25', x + 1, 10, 2, 18);
    box(outline, x - 1, 17, 7, 8);
    box(gold, x, 18, 5, 5);
    box(cream, x, 18, 5, 2);
    box('#924126', x + 2, 21, 2);
  }
  box('#662433', 18, 13, 8, 4);
  box(gold, 19, 14, 6, 2);
});

const folder = sprite((box) => {
  box(outline, 2, 4, 16, 26);
  box(outline, 1, 6, 37, 23);
  box('#df7434', 3, 6, 13, 18);
  box('#ffbd56', 3, 9, 33, 19);
  box(outline, 8, 2, 28, 21);
  box('#bad8f3', 10, 4, 24, 16);
  box('#fffefa', 10, 4, 22, 13);
  box('#538bcc', 13, 6, 12, 2);
  box('#a1bbd4', 13, 10, 18, 2);
  // Sloping front of the folder, with a blue tab and a paper label.
  for (let j = 0; j < 20; j++) {
    const x = 6 - Math.floor(j / 5);
    box(outline, x, j + 13, 37);
    if (j >= 2 && j < 18) box(j < 4 ? '#fff3a6' : j >= 15 ? '#e68732' : '#ffc34f', x + 2, j + 13, 33);
  }
  box('#2d70b2', 28, 13, 9, 3);
  box('#b65a2a', 12, 19, 18, 8);
  box(cream, 13, 20, 16, 6);
  box('#906546', 15, 22, 11, 2);
});

export const shortcuts = [
  { key: 'air-mail', label: 'Air Mail', draw: drawPlane },
  { key: 'bookshelf', label: 'Bookshelf', draw: books },
  { key: 'work', label: 'Work', draw: briefcase },
  { key: 'projects', label: 'Projects', draw: folder },
];
