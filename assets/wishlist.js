(function () {
  'use strict';

  const IDS_STORAGE_KEY = 'fp_wishlist_products';
  const ITEMS_STORAGE_KEY = 'fp_wishlist_products_items';
  const REMOTE_ATTRIBUTE_KEY = 'fp_wishlist_items_v1';
  const REMOTE_SYNC_DELAY = 320;
  const MAX_REMOTE_ITEMS = 80;

  const JSON_HEADERS = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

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

  function normalizeIds(list) {
    if (!Array.isArray(list)) return [];
    const seen = Object.create(null);
    const output = [];

    list.forEach(function (raw) {
      const id = toId(raw);
      if (!id || seen[id]) return;
      seen[id] = true;
      output.push(id);
    });

    return output;
  }

  function toPositiveNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return null;
    return Math.round(number);
  }

  function toMoneyNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return Math.round(number);
  }

  function normalizeItem(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const id = toId(source.id);
    if (!id) return null;

    const item = { id: id };

    const handle = String(source.handle || '').trim();
    if (handle) item.handle = handle;

    const url = String(source.url || '').trim();
    if (url) item.url = url;

    const title = String(source.title || '').trim();
    if (title) item.title = title;

    const image = String(source.image || '').trim();
    if (image) item.image = image;

    const variantId = toPositiveNumber(source.variantId);
    if (variantId) item.variantId = variantId;

    const price = toMoneyNumber(source.price);
    if (price !== null) item.price = price;

    const priceFormatted = String(source.priceFormatted || '').trim();
    if (priceFormatted) item.priceFormatted = priceFormatted;

    return item;
  }

  function parseRemotePayload(rawValue) {
    const payload = String(rawValue || '').trim();
    if (!payload) {
      return { ids: [], items: {} };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(payload);
    } catch (error) {
      parsed = null;
    }

    if (Array.isArray(parsed)) {
      const ids = [];
      const items = {};
      parsed.forEach(function (entry) {
        if (entry && typeof entry === 'object') {
          const normalized = normalizeItem(entry);
          if (!normalized) return;
          ids.push(normalized.id);
          items[normalized.id] = normalized;
          return;
        }

        const id = toId(entry);
        if (!id) return;
        ids.push(id);
      });

      return { ids: normalizeIds(ids), items: items };
    }

    if (parsed && typeof parsed === 'object') {
      const remoteIds = normalizeIds(parsed.ids);
      const items = {};
      const rawItems = parsed.items && typeof parsed.items === 'object' ? parsed.items : {};

      Object.keys(rawItems).forEach(function (key) {
        const normalized = normalizeItem(Object.assign({ id: key }, rawItems[key]));
        if (!normalized) return;
        items[normalized.id] = normalized;
      });

      return { ids: remoteIds, items: items };
    }

    return { ids: [], items: {} };
  }

  function cloneItem(item) {
    return Object.assign({}, item || {});
  }

  function areIdListsEqual(a, b) {
    const listA = normalizeIds(a);
    const listB = normalizeIds(b);
    if (listA.length !== listB.length) return false;

    for (let index = 0; index < listA.length; index += 1) {
      if (listA[index] !== listB[index]) return false;
    }
    return true;
  }

  class WishlistStore {
    constructor() {
      this.customerId = toId(document.body && document.body.dataset ? document.body.dataset.customerId : '');
      this.isLoggedIn = !!this.customerId;
      this.ids = normalizeIds(readJSON(IDS_STORAGE_KEY, []));
      this.items = this._readLocalItems(readJSON(ITEMS_STORAGE_KEY, {}));
      this.syncTimer = 0;
      this.syncInProgress = false;
      this.syncQueued = false;

      this._boundHandleStorage = this._handleStorage.bind(this);
      window.addEventListener('storage', this._boundHandleStorage);

      this._persistLocal();
      if (this.isLoggedIn) {
        this._loadFromRemote();
      } else {
        this._emitUpdated();
      }
    }

    _readLocalItems(raw) {
      const items = {};

      if (Array.isArray(raw)) {
        raw.forEach(function (entry) {
          const normalized = normalizeItem(entry);
          if (!normalized) return;
          items[normalized.id] = normalized;
        });
        return items;
      }

      if (!raw || typeof raw !== 'object') return items;

      Object.keys(raw).forEach(function (key) {
        const normalized = normalizeItem(Object.assign({ id: key }, raw[key]));
        if (!normalized) return;
        items[normalized.id] = normalized;
      });

      return items;
    }

    _persistLocal() {
      const ids = normalizeIds(this.ids);
      const payload = {};

      ids.forEach(
        function (id) {
          const source = normalizeItem(this.items[id] || { id: id });
          if (!source) return;
          payload[id] = source;
        }.bind(this)
      );

      this.ids = ids;
      this.items = payload;

      writeJSON(IDS_STORAGE_KEY, this.ids);
      writeJSON(ITEMS_STORAGE_KEY, payload);
    }

    _emitUpdated() {
      document.dispatchEvent(new CustomEvent('wishlist:updated', { detail: this.ids.slice() }));
    }

    getList() {
      return this.ids.slice();
    }

    getItems() {
      return this.ids.map(
        function (id) {
          return cloneItem(this.items[id] || { id: id });
        }.bind(this)
      );
    }

    has(id) {
      const normalized = toId(id);
      if (!normalized) return false;
      return this.ids.indexOf(normalized) !== -1;
    }

    add(rawItem) {
      const item = normalizeItem(rawItem);
      if (!item) return this.getList();

      const exists = this.has(item.id);
      if (!exists) {
        this.ids = [item.id].concat(this.ids);
      }
      this.items[item.id] = Object.assign({}, this.items[item.id] || {}, item);

      this._persistLocal();
      this._emitUpdated();
      this._scheduleRemoteSync();
      return this.getList();
    }

    remove(id) {
      const normalized = toId(id);
      if (!normalized) return this.getList();
      if (!this.has(normalized)) return this.getList();

      this.ids = this.ids.filter(function (entry) {
        return entry !== normalized;
      });
      delete this.items[normalized];

      this._persistLocal();
      this._emitUpdated();
      this._scheduleRemoteSync();
      return this.getList();
    }

    toggle(rawItem) {
      const item = normalizeItem(rawItem);
      if (!item) return this.getList();

      if (this.has(item.id)) {
        return this.remove(item.id);
      }
      return this.add(item);
    }

    toggleFromButton(button) {
      if (!(button instanceof HTMLElement)) return this.getList();
      return this.toggle(this._extractItemFromButton(button));
    }

    upsertItems(rawItems) {
      if (!Array.isArray(rawItems) || !rawItems.length) return this.getItems();
      let changed = false;

      rawItems.forEach(
        function (entry) {
          const normalized = normalizeItem(entry);
          if (!normalized) return;
          if (!this.has(normalized.id)) return;

          const nextValue = Object.assign({}, this.items[normalized.id] || {}, normalized);
          const previousSerialized = JSON.stringify(this.items[normalized.id] || {});
          const nextSerialized = JSON.stringify(nextValue);
          if (previousSerialized === nextSerialized) return;

          this.items[normalized.id] = nextValue;
          changed = true;
        }.bind(this)
      );

      if (!changed) return this.getItems();
      this._persistLocal();
      this._scheduleRemoteSync();
      return this.getItems();
    }

    _extractItemFromButton(button) {
      const dataset = button.dataset || {};
      return normalizeItem({
        id: dataset.productId,
        handle: dataset.productHandle,
        url: dataset.productUrl,
        title: dataset.productTitle,
        image: dataset.productImage,
        price: dataset.productPrice,
        priceFormatted: dataset.productPriceFormatted,
        variantId: dataset.productVariantId,
      });
    }

    async _loadFromRemote() {
      try {
        const response = await fetch('/cart.js', { headers: JSON_HEADERS });
        if (!response.ok) throw new Error('Unable to load cart');

        const cart = await response.json();
        const attributes = cart && cart.attributes && typeof cart.attributes === 'object' ? cart.attributes : {};
        const remote = parseRemotePayload(attributes[REMOTE_ATTRIBUTE_KEY]);
        const mergedIds = normalizeIds(remote.ids.concat(this.ids)).slice(0, MAX_REMOTE_ITEMS);
        const mergedItems = {};

        mergedIds.forEach(
          function (id) {
            mergedItems[id] = Object.assign(
              { id: id },
              remote.items[id] || {},
              this.items[id] || {}
            );
          }.bind(this)
        );

        const changed = !areIdListsEqual(this.ids, mergedIds);
        this.ids = mergedIds;
        this.items = mergedItems;
        this._persistLocal();
        this._emitUpdated();

        if (changed || !areIdListsEqual(remote.ids, mergedIds)) {
          this._scheduleRemoteSync();
        }
      } catch (error) {
        this._emitUpdated();
      }
    }

    _buildRemotePayload() {
      const payload = this.ids.slice(0, MAX_REMOTE_ITEMS).map(
        function (id) {
          const source = normalizeItem(this.items[id] || { id: id });
          if (!source) return null;
          return source;
        }.bind(this)
      ).filter(Boolean);

      return JSON.stringify(payload);
    }

    _scheduleRemoteSync() {
      if (!this.isLoggedIn) return;
      if (this.syncTimer) {
        window.clearTimeout(this.syncTimer);
      }

      this.syncTimer = window.setTimeout(
        function () {
          this.syncTimer = 0;
          this._syncRemote();
        }.bind(this),
        REMOTE_SYNC_DELAY
      );
    }

    async _syncRemote() {
      if (!this.isLoggedIn) return;
      if (this.syncInProgress) {
        this.syncQueued = true;
        return;
      }

      this.syncInProgress = true;
      const payload = new URLSearchParams();
      payload.set('attributes[' + REMOTE_ATTRIBUTE_KEY + ']', this._buildRemotePayload());

      try {
        await fetch('/cart/update.js', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: payload,
        });
      } catch (error) {
        /* no-op */
      } finally {
        this.syncInProgress = false;
        if (this.syncQueued) {
          this.syncQueued = false;
          this._scheduleRemoteSync();
        }
      }
    }

    _handleStorage(event) {
      if (!event || !event.key) return;
      if (event.key !== IDS_STORAGE_KEY && event.key !== ITEMS_STORAGE_KEY) return;

      const nextIds = normalizeIds(readJSON(IDS_STORAGE_KEY, []));
      const nextItems = this._readLocalItems(readJSON(ITEMS_STORAGE_KEY, {}));
      const changed = !areIdListsEqual(this.ids, nextIds);

      this.ids = nextIds;
      this.items = nextItems;
      this._persistLocal();
      if (changed) {
        this._emitUpdated();
      }
    }
  }

  if (!window.apWishlist) {
    window.apWishlist = new WishlistStore();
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

  class WishlistPage extends HTMLElement {
    constructor() {
      super();
      this.gridNode = null;
      this.emptyNode = null;
      this.countNode = null;
      this.renderToken = 0;
      this.boundHandleClick = this._handleClick.bind(this);
      this.boundHandleWishlistUpdate = this._render.bind(this);
    }

    connectedCallback() {
      this.gridNode = this.querySelector('[data-wishlist-page-grid]');
      this.emptyNode = this.querySelector('[data-wishlist-page-empty]');
      this.countNode = this.querySelector('[data-wishlist-page-count]');
      if (!this.gridNode || !this.emptyNode || !this.countNode) return;

      this.addEventListener('click', this.boundHandleClick);
      document.addEventListener('wishlist:updated', this.boundHandleWishlistUpdate);
      this._render();
    }

    disconnectedCallback() {
      this.removeEventListener('click', this.boundHandleClick);
      document.removeEventListener('wishlist:updated', this.boundHandleWishlistUpdate);
    }

    async _render() {
      if (!this.gridNode || !this.emptyNode || !this.countNode) return;

      const token = ++this.renderToken;
      const store = window.apWishlist;
      const sourceItems = store && typeof store.getItems === 'function' ? store.getItems() : [];
      const hydratedItems = await this._hydrateItems(sourceItems);
      if (token !== this.renderToken) return;

      if (store && typeof store.upsertItems === 'function') {
        store.upsertItems(hydratedItems);
      }

      if (!hydratedItems.length) {
        this.gridNode.innerHTML = '';
        this.emptyNode.hidden = false;
        this.countNode.textContent = '0 items';
        return;
      }

      this.emptyNode.hidden = true;
      this.countNode.textContent = hydratedItems.length + (hydratedItems.length > 1 ? ' items' : ' item');
      this.gridNode.innerHTML = hydratedItems.map(this._buildItemMarkup.bind(this)).join('');
    }

    async _hydrateItems(items) {
      const list = Array.isArray(items) ? items : [];
      const results = await Promise.all(
        list.map(
          async function (item) {
            const hasCoreData = item && item.title && item.url && item.image;
            if (hasCoreData) return item;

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
              const fallbackImage = Array.isArray(product.images) && product.images.length ? product.images[0] : '';
              const firstAvailableVariant = Array.isArray(product.variants)
                ? product.variants.find(function (variant) { return variant && variant.available; }) || product.variants[0]
                : null;
              const isSingleVariant = Array.isArray(product.variants) && product.variants.length === 1;
              const nextPrice = typeof product.price === 'number' ? product.price : item.price;

              return Object.assign({}, item, {
                id: String(product.id || item.id || ''),
                handle: product.handle || item.handle || '',
                url: product.url || item.url || (product.handle ? '/products/' + product.handle : ''),
                title: product.title || item.title || '',
                image: item.image || fallbackImage || '',
                price: nextPrice,
                priceFormatted: this._formatMoney(nextPrice),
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
      const removeLabel = escapeHtml(this.dataset.removeLabel || 'Remove');
      const addToCartLabel = escapeHtml(this.dataset.addToCartLabel || 'Add to cart');
      const selectOptionsLabel = escapeHtml(this.dataset.selectOptionsLabel || 'Select options');
      const hasVariant = !!Number(item.variantId);
      const addLabel = hasVariant ? addToCartLabel : selectOptionsLabel;
      const priceLabel = item.priceFormatted
        ? escapeHtml(item.priceFormatted)
        : this._formatMoney(typeof item.price === 'number' ? item.price : 0);

      const imageMarkup = image
        ? '<a class="wishlist-page__item-image-link" href="' + url + '"><img class="wishlist-page__item-image" src="' + image + '" alt="' + title + '" loading="lazy"></a>'
        : '<div class="wishlist-page__item-image-placeholder" aria-hidden="true"></div>';

      return (
        '<article class="wishlist-page__item" data-wishlist-id="' +
        escapeHtml(item.id) +
        '">' +
        imageMarkup +
        '<div class="wishlist-page__item-body">' +
        '<p class="wishlist-page__item-title"><a href="' +
        url +
        '">' +
        title +
        '</a></p>' +
        '<p class="wishlist-page__item-price">' +
        priceLabel +
        '</p>' +
        '<div class="wishlist-page__item-actions">' +
        '<button type="button" class="wishlist-page__item-add" data-wishlist-add data-wishlist-id="' +
        escapeHtml(item.id) +
        '" data-variant-id="' +
        escapeHtml(item.variantId || '') +
        '" data-product-url="' +
        url +
        '">' +
        addLabel +
        '</button>' +
        '<button type="button" class="wishlist-page__item-remove" data-wishlist-remove data-wishlist-id="' +
        escapeHtml(item.id) +
        '">' +
        removeLabel +
        '</button>' +
        '</div>' +
        '</div>' +
        '</article>'
      );
    }

    _handleClick(event) {
      const removeButton = event.target.closest('[data-wishlist-remove]');
      if (removeButton && this.contains(removeButton)) {
        event.preventDefault();
        this._removeItem(removeButton.dataset.wishlistId);
        return;
      }

      const addButton = event.target.closest('[data-wishlist-add]');
      if (addButton && this.contains(addButton)) {
        event.preventDefault();
        this._handleAdd(addButton);
      }
    }

    _removeItem(id) {
      const store = window.apWishlist;
      if (!store || typeof store.remove !== 'function') return;
      store.remove(id);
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
          document.dispatchEvent(new CustomEvent('cart:updated', { detail: { source: 'wishlist-page' } }));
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

  if (!customElements.get('ap-wishlist-page')) {
    customElements.define('ap-wishlist-page', WishlistPage);
  }
})();


