/**
 * Component: Text Marquee Web Component
 * Enhances text marquee with accessible pause/play toggle, theme editor integration,
 * and reduced-motion event listeners.
 */

if (!customElements.get('text-marquee')) {
  class TextMarquee extends HTMLElement {
    connectedCallback() {
      this.controller = new AbortController();
      const { signal } = this.controller;

      this.tracks = Array.from(this.querySelectorAll('.marquee__track'));
      this.toggleButton = this.querySelector('.marquee__pause-toggle');
      this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

      this.isPaused = this.dataset.paused === 'true' || this.motionQuery.matches;
      if (this.isPaused) {
        this.dataset.paused = 'true';
      }

      this.setupToggleButton(signal);
      this.setupMotionQuery(signal);
      this.setupThemeEditor(signal);
    }

    disconnectedCallback() {
      if (this.controller) {
        this.controller.abort();
      }
    }

    setupToggleButton(signal) {
      if (!this.toggleButton) return;

      this.toggleButton.addEventListener('click', (event) => {
        event.preventDefault();
        this.togglePlayback();
      }, { signal });

      this.updateButtonAttributes();
    }

    togglePlayback() {
      this.isPaused = !this.isPaused;
      this.dataset.paused = this.isPaused ? 'true' : 'false';
      this.updateButtonAttributes();
    }

    updateButtonAttributes() {
      if (!this.toggleButton) return;
      const pauseLabel = this.toggleButton.dataset.pauseLabel || 'Pause';
      const playLabel = this.toggleButton.dataset.playLabel || 'Play';

      if (this.isPaused) {
        this.toggleButton.setAttribute('aria-label', playLabel);
        this.toggleButton.setAttribute('aria-pressed', 'true');
      } else {
        this.toggleButton.setAttribute('aria-label', pauseLabel);
        this.toggleButton.setAttribute('aria-pressed', 'false');
      }
    }

    setupMotionQuery(signal) {
      if (!this.motionQuery) return;
      this.motionQuery.addEventListener('change', (e) => {
        if (e.matches) {
          this.isPaused = true;
          this.dataset.paused = 'true';
          this.updateButtonAttributes();
        }
      }, { signal });
    }

    setupThemeEditor(signal) {
      // In Shopify Theme Editor, pause when merchant selects a block so they can inspect it
      document.addEventListener('shopify:block:select', (event) => {
        if (!this.contains(event.target)) return;
        this.dataset.paused = 'true';
      }, { signal });

      document.addEventListener('shopify:block:deselect', (event) => {
        if (!this.contains(event.target)) return;
        if (!this.isPaused && !this.motionQuery.matches) {
          this.dataset.paused = 'false';
        }
      }, { signal });
    }
  }

  customElements.define('text-marquee', TextMarquee);
}
