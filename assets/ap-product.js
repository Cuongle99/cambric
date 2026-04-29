(function () {
  'use strict';

  var STORAGE_KEYS = {
    wishlist: 'fp_wishlist_products',
    compare: 'fp_compare_products',
  };

  function readJSON(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
    }
  }

  if (!customElements.get('ap-product-list')) {
    class ApProductList extends HTMLElement {}
    customElements.define('ap-product-list', ApProductList);
  }

  if (!customElements.get('ap-load-more')) {
    class ApLoadMore extends HTMLElement {
      connectedCallback() {
        this.host = this.closest('ap-product-list');
        if (!this.host || this.host.dataset.displayMode !== 'grid') return;
        if (this.host.dataset.gridButtonAction !== 'load_more') return;

        this.grid = this.host.querySelector('.product-list-block__grid');
        this.button = this.host.querySelector('[data-pl-load-more]');
        if (!this.grid || !this.button) return;

        this.items = Array.prototype.slice.call(this.grid.querySelectorAll('.product-list-block__grid-item'));
        if (!this.items.length) {
          this.button.hidden = true;
          return;
        }

        this.visibleCount = Math.max(parseInt(this.host.dataset.gridInitialVisible, 10) || this.items.length, 1);
        this.loadStep = Math.max(parseInt(this.host.dataset.gridLoadStep, 10) || this.visibleCount, 1);
        this.visibleCount = Math.min(this.visibleCount, this.items.length);

        this._boundClick = this._onClick.bind(this);
        this.button.addEventListener('click', this._boundClick);
        this._render();
      }

      disconnectedCallback() {
        if (this.button && this._boundClick) {
          this.button.removeEventListener('click', this._boundClick);
        }
      }

      _onClick() {
        this.visibleCount = Math.min(this.visibleCount + this.loadStep, this.items.length);
        this._render();
      }

      _render() {
        this.items.forEach(function (item, index) {
          item.hidden = index >= this.visibleCount;
        }.bind(this));
        this.button.hidden = this.visibleCount >= this.items.length;
      }
    }
    customElements.define('ap-load-more', ApLoadMore);
  }

  if (!customElements.get('ap-quick-add')) {
    class ApProductListQuickAdd extends HTMLElement {
      connectedCallback() {
        this.host = this.closest('ap-product-list') || this.closest('ap-hotspot');
        if (!this.host) return;
        this._boundClick = this._onClick.bind(this);
        this.host.addEventListener('click', this._boundClick);
      }

      disconnectedCallback() {
        if (this.host && this._boundClick) this.host.removeEventListener('click', this._boundClick);
      }

      _onClick(event) {
        var button = event.target.closest('[data-fp-quick-add]');
        if (!button || !this.host.contains(button)) return;
        var variantId = button.dataset.variantId;
        if (!variantId || button.classList.contains('is-loading')) return;

        button.classList.add('is-loading');
        button.setAttribute('aria-busy', 'true');

        fetch('/cart/add.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body: JSON.stringify({ id: Number(variantId), quantity: 1 }),
        })
          .then(function (response) {
            if (!response.ok) throw new Error('Add to cart failed');
            return response.json();
          })
          .then(function () {
            button.classList.remove('is-loading');
            button.removeAttribute('aria-busy');
            document.dispatchEvent(new CustomEvent('cart:updated'));
          })
          .catch(function () {
            button.classList.remove('is-loading');
            button.removeAttribute('aria-busy');
          });
      }
    }
    customElements.define('ap-quick-add', ApProductListQuickAdd);
  }

  if (!customElements.get('ap-wishlist')) {
    class ApProductListWishlist extends HTMLElement {
      connectedCallback() {
        this.host = this.closest('ap-product-list');
        if (!this.host) return;
        this._boundClick = this._onClick.bind(this);
        this._boundUpdated = this._restoreState.bind(this);
        this.host.addEventListener('click', this._boundClick);
        document.addEventListener('wishlist:updated', this._boundUpdated);
        this._restoreState();
      }

      disconnectedCallback() {
        if (this.host && this._boundClick) this.host.removeEventListener('click', this._boundClick);
        document.removeEventListener('wishlist:updated', this._boundUpdated);
      }

      _onClick(event) {
        var button = event.target.closest('[data-fp-wishlist]');
        if (!button || !this.host.contains(button)) return;
        var id = button.dataset.productId;
        if (!id) return;

        if (window.apWishlist && typeof window.apWishlist.toggleFromButton === 'function') {
          window.apWishlist.toggleFromButton(button);
          this._restoreState();
          return;
        }

        var list = readJSON(STORAGE_KEYS.wishlist, []);
        var exists = list.indexOf(id) !== -1;
        list = exists ? list.filter(function (item) { return item !== id; }) : list.concat(id);
        writeJSON(STORAGE_KEYS.wishlist, list);
        this._restoreState();
        document.dispatchEvent(new CustomEvent('wishlist:updated', { detail: list }));
      }

      _restoreState() {
        var list = window.apWishlist && typeof window.apWishlist.getList === 'function'
          ? window.apWishlist.getList()
          : readJSON(STORAGE_KEYS.wishlist, []);

        this.host.querySelectorAll('[data-fp-wishlist]').forEach(function (button) {
          var active = list.indexOf(button.dataset.productId) !== -1;
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
          button.setAttribute('data-tooltip', active ? 'Browse Wishlist' : 'Add to Wishlist');
        });
      }
    }
    customElements.define('ap-wishlist', ApProductListWishlist);
  }

  if (!customElements.get('ap-compare')) {
    class ApProductListCompare extends HTMLElement {
      connectedCallback() {
        this.host = this.closest('ap-product-list');
        if (!this.host) return;
        this._boundClick = this._onClick.bind(this);
        this._boundUpdated = this._restoreState.bind(this);
        this.host.addEventListener('click', this._boundClick);
        document.addEventListener('compare:updated', this._boundUpdated);
        this._restoreState();
      }

      disconnectedCallback() {
        if (this.host && this._boundClick) this.host.removeEventListener('click', this._boundClick);
        document.removeEventListener('compare:updated', this._boundUpdated);
      }

      _onClick(event) {
        var button = event.target.closest('[data-fp-compare]');
        if (!button || !this.host.contains(button)) return;

        var id = button.dataset.productId;
        var title = button.dataset.productTitle;
        var url = button.dataset.productUrl;
        if (!id) return;

        if (window.apCompare && typeof window.apCompare.toggleFromButton === 'function') {
          window.apCompare.toggleFromButton(button);
          this._restoreState();
          document.dispatchEvent(new CustomEvent('compare-drawer:open', { detail: { trigger: button } }));
          return;
        }

        var list = readJSON(STORAGE_KEYS.compare, []);
        var exists = list.some(function (item) { return (typeof item === 'string' ? item : item.id) === id; });
        list = exists
          ? list.filter(function (item) { return (typeof item === 'string' ? item : item.id) !== id; })
          : list.concat({ id: id, title: title || '', url: url || '' }).slice(-5);

        writeJSON(STORAGE_KEYS.compare, list);
        this._restoreState();
        document.dispatchEvent(new CustomEvent('compare:updated', { detail: list }));
        document.dispatchEvent(new CustomEvent('compare-drawer:open', { detail: { trigger: button } }));
      }

      _restoreState() {
        var ids = window.apCompare && typeof window.apCompare.getList === 'function'
          ? window.apCompare.getList()
          : readJSON(STORAGE_KEYS.compare, []).map(function (item) { return typeof item === 'string' ? item : item.id; }).filter(Boolean);

        this.host.querySelectorAll('[data-fp-compare]').forEach(function (button) {
          var active = ids.indexOf(button.dataset.productId) !== -1;
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
          button.setAttribute('data-tooltip', active ? 'Browse Compare' : 'Add to Compare');
        });
      }
    }
    customElements.define('ap-compare', ApProductListCompare);
  }

  if (!customElements.get('ap-quick-view-trigger')) {
    class ApProductQuickView extends HTMLElement {
      connectedCallback() {
        this.host = this.closest('ap-product-list') || document;
        this._boundClick = this._onClick.bind(this);
        this.host.addEventListener('click', this._boundClick);
      }

      disconnectedCallback() {
        if (this.host && this._boundClick) this.host.removeEventListener('click', this._boundClick);
      }

      _onClick(event) {
        var trigger = event.target.closest('[data-fp-quick-view]');
        if (!trigger) return;
        document.dispatchEvent(new CustomEvent('product:quick-view:triggered', { detail: { trigger: trigger } }));
      }
    }
    customElements.define('ap-quick-view-trigger', ApProductQuickView);
  }

  if (!customElements.get('ap-product-card-variants')) {
    class ApProductCardVariants extends HTMLElement {
      connectedCallback() {
        this.swatches = this.querySelectorAll('.product-card__variant-swatch');
        this.card = this.closest('.product-card');
        if (!this.card) return;

        this.primaryImg = this.card.querySelector('.product-card__image-img--primary');
        this.priceCurrent = this.card.querySelector('.product-card__price-current');
        this.priceCompare = this.card.querySelector('.product-card__price-compare');
        this.priceRow = this.card.querySelector('.product-card__price-row');

        if (this.primaryImg) {
          this.defaultImgSrc = this.primaryImg.src;
          this.defaultImgSrcset = this.primaryImg.srcset || '';
        }

        this.swatches.forEach(function (swatch) {
          swatch.addEventListener('mouseenter', this.handleUpdate.bind(this, swatch, false));
          swatch.addEventListener('mouseleave', this.handleRevert.bind(this));
          swatch.addEventListener('click', function () {
            this.swatches.forEach(function (item) { item.classList.remove('active'); });
            swatch.classList.add('active');
            this.handleUpdate(swatch, true);
          }.bind(this));
        }.bind(this));
      }

      handleRevert() {
        var activeSwatch = this.querySelector('.product-card__variant-swatch.active');
        if (activeSwatch) {
          this.handleUpdate(activeSwatch, false);
        } else if (this.primaryImg && this.defaultImgSrc) {
          this.primaryImg.src = this.defaultImgSrc;
          if (this.defaultImgSrcset) this.primaryImg.srcset = this.defaultImgSrcset;
          else this.primaryImg.removeAttribute('srcset');
        }
      }

      handleUpdate(swatch, updatePrice) {
        if (updatePrice === void 0) updatePrice = true;
        if (this.primaryImg && swatch.dataset.targetImg) {
          this.primaryImg.src = swatch.dataset.targetImg;
          if (swatch.dataset.targetSrcset) this.primaryImg.srcset = swatch.dataset.targetSrcset;
          else this.primaryImg.removeAttribute('srcset');
        }

        if (updatePrice) {
          if (this.priceCurrent && swatch.dataset.targetPrice) {
            this.priceCurrent.innerHTML = swatch.dataset.targetPrice;
            if (swatch.dataset.targetSale === 'true') this.priceCurrent.classList.add('is-sale');
            else this.priceCurrent.classList.remove('is-sale');
          }

          if (this.priceCompare) {
            if (swatch.dataset.targetCompare) {
              this.priceCompare.innerHTML = swatch.dataset.targetCompare;
              this.priceCompare.style.display = '';
            } else {
              this.priceCompare.style.display = 'none';
            }
          } else if (swatch.dataset.targetCompare && this.priceRow) {
            var comp = document.createElement('span');
            comp.className = 'product-card__price-compare';
            comp.innerHTML = swatch.dataset.targetCompare;
            this.priceRow.appendChild(comp);
            this.priceCompare = comp;
          }
        }
      }
    }
    customElements.define('ap-product-card-variants', ApProductCardVariants);
  }
})();
