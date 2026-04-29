/* compare.js: consolidated compare store + drawer + compare page */

(function () {
  'use strict';

  const STORAGE_KEY = 'fp_compare_products';
  const MAX_ITEMS = 5;

  function readJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* no-op */
    }
  }

  function toId(value) {
    const normalized = String(value || '').trim();
    if (!normalized) return '';
    return normalized;
  }

  function toMoney(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return Math.round(number);
  }

  function normalizeItem(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const id = toId(source.id);
    if (!id) return null;

    const item = { id: id };

    const title = String(source.title || '').trim();
    if (title) item.title = title;

    const url = String(source.url || '').trim();
    if (url) item.url = url;

    const handle = String(source.handle || '').trim();
    if (handle) item.handle = handle;

    const image = String(source.image || '').trim();
    if (image) item.image = image;

    const price = toMoney(source.price);
    if (price !== null) item.price = price;

    const priceFormatted = String(source.priceFormatted || '').trim();
    if (priceFormatted) item.priceFormatted = priceFormatted;

    const variantId = Number(source.variantId);
    if (Number.isFinite(variantId) && variantId > 0) item.variantId = Math.round(variantId);

    return item;
  }

  function normalizeItems(list) {
    if (!Array.isArray(list)) return [];
    const output = [];
    const indexById = Object.create(null);

    list.forEach(function (entry) {
      const normalized = normalizeItem(entry);
      if (!normalized) return;

      const id = normalized.id;
      if (Object.prototype.hasOwnProperty.call(indexById, id)) {
        const existingIndex = indexById[id];
        output[existingIndex] = Object.assign({}, output[existingIndex], normalized);
        return;
      }

      indexById[id] = output.length;
      output.push(normalized);
    });

    return output;
  }

  class CompareStore {
    constructor() {
      this.items = normalizeItems(readJSON(STORAGE_KEY, []));
      this._persist();
      this._boundStorage = this._handleStorage.bind(this);
      window.addEventListener('storage', this._boundStorage);
      this._emitUpdated();
    }

    _persist() {
      this.items = normalizeItems(this.items).slice(0, MAX_ITEMS);
      writeJSON(STORAGE_KEY, this.items);
    }

    _emitUpdated() {
      document.dispatchEvent(new CustomEvent('compare:updated', { detail: this.getList() }));
    }

    _findIndex(id) {
      const normalized = toId(id);
      if (!normalized) return -1;
      return this.items.findIndex(function (item) {
        return item.id === normalized;
      });
    }

    _extractFromButton(button) {
      if (!(button instanceof HTMLElement)) return null;
      const data = button.dataset || {};
      return normalizeItem({
        id: data.productId,
        title: data.productTitle,
        url: data.productUrl,
        handle: data.productHandle,
        image: data.productImage,
        price: data.productPrice,
        priceFormatted: data.productPriceFormatted,
        variantId: data.productVariantId,
      });
    }

    getItems() {
      return this.items.map(function (item) {
        return Object.assign({}, item);
      });
    }

    getList() {
      return this.items.map(function (item) {
        return item.id;
      });
    }

    has(id) {
      return this._findIndex(id) !== -1;
    }

    add(rawItem) {
      const item = normalizeItem(rawItem);
      if (!item) {
        return { added: false, removed: null, list: this.getList() };
      }

      const existingIndex = this._findIndex(item.id);
      if (existingIndex !== -1) {
        this.items[existingIndex] = Object.assign({}, this.items[existingIndex], item);
        this._persist();
        this._emitUpdated();
        return { added: false, removed: null, list: this.getList() };
      }

      this.items.push(item);
      let removed = null;

      if (this.items.length > MAX_ITEMS) {
        removed = this.items.shift() || null;
      }

      this._persist();
      this._emitUpdated();
      return { added: true, removed: removed, list: this.getList() };
    }

    remove(id) {
      const index = this._findIndex(id);
      if (index === -1) return { removed: false, list: this.getList() };

      this.items.splice(index, 1);
      this._persist();
      this._emitUpdated();
      return { removed: true, list: this.getList() };
    }

    toggle(rawItem) {
      const item = normalizeItem(rawItem);
      if (!item) {
        return { added: false, removed: false, removedOverflow: null, list: this.getList() };
      }

      const exists = this.has(item.id);
      if (exists) {
        const result = this.remove(item.id);
        return { added: false, removed: result.removed, removedOverflow: null, list: result.list };
      }

      const result = this.add(item);
      return { added: result.added, removed: false, removedOverflow: result.removed, list: result.list };
    }

    toggleFromButton(button) {
      const item = this._extractFromButton(button);
      return this.toggle(item);
    }

    clear() {
      if (!this.items.length) return;
      this.items = [];
      this._persist();
      this._emitUpdated();
    }

    upsertItems(list) {
      if (!Array.isArray(list) || !list.length) return this.getItems();
      let changed = false;

      list.forEach(
        function (entry) {
          const next = normalizeItem(entry);
          if (!next) return;
          const index = this._findIndex(next.id);
          if (index === -1) return;
          const previous = JSON.stringify(this.items[index]);
          const merged = Object.assign({}, this.items[index], next);
          if (JSON.stringify(merged) === previous) return;
          this.items[index] = merged;
          changed = true;
        }.bind(this)
      );

      if (!changed) return this.getItems();
      this._persist();
      this._emitUpdated();
      return this.getItems();
    }

    _handleStorage(event) {
      if (!event || event.key !== STORAGE_KEY) return;

      const next = normalizeItems(readJSON(STORAGE_KEY, []));
      const previousIds = this.getList().join('|');
      this.items = next;
      this._persist();
      const currentIds = this.getList().join('|');
      if (previousIds !== currentIds) {
        this._emitUpdated();
      }
    }
  }

  if (!window.apCompare) {
    window.apCompare = new CompareStore();
  }
})();



(function () {
  'use strict';

  const OPEN_CLASS = 'is-open';
  const LOCK_CLASS = 'compare-drawer-scroll-lock';
  const CLOSE_ANIMATION_DURATION = 240;
  const STORAGE_KEY = 'fp_compare_products';
  const MAX_ITEMS = 5;

  function escapeHtml(value) {
    return String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function readJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function normalizeItem(entry) {
    const source = entry && typeof entry === 'object' ? entry : {};
    const id = String(source.id || '').trim();
    if (!id) return null;

    const item = { id: id };

    const title = String(source.title || '').trim();
    if (title) item.title = title;

    const url = String(source.url || '').trim();
    if (url) item.url = url;

    const image = String(source.image || '').trim();
    if (image) item.image = image;

    const priceFormatted = String(source.priceFormatted || '').trim();
    if (priceFormatted) item.priceFormatted = priceFormatted;

    const price = Number(source.price);
    if (Number.isFinite(price)) item.price = Math.round(price);

    return item;
  }

  class CompareDrawer extends HTMLElement {
    constructor() {
      super();
      this.panel = null;
      this.listNode = null;
      this.statusNode = null;
      this.emptyNode = null;
      this.clearNode = null;
      this.compareNode = null;
      this.supportsDialog = false;
      this.closeTimer = 0;
      this.lastFocusedElement = null;

      this.boundDrawerClick = this._handleDrawerClick.bind(this);
      this.boundCompareUpdated = this._handleCompareUpdated.bind(this);
      this.boundOpenEvent = this._handleOpenEvent.bind(this);
      this.boundPanelCancel = this._handlePanelCancel.bind(this);
      this.boundPanelClick = this._handlePanelClick.bind(this);
    }

    connectedCallback() {
      if (this.dataset.compareDrawerInitialized === 'true') return;
      this.dataset.compareDrawerInitialized = 'true';

      this.panel = this.querySelector('[data-compare-drawer-panel]');
      this.listNode = this.querySelector('[data-compare-drawer-list]');
      this.statusNode = this.querySelector('[data-compare-drawer-status]');
      this.emptyNode = this.querySelector('[data-compare-drawer-empty]');
      this.clearNode = this.querySelector('[data-compare-drawer-clear]');
      this.compareNode = this.querySelector('[data-compare-drawer-compare]');
      this.supportsDialog = !!(this.panel && typeof this.panel.showModal === 'function');

      this.addEventListener('click', this.boundDrawerClick);
      document.addEventListener('compare:updated', this.boundCompareUpdated);
      document.addEventListener('compare-drawer:open', this.boundOpenEvent);
      if (this.panel) {
        this.panel.addEventListener('cancel', this.boundPanelCancel);
        this.panel.addEventListener('click', this.boundPanelClick);
      }

      this._render();
    }

    disconnectedCallback() {
      this.removeEventListener('click', this.boundDrawerClick);
      document.removeEventListener('compare:updated', this.boundCompareUpdated);
      document.removeEventListener('compare-drawer:open', this.boundOpenEvent);
      if (this.panel) {
        this.panel.removeEventListener('cancel', this.boundPanelCancel);
        this.panel.removeEventListener('click', this.boundPanelClick);
      }
      if (this.closeTimer) {
        window.clearTimeout(this.closeTimer);
        this.closeTimer = 0;
      }
      this._unlockScroll();
    }

    isOpen() {
      return this.classList.contains(OPEN_CLASS);
    }

    open(triggerElement) {
      if (!this.panel || this.isOpen()) return;

      if (this.closeTimer) {
        window.clearTimeout(this.closeTimer);
        this.closeTimer = 0;
      }

      this.lastFocusedElement = triggerElement || document.activeElement;
      this._render();
      if (this.supportsDialog) {
        if (!this.panel.open) {
          try {
            this.panel.showModal();
          } catch (error) {
            this.panel.setAttribute('open', 'open');
          }
        }
        void this.panel.offsetWidth;
      } else {
        this.panel.setAttribute('open', 'open');
      }

      this.classList.add(OPEN_CLASS);
      this.panel.setAttribute('aria-hidden', 'false');
      this._lockScroll();

      const focusTarget = this.querySelector('[data-compare-drawer-close]') || this.panel;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
    }

    close() {
      if (!this.isOpen()) return;

      this.classList.remove(OPEN_CLASS);
      this._unlockScroll();
      if (this.panel) {
        this.panel.setAttribute('aria-hidden', 'true');
        this._schedulePanelClose();
      }

      if (this.lastFocusedElement && typeof this.lastFocusedElement.focus === 'function') {
        this.lastFocusedElement.focus();
      }
    }

    _schedulePanelClose() {
      if (!this.panel) return;

      const closePanel = function () {
        if (this.isOpen()) return;
        if (this.supportsDialog) {
          if (this.panel.open) this.panel.close();
        } else {
          this.panel.removeAttribute('open');
        }
      }.bind(this);

      if (!this.supportsDialog) {
        closePanel();
        return;
      }

      if (this.closeTimer) {
        window.clearTimeout(this.closeTimer);
      }

      this.closeTimer = window.setTimeout(
        function () {
          closePanel();
          this.closeTimer = 0;
        }.bind(this),
        CLOSE_ANIMATION_DURATION
      );
    }

    _getItems() {
      if (window.apCompare && typeof window.apCompare.getItems === 'function') {
        return window.apCompare.getItems();
      }

      const list = readJSON(STORAGE_KEY, []);
      if (!Array.isArray(list)) return [];
      return list
        .map(normalizeItem)
        .filter(Boolean)
        .slice(0, MAX_ITEMS);
    }

    _formatMoney(cents) {
      const amount = Number(cents) || 0;
      if (window.Shopify && typeof window.Shopify.formatMoney === 'function') {
        return window.Shopify.formatMoney(amount, window.Shopify.money_format);
      }

      try {
        const locale = document.documentElement.lang || 'en-US';
        const currency = (window.Shopify && window.Shopify.currency && window.Shopify.currency.active) || 'USD';
        return new Intl.NumberFormat(locale, { style: 'currency', currency: currency }).format(amount / 100);
      } catch (error) {
        return '$' + (amount / 100).toFixed(2);
      }
    }

    _buildItemMarkup(item) {
      const title = escapeHtml(item.title || 'Product');
      const url = escapeHtml(item.url || '#');
      const image = escapeHtml(item.image || '');
      const price = item.priceFormatted ? escapeHtml(item.priceFormatted) : this._formatMoney(item.price || 0);
      const imageMarkup = image
        ? '<a class="compare-drawer__item-image-link" href="' + url + '"><img class="compare-drawer__item-image" src="' + image + '" alt="' + title + '" loading="lazy"></a>'
        : '<div class="compare-drawer__item-image-placeholder" aria-hidden="true"></div>';

      return (
        '<article class="compare-drawer__item" data-compare-id="' +
        escapeHtml(item.id) +
        '">' +
        imageMarkup +
        '<div class="compare-drawer__item-body">' +
        '<p class="compare-drawer__item-title"><a href="' +
        url +
        '">' +
        title +
        '</a></p>' +
        '<p class="compare-drawer__item-price">' +
        price +
        '</p>' +
        '<button type="button" class="compare-drawer__remove" data-compare-drawer-remove data-compare-id="' +
        escapeHtml(item.id) +
        '">Remove</button>' +
        '</div>' +
        '</article>'
      );
    }

    _render() {
      if (!this.listNode || !this.emptyNode || !this.clearNode || !this.compareNode) return;
      const items = this._getItems();
      const count = items.length;

      this.listNode.innerHTML = count ? items.map(this._buildItemMarkup.bind(this)).join('') : '';
      this.emptyNode.hidden = count > 0;
      this.clearNode.disabled = count === 0;

      const canCompare = count >= 2;
      this.compareNode.setAttribute('aria-disabled', canCompare ? 'false' : 'true');

      if (this.statusNode) {
        this.statusNode.textContent = count ? count + '/' + MAX_ITEMS + ' selected' : '';
      }
    }

    _clearAll() {
      if (window.apCompare && typeof window.apCompare.clear === 'function') {
        window.apCompare.clear();
        return;
      }

      localStorage.removeItem(STORAGE_KEY);
      this._render();
      document.dispatchEvent(new CustomEvent('compare:updated', { detail: [] }));
    }

    _removeItem(id) {
      if (!id) return;
      if (window.apCompare && typeof window.apCompare.remove === 'function') {
        window.apCompare.remove(id);
        return;
      }

      const list = readJSON(STORAGE_KEY, []);
      const next = Array.isArray(list)
        ? list.filter(function (item) { return (typeof item === 'string' ? item : item.id) !== id; })
        : [];
      writeJSON(STORAGE_KEY, next);
      this._render();
      document.dispatchEvent(new CustomEvent('compare:updated', { detail: next }));
    }

    _lockScroll() {
      const compensation = Math.max(window.innerWidth - document.documentElement.clientWidth, 0);
      document.documentElement.style.setProperty('--compare-drawer-scrollbar-compensation', compensation + 'px');
      document.documentElement.classList.add(LOCK_CLASS);
      document.body.classList.add(LOCK_CLASS);
    }

    _unlockScroll() {
      document.documentElement.classList.remove(LOCK_CLASS);
      document.body.classList.remove(LOCK_CLASS);
      document.documentElement.style.removeProperty('--compare-drawer-scrollbar-compensation');
    }

    _handleCompareUpdated() {
      this._render();
    }

    _handleOpenEvent(event) {
      const detail = event && event.detail ? event.detail : {};
      this.open(detail.trigger || null);
    }

    _handlePanelCancel(event) {
      event.preventDefault();
      this.close();
    }

    _handlePanelClick(event) {
      if (!this.panel || event.target !== this.panel) return;
      this.close();
    }

    _handleDrawerClick(event) {
      const closeButton = event.target.closest('[data-compare-drawer-close]');
      if (closeButton && this.contains(closeButton)) {
        this.close();
        return;
      }

      const removeButton = event.target.closest('[data-compare-drawer-remove]');
      if (removeButton && this.contains(removeButton)) {
        event.preventDefault();
        this._removeItem(removeButton.dataset.compareId);
        return;
      }

      const clearButton = event.target.closest('[data-compare-drawer-clear]');
      if (clearButton && this.contains(clearButton)) {
        event.preventDefault();
        this._clearAll();
        return;
      }

      const compareButton = event.target.closest('[data-compare-drawer-compare]');
      if (compareButton && this.contains(compareButton) && compareButton.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
      }
    }
  }

  if (!customElements.get('ap-compare-drawer')) {
    customElements.define('ap-compare-drawer', CompareDrawer);
  }
})();



(function () {
  'use strict';

  function escapeHtml(value) {
    return String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function readJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function toProductJsonUrl(item) {
    const handle = String(item && item.handle ? item.handle : '').trim();
    const url = String(item && item.url ? item.url : '').trim();

    if (handle) {
      return '/products/' + encodeURIComponent(handle) + '.js';
    }

    if (!url) return '';

    try {
      const parsed = new URL(url, window.location.origin);
      const pathname = parsed.pathname.replace(/\/$/, '');
      parsed.pathname = pathname.endsWith('.js') ? pathname : pathname + '.js';
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    } catch (error) {
      return url.replace(/\/$/, '') + '.js';
    }
  }

  class ComparePage extends HTMLElement {
    constructor() {
      super();
      this.gridNode = null;
      this.emptyNode = null;
      this.countNode = null;
      this.clearNode = null;
      this.renderToken = 0;

      this.boundHandleClick = this._handleClick.bind(this);
      this.boundHandleCompareUpdate = this._render.bind(this);
    }

    connectedCallback() {
      this.gridNode = this.querySelector('[data-compare-page-grid]');
      this.emptyNode = this.querySelector('[data-compare-page-empty]');
      this.countNode = this.querySelector('[data-compare-page-count]');
      this.clearNode = this.querySelector('[data-compare-page-clear]');
      if (!this.gridNode || !this.emptyNode || !this.countNode || !this.clearNode) return;

      this.addEventListener('click', this.boundHandleClick);
      document.addEventListener('compare:updated', this.boundHandleCompareUpdate);
      this._render();
    }

    disconnectedCallback() {
      this.removeEventListener('click', this.boundHandleClick);
      document.removeEventListener('compare:updated', this.boundHandleCompareUpdate);
    }

    _getStoreItems() {
      if (window.apCompare && typeof window.apCompare.getItems === 'function') {
        return window.apCompare.getItems();
      }

      const raw = readJSON('fp_compare_products', []);
      if (!Array.isArray(raw)) return [];
      return raw
        .map(function (item) {
          if (item && typeof item === 'object') return item;
          return null;
        })
        .filter(Boolean);
    }

    async _render() {
      if (!this.gridNode || !this.emptyNode || !this.countNode || !this.clearNode) return;

      const token = ++this.renderToken;
      const sourceItems = this._getStoreItems();
      const hydratedItems = await this._hydrateItems(sourceItems);
      if (token !== this.renderToken) return;

      if (window.apCompare && typeof window.apCompare.upsertItems === 'function') {
        window.apCompare.upsertItems(hydratedItems);
      }

      const count = hydratedItems.length;
      this.countNode.textContent = count ? count + (count > 1 ? ' products' : ' product') : '0 product';
      this.clearNode.disabled = count === 0;

      if (!count) {
        this.gridNode.innerHTML = '';
        this.emptyNode.hidden = false;
        return;
      }

      this.emptyNode.hidden = true;
      this.gridNode.innerHTML = hydratedItems.map(this._buildItemMarkup.bind(this)).join('');
    }

    async _hydrateItems(items) {
      const list = Array.isArray(items) ? items : [];
      const results = await Promise.all(
        list.map(
          async function (item) {
            const endpoint = toProductJsonUrl(item);
            if (!endpoint) return item;

            try {
              const response = await fetch(endpoint, {
                headers: {
                  Accept: 'application/json',
                  'X-Requested-With': 'XMLHttpRequest',
                },
              });
              if (!response.ok) return item;

              const product = await response.json();
              const firstAvailableVariant = Array.isArray(product.variants)
                ? product.variants.find(function (variant) { return variant && variant.available; }) || product.variants[0]
                : null;
              const isSingleVariant = Array.isArray(product.variants) && product.variants.length === 1;
              const image = item.image || (Array.isArray(product.images) && product.images.length ? product.images[0] : '');
              const price = typeof product.price === 'number' ? product.price : item.price;

              return Object.assign({}, item, {
                id: String(product.id || item.id || ''),
                handle: product.handle || item.handle || '',
                url: product.url || item.url || (product.handle ? '/products/' + product.handle : ''),
                title: product.title || item.title || '',
                image: image,
                vendor: product.vendor || item.vendor || '',
                type: product.type || item.type || '',
                price: price,
                priceFormatted: this._formatMoney(price),
                variantId: isSingleVariant && firstAvailableVariant ? firstAvailableVariant.id : item.variantId || '',
              });
            } catch (error) {
              return item;
            }
          }.bind(this)
        )
      );

      return results.filter(function (item) {
        return item && item.id;
      });
    }

    _buildItemMarkup(item) {
      const title = escapeHtml(item.title || 'Product');
      const url = escapeHtml(item.url || '#');
      const image = escapeHtml(item.image || '');
      const vendor = escapeHtml(item.vendor || '');
      const type = escapeHtml(item.type || '');
      const removeLabel = escapeHtml(this.dataset.removeLabel || 'Remove');
      const addToCartLabel = escapeHtml(this.dataset.addToCartLabel || 'Add to cart');
      const selectOptionsLabel = escapeHtml(this.dataset.selectOptionsLabel || 'Select options');
      const variantId = Number(item.variantId || 0);
      const addLabel = variantId ? addToCartLabel : selectOptionsLabel;
      const priceLabel = item.priceFormatted ? escapeHtml(item.priceFormatted) : this._formatMoney(item.price || 0);
      const imageMarkup = image
        ? '<a class="compare-page__item-image-link" href="' + url + '"><img class="compare-page__item-image" src="' + image + '" alt="' + title + '" loading="lazy"></a>'
        : '<div class="compare-page__item-image-placeholder" aria-hidden="true"></div>';

      return (
        '<article class="compare-page__item" data-compare-id="' +
        escapeHtml(item.id) +
        '">' +
        imageMarkup +
        '<div class="compare-page__item-body">' +
        '<p class="compare-page__item-title"><a href="' +
        url +
        '">' +
        title +
        '</a></p>' +
        '<p class="compare-page__item-price">' +
        priceLabel +
        '</p>' +
        '<p class="compare-page__item-meta">' +
        (vendor || '-') +
        '</p>' +
        '<p class="compare-page__item-meta">' +
        (type || '-') +
        '</p>' +
        '<div class="compare-page__item-actions">' +
        '<button type="button" class="compare-page__item-add" data-compare-page-add data-compare-id="' +
        escapeHtml(item.id) +
        '" data-variant-id="' +
        escapeHtml(variantId || '') +
        '" data-product-url="' +
        url +
        '">' +
        addLabel +
        '</button>' +
        '<button type="button" class="compare-page__item-remove" data-compare-page-remove data-compare-id="' +
        escapeHtml(item.id) +
        '">' +
        removeLabel +
        '</button>' +
        '</div>' +
        '</div>' +
        '</article>'
      );
    }

    _removeItem(id) {
      if (!id) return;
      if (window.apCompare && typeof window.apCompare.remove === 'function') {
        window.apCompare.remove(id);
      }
    }

    _clearAll() {
      if (window.apCompare && typeof window.apCompare.clear === 'function') {
        window.apCompare.clear();
      }
    }

    _handleClick(event) {
      const clearButton = event.target.closest('[data-compare-page-clear]');
      if (clearButton && this.contains(clearButton)) {
        event.preventDefault();
        this._clearAll();
        return;
      }

      const removeButton = event.target.closest('[data-compare-page-remove]');
      if (removeButton && this.contains(removeButton)) {
        event.preventDefault();
        this._removeItem(removeButton.dataset.compareId);
        return;
      }

      const addButton = event.target.closest('[data-compare-page-add]');
      if (addButton && this.contains(addButton)) {
        event.preventDefault();
        this._handleAdd(addButton);
      }
    }

    _handleAdd(button) {
      const variantId = Number(button.dataset.variantId || 0);
      const productUrl = button.dataset.productUrl || '';
      if (!variantId) {
        if (productUrl) window.location.href = productUrl;
        return;
      }

      if (button.classList.contains('is-loading')) return;
      button.classList.add('is-loading');
      button.setAttribute('aria-busy', 'true');

      fetch('/cart/add.js', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          id: variantId,
          quantity: 1,
        }),
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Unable to add item');
          return response.json();
        })
        .then(function () {
          button.classList.remove('is-loading');
          button.removeAttribute('aria-busy');
          document.dispatchEvent(new CustomEvent('cart:updated', { detail: { source: 'compare-page' } }));
        })
        .catch(function () {
          button.classList.remove('is-loading');
          button.removeAttribute('aria-busy');
        });
    }

    _formatMoney(cents) {
      const amount = Number(cents) || 0;
      if (window.Shopify && typeof window.Shopify.formatMoney === 'function') {
        return window.Shopify.formatMoney(amount, window.Shopify.money_format);
      }

      try {
        const locale = document.documentElement.lang || 'en-US';
        const currency = (window.Shopify && window.Shopify.currency && window.Shopify.currency.active) || 'USD';
        return new Intl.NumberFormat(locale, { style: 'currency', currency: currency }).format(amount / 100);
      } catch (error) {
        return '$' + (amount / 100).toFixed(2);
      }
    }
  }

  if (!customElements.get('ap-compare-page')) {
    customElements.define('ap-compare-page', ComparePage);
  }
})();



