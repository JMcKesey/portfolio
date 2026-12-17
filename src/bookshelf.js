import { touchDevice } from './device.js';
import * as THREE from 'three';
import atlasUrl from '../generated/preview/covers.webp';
import { covers } from '../generated/scene-layout.json';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Jonathan's Personal Bookshelf Catalog (Real Official Covers + Realistic 3D Bookbinding)
 * Placed strictly using exact measured shelf topY surfaces from wooden_bookshelf_worn_1k.bin:
 *   Shelf 5 (Top):    topY = 1.663, clearH ≈ 0.36m  -> CS & Quant Textbooks + Poly Haven leather volumes
 *   Shelf 4 (Eye):    topY = 1.277, clearH ≈ 0.35m  -> Manga Collection + Poly Haven leather volumes
 *   Shelf 3 (Lower):  topY = 0.960, clearH ≈ 0.28m  -> Poly Haven photogrammetry hardcovers + horizontal stack
 *   Shelf 2 (Bottom): topY = 0.672, clearH ≈ 0.25m  -> Poly Haven photogrammetry hardcovers + horizontal stack
 */
export const CURATED_BOOKS = [
  // ---- SHELF 5 (TOP): CS & QUANT TEXTBOOKS ----
  {
    id: 'ddia',
    shelf: 5,
    coverUrl: '/assets/books/ddia.jpg',
    title: 'Designing Data-Intensive Applications',
    shortTitle: 'DDIA',
    author: 'Martin Kleppmann',
    publisher: "O'REILLY",
    category: 'CS & Distributed Systems',
    blurb: 'The big ideas behind reliable, scalable, and maintainable data systems — replication, partitioning, consensus, and stream processing.',
    height: 0.268,
    depth: 0.204,
    thickness: 0.044,
    coverBg: '#f4f0eb',
    accent: '#c8102e',
    spineBg: '#c8102e',
    spineText: '#ffffff',
    finish: 'matte',
  },
  {
    id: 'clrs',
    shelf: 5,
    coverUrl: '/assets/books/clrs.jpg',
    title: 'Introduction to Algorithms (4th Ed.)',
    shortTitle: 'CLRS (4th Ed.)',
    author: 'Cormen · Leiserson · Rivest · Stein',
    publisher: 'MIT PRESS',
    category: 'CS & Algorithms',
    blurb: 'The definitive algorithms bible — graph theory, dynamic programming, amortized analysis, and NP-completeness.',
    height: 0.262,
    depth: 0.23,
    thickness: 0.056,
    coverBg: '#e8e2d6',
    accent: '#0d5a94',
    spineBg: '#f2ece0',
    spineText: '#144775',
    finish: 'matte',
  },
  {
    id: 'ostep',
    shelf: 5,
    coverUrl: '/assets/books/ostep.jpg',
    title: 'Operating Systems: Three Easy Pieces',
    shortTitle: 'OSTEP',
    author: 'Remzi & Andrea Arpaci-Dusseau',
    publisher: 'ARPACI-DUSSEAU',
    category: 'CS & Systems',
    blurb: 'Virtualization, concurrency, and persistence explained from first principles — processes, locks, paging, and filesystems.',
    height: 0.268,
    depth: 0.178,
    thickness: 0.044,
    coverBg: '#121316',
    accent: '#c9d4e3',
    spineBg: '#111215',
    spineText: '#f0f3f7',
    finish: 'satin',
  },
  {
    id: 'csapp',
    shelf: 5,
    coverUrl: '/assets/books/csapp.jpg',
    title: "Computer Systems: A Programmer's Perspective",
    shortTitle: 'CS:APP',
    author: 'Randal E. Bryant · David R. O’Hallaron',
    publisher: 'PEARSON',
    category: 'CS & Architecture',
    blurb: 'How hardware, compilers, assembly, memory hierarchies, and linking come together under the hood.',
    height: 0.272,
    depth: 0.204,
    thickness: 0.05,
    coverBg: '#1c1d22',
    accent: '#6a82c4',
    spineBg: '#232836',
    spineText: '#f2f4f8',
    finish: 'matte',
  },
  {
    id: 'crafting-interpreters',
    shelf: 5,
    coverUrl: '/assets/books/crafting-interpreters.jpg',
    title: 'Crafting Interpreters',
    shortTitle: 'Crafting Interpreters',
    author: 'Robert Nystrom',
    publisher: 'GENEOVER',
    category: 'Programming Languages',
    blurb: 'Building a complete programming language from scratch — tree-walk interpreters, bytecode VMs, and garbage collectors.',
    height: 0.26,
    depth: 0.208,
    thickness: 0.04,
    coverBg: '#ece5d3',
    accent: '#186a94',
    spineBg: '#e4dac4',
    spineText: '#145a7d',
    finish: 'matte',
  },
  {
    id: 'hull',
    shelf: 5,
    coverUrl: '/assets/books/hull.jpg',
    title: 'Options, Futures, and Other Derivatives',
    shortTitle: 'Hull · Derivatives',
    author: 'John C. Hull',
    publisher: 'PEARSON',
    category: 'Quantitative Finance',
    blurb: 'The standard reference on Black-Scholes pricing, Greeks, stochastic volatility, and interest rate derivatives.',
    height: 0.27,
    depth: 0.216,
    thickness: 0.048,
    coverBg: '#f2eee8',
    accent: '#4a303a',
    spineBg: '#3c252f',
    spineText: '#f6ede2',
    finish: 'matte',
  },

  // ---- SHELF 4 (EYE LEVEL): MANGA COLLECTION ----
  {
    id: 'hikaru-1',
    shelf: 4,
    coverUrl: '/assets/books/hikaru-1.jpg',
    title: 'Hikaru no Go · Vol. 1',
    shortTitle: 'Hikaru no Go 1',
    author: 'Yumi Hotta · Takeshi Obata',
    publisher: 'SHONEN JUMP',
    category: 'Manga · Sports & Strategy',
    blurb: 'Hikaru’s search for the Divine Move begins when he discovers an antique Go board inhabited by the spirit of Heian-era master Fujiwara-no-Sai.',
    height: 0.218,
    depth: 0.146,
    thickness: 0.022,
    coverBg: '#141416',
    accent: '#d92626',
    spineBg: '#f6f3ee',
    spineText: '#171717',
    vol: '1',
    finish: 'gloss',
  },
  {
    id: 'hikaru-2',
    shelf: 4,
    coverUrl: '/assets/books/hikaru-2.jpg',
    title: 'Hikaru no Go · Vol. 2',
    shortTitle: 'Hikaru no Go 2',
    author: 'Yumi Hotta · Takeshi Obata',
    publisher: 'SHONEN JUMP',
    category: 'Manga · Sports & Strategy',
    blurb: 'Hikaru’s rivalry with Akira Toya deepens as he enters school tournaments and develops his own style of playing Go.',
    height: 0.218,
    depth: 0.141,
    thickness: 0.022,
    coverBg: '#e8e6e2',
    accent: '#c41e22',
    spineBg: '#f6f3ee',
    spineText: '#171717',
    vol: '2',
    finish: 'gloss',
  },
  {
    id: 'kh-1',
    shelf: 4,
    coverUrl: '/assets/books/kh-1.jpg',
    title: 'Kingdom Hearts Final Mix · Vol. 1',
    shortTitle: 'Kingdom Hearts 1',
    author: 'Shiro Amano · Tetsuya Nomura',
    publisher: 'YEN PRESS',
    category: 'Manga · Action Fantasy',
    blurb: 'Sora awakens on Destiny Islands and wields the Keyblade alongside Donald and Goofy across worlds threatened by the Heartless.',
    height: 0.218,
    depth: 0.14,
    thickness: 0.024,
    coverBg: '#183770',
    accent: '#e2c264',
    spineBg: '#152e60',
    spineText: '#f4e0a0',
    vol: '1',
    finish: 'gloss',
  },
  {
    id: 'kh-2',
    shelf: 4,
    coverUrl: '/assets/books/kh-2.jpg',
    title: 'Kingdom Hearts II · Vol. 1',
    shortTitle: 'Kingdom Hearts II',
    author: 'Shiro Amano · Tetsuya Nomura',
    publisher: 'TOKYOPOP',
    category: 'Manga · Action Fantasy',
    blurb: 'Roxas’s seven summer days in Twilight Town unravel into the clash against Organization XIII and the Nobodies.',
    height: 0.218,
    depth: 0.146,
    thickness: 0.024,
    coverBg: '#1c5280',
    accent: '#dce6f4',
    spineBg: '#1a4269',
    spineText: '#eef4fc',
    vol: '1',
    finish: 'gloss',
  },
  {
    id: 'fate-ubw',
    shelf: 4,
    coverUrl: '/assets/books/fate-ubw.jpg',
    title: 'Fate/stay night · Vol. 1',
    shortTitle: 'Fate/stay night 1',
    author: 'Datto Nishiwaki · TYPE-MOON',
    publisher: 'KADOKAWA',
    category: 'Manga · Dark Fantasy',
    blurb: 'Shirou Emiya is pulled into the Fifth Holy Grail War after accidentally summoning Saber under a crescent winter moon.',
    height: 0.224,
    depth: 0.157,
    thickness: 0.025,
    coverBg: '#1d2d52',
    accent: '#c9232c',
    spineBg: '#172342',
    spineText: '#f3eee8',
    vol: '1',
    finish: 'gloss',
  },
  {
    id: 'hellsing-deluxe',
    shelf: 4,
    coverUrl: '/assets/books/hellsing-deluxe.jpg',
    title: 'Hellsing · Vol. 1',
    shortTitle: 'Hellsing Vol. 1',
    author: 'Kohta Hirano',
    publisher: 'YOUNG KING',
    category: 'Manga · Gothic Action',
    blurb: 'Alucard and the Hellsing Organization wage nocturnal war across London against supernatural threats and Millennium.',
    height: 0.232,
    depth: 0.163,
    thickness: 0.028,
    coverBg: '#991418',
    accent: '#d92323',
    spineBg: '#991418',
    spineText: '#f7f2ec',
    vol: '1',
    finish: 'gloss',
  },
];

/**
 * Generates a high-detail color-matched spine texture with realistic cloth/paper shading,
 * head/tail accent rules, crisp rotated title, and volume badge.
 */
function createSpineTexture(book, maxAniso) {
  const cv = document.createElement('canvas');
  cv.width = 160;
  cv.height = 768;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = book.spineBg;
  ctx.fillRect(0, 0, 160, 768);

  // Subtle vertical paper/cloth grain
  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % 160;
    const y = (i * 197) % 768;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 2, 12);
  }

  // Publisher top & bottom accent bands
  ctx.fillStyle = book.accent;
  ctx.fillRect(0, 26, 160, 24);
  ctx.fillRect(0, 706, 160, 26);

  // Crisp vertical spine title
  ctx.save();
  ctx.translate(80, 368);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = book.spineText;
  const fontSize = book.shortTitle.length > 16 ? 29 : 34;
  ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(book.shortTitle, 0, 0);
  ctx.restore();

  if (book.vol) {
    ctx.fillStyle = book.spineText;
    ctx.font = '800 34px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(book.vol, 80, 682);
  } else {
    ctx.fillStyle = book.spineText;
    ctx.globalAlpha = 0.72;
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(book.publisher.slice(0, 10), 80, 680);
    ctx.globalAlpha = 1;
  }

  // Cylindrical spine wrap shading + subtle french-groove hinge lines
  const sh = ctx.createLinearGradient(0, 0, 160, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.36)');
  sh.addColorStop(0.14, 'rgba(255,255,255,0.12)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  sh.addColorStop(0.86, 'rgba(0,0,0,0.08)');
  sh.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, 160, 768);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a realistic sculpted 3D book using the REAL official cover image + Poly Haven scanned
 * stacked-paper & cover-grain normal/roughness maps + curved cylindrical spine + cloth endbands!
 *  - Origin at bottom-center (y = 0 sits 100% flush on the wooden shelf plank)
 *  - Spine faces +Z (outward into the cabin)
 *  - Real front cover faces +X (rotates -PI/2 around Y when picked up to face camera straight-on!)
 */
function buildCuratedBookMesh(book, frontTex, maxAniso, sharedMats) {
  const g = new THREE.Group();
  const { height: H, depth: D, thickness: T } = book;

  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = maxAniso;

  const spineTex = createSpineTexture(book, maxAniso);

  const rough = book.finish === 'gloss' ? 0.34 : book.finish === 'satin' ? 0.48 : 0.64;
  const clearcoat = book.finish === 'gloss' ? 0.45 : book.finish === 'satin' ? 0.16 : 0.04;

  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex,
    normalMap: sharedMats.coverNormalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: rough,
    metalness: 0.02,
    clearcoat,
    clearcoatRoughness: 0.32,
  });

  const spineMat = new THREE.MeshPhysicalMaterial({
    map: spineTex,
    normalMap: sharedMats.coverNormalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: rough + 0.06,
    metalness: 0.03,
    clearcoat: clearcoat * 0.6,
  });

  const backBoardMat = new THREE.MeshStandardMaterial({
    color: book.coverBg,
    normalMap: sharedMats.coverNormalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: Math.min(0.86, rough + 0.14),
    metalness: 0.02,
  });

  const boardEdgeMat = new THREE.MeshStandardMaterial({
    color: book.spineBg,
    roughness: 0.78,
  });

  const boardT = book.shelf === 5 ? 0.0034 : 0.0022;
  const overhangY = book.shelf === 5 ? 0.0045 : 0.0018;
  const overhangZ = book.shelf === 5 ? 0.004 : 0.0018;

  // 1. Recessed realistic stacked-paper page block (real Poly Haven scanned paper diffuse + normal + roughness!)
  const pageW = Math.max(0.006, T - boardT * 2.05);
  const pageH = H - overhangY * 2;
  const pageD = D - overhangZ - 0.005;
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(pageW, pageH, pageD),
    sharedMats.paperBlockMat
  );
  pages.position.set(0, H * 0.5, -overhangZ * 0.4);
  pages.castShadow = true;
  pages.receiveShadow = true;
  g.add(pages);

  // 2. Woven cloth headband & tailband tucked at top/bottom of spine edge
  const endbandMat = new THREE.MeshStandardMaterial({ color: book.accent, roughness: 0.85 });
  const bands = [overhangY + 0.002, H - overhangY - 0.002].map(y =>
    new THREE.CylinderGeometry(0.0022, 0.0022, pageW * 0.92, 8)
      .rotateZ(Math.PI / 2).translate(0, y, D * 0.5 - 0.0055));
  const endbands = new THREE.Mesh(mergeGeometries(bands), endbandMat);
  g.add(endbands);

  // The outer +X and -X faces each carry their own art. Draw all ten
  // remaining faces together, keeping their original winding and UVs.
  const boards = [1, -1].map(sign =>
    new THREE.BoxGeometry(boardT, H, D - 0.004)
      .translate(sign * (T - boardT) / 2, H / 2, -0.002));
  const binding = mergeGeometries(boards);
  const indices = binding.index.array;
  // BoxGeometry starts with +X then -X. Swap the first board's -X
  // with the second board's -X so the two artwork faces come first.
  const inside = indices.slice(6, 12);
  indices.copyWithin(6, 42, 48);
  indices.set(inside, 42);
  binding.addGroup(0, 6, 0);
  binding.addGroup(6, 6, 1);
  binding.addGroup(12, 60, 2);
  const board = new THREE.Mesh(binding, [frontMat, backBoardMat, boardEdgeMat]);
  board.castShadow = board.receiveShadow = true;
  g.add(board);

  // 5. Realistic Curved Cylindrical Spine Arc (+Z outward, smoothly wraps around both cover boards!)
  const spineArcGeo = new THREE.CylinderGeometry(
    T * 0.505,
    T * 0.505,
    H,
    14,
    1,
    true,
    -Math.PI * 0.5,
    Math.PI
  );
  // Flatten cylinder slightly along Z into an authentic gentle spine bulge
  spineArcGeo.scale(1.0, 1.0, 0.34);
  const spineMesh = new THREE.Mesh(spineArcGeo, spineMat);
  spineMesh.position.set(0, H * 0.5, D * 0.5 - 0.0045);
  spineMesh.castShadow = true;
  spineMesh.receiveShadow = true;
  g.add(spineMesh);

  // Solid spine backing cap so zero light leaks through top/bottom of the curved spine
  const spineCap = new THREE.Mesh(new RoundedBoxGeometry(T, H, 0.005, 1, 0.0015), boardEdgeMat);
  spineCap.position.set(0, H * 0.5, D * 0.5 - 0.0055);
  g.add(spineCap);

  return { mesh: g, pages, board, bands: endbands, spine: spineMesh, cap: spineCap };
}

// The books only move in the library view. Use the same geometry in the
// overview, grouped by finish instead of drawing seven surfaces per title.
// A second UV set keeps the paper and leather normal maps at their own scale.
function batchShelf(books, coversAtlas, maxAniso) {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 64 * books.size;
  canvas.height = 308;
  const ctx = canvas.getContext('2d');
  const spines = new THREE.CanvasTexture(canvas);
  for (const atlas of [spines, coversAtlas]) {
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = maxAniso;
    atlas.channel = 1;
  }

  const batches = new Map();
  function append(key, mesh, material, range, atlas, column) {
    const id = key + '/' + material.roughness;
    if (!batches.has(id)) {
      const shared = material.clone();
      if (atlas) shared.map = atlas;
      if (!shared.map) {
        shared.color.set(0xffffff);
        shared.vertexColors = true;
      }
      batches.set(id, { shared, parts: [], mesh });
    }
    const part = mesh.geometry.clone();
    if (range) part.setIndex(new THREE.BufferAttribute(part.index.array.slice(range.start, range.start + range.count), 1));
    mesh.updateMatrix();
    part.applyMatrix4(mesh.matrix).applyMatrix4(mesh.parent.matrix);
    if (atlas) {
      const uv = part.attributes.uv.clone();
      const count = atlas === spines ? books.size : covers.length;
      for (let i = 0; i < uv.count; ++i) uv.setX(i, (column + uv.getX(i)) / count);
      part.setAttribute('uv1', uv);
    }
    if (!material.map) {
      const colors = new Float32Array(part.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) material.color.toArray(colors, i);
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    batches.get(id).parts.push(part);
  }

  let column = 0;
  for (const { mesh, pages, bands, board, spine, cap, frontTex } of books.values()) {
    // These matrices must be local to the shelf, independent of its room pose.
    mesh.updateMatrix();
    const [front, back, edge] = board.material;
    const [a, b, c] = board.geometry.groups;
    ctx.drawImage(spine.material.map.image, column * 64, 0, 64, canvas.height);
    append('spine', spine, spine.material, null, spines, column++);
    append('front', board, front, a, coversAtlas, Math.round(frontTex.offset.x * covers.length));
    append('back', board, back, b);
    append('edge', board, edge, c);
    append('pages', pages, pages.material);
    append('bands', bands, bands.material);
    append('cap', cap, cap.material);
    mesh.visible = false;
  }

  for (const { shared, parts, mesh } of batches.values()) {
    const batch = new THREE.Mesh(mergeGeometries(parts), shared);
    batch.castShadow = mesh.castShadow;
    batch.receiveShadow = mesh.receiveShadow;
    // The individual book meshes remain the raycast targets in both views.
    batch.raycast = () => {};
    group.add(batch);
  }
  return group;
}

/**
 * Extracts all 20 individual photogrammetry leather-bound hardcover books from Poly Haven's
 * `book_encyclopedia_set_01` and normalizes each book's local origin to (centerX=0, minY=0, maxZ=0)
 * so every single non-curated book on the shelf is a genuine high-poly scanned asset!
 */
function buildPolyHavenBookFactory(encyclopediaModel) {
  if (!encyclopediaModel) return null;

  const rawBooks = [];
  encyclopediaModel.updateMatrixWorld(true);
  // Each direct child of the GLTF scene is an individual book (book01..book20)
  for (const child of encyclopediaModel.children) {
    if (!child) continue;
    const clone = child.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    if (size.y < 0.05 || size.x < 0.005) continue;

    // Normalize into clean wrapper: x centered, y flush at 0, spine (+Z) flush at z = 0
    const norm = new THREE.Group();
    clone.position.set(-center.x, -box.min.y, -box.max.z);
    norm.add(clone);
    rawBooks.push({ template: norm, size });
  }

  if (!rawBooks.length) return null;

  // Create 5 authentic vintage bookbinding PBR material tints preserving Poly Haven's scanned leather & gold tooling!
  const tintPalette = [
    new THREE.Color('#ffffff'), // Original warm antique saddle leather + gold leaf
    new THREE.Color('#86a690'), // Aged hunter green leather
    new THREE.Color('#bd7870'), // Deep oxblood burgundy
    new THREE.Color('#7c90ad'), // Midnight navy cloth
    new THREE.Color('#d4b690'), // Warm tobacco parchment
  ];

  // Collect shared base cover materials from the first template so we clone cleanly once per palette tint
  const variantMatCache = new Map();
  function getTintedMaterial(origMat, tintIdx) {
    if (!origMat || tintIdx === 0) return origMat;
    // Only tint cover materials — leave paper page-block materials pure natural cream!
    const name = (origMat.name || '').toLowerCase();
    if (name.includes('paper') || name.includes('page')) return origMat;
    const key = `${origMat.uuid}_${tintIdx}`;
    if (!variantMatCache.has(key)) {
      const m = origMat.clone();
      m.color.copy(origMat.color).multiply(tintPalette[tintIdx]);
      variantMatCache.set(key, m);
    }
    return variantMatCache.get(key);
  }

  return {
    count: rawBooks.length,
    getSize: (idx) => rawBooks[idx % rawBooks.length].size,
    createInstance(idx, { tintIdx = 0, scaleX = 1, scaleY = 1, scaleZ = 1 } = {}) {
      const entry = rawBooks[idx % rawBooks.length];
      const inst = entry.template.clone(true);
      inst.scale.set(scaleX, scaleY, scaleZ);
      inst.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (Array.isArray(o.material)) {
            o.material = o.material.map((m) => getTintedMaterial(m, tintIdx));
          } else {
            o.material = getTintedMaterial(o.material, tintIdx);
          }
        }
      });
      return {
        mesh: inst,
        w: entry.size.x * scaleX,
        h: entry.size.y * scaleY,
        d: entry.size.z * scaleZ,
      };
    },
  };
}

/**
 * Populates Poly Haven's `wooden_bookshelf_worn` cleanly using exact measured shelf topY planks,
 * combining our 12 bespoke interactive real-cover books with genuine Poly Haven photogrammetry
 * leather-bound hardcovers everywhere else — ZERO phasing and ZERO boxy filler primitives!
 */
export function populateCuratedBookshelf({
  shelfModel,
  encyclopediaModel,
  texLoader,
  detail,
  maxAnisotropy,
  tagInteractive,
  interactiveTargets,
}) {
  // Exact measured upward-facing plank surfaces from wooden_bookshelf_worn_1k.bin (in shelfModel local space!)
  const SHELF_Y = {
    5: 1.663, // Top shelf (CS & Quant Textbooks)
    4: 1.277, // Eye-level shelf (Manga Collection)
    3: 0.960, // Lower-middle shelf (Poly Haven leather hardcovers + horizontal stack)
    2: 0.672, // Lower shelf (Poly Haven leather hardcovers + horizontal stack)
  };
  const SHELF_FRONT_Z = 0.246; // Safely inside front plank edge (+0.2719)

  // Share the scanned textures embedded in the GLB. Flip the UV transform
  // rather than requesting four more images for the handcrafted books.
  const scanned = new Map();
  encyclopediaModel?.traverse(o => {
    if (o.material) scanned.set(o.material.name, o.material);
  });
  const paper = scanned.get('book_encyclopedia_set_01_paper');
  const cover = scanned.get('book_encyclopedia_set_01_cover');
  function bindingMap(source, repeat = 1) {
    if (!source) return null;
    const texture = source.clone();
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, -repeat);
    texture.offset.y = 1;
    texture.anisotropy = maxAnisotropy;
    return texture;
  }

  const sharedMats = {
    coverNormalMap: bindingMap(cover?.normalMap, 1.5),
    paperBlockMat: new THREE.MeshStandardMaterial({
      map: bindingMap(paper?.map),
      normalMap: bindingMap(paper?.normalMap),
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: bindingMap(paper?.roughnessMap),
      roughness: 0.94,
      metalness: 0.0,
    }),
  };

  const phFactory = buildPolyHavenBookFactory(encyclopediaModel);
  const booksRoot = new THREE.Group();
  shelfModel.add(booksRoot);

  const interactiveBooks = new Map();
  const stationary = new THREE.Group();
  const atlas = texLoader.load(atlasUrl, () => {
    for (const { frontTex } of interactiveBooks.values()) {
      if (frontTex.source === atlas.source) frontTex.needsUpdate = true;
    }
  });
  // Helper to place a horizontal stack of genuine Poly Haven scanned leather books cleanly on any shelf!
  function placePolyHavenStack(shelfY, centerX, count, seed) {
    if (!phFactory) return;
    let stackY = shelfY;
    for (let s = 0; s < count; s++) {
      const idx = (seed + s * 5) % phFactory.count;
      const sc = 0.96 - s * 0.04;
      const inst = phFactory.createInstance(idx, {
        tintIdx: (seed + s) % 5,
        scaleX: 1.05,
        scaleY: sc,
        scaleZ: sc,
      });
      // Lay book flat on its cover (rotate Z = +90°) with curved gold-tooled spine facing +Z outward!
      const wrap = new THREE.Group();
      inst.mesh.rotation.z = Math.PI / 2;
      // Rotate around X? No — with rotation.z = +PI/2, old +Y (height) maps to -X, old +X (thickness) maps to +Y!
      // So center horizontally by shifting +h/2 along X, and ground bottom flush at y = +w/2!
      inst.mesh.position.set(inst.h * 0.5, inst.w * 0.5, 0);
      wrap.add(inst.mesh);
      wrap.position.set(centerX + (s - 0.5) * 0.01, stackY, SHELF_FRONT_Z - 0.022 - s * 0.004);
      wrap.rotation.y = (s % 2 === 0 ? 0.06 : -0.07);
      stationary.add(wrap);
      stackY += inst.w;
    }
  }

  // ---- TOP & EYE-LEVEL SHELVES (5 & 4): 12 CURATED REAL-COVER BOOKS + POLY HAVEN LEATHER VOLUMES ----
  for (const shelfNum of [5, 4]) {
    const rowBooks = CURATED_BOOKS.filter((b) => b.shelf === shelfNum);
    const gap = 0.011;
    let cursorX = -0.51;

    for (let i = 0; i < rowBooks.length; i++) {
      const spec = rowBooks[i];
      const frontTex = new THREE.Texture();
      frontTex.source = atlas.source;
      const tile = covers.indexOf(spec.coverUrl.split('/').pop());
      frontTex.repeat.x = 1 / covers.length;
      frontTex.offset.x = tile / covers.length;
      detail(frontTex, touchDevice ? 'cover-' + spec.id : 'bookshelf', spec.coverUrl, { width: frontTex.repeat.x, left: frontTex.offset.x });
      const parts = buildCuratedBookMesh(spec, frontTex, maxAnisotropy, sharedMats);
      const { mesh } = parts;
      const bx = cursorX + spec.thickness * 0.5;
      const by = SHELF_Y[shelfNum];
      const bz = SHELF_FRONT_Z - spec.depth * 0.5 - ((i % 3) * 0.006);

      mesh.position.set(bx, by, bz);
      booksRoot.add(mesh);

      const entry = {
        spec,
        frontTex,
        ...parts,
        restPos: new THREE.Vector3(bx, by, bz),
        restQuat: new THREE.Quaternion(),
        hoverLerp: 0,
        inspectLerp: 0,
      };
      interactiveBooks.set(spec.id, entry);

      tagInteractive(mesh, {
        id: `book-${spec.id}`,
        label: `${spec.shortTitle.toUpperCase()} · PICK UP`,
        actionType: 'pick-book',
        bookId: spec.id,
      });
      interactiveTargets.push(mesh);

      cursorX += spec.thickness + gap;
    }

    // Fill the middle-right next to our curated books with REAL Poly Haven scanned leather volumes + leaning bookend
    if (phFactory) {
      let ax = cursorX + 0.035;
      const limitX = 0.22;
      let k = 0;
      while (ax < limitX && k < 10) {
        const idx = (shelfNum * 7 + k * 3) % phFactory.count;
        const scaleY = shelfNum === 5 ? 0.96 + (k % 3) * 0.06 : 0.88 + (k % 3) * 0.05;
        const scaleX = 1.05 + (k % 2) * 0.14;
        const inst = phFactory.createInstance(idx, {
          tintIdx: (k + shelfNum) % 5,
          scaleX,
          scaleY,
          scaleZ: 1.0 + (k % 2) * 0.08,
        });
        if (ax + inst.w > limitX + 0.02) break;

        const nextTooWide = ax + inst.w + 0.042 > limitX;
        const lean = nextTooWide ? -0.15 : 0;
        inst.mesh.position.set(
          ax + inst.w * 0.5 + (lean ? 0.026 : 0),
          SHELF_Y[shelfNum] + (lean ? inst.w * 0.5 * Math.sin(Math.abs(lean)) : 0),
          SHELF_FRONT_Z - 0.008 - (k % 3) * 0.006
        );
        inst.mesh.rotation.z = lean;
        stationary.add(inst.mesh);
        ax += inst.w + 0.004;
        k++;
      }

      // Authentic 2-book horizontal stack of real Poly Haven leather hardcovers on the right side
      placePolyHavenStack(SHELF_Y[shelfNum], 0.40, 2, shelfNum * 4 + 1);
    }
  }

  // ---- LOWER SHELVES (3 & 2): 100% GENUINE POLY HAVEN PHOTOGRAMMETRY VOLUMES + HORIZONTAL STACKS ----
  if (phFactory) {
    for (const shelfNum of [3, 2]) {
      const sy = SHELF_Y[shelfNum];
      const maxHScale = shelfNum === 3 ? 0.98 : 0.90;
      let fx = -0.54;
      let i = 0;
      while (fx < 0.16 && i < 20) {
        const idx = (shelfNum * 5 + i) % phFactory.count;
        const scaleY = maxHScale - ((i * 7) % 4) * 0.035;
        const scaleX = 1.04 + (i % 3) * 0.08;
        const inst = phFactory.createInstance(idx, {
          tintIdx: (i + shelfNum * 2) % 5,
          scaleX,
          scaleY,
          scaleZ: 1.0 + (i % 2) * 0.06,
        });
        if (fx + inst.w > 0.18) break;
        inst.mesh.position.set(
          fx + inst.w * 0.5,
          sy,
          SHELF_FRONT_Z - 0.008 - ((i % 3) * 0.007)
        );
        stationary.add(inst.mesh);
        fx += inst.w + 0.003;
        i++;
      }

      // 3-book horizontal stack of real Poly Haven leather volumes resting flush on the right
      placePolyHavenStack(sy, 0.37, 3, shelfNum * 6 + 2);
    }
  }

  // Only decorative volumes are fixed. Batch their pages and covers by
  // material, keeping the twelve selectable books separate for picking.
  stationary.updateMatrixWorld(true);
  const batches = new Map();
  stationary.traverse(o => {
    if (!o.isMesh) return;
    if (!batches.has(o.material)) batches.set(o.material, []);
    batches.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  for (const [material, parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    booksRoot.add(mesh);
  }

  const resting = batchShelf(interactiveBooks, atlas, maxAnisotropy);
  booksRoot.add(resting);

  // ---- INTERACTIVE BOOK PICK-UP & FRONT COVER INSPECTION CONTROLLER ----
  let inspectedBookId = null;
  const tmpCamWorldPos = new THREE.Vector3();
  const tmpCamWorldQuat = new THREE.Quaternion();
  const tmpCamDir = new THREE.Vector3();
  const tmpCamRight = new THREE.Vector3();
  const tmpCamUp = new THREE.Vector3();
  const tmpGoalWorldPos = new THREE.Vector3();
  const tmpGoalWorldQuat = new THREE.Quaternion();
  const tmpInvParentMat = new THREE.Matrix4();
  const tmpInvParentQuat = new THREE.Quaternion();
  const tmpLocalPos = new THREE.Vector3();
  const tmpLocalQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpSpinQuat = new THREE.Quaternion();

  function pickBook(bookId) {
    if (!bookId || !interactiveBooks.has(bookId)) {
      inspectedBookId = null;
      return null;
    }
    if (inspectedBookId === bookId) {
      inspectedBookId = null;
      return null;
    }
    inspectedBookId = bookId;
    return interactiveBooks.get(bookId).spec;
  }

  let settling = false;
  function update(dt, camera, hoveredId, pointerSmooth, browsing) {
    const moving = browsing || settling || !!inspectedBookId;
    if (resting.visible === moving) {
      resting.visible = !moving;
      for (const { mesh, spine } of interactiveBooks.values()) {
        mesh.visible = moving;
        if (!moving) spine.material.map.dispose();
      }
    }
    if (!settling && !inspectedBookId && !hoveredId) return;
    settling = false;
    const safeDt = Math.min(dt, 0.05);

    booksRoot.updateWorldMatrix(true, false);
    tmpInvParentMat.copy(booksRoot.matrixWorld).invert();
    booksRoot.getWorldQuaternion(tmpInvParentQuat).invert();

    camera.updateMatrixWorld(true);
    camera.getWorldPosition(tmpCamWorldPos);
    camera.getWorldQuaternion(tmpCamWorldQuat);
    tmpCamDir.set(0, 0, -1).applyQuaternion(tmpCamWorldQuat);
    tmpCamRight.set(1, 0, 0).applyQuaternion(tmpCamWorldQuat);
    tmpCamUp.set(0, 1, 0).applyQuaternion(tmpCamWorldQuat);

    for (const [id, entry] of interactiveBooks.entries()) {
      const isPicked = id === inspectedBookId;
      const isHovered = !isPicked && hoveredId === `book-${id}`;
      if (!isHovered && !isPicked && !entry.inspectLerp && !entry.hoverLerp) continue;
      settling = true;

      const goalInspect = isPicked ? 1 : 0;
      const goalHover = isHovered ? 1 : 0;
      entry.inspectLerp += (goalInspect - entry.inspectLerp) * Math.min(1, safeDt * 8.5);
      entry.hoverLerp += (goalHover - entry.hoverLerp) * Math.min(1, safeDt * 12);

      if (!isPicked && entry.inspectLerp < 0.002) entry.inspectLerp = 0;
      if (!isHovered && entry.hoverLerp < 0.001) entry.hoverLerp = 0;

      // Rest pose (with smooth forward slide on hover!)
      const restPullZ = entry.restPos.z + entry.hoverLerp * 0.048;
      const restPos = tmpLocalPos.set(entry.restPos.x, entry.restPos.y, restPullZ);

      if (entry.inspectLerp > 0.002) {
        // Hold book squarely dead-center in front of the camera (no sidebar!)
        const holdDist = entry.spec.shelf === 4 ? 0.44 : 0.52;
        const parentScale = booksRoot.matrixWorld.getMaxScaleOnAxis();
        const width = 2 * holdDist / camera.projectionMatrix.elements[0];
        const height = 2 * holdDist / camera.projectionMatrix.elements[5];
        const fit = Math.min(1, 0.78 * width / (entry.spec.depth * parentScale),
          0.67 * height / (entry.spec.height * parentScale));
        entry.mesh.scale.setScalar(THREE.MathUtils.lerp(1, fit, entry.inspectLerp));
        tmpGoalWorldPos
          .copy(tmpCamWorldPos)
          .addScaledVector(tmpCamDir, holdDist)
          .addScaledVector(tmpCamUp, -entry.spec.height * 0.5 * (fit < 1 ? fit * parentScale : 1));

        const inspectLocalPos = tmpGoalWorldPos.clone().applyMatrix4(tmpInvParentMat);

        // Front cover (+X) faces camera straight-on with subtle tactile mouse-parallax tilt
        const tiltY = (pointerSmooth?.x || 0) * 0.24;
        const tiltX = -(pointerSmooth?.y || 0) * 0.16;
        tmpEuler.set(tiltX, -Math.PI / 2 + tiltY, 0, 'YXZ');
        tmpSpinQuat.setFromEuler(tmpEuler);
        tmpGoalWorldQuat.copy(tmpCamWorldQuat).multiply(tmpSpinQuat);
        tmpLocalQuat.copy(tmpInvParentQuat).multiply(tmpGoalWorldQuat);

        entry.mesh.position.lerpVectors(restPos, inspectLocalPos, entry.inspectLerp);
        entry.mesh.quaternion.slerpQuaternions(entry.restQuat, tmpLocalQuat, entry.inspectLerp);
      } else {
        entry.mesh.scale.setScalar(1);
        entry.mesh.position.copy(restPos);
        entry.mesh.quaternion.copy(entry.restQuat);
      }
    }
  }

  return {
    books: CURATED_BOOKS,
    pickBook,
    getInspectedBook: () => (inspectedBookId ? interactiveBooks.get(inspectedBookId)?.spec || null : null),
    update,
  };
}
