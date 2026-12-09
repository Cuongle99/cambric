(() => {
  const revealSection = (root) => {
    if (!root) return;
    if (window.ThemeAnimations && typeof window.ThemeAnimations.initSection === 'function') {
      window.ThemeAnimations.initSection(root);
    }
    if (!document.documentElement.classList.contains('animations-enabled') || !window.ThemeAnimations?.initialized) {
      root.querySelectorAll('[data-animate]').forEach((el) => el.classList.add('is-animated'));
    }
  };

  const observeNearViewport = (target, onVisible) => {
    if (!target) {
      onVisible();
      return null;
    }
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    if (target.getBoundingClientRect().top <= viewportHeight + 300) {
      onVisible();
      return null;
    }
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          onVisible();
        }
      }, { rootMargin: '300px' });
      observer.observe(target);
      return observer;
    }
    onVisible();
    return null;
  };

  class ProductRecommendations extends HTMLElement {
    connectedCallback() {
      if (!this.dataset.url || this.hasLoaded) return;
      this.abortController = new AbortController();
      const load = async () => {
        if (this.hasLoaded) return;
        this.hasLoaded = true;
        try {
          const response = await fetch(this.dataset.url, { signal: this.abortController.signal });
          if (!response.ok || !this.isConnected) return;
          const documentFragment = new DOMParser().parseFromString(await response.text(), 'text/html');
          const replacement = documentFragment.querySelector('product-recommendations product-carousel');
          if (replacement && this.isConnected) {
            this.hidden = false;
            this.replaceChildren(replacement);
            revealSection(this);
          }
        } catch (_) { }
      };
      this.observer = observeNearViewport(this.closest('.shopify-section'), load);
    }

    disconnectedCallback() {
      this.observer?.disconnect();
      this.abortController?.abort();
    }
  }

  class RecentlyViewed extends HTMLElement {
    connectedCallback() {
      try {
        const currentEl = this.querySelector('[data-current-product]');
        const current = currentEl ? JSON.parse(currentEl.textContent) : null;
        const stored = JSON.parse(localStorage.getItem('theme-recent-products') || '[]');
        const valid = (item) => item && Number(item.id) > 0 && typeof item.url === 'string' &&
          item.url.startsWith('/') && !item.url.startsWith('//');
        const history = Array.isArray(stored) ? stored.filter(valid) : [];
        const unique = history.filter((item, index) => history.findIndex(other => other.id === item.id) === index);
        const currentValid = valid(current);
        const recent = unique.filter(item => !currentValid || item.id !== current.id);
        const limit = Math.max(2, Math.min(8, Number(this.dataset.limit) || 4));
        const visible = recent.slice(0, limit);
        if (currentValid) {
          localStorage.setItem('theme-recent-products', JSON.stringify([current, ...recent].slice(0, 8)));
        }
        if (!visible.length) return;

        this.abortController = new AbortController();
        this.observer = observeNearViewport(this.closest('.shopify-section'), () => this.loadCards(visible));
      } catch (_) { this.hidden = true; }
    }

    disconnectedCallback() {
      this.observer?.disconnect();
      this.abortController?.abort();
    }

    async loadCards(products) {
      if (this.hasLoaded) return;
      this.hasLoaded = true;
      const cards = await Promise.all(products.map(async (item) => {
        try {
          const url = new URL(item.url, location.origin);
          if (url.origin !== location.origin) return null;
          url.searchParams.set('section_id', 'recently-viewed-card');
          const response = await fetch(url.toString(), { signal: this.abortController.signal });
          if (!response.ok) return null;
          const fragment = new DOMParser().parseFromString(await response.text(), 'text/html');
          return fragment.querySelector('[data-recent-card]');
        } catch (_) { return null; }
      }));
      if (!this.isConnected) return;
      const track = this.querySelector('[data-recent-track]');
      const ready = cards.filter(Boolean);
      if (!track || !ready.length) return;
      this.hidden = false;
      track.replaceChildren(...ready);
      this.querySelector('product-carousel')?.refresh();
      revealSection(this);
    }
  }
  if (!customElements.get('product-recommendations')) customElements.define('product-recommendations', ProductRecommendations);
  if (!customElements.get('recently-viewed')) customElements.define('recently-viewed', RecentlyViewed);
})();
