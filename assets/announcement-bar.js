if (!customElements.get('announcement-bar')) {
  class AnnouncementBar extends HTMLElement {
    connectedCallback() {
      this.surface = this.querySelector('.announcement-bar__surface');
      this.slides = Array.from(this.querySelectorAll('.announcement-bar__slide'));
      if (!this.surface) return;

      this.controller = new AbortController();
      const { signal } = this.controller;
      this.index = 0;
      this.autoplay = this.dataset.autoplay === 'true';
      this.interval = Math.max(5000, Number(this.dataset.interval) || 6000);
      this.motion = matchMedia('(prefers-reduced-motion: reduce)');
      this.userPaused = this.motion.matches || this.dataset.designMode === 'true';
      this.pointerInside = false;
      this.focusInside = false;
      this.pauseButton = this.querySelector('[data-action="pause"]');
      this.messages = this.querySelector('.announcement-bar__messages');
      this.classList.add('is-ready');

      this.addEventListener('click', (event) => {
        const action = event.target.closest('button[data-action]')?.dataset.action;
        if (action !== 'pause') return;
        this.userPaused = !this.userPaused;
        this.syncPlayback();
      }, { signal });
      this.addEventListener('mouseenter', () => {
        this.pointerInside = true;
        this.syncPlayback();
      }, { signal });
      this.addEventListener('mouseleave', () => {
        this.pointerInside = false;
        this.syncPlayback();
      }, { signal });
      this.addEventListener('focusin', () => {
        this.focusInside = true;
        this.syncPlayback();
      }, { signal });
      this.addEventListener('focusout', (event) => {
        this.focusInside = this.contains(event.relatedTarget);
        this.syncPlayback();
      }, { signal });
      document.addEventListener('visibilitychange', () => this.syncPlayback(), { signal });
      this.motion.addEventListener('change', () => {
        if (this.motion.matches) this.userPaused = true;
        this.syncPlayback();
      }, { signal });
      document.addEventListener('shopify:block:select', (event) => {
        const index = this.slides.findIndex(slide => slide.dataset.blockId === event.detail?.blockId);
        if (index < 0) return;
        this.userPaused = true;
        this.setSlide(index, true);
        this.syncPlayback();
      }, { signal });

      this.setSlide(0);
      this.syncPlayback();
      this.updateHeight();
      this.resizeObserver = new ResizeObserver(() => this.updateHeight());
      this.resizeObserver.observe(this.surface);
    }

    disconnectedCallback() {
      clearTimeout(this.timer);
      clearTimeout(this.exitTimer);
      this.controller?.abort();
      this.resizeObserver?.disconnect();
      document.documentElement.style.removeProperty('--announcement-bar-height');
    }

    setSlide(index, announce = false) {
      if (!this.slides.length) return;
      const nextIndex = (index + this.slides.length) % this.slides.length;
      const prevIndex = this.hasInitialized ? this.index : -1;
      this.hasInitialized = true;
      this.index = nextIndex;
      clearTimeout(this.exitTimer);
      this.messages.setAttribute('aria-live', announce ? 'polite' : 'off');
      this.slides.forEach((slide, i) => {
        const active = i === this.index;
        const exiting = prevIndex !== this.index && i === prevIndex;
        slide.classList.toggle('is-active', active);
        slide.classList.toggle('is-exiting', exiting);
        slide.inert = !active;
        if (active) slide.removeAttribute('aria-hidden');
        else slide.setAttribute('aria-hidden', 'true');
      });
      if (prevIndex !== -1 && prevIndex !== this.index) {
        const exitingSlide = this.slides[prevIndex];
        this.exitTimer = setTimeout(() => {
          exitingSlide?.classList.remove('is-exiting');
        }, 400);
      }
    }

    syncPlayback() {
      clearTimeout(this.timer);
      if (this.pauseButton) {
        this.pauseButton.textContent = this.userPaused ? this.pauseButton.dataset.playLabel : this.pauseButton.dataset.pauseLabel;
      }
      if (!this.autoplay || this.userPaused || this.pointerInside || this.focusInside || document.hidden || this.slides.length < 2 || this.dataset.designMode === 'true') return;
      this.timer = setTimeout(() => {
        if (!this.isConnected) return;
        this.setSlide(this.index + 1);
        this.syncPlayback();
      }, this.interval);
    }

    updateHeight() {
      const height = Math.ceil(this.surface.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--announcement-bar-height', `${height}px`);
    }
  }

  customElements.define('announcement-bar', AnnouncementBar);
}
