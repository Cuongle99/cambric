(() => {
  'use strict';

  if (!customElements.get('product-card-quick-add')) {
    class ProductCardQuickAdd extends HTMLElement {
      connectedCallback() {
        this.events?.abort();
        this.events = new AbortController();
        const { signal } = this.events;

        this.button = this.querySelector('[data-quick-add-direct], [data-quick-add-modal-trigger]');
        this.form = this.querySelector('[data-quick-add-form]');
        this.status = this.querySelector('[data-live-status]');
        if (!this.button) return;

        this.button.addEventListener('click', (event) => this.handleClick(event), { signal });
        if (this.form) {
          this.form.addEventListener('submit', (event) => this.handleClick(event), { signal });
        }
      }

      disconnectedCallback() {
        this.events?.abort();
      }

      async handleClick(event) {
        const spinner = this.querySelector('.product-carousel-card__add-btn-spinner');
        const icon = this.querySelector('.product-carousel-card__add-btn-icon');

        if (this.button.hasAttribute('data-quick-add-modal-trigger')) {
          const productUrl = this.button.dataset.productUrl || this.button.getAttribute('href');
          const modal = document.querySelector('quick-add-modal');
          if (modal && typeof modal.open === 'function' && productUrl) {
            if (event) {
              event.preventDefault();
              event.stopPropagation();
            }
            if (this.busy) return;
            this.busy = true;
            this.classList.add('is-active');
            this.button.classList.add('is-loading');
            this.button.setAttribute('aria-busy', 'true');
            this.button.setAttribute('aria-disabled', 'true');
            if (icon) icon.hidden = true;
            if (spinner) spinner.hidden = false;

            const selectedSwatch = this.closest('.product-carousel-card')
              ?.querySelector('.product-carousel-card__swatch-link.is-selected');
            const selectedVariantId = selectedSwatch?.dataset.variantId
              ? Number(selectedSwatch.dataset.variantId)
              : null;

            try {
              await modal.open({
                productUrl,
                variantId: selectedVariantId,
                trigger: this.button
              });
            } finally {
              if (spinner) spinner.hidden = true;
              if (icon) icon.hidden = false;
              this.button.classList.remove('is-loading');
              this.button.removeAttribute('aria-busy');
              this.button.removeAttribute('aria-disabled');
              this.classList.remove('is-active');
              this.busy = false;
            }
          }
          return;
        }

        if (event) {
          event.preventDefault();
          event.stopPropagation();
        }
        if (this.busy) return;
        this.busy = true;

        const label = this.querySelector('[data-btn-text]');
        const original = label ? label.textContent : '';
        const variantId = Number(this.button.dataset.variantId);
        const quantity = Math.max(1, Number(this.button.dataset.minQty || 1));

        this.button.disabled = true;
        this.button.classList.add('is-loading');
        this.button.setAttribute('aria-busy', 'true');
        if (icon) icon.hidden = true;
        if (spinner) spinner.hidden = false;
        if (label) label.textContent = this.dataset.addingText;

        let addedResult = null;
        let addSucceeded = false;

        try {
          if (window.CartPage?.addItems) {
            addedResult = await window.CartPage.addItems(
              [{ id: variantId, quantity }],
              { trigger: this.button, showError: true }
            );
            addSucceeded = true;
          } else {
            const rawUrl = document.body?.dataset?.cartAddUrl || `${window.Shopify?.routes?.root || '/'}cart/add`;
            const response = await fetch(rawUrl.endsWith('.js') ? rawUrl : `${rawUrl}.js`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ items: [{ id: variantId, quantity }] })
            });
            addedResult = await response.json();
            if (!response.ok) {
              throw new Error(addedResult?.description || addedResult?.message || this.dataset.errorText);
            }
            addSucceeded = true;
          }

          if (this.status) {
            this.status.textContent = addedResult?.title || addedResult?.items?.[0]?.title || '';
          }
        } catch (error) {
          if (this.status) this.status.textContent = error?.message || this.dataset.errorText;
        } finally {
          if (label) label.textContent = original;
          if (spinner) spinner.hidden = true;
          if (icon) icon.hidden = false;
          this.button.disabled = false;
          this.button.classList.remove('is-loading');
          this.button.removeAttribute('aria-busy');
          this.busy = false;
        }

        if (addSucceeded && !window.CartPage?.addItems) {
          if (window.CartDrawer?.openAfterAdd) {
            try {
              await window.CartDrawer.openAfterAdd(this.button, addedResult);
            } catch (_) {
              document.dispatchEvent(new CustomEvent('cart:refresh'));
            }
          } else {
            document.dispatchEvent(new CustomEvent('cart:refresh'));
            document.dispatchEvent(new CustomEvent('cart:open', { detail: { trigger: this.button } }));
          }
        }
      }
    }

    customElements.define('product-card-quick-add', ProductCardQuickAdd);
  }
})();
