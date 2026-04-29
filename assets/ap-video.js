(() => {
  if (customElements.get('ap-video')) return;

  class APVideo extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.container = this.querySelector('[data-video-container]');
      this.playButton = this.querySelector('[data-video-play]');
      this.autoplay = this.dataset.autoplay === 'true';
      this.videoSource = this.dataset.videoSource || '';
      this.isLoaded = this.autoplay;

      if (!this.container) return;

      if (this.playButton) {
        this.playButton.addEventListener('click', () => this.loadVideo(), { once: true });
      }

      if (this.autoplay) {
        this.loadVideo(true);
      }
    }

    _buildIframeUrl(iframe) {
      try {
        const url = new URL(iframe.getAttribute('data-src') || iframe.getAttribute('src'), window.location.href);
        const isYoutube = /youtube\.com|youtu\.be/.test(url.hostname);
        const isVimeo = /vimeo\.com/.test(url.hostname);

        url.searchParams.set('autoplay', '1');
        if (isYoutube) {
          url.searchParams.set('mute', '1');
          url.searchParams.set('playsinline', '1');
          url.searchParams.set('origin', window.location.origin);
          url.searchParams.set('widget_referrer', window.location.origin);
          url.searchParams.set('enablejsapi', '1');
        }
        if (isVimeo) {
          url.searchParams.set('muted', '1');
          url.searchParams.set('playsinline', '1');
        }

        return url.toString();
      } catch (error) {
        return iframe.getAttribute('data-src') || iframe.getAttribute('src');
      }
    }

    async loadVideo(isAutoplay = false) {
      const media = this.container;
      if (!media) return;

      if (this.isLoaded && !isAutoplay) return;

      const iframe = media.tagName === 'IFRAME' ? media : media.querySelector('iframe');
      const video = media.tagName === 'VIDEO' ? media : media.querySelector('video');

      if (iframe && iframe.tagName === 'IFRAME') {
        const targetUrl = this._buildIframeUrl(iframe);
        iframe.setAttribute('src', targetUrl);
        iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
        iframe.setAttribute('playsinline', '');
        media.setAttribute('data-video-loaded', 'true');
        this.isLoaded = true;
        this.playButton?.remove();
        return;
      }

      if (video) {
        try {
          video.autoplay = true;
          video.playsInline = true;
          video.load?.();
          await video.play();
          media.setAttribute('data-video-loaded', 'true');
          this.isLoaded = true;
          this.playButton?.remove();
        } catch (error) {
          video.autoplay = false;
          video.muted = false;
          this.isLoaded = false;
        }
      }
    }
  }

  customElements.define('ap-video', APVideo);
})();
