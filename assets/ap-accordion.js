(() => {
  if (customElements.get('ap-accordion')) return;

  class APAccordion extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.allowMultiple = this.dataset.allowMultiple === 'true';
      this.openFirst = this.dataset.openFirst === 'true';
      this.iconOpenSvg = this.dataset.iconOpenSvg || '';
      this.iconCloseSvg = this.dataset.iconCloseSvg || '';
      this.items = Array.from(this.querySelectorAll('[data-accordion-item]'));

      this.items.forEach((item, index) => {
        const trigger = item.querySelector('[data-accordion-trigger]');
        const panel = item.querySelector('[data-accordion-panel]');
        const iconOpen = item.querySelector('[data-icon-open]');
        const iconClose = item.querySelector('[data-icon-close]');

        if (!trigger || !panel) return;

        this.applyIcons(iconOpen, iconClose);
        trigger.addEventListener('click', () => this.toggleItem(item));

        if (this.openFirst && index === 0) {
          this.openItem(item, false);
        } else {
          this.syncIcons(item, false);
        }
      });
    }

    applyIcons(iconOpen, iconClose) {
      if (iconOpen && !iconOpen.innerHTML && this.iconOpenSvg) iconOpen.innerHTML = this.iconOpenSvg;
      if (iconClose && !iconClose.innerHTML && this.iconCloseSvg) iconClose.innerHTML = this.iconCloseSvg;
    }

    syncIcons(item, isOpen) {
      const iconOpen = item.querySelector('[data-icon-open]');
      const iconClose = item.querySelector('[data-icon-close]');
      if (iconOpen) iconOpen.hidden = isOpen;
      if (iconClose) iconClose.hidden = !isOpen;
    }

    toggleItem(item) {
      const isOpen = item.classList.contains('is-open');

      if (isOpen) {
        this.closeItem(item);
        return;
      }

      if (!this.allowMultiple) {
        this.items.forEach((current) => {
          if (current !== item) this.closeItem(current);
        });
      }

      this.openItem(item, true);
    }

    openItem(item, animate = true) {
      const trigger = item.querySelector('[data-accordion-trigger]');
      const panel = item.querySelector('[data-accordion-panel]');
      if (!trigger || !panel) return;

      item.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      this.syncIcons(item, true);

      if (animate) {
        panel.style.maxHeight = `${panel.scrollHeight + panel.offsetHeight}px`;
        window.requestAnimationFrame(() => {
          panel.style.maxHeight = `${panel.scrollHeight + panel.offsetHeight}px`;
        });
      } else {
        panel.style.maxHeight = 'none';
      }
    }

    closeItem(item) {
      const trigger = item.querySelector('[data-accordion-trigger]');
      const panel = item.querySelector('[data-accordion-panel]');
      if (!trigger || !panel) return;

      item.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      panel.style.maxHeight = '0px';
      panel.hidden = true;
      this.syncIcons(item, false);
    }
  }

  customElements.define('ap-accordion', APAccordion);
})();
