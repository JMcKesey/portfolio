import * as THREE from 'three';
import { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { PORTFOLIO_DATA } from './portfolio-data.js';

let ytApiPromise = null;
function loadYouTubeIframeApi() {
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    if (window.YT && window.YT.Player) {
      resolve(window.YT);
      return;
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  });
  return ytApiPromise;
}

/**
 * Streams real YouTube anime videos directly inside Poly Haven's 3D Television_01 bezel
 * via Three.js CSS3DRenderer + official YouTube YT.Player API, layered under a full
 * analog CRT filter.
 *
 * Zero YouTube UI chrome:
 *  - Official YT.Player hot-swaps channels via `loadVideoById()` with ZERO iframe teardown.
 *  - Instant 0ms opaque CRT static veil covers the tube whenever switching channels, buffering,
 *    or starting — and ONLY fades away 900ms AFTER `YT.PlayerState.PLAYING` is active (well
 *    after YouTube's center play/pause ripple icon has completely vanished).
 *  - 176% vertical overscan clipped by `clip-path: inset(0 round 12% / 15%)` crops out
 *    YouTube's top title bar and bottom "More videos" / logo strip completely outside the bezel.
 *  - Early pre-end loop rewinds 1.0s before the video ends so end-screen cards never trigger.
 */
export class CabinCrtTv {
  constructor({ onClickFocus = () => {}, onHoverChange = () => {} } = {}) {
    this.channels = PORTFOLIO_DATA.crtChannels;
    this.channelIndex = 0;
    this.muted = true;
    this.poweredOn = true;
    this.focused = false;
    this.visibleAlpha = 1;
    this.player = null;
    this.playerReady = false;
    this.pendingChannelIndex = null;
    this.osdTimer = null;
    this.staticRevealTimer = null;
    this.loopTimer = null;

    this.onClickFocus = onClickFocus;
    this.onHoverChange = onHoverChange;

    // 480x360 exact 4:3 CRT tube container mounted into Three.js CSS3DScene
    this.width = 480;
    this.height = 360;

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'crt-css-frame';
    this.rootEl.style.width = `${this.width}px`;
    this.rootEl.style.height = `${this.height}px`;

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'crt-video-stage';
    this.rootEl.appendChild(this.stageEl);

    // Overscanned wrapper that holds YT.Player's iframe (cropped cleanly by crt-video-stage)
    this.mountWrapEl = document.createElement('div');
    this.mountWrapEl.className = 'crt-player-mount';
    this.stageEl.appendChild(this.mountWrapEl);

    this.ytTargetEl = document.createElement('div');
    this.ytTargetEl.id = 'cabin-crt-yt-player';
    this.mountWrapEl.appendChild(this.ytTargetEl);

    // Classic 1980s CRT tube power-off collapse beam flash
    this.powerBeamEl = document.createElement('div');
    this.powerBeamEl.className = 'crt-power-beam';
    this.rootEl.appendChild(this.powerBeamEl);

    // Multi-layer analog CRT filter overlays (pointer-events: none)
    this.staticEl = document.createElement('div');
    this.staticEl.className = 'crt-static-burst is-active';
    this.rootEl.appendChild(this.staticEl);

    const scanlines = document.createElement('div');
    scanlines.className = 'crt-filter-scanlines';
    this.rootEl.appendChild(scanlines);

    // Physically bowed SVG convex CRT scanlines, curved glass dome highlight & spherical bevel reflection
    const convexSvg = this._buildConvexGlassSvg();
    this.rootEl.appendChild(convexSvg);

    const rollbar = document.createElement('div');
    rollbar.className = 'crt-filter-rollbar';
    this.rootEl.appendChild(rollbar);

    const vignette = document.createElement('div');
    vignette.className = 'crt-filter-vignette';
    this.rootEl.appendChild(vignette);

    this.osdEl = document.createElement('div');
    this.osdEl.className = 'crt-osd';
    this.rootEl.appendChild(this.osdEl);

    // Click shield captures clicks/hovers seamlessly when not focused on the TV
    this.shieldEl = document.createElement('div');
    this.shieldEl.className = 'crt-click-shield';
    this.rootEl.appendChild(this.shieldEl);

    this.shieldEl.addEventListener('pointerenter', () => this.onHoverChange(true));
    this.shieldEl.addEventListener('pointerleave', () => this.onHoverChange(false));
    this.shieldEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClickFocus();
    });

    this.cssObject = new CSS3DObject(this.rootEl);

    // Subtle animated phosphor glow canvas texture for the WebGL curved glass backing
    this.glowCanvas = document.createElement('canvas');
    this.glowCanvas.width = 64;
    this.glowCanvas.height = 48;
    this.glowCtx = this.glowCanvas.getContext('2d');
    this.backingTexture = new THREE.CanvasTexture(this.glowCanvas);
    this.backingTexture.colorSpace = THREE.SRGBColorSpace;
    this._paintBacking(0);

    this._applyOverscanForChannel(this.currentChannel);
    this.playerRequested = false;
    document.addEventListener('visibilitychange', () => this._syncPlayback());
  }

  get currentChannel() {
    return this.channels[this.channelIndex] || this.channels[0];
  }

  _buildConvexGlassSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'crt-convex-svg');
    svg.setAttribute('viewBox', '0 0 480 360');
    svg.setAttribute('preserveAspectRatio', 'none');

    // Bowed horizontal CRT raster scanlines curving outward over the convex glass dome
    const hPaths = [];
    for (let y = 3; y < 360; y += 4.2) {
      const ny = (y / 180) - 1; // -1 (top) .. +1 (bottom)
      // Top lines arch UP in the center, bottom lines arch DOWN in the center -> genuine convex bulb curvature!
      const ctrlY = y + ny * 15.5;
      hPaths.push(`M-8 ${y.toFixed(1)} Q240 ${ctrlY.toFixed(1)} 488 ${y.toFixed(1)}`);
    }
    const scanPath = document.createElementNS(ns, 'path');
    scanPath.setAttribute('d', hPaths.join(' '));
    scanPath.setAttribute('fill', 'none');
    scanPath.setAttribute('stroke', 'rgba(0, 0, 0, 0.38)');
    scanPath.setAttribute('stroke-width', '1.65');
    svg.appendChild(scanPath);

    // Subtle bowed vertical phosphor/aperture-grille curves bowing outward at left & right edges
    const vPaths = [];
    for (let x = 10; x < 480; x += 18) {
      const nx = (x / 240) - 1; // -1 (left) .. +1 (right)
      const ctrlX = x + nx * 13.0;
      vPaths.push(`M${x.toFixed(1)} -8 Q${ctrlX.toFixed(1)} 180 ${x.toFixed(1)} 368`);
    }
    const grillePath = document.createElementNS(ns, 'path');
    grillePath.setAttribute('d', vPaths.join(' '));
    grillePath.setAttribute('fill', 'none');
    grillePath.setAttribute('stroke', 'rgba(180, 225, 255, 0.045)');
    grillePath.setAttribute('stroke-width', '1.0');
    svg.appendChild(grillePath);

    // Curved specular dome reflection sweeping across the upper-left glass bulge (snowlight + cabin glow)
    const defs = document.createElementNS(ns, 'defs');
    const domeGrad = document.createElementNS(ns, 'radialGradient');
    domeGrad.setAttribute('id', 'crtDomeGlare');
    domeGrad.setAttribute('cx', '34%');
    domeGrad.setAttribute('cy', '24%');
    domeGrad.setAttribute('r', '52%');
    const stops = [
      ['0%', 'rgba(235, 246, 255, 0.24)'],
      ['32%', 'rgba(220, 236, 250, 0.09)'],
      ['68%', 'rgba(200, 220, 240, 0.015)'],
      ['100%', 'rgba(0, 0, 0, 0)'],
    ];
    for (const [off, col] of stops) {
      const s = document.createElementNS(ns, 'stop');
      s.setAttribute('offset', off);
      s.setAttribute('stop-color', col);
      domeGrad.appendChild(s);
    }
    defs.appendChild(domeGrad);

    const rimGrad = document.createElementNS(ns, 'linearGradient');
    rimGrad.setAttribute('id', 'crtRimArc');
    rimGrad.setAttribute('x1', '0%');
    rimGrad.setAttribute('y1', '0%');
    rimGrad.setAttribute('x2', '100%');
    rimGrad.setAttribute('y2', '0%');
    for (const [off, col] of [
      ['0%', 'rgba(255, 255, 255, 0)'],
      ['28%', 'rgba(220, 240, 255, 0.18)'],
      ['55%', 'rgba(255, 242, 224, 0.14)'],
      ['100%', 'rgba(255, 255, 255, 0)'],
    ]) {
      const s = document.createElementNS(ns, 'stop');
      s.setAttribute('offset', off);
      s.setAttribute('stop-color', col);
      rimGrad.appendChild(s);
    }
    defs.appendChild(rimGrad);
    svg.appendChild(defs);

    // Spherical upper-left glass bulge highlight
    const glare = document.createElementNS(ns, 'ellipse');
    glare.setAttribute('cx', '172');
    glare.setAttribute('cy', '96');
    glare.setAttribute('rx', '165');
    glare.setAttribute('ry', '88');
    glare.setAttribute('fill', 'url(#crtDomeGlare)');
    svg.appendChild(glare);

    // Subtle arched top glass reflection contour emphasizing convex bulge depth
    const topArc = document.createElementNS(ns, 'path');
    topArc.setAttribute('d', 'M 22 22 Q 240 4 458 22');
    topArc.setAttribute('fill', 'none');
    topArc.setAttribute('stroke', 'url(#crtRimArc)');
    topArc.setAttribute('stroke-width', '3.5');
    topArc.setAttribute('stroke-linecap', 'round');
    svg.appendChild(topArc);

    return svg;
  }

  _applyOverscanForChannel(ch) {
    // Generous 176% vertical overscan pushes YouTube's top title bar AND bottom
    // "More videos" / logo strip completely outside the clipped CRT bezel!
    const hPct = ch.overscanH || 176;
    const wPct = ch.overscanW || 235;
    this.mountWrapEl.style.height = `${hPct}%`;
    this.mountWrapEl.style.top = `${-((hPct - 100) / 2)}%`;
    this.mountWrapEl.style.width = `${wPct}%`;
    this.mountWrapEl.style.left = `${-((wPct - 100) / 2)}%`;
  }

  get shouldPlay() {
    return this.poweredOn && !document.hidden && this.visibleAlpha > 0.02;
  }

  _syncPlayback() {
    if (!this.playerReady) return;
    if (!this.shouldPlay) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
      this.player.pauseVideo();
      return;
    }
    if (this.pendingChannelIndex !== null) {
      this.setChannel(this.pendingChannelIndex, { showOsd: false });
    } else {
      if (this.muted) this.player.mute();
      else {
        this.player.unMute();
        this.player.setVolume(82);
      }
      this.player.playVideo();
    }
    this._startEarlyLoopWatcher();
  }

  _bootYouTubePlayer() {
    this.playerRequested = true;
    loadYouTubeIframeApi().then((YT) => {
      this.player = new YT.Player(this.ytTargetEl, {
        width: '100%',
        height: '100%',
        videoId: this.currentChannel.videoId,
        playerVars: {
          autoplay: this.shouldPlay ? 1 : 0,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            this.playerReady = true;
            const ifr = ev.target.getIframe?.();
            if (ifr) {
              ifr.classList.add('crt-yt-iframe');
              ifr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            }
            this._syncPlayback();
          },
          onStateChange: (ev) => {
            const st = ev.data;
            if (!this.shouldPlay) {
              if (st === YT.PlayerState.PLAYING) ev.target.pauseVideo();
              return;
            }
            if (st === YT.PlayerState.PLAYING) {
              // Wait 900ms into active playback so YouTube's center Play/Pause ripple icon has 100% vanished!
              this._clearStaticAfter(900);
            } else if (st === YT.PlayerState.BUFFERING || st === YT.PlayerState.UNSTARTED || st === YT.PlayerState.CUED) {
              this._showStaticInstant();
            } else if (st === YT.PlayerState.PAUSED) {
              if (this.poweredOn) {
                this._showStaticInstant();
                // Auto-resume if browser autoplay policy paused an unmuted channel switch
                try {
                  ev.target.mute();
                  ev.target.playVideo();
                  if (!this.muted) {
                    setTimeout(() => {
                      if (!this.muted && this.shouldPlay && this.playerReady) {
                        ev.target.unMute();
                        ev.target.setVolume(82);
                      }
                    }, 220);
                  }
                } catch {
                  // Ignore
                }
              }
            } else if (st === YT.PlayerState.ENDED && this.poweredOn) {
              this._showStaticInstant();
              ev.target.seekTo(0, true);
              ev.target.playVideo();
            }
          },
        },
      });
    });
  }

  _startEarlyLoopWatcher() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    // Rewind 1.0s BEFORE the end of each clip so YouTube's end-screen "More videos" shelf never appears!
    this.loopTimer = setInterval(() => {
      if (!this.shouldPlay) return;
      try {
        const dur = this.player.getDuration?.() || 0;
        const cur = this.player.getCurrentTime?.() || 0;
        if (dur > 5 && dur - cur < 1.0) {
          this.player.seekTo(0, true);
          this.player.playVideo();
        }
      } catch {
        // Ignore
      }
    }, 350);
  }

  _showOsd(mainText, subText = '') {
    this.osdEl.innerHTML = `<span>${mainText}</span>${subText ? `<small>${subText}</small>` : ''}`;
    this.osdEl.classList.add('is-visible');
    if (this.osdTimer) clearTimeout(this.osdTimer);
    this.osdTimer = setTimeout(() => {
      this.osdEl.classList.remove('is-visible');
    }, 2200);
  }

  // Instant 0ms snap to opaque analog CRT snow (so zero YouTube transition/play icon can ever flash!)
  _showStaticInstant() {
    if (this.staticRevealTimer) clearTimeout(this.staticRevealTimer);
    this.staticEl.classList.add('is-active');
  }

  _clearStaticAfter(delayMs = 900) {
    if (this.staticRevealTimer) clearTimeout(this.staticRevealTimer);
    this.staticRevealTimer = setTimeout(() => {
      if (!this.poweredOn) return;
      // Double-check YouTube is still actively playing before lifting the static veil!
      const state = this.player?.getPlayerState?.();
      if (state === 1) {
        this.staticEl.classList.remove('is-active');
      }
    }, delayMs);
  }

  setChannel(index, { showOsd = true, withStatic = true } = {}) {
    const safeIdx = ((index % this.channels.length) + this.channels.length) % this.channels.length;
    this.channelIndex = safeIdx;
    if (!this.poweredOn) {
      this.setPower(true, { silentOsd: true });
    }
    const ch = this.currentChannel;
    this._applyOverscanForChannel(ch);

    if (withStatic) this._showStaticInstant();

    if (this.playerReady && this.shouldPlay) {
      this.pendingChannelIndex = null;
      try {
        // Hot-swap inside the live YT.Player — stays covered in CRT snow until PLAYING + 900ms!
        this.player.loadVideoById({ videoId: ch.videoId, startSeconds: 0 });
        if (this.muted) {
          this.player.mute();
        } else {
          this.player.unMute();
          this.player.setVolume(82);
        }
        this.player.playVideo();
      } catch {
        // Ignore
      }
    } else {
      this.pendingChannelIndex = safeIdx;
    }

    if (showOsd) this._showOsd(ch.ch, ch.title.toUpperCase());
  }

  nextChannel() {
    this.setChannel(this.channelIndex + 1);
  }

  prevChannel() {
    this.setChannel(this.channelIndex - 1);
  }

  setMuted(isMuted, { showOsd = true } = {}) {
    this.muted = Boolean(isMuted);
    if (this.playerReady && this.player) {
      try {
        if (this.muted) {
          this.player.mute();
        } else {
          if (!this.poweredOn) this.setPower(true, { silentOsd: true });
          this.player.unMute();
          this.player.setVolume(82);
          this.player.playVideo();
        }
      } catch {
        // Ignore
      }
    }
    if (showOsd) {
      this._showOsd(this.muted ? 'MUTE' : 'VOL ▮▮▮▮▮▮▮▯', this.currentChannel.ch);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  setPower(on, { silentOsd = false } = {}) {
    const next = Boolean(on);
    if (next === this.poweredOn) return;
    this.poweredOn = next;
    this._paintBacking(0);
    this.rootEl.classList.toggle('is-powered-off', !this.poweredOn);

    if (!this.poweredOn) {
      this.powerBeamEl.classList.remove('is-flashing');
      void this.powerBeamEl.offsetWidth;
      this.powerBeamEl.classList.add('is-flashing');
    } else {
      this._showStaticInstant();
      if (!silentOsd) {
        this._showOsd(this.currentChannel.ch, this.currentChannel.title.toUpperCase());
      }
    }
    this._syncPlayback();
  }

  togglePower() {
    this.setPower(!this.poweredOn);
    return this.poweredOn;
  }

  setFocused(isFocused) {
    this.focused = Boolean(isFocused);
    this.rootEl.classList.toggle('is-focused', this.focused);
    this.shieldEl.style.pointerEvents = this.focused ? 'none' : 'auto';
  }

  setVisibility(alpha) {
    const clamped = Math.max(0, Math.min(1, alpha));
    const changed = (this.visibleAlpha > 0.02) !== (clamped > 0.02);
    if (!changed && Math.abs(clamped - this.visibleAlpha) < 0.015) return;
    this.visibleAlpha = clamped;
    this.rootEl.style.opacity = clamped.toFixed(3);
    this.cssObject.visible = clamped > 0.02;
    if (changed) this._syncPlayback();
  }

  _paintBacking(elapsed) {
    const ctx = this.glowCtx;
    const g = ctx.createRadialGradient(32, 24, 4, 32, 24, 34);
    const pulse = this.poweredOn ? 0.85 + Math.sin(elapsed * 4.2) * 0.15 : 0.05;
    g.addColorStop(0, `rgba(74, 118, 128, ${(0.35 * pulse).toFixed(3)})`);
    g.addColorStop(1, '#090e10');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 48);
    this.backingTexture.needsUpdate = true;
  }

  update(_dt, elapsed) {
    // Only load video once the actual TV screen is mounted and visible.
    if (!this.shouldPlay) return;
    if (!this.playerRequested && this.ytTargetEl.isConnected) this._bootYouTubePlayer();
    const tick = Math.floor(elapsed * 12);
    if (tick !== this.lastGlowTick) {
      this.lastGlowTick = tick;
      this._paintBacking(elapsed);
    }
  }
}
