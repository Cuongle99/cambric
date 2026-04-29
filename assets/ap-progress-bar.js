(() => {
  if (customElements.get('ap-progress-bar')) return;

  class APProgressBar extends HTMLElement {
    constructor() {
      super();
      this.observer = null;
      this.raf = null;
      this.started = false;
      this.fillEl = this.querySelector('[data-progress-fill]');
      this.percentEl = this.querySelector('[data-progress-percentage]');
    }

    connectedCallback() {
      this.targetPercent = Math.max(0, Math.min(100, Number(this.dataset.targetPercent || 0)));
      this.duration = Math.max(200, Number(this.dataset.duration || 1200));

      this.observe();
    }

    disconnectedCallback() {
      if (this.observer) this.observer.disconnect();
      if (this.raf) cancelAnimationFrame(this.raf);
    }

    observe() {
      this.observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            this.start();
            if (this.observer) this.observer.disconnect();
          }
        });
      }, { threshold: 0.35 });

      this.observer.observe(this);
    }

    start() {
      if (this.started) return;
      this.started = true;

      const startTime = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - startTime) / this.duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = this.targetPercent * eased;

        if (this.fillEl) {
          this.fillEl.style.width = `${current}%`;
        }

        if (this.percentEl) {
          this.percentEl.textContent = `${Math.round(current)}%`;
        }

        if (progress < 1) {
          this.raf = requestAnimationFrame(tick);
        }
      };

      this.raf = requestAnimationFrame(tick);
    }
  }

  customElements.define('ap-progress-bar', APProgressBar);
})();
