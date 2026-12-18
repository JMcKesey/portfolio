import { connectWelcome, showWelcome } from './welcome.js';
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { PORTFOLIO_DATA as data } from './portfolio-data.js';

// The HTML and these links work independently of WebGL and the model downloads.
const panel = document.querySelector('#station-links');
const stations = Array.from(document.querySelectorAll('.nav-pill'));
const canvas = document.querySelector('#scene-canvas');
let pendingStation;
let selected = null;

const preview = new URLSearchParams(location.search);
if (preview.has('intro') || (!preview.has('ready') && !preview.has('desk'))) showWelcome();

function showStation(button) {
  selected = button === selected ? null : button;
  pendingStation = selected?.dataset.station || 'overview';
  for (const pill of stations) pill.classList.toggle('is-active', pill === selected);
  panel.replaceChildren();
  panel.hidden = !selected;
  if (!selected) return;

  const sections = {
    about: data.currently,
    work: [...data.currently, ...data.previously],
    projects: data.projects,
    links: data.socials,
  };
  if (selected.dataset.station === 'about') {
    for (const text of [data.aboutPostcard.greeting, data.aboutPostcard.message]) {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      panel.append(paragraph);
    }
    panel.append(data.tagline + ' · ' + data.location);
  }
  for (const item of sections[selected.dataset.station]) {
    const link = document.createElement('a');
    link.href = item.url;
    link.textContent = item.displayOrg || item.displayTitle || item.label;
    if (link.protocol === 'https:') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const detail = document.createElement('small');
    detail.textContent = item.handle || item.summary;
    link.append(detail);
    panel.append(link);
  }
}

document.querySelector('.hud-top').addEventListener('click', (event) => {
  if (!canvas.inert) return;
  const button = event.target.closest('button');
  if (!button) return;
  event.stopPropagation();
  showStation(button.matches('.nav-pill') ? button : null);
}, { capture: true });

window.addEventListener('keydown', (event) => {
  if (!canvas.inert || event.ctrlKey || event.metaKey || event.altKey) return;
  event.stopImmediatePropagation();
  if (event.key === 'Escape') showStation(null);
  if (!event.repeat && /^[1-4]$/.test(event.key)) showStation(stations[Number(event.key) - 1]);
}, { capture: true });

// Keep a usable portfolio on devices that lose their WebGL context. Resume
// after Three has submitted a new frame, preserving any choice made meanwhile.
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  if (canvas.inert) return;
  canvas.inert = true;
  const active = stations.find(pill => pill.classList.contains('is-active'));
  if (active) showStation(active);
  pendingStation = undefined;
});

function enableSceneControls(setStation, audio, fly) {
  connectWelcome(audio, fly);
  canvas.inert = false;
  panel.hidden = true;
  panel.replaceChildren();
  if (pendingStation) setStation(pendingStation, { silent: true });
  selected = null;
  pendingStation = undefined;
}

import('./main.js')
  .then(({ startCabin }) => startCabin(enableSceneControls))
  .catch(error => {
    canvas.dispatchEvent(new Event('cabin:release-room'));
    console.warn('Could not start the 3D cabin', error);
  });

// Local Vite previews return the app HTML for Vercel's script URLs.
if (import.meta.env.PROD && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  inject();
  injectSpeedInsights();
}
