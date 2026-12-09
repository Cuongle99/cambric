/**
 * Main Page Section Controller
 * Wraps RTE tables in an accessible scrollable region and supports Theme Editor updates.
 */
if (!customElements.get('main-page-section')) {
  class MainPageSection extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.events = new AbortController();
      const { signal } = this.events;

      this.wrapResponsiveTables();
      this.bindEditorLifecycle(signal);
    }

    disconnectedCallback() {
      this.events?.abort();
      this.initialized = false;
    }

    wrapResponsiveTables() {
      const bodyEl = this.querySelector('[data-page-body]');
      if (!bodyEl) return;

      const regionLabel = bodyEl.dataset.tableRegionLabel || 'Table';
      bodyEl.querySelectorAll('table').forEach((table) => {
        if (table.closest('.main-page__table-wrap')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'main-page__table-wrap';
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('tabindex', '0');
        wrapper.setAttribute('aria-label', regionLabel);
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      });
    }

    bindEditorLifecycle(signal) {
      document.addEventListener(
        'shopify:section:load',
        (event) => {
          if (event.target && event.target.contains(this)) {
            this.wrapResponsiveTables();
          }
        },
        { signal }
      );
    }
  }

  customElements.define('main-page-section', MainPageSection);
}
