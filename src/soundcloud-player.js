/**
 * Official SoundCloud Widget API Wrapper for Cabin Cassette Deck.
 * Streams real SoundCloud tracks through SoundCloud's official player embed
 * with live volume sync (0..100), play/pause, track switching, and finish callbacks.
 */
export class SoundCloudCassettePlayer {
  constructor(initialUrl, onTrackFinish = () => {}) {
    this.currentUrl = initialUrl;
    this.onTrackFinish = onTrackFinish;
    this.iframe = null;
    this.widget = null;
    this.ready = false;
    this.shouldPlay = false;
    this.setVolume(5);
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
    // Mount official SoundCloud player iframe offscreen with autoplay permission
    this.iframe = document.createElement('iframe');
    this.iframe.id = 'sc-cassette-iframe';
    this.iframe.title = 'SoundCloud Cassette Deck Stream';
    this.iframe.allow = 'autoplay; encrypted-media';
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
        this.widget.setVolume(this.volume);
        if (this.pendingUrl && this.pendingUrl !== this.currentUrl) {
          const url = this.pendingUrl;
          this.pendingUrl = null;
          this.loadTrack(url, this.shouldPlay);
        } else if (this.shouldPlay) {
          this.widget.play();
        }
      });
      this.widget.bind(window.SC.Widget.Events.FINISH, () => {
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

  setVolume(vol0to100) {
    // Halve only the SoundCloud mix. Keep fractional levels so 5% becomes 2.5%.
    this.volume = Math.max(0, Math.min(100, vol0to100)) * 0.5;
    if (this.ready && this.widget) {
      this.widget.setVolume(this.volume);
    }
  }

  play() {
    this.shouldPlay = true;
    if (!this.iframe) this._bootstrap();
    if (this.ready && this.widget) {
      this.widget.setVolume(this.volume);
      this.widget.play();
    }
  }

  pause() {
    this.shouldPlay = false;
    if (this.ready && this.widget) {
      this.widget.pause();
    }
  }

  loadTrack(trackUrl, autoPlay = true) {
    this.shouldPlay = Boolean(autoPlay);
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
      this.widget.setVolume(this.volume);
      if (this.shouldPlay) this.widget.play();
      return;
    }
    this.currentUrl = trackUrl;
    this.widget.load(trackUrl, {
      auto_play: this.shouldPlay,
      buying: false,
      sharing: false,
      download: false,
      show_artwork: false,
      show_comments: false,
      show_user: false,
      show_reposts: false,
      show_teaser: false,
      visual: false,
      callback: () => {
        this.widget.setVolume(this.volume);
        if (this.shouldPlay) {
          this.widget.play();
        }
      },
    });
  }
}
