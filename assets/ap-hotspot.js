(() => {
  if (customElements.get('ap-hotspot')) return;

  class APHotspot extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.triggerMode = this.dataset.trigger || 'click';
      this.items = Array.from(this.querySelectorAll('[data-hotspot-item]'));

      this.items.forEach((item) => {
        const trigger = item.querySelector('[data-hotspot-trigger]');
        const tooltip = item.querySelector('[data-hotspot-tooltip]');

        if (!trigger || !tooltip) return;

        const open = () => this.toggleItem(item, true);
        const close = () => this.toggleItem(item, false);

        if (this.triggerMode === 'hover') {
          item.addEventListener('mouseenter', open);
          item.addEventListener('mouseleave', close);
        } else {
          trigger.addEventListener('click', (event) => {
            event.preventDefault();
            const isOpen = item.classList.contains('is-open');
            this.closeAll();
            if (!isOpen) this.toggleItem(item, true);
          });
        }
      });

      document.addEventListener('click', this.handleDocumentClick);
    }

    disconnectedCallback() {
      document.removeEventListener('click', this.handleDocumentClick);
    }

    handleDocumentClick = (event) => {
      if (!this.contains(event.target)) this.closeAll();
    };

    closeAll() {
      this.items.forEach((item) => this.toggleItem(item, false));
    }

    toggleItem(item, open) {
      const trigger = item.querySelector('[data-hotspot-trigger]');
      const tooltip = item.querySelector('[data-hotspot-tooltip]');
      if (!trigger || !tooltip) return;

      item.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      tooltip.hidden = !open;
      tooltip.classList.toggle('is-open', open);
    }
  }

  customElements.define('ap-hotspot', APHotspot);
})();
