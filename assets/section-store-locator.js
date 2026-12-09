if (!customElements.get('store-locator-section')) {
  class StoreLocatorSection extends HTMLElement {
    connectedCallback() {
      this.controller = new AbortController();
      this.cards = [...this.querySelectorAll('[data-store-card]')];
      this.limit = Math.max(1, Number(this.dataset.initialLimit) || 6);
      this.step = Math.max(1, Number(this.dataset.loadStep) || 6);
      this.search = this.querySelector('[data-store-search]');
      this.clearBtn = this.querySelector('[data-clear-search]');
      this.region = this.querySelector('[data-region-filter]');
      this.more = this.querySelector('[data-load-more]');
      this.empty = this.querySelector('[data-store-empty]');
      this.countEl = this.querySelector('[data-store-count]');
      this.progressEl = this.querySelector('[data-store-progress]');
      this.live = this.querySelector('[data-store-live]');
      this.filterAll = this.dataset.filterAll || 'all';
      this.populateRegions();
      this.applyVisibility();
      this.search?.addEventListener('input', () => this.resetLimit(), { signal: this.controller.signal });
      this.region?.addEventListener('change', () => this.resetLimit(), { signal: this.controller.signal });
      this.more?.addEventListener('click', () => this.loadMore(), { signal: this.controller.signal });
      this.clearBtn?.addEventListener('click', () => {
        if (!this.search) return;
        this.search.value = '';
        this.search.focus();
        this.resetLimit();
      }, { signal: this.controller.signal });
      this.querySelector('[data-reset-filters]')?.addEventListener('click', () => {
        if (this.search) this.search.value = '';
        if (this.region) this.region.value = this.filterAll;
        this.resetLimit();
        (this.search || this.region)?.focus();
      }, { signal: this.controller.signal });
      document.addEventListener('shopify:block:select', (event) => {
        if (!this.contains(event.target)) return;
        const card = event.target.closest('[data-store-card]');
        if (!card) return;
        if (this.search) this.search.value = '';
        if (this.region) this.region.value = this.filterAll;
        this.limit = Math.max(this.limit, this.cards.indexOf(card) + 1);
        this.applyVisibility();
        card.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }, { signal: this.controller.signal });
    }

    disconnectedCallback() {
      this.controller?.abort();
    }

    normalize(value) {
      return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
    }

    populateRegions() {
      if (!this.region) return;
      const regions = new Set(this.cards.map(card => card.dataset.region).filter(Boolean));
      [...regions].sort((a, b) => a.localeCompare(b)).forEach(region => {
        const option = document.createElement('option');
        option.value = region;
        option.textContent = region;
        this.region.append(option);
      });
    }

    resetLimit() {
      this.limit = Math.max(1, Number(this.dataset.initialLimit) || 6);
      this.applyVisibility();
    }

    matches(card) {
      const query = this.normalize(this.search?.value);
      const region = this.region?.value || this.filterAll;
      return (!query || this.normalize(card.dataset.search).includes(query)) &&
        (region === this.filterAll || card.dataset.region === region);
    }

    applyVisibility() {
      let shown = 0;
      const matching = this.cards.filter(card => this.matches(card));
      this.cards.forEach(card => {
        const index = matching.indexOf(card);
        card.hidden = index < 0 || index >= this.limit;
        if (!card.hidden) shown += 1;
      });
      if (this.clearBtn) this.clearBtn.hidden = !this.search?.value;
      if (this.more) this.more.hidden = shown >= matching.length;
      if (this.empty) this.empty.hidden = matching.length !== 0;
      if (this.countEl) {
        this.countEl.textContent = (this.dataset.countTemplate || '__SHOWN__ / __TOTAL__')
          .replace('__SHOWN__', String(shown))
          .replace('__TOTAL__', String(matching.length));
      }
      if (this.progressEl) {
        const pct = matching.length > 0 ? Math.min(100, (shown / matching.length) * 100) : 0;
        this.progressEl.style.width = `${pct}%`;
      }
      const footer = this.querySelector('[data-store-footer]');
      if (footer) footer.hidden = shown >= matching.length;
      return shown;
    }

    loadMore() {
      const previous = this.cards.filter(card => !card.hidden).length;
      this.limit += this.step;
      const shown = this.applyVisibility();
      if (this.live) this.live.textContent = (this.dataset.countTemplate || '__SHOWN__ / __TOTAL__')
        .replace('__SHOWN__', String(shown))
        .replace('__TOTAL__', String(this.cards.filter(card => this.matches(card)).length));
      const first = this.cards.filter(card => !card.hidden)[previous];
      const heading = first?.querySelector('h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
        heading.addEventListener('blur', () => heading.removeAttribute('tabindex'), { once: true });
      }
    }
  }
  customElements.define('store-locator-section', StoreLocatorSection);
}
