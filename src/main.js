import {drawNote,preparePhoto} from './postcard-art.js';
import { createPaperFlight } from './paper-plane.js';
import { showWelcome } from './welcome.js';
import { touchDevice } from './device.js';
import * as THREE from 'three';
import { optimizeCabinLighting, watchShadowCasters } from './lighting.js';
import { loadEnvironment } from './environment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { PORTFOLIO_DATA } from './portfolio-data.js';
import { buildCabinScene } from './scene.js';
import { SoundCloudCassettePlayer } from './soundcloud-player.js';

// =========================================================================
// DOM REFERENCES
// =========================================================================
const canvas = document.getElementById('scene-canvas');
const css3dLayer = document.getElementById('css3d-layer');
const btnHome = document.getElementById('btn-home');
const navPills = Array.from(document.querySelectorAll('.nav-pill'));
const btnLantern = document.getElementById('btn-lantern');
const lanternLabel = document.getElementById('lantern-label');
const btnSound = document.getElementById('btn-sound');
const soundLabel = document.getElementById('sound-label');
const tooltipEl = document.getElementById('hover-tooltip');
const toastEl = document.getElementById('cabin-toast');
const inspectorPanel = document.getElementById('inspector-panel');
const panelKicker = document.getElementById('panel-kicker');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');
const btnClosePanel = document.getElementById('btn-close-panel');
const btnBack = document.getElementById('btn-back');
let mobileJournal = null;
let mobileJournalPromise = null;
function loadMobileJournal() {
  if (!touchDevice) return Promise.resolve(null);
  if (!mobileJournalPromise) {
    mobileJournalPromise = import('./mobile-journal.js').then(({ createMobileJournal }) => {
      mobileJournal = createMobileJournal(PORTFOLIO_DATA.projects, step => flipJournalTo(selectedDeviceIndex + step));
      if (cabin && activeStation === 'projects') {
        mobileJournal.show(true, selectedDeviceIndex);
        mobileJournal.fit(cabin, OVERVIEW_BASE_FOV);
      }
      return mobileJournal;
    });
  }
  return mobileJournalPromise;
}
const btnShelf = document.getElementById('btn-bookshelf');
document.documentElement.classList.toggle('touch-device', touchDevice);
const radioHud = document.getElementById('radio-hud');
const radioSigLed = document.getElementById('radio-sig-led');
const radioStreamRow = document.getElementById('radio-stream-row');
const radioStreamText = document.getElementById('radio-stream-text');
const radioStreamActions = document.getElementById('radio-stream-actions');
const radioTunerCanvas = document.getElementById('radio-tuner-canvas');
const overviewHint = document.getElementById('overview-hint');
const hudAudioCorner = document.getElementById('hud-audio-corner');

// =========================================================================
// RENDERER, HDRI ENVIRONMENT & CINEMATIC POST-PROCESSING
// =========================================================================
optimizeCabinLighting();
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
});
renderer.debug.checkShaderErrors = import.meta.env.DEV;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.24;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Bound the cost of every HDR pass, including on Retina and external 4K displays.
function renderScale() {
  const pixels = window.innerWidth * window.innerHeight;
  return Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt((touchDevice ? 720_000 : 1_500_000) / pixels));
}
const initialPR = renderScale();
renderer.setDrawingBufferSize(window.innerWidth, window.innerHeight, initialPR);
// Finish the low-poly pass on this same drawing buffer before Three takes over.
canvas.dispatchEvent(new Event('cabin:release-room'));
renderer.resetState();

const scene = new THREE.Scene();
watchShadowCasters(scene);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 45);
const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

const firstFrameDone = Promise.withResolvers();
loadEnvironment(scene, firstFrameDone.promise).catch(error => console.warn('Environment unavailable', error));

// Use the composer's default half-float buffers without multisample resolves.
const composer = new EffectComposer(renderer);
// Size post-processing in drawing-buffer pixels. Resizing the ratio and the
// dimensions separately would reallocate the HDR targets twice per resize.
composer.setPixelRatio(1);
composer.setSize(canvas.width, canvas.height);
const roomPass = new RenderPass(scene, camera);
composer.addPass(roomPass);

// Half-res soft cinema bloom (creamy AgX highlight rolloff)
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2)),
  0.22,
  0.5,
  0.88
);
composer.addPass(bloomPass);

// Lens effects in linear light, then AgX, sRGB and grain in one screen pass.
// Keep the order of operations without two full-size HDR buffer round trips.
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(window.innerWidth * initialPR, window.innerHeight * initialPR) },
    uAmount: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uAmount;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 e = vUv - 0.5;
      float r2 = dot(e, e);
      // Subtle vintage 35mm barrel distortion
      vec2 uv = 0.5 + e * (1.0 - 0.02 * r2);
      // Delicate radial chromatic aberration toward outer frame corners
      vec2 ca = e * 0.0075 * r2;
      float r = texture2D(tDiffuse, clamp(uv + ca, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, clamp(uv,      0.001, 0.999)).g;
      float b = texture2D(tDiffuse, clamp(uv - ca, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);
      // Guard against any NaN/Inf spikes
      col = max(col, vec3(0.0));
      // Smooth linear-space optical vignette before AgX tone mapping
      col *= (1.0 - r2 * 0.72);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 d = gl_FragColor.rgb;

      // Triangular/bell-shaped animated fine film grain
      float g1 = hash12(vUv * uResolution + fract(uTime) * 97.0) - 0.5;
      float g2 = hash12(gl_FragCoord.yx * 1.37 + fract(uTime * 1.31) * 83.1) - 0.5;
      float n = g1 + g2;
      // Luminance-shaped amplitude: anti-banding in shadows, peaks in cozy lower-midtones, tapers in highlights
      float l = dot(d, vec3(0.3, 0.59, 0.11));
      float amp = uAmount * (0.006 + 0.052 * l * (1.0 - l) * (1.0 - l));
      gl_FragColor = vec4(clamp(d + n * amp, 0.0, 1.0), 1.0);
    }
  `,
};
const finishPass = new ShaderPass(FinishShader);
// Both preceding passes operate in place and this pass targets the screen.
// Keep a single HDR buffer alive across frames.
finishPass.needsSwap = false;
composer.addPass(finishPass);

let resizeFrame = 0;
let viewportWidth = innerWidth;
let viewportHeight = innerHeight;
function handleResize() {
  resizeFrame = 0;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!w || !h || (w === viewportWidth && h === viewportHeight && renderer.getPixelRatio() === renderScale())) return;
  viewportWidth = w;
  viewportHeight = h;
  noteBackgroundReady = false;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pr = renderScale();
  renderer.setDrawingBufferSize(w, h, pr);
  composer.setSize(canvas.width, canvas.height);
  bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
  finishPass.uniforms.uResolution.value.set(w * pr, h * pr);
  mobileJournal?.fit(cabin, OVERVIEW_BASE_FOV);
  clampOverviewLook();
}
function scheduleResize() {
  if (!resizeFrame) resizeFrame = requestAnimationFrame(handleResize);
}
window.addEventListener('resize', scheduleResize);
window.addEventListener('pageshow', scheduleResize);

// =========================================================================
// AUDIO & LIVE YOUTUBE ANIME CRT TELEVISION (loaded lazily after first frame)
// =========================================================================
let realAudio = null;
let audioPromise = null;
let audioWanted = false;
let audioOpts = { autoplay: true };
function loadAudio() {
  if (!audioPromise) {
    audioPromise = import('./audio.js').then(({ CabinAudio }) => {
      realAudio = new CabinAudio();
      if (audioWanted) realAudio.enable(audioOpts);
      realAudio.ctx?.addEventListener('statechange', updateSoundStatus);
      updateSoundStatus();
      return realAudio;
    });
  }
  return audioPromise;
}
const audio = new Proxy({}, {
  get(_, prop) {
    if (realAudio) {
      const value = realAudio[prop];
      return typeof value === 'function' ? value.bind(realAudio) : value;
    }
    if (prop === 'enabled') return audioWanted;
    if (prop === 'ctx') return null;
    if (prop === 'enable') return (opts = {}) => {
      audioWanted = true;
      audioOpts = opts;
      loadAudio().then(a => {
        if (audioWanted && !a.enabled) a.enable(audioOpts);
        a.ctx?.addEventListener('statechange', updateSoundStatus);
        updateSoundStatus();
      });
    };
    if (prop === 'disable') return () => {
      audioWanted = false;
      realAudio?.disable();
    };
    if (prop === 'activate') return () => {
      if (audioWanted) loadAudio().then(a => { a.activate(); updateSoundStatus(); });
    };
    return () => {};
  },
});

let crtTv = null;
let crtTvPromise = null;
function loadCrtTv() {
  if (!crtTvPromise) {
    crtTvPromise = import('./crt-tv.js').then(({ CabinCrtTv }) => {
      crtTv = new CabinCrtTv({
        onClickFocus: () => {
          if (activeStation !== 'tv') setStation('tv');
        },
        onHoverChange: (hovered) => {
          if (activeStation === 'tv') return;
          if (cabin) cabin.setHoveredId(hovered ? 'cabin-tv' : null);
          if (hovered) {
            audio.playHoverTick();
            tooltipEl.textContent = 'VINTAGE CRT TV · WATCH ANIME';
            tooltipEl.classList.add('is-visible');
          } else {
            tooltipEl.classList.remove('is-visible');
          }
        },
      });
      css3dLayer.appendChild(crtTv.rootEl);
      if (activeStation === 'tv') {
        crtTv.setFocused(true);
        renderTvPanel();
      }
      return crtTv;
    });
  }
  return crtTvPromise;
}

// An iPhone can report the requested widget level and still play at device
// volume. Also cover iPad desktop mode and other phones with read-only volume.
function requiresCassettePickup() {
  if (!touchDevice) return false;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return true;
  try {
    const probe = document.createElement('audio');
    probe.volume = 0.5;
    return probe.volume !== 0.5;
  } catch {
    return true;
  }
}
const pickupOnly = requiresCassettePickup();

// Queue a random cassette track on every page load (synced with the physical 3D tape inside the deck!)
function pickRandomStartupTape() {
  const list = PORTFOLIO_DATA.cassettes;
  if (!list.length) return null;
  let lastId = null;
  try {
    lastId = window.sessionStorage.getItem('cabin:lastStartupTape');
  } catch {}
  const pool = list.length > 1 && lastId ? list.filter((c) => c.id !== lastId) : list;
  let randIdx = Math.floor(Math.random() * pool.length);
  try {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    randIdx = buf[0] % pool.length;
  } catch {}
  const chosen = pool[randIdx] || list[0];
  try {
    window.sessionStorage.setItem('cabin:lastStartupTape', chosen.id);
  } catch {}
  return chosen;
}

const initialTape = pickRandomStartupTape() || PORTFOLIO_DATA.cassettes[0];
let currentTape = initialTape;
let cassetteMode = 'stop';
const getTapeById = (id) =>
  PORTFOLIO_DATA.cassettes.find((c) => c.id === id) || PORTFOLIO_DATA.cassettes[0];

// SoundCloud uses a 0–100 scale. Match the different recordings on desktop
// and keep the quieter mobile mix on devices that honor volume changes.
function cassetteVolume(lift) {
  return (touchDevice ? 0.5 : currentTape.desktopVolume ?? 6) * (1 + lift);
}

const scPlayer = new SoundCloudCassettePlayer(initialTape.url, cassetteVolume(0), () => {
  if (!cabin || !scPlayer.shouldPlay || document.hidden) return;
  cabin.cycleNextTape();
  audio.playCassetteSwap();
  syncCassette({ pulseButton: 'next' });
});

function showToast() {
  // Micro-interaction popup toasts intentionally disabled for an authentic, UI-free cabin experience
}

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const workEntries = [
  PORTFOLIO_DATA.currently[0], // Notion
  PORTFOLIO_DATA.currently[1], // Lyft
  ...PORTFOLIO_DATA.previously, // Verily, Intuit, 42 Macros
];

// =========================================================================
// BOOTSTRAP PHOTOREALISTIC CABIN SCENE
// =========================================================================
let cabin = null;
let activeStation = 'overview';
let flight;
let finishFlight;
let atDesk = true;
let deskPan = 0;
let usingComputer = false;
const roomSwitch = document.querySelector('#room-switch');
const stillMotion = matchMedia('(prefers-reduced-motion: reduce)');
const previewOptions = new URLSearchParams(location.search);
let waitingForLanding = previewOptions.has('ready') && !previewOptions.has('intro');
const root = document.documentElement;
function frameDesk() {
  cabin?.deskDetails?.putDown();
  const showing = activeStation === 'overview';
  root.classList.toggle('at-desk', showing && atDesk);
  root.classList.toggle('using-computer', usingComputer);
  roomSwitch.hidden = !showing;
  root.classList.toggle('landing', !!finishFlight);
  root.classList.toggle('awaiting-landing', waitingForLanding);
  roomSwitch.title = atDesk && !usingComputer ? 'Zoom out to the room' : 'Back to desk';
  roomSwitch.setAttribute('aria-label', roomSwitch.title);
  lastInput = performance.now();
}
function changeView() {
  finishFlight?.();
  if (!cabin) return;
  if (usingComputer) {
    usingComputer = false;
    cabin.computer.screen.open('home');
  } else atDesk = !atDesk;
  resetOverviewLook();
  frameDesk();
}
roomSwitch.addEventListener('click', changeView);
let figureViewer;
async function pickUpFigure() {
  if (!cabin || canvas.inert) return;
  try {
    const [figure, { createFigureViewer }] = await Promise.all([
      cabin.notionFigure,
      import('./figure-viewer.js'),
    ]);
    if (activeStation !== 'overview' || finishFlight || usingComputer ||
        root.classList.contains('welcoming') || canvas.inert) return;
    if (!figure) return showToast('Couldn’t load the figure. Refresh to try again.');
    cabin.deskDetails?.putDown();
    clearDeskHover();
    figureViewer ??= createFigureViewer({ figure, composer, roomPass, bloomPass, renderer, audio, reduced: stillMotion });
    figureViewer.open();
  } catch (error) {
    console.error('Could not pick up the Notion figure', error);
    showToast('Couldn’t pick up the figure. Try again.');
  }
}
document.querySelector('#pick-up-figure').addEventListener('click', pickUpFigure);
const todoView = document.querySelector('#todo-view');
const draftView = document.querySelector('#draft-view');
let noteBackgroundReady = false;
function clearDeskHover() {
  pointerOnCanvas = false;
  currentHoverMeta = null;
  cabin.setHoveredId(null);
  tooltipEl.classList.remove('is-visible');
}
function takeSip() {
  if (!cabin?.deskDetails || activeStation !== 'overview' || finishFlight || usingComputer || canvas.inert) return;
  clearDeskHover();
  cabin.deskDetails.sip(elapsed, camera, audio);
}
document.querySelector('#sip-cocoa').addEventListener('click', takeSip);
function readTodo() {
  if (!cabin || activeStation !== 'overview' || finishFlight || usingComputer || canvas.inert) return;
  cabin.deskDetails?.putDown();
  clearDeskHover();
  cabin.deskDetails?.read(camera, audio);
}
document.querySelector('#read-todo').addEventListener('click', readTodo);
function readDraft(index) {
  if (!cabin?.deskDetails || activeStation !== 'overview' || atDesk || finishFlight || canvas.inert) return;
  cabin.deskDetails.putDown();
  clearDeskHover();
  cabin.deskDetails.drafts.open(index, camera, audio, stillMotion.matches);
}
document.querySelector('#draft-shortcuts').addEventListener('click', event => {
  if (event.target.matches('button')) readDraft(Number(event.target.value));
});
function openMonitor(key) {
  if (!cabin) return;
  finishFlight?.();
  const os = cabin.computer.screen;
  if (key === 'notion') {
    selectedWorkId = 'notion';
    setStation('work');
    toggleInspectWorkPaper(selectedWorkId);
    return;
  }
  if (key === 'bookshelf' || key === 'work' || key === 'projects') return setStation(key);
  atDesk = true;
  usingComputer = true;
  os.open(key);
  frameDesk();
  audio.playBackClick();
}
for (const button of document.querySelectorAll('[data-app]')) {
  button.addEventListener('click', () => openMonitor(button.dataset.app));
}
// For replays, start on the final approach with the same postcard artwork.
function prepareDesk(animate = true) {
  const note = document.createElement('canvas'),
    photo = document.createElement('canvas');
  note.width = photo.width = 1080;
  note.height = photo.height = 720;
  drawNote(note, PORTFOLIO_DATA.aboutPostcard, true)(1);
  preparePhoto(
    photo,
    (draw) => draw(),
    () => {},
  );
  resetOverviewLook();
  flyPostcard(note, photo, null, true);
  if (!animate) finishFlight?.();
}
function playLanding() {
  if (waitingForLanding) {
    waitingForLanding = false;
    resetOverviewLook();
    frameDesk();
    return;
  }
  finishFlight?.();
}
stillMotion.addEventListener('change', () => {
  if (stillMotion.matches) finishFlight?.();
});

// Both entry points share the paper, the landing pose, and the hinge movement.
function flyPostcard(note, photo, done, landingOnly = false) {
  if (contextLost || (!landingOnly && canvas.inert) || activeStation !== 'overview') return;
  flight?.dispose();
  flight = createPaperFlight({
    scene,
    camera,
    landing: cabin.planeLanding,
    note,
    photo,
    audio,
    computer: cabin.computer,
    landingOnly,
  });
  cabin.setPostcardFlight(flight);
  cabin.setHoveredId(null);
  currentHoverMeta = null;
  tooltipEl.classList.remove('is-visible');
  finishFlight = () => {
    flight.settle();
    waitingForLanding = false;
    finishFlight = null;
    const end = cabin.computer.view(camera.aspect);
    camCurrentPos.copy(end.pos);
    camCurrentTarget.copy(end.target);
    atDesk = true;
    done?.();
    frameDesk();
  };
  frameDesk();
  return finishFlight;
}

let selectedDeviceIndex = 0;
let selectedWorkId = 'notion';
let currentRadioMhz = 88.5;
let targetRadioMhz = 88.5;
let radioDisplayMhz = 88.5;
let lastScrubAudioTime = 0;

// Shortwave contact & webring frequencies along the dial (86..110 MHz)
const ALL_RADIO_STATIONS = [
  ...PORTFOLIO_DATA.socials.map((s) => ({
    mhz: parseFloat(s.freq),
    id: s.id,
    title: s.label,
    handle: s.handle,
    label: `${s.label} · ${s.handle}`,
    shortLabel: s.label.toUpperCase(),
    type: 'social',
    url: s.url,
  })),
  {
    mhz: parseFloat(PORTFOLIO_DATA.webring.freq),
    id: 'otu',
    title: PORTFOLIO_DATA.webring.name,
    handle: 'otu-ring.com · Ontario Tech CS Webring',
    label: PORTFOLIO_DATA.webring.name,
    shortLabel: 'OTU RING',
    type: 'webring',
    url: PORTFOLIO_DATA.webring.homeUrl,
  },
];

let streamStationId = null;
let streamLockedAt = 0;
let streamLastKey = '';
let lastStaticTick = 0;

function updateRadioSignalStream(station, mhz, elapsed) {
  if (!radioStreamRow || !radioStreamText || !radioStreamActions) return;

  if (radioSigLed) radioSigLed.classList.toggle('is-locked', Boolean(station));
  radioStreamRow.classList.toggle('is-locked', Boolean(station));

  if (!station) {
    if (streamStationId !== null) {
      streamStationId = null;
      streamLastKey = '';
      radioStreamActions.innerHTML = '';
    }
    if (elapsed - lastStaticTick > 0.11) {
      lastStaticTick = elapsed;
      const glyphs = '░▒▓·:∙';
      let noise = '';
      for (let i = 0; i < 6; i++) {
        noise += glyphs[Math.floor((Math.sin(elapsed * 29 + i * 7.3) * 0.5 + 0.5) * glyphs.length) % glyphs.length];
      }
      radioStreamText.textContent = `${noise}  SCANNING ${mhz.toFixed(1)} MHz · SPIN DIAL OR CLICK A FREQ  ${noise}`;
    }
    return;
  }

  if (streamStationId !== station.id) {
    streamStationId = station.id;
    streamLockedAt = elapsed;
    streamLastKey = '';

    if (station.type === 'webring') {
      radioStreamActions.innerHTML = `
        <a class="radio-open-link" href="${esc(PORTFOLIO_DATA.webring.prevUrl)}" target="_blank" rel="noopener noreferrer">← Prev</a>
        <a class="radio-open-link" href="${esc(PORTFOLIO_DATA.webring.homeUrl)}" target="_blank" rel="noopener noreferrer">OTU Ring ↗</a>
        <a class="radio-open-link" href="${esc(PORTFOLIO_DATA.webring.nextUrl)}" target="_blank" rel="noopener noreferrer">Next →</a>
      `;
    } else {
      const targetAttr = station.id === 'email' ? '' : 'target="_blank" rel="noopener noreferrer"';
      radioStreamActions.innerHTML = `
        <a class="radio-open-link" href="${esc(station.url)}" ${targetAttr}>Open ${esc(station.title)} ↗</a>
      `;
    }
  }

  const fullText = station.handle;
  const shownChars = Math.min(fullText.length, Math.max(1, Math.floor((elapsed - streamLockedAt) * 40)));
  const key = `${station.id}:${shownChars}`;
  if (key !== streamLastKey) {
    streamLastKey = key;
    const partial = fullText.slice(0, shownChars);
    const cursor = shownChars < fullText.length ? '<span class="radio-stream-cursor"></span>' : '';
    radioStreamText.innerHTML = `<span class="radio-stream-label">${esc(station.title.toUpperCase())}</span>${esc(partial)}${cursor}`;
  }
}

function computeRadioSignal(mhz) {
  let best = null;
  let bestDist = Infinity;
  for (const st of ALL_RADIO_STATIONS) {
    const d = Math.abs(mhz - st.mhz);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  const strength = Math.max(0, 1 - bestDist / 1.35);
  return { station: bestDist <= 0.55 ? best : null, nearest: best, strength };
}

let smeterAngleDeg = -42;

function drawAnalogTunerCanvas(elapsed) {
  const cv = document.getElementById('radio-tuner-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const w = cv.width;
  const h = cv.height;

  // Smooth mechanical dial-cord flywheel physics
  radioDisplayMhz += (targetRadioMhz - radioDisplayMhz) * 0.22;
  const { station, strength } = computeRadioSignal(radioDisplayMhz);

  // 1) Warm edge-lit tungsten incandescent dial backing plate
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#18110a');
  baseGrad.addColorStop(0.5, strength > 0.65 ? '#2d1e0f' : '#22170d');
  baseGrad.addColorStop(1, '#150f09');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Left & right warm incandescent pilot bulbs illuminating the amber slide-rule glass from the edges
  const bulbAlpha = 0.24 + strength * 0.14;
  const leftBulb = ctx.createRadialGradient(8, h * 0.52, 4, 34, h * 0.52, w * 0.36);
  leftBulb.addColorStop(0, `rgba(255, 204, 112, ${bulbAlpha + 0.1})`);
  leftBulb.addColorStop(0.45, `rgba(232, 146, 54, ${bulbAlpha * 0.55})`);
  leftBulb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftBulb;
  ctx.fillRect(0, 0, w, h);

  const rightBulb = ctx.createRadialGradient(w - 8, h * 0.52, 4, w - 34, h * 0.52, w * 0.36);
  rightBulb.addColorStop(0, `rgba(255, 204, 112, ${bulbAlpha + 0.1})`);
  rightBulb.addColorStop(0.45, `rgba(232, 146, 54, ${bulbAlpha * 0.55})`);
  rightBulb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightBulb;
  ctx.fillRect(0, 0, w, h);

  const padL = 28;
  const padR = w - 28;
  const span = padR - padL;
  const mhzToX = (m) => padL + ((m - 86) / 24) * span;

  // 2) Subtle vintage steel dial-cord guide rails
  ctx.strokeStyle = 'rgba(246, 210, 142, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL - 8, 12);
  ctx.lineTo(padR + 8, 12);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(246, 206, 134, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(padL, 54);
  ctx.lineTo(padR, 54);
  ctx.stroke();

  // Secondary lower vernier baseline
  ctx.strokeStyle = 'rgba(246, 206, 134, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, 62);
  ctx.lineTo(padR, 62);
  ctx.stroke();

  // Subtle etched "MC" band prefix on the left margin
  ctx.fillStyle = 'rgba(244, 204, 136, 0.52)';
  ctx.font = '600 9px "Share Tech Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MC', 6, 75);

  // 3) Fine graduated shortwave slide-rule markings (0.5 MHz, 1 MHz, 2 MHz, 4 MHz)
  for (let step = 0; step <= 48; step++) {
    const m = 86 + step * 0.5;
    const x = mhzToX(m);
    const isMajor = step % 8 === 0; // every 4 MHz (86, 90, 94, 98, 102, 106, 110)
    const isMid = step % 4 === 0 && !isMajor; // every 2 MHz
    const isWhole = step % 2 === 0 && !isMajor && !isMid; // every 1 MHz

    if (isMajor) {
      ctx.strokeStyle = 'rgba(255, 226, 166, 0.88)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, 38);
      ctx.lineTo(x, 62);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 224, 162, 0.88)';
      ctx.font = '600 11.5px "Share Tech Mono", ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(m)), x, 76);
    } else if (isMid) {
      ctx.strokeStyle = 'rgba(248, 212, 148, 0.58)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x, 43);
      ctx.lineTo(x, 60);
      ctx.stroke();
    } else if (isWhole) {
      ctx.strokeStyle = 'rgba(245, 206, 140, 0.36)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 47);
      ctx.lineTo(x, 58);
      ctx.stroke();
    } else {
      // 0.5 MHz vernier micro-hash
      ctx.strokeStyle = 'rgba(245, 206, 140, 0.2)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x, 51);
      ctx.lineTo(x, 57);
      ctx.stroke();
    }
  }

  // 4) Engraved warm-brass diamond station pips along the carrier rail
  for (const st of ALL_RADIO_STATIONS) {
    const sx = mhzToX(st.mhz);
    const near = Math.abs(radioDisplayMhz - st.mhz) <= 0.55;
    ctx.save();
    ctx.translate(sx, 54);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = near ? '#9bf5ba' : '#f0a64b';
    if (near) {
      ctx.shadowColor = 'rgba(130, 245, 170, 0.85)';
      ctx.shadowBlur = 7;
    }
    const sz = near ? 3.5 : 2.8;
    ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
    ctx.restore();
  }

  // 5) Subtle live phosphor RF carrier waveform in the upper sight window
  ctx.beginPath();
  const noiseAmp = (1 - strength * 0.88) * 8.2 + 0.9;
  ctx.strokeStyle = strength > 0.65 ? 'rgba(132, 242, 170, 0.72)' : 'rgba(246, 178, 86, 0.44)';
  ctx.lineWidth = 1.25;
  for (let x = padL; x <= padR; x += 3) {
    const norm = (x - padL) / span;
    const wave =
      Math.sin(norm * 26 + elapsed * 13) * (strength * 4.6) +
      (Math.sin(x * 1.9 + elapsed * 47) * Math.cos(x * 0.7 - elapsed * 31)) * noiseAmp;
    const py = 25 + wave;
    if (x === padL) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }
  ctx.stroke();

  // 6) Physical backlit red-orange slide-rule pointer needle + cast shadow on dial backing
  const nx = Math.max(padL, Math.min(padR, mhzToX(radioDisplayMhz)));

  // Soft dark cast shadow offset 3px right on the amber dial plate
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(nx + 3, 6);
  ctx.lineTo(nx + 3, h - 4);
  ctx.stroke();

  // Illuminated crimson-orange acrylic needle
  ctx.strokeStyle = '#ff4b28';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = 'rgba(255, 84, 42, 0.88)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(nx, 7);
  ctx.lineTo(nx, h - 4);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Bright core filament highlight down the center of the pointer
  ctx.strokeStyle = 'rgba(255, 206, 168, 0.72)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(nx, 9);
  ctx.lineTo(nx, h - 8);
  ctx.stroke();

  // Stamped steel top slider carriage clip holding the needle onto the guide rail
  ctx.fillStyle = '#5c5848';
  ctx.fillRect(nx - 5, 0, 10, 8);
  ctx.fillStyle = '#a69f86';
  ctx.fillRect(nx - 4, 1, 8, 2);
  ctx.fillStyle = '#1b1a15';
  ctx.fillRect(nx - 5, 7, 10, 1.5);

  // 7) Recessed crystal glass sheen + 4-edge machined bezel shadow vignette
  const glassSheen = ctx.createLinearGradient(0, 0, 0, h * 0.44);
  glassSheen.addColorStop(0, 'rgba(255, 248, 232, 0.13)');
  glassSheen.addColorStop(0.55, 'rgba(255, 244, 220, 0.03)');
  glassSheen.addColorStop(1, 'rgba(255, 244, 220, 0)');
  ctx.fillStyle = glassSheen;
  ctx.fillRect(0, 0, w, h * 0.44);

  // Subtle diagonal glass highlight band
  ctx.save();
  ctx.fillStyle = 'rgba(255, 248, 230, 0.045)';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, 0);
  ctx.lineTo(w * 0.25, 0);
  ctx.lineTo(w * 0.17, h);
  ctx.lineTo(w * 0.04, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top & bottom deep recessed bezel shadow inside the glass
  const topShadow = ctx.createLinearGradient(0, 0, 0, 11);
  topShadow.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, 11);

  // Readout header updates (frequency window + pivoting analog S-Meter needle + station lock + live stream!)
  const freqEl = document.getElementById('tuner-mhz-readout');
  const lockEl = document.getElementById('tuner-lock-badge');
  const needleEl = document.getElementById('tuner-smeter-needle');
  const frequency = radioDisplayMhz.toFixed(1);
  if (freqEl && freqEl.textContent !== frequency) freqEl.textContent = frequency;

  if (needleEl) {
    // Analog S-Meter needle physics: dances nervously on static, sweeps solidly into S9/+20dB on carrier lock
    const jitter = (1 - strength * 0.78) * (Math.sin(elapsed * 23) * 3.2 + Math.cos(elapsed * 37) * 2.1);
    const targetAngle = -42 + strength * 76 + jitter;
    smeterAngleDeg += (targetAngle - smeterAngleDeg) * 0.18;
    needleEl.setAttribute('transform', `rotate(${smeterAngleDeg.toFixed(1)} 44 38)`);
  }

  if (lockEl) {
    const label = station ? `CARRIER LOCK · ${station.shortLabel}` : 'STATIC · SCANNING';
    if (lockEl.textContent !== label) {
      lockEl.textContent = label;
      lockEl.classList.toggle('is-locked', Boolean(station));
    }
  }
  updateRadioSignalStream(station, radioDisplayMhz, elapsed);
}

function scrubRadioMhz(mhzRaw, { playScrubAudio = true } = {}) {
  const mhz = Math.max(86.0, Math.min(110.0, mhzRaw));
  targetRadioMhz = mhz;
  currentRadioMhz = mhz;
  const { strength } = computeRadioSignal(mhz);
  if (cabin) cabin.setRadioFrequency(mhz, strength);
  audio.updateRadioSignal(mhz, strength);
  if (playScrubAudio) {
    if (!audio.enabled) setSound(true);
    const nowMs = performance.now();
    if (nowMs - lastScrubAudioTime > 55) {
      lastScrubAudioTime = nowMs;
      audio.playRadioScrub(mhz, strength);
    }
  }
}

function snapRadioToNearestIfClose() {
  const { nearest } = computeRadioSignal(targetRadioMhz);
  if (nearest && Math.abs(nearest.mhz - targetRadioMhz) <= 0.45) {
    targetRadioMhz = nearest.mhz;
    currentRadioMhz = nearest.mhz;
    const { strength } = computeRadioSignal(targetRadioMhz);
    if (cabin) cabin.setRadioFrequency(targetRadioMhz, strength);
    audio.updateRadioSignal(targetRadioMhz, strength);
  }
}

function tuneRadioTo(mhz, { isSecret = false, playAudio = true } = {}) {
  const prev = targetRadioMhz;
  targetRadioMhz = mhz;
  currentRadioMhz = mhz;
  const { strength } = computeRadioSignal(mhz);
  if (cabin) cabin.setRadioFrequency(mhz, strength);
  audio.updateRadioSignal(mhz, strength);
  const slider = document.getElementById('radio-freq-slider');
  if (slider) slider.value = String(mhz.toFixed(1));
  if (playAudio) {
    if (!audio.enabled) setSound(true);
    audio.playRadioSweep(prev, mhz, isSecret);
  }
}

const camCurrentPos = new THREE.Vector3(-0.35, 2.15, 4.28);
const camCurrentTarget = new THREE.Vector3(0.32, 1.38, -2.05);
const camGoalPos = camCurrentPos.clone();
const camGoalTarget = camCurrentTarget.clone();
camera.position.copy(camCurrentPos);
camera.lookAt(camCurrentTarget);

const OVERVIEW_BASE_FOV = 45;
const OVERVIEW_MIN_FOV = 29;
const OVERVIEW_MAX_DOLLY = 0.65;
let overviewYawGoal = 0;
let overviewPitchGoal = 0;
let overviewZoomGoal = 0;
let overviewYawCurr = 0;
let overviewPitchCurr = 0;
let overviewZoomCurr = 0;

function getOverviewBaseSpherical() {
  const basePos = cabin?.cameraPresets?.overview?.pos || camGoalPos;
  const baseTarget = cabin?.cameraPresets?.overview?.target || camGoalTarget;
  const dx = baseTarget.x - basePos.x;
  const dy = baseTarget.y - basePos.y;
  const dz = baseTarget.z - basePos.z;
  const dist = Math.hypot(dx, dy, dz) || 6.4;
  const horiz = Math.hypot(dx, dz) || 6.36;
  return {
    basePos,
    dist,
    baseAz: Math.atan2(dx, -dz),
    basePitch: Math.atan2(dy, horiz),
  };
}

function getOverviewLookLimits(zoomVal = overviewZoomGoal) {
  const { baseAz } = getOverviewBaseSpherical();
  const fovDeg = THREE.MathUtils.lerp(OVERVIEW_BASE_FOV, OVERVIEW_MIN_FOV, zoomVal);
  const halfVFov = THREE.MathUtils.degToRad(fovDeg * 0.5);
  const halfHFov = Math.atan(Math.tan(halfVFov) * Math.max(0.4, camera.aspect));

  // Tightly clamped so the viewport edge stops just past the far-left photo frame (-0.71 rad)
  // and right-wall pinboard (+0.76 rad), scaling cleanly across desktop and narrow mobile screens
  const leftLimitAz = THREE.MathUtils.clamp(-0.79 + halfHFov * 0.92, -0.62, -0.16);
  const rightLimitAz = THREE.MathUtils.clamp(0.82 - halfHFov * 0.92, 0.2, 0.64);

  return {
    minYawOffset: leftLimitAz - baseAz,
    maxYawOffset: rightLimitAz - baseAz,
    minPitchOffset: -0.06 - zoomVal * 0.06,
    maxPitchOffset: 0.09 + zoomVal * 0.06,
    halfHFov,
    halfVFov,
  };
}

function clampOverviewLook() {
  overviewZoomGoal = THREE.MathUtils.clamp(overviewZoomGoal, 0, 1);
  const lim = getOverviewLookLimits(overviewZoomGoal);
  overviewYawGoal = THREE.MathUtils.clamp(overviewYawGoal, lim.minYawOffset, lim.maxYawOffset);
  overviewPitchGoal = THREE.MathUtils.clamp(overviewPitchGoal, lim.minPitchOffset, lim.maxPitchOffset);
}

function resetOverviewLook() {
  deskPan = 0;
  overviewYawGoal = 0;
  overviewPitchGoal = 0;
  overviewZoomGoal = 0;
}

const pointerNdc = new THREE.Vector2(0, 0);
const pointerSmooth = new THREE.Vector2(0, 0);
let pointerClientX = -999;
let pointerClientY = -999;
let pointerOnCanvas = false;
let pointerDownPos = { x: 0, y: 0 };

// =========================================================================
// INSPECTOR RENDERERS
// =========================================================================
function renderAboutPanel() {
  panelKicker.textContent = 'Fireplace Mantel · About';
  panelTitle.textContent = PORTFOLIO_DATA.displayName;

  const currentCards = PORTFOLIO_DATA.currently
    .map(
      (item) => `
      <a class="entry-card" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" style="--accent:${esc(item.accent)}">
        <div class="entry-top">
          <span class="entry-name">${esc(item.displayOrg)}</span>
          <span class="entry-role">${esc(item.role)}</span>
        </div>
        <p class="entry-desc">${esc(item.summary)}</p>
      </a>
    `
    )
    .join('');

  panelBody.innerHTML = `
    <p class="lead-copy">
      ${esc(PORTFOLIO_DATA.aboutPostcard.greeting)}<br><br>
      ${esc(PORTFOLIO_DATA.aboutPostcard.message)}
    </p>
    <div class="section-label">Currently &amp; Returning</div>
    <div class="info-stack">${currentCards}</div>
    <button type="button" id="btn-panel-stoke" class="world-btn">Stoke the Fireplace · F</button>
  `;

  document.getElementById('btn-panel-stoke')?.addEventListener('click', () => {
    tossFirewoodLog();
  });
}

function renderWorkPanel() {
  panelKicker.textContent = 'Detective Corkboard · Experience';
  panelTitle.textContent = 'Work & Research';

  const cards = workEntries
    .map((item) => {
      const selected = item.id === selectedWorkId;
      return `
      <div class="entry-card ${selected ? 'is-selected' : ''}" data-work-id="${esc(item.id)}" style="--accent:${esc(item.accent)}">
        <div class="entry-top">
          <span class="entry-name">${esc(item.displayOrg)}</span>
          <span class="entry-role">${esc(item.role)}</span>
        </div>
        <p class="entry-desc">${esc(item.summary)}</p>
        <a class="entry-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">
          Visit ${esc(item.displayOrg.split('—')[0].trim())} ↗
        </a>
      </div>
    `;
    })
    .join('');

  panelBody.innerHTML = `
    <p class="lead-copy">
      Drag any pinned paper or sticky note on the board to pull the pin and rearrange the timeline.
    </p>
    <div class="info-stack">${cards}</div>
  `;

  panelBody.querySelectorAll('[data-work-id]').forEach((card) => {
    const wid = card.getAttribute('data-work-id');
    card.addEventListener('mouseenter', () => cabin.setSelectedMapNode(wid));
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      selectedWorkId = wid;
      cabin.setSelectedMapNode(wid);
      audio.playDeviceSelect();
      renderWorkPanel();
    });
  });
}

function renderProjectsPanel() {
  panelKicker.textContent = 'Leather Field Journal · Projects';
  panelTitle.textContent = 'Engineering Log';

  const proj = PORTFOLIO_DATA.projects[selectedDeviceIndex] || PORTFOLIO_DATA.projects[0];
  const tabs = PORTFOLIO_DATA.projects
    .map(
      (p, idx) => `
      <button type="button" class="device-tab ${idx === selectedDeviceIndex ? 'is-selected' : ''}" data-proj-idx="${idx}" style="--accent:${esc(p.accent)}">
        <span class="device-dot"></span>
        <span class="device-tab-label">${esc(p.shortTitle)}</span>
      </button>
    `
    )
    .join('');

  panelBody.innerHTML = `
    <div class="section-label">Flip through the journal or pick a spread</div>
    <div class="device-grid">${tabs}</div>
    <div class="detail-spotlight" style="--accent:${esc(proj.accent)}">
      <div class="detail-meta">
        <span>PAGE 0${selectedDeviceIndex + 1} / 0${PORTFOLIO_DATA.projects.length}</span>
        <span>${esc(proj.tag)}</span>
      </div>
      <h3 class="detail-title">${esc(proj.displayTitle)}</h3>
      <p class="entry-desc">${esc(proj.summary)}</p>
      <a class="entry-link" href="${esc(proj.url)}" target="_blank" rel="noopener noreferrer">
        ${esc(proj.linkLabel)} ↗
      </a>
    </div>
    <div class="journal-nav-row">
      <button type="button" id="btn-journal-prev" class="cas-key-btn">← Prev Spread</button>
      <button type="button" id="btn-journal-next" class="cas-key-btn">Next Spread →</button>
    </div>
  `;

  panelBody.querySelectorAll('[data-proj-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextIdx = Number(btn.getAttribute('data-proj-idx'));
      flipJournalTo(nextIdx);
    });
  });

  document.getElementById('btn-journal-prev')?.addEventListener('click', () => {
    flipJournalTo(selectedDeviceIndex - 1);
  });
  document.getElementById('btn-journal-next')?.addEventListener('click', () => {
    flipJournalTo(selectedDeviceIndex + 1);
  });
}

function flipJournalTo(nextIndex) {
  if (mobileJournal?.turning) return;
  const count = PORTFOLIO_DATA.projects.length;
  const wrapped = ((nextIndex % count) + count) % count;
  const dir = nextIndex >= selectedDeviceIndex ? 1 : -1;
  selectedDeviceIndex = wrapped;
  if (cabin) {
    const turned = cabin.turnJournalTo(wrapped);
    if (turned) audio.playPageFlip(dir);
  }
  mobileJournal?.turnTo(wrapped);
}

function renderLinksPanel() {
  panelKicker.textContent = 'Vintage Transceiver · Interactive Tuner';
  panelTitle.textContent = 'Shortwave Radio';

  const rows = PORTFOLIO_DATA.socials
    .map(
      (b) => `
      <a class="radio-row" data-tune-mhz="${parseFloat(b.freq)}" href="${esc(b.url)}" ${b.id === 'email' ? '' : 'target="_blank" rel="noopener noreferrer"'}>
        <div class="radio-left">
          <span class="radio-label">${esc(b.label)}</span>
          <span class="radio-handle">${esc(b.handle)}</span>
        </div>
        <span class="radio-freq">${esc(b.freq)}</span>
      </a>
    `
    )
    .join('');

  panelBody.innerHTML = `
    <div class="tuner-deck">
      <div class="tuner-top-row">
        <span id="tuner-mhz-readout" class="tuner-mhz">${targetRadioMhz.toFixed(1)} MHz</span>
        <span id="tuner-lock-badge" class="tuner-lock-badge">LOCK · EMAIL</span>
      </div>
      <canvas id="radio-tuner-canvas" class="tuner-canvas" width="360" height="84"></canvas>
      <input id="radio-freq-slider" class="tuner-slider" type="range" min="86.0" max="110.0" step="0.1" value="${targetRadioMhz.toFixed(1)}" aria-label="Tune shortwave frequency" />
      <div class="smeter-row">
        <span>S-METER</span>
        <div class="smeter-track"><div id="tuner-smeter-fill" class="smeter-fill"></div></div>
      </div>
    </div>

    <div class="radio-list">${rows}</div>
    <div class="webring-box">
      <div class="section-label">108.0 MHz · ${esc(PORTFOLIO_DATA.webring.name)}</div>
      <div class="webring-links">
        <a class="webring-btn" data-tune-mhz="108.0" href="${esc(PORTFOLIO_DATA.webring.prevUrl)}" target="_blank" rel="noopener noreferrer">← Prev</a>
        <a class="webring-btn" data-tune-mhz="108.0" href="${esc(PORTFOLIO_DATA.webring.homeUrl)}" target="_blank" rel="noopener noreferrer">OTU Ring</a>
        <a class="webring-btn" data-tune-mhz="108.0" href="${esc(PORTFOLIO_DATA.webring.nextUrl)}" target="_blank" rel="noopener noreferrer">Next →</a>
      </div>
    </div>
  `;

  // Continuous interactive shortwave band scrubbing
  const sliderEl = document.getElementById('radio-freq-slider');
  if (sliderEl) {
    sliderEl.addEventListener('input', () => {
      const mhz = Number(sliderEl.value);
      targetRadioMhz = mhz;
      currentRadioMhz = mhz;
      const { strength } = computeRadioSignal(mhz);
      if (cabin) cabin.setRadioFrequency(mhz, strength);
      if (!audio.enabled) setSound(true);
      const nowMs = performance.now();
      if (nowMs - lastScrubAudioTime > 55) {
        lastScrubAudioTime = nowMs;
        audio.playRadioScrub(mhz, strength);
      }
    });
  }

  // Hovering any frequency row smoothly tunes the 3D dial + plays real Freesound RF sweep audio
  panelBody.querySelectorAll('[data-tune-mhz]').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      const mhz = Number(el.getAttribute('data-tune-mhz'));
      if (Math.abs(mhz - targetRadioMhz) > 0.05) {
        tuneRadioTo(mhz, { playAudio: true });
      }
    });
  });
}

function renderTvPanel() {
  panelKicker.textContent = 'Cabin Study · Vintage CRT';
  panelTitle.textContent = 'Late-Night Anime';

  const chButtons = PORTFOLIO_DATA.crtChannels
    .map((c, idx) => {
      const sel = Boolean(crtTv) && idx === crtTv.channelIndex && crtTv.poweredOn;
      return `
      <button type="button" class="crt-ch-btn ${sel ? 'is-selected' : ''}" data-crt-idx="${idx}">
        <div class="crt-ch-meta">
          <span class="crt-ch-title">${esc(c.title)}</span>
          <span class="crt-ch-sub">${esc(c.subtitle)}</span>
        </div>
        <span class="crt-ch-tag">${esc(c.ch)}</span>
      </button>
    `;
    })
    .join('');

  panelBody.innerHTML = `
    <div class="crt-ch-list">${chButtons}</div>
    <div class="crt-dial-hint">
      Use the controls on the TV<br/>
      <strong>Top Knob</strong> · Switch Channels &nbsp;|&nbsp;
      <strong>Bottom Knob</strong> · ${crtTv?.muted !== false ? 'Audio Muted' : 'Audio On'} &nbsp;|&nbsp;
      <strong>Lower Button</strong> · ${crtTv?.poweredOn ? 'Power On' : 'Power Off'}
    </div>
  `;

  panelBody.querySelectorAll('[data-crt-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-crt-idx'));
      selectTvChannel(idx);
    });
  });
}

function selectTvChannel(idx) {
  if (!crtTv) {
    loadCrtTv().then(() => selectTvChannel(idx));
    return;
  }
  crtTv.setChannel(idx, { showOsd: true, withStatic: true });
  if (cabin) {
    cabin.setTvKnobState({
      channelIndex: crtTv.channelIndex,
      poweredOn: crtTv.poweredOn,
    });
  }
  audio.playTvKnobClick(true);
}

function toggleTvVolumeDial() {
  if (!crtTv) {
    loadCrtTv().then(() => toggleTvVolumeDial());
    return;
  }
  crtTv.toggleMute();
  if (cabin) {
    cabin.setTvKnobState({
      muted: crtTv.muted,
      poweredOn: crtTv.poweredOn,
    });
  }
  audio.playTvKnobClick(false);
  syncCassette();
}

function toggleTvPowerButton() {
  if (!crtTv) {
    loadCrtTv().then(() => toggleTvPowerButton());
    return;
  }
  const isOn = crtTv.togglePower();
  if (cabin) {
    cabin.setTvKnobState({ poweredOn: isOn });
  }
  audio.playTvPowerSwitch(isOn);
  syncCassette();
}

function selectBookshelfBook(bookId) {
  if (!cabin) return;
  const held = cabin.pickBook(bookId);
  audio.playBookShelf(Boolean(held));
}

function toggleInspectWorkPaper(workId) {
  if (!cabin) return;
  cabin.inspectWorkPaper(workId, {
    onUnpin: () => {
      audio.playPinPull();
      setTimeout(() => audio.playPaperTwist(1, 0.58), 110);
    },
    onRepin: () => {
      audio.playPaperTwist(-1, 0.5);
      audio.playPinPush();
    },
  });
}

function renderBookshelfPanel() {
  panelKicker.textContent = 'Cabin Library · Personal Shelf';
  panelTitle.textContent = 'Books & Manga';

  const catalog = cabin ? cabin.getBookshelfCatalog() : [];
  const held = cabin ? cabin.getInspectedBook() : null;

  const heldHtml = held
    ? `
      <div class="detail-spotlight" style="--accent:${esc(held.accent)}">
        <div class="detail-meta">
          <span>${esc(held.category)}</span>
          <span>${esc(held.publisher)}</span>
        </div>
        <h3 class="detail-title">${esc(held.title)}</h3>
        <div class="book-author-line">${esc(held.author)}</div>
        <p class="entry-desc">${esc(held.blurb)}</p>
        <button type="button" id="btn-book-return" class="world-btn">Put Back on Shelf · Esc</button>
      </div>
    `
    : `
      <p class="lead-copy">
        Click any spine on the bookshelf or pick a title below to pull it off the shelf and inspect the cover up close.
      </p>
    `;

  const renderGroup = (label, shelfNum) => {
    const items = catalog
      .filter((b) => b.shelf === shelfNum)
      .map((b) => {
        const isHeld = held && held.id === b.id;
        return `
          <button type="button" class="book-list-item ${isHeld ? 'is-selected' : ''}" data-book-id="${esc(b.id)}" style="--accent:${esc(b.accent)}">
            <span class="book-spine-swatch" style="background:${esc(b.spineBg)};border-color:${esc(b.accent)}"></span>
            <span class="book-item-meta">
              <span class="book-item-title">${esc(b.shortTitle)}</span>
              <span class="book-item-sub">${esc(b.author)}</span>
            </span>
            <span class="book-item-state">${isHeld ? 'HOLDING' : 'INSPECT'}</span>
          </button>
        `;
      })
      .join('');
    return `
      <div class="section-label">${label}</div>
      <div class="book-list">${items}</div>
    `;
  };

  panelBody.innerHTML = `
    ${heldHtml}
    ${renderGroup('Top Shelf · CS & Quant', 5)}
    ${renderGroup('Eye-Level · Manga & Anime', 4)}
  `;

  document.getElementById('btn-book-return')?.addEventListener('click', () => {
    selectBookshelfBook(null);
  });

  panelBody.querySelectorAll('[data-book-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectBookshelfBook(btn.getAttribute('data-book-id'));
    });
  });
}

// =========================================================================
// STATION NAVIGATION
// =========================================================================
function setStation(stationId, { silent = false } = {}) {
  if (!cabin) return;
  finishFlight?.();
  activeStation = stationId;
  if (usingComputer) {
    usingComputer = false;
    cabin.computer.screen.open('home');
  }
  frameDesk();
  lastInput = performance.now();

  const view = stationId === 'about' && flight ? 'aboutDesk' : stationId;
  const preset = cabin.cameraPresets[view] || cabin.cameraPresets.overview;
  camGoalPos.copy(preset.pos);
  camGoalTarget.copy(preset.target);

  navPills.forEach((pill) => {
    pill.classList.toggle('is-active', pill.getAttribute('data-station') === stationId);
  });

  if (stationId === 'tv') {
    if (crtTv) crtTv.setFocused(true);
    else loadCrtTv();
  } else {
    crtTv?.setFocused(false);
    if (crtTv && !crtTv.muted) {
      crtTv.setMuted(true, { showOsd: false });
      cabin.setTvKnobState({ muted: true });
    }
  }

  // Fade in live Freesound shortwave receiver static/scan ambiance while focused on 4 Contact
  const enteringRadio = stationId === 'links';
  if (cabin.setRadioInspectFocus) cabin.setRadioInspectFocus(enteringRadio);
  if (radioHud) radioHud.hidden = !enteringRadio;
  if (enteringRadio) {
    // Sweep smoothly into 88.5 MHz (Email) on entry so the needle glides & streams the first contact signal live!
    radioDisplayMhz = 86.4;
    streamStationId = null;
    streamLastKey = '';
    tuneRadioTo(88.5, { playAudio: !silent && audio.enabled });
    if (!silent) {
      setTimeout(() => {
        if (activeStation === 'links') audio.playPaperTwist(1, 0.62);
      }, 520);
    }
  }
  const { strength: radioStr } = computeRadioSignal(targetRadioMhz);
  audio.setRadioFocus(enteringRadio, targetRadioMhz, radioStr);

  // Gently bring the mantel clock ticking closer when zoomed in on the clock face
  audio.setClockFocus(stationId === 'clock');

  // Swing the leather engineering journal physically OPEN when entering 3 Projects, and close it when leaving!
  const openingJournal = stationId === 'projects';
  if (openingJournal && touchDevice && !mobileJournal) loadMobileJournal();
  mobileJournal?.show(openingJournal, selectedDeviceIndex);
  if (openingJournal) mobileJournal?.fit(cabin, OVERVIEW_BASE_FOV);
  cabin.setJournalOpen(openingJournal);
  if (openingJournal && !silent) audio.playPageFlip(1);

  // Pick up & tilt the physical cassette player toward the viewer when entering Cassette view, and set it back down when leaving!
  cabin.setCassettePickedUp(stationId === 'cassette');
  syncCassette();

  // Read the postcard wherever the visitor left it.
  const openingAbout = stationId === 'about';
  cabin.setAboutPostcardPicked(openingAbout, { showBack: true });
  if (openingAbout && !silent) audio.playPaperTwist(1);

  // Return any inspected book or work paper smoothly back when leaving their station
  if (stationId !== 'bookshelf' && cabin.getInspectedBook()) {
    cabin.pickBook(null);
  }
  if (stationId !== 'work' && cabin.getInspectedWorkPaper()) {
    cabin.inspectWorkPaper(null);
  }
  if (stationId !== 'work' && pendingBoardDrag) {
    finishBoardDrag();
  }
  overviewLookDrag = null;
  pinchStart = null;
  activeTouchPointers.clear();
  resetOverviewLook();

  if (hudAudioCorner) hudAudioCorner.hidden = stationId !== 'overview';
  if (overviewHint) overviewHint.hidden = stationId !== 'overview';

  if (stationId === 'overview') {
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (btnBack) btnBack.hidden = true;
    if (overviewHint) overviewHint.hidden = false;
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!silent) audio.playBackClick();
    return;
  }

  if (stationId === 'about') {
    // Full-screen propped-up vintage postcard pickup — no right-hand sidebar!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (stationId === 'links') {
    // Full-screen interactive shortwave radio + Sharpie frequency sheet + floating signal decoder — no sidebar!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('links');
    return;
  }

  if (stationId === 'bookshelf') {
    // Full-screen organic bookshelf exploration — no sidebar!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (stationId === 'work') {
    // Full-screen interactive detective corkboard — no right-hand sidebar!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(selectedWorkId);
    if (!silent) audio.playFocusChime('work');
    return;
  }

  if (stationId === 'projects') {
    // Full-screen picked-up journal view — no right-hand sidebar!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedMapNode(null);
    cabin.setSelectedDevice(selectedDeviceIndex);
    if (!silent) audio.playFocusChime('projects');
    return;
  }

  if (stationId === 'window') {
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (stationId === 'cassette') {
    // Keep the cassette player and the stack of tapes in view.
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (stationId === 'tv') {
    // Full-screen CRT TV view — no sidebar; user controls channel & power directly on the TV dials!
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (stationId === 'clock' || stationId === 'plaque') {
    // Inspect the mantel directly, without opening a panel or picking up the postcard.
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime(stationId);
    return;
  }

  if (stationId === 'photo') {
    inspectorPanel.classList.remove('is-open');
    inspectorPanel.setAttribute('aria-hidden', 'true');
    if (overviewHint) overviewHint.hidden = true;
    if (btnBack) btnBack.hidden = false;
    tooltipEl.classList.remove('is-visible');
    currentHoverMeta = null;
    cabin.setHoveredId(null);
    canvas.style.cursor = 'default';
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    if (!silent) audio.playFocusChime('about');
    return;
  }

  if (overviewHint) overviewHint.hidden = true;
  if (btnBack) btnBack.hidden = false;
  inspectorPanel.classList.add('is-open');
  inspectorPanel.setAttribute('aria-hidden', 'false');
  tooltipEl.classList.remove('is-visible');
  currentHoverMeta = null;
  cabin.setHoveredId(null);
  canvas.style.cursor = 'default';
  if (!silent) audio.playFocusChime(stationId);

  if (stationId === 'about') {
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    renderAboutPanel();
  } else if (stationId === 'work') {
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(selectedWorkId);
    renderWorkPanel();
  } else if (stationId === 'projects') {
    cabin.setSelectedMapNode(null);
    cabin.setSelectedDevice(selectedDeviceIndex);
    renderProjectsPanel();
  } else if (stationId === 'links') {
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    renderLinksPanel();
  } else if (stationId === 'tv') {
    cabin.setSelectedDevice(-1);
    cabin.setSelectedMapNode(null);
    renderTvPanel();
  }
}

// Autoplay can leave resume() pending until the first user gesture.
function soundIsPlaying() {
  return audio.enabled && audio.ctx?.state === 'running';
}

function updateSoundStatus() {
  const playing = soundIsPlaying();
  btnSound.classList.toggle('is-active', playing);
  btnSound.setAttribute('aria-pressed', String(playing));
  soundLabel.textContent = playing ? 'Sound On' : audio.enabled ? 'Play sound' : 'Sound Off';
}

// Keep the visitor's Play/Pause/Stop choice separate from temporarily
// putting down the deck or listening to the TV. All tape changes use this
// path too, including a tap on the stack from the room overview.
function syncCassette({ autoplay = false, pulseButton } = {}) {
  if (!cabin) return;
  const inRange = !pickupOnly || activeStation === 'cassette';
  const playing = audio.enabled && cassetteMode === 'play' && inRange;
  cabin.setCassetteTransport({ playing, paused: cassetteMode === 'pause', pulseButton });
  const audible = playing && !(crtTv?.poweredOn && !crtTv.muted);
  const tapeId = cabin.getLoadedTapeId();
  if (tapeId !== currentTape.id) {
    currentTape = getTapeById(tapeId);
    scPlayer.loadTrack(currentTape.url, audible, cassetteVolume(cabin.getCassetteLift()));
  } else if (audible && !scPlayer.shouldPlay) {
    scPlayer.play(autoplay ? audio.ctx : null);
  } else if (!audible && scPlayer.shouldPlay) {
    scPlayer.pause();
  }
}

function setSound(enabled, { autoplay = false } = {}) {
  if (enabled) audio.enable({ autoplay });
  else audio.disable();
  audio.ctx?.addEventListener('statechange', updateSoundStatus);
  updateSoundStatus();
  cassetteMode = enabled ? 'play' : 'stop';
  if (enabled && !realAudio) loadAudio().then(() => syncCassette({ autoplay }));
  else syncCassette({ autoplay, pulseButton: enabled ? undefined : 'stop' });
}

function handleCassetteButton(btn) {
  if (!cabin) return;
  if (btn === 'pause') {
    if (cassetteMode === 'stop') return;
    cassetteMode = cassetteMode === 'pause' ? 'play' : 'pause';
    audio.playCassetteButton(cassetteMode);
    syncCassette({ pulseButton: cassetteMode === 'pause' ? 'pause' : undefined });
  } else if (btn === 'stop') {
    cassetteMode = 'stop';
    audio.playCassetteButton('stop');
    syncCassette({ pulseButton: 'stop' });
  } else if (btn === 'play' || btn === 'next' || btn === 'prev') {
    if (btn === 'next') cabin.cycleNextTape();
    if (btn === 'prev') cabin.cyclePrevTape();
    if (!audio.enabled) setSound(true);
    cassetteMode = 'play';
    audio.playCassetteButton(btn === 'play' ? 'play' : 'skip');
    if (btn !== 'play') audio.playCassetteSwap();
    syncCassette({ pulseButton: btn });
  }
}

function switchCassetteTape(tapeId) {
  if (!cabin) return;
  const changed = cabin.selectTape(tapeId);
  if (!audio.enabled) setSound(true);
  cassetteMode = 'play';
  if (changed) audio.playCassetteSwap();
  else audio.playDeviceSelect();
  if (pickupOnly && activeStation !== 'cassette') setStation('cassette');
  else syncCassette();
}

function toggleSound() {
  setSound(!soundIsPlaying());
}

// Leave the button and M shortcut to toggleSound so one action can't
// both unlock audio and immediately mute it.
function resumeSound(event) {
  if (!audio.enabled || document.hidden || event.composedPath().includes(btnSound)) return;
  if (event.type === 'keydown' && (event.key === 'Escape' || event.key.toLowerCase() === 'm' ||
    event.metaKey || event.ctrlKey || event.altKey || event.repeat)) return;
  audio.activate();
  scPlayer.retryPlayback();
}
// A drag around the room can be the first interaction and may produce no click.
canvas.addEventListener('pointerup', resumeSound, true);
window.addEventListener('click', event => {
  if (event.target !== canvas || !soundIsPlaying()) resumeSound(event);
}, true);
window.addEventListener('keydown', resumeSound, true);

function tossFirewoodLog() {
  if (!cabin) return;
  showToast('Tossing firewood on the hearth...');
  cabin.triggerStokeFire({
    onImpact: () => {
      audio.playLogThud();
    },
    onFlare: () => {
      audio.playStokeBurst();
      showToast('Fresh log catching — fire flaring up!');
    },
  });
}

function syncLampsHud() {
  if (!cabin || !btnLantern || !lanternLabel) return;
  const count = cabin.getActiveLampCount();
  btnLantern.classList.toggle('is-active', count > 0);
  lanternLabel.textContent = count === 2 ? 'Lamps · On' : count === 1 ? 'Lamps · Dim' : 'Lamps · Off';
}

function toggleLamps() {
  if (!cabin) return;
  const next = cabin.getActiveLampCount() === 0;
  cabin.setLampsOn(next);
  syncLampsHud();
  audio.playLanternToggle(next);
  showToast(next ? 'Warm cabin lamps on' : 'Pure firelight & blue-hour snowlight');
}

function toggleDeskLamp() {
  if (!cabin) return;
  const next = !cabin.isDeskLampOn();
  cabin.setDeskLampOn(next);
  syncLampsHud();
  audio.playLanternToggle(next);
  if (currentHoverMeta?.id === 'desk-lamp') {
    tooltipEl.textContent = next ? 'DESK LAMP · SWITCH OFF' : 'DESK LAMP · SWITCH ON';
  }
  showToast(next ? 'Desk lamp switched on' : 'Desk lamp switched off');
}

function toggleLanternOnly() {
  if (!cabin) return;
  const next = !cabin.isLanternOn();
  cabin.setLanternOn(next);
  syncLampsHud();
  audio.playLanternToggle(next);
  if (currentHoverMeta?.id === 'lantern') {
    tooltipEl.textContent = next ? 'BRASS LANTERN · SWITCH OFF' : 'BRASS LANTERN · SWITCH ON';
  }
  showToast(next ? 'Brass oil lantern lit' : 'Brass oil lantern extinguished');
}

function toggleBlizzard() {
  if (!cabin) return;
  const next = !cabin.isBlizzard();
  cabin.setBlizzard(next);
  audio.setBlizzard(next);
  showToast(next ? 'Alpine blizzard rolling in' : 'Storm clearing to gentle snowfall');
}

// =========================================================================
// HUD LISTENERS & KEYBOARD CONTROLS
// =========================================================================
btnHome.addEventListener('click', () => {
  if (usingComputer || (!atDesk && activeStation === 'overview')) return changeView();
  if (activeStation !== 'overview') {
    setStation('overview');
  } else {
    resetOverviewLook();
  }
});
navPills.forEach((pill) => {
  pill.addEventListener('click', () => {
    const target = pill.getAttribute('data-station');
    setStation(activeStation === target ? 'overview' : target);
  });
});
btnBack?.addEventListener('click', () => setStation('overview'));
btnClosePanel.addEventListener('click', () => setStation('overview'));
btnLantern?.addEventListener('click', toggleLamps);
btnSound.addEventListener('click', toggleSound);
btnShelf.addEventListener('click', () => setStation('bookshelf'));
document.querySelector('.work-writing').addEventListener('click', () => {
  if (activeStation === 'work' && cabin?.getInspectedWorkPaper()) toggleInspectWorkPaper(null);
});
document.getElementById('btn-tv').addEventListener('click', () => setStation('tv'));

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();

  // Flip leather engineering journal pages with Left/Right arrows while in 3 Projects
  if (activeStation === 'projects') {
    if (key === 'arrowleft' || key === 'a') {
      e.preventDefault();
      flipJournalTo(selectedDeviceIndex - 1);
      return;
    }
    if (key === 'arrowright' || key === 'd') {
      e.preventDefault();
      flipJournalTo(selectedDeviceIndex + 1);
      return;
    }
  }

  // Fine-tune shortwave radio frequency with Left/Right arrows while in 4 Contact
  if (activeStation === 'links') {
    if (key === 'arrowleft' || key === 'a') {
      e.preventDefault();
      scrubRadioMhz(targetRadioMhz - 0.3, { playScrubAudio: true });
      return;
    }
    if (key === 'arrowright' || key === 'd') {
      e.preventDefault();
      scrubRadioMhz(targetRadioMhz + 0.3, { playScrubAudio: true });
      return;
    }
  }

  // Flip CRT TV channels with Left/Right arrows while focused on the TV
  if (activeStation === 'tv' && crtTv) {
    if (key === 'arrowleft' || key === '[') {
      e.preventDefault();
      selectTvChannel(crtTv.channelIndex - 1);
      return;
    }
    if (key === 'arrowright' || key === ']') {
      e.preventDefault();
      selectTvChannel(crtTv.channelIndex + 1);
      return;
    }
  }

  if (key === 'escape') {
    if (finishFlight) return finishFlight();
    if (cabin?.deskDetails?.sipping) return cabin.deskDetails.putDown();
    if (usingComputer) return changeView();
    if (activeStation === 'bookshelf' && cabin?.getInspectedBook()) {
      selectBookshelfBook(null);
    } else if (activeStation === 'work' && cabin?.getInspectedWorkPaper()) {
      toggleInspectWorkPaper(null);
    } else if (activeStation !== 'overview') {
      setStation('overview');
    }
  } else if (key === '1') {
    setStation('about');
  } else if (key === '2') {
    setStation('work');
  } else if (key === '3') {
    setStation('projects');
  } else if (key === '4') {
    setStation('links');
  } else if (key === 'l') {
    toggleLamps();
  } else if (key === 'm') {
    toggleSound();
  } else if (key === 'o') {
    setStation(activeStation === 'window' ? 'overview' : 'window');
  } else if (key === 'f' && cabin) {
    tossFirewoodLog();
  }
});

// =========================================================================
// RAYCASTING, HOVER TOOLTIP & DIRECT 3D CLICKING
// =========================================================================
const raycaster = new THREE.Raycaster();
let currentHoverMeta = null;
let pendingBoardDrag = null;
let radioDialDrag = null;
let overviewLookDrag = null;
const activeTouchPointers = new Map();
let pinchStart = null;
let tunerBarDragging = false;
const dragPlaneHit = new THREE.Vector3();

// Direct click/drag scrubbing on the glowing backlit analog frequency glass!
if (radioTunerCanvas) {
  const mhzFromTunerEvent = (e) => {
    const rect = radioTunerCanvas.getBoundingClientRect();
    const padRatioL = 28 / radioTunerCanvas.width;
    const padRatioR = 28 / radioTunerCanvas.width;
    const u = ((e.clientX - rect.left) / Math.max(1, rect.width) - padRatioL) / (1 - padRatioL - padRatioR);
    return 86 + Math.max(0, Math.min(1, u)) * 24;
  };
  radioTunerCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    tunerBarDragging = true;
    try {
      radioTunerCanvas.setPointerCapture(e.pointerId);
    } catch {}
    scrubRadioMhz(mhzFromTunerEvent(e), { playScrubAudio: true });
  });
  radioTunerCanvas.addEventListener('pointermove', (e) => {
    if (!tunerBarDragging) return;
    scrubRadioMhz(mhzFromTunerEvent(e), { playScrubAudio: true });
  });
  const endTunerBarDrag = () => {
    if (!tunerBarDragging) return;
    tunerBarDragging = false;
    snapRadioToNearestIfClose();
  };
  radioTunerCanvas.addEventListener('pointerup', endTunerBarDrag);
  radioTunerCanvas.addEventListener('pointercancel', endTunerBarDrag);
}

// Mouse-wheel: tune shortwave radio on 4 Contact, or gently zoom in/out on Cabin Overview!
canvas.addEventListener(
  'wheel',
  (e) => {
    if (activeStation === 'links') {
      e.preventDefault();
      const delta = Math.sign(e.deltaY || e.deltaX) * 0.25;
      scrubRadioMhz(targetRadioMhz + delta, { playScrubAudio: true });
      return;
    }
    if (activeStation === 'overview') {
      e.preventDefault();
      const raw = e.deltaY;
      if (!raw) return;
      // Works smoothly for both macOS trackpad scroll/pinch and notched mouse wheels
      const step = Math.min(0.14, Math.abs(raw) * (e.ctrlKey ? 0.008 : 0.0014));
      overviewZoomGoal += -Math.sign(raw) * step;
      clampOverviewLook();
    }
  },
  { passive: false }
);

function finishBoardDrag() {
  if (!pendingBoardDrag) return false;
  const wasDragging = pendingBoardDrag.active;
  pendingBoardDrag = null;
  if (wasDragging && cabin) {
    cabin.boardEndDrag({
      onPinPush: (hasPin) => {
        if (hasPin) audio.playPinPush();
        else audio.playPaperTwist(-1);
      },
    });
    canvas.style.cursor = 'grab';
  }
  return wasDragging;
}

function updatePointer(e) {
  // The phone keyboard shifts the game canvas above the visible bottom edge.
  const top = canvas.style.translate ? canvas.getBoundingClientRect().top : 0;
  pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -((e.clientY - top) / window.innerHeight) * 2 + 1;
}

function findInteractiveMeta(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData && cur.userData.interactive) return cur.userData.interactive;
    cur = cur.parent;
  }
  return null;
}

// Use the same nearest surface for hover and activation. A solid surface
// without an action (such as the desk) blocks everything behind it.
function pickScene() {
  raycaster.setFromCamera(pointerNdc, camera);
  const [hit] = raycaster.intersectObjects(cabin.interactiveTargets, true);
  if (!hit) return null;
  const meta = findInteractiveMeta(hit.object);
  return meta ? { meta, uv: hit.uv } : null;
}

canvas.addEventListener('pointermove', (e) => {
  pointerOnCanvas = e.pointerType !== 'touch';
  pointerClientX = e.clientX;
  pointerClientY = e.clientY;
  updatePointer(e);

  // Two-finger touchscreen pinch-to-zoom on Overview
  if (e.pointerType === 'touch' && activeTouchPointers.has(e.pointerId)) {
    activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeStation === 'overview' && activeTouchPointers.size === 2 && pinchStart) {
      const pts = Array.from(activeTouchPointers.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = curDist / Math.max(20, pinchStart.dist);
      overviewZoomGoal = pinchStart.startZoom + (ratio - 1) * 0.85;
      clampOverviewLook();
      return;
    }
  }

  // Smooth clamped drag-to-look around the cabin on Overview (far-left photo to right-wall pinboard)
  if (overviewLookDrag && activeStation === 'overview' && e.pointerId === overviewLookDrag.pointerId) {
    const dx = e.clientX - overviewLookDrag.startX;
    const dy = e.clientY - overviewLookDrag.startY;
    if (!overviewLookDrag.moved && Math.hypot(dx, dy) > 6) {
      overviewLookDrag.moved = true;
      tooltipEl.classList.remove('is-visible');
      currentHoverMeta = null;
      if (cabin) cabin.setHoveredId(null);
      canvas.style.cursor = 'grabbing';
    }
    if (overviewLookDrag.moved) {
      if (atDesk) {
        if (!usingComputer) {
          const width = THREE.MathUtils.clamp(camera.aspect, .72, .95);
          deskPan = THREE.MathUtils.clamp(overviewLookDrag.startDeskPan - dx / window.innerWidth * width, -.62, .96);
        }
        return;
      }
      const lim = getOverviewLookLimits(overviewZoomGoal);
      const yawScale = (lim.halfHFov * 1.95) / Math.max(320, window.innerWidth);
      const pitchScale = (lim.halfVFov * 1.65) / Math.max(320, window.innerHeight);
      overviewYawGoal = overviewLookDrag.startYaw - dx * yawScale;
      overviewPitchGoal = overviewLookDrag.startPitch + dy * pitchScale;
      clampOverviewLook();
      canvas.style.cursor = 'grabbing';
    }
    return;
  }

  if (radioDialDrag && activeStation === 'links') {
    const dx = e.clientX - radioDialDrag.startX;
    const dy = e.clientY - radioDialDrag.startY;
    if (Math.hypot(dx, dy) > 3) radioDialDrag.moved = true;
    scrubRadioMhz(radioDialDrag.startMhz + dx * 0.045 - dy * 0.035, { playScrubAudio: true });
    canvas.style.cursor = 'ew-resize';
    return;
  }

  if (pendingBoardDrag && cabin && activeStation === 'work') {
    const moved = Math.hypot(e.clientX - pendingBoardDrag.startX, e.clientY - pendingBoardDrag.startY);
    if (!pendingBoardDrag.active && moved > 5) {
      pendingBoardDrag.active = true;
      raycaster.setFromCamera(pointerNdc, camera);
      const plane = cabin.getBoardDragPlane();
      if (raycaster.ray.intersectPlane(plane, dragPlaneHit)) {
        cabin.boardBeginDrag(pendingBoardDrag.itemId, dragPlaneHit);
        if (pendingBoardDrag.hasPin) audio.playPinPull();
        else audio.playPaperTwist(1);
        tooltipEl.classList.remove('is-visible');
        currentHoverMeta = null;
        canvas.style.cursor = 'grabbing';
      }
    }
    if (pendingBoardDrag.active) {
      raycaster.setFromCamera(pointerNdc, camera);
      const plane = cabin.getBoardDragPlane();
      if (raycaster.ray.intersectPlane(plane, dragPlaneHit)) {
        cabin.boardDragTo(dragPlaneHit);
      }
    }
  }
});

canvas.addEventListener('pointerleave', () => {
  pointerOnCanvas = false;
  if (!pendingBoardDrag?.active) {
    currentHoverMeta = null;
    if (cabin) cabin.setHoveredId(null);
    tooltipEl.classList.remove('is-visible');
    canvas.style.cursor = 'default';
  }
});

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
  if (!cabin) return;

  if (e.pointerType === 'touch') {
    activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeStation === 'overview' && activeTouchPointers.size >= 2) {
      overviewLookDrag = null;
      const pts = Array.from(activeTouchPointers.values());
      pinchStart = {
        dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
        startZoom: overviewZoomGoal,
      };
      return;
    }
  }

  if (e.button !== 0 && e.pointerType !== 'touch') return;

  // Overview: allow dragging anywhere on the canvas to look around the cabin (short clicks still open objects!)
  if (activeStation === 'overview') {
    updatePointer(e);
    overviewLookDrag = {
      pointerId: e.pointerId,
      // A few pixels of finger drift or camera easing must not swap the target.
      selection: pickScene(),
      startX: e.clientX,
      startY: e.clientY,
      startYaw: overviewYawGoal,
      startDeskPan: deskPan,
      startPitch: overviewPitchGoal,
      moved: false,
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    return;
  }

  if (activeStation === 'links') {
    updatePointer(e);
    if (pickScene()?.meta.actionType === 'radio-dial') {
      radioDialDrag = { startX: e.clientX, startY: e.clientY, startMhz: targetRadioMhz, moved: false };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
      canvas.style.cursor = 'ew-resize';
    }
    return;
  }
  if (activeStation !== 'work') return;
  if (cabin.getInspectedWorkPaper()) return;
  updatePointer(e);
  const meta = pickScene()?.meta;
  if (meta && (meta.actionType === 'work-pin' || meta.actionType === 'work-sticky')) {
    const hasPin = meta.actionType === 'work-pin';
    const itemId = hasPin ? meta.workId : meta.stickyId;
    pendingBoardDrag = { itemId, hasPin, startX: e.clientX, startY: e.clientY, active: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
  }
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') {
    activeTouchPointers.delete(e.pointerId);
    if (activeTouchPointers.size < 2) pinchStart = null;
  }
  if (overviewLookDrag && e.pointerId === overviewLookDrag.pointerId) {
    overviewLookDrag = null;
    if (activeStation === 'overview') {
      canvas.style.cursor = currentHoverMeta ? 'pointer' : 'grab';
    }
  }
  if (radioDialDrag) {
    radioDialDrag = null;
    snapRadioToNearestIfClose();
    canvas.style.cursor = 'default';
  }
  if (pendingBoardDrag?.active) {
    finishBoardDrag();
  }
});

window.addEventListener('pointercancel', (e) => {
  activeTouchPointers.delete(e.pointerId);
  if (activeTouchPointers.size < 2) pinchStart = null;
  if (overviewLookDrag && e.pointerId === overviewLookDrag.pointerId) {
    overviewLookDrag = null;
    if (activeStation === 'overview') canvas.style.cursor = 'grab';
  }
});

window.addEventListener('blur', () => {
  overviewLookDrag = null;
  pinchStart = null;
  activeTouchPointers.clear();
  if (radioDialDrag) radioDialDrag = null;
  if (pendingBoardDrag) finishBoardDrag();
});

canvas.addEventListener('pointerup', (e) => {
  if (!cabin || (e.pointerType !== 'touch' && e.button !== 0)) return;
  if (e.pointerType === 'touch') {
    activeTouchPointers.delete(e.pointerId);
    if (activeTouchPointers.size < 2) pinchStart = null;
  }
  const press = overviewLookDrag;
  if (activeStation === 'overview') {
    // A cancelled gesture or a pinch has no single object to activate.
    if (!press || e.pointerId !== press.pointerId) return;
    overviewLookDrag = null;
    canvas.style.cursor = currentHoverMeta ? 'pointer' : 'grab';
    if (press.moved) return;
  }
  if (radioDialDrag) {
    const didMove = radioDialDrag.moved;
    radioDialDrag = null;
    snapRadioToNearestIfClose();
    canvas.style.cursor = 'default';
    if (didMove) return;
  }
  if (pendingBoardDrag) {
    const wasDrag = finishBoardDrag();
    if (wasDrag) return;
  }
  if (finishFlight) return playLanding();
  if (cabin.deskDetails?.sipping) return;
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8) return;

  // Mobile journal actions live on the paper. Tapping the surrounding desk
  // should never activate the desktop page or link hitboxes underneath.
  if (mobileJournal && activeStation === 'projects') {
    setStation('overview');
    return;
  }

  // If currently holding a flipped work experience sheet up close, clicking anywhere pins it cleanly back on the board!
  if (activeStation === 'work' && cabin.getInspectedWorkPaper()) {
    toggleInspectWorkPaper(null);
    return;
  }

  updatePointer(e);
  const selection = press ? press.selection : pickScene();
  const meta = selection?.meta;
  if (usingComputer && !meta?.display) {
    changeView();
    return;
  }
  if (!meta) {
    if (activeStation === 'bookshelf') {
      if (cabin.getInspectedBook()) selectBookshelfBook(null);
      else setStation('overview');
    } else if (activeStation !== 'overview') {
      setStation('overview');
    }
    return;
  }

  // Click outside a close-up to return to the room.
  if (activeStation === 'window') {
    setStation('overview');
    return;
  }
  if (activeStation === 'photo' && meta.id !== 'wall-photo') {
    setStation('overview');
    return;
  }
  const mantel = meta.station === 'clock' || meta.station === 'plaque';
  if (activeStation === 'clock' || activeStation === 'plaque') {
    if (meta.station !== activeStation) setStation(mantel ? meta.station : 'overview');
    return;
  }
  if (activeStation === 'tv') {
    const isOnTv =
      meta.id === 'cabin-tv' ||
      meta.actionType === 'tv-channel-knob' ||
      meta.actionType === 'tv-volume-knob' ||
      meta.actionType === 'tv-power-btn';
    if (!isOnTv) {
      setStation('overview');
      return;
    }
  }
  if (activeStation === 'links') {
    const isOnRadio =
      meta.id === 'radio' ||
      meta.id === 'radio-sheet' ||
      meta.actionType === 'radio-dial' ||
      meta.actionType === 'radio-freq-preset' ||
      meta.actionType === 'morse-tap';
    if (!isOnRadio) {
      setStation('overview');
      return;
    }
  }

  // Flip the held postcard, or put it down to inspect the mantel.
  if (activeStation === 'about') {
    if (meta.actionType === 'about-postcard') {
      const showingBack = cabin.toggleAboutPostcardFlip();
      audio.playPaperTwist(showingBack ? 1 : -1);
      return;
    }
    setStation(mantel ? meta.station : 'overview');
    return;
  }

  // From across the room the keys and loaded tape are part of one touch target.
  if (touchDevice && activeStation === 'overview' &&
      (meta.actionType === 'cassette-btn' ||
       (meta.actionType === 'cassette-tape' && meta.tapeId === cabin.getLoadedTapeId()))) {
    setStation('cassette');
    return;
  }

  // While holding the picked-up cassette player, clicking anywhere outside the player, its buttons, or the cassette stack sets it back down!
  if (activeStation === 'cassette') {
    const isOnCassette =
      meta.actionType === 'cassette-btn' ||
      meta.actionType === 'cassette-tape' ||
      meta.id === 'cassette-deck';
    if (!isOnCassette) {
      setStation('overview');
      return;
    }
    if (meta.id === 'cassette-deck') return;
  }

  // While the journal is picked up & open in 3 Projects, clicking anywhere outside the book itself returns to the cabin!
  if (activeStation === 'projects') {
    const isOnBook =
      meta.actionType === 'journal-link' ||
      meta.actionType === 'journal-prev' ||
      meta.actionType === 'journal-next' ||
      meta.id === 'journal-cover';
    if (!isOnBook) {
      setStation('overview');
      return;
    }
    if (meta.id === 'journal-cover') return;
  }

  if (meta.actionType === 'notion-figure') return pickUpFigure();
  if (meta.actionType === 'draft') return readDraft(meta.draftIndex);
  if (meta.actionType === 'todo') return readTodo();
  if (meta.actionType === 'cocoa') return takeSip();
  if (meta.actionType === 'computer') {
    const key = meta.display && selection.uv ? cabin.computer.screen.hit(selection.uv)?.key : meta.command;
    if (usingComputer && !key) return changeView();
    openMonitor(key);
    return;
  }
  if (meta.actionType === 'station') {
    if (meta.station === 'window' && activeStation === 'window') return;
    if (meta.station === 'work' && activeStation === 'work') return;
    if (meta.station === 'tv' && activeStation === 'tv') return;
    if (meta.station === 'links' && activeStation === 'links') return;
    if (meta.station === 'bookshelf' && activeStation === 'bookshelf') {
      if (cabin.getInspectedBook()) selectBookshelfBook(null);
      return;
    }
    setStation(meta.station);
  } else if (meta.actionType === 'replay') {
    setStation('overview', { silent: true });
    resetOverviewLook();
    showWelcome(true);
    cabin.computer.lift(0);
    cabin.computer.brightness(0);
  } else if (meta.actionType === 'about-postcard') {
    if (activeStation !== 'about') {
      setStation('about');
    } else {
      const showingBack = cabin.toggleAboutPostcardFlip();
      audio.playPaperTwist(showingBack ? 1 : -1);
    }
  } else if (meta.actionType === 'pick-book') {
    if (activeStation !== 'bookshelf') {
      setStation('bookshelf');
    } else {
      selectBookshelfBook(meta.bookId);
    }
  } else if (meta.actionType === 'journal-link') {
    if (activeStation !== 'projects') {
      setStation('projects');
    } else {
      const proj = PORTFOLIO_DATA.projects[selectedDeviceIndex] || PORTFOLIO_DATA.projects[0];
      if (proj?.url) {
        audio.playDeviceSelect();
        window.open(proj.url, '_blank', 'noopener,noreferrer');
      }
    }
  } else if (meta.actionType === 'journal-prev') {
    if (activeStation !== 'projects') {
      setStation('projects');
    } else {
      flipJournalTo(selectedDeviceIndex - 1);
    }
  } else if (meta.actionType === 'journal-next') {
    if (activeStation !== 'projects') {
      setStation('projects');
    } else {
      flipJournalTo(selectedDeviceIndex + 1);
    }
  } else if (meta.actionType === 'cassette-btn') {
    handleCassetteButton(meta.btn);
  } else if (meta.actionType === 'cassette-tape') {
    if (meta.tapeId === cabin.getLoadedTapeId()) {
      handleCassetteButton('next');
    } else {
      switchCassetteTape(meta.tapeId);
    }
  } else if (meta.actionType === 'project-device') {
    selectedDeviceIndex = meta.projectIndex;
    if (activeStation !== 'projects') setStation('projects');
    else {
      cabin.setSelectedDevice(selectedDeviceIndex);
      audio.playDeviceSelect();
      renderProjectsPanel();
    }
  } else if (meta.actionType === 'work-pin') {
    selectedWorkId = meta.workId;
    if (activeStation !== 'work') {
      setStation('work');
    } else {
      cabin.setSelectedMapNode(selectedWorkId);
      toggleInspectWorkPaper(meta.workId);
    }
  } else if (meta.actionType === 'tv-channel-knob') {
    if (crtTv) selectTvChannel(crtTv.channelIndex + 1);
    else loadCrtTv().then(tv => selectTvChannel(tv.channelIndex + 1));
  } else if (meta.actionType === 'tv-volume-knob') {
    toggleTvVolumeDial();
  } else if (meta.actionType === 'tv-power-btn') {
    toggleTvPowerButton();
  } else if (meta.actionType === 'stoke') {
    tossFirewoodLog();
  } else if (meta.actionType === 'lantern') {
    toggleLanternOnly();
  } else if (meta.actionType === 'desk-lamp') {
    toggleDeskLamp();
  } else if (meta.actionType === 'radio-freq-preset') {
    if (activeStation !== 'links') {
      setStation('links');
    }
    tuneRadioTo(meta.mhz, { playAudio: true });
  } else if (meta.actionType === 'radio-dial') {
    if (activeStation !== 'links') {
      setStation('links');
    } else {
      // Short click on the 3D metal tuning wheel hops cleanly to the next live station!
      const curIdx = ALL_RADIO_STATIONS.findIndex((s) => Math.abs(s.mhz - targetRadioMhz) <= 0.55);
      const nextSt = ALL_RADIO_STATIONS[(curIdx + 1) % ALL_RADIO_STATIONS.length];
      if (nextSt) tuneRadioTo(nextSt.mhz, { playAudio: true });
    }
  } else if (meta.actionType === 'morse-tap') {
    if (!audio.enabled) setSound(true);
    cabin.setMorseKeyPressed(true);
    audio.playMorseTap(0.11);
    setTimeout(() => cabin.setMorseKeyPressed(false), 120);
    showToast('CW Telegraph Key · 720 Hz');
  } else if (meta.actionType === 'clock') {
    const timeStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    audio.playFocusChime('about');
    showToast(`Local Cabin Time · ${timeStr}`);
  } else if (meta.actionType === 'blizzard') {
    toggleBlizzard();
  } else if (meta.actionType === 'easter-egg') {
    if (meta.eggId === 'anime-shelf') {
      showToast('Top shelf: Fate/stay night (UBW), Fate/strange Fake & Hellsing');
    } else if (meta.eggId === 'gamepad-rank') {
      showToast('Late-night queue: League of Legends · Valorant · Marvel Rivals');
    } else if (meta.eggId === 'raptors-frame') {
      showToast('We The North · Hiking, Basketball, Soccer, Skiing, Badminton & Table Tennis');
    }
  }
});

// =========================================================================
// ASYNC SCENE INIT & ANIMATION LOOP
// =========================================================================
let elapsed = 0;
let previousTime;
let lastHoverCheck = -Infinity;
const desiredPos = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();

// Keep the fire and snow moving at rest. Raise the frame budget during interaction.
let lastInput = -Infinity;
let lastFrame = -Infinity;
for (const event of ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel']) {
  window.addEventListener(event, () => { lastInput = performance.now(); }, { passive: true });
}

let contextLost = false;
let onFirstFrame;
canvas.addEventListener('webglcontextlost', () => {
  figureViewer?.putDown();
  cabin?.deskDetails?.putDown();
  todoView.close();
  cabin?.deskDetails?.drafts.reset();
  finishFlight?.();
  contextLost = true;
  crtTv?.setVisibility(0);
  // Detach Three's disposal callbacks while they still belong to the lost
  // context. A later detail eviction must only release handles from the
  // restored context. The CPU sources remain ready for the next upload.
  const textures = new Set([scene.environment]);
  scene.traverse(object => {
    if (object.shadow) object.shadow.dispose();
    if (!object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      for (const uniform of Object.values(material.uniforms || {})) {
        if (uniform.value?.isTexture) textures.add(uniform.value);
      }
    }
  });
  for (const texture of textures) texture?.dispose();
  cabin?.releasePageTextures();
  composer.readBuffer.dispose();
  bloomPass.renderTargetBright.dispose();
  for (const target of [...bloomPass.renderTargetsHorizontal, ...bloomPass.renderTargetsVertical]) {
    target.dispose();
  }
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  renderer.shadowMap.needsUpdate = true;
  lastFrame = -Infinity;
  previousTime = undefined;
});

// Each value is the minimum width / height of the original shot that
// contains all of its controls. Preserve desktop framing on wider displays.
const stationAspect = {
  work: 1.08, projects: touchDevice ? null : 1.42, tv: 0.96, cassette: 1.24, photo: 1.3, clock: 0.86, plaque: 1.3,
};
function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden || contextLost) return;
  const interacting = (!!finishFlight && !waitingForLanding) || cabin.deskDetails?.sipping ||
    (draftView.open && !noteBackgroundReady) || now - lastInput < 1500;
  const interval = 1000 / (interacting ? 60 : 24);
  const delta = now - lastFrame;
  if (delta < interval - 0.5) return;
  lastFrame = now - (delta > 2 * interval ? 0 : Math.max(0, delta - interval));

  if (!onFirstFrame) cabin.attachReadyModels();
  if (touchDevice && btnShelf.disabled && cabin.getBookshelfCatalog().length) {
    btnShelf.disabled = false;
  }
  const deltaSeconds = Math.max(0, now - (previousTime ?? now)) / 1000;
  const dt = Math.min(deltaSeconds, 0.05);
  previousTime = now;
  // Once the paper has left the desk, the blurred scene behind it can rest.
  const reading = todoView.open || (draftView.open && draftView.classList.contains('reading'));
  if (reading && noteBackgroundReady && !onFirstFrame) return;
  noteBackgroundReady = reading;
  elapsed += deltaSeconds;

  pointerSmooth.x += ((touchDevice ? 0 : pointerNdc.x) - pointerSmooth.x) * Math.min(1, dt * 4.5);
  pointerSmooth.y += ((touchDevice ? 0 : pointerNdc.y) - pointerSmooth.y) * Math.min(1, dt * 4.5);

  const ease = 1 - Math.exp(-dt * 6.2);
  const mobileCassette = touchDevice && activeStation === 'cassette'
    ? cabin.frameMobileCassette(camera.aspect < 1, ease) : null;
  desiredPos.copy(mobileCassette?.pos ?? camGoalPos);
  desiredTarget.copy(mobileCassette?.target ?? camGoalTarget);

  if (activeStation === 'overview' && atDesk && !root.classList.contains('welcoming')) {
    const dst = cabin.computer.view(camera.aspect, usingComputer);
    desiredPos.copy(dst.pos);
    desiredTarget.copy(dst.target);
    if (!usingComputer) {
      desiredPos.addScaledVector(cabin.computer.right, deskPan);
      desiredTarget.addScaledVector(cabin.computer.right, deskPan);
      desiredPos.x += pointerSmooth.x * 0.022;
      desiredPos.y += pointerSmooth.y * 0.012;
    }
  } else if (activeStation === 'overview') {
    const lookEase = 1 - Math.exp(-dt * 8.5);
    overviewYawCurr += (overviewYawGoal - overviewYawCurr) * lookEase;
    overviewPitchCurr += (overviewPitchGoal - overviewPitchCurr) * lookEase;
    overviewZoomCurr += (overviewZoomGoal - overviewZoomCurr) * lookEase;

    const { basePos, dist, baseAz, basePitch } = getOverviewBaseSpherical();
    const parallaxScale = (overviewLookDrag?.moved ? 0 : 1) * (1 - overviewZoomCurr * 0.55);
    const az = baseAz + overviewYawCurr + pointerSmooth.x * 0.032 * parallaxScale;
    const pitch = basePitch + overviewPitchCurr + pointerSmooth.y * 0.018 * parallaxScale;

    const dirX = Math.sin(az) * Math.cos(pitch);
    const dirY = Math.sin(pitch);
    const dirZ = -Math.cos(az) * Math.cos(pitch);

    // Subtle dolly forward along look direction as the user zooms in, keeping exact original framing at zoom = 0
    const dolly = overviewZoomCurr * OVERVIEW_MAX_DOLLY;
    desiredPos.set(
      basePos.x + dirX * dolly + pointerSmooth.x * 0.16 * parallaxScale,
      basePos.y + dirY * dolly + pointerSmooth.y * 0.08 * parallaxScale + Math.sin(elapsed * 0.45) * 0.012,
      basePos.z + dirZ * dolly
    );
    desiredTarget.set(
      basePos.x + dirX * dist,
      basePos.y + dirY * dist,
      basePos.z + dirZ * dist
    );
  } else if (activeStation === 'window') {
    // Generous smooth look-around while gazing out the snowy cabin window
    desiredPos.x += pointerSmooth.x * 0.14;
    desiredPos.y += pointerSmooth.y * 0.08;
    desiredTarget.x += pointerSmooth.x * 0.95;
    desiredTarget.y += pointerSmooth.y * 0.48;
  } else if (activeStation === 'photo') {
    // Subtle intimate gallery look-around while inspecting the framed digicam photo & carved frame
    desiredPos.z += pointerSmooth.x * 0.14;
    desiredPos.y += pointerSmooth.y * 0.09;
    desiredTarget.z += pointerSmooth.x * 0.18;
    desiredTarget.y += pointerSmooth.y * 0.12;
  } else if (activeStation === 'projects' || activeStation === 'cassette' || activeStation === 'about' || (activeStation === 'links' && !radioDialDrag)) {
    // Super subtle parallax so picked-up journal, cassette player, About postcard & radio sheet stay rock-steady
    desiredPos.x += pointerSmooth.x * 0.014;
    desiredPos.y += pointerSmooth.y * 0.01;
  } else if ((activeStation === 'work' && (cabin?.isBoardDragging() || cabin?.getInspectedWorkPaper())) || (activeStation === 'links' && radioDialDrag)) {
    // Keep camera rock-steady while dragging papers, reading a flipped sheet, or turning the 3D radio dial
  } else {
    desiredPos.x += pointerSmooth.x * 0.035;
    desiredPos.y += pointerSmooth.y * 0.02;
  }

  // The interactive books occupy the upper left of the cabinet. On phones
  // use the width for their spines, leaving the decorative volumes to the side.
  if (activeStation === 'bookshelf' && camera.aspect < 1) {
    const amount = 1 - THREE.MathUtils.smoothstep(camera.aspect, 0.55, 1);
    desiredPos.lerp(cabin.cameraPresets.bookshelfPortrait.pos, amount);
    desiredTarget.lerp(cabin.cameraPresets.bookshelfPortrait.target, amount);
  }
  if (activeStation === 'links' && camera.aspect < 1.35) {
    desiredPos.lerp(cabin.cameraPresets.radioPortrait.pos, 1 - THREE.MathUtils.smoothstep(camera.aspect, 1, 1.35));
    desiredTarget.lerp(cabin.cameraPresets.radioPortrait.target, 1 - THREE.MathUtils.smoothstep(camera.aspect, 1, 1.35));
  }

  camCurrentPos.lerp(desiredPos, ease);
  camCurrentTarget.lerp(desiredTarget, ease);
  camera.position.copy(camCurrentPos);
  camera.lookAt(camCurrentTarget);

  // Smooth optical FOV zoom on overview (always returns cleanly to 45° for curated stations)
  const targetFov =
    activeStation === 'overview' && !atDesk
      ? THREE.MathUtils.lerp(OVERVIEW_BASE_FOV, OVERVIEW_MIN_FOV, overviewZoomCurr)
      : OVERVIEW_BASE_FOV;
  const fitAspect = activeStation === 'links' ? (camera.aspect < 1.1 ? 0.92 : 1.58)
    : activeStation === 'bookshelf' ? 0.43 : stationAspect[activeStation];
  let zoom = fitAspect ? Math.min(1, camera.aspect / fitAspect) : 1;
  if (mobileCassette) {
    // Leave space for the navigation on short phones and the keys on narrow ones.
    zoom = camera.aspect < 1 ? Math.min(1.14, camera.aspect * 2.6, viewportHeight / 520) : 1.33;
  } else if (viewportHeight <= 480 && fitAspect) zoom *= 0.88;
  if (Math.abs(camera.fov - targetFov) > 0.015 || camera.zoom !== zoom) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8.5);
    camera.zoom = Math.abs(camera.zoom - zoom) < 0.001 ? zoom : THREE.MathUtils.lerp(camera.zoom, zoom, ease);
    camera.updateProjectionMatrix();
  }

  if (!finishFlight && !root.classList.contains('welcoming')) {
    if (!flight && activeStation === 'overview') prepareDesk(false);
    cabin.computer.lift(1);
    cabin.computer.brightness(1);
  }
  if (finishFlight) {
    flight.update(waitingForLanding ? 0 : dt);
    if (flight.landed) finishFlight();
  }
  camera.updateMatrixWorld();
  // Only throttle passive hover after the camera settles.
  if (!finishFlight && !draftView.open && !cabin.deskDetails?.sipping && pointerOnCanvas && (interacting || now - lastHoverCheck >= 100) &&
      !cabin.isBoardDragging() && !radioDialDrag && !overviewLookDrag?.moved) {
    lastHoverCheck = now;
    const selection = pickScene();
    let hitMeta = selection?.meta;
    if (hitMeta?.display) {
      const item = cabin.computer.screen.hit(selection.uv);
      const label = item?.label.toUpperCase() || (usingComputer ? 'BACK TO DESK' : 'OPEN DESKTOP');
      hitMeta = { ...hitMeta, label, shortcut: item };
    }
    if (hitMeta && hitMeta.actionType === 'pick-book' && activeStation !== 'bookshelf') {
      hitMeta = {
        id: 'cabin-bookshelf',
        label: 'CABIN BOOKSHELF · BROWSE LIBRARY',
        actionType: 'station',
        station: 'bookshelf',
      };
    }
    if (
      hitMeta &&
      ((hitMeta.id === 'forest-window' && activeStation === 'window') ||
        (hitMeta.id === 'cabin-tv' && activeStation === 'tv') ||
        (hitMeta.id === 'wall-photo' && activeStation === 'photo') ||
        (hitMeta.id === 'cabin-bookshelf' && activeStation === 'bookshelf') ||
        (hitMeta.id === 'work-board' && activeStation === 'work') ||
        (hitMeta.id === 'cassette-deck' && activeStation === 'cassette') ||
        ((activeStation === 'clock' || activeStation === 'plaque') && hitMeta.station === activeStation) ||
        ((hitMeta.id === 'radio' || hitMeta.id === 'radio-sheet') && activeStation === 'links') ||
        (hitMeta.id === 'journal-cover' && activeStation === 'projects'))
    ) {
      hitMeta = null;
    }
    if (hitMeta && hitMeta.actionType === 'journal-link') {
      const proj = PORTFOLIO_DATA.projects[selectedDeviceIndex] || PORTFOLIO_DATA.projects[0];
      if (proj) {
        hitMeta = { ...hitMeta, label: `OPEN ${(proj.linkKind || 'PROJECT LINK').toUpperCase()} ↗` };
      }
    }
    if (hitMeta && hitMeta.actionType === 'pick-book') {
      const heldBook = cabin.getInspectedBook();
      if (heldBook && heldBook.id === hitMeta.bookId) {
        hitMeta = { ...hitMeta, label: `${heldBook.shortTitle.toUpperCase()} · PUT BACK ON SHELF` };
      }
    }
    if (hitMeta && hitMeta.actionType === 'tv-volume-knob') {
      hitMeta = {
        ...hitMeta,
        label: crtTv?.muted !== false ? 'VOLUME DIAL · TURN TV AUDIO ON' : 'VOLUME DIAL · MUTE TV AUDIO',
      };
    } else if (hitMeta && hitMeta.actionType === 'tv-power-btn') {
      hitMeta = {
        ...hitMeta,
        label: crtTv?.poweredOn ? 'TV POWER · TURN OFF' : 'TV POWER · TURN ON',
      };
    }

    if (hitMeta && hitMeta.actionType === 'about-postcard' && activeStation === 'about') {
      hitMeta = {
        ...hitMeta,
        label: cabin.isAboutPostcardShowingBack()
          ? 'POSTCARD · CLICK TO FLIP TO FRONT PHOTO'
          : 'POSTCARD · CLICK TO FLIP TO BIO',
      };
    }

    if (hitMeta && activeStation === 'work') {
      const heldWorkId = cabin.getInspectedWorkPaper();
      if (heldWorkId) {
        hitMeta = { id: `held-${heldWorkId}`, label: 'CLICK ANYWHERE TO PIN IT BACK', actionType: 'work-held' };
      } else if (hitMeta.actionType === 'work-pin') {
        hitMeta = { ...hitMeta, label: `${hitMeta.label.split('·')[0].trim()} · CLICK TO FLIP · DRAG TO REPIN` };
      }
    }

    if (hitMeta?.id !== currentHoverMeta?.id) {
      currentHoverMeta = hitMeta;
      cabin.setHoveredId(hitMeta ? hitMeta.id : null);
      if (hitMeta) {
        audio.playHoverTick();
        tooltipEl.textContent = hitMeta.label;
        tooltipEl.classList.add('is-visible');
        const isDraggable =
          activeStation === 'work' &&
          !cabin.getInspectedWorkPaper() &&
          (hitMeta.actionType === 'work-pin' || hitMeta.actionType === 'work-sticky');
        canvas.style.cursor = isDraggable ? 'grab' : 'pointer';
      } else {
        tooltipEl.classList.remove('is-visible');
        canvas.style.cursor = activeStation === 'overview' ? 'grab' : 'default';
      }
    } else if (hitMeta && hitMeta.label !== currentHoverMeta?.label) {
      currentHoverMeta = hitMeta;
      tooltipEl.textContent = hitMeta.label;
    }

    if (currentHoverMeta?.display && atDesk) {
      tooltipEl.classList.remove('is-visible');
    }
    if (currentHoverMeta) {
      const tx = Math.min(window.innerWidth - 260, pointerClientX + 16);
      // Keep the hint off the handwriting while a work note is open.
      const ty = currentHoverMeta.actionType === 'work-held' ? window.innerHeight - 46 : Math.max(66, pointerClientY - 28);
      tooltipEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }
  }

  cabin.computer.screen.hover(pointerOnCanvas && activeStation === 'overview' ? currentHoverMeta?.shortcut : null);

  // Slow cinematic eye-adaptation exposure when cabin lamps are switched off
  if (cabin) {
    const count = cabin.getActiveLampCount();
    const targetExp = count === 2 ? 1.24 : count === 1 ? 1.38 : 1.54;
    renderer.toneMappingExposure += (targetExp - renderer.toneMappingExposure) * Math.min(1, dt * 1.1);
    cabin.update(dt, elapsed);
    // Follow the physical lift, capping the fade at 16 changes per pickup.
    const lift = Math.round(cabin.getCassetteLift() * 16) / 16;
    scPlayer.setVolume(cassetteVolume(lift));
    mobileJournal?.update(cabin, camera);
    cabin.updateDetails(dt, camera, pointerSmooth, activeStation);
    cabin.updateDetectiveBoard(dt, camera, pointerSmooth);
    cabin.updateAboutPostcard(dt, camera, pointerSmooth);
    cabin.updateContactSheet(dt, camera, pointerSmooth);
    cabin.updateReadingLights();
    if (crtTv) cabin.syncCrtScreen(crtTv, camera, activeStation);
  }
  crtTv?.update(dt, elapsed);
  if (activeStation === 'links') {
    drawAnalogTunerCanvas(elapsed);
  }
  if (figureViewer && !figureViewer.update(dt, viewportWidth, viewportHeight)) return;
  finishPass.uniforms.uTime.value = elapsed;
  composer.render();
  if (onFirstFrame) {
    onFirstFrame(setStation);
    onFirstFrame = null;
  }
}

// Compile the shelf's book finishes in the background so the network
// response doesn't also block a frame waiting for all their shaders.
function prepareShelf(root) {
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(composer.readBuffer);
  const compiled = renderer.compileAsync(root, camera, scene);
  renderer.setRenderTarget(previous);
  root.visible = false;
  compiled.finally(() => { root.visible = true; });
}

export async function startCabin(onReady) {
  canvas.addEventListener('webglcontextrestored', () => { onFirstFrame = onReady; });
  // Precompile the bloom, finish, and shadow passes asynchronously while the
  // scene is constructed. Compile each pass as a standalone mesh (not inside
  // a Scene) so its program cache key matches FullScreenQuad / WebGLShadowMap.
  const passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Match FullScreenQuad's geometry (position + uv, no normal) so the
  // precompiled bloom and finish programs match its exact cache key.
  const quad = new THREE.PlaneGeometry(2, 2);
  quad.deleteAttribute('normal');
  const bloomGroup = new THREE.Group();
  for (const material of [
    bloomPass.materialHighPassFilter,
    ...bloomPass.separableBlurMaterials,
    bloomPass.compositeMaterial,
    bloomPass.blendMaterial,
  ]) {
    bloomGroup.add(new THREE.Mesh(quad, material));
  }
  renderer.setRenderTarget(composer.readBuffer);
  const bloomReady = renderer.compileAsync(bloomGroup, passCamera);
  renderer.setRenderTarget(null);
  const finishReady = renderer.compileAsync(new THREE.Mesh(quad, finishPass.material), passCamera);

  cabin = await buildCabinScene(scene, loadCrtTv, maxAniso, prepareShelf, firstFrameDone.promise, initialTape.id);
  frameDesk();
  const intro = root.classList.contains('welcoming');
  const animateLanding = !stillMotion.matches && !previewOptions.has('desk');
  const opening = intro ? cabin.cameraPresets.overview : animateLanding
    ? cabin.computer.approach(camera.aspect)
    : cabin.computer.view(camera.aspect);
  if (!intro) prepareDesk(animateLanding);
  camGoalPos.copy(opening.pos);
  camGoalTarget.copy(opening.target);
  camCurrentPos.copy(camGoalPos);
  camCurrentTarget.copy(camGoalTarget);
  camera.position.copy(camCurrentPos);
  camera.lookAt(camCurrentTarget);

  // Warm the actual HDR color and shadow shader variants asynchronously while
  // the HTML and low-poly room remain usable.
  const shadowDummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  shadowDummyTex.needsUpdate = true;
  const shadowBox = new THREE.BoxGeometry(1, 1, 1);
  const shadowDepthMat = new THREE.MeshDepthMaterial({ side: THREE.BackSide, map: shadowDummyTex });
  const shadowDistMat = new THREE.MeshDistanceMaterial({ side: THREE.BackSide, map: shadowDummyTex });
  const shadowGroup = new THREE.Group();
  for (const mat of [shadowDepthMat, shadowDistMat]) {
    const mesh = new THREE.Mesh(shadowBox, mat);
    mesh.receiveShadow = true;
    shadowGroup.add(mesh);
  }
  renderer.setRenderTarget(composer.readBuffer);
  const ready = renderer.compileAsync(scene, camera);
  // WebGLShadowMap renders with scene's lights in renderState but passes null
  // for scene (so fog is disabled). Temporarily clear scene.fog to match its
  // exact program cache key and eliminate both Frame 1 shadow compiles.
  const sceneFog = scene.fog;
  scene.fog = null;
  const shadowReady = renderer.compileAsync(shadowGroup, camera, scene);
  scene.fog = sceneFog;
  renderer.setRenderTarget(null);
  await Promise.all([bloomReady, shadowReady, finishReady, ready, cabin.paintTextures(renderer)]);
  onFirstFrame = setStation => {
    onReady(setStation, audio, flyPostcard);
    // Yield a macrotask so Frame 1 commits and input unlocks before background
    // HDRI unpacking, model fetching, and audio initialization start.
    // Dispose the shadow warmup materials here (after Frame 1's WebGLShadowMap
    // has acquired their cached programs so usedTimes stays > 0).
    setTimeout(() => {
      quad.dispose();
      shadowDummyTex.dispose();
      shadowBox.dispose();
      shadowDepthMat.dispose();
      shadowDistMat.dispose();
      firstFrameDone.resolve();
      setSound(true, { autoplay: true });
      if (touchDevice) loadMobileJournal();
    }, 0);
  };
  animate(performance.now());
}
