/**
 * Official SoundCloud Widget API Wrapper for Cabin Cassette Deck.
 * Streams unencrypted SoundCloud HLS tracks with encrypted-media disabled via
 * Permissions-Policy so browsers never trigger a DRM-controlled content popup.
 */
export class SoundCloudCassettePlayer {
  constructor(initialUrl, volume, onTrackFinish = () => {}) {
    this.currentUrl = initialUrl;
    this.onTrackFinish = onTrackFinish;
    this.iframe = null;
    this.widget = null;
    this.ready = false;
    this.shouldPlay = false;
    this.playing = false;
    this.setVolume(volume);
    this.pendingUrl = null;
    this.failed = false;
  }

  _buildEmbedSrc(trackUrl) {
    const params = new URLSearchParams({
      url: trackUrl,
      auto_play: 'false',
      buying: 'false',
      sharing: 'false',
      download: 'false',
      show_artwork: 'false',
      show_playcount: 'false',
      show_user: 'false',
      show_comments: 'false',
      show_reposts: 'false',
      show_teaser: 'false',
      visual: 'false',
    });
    return `https://w.soundcloud.com/player/?${params.toString()}`;
  }

  _bootstrap() {
    // Keep the user's play/pause choice separate from a temporary tab switch.
    document.addEventListener('visibilitychange', () => this._syncPlayback());

    // Mount official SoundCloud player iframe offscreen without encrypted-media
    // permission so SoundCloud's upfront EME probe never triggers a DRM popup.
    this.iframe = document.createElement('iframe');
    this.iframe.id = 'sc-cassette-iframe';
    this.iframe.title = 'SoundCloud Cassette Deck Stream';
    this.iframe.allow = "autoplay; encrypted-media 'none'";
    this.iframe.width = '300';
    this.iframe.height = '166';
    this.iframe.scrolling = 'no';
    this.iframe.frameBorder = 'no';
    this.iframe.style.cssText =
      'position:fixed;left:-9999px;bottom:0;width:300px;height:166px;opacity:0;pointer-events:none;border:0;';
    this.iframe.src = this._buildEmbedSrc(this.currentUrl);
    document.body.appendChild(this.iframe);

    const initWidget = () => {
      if (!window.SC || !window.SC.Widget) {
        this.failed = true;
        return;
      }
      this.widget = window.SC.Widget(this.iframe);
      this.widget.bind(window.SC.Widget.Events.READY, () => {
        this.ready = true;
        if (this.pendingUrl && this.pendingUrl !== this.currentUrl) {
          const url = this.pendingUrl;
          this.pendingUrl = null;
          this.loadTrack(url, this.shouldPlay);
        } else {
          this._syncPlayback();
        }
      });
      this.widget.bind(window.SC.Widget.Events.PLAY, () => {
        this.playing = true;
        // A queued play command can reach the iframe after the tab is hidden.
        if (document.hidden || !this.shouldPlay) this._syncPlayback();
        else this.widget.setVolume(this.volume);
      });
      this.widget.bind(window.SC.Widget.Events.FINISH, () => {
        this.playing = false;
        this.onTrackFinish();
      });
      this.widget.bind(window.SC.Widget.Events.ERROR, () => {
        console.warn('SoundCloud widget error for track:', this.currentUrl);
      });
    };

    if (window.SC && window.SC.Widget) {
      initWidget();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://w.soundcloud.com/player/api.js';
    script.async = true;
    script.onload = initWidget;
    script.onerror = () => {
      this.failed = true;
    };
    document.head.appendChild(script);
  }

  setVolume(volume) {
    const next = Math.max(0, Math.min(100, volume));
    if (next === this.volume) return;
    this.volume = next;
    if (this.ready && this.shouldPlay && !document.hidden) this.widget.setVolume(next);
  }

  _syncPlayback() {
    if (!this.ready) return;
    const playing = this.shouldPlay && !document.hidden;
    this.widget.setVolume(playing ? this.volume : 0);
    if (playing) this.widget.play();
    else {
      this.playing = false;
      this.widget.pause();
    }
  }

  play(context) {
    this.shouldPlay = true;
    // Don't fetch the embedded player while autoplay is blocked. A gesture
    // may arrive before the browser delivers the running state change.
    if (!this.iframe && context && context.state !== 'running') {
      const start = () => {
        if (context.state !== 'running') return;
        context.removeEventListener('statechange', start);
        if (this.shouldPlay && !this.iframe && !document.hidden) this.play();
      };
      context.addEventListener('statechange', start);
      return;
    }
    if (!this.iframe) this._bootstrap();
    this._syncPlayback();
  }

  retryPlayback() {
    if (this.shouldPlay && !this.playing) this.play();
  }

  pause() {
    this.shouldPlay = false;
    this._syncPlayback();
  }

  loadTrack(trackUrl, autoPlay = true, volume = this.volume) {
    this.shouldPlay = Boolean(autoPlay);
    // Apply the new tape's mix when it is ready, never to the outgoing song.
    this.volume = Math.max(0, Math.min(100, volume));
    // Queue the selected tape locally until playback is requested.
    if (!this.iframe) {
      this.currentUrl = trackUrl;
      if (this.shouldPlay) this._bootstrap();
      return;
    }
    if (!this.ready || !this.widget) {
      this.pendingUrl = trackUrl;
      return;
    }
    if (trackUrl === this.currentUrl) {
      this._syncPlayback();
      return;
    }
    this.currentUrl = trackUrl;
    this.playing = false;
    this.widget.load(trackUrl, {
      // Decide whether to play when the new track is actually ready.
      auto_play: false,
      buying: false,
      sharing: false,
      download: false,
      show_artwork: false,
      show_comments: false,
      show_user: false,
      show_reposts: false,
      show_teaser: false,
      visual: false,
      callback: () => this._syncPlayback(),
    });
  }
}
