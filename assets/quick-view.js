(function () {
  'use strict';

  const STORAGE_KEYS = {
    wishlist: 'fp_wishlist_products',
    compare: 'fp_compare_products',
  };
  const SCROLL_LOCK_CLASS = 'quick-view-scroll-lock';
  const VIEW_MODE_MODAL = 'modal';
  const VIEW_MODE_DRAWER = 'drawer';
  const CLOSE_ANIMATION_DURATION = 240;

  const WISHLIST_ICON_MARKUP =
    '<span class="product-card__action-icon product-card__action-icon--wishlist" aria-hidden="true">' +
    '<svg class="product-card__wishlist__icon-svg product-card__wishlist__icon-svg--outline" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>' +
    '<svg class="product-card__wishlist__icon-svg product-card__wishlist__icon-svg--filled" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>' +
    '</span>';

  function waitForSwiper(callback) {
    if (typeof Swiper !== 'undefined') {
      callback();
      return;
    }

    let tries = 0;
    const timer = setInterval(function () {
      if (typeof Swiper !== 'undefined') {
        clearInterval(timer);
        callback();
      } else if (tries > 80) {
        clearInterval(timer);
      }
      tries += 1;
    }, 60);
  }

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

  function escapeHtml(value) {
    return String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function stripHtml(value) {
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  class ApQuickView extends HTMLElement {
    constructor() {
      super();

      this._dialog = null;
      this._bodyNode = null;
      this._statusNode = null;
      this._gallerySwiper = null;

      this._requestId = 0;
      this._isLoading = false;
      this._isSubmitting = false;
      this._activeTrigger = null;
      this._state = null;
      this._viewMode = VIEW_MODE_MODAL;
      this._closeTimer = 0;

      this._boundDocumentClick = this._handleDocumentClick.bind(this);
      this._boundDialogClick = this._handleDialogClick.bind(this);
      this._boundDialogClose = this._handleDialogClose.bind(this);
      this._boundDialogCancel = this._handleDialogCancel.bind(this);
      this._boundWishlistUpdated = this._syncWishlistButtons.bind(this);
      this._boundCompareUpdated = this._syncCompareButtons.bind(this);
    }

    connectedCallback() {
      this._dialog = this.querySelector('[data-quick-view-dialog]');
      this._bodyNode = this.querySelector('[data-quick-view-body]');
      this._statusNode = this.querySelector('[data-quick-view-status]');
      if (!this._dialog || !this._bodyNode || !this._statusNode) return;

      document.addEventListener('click', this._boundDocumentClick);
      this._dialog.addEventListener('click', this._boundDialogClick);
      this._dialog.addEventListener('close', this._boundDialogClose);
      this._dialog.addEventListener('cancel', this._boundDialogCancel);
      document.addEventListener('wishlist:updated', this._boundWishlistUpdated);
      document.addEventListener('compare:updated', this._boundCompareUpdated);

      this._syncWishlistButtons();
      this._syncCompareButtons();
    }

    disconnectedCallback() {
      document.removeEventListener('click', this._boundDocumentClick);
      if (this._dialog) {
        this._dialog.removeEventListener('click', this._boundDialogClick);
        this._dialog.removeEventListener('close', this._boundDialogClose);
        this._dialog.removeEventListener('cancel', this._boundDialogCancel);
      }
      document.removeEventListener('wishlist:updated', this._boundWishlistUpdated);
      document.removeEventListener('compare:updated', this._boundCompareUpdated);
      if (this._closeTimer) {
        window.clearTimeout(this._closeTimer);
        this._closeTimer = 0;
      }
      this._destroyGallerySwiper();
      this._unlockScroll();
    }

    _handleDocumentClick(event) {
      const trigger = event.target.closest('[data-fp-quick-view]');
      if (!trigger) return;

      event.preventDefault();
      if (this._isLoading || this._isSubmitting) return;
      this._openFromTrigger(trigger);
    }

    _handleDialogClick(event) {
      if (!this._dialog) return;
      if (event.target === this._dialog) {
        this._closeDialog();
        return;
      }

      const closeButton = event.target.closest('[data-quick-view-close]');
      if (closeButton) {
        this._closeDialog();
        return;
      }

      const optionButton = event.target.closest('[data-qv-option]');
      if (optionButton) {
        this._selectOption(optionButton.dataset.optionIndex, optionButton.dataset.optionValue);
        return;
      }

      const quantityButton = event.target.closest('[data-qv-qty-action]');
      if (quantityButton) {
        this._changeQuantity(quantityButton.dataset.qvQtyAction);
        return;
      }

      const addButton = event.target.closest('[data-qv-add]');
      if (addButton) {
        this._submitAddToCart();
        return;
      }

      const buyButton = event.target.closest('[data-qv-buy]');
      if (buyButton) {
        this._submitBuyNow();
        return;
      }

      const wishlistButton = event.target.closest('[data-qv-wishlist]');
      if (wishlistButton) {
        this._toggleWishlist(wishlistButton);
        return;
      }

      const compareButton = event.target.closest('[data-qv-compare]');
      if (compareButton) {
        this._toggleCompare(compareButton);
      }
    }

    _handleDialogCancel(event) {
      event.preventDefault();
      this._closeDialog();
    }

    _handleDialogClose() {
      this._destroyGallerySwiper();
      this._unlockScroll();
      this._setStatus('');
      this.classList.remove('is-open');
      if (this._closeTimer) {
        window.clearTimeout(this._closeTimer);
        this._closeTimer = 0;
      }

      if (this._dialog) {
        this._dialog.classList.remove('is-closing');
        this._dialog.classList.remove('is-drawer');
      }
      this._viewMode = VIEW_MODE_MODAL;

      // if (this._activeTrigger && typeof this._activeTrigger.focus === 'function') {
      //   this._activeTrigger.focus({ preventScroll: true });
      // }
    }

    _openFromTrigger(trigger) {
      const productUrl = trigger.dataset.productUrl;
      if (!productUrl) return;
      const requestedMode = String(trigger.dataset.quickViewMode || '').toLowerCase();
      this._viewMode = requestedMode === VIEW_MODE_DRAWER ? VIEW_MODE_DRAWER : VIEW_MODE_MODAL;

      const requestId = ++this._requestId;
      this._activeTrigger = trigger;
      this._isLoading = true;
      trigger.classList.add('is-loading');
      trigger.setAttribute('aria-busy', 'true');
      this._setStatus('Loading product...');
      this._bodyNode.innerHTML = '';

      Promise.all([this._fetchProduct(productUrl), this._fetchCart()])
        .then(
          function (results) {
            if (requestId !== this._requestId) return;
            this._buildInitialState(results[0], results[1], this._viewMode);
            this._render();
            this._openDialog();
          }.bind(this)
        )
        .catch(
          function () {
            if (requestId !== this._requestId) return;
            this._bodyNode.innerHTML = this._buildErrorMarkup(this._viewMode);
            this._openDialog();
          }.bind(this)
        )
        .finally(
          function () {
            if (requestId !== this._requestId) return;
            this._isLoading = false;
            trigger.classList.remove('is-loading');
            trigger.removeAttribute('aria-busy');
            this._setStatus('');
          }.bind(this)
        );
    }

    _openDialog() {
      if (!this._dialog) return;
      const isDrawerMode = this._viewMode === VIEW_MODE_DRAWER;
      if (this._closeTimer) {
        window.clearTimeout(this._closeTimer);
        this._closeTimer = 0;
      }

      this._dialog.classList.remove('is-closing');
      this._dialog.classList.toggle('is-drawer', isDrawerMode);

      this._lockScroll();
      if (typeof this._dialog.showModal === 'function') {
        if (!this._dialog.open) {
          this._dialog.showModal();
        }
      } else {
        this._dialog.setAttribute('open', 'open');
      }
      this.classList.add('is-open');

      requestAnimationFrame(
        function () {
          this._initGallerySwiper();
        }.bind(this)
      );

      const closeButton = this._dialog.querySelector('[data-quick-view-close]');
      if (closeButton && typeof closeButton.focus === 'function') {
        closeButton.focus();
      }
    }

    _lockScroll() {
      const compensation = Math.max(window.innerWidth - document.documentElement.clientWidth, 0);
      document.documentElement.style.setProperty('--quick-view-scrollbar-compensation', compensation + 'px');
      document.body.classList.add(SCROLL_LOCK_CLASS);
    }

    _unlockScroll() {
      document.body.classList.remove(SCROLL_LOCK_CLASS);
      document.documentElement.style.removeProperty('--quick-view-scrollbar-compensation');
    }

    _closeDialog() {
      if (!this._dialog) return;
      if (this._dialog.classList.contains('is-closing')) return;

      this.classList.remove('is-open');
      this._dialog.classList.add('is-closing');

      if (this._closeTimer) {
        window.clearTimeout(this._closeTimer);
      }

      this._closeTimer = window.setTimeout(
        function () {
          this._closeTimer = 0;
          if (!this._dialog) return;

          if (typeof this._dialog.close === 'function' && this._dialog.open) {
            this._dialog.close();
            return;
          }

          this._dialog.removeAttribute('open');
          this._handleDialogClose();
        }.bind(this),
        CLOSE_ANIMATION_DURATION
      );
    }

    _setStatus(message) {
      if (!this._statusNode) return;
      this._statusNode.textContent = message || '';
    }

    _fetchProduct(productUrl) {
      const url = this._toProductJsonUrl(productUrl);
      return fetch(url, {
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).then(function (response) {
        if (!response.ok) throw new Error('Product request failed');
        return response.json();
      });
    }

    _toProductJsonUrl(productUrl) {
      try {
        const url = new URL(productUrl, window.location.origin);
        const pathname = url.pathname.replace(/\/$/, '');
        url.pathname = pathname.endsWith('.js') ? pathname : pathname + '.js';
        url.search = '';
        url.hash = '';
        return url.toString();
      } catch (error) {
        return String(productUrl || '').replace(/\/$/, '') + '.js';
      }
    }

    _fetchCart() {
      return fetch('/cart.js', {
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      })
        .then(function (response) {
          if (!response.ok) return { items: [] };
          return response.json();
        })
        .catch(function () {
          return { items: [] };
        });
    }

    _buildInitialState(product, cart, viewMode) {
      this._isSubmitting = false;

      const variants = Array.isArray(product && product.variants) ? product.variants : [];
      const selectedVariant = variants.find(function (variant) {
        return variant && variant.available;
      }) || variants[0] || null;

      const selectedOptions = selectedVariant && Array.isArray(selectedVariant.options) ? selectedVariant.options.slice() : this._buildFallbackOptions(product);
      const images = this._collectImages(product);
      let imageIndex = 0;

      if (selectedVariant && selectedVariant.featured_image && selectedVariant.featured_image.src) {
        const variantImg = String(selectedVariant.featured_image.src).split('?')[0].replace(/^https?:/, '');
        const matchedIndex = images.findIndex(function (img) {
          return String(img).split('?')[0].replace(/^https?:/, '') === variantImg;
        });
        if (matchedIndex >= 0) {
          imageIndex = matchedIndex;
        }
      }

      this._state = {
        product: product || {},
        cart: cart && Array.isArray(cart.items) ? cart : { items: [] },
        selectedVariant: selectedVariant,
        selectedOptions: selectedOptions,
        images: images,
        imageIndex: imageIndex,
        quantity: 1,
        viewMode: viewMode === VIEW_MODE_DRAWER ? VIEW_MODE_DRAWER : VIEW_MODE_MODAL,
        message: '',
        messageType: '',
        submitMode: '',
      };
    }

    _buildFallbackOptions(product) {
      const options = Array.isArray(product && product.options) ? product.options : [];
      return options.map(function (option) {
        if (!option || !Array.isArray(option.values) || !option.values.length) return '';
        return String(option.values[0]);
      });
    }

    _collectImages(product) {
      const images = [];
      if (product && Array.isArray(product.images)) {
        product.images.forEach(function (image) {
          if (typeof image === 'string' && image) {
            images.push(image);
          }
        });
      }

      if (product && typeof product.featured_image === 'string' && product.featured_image) {
        images.unshift(product.featured_image);
      }

      return images.filter(function (image, index, all) {
        return all.indexOf(image) === index;
      });
    }

    _buildErrorMarkup(viewMode) {
      if (viewMode === VIEW_MODE_DRAWER) {
        return '<div class="qv-drawer-panel"><div class="qv-drawer-panel__body"><p class="qv-feedback is-error">Unable to load this product.</p></div></div>';
      }

      return '<div class="qv-panel"><div class="qv-panel__info"><p class="qv-feedback is-error">Unable to load this product.</p></div></div>';
    }

    _render() {
      if (!this._state || !this._bodyNode) return;
      const isDrawerMode = this._state.viewMode === VIEW_MODE_DRAWER;

      this._bodyNode.innerHTML = isDrawerMode ? this._buildDrawerMarkup(this._state) : this._buildMarkup(this._state);
      if (isDrawerMode) {
        this._destroyGallerySwiper();
      } else {
        this._initGallerySwiper();
      }
      this._syncWishlistButtons();
      this._syncCompareButtons();
    }

    _buildMarkup(state) {
      const product = state.product || {};
      const variant = state.selectedVariant;
      const title = escapeHtml(product.title || '');
      const productUrl = escapeHtml(product.url || '#');
      const description = this._truncate(stripHtml(product.description || ''), 220);
      const descriptionMarkup = description ? '<p class="qv-description">' + escapeHtml(description) + '</p>' : '';

      const price = this._buildPrice(product, variant);
      const optionMarkup = this._buildOptions(state, { showSizeGuide: true });
      const galleryMarkup = this._buildGallery(state);

      const inCart = this._getVariantInCart(state.cart, variant && variant.id);
      const qtyLabel = inCart > 0 ? 'Quantity (' + inCart + ' in cart)' : 'Quantity';
      const disabled = !variant || !variant.available || this._isSubmitting;
      const disabledAttr = disabled ? 'disabled' : '';
      const unitPriceCents =
        variant && typeof variant.price === 'number'
          ? variant.price
          : product && typeof product.price === 'number'
            ? product.price
            : 0;
      const totalPriceLabel = this._formatMoney(unitPriceCents * Math.max(Number(state.quantity) || 1, 1));
      const wishlistHandle = escapeHtml(product.handle || '');
      const wishlistImage = escapeHtml(this._resolveSelectedImage(state));
      const wishlistPriceFormatted = escapeHtml(this._formatMoney(unitPriceCents));
      const wishlistVariantId = variant && variant.id ? String(variant.id) : '';
      const addLabel = 'Add to cart - ' + totalPriceLabel;
      const buyLabel = this._isSubmitting && state.submitMode === 'buy' ? 'Processing...' : 'Buy it now';
      const addLoadingClass = this._isSubmitting && state.submitMode === 'cart' ? ' is-loading' : '';

      const messageMarkup = state.message
        ? '<p class="qv-feedback ' + (state.messageType === 'error' ? 'is-error' : 'is-success') + '">' + escapeHtml(state.message) + '</p>'
        : '';

      return (
        '<div class="qv-panel">' +
        '<div class="qv-panel__gallery">' +
        galleryMarkup +
        '</div>' +
        '<div class="qv-panel__info">' +
        '<h3 class="qv-title">' +
        title +
        '</h3>' +
        '<div class="qv-price-row">' +
        '<span class="qv-price-current' +
        (price.isSale ? ' is-sale' : '') +
        '">' +
        price.current +
        '</span>' +
        (price.compare ? '<span class="qv-price-compare">' + price.compare + '</span>' : '') +
        (price.discount > 0 ? '<span class="qv-discount">' + price.discount + '% OFF</span>' : '') +
        '</div>' +
        descriptionMarkup +
        optionMarkup +
        '<p class="qv-qty-label">' +
        escapeHtml(qtyLabel) +
        '</p>' +
        '<div class="qv-qty" role="group" aria-label="Quantity">' +
        '<button type="button" class="qv-qty-btn" data-qv-qty-action="decrease" ' +
        (state.quantity <= 1 || this._isSubmitting ? 'disabled' : '') +
        '>&minus;</button>' +
        '<span class="qv-qty-value">' +
        state.quantity +
        '</span>' +
        '<button type="button" class="qv-qty-btn" data-qv-qty-action="increase" ' +
        (this._isSubmitting ? 'disabled' : '') +
        '>+</button>' +
        '</div>' +
        '<div class="qv-actions">' +
        '<button type="button" class="qv-btn-add' +
        addLoadingClass +
        '" data-qv-add ' +
        disabledAttr +
        '>' +
        '<span class="qv-btn-add__label">' +
        escapeHtml(addLabel) +
        '</span>' +
        '<span class="qv-btn-add__spinner" aria-hidden="true"></span>' +
        '</button>' +
        '<div class="qv-icon-actions">' +
        '<button type="button" class="qv-icon-btn product-card__wishlist__button" data-qv-wishlist data-product-id="' +
        escapeHtml(product.id) +
        '" data-product-handle="' +
        wishlistHandle +
        '" data-product-url="' +
        productUrl +
        '" data-product-title="' +
        title +
        '" data-product-image="' +
        wishlistImage +
        '" data-product-price="' +
        unitPriceCents +
        '" data-product-price-formatted="' +
        wishlistPriceFormatted +
        '" data-product-variant-id="' +
        escapeHtml(wishlistVariantId) +
        '" aria-label="Add to wishlist: ' +
        title +
        '" aria-pressed="false">' +
        WISHLIST_ICON_MARKUP +
        '</button>' +
        '<button type="button" class="qv-icon-btn product-card__compare__button" data-qv-compare data-product-id="' +
        escapeHtml(product.id) +
        '" data-product-handle="' +
        wishlistHandle +
        '" data-product-title="' +
        title +
        '" data-product-url="' +
        productUrl +
        '" data-product-image="' +
        wishlistImage +
        '" data-product-price="' +
        unitPriceCents +
        '" data-product-price-formatted="' +
        wishlistPriceFormatted +
        '" data-product-variant-id="' +
        escapeHtml(wishlistVariantId) +
        '" aria-label="Compare: ' +
        title +
        '" aria-pressed="false">' +
        '<span class="product-card__action-icon product-card__action-icon--compare" aria-hidden="true"></span>' +
        '</button>' +
        '</div>' +
        '<button type="button" class="qv-btn-buy" data-qv-buy ' +
        disabledAttr +
        '>' +
        escapeHtml(buyLabel) +
        '</button>' +
        '</div>' +
        messageMarkup +
        '<a class="qv-link" href="' +
        productUrl +
        '">View full details <span aria-hidden="true">&#8599;</span></a>' +
        '</div>' +
        '</div>'
      );
    }

    _buildDrawerMarkup(state) {
      const product = state.product || {};
      const variant = state.selectedVariant;
      const title = escapeHtml(product.title || '');
      const productUrl = escapeHtml(product.url || '#');
      const price = this._buildPrice(product, variant);
      const optionMarkup = this._buildOptions(state, { showSizeGuide: false });
      const summaryImageMarkup = this._buildDrawerSummaryImage(state, title);
      const inCart = this._getVariantInCart(state.cart, variant && variant.id);
      const qtyLabel = inCart > 0 ? 'Quantity (' + inCart + ' in cart)' : 'Quantity';
      const disabled = !variant || !variant.available || this._isSubmitting;
      const disabledAttr = disabled ? 'disabled' : '';
      const unitPriceCents =
        variant && typeof variant.price === 'number'
          ? variant.price
          : product && typeof product.price === 'number'
            ? product.price
            : 0;
      const totalPriceLabel = this._formatMoney(unitPriceCents * Math.max(Number(state.quantity) || 1, 1));
      const wishlistHandle = escapeHtml(product.handle || '');
      const wishlistImage = escapeHtml(this._resolveSelectedImage(state));
      const wishlistPriceFormatted = escapeHtml(this._formatMoney(unitPriceCents));
      const wishlistVariantId = variant && variant.id ? String(variant.id) : '';
      const addLabel = 'Add to cart - ' + totalPriceLabel;
      const buyLabel = this._isSubmitting && state.submitMode === 'buy' ? 'Processing...' : 'Buy it now';
      const addLoadingClass = this._isSubmitting && state.submitMode === 'cart' ? ' is-loading' : '';
      const messageMarkup = state.message
        ? '<p class="qv-feedback ' + (state.messageType === 'error' ? 'is-error' : 'is-success') + '">' + escapeHtml(state.message) + '</p>'
        : '';

      return (
        '<div class="qv-drawer-panel">' +
        '<div class="qv-drawer-panel__body">' +
        '<div class="qv-drawer-summary">' +
        '<div class="qv-drawer-summary__image-wrap">' +
        summaryImageMarkup +
        '</div>' +
        '<div class="qv-drawer-summary__meta">' +
        '<h3 class="qv-drawer-title">' +
        title +
        '</h3>' +
        '<div class="qv-price-row qv-price-row--drawer">' +
        '<span class="qv-price-current qv-price-current--drawer' +
        (price.isSale ? ' is-sale' : '') +
        '">' +
        price.current +
        '</span>' +
        (price.compare ? '<span class="qv-price-compare qv-price-compare--drawer">' + price.compare + '</span>' : '') +
        (price.discount > 0 ? '<span class="qv-discount">' + price.discount + '% OFF</span>' : '') +
        '</div>' +
        '</div>' +
        '</div>' +
        optionMarkup +
        '<p class="qv-qty-label">' +
        escapeHtml(qtyLabel) +
        '</p>' +
        '<div class="qv-qty" role="group" aria-label="Quantity">' +
        '<button type="button" class="qv-qty-btn" data-qv-qty-action="decrease" ' +
        (state.quantity <= 1 || this._isSubmitting ? 'disabled' : '') +
        '>&minus;</button>' +
        '<span class="qv-qty-value">' +
        state.quantity +
        '</span>' +
        '<button type="button" class="qv-qty-btn" data-qv-qty-action="increase" ' +
        (this._isSubmitting ? 'disabled' : '') +
        '>+</button>' +
        '</div>' +
        '<div class="qv-drawer-actions-row">' +
        '<button type="button" class="qv-btn-add qv-btn-add--drawer' +
        addLoadingClass +
        '" data-qv-add ' +
        disabledAttr +
        '>' +
        '<span class="qv-btn-add__label">' +
        escapeHtml(addLabel) +
        '</span>' +
        '<span class="qv-btn-add__spinner" aria-hidden="true"></span>' +
        '</button>' +
        '<div class="qv-icon-actions qv-icon-actions--drawer">' +
        '<button type="button" class="qv-icon-btn product-card__wishlist__button" data-qv-wishlist data-product-id="' +
        escapeHtml(product.id) +
        '" data-product-handle="' +
        wishlistHandle +
        '" data-product-url="' +
        productUrl +
        '" data-product-title="' +
        title +
        '" data-product-image="' +
        wishlistImage +
        '" data-product-price="' +
        unitPriceCents +
        '" data-product-price-formatted="' +
        wishlistPriceFormatted +
        '" data-product-variant-id="' +
        escapeHtml(wishlistVariantId) +
        '" aria-label="Add to wishlist: ' +
        title +
        '" aria-pressed="false">' +
        WISHLIST_ICON_MARKUP +
        '</button>' +
        '<button type="button" class="qv-icon-btn product-card__compare__button" data-qv-compare data-product-id="' +
        escapeHtml(product.id) +
        '" data-product-handle="' +
        wishlistHandle +
        '" data-product-title="' +
        title +
        '" data-product-url="' +
        productUrl +
        '" data-product-image="' +
        wishlistImage +
        '" data-product-price="' +
        unitPriceCents +
        '" data-product-price-formatted="' +
        wishlistPriceFormatted +
        '" data-product-variant-id="' +
        escapeHtml(wishlistVariantId) +
        '" aria-label="Compare: ' +
        title +
        '" aria-pressed="false">' +
        '<span class="product-card__action-icon product-card__action-icon--compare" aria-hidden="true"></span>' +
        '</button>' +
        '</div>' +
        '</div>' +
        '<button type="button" class="qv-btn-buy qv-btn-buy--drawer" data-qv-buy ' +
        disabledAttr +
        '>' +
        escapeHtml(buyLabel) +
        '</button>' +
        messageMarkup +
        '<a class="qv-link qv-link--drawer" href="' +
        productUrl +
        '">View full details <span aria-hidden="true">&#8599;</span></a>' +
        '</div>' +
        '</div>'
      );
    }

    _resolveSelectedImage(state) {
      const fallback = Array.isArray(state && state.images) ? state.images : [];
      const product = state && state.product ? state.product : {};
      const variant = state && state.selectedVariant ? state.selectedVariant : null;
      let imageUrl = '';

      if (variant && variant.featured_image) {
        if (typeof variant.featured_image === 'string') {
          imageUrl = variant.featured_image;
        } else if (variant.featured_image && typeof variant.featured_image.src === 'string') {
          imageUrl = variant.featured_image.src;
        }
      }

      if (!imageUrl && fallback.length) {
        imageUrl = fallback[Math.max(Number(state.imageIndex) || 0, 0)] || fallback[0] || '';
      }

      if (!imageUrl && typeof product.featured_image === 'string') {
        imageUrl = product.featured_image;
      }

      return String(imageUrl || '');
    }

    _buildDrawerSummaryImage(state, fallbackAlt) {
      const variant = state && state.selectedVariant;
      const fallback = Array.isArray(state && state.images) ? state.images : [];
      let imageUrl = '';

      if (variant && variant.featured_image) {
        if (typeof variant.featured_image === 'string') {
          imageUrl = variant.featured_image;
        } else if (variant.featured_image && typeof variant.featured_image.src === 'string') {
          imageUrl = variant.featured_image.src;
        }
      }

      if (!imageUrl && fallback.length) {
        imageUrl = fallback[Math.max(Number(state.imageIndex) || 0, 0)] || fallback[0] || '';
      }

      if (!imageUrl) {
        return '<div class="qv-drawer-summary__image-placeholder" aria-hidden="true"></div>';
      }

      return (
        '<img src="' +
        escapeHtml(imageUrl) +
        '" class="qv-drawer-summary__image" loading="lazy" alt="' +
        escapeHtml(fallbackAlt || '') +
        '">'
      );
    }

    _buildGallery(state) {
      const images = Array.isArray(state.images) ? state.images : [];
      if (!images.length) {
        return '<div class="qv-gallery-placeholder" aria-hidden="true"></div>';
      }

      const slides = images
        .map(function (image) {
          return (
            '<div class="swiper-slide"><div class="qv-gallery-slide"><img src="' +
            escapeHtml(image) +
            '" class="qv-gallery-image" loading="lazy" alt=""></div></div>'
          );
        })
        .join('');

      const navMarkup =
        images.length > 1
          ? '<button type="button" class="qv-gallery-nav qv-gallery-nav--prev" data-qv-gallery-prev aria-label="Previous image">' + '<svg xmlns="http://www.w3.org/2000/svg" width="7" height="11" viewBox="0 0 7 11" fill="none"><path d="M5.5 11L0 5.5L5.5 0L6.47625 0.97625L1.9525 5.5L6.47625 10.0238L5.5 11Z" fill="currentColor"></path></svg>' + '</button>' +
          '<button type="button" class="qv-gallery-nav qv-gallery-nav--next" data-qv-gallery-next aria-label="Next image">' + '<svg xmlns="http://www.w3.org/2000/svg" width="7" height="11" viewBox="0 0 7 11" fill="none"><path d="M1.5 11L7 5.5L1.5 0L0.52375 0.97625L5.0475 5.5L0.52375 10.0238L1.5 11Z" fill="currentColor"></path></svg>' + '</button>'
          : '';

      return (
        '<div class="swiper qv-gallery-swiper" data-qv-gallery-swiper>' +
        '<div class="swiper-wrapper">' +
        slides +
        '</div>' +
        navMarkup +
        '</div>'
      );
    }

    _initGallerySwiper() {
      this._destroyGallerySwiper();

      if (this._state && this._state.viewMode === VIEW_MODE_DRAWER) return;
      if (!this._dialog || !this._dialog.open || !this._bodyNode) return;
      const galleryNode = this._bodyNode.querySelector('[data-qv-gallery-swiper]');
      if (!galleryNode) return;

      const slideCount = galleryNode.querySelectorAll('.swiper-slide').length;
      if (!slideCount) return;

      if (typeof Swiper === 'undefined') {
        waitForSwiper(this._initGallerySwiper.bind(this));
        return;
      }

      const nextEl = this._bodyNode.querySelector('[data-qv-gallery-next]');
      const prevEl = this._bodyNode.querySelector('[data-qv-gallery-prev]');

      this._gallerySwiper = new Swiper(galleryNode, {
        slidesPerView: 1,
        spaceBetween: 0,
        initialSlide: Number(this._state && this._state.imageIndex) || 0,
        loop: slideCount > 1,
        navigation: slideCount > 1 ? { nextEl: nextEl, prevEl: prevEl } : false,
        on: {
          slideChange: function () {
            if (!this._state) return;
            this._state.imageIndex = this._gallerySwiper ? this._gallerySwiper.realIndex : 0;
          }.bind(this),
        },
      });
    }

    _destroyGallerySwiper() {
      if (!this._gallerySwiper) return;
      this._gallerySwiper.destroy(true, true);
      this._gallerySwiper = null;
    }

    _buildPrice(product, variant) {
      const current = variant && typeof variant.price === 'number' ? variant.price : product && typeof product.price === 'number' ? product.price : 0;
      const compare =
        variant && typeof variant.compare_at_price === 'number'
          ? variant.compare_at_price
          : product && typeof product.compare_at_price === 'number'
            ? product.compare_at_price
            : 0;
      const isSale = compare > current;
      const discount = isSale ? Math.round(((compare - current) * 100) / compare) : 0;

      return {
        isSale: isSale,
        discount: discount,
        current: this._formatMoney(current),
        compare: isSale ? this._formatMoney(compare) : '',
      };
    }
    _buildOptions(state, config) {
      const product = state.product || {};
      const optionDefinitions = Array.isArray(product.options) ? product.options : [];
      if (!optionDefinitions.length) return '';
      const renderOptions = config || {};
      const showSizeGuide = renderOptions.showSizeGuide !== false;

      return optionDefinitions
        .map(
          function (option, index) {
            const optionNameRaw = option && option.name ? String(option.name) : 'Option';
            const optionName = escapeHtml(optionNameRaw);
            const selectedValueRaw = state.selectedOptions[index] || '';
            const selectedValue = escapeHtml(selectedValueRaw);
            const values = option && Array.isArray(option.values) ? option.values : [];
            const isColor = /color|colour/i.test(optionNameRaw);
            const isSize = /size/i.test(optionNameRaw);

            const valueMarkup = values
              .map(
                function (value) {
                  const raw = String(value || '');
                  const escaped = escapeHtml(raw);
                  const selectedClass = selectedValueRaw === raw ? ' is-selected' : '';
                  const selectable = this._isOptionSelectable(product, state.selectedOptions, index, raw);
                  const unavailableClass = selectable ? '' : ' is-unavailable';
                  const disabledAttr = selectable ? '' : 'disabled';

                  if (isColor) {
                    const color = this._normalizeSwatchColor(raw);
                    const styleAttr = color ? ' style="--qv-swatch-color:' + escapeHtml(color) + ';"' : '';
                    return (
                      '<button type="button" class="qv-swatch' +
                      selectedClass +
                      unavailableClass +
                      '" data-qv-option data-option-index="' +
                      index +
                      '" data-option-value="' +
                      escaped +
                      '" aria-label="' +
                      optionName +
                      ': ' +
                      escaped +
                      '" aria-pressed="' +
                      (selectedClass ? 'true' : 'false') +
                      '" ' +
                      disabledAttr +
                      styleAttr +
                      '>' +
                      '<span class="qv-swatch-dot" aria-hidden="true"></span>' +
                      '</button>'
                    );
                  }

                  return (
                    '<button type="button" class="qv-chip' +
                    selectedClass +
                    unavailableClass +
                    '" data-qv-option data-option-index="' +
                    index +
                    '" data-option-value="' +
                    escaped +
                    '" aria-pressed="' +
                    (selectedClass ? 'true' : 'false') +
                    '" ' +
                    disabledAttr +
                    '>' +
                    escaped +
                    '</button>'
                  );
                }.bind(this)
              )
              .join('');

            return (
              '<div class="qv-option">' +
              '<div class="qv-option-head">' +
              '<p class="qv-option-label">' +
              optionName +
              ': <strong>' +
              selectedValue +
              '</strong></p>' +
              (showSizeGuide && isSize ? '<a class="qv-size-guide" href="' + escapeHtml(product.url || '#') + '#size-guide">Size guide</a>' : '') +
              '</div>' +
              '<div class="qv-option-values">' +
              valueMarkup +
              '</div>' +
              '</div>'
            );
          }.bind(this)
        )
        .join('');
    }

    _normalizeSwatchColor(value) {
      const normalized = String(value || '').trim();
      if (!normalized) return '';
      if (/^#([0-9a-f]{3,8})$/i.test(normalized)) return normalized;
      if (/^rgb(a)?\(/i.test(normalized)) return normalized;
      if (/^[a-zA-Z]+(?:[ -][a-zA-Z]+)*$/.test(normalized)) {
        return normalized.toLowerCase().replaceAll(' ', '').replaceAll('-', '');
      }
      return '';
    }

    _isOptionSelectable(product, selectedOptions, optionIndex, value) {
      const variants = Array.isArray(product && product.variants) ? product.variants : [];
      if (!variants.length) return false;

      const hasAvailable = variants.some(function (variant) {
        return !!(variant && variant.available);
      });

      return variants.some(function (variant) {
        if (!variant) return false;
        if (hasAvailable && !variant.available) return false;
        const options = Array.isArray(variant.options) ? variant.options : [];
        if (options[optionIndex] !== value) return false;

        for (let index = 0; index < selectedOptions.length; index += 1) {
          if (index === optionIndex) continue;
          if (!selectedOptions[index]) continue;
          if (options[index] !== selectedOptions[index]) return false;
        }
        return true;
      });
    }

    _selectOption(optionIndexRaw, optionValue) {
      if (!this._state || this._isSubmitting) return;
      const optionIndex = Number(optionIndexRaw);
      if (!Number.isFinite(optionIndex) || optionIndex < 0) return;

      this._state.selectedOptions[optionIndex] = String(optionValue || '');
      const nextVariant = this._findVariant(this._state.product, this._state.selectedOptions);
      if (nextVariant) {
        this._state.selectedVariant = nextVariant;
        if (Array.isArray(nextVariant.options)) {
          this._state.selectedOptions = nextVariant.options.slice();
        }
        let variantImgUrl = '';
        if (nextVariant.featured_image) {
          if (typeof nextVariant.featured_image === 'string') {
            variantImgUrl = nextVariant.featured_image;
          } else if (typeof nextVariant.featured_image.src === 'string') {
            variantImgUrl = nextVariant.featured_image.src;
          }
        }

        if (variantImgUrl) {
          const variantImg = String(variantImgUrl).split('?')[0].replace(/^https?:/, '');
          const imageIndex = this._state.images.findIndex(function (img) {
            return String(img).split('?')[0].replace(/^https?:/, '') === variantImg;
          });
          if (imageIndex >= 0) {
            this._state.imageIndex = imageIndex;

            // If the swiper is already initialized, just slide to it to avoid a full re-render jump
            if (this._gallerySwiper && typeof this._gallerySwiper.slideTo === 'function') {
              this._gallerySwiper.slideTo(imageIndex, 300);
            }
          }
        }
      }

      this._state.message = '';
      this._state.messageType = '';
      this._render();
    }

    _findVariant(product, selectedOptions) {
      const variants = Array.isArray(product && product.variants) ? product.variants : [];
      if (!variants.length) return null;

      const exact = variants.find(function (variant) {
        const options = Array.isArray(variant && variant.options) ? variant.options : [];
        if (options.length < selectedOptions.length) return false;
        for (let index = 0; index < selectedOptions.length; index += 1) {
          if (selectedOptions[index] && options[index] !== selectedOptions[index]) return false;
        }
        return true;
      });
      if (exact) return exact;

      const available = variants.find(function (variant) {
        return variant && variant.available;
      });
      return available || variants[0];
    }

    _changeQuantity(action) {
      if (!this._state || this._isSubmitting) return;
      const delta = action === 'decrease' ? -1 : 1;
      const nextQuantity = Math.max((this._state.quantity || 1) + delta, 1);
      if (nextQuantity === this._state.quantity) return;
      this._state.quantity = nextQuantity;
      this._render();
    }
    _submitAddToCart() {
      if (!this._state || this._isSubmitting) return;
      const variant = this._state.selectedVariant;
      if (!variant || !variant.id || !variant.available) return;

      this._isSubmitting = true;
      this._state.submitMode = 'cart';
      this._state.message = '';
      this._state.messageType = '';
      this._render();

      fetch('/cart/add.js', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          id: Number(variant.id),
          quantity: Number(this._state.quantity) || 1,
        }),
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Add failed');
          return response.json();
        })
        .then(
          function () {
            this._isSubmitting = false;
            this._closeDialog();
            document.dispatchEvent(new CustomEvent('cart:updated', { detail: { source: 'quick-view' } }));
          }.bind(this)
        )
        .catch(
          function () {
            this._isSubmitting = false;
            if (!this._state) return;
            this._state.submitMode = '';
            this._state.message = 'Could not add this item. Please try again.';
            this._state.messageType = 'error';
            this._render();
          }.bind(this)
        );
    }

    _submitBuyNow() {
      if (!this._state || this._isSubmitting) return;
      const variant = this._state.selectedVariant;
      if (!variant || !variant.id || !variant.available) return;

      this._isSubmitting = true;
      this._state.submitMode = 'buy';
      this._state.message = '';
      this._state.messageType = '';
      this._render();

      fetch('/cart/add.js', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          id: Number(variant.id),
          quantity: Number(this._state.quantity) || 1,
        }),
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Buy now failed');
          return response.json();
        })
        .then(function () {
          window.location.href = '/checkout';
        })
        .catch(
          function () {
            this._isSubmitting = false;
            if (!this._state) return;
            this._state.submitMode = '';
            this._state.message = 'Could not continue to checkout. Please try again.';
            this._state.messageType = 'error';
            this._render();
          }.bind(this)
        );
    }

    _toggleWishlist(buttonOrId) {
      if (window.apWishlist && typeof window.apWishlist.toggleFromButton === 'function' && buttonOrId instanceof HTMLElement) {
        window.apWishlist.toggleFromButton(buttonOrId);
        this._syncWishlistButtons();
        return;
      }

      const id = String(buttonOrId && buttonOrId.dataset ? buttonOrId.dataset.productId : buttonOrId || '');
      if (!id) return;

      let list = readJSON(STORAGE_KEYS.wishlist, []);
      const exists = list.indexOf(id) !== -1;
      list = exists ? list.filter(function (item) { return item !== id; }) : list.concat(id);
      writeJSON(STORAGE_KEYS.wishlist, list);
      this._syncWishlistButtons();
      document.dispatchEvent(new CustomEvent('wishlist:updated', { detail: list }));
    }

    _toggleCompare(buttonOrData) {
      if (window.apCompare && typeof window.apCompare.toggleFromButton === 'function' && buttonOrData instanceof HTMLElement) {
        window.apCompare.toggleFromButton(buttonOrData);
        this._syncCompareButtons();
        document.dispatchEvent(new CustomEvent('compare-drawer:open'));
        return;
      }

      const id = String(buttonOrData && buttonOrData.dataset ? buttonOrData.dataset.productId : buttonOrData || '');
      const title = String(buttonOrData && buttonOrData.dataset ? buttonOrData.dataset.productTitle : '');
      const url = String(buttonOrData && buttonOrData.dataset ? buttonOrData.dataset.productUrl : '');
      if (!id) return;

      let list = readJSON(STORAGE_KEYS.compare, []);
      const exists = list.some(function (item) { return (typeof item === 'string' ? item : item.id) === id; });
      list = exists
        ? list.filter(function (item) { return (typeof item === 'string' ? item : item.id) !== id; })
        : list.concat({ id: id, title: title || '', url: url || '' }).slice(-5);

      writeJSON(STORAGE_KEYS.compare, list);
      this._syncCompareButtons();
      document.dispatchEvent(new CustomEvent('compare:updated', { detail: list }));
      document.dispatchEvent(new CustomEvent('compare-drawer:open'));
    }

    _syncWishlistButtons() {
      const list = window.apWishlist && typeof window.apWishlist.getList === 'function'
        ? window.apWishlist.getList()
        : readJSON(STORAGE_KEYS.wishlist, []);
      document.querySelectorAll('[data-fp-wishlist], [data-qv-wishlist]').forEach(function (button) {
        const id = String(button.dataset.productId || '');
        if (!id) return;
        const active = list.indexOf(id) !== -1;
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        const tooltip = active
          ? (button.dataset.tooltipActive || 'Browse Wishlist')
          : (button.dataset.tooltipAdd || 'Add to Wishlist');
        button.setAttribute('data-tooltip', tooltip);
      });
    }

    _syncCompareButtons() {
      const ids = window.apCompare && typeof window.apCompare.getList === 'function'
        ? window.apCompare.getList()
        : readJSON(STORAGE_KEYS.compare, [])
          .map(function (item) { return typeof item === 'string' ? item : item.id; })
          .filter(Boolean);
      document.querySelectorAll('[data-fp-compare], [data-qv-compare]').forEach(function (button) {
        const id = String(button.dataset.productId || '');
        if (!id) return;
        const active = ids.indexOf(id) !== -1;
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        const tooltip = active
          ? (button.dataset.tooltipActive || 'Browse Compare')
          : (button.dataset.tooltipAdd || 'Add to Compare');
        button.setAttribute('data-tooltip', tooltip);
      });
    }

    _getVariantInCart(cart, variantId) {
      if (!variantId || !cart || !Array.isArray(cart.items)) return 0;
      return cart.items.reduce(function (total, item) {
        if (!item || Number(item.id) !== Number(variantId)) return total;
        return total + (Number(item.quantity) || 0);
      }, 0);
    }

    _truncate(value, maxLength) {
      const text = String(value || '').trim();
      if (!text || text.length <= maxLength) return text;
      return text.slice(0, maxLength).trim() + '...';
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

  if (!customElements.get('ap-quick-view')) {
    customElements.define('ap-quick-view', ApQuickView);
  }
})();
