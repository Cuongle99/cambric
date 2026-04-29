(() => {
  if (customElements.get('ap-counter')) return;

  const formatNumber = (value, decimals = 0, useSeparator = false) => {
    const fixed = Number(value).toFixed(decimals);
    if (!useSeparator) return fixed;

    const [integer, fraction] = fixed.split('.');
    const formattedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return fraction ? `${formattedInteger}.${fraction}` : formattedInteger;
  };

  class APCounter extends HTMLElement {
    constructor() {
      super();
      this.valueEl = this.querySelector('[data-counter-value]');
      this.observer = null;
      this.raf = null;
      this.started = false;
    }

    connectedCallback() {
      this.startValue = Number(this.dataset.startValue || 0);
      this.endValue = Number(this.dataset.endValue || 0);
      this.duration = Number(this.dataset.duration || 1200);
      this.decimals = Number(this.dataset.decimals || 0);
      this.useSeparator = this.dataset.separator === 'true';

      this.render(this.startValue);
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

      const from = this.startValue;
      const to = this.endValue;
      const startTime = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - startTime) / this.duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = from + (to - from) * eased;
        this.render(current);

        if (progress < 1) {
          this.raf = requestAnimationFrame(tick);
        }
      };

      this.raf = requestAnimationFrame(tick);
    }

    render(value) {
      if (!this.valueEl) return;
      const prefix = this.dataset.prefix || '';
      const suffix = this.dataset.suffix || '';
      this.valueEl.textContent = `${prefix}${formatNumber(value, this.decimals, this.useSeparator)}${suffix}`;
    }
  }

  customElements.define('ap-counter', APCounter);
})();
