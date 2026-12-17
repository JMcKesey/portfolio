import * as T from 'three';
import { inkLine } from './handwriting.js';
import { touchDevice } from './device.js';
import { canvasMap } from './workstation-display.js';

// The baselines leave room for wrapping and the descenders on the line above.
const tasks = [
  { text: 'fix memory leak', y: 274, done: true },
  { text: 'make cassette button\npop up', y: 399, done: true },
  { text: 'fix umbrella grip', y: 615, done: true },
  { text: 'learn to cook', y: 743 },
  { text: 'stop redesigning\nthis website', y: 864 },
];

function drawList(canvas) {
  const c = canvas.getContext('2d');
  c.save();
  c.scale(canvas.width / 1000, canvas.height / 1000);
  const paper = c.createLinearGradient(0, 0, 70, 1000);
  for (const [t, color] of [
    [0, '#efcf6b'],
    [0.14, '#ffe88a'],
    [0.52, '#ffeb97'],
    [0.92, '#ffe58a'],
    [1, '#ffefa5'],
  ])
    paper.addColorStop(t, color);
  c.fillStyle = paper;
  c.fillRect(0, 0, 1000, 1000);
  // Warm paper fibres and a slight crease where the corner lifts.
  c.fillStyle = '#7b491511';
  if (canvas.width > 256) {
    for (let i = 0; i < 4900; i++) c.fillRect(Math.random() * 1000, Math.random() * 1000, 1.8, 1.2);
  }
  const curl = c.createLinearGradient(905, 905, 1000, 1000);
  curl.addColorStop(0, '#deb84900');
  curl.addColorStop(0.56, '#b1732030');
  curl.addColorStop(1, '#fff6c59f');
  c.fillStyle = curl;
  c.fillRect(800, 800, 200, 200);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#1c2230';
  inkLine(c, 'To do', 103, 140, 4.55);
  c.lineWidth = 5;
  c.stroke(new Path2D('M80 174 Q203 157 404 163 Q248 164 121 181'));

  // A doodle of the folded postcard, trailing a loop of ballpoint ink.
  c.strokeStyle = '#29476e';
  c.lineWidth = 4.4;
  c.setLineDash([12, 13]);
  c.stroke(new Path2D('M518 118 C628 30 703 177 643 165 C586 153 645 73 759 134'));
  c.setLineDash([]);
  c.stroke(new Path2D('M740 97 L936 48 L827 191 L805 139 L932 50 L782 118 Z M782 118 L779 169 L806 139'));
  c.stroke(new Path2D('M780 168 L802 122 L816 118 M787 160 L798 128'));
  for (const [i, task] of tasks.entries()) {
    c.save();
    c.translate(86 + 6 * Math.cos(i * 2), task.y);
    c.rotate([-0.021, 0.012, -0.014, -0.026, 0.008][i]);
    c.strokeStyle = '#20212a';
    c.lineWidth = 4.7;
    c.stroke(new Path2D('M-1 -45 Q17 -49 46 -47 L49 3 L0 5 L-2 -48'));
    if (task.done) {
      c.lineWidth = 8;
      c.strokeStyle = '#20446d';
      c.stroke(new Path2D('M6 -29 Q15 -22 22 -7 Q45 -51 70 -67'));
    }
    for (const [j, line] of task.text.split('\n').entries()) {
      c.strokeStyle = '#1c2028';
      const width = inkLine(c, line, 96, 0, 3.02);
      if (task.done) {
        c.strokeStyle = '#233957ed';
        c.lineWidth = 4.3;
        c.beginPath();
        c.moveTo(77, -13 - i * 3);
        c.quadraticCurveTo(90 + width * 0.52, -32 + 20 * j + i * 10, 110 + width, -24);
        c.stroke();
      }
      c.translate(2, 86);
    }
    c.restore();
  }
  c.restore();
}

const width = 0.185;

export function buildTodo(parent, register) {
  const place = new T.Group();
  place.position.set(0.287, 0.001, 0.14);
  place.rotation.y = -0.14;
  parent.add(place);
  const map = canvasMap(256, 256);
  drawList(map.image);
  map.anisotropy = 4;
  const geometry = new T.PlaneGeometry(width, width, 10, 10);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const edge = 1 - uv.getY(i);
    const curl = Math.max(0, uv.getX(i) + edge - 1.53);
    position.setZ(i, 0.006 * edge ** 3 + 0.045 * curl ** 2);
  }
  geometry.computeVertexNormals();
  const paper = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      map,
      roughness: 0.96,
      emissiveMap: map,
      emissive: 0x414141,
      side: T.DoubleSide,
    }),
  );
  paper.rotation.x = -Math.PI / 2;
  place.add(paper);
  const shadow = canvasMap(96, 96);
  const c = shadow.image.getContext('2d');
  c.shadowColor = '#000';
  c.shadowBlur = 5;
  c.fillRect(10, 11, 76, 75);
  const shade = new T.Mesh(
    new T.PlaneGeometry(0.235, 0.235),
    new T.MeshBasicMaterial({
      map: shadow,
      color: 0x130a04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  shade.position.set(0.002, -0.0006, 0.002);
  shade.rotation.x = -Math.PI / 2;
  place.add(shade);
  if (touchDevice) {
    // Seen edge-on from the phone camera, the sheet is only ~20px tall.
    const hit = new T.Mesh(new T.BoxGeometry(width, width + 0.045, 0.04), paper.material);
    hit.visible = false;
    paper.add(hit);
  }
  register('todo', paper, 'TO-DO LIST · PICK UP', 'todo');
  document.querySelector('#read-todo').disabled = false;
  const dialog = document.querySelector('#todo-view');
  dialog.setAttribute(
    'aria-description',
    tasks.map((task) => (task.done ? 'Done. ' : 'To do. ') + task.text.replace('\n', ' ') + '.').join(' '),
  );
  return (camera, audio, reduced) => readTodo({ dialog, place, paper }, camera, audio, reduced);
}

// Use a full-resolution paper canvas only while reading. Project the resting
// sheet into CSS pixels so pickup and return follow the current desk pan.
function readTodo({ dialog, place, paper }, camera, audio, reduced) {
  if (dialog.open) return;
  const button = dialog.querySelector('button');
  const sheet = dialog.querySelector('canvas');
  sheet.width = sheet.height = 1000;
  drawList(sheet);
  dialog.showModal();
  dialog.focus({ preventScroll: true });
  place.visible = false;
  audio.playPaperTwist(1, 0.38);

  function atRest() {
    const xy = (x, y) => new T.Vector3(x, y, 0).applyMatrix4(paper.matrixWorld).project(camera);
    const mid = xy(0, 0);
    const across = xy(width / 2, 0).sub(xy(-width / 2, 0));
    const down = xy(0, -width / 2).sub(xy(0, width / 2));
    const size = button.offsetWidth;
    const w = innerWidth / 2,
      h = innerHeight / 2;
    return (
      'matrix(' +
      [
        (across.x * w) / size,
        (-across.y * h) / size,
        (down.x * w) / size,
        (-down.y * h) / size,
        mid.x * w,
        -mid.y * h,
      ].join(',') +
      ')'
    );
  }

  const lift = button.animate([{ transform: atRest() }, { transform: 'rotate(-2deg)' }], {
    duration: reduced.matches ? 0 : 420,
    easing: 'cubic-bezier(.2,.76,.29,1)',
  });
  dialog.onclose = () => {
    place.visible = true;
    sheet.width = 0;
    dialog.classList.remove('reading');
    for (const animation of button.getAnimations()) animation.cancel();
  };
  dialog.classList.add('reading');
  function putDown() {
    if (!dialog.classList.contains('reading')) return;
    dialog.classList.remove('reading');
    audio.playPaperTwist(-1, 0.3);
    const from = getComputedStyle(button).transform;
    lift.cancel();
    button.animate([{ transform: from }, { transform: atRest() }], {
      duration: reduced.matches ? 0 : 320,
      easing: 'ease-in-out',
      fill: 'forwards',
    }).onfinish = () => {
      place.visible = true;
      dialog.close();
    };
  }
  // Touch browsers synthesize a click on the newly opened sheet after the
  // desk pointerup. Only dismiss on a fresh tap or keyboard activation.
  let pressed = false;
  dialog.onpointerdown = () => {
    pressed = true;
  };
  dialog.onpointercancel = () => {
    pressed = false;
  };
  dialog.onclick = (event) => {
    if (pressed || event.detail === 0) putDown();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    putDown();
  };
  dialog.onkeydown = (event) => event.stopPropagation();
}
