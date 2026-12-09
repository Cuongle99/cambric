(() => {
  'use strict';

  const formatQuickViewMoney = (cents, { currency = '', moneyFormat = '', lang = 'en' } = {}) => {
    const amountCents = Number(cents || 0);
    if (typeof window !== 'undefined') {
      if (typeof window.formatMoney === 'function') return window.formatMoney(amountCents);
      if (window.Shopify && typeof window.Shopify.formatMoney === 'function' && moneyFormat) {
        return window.Shopify.formatMoney(amountCents, moneyFormat);
      }
    }
    if (currency) {
      try {
        return new Intl.NumberFormat(lang || 'en', {
          style: 'currency',
          currency
        }).format(amountCents / 100);
      } catch (_) {}
    }
    const formatPattern = moneyFormat || '${{amount}}';
    const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;
    const formatWithDelimiters = (number, precision = 2, thousands = ',', decimal = '.') => {
      if (Number.isNaN(number) || number == null) return '0';
      const fixed = (number / 100).toFixed(precision);
      const parts = fixed.split('.');
      const whole = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
      const frac = parts[1] ? `${decimal}${parts[1]}` : '';
      return whole + frac;
    };
    const match = formatPattern.match(placeholderRegex);
    if (match) {
      let value = '';
      switch (match[1]) {
        case 'amount_no_decimals':
          value = formatWithDelimiters(amountCents, 0);
          break;
        case 'amount_with_comma_separator':
          value = formatWithDelimiters(amountCents, 2, '.', ',');
          break;
        case 'amount_no_decimals_with_comma_separator':
          value = formatWithDelimiters(amountCents, 0, '.', ',');
          break;
        default:
          value = formatWithDelimiters(amountCents, 2);
      }
      return formatPattern.replace(placeholderRegex, value);
    }
    return `$${(amountCents / 100).toFixed(2)}`;
  };

  const buildQuickViewUrl = ({ productUrl, sectionId = 'quick-view', variantId = null, optionValueIds = null, origin = 'https://example.com' } = {}) => {
    if (!productUrl) return '';
    const url = new URL(productUrl, origin);
    url.searchParams.set('section_id', sectionId);
    if (Array.isArray(optionValueIds) && optionValueIds.length > 0) {
      url.searchParams.delete('variant');
      url.searchParams.set('option_values', optionValueIds.join(','));
    } else if (variantId !== null && variantId !== undefined && String(variantId).trim() !== '' && Number(variantId) > 0) {
      url.searchParams.delete('option_values');
      url.searchParams.set('variant', String(variantId));
    } else {
      url.searchParams.delete('variant');
      url.searchParams.delete('option_values');
    }
    return url.toString();
  };

  const parseQuantityRules = (source) => {
    const data = source?.dataset || source || {};
    const rawMin = Number.parseInt(data.min, 10);
    const min = Number.isFinite(rawMin) && rawMin >= 1 ? rawMin : 1;
    const rawMax = data.max !== undefined && data.max !== '' && data.max !== null ? Number.parseInt(data.max, 10) : NaN;
    const max = Number.isFinite(rawMax) && rawMax >= min ? rawMax : null;
    const rawStep = Number.parseInt(data.step, 10);
    const step = Number.isFinite(rawStep) && rawStep >= 1 ? rawStep : 1;
    return { min, max, step };
  };

  const clampAndSnapQuantity = (rawValue, rules) => {
    const { min, max, step } = parseQuantityRules(rules);
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsed) || parsed < min) return min;
    let snapped = min + Math.round((parsed - min) / step) * step;
    if (snapped < min) snapped = min;
    if (max !== null && snapped > max) {
      snapped = min + Math.floor((max - min) / step) * step;
      if (snapped < min) snapped = max;
    }
    return snapped;
  };

  const stepQuantity = (currentValue, direction, rules) => {
    const { min, max, step } = parseQuantityRules(rules);
    const parsed = Number.parseInt(currentValue, 10);
    const base = Number.isFinite(parsed) ? parsed : min;
    const delta = direction < 0 ? -step : step;
    const candidate = base + delta;
    if (candidate <= min) return min;
    if (max !== null && candidate >= max) {
      const maxAligned = min + Math.floor((max - min) / step) * step;
      return maxAligned >= min ? maxAligned : max;
    }
    return clampAndSnapQuantity(candidate, { min, max, step });
  };

  const validateQuantity = (rawValue, rules, messages = {}) => {
    const { min, max, step } = parseQuantityRules(rules);
    const str = String(rawValue ?? '').trim();
    if (!/^\d+$/.test(str)) {
      return {
        valid: false,
        value: null,
        message: messages.invalid || 'Please enter a valid whole number quantity.'
      };
    }
    const value = Number(str);
    if (!Number.isSafeInteger(value) || value < 1) {
      return {
        valid: false,
        value: null,
        message: messages.invalid || 'Please enter a valid whole number quantity.'
      };
    }
    if (value < min) {
      return {
        valid: false,
        value,
        message: (messages.min || 'Quantity must be at least __MIN__.').replace('__MIN__', String(min))
      };
    }
    if (max !== null && value > max) {
      return {
        valid: false,
        value,
        message: (messages.max || 'Quantity cannot exceed __MAX__.').replace('__MAX__', String(max))
      };
    }
    if ((value - min) % step !== 0) {
      return {
        valid: false,
        value,
        message: (messages.step || 'Quantity must be in increments of __STEP__ starting from __MIN__.')
          .replace('__STEP__', String(step))
          .replace('__MIN__', String(min))
      };
    }
    return { valid: true, value, message: '' };
  };

  const createRequestGuard = () => {
    let openToken = 0;
    let variantToken = 0;
    let loadController = null;
    let variantController = null;

    const abortController = (ctrl) => {
      if (ctrl && typeof ctrl.abort === 'function') {
        try { ctrl.abort(); } catch (_) {}
      }
    };

    return {
      get openToken() { return openToken; },
      get variantToken() { return variantToken; },
      beginOpen() {
        openToken += 1;
        variantToken += 1;
        abortController(loadController);
        abortController(variantController);
        loadController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        variantController = null;
        return { openToken, signal: loadController?.signal };
      },
      beginVariant() {
        variantToken += 1;
        abortController(variantController);
        variantController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        return { openToken, variantToken, signal: variantController?.signal };
      },
      close() {
        openToken += 1;
        variantToken += 1;
        abortController(loadController);
        abortController(variantController);
        loadController = null;
        variantController = null;
      },
      isOpenCurrent(token) {
        return token === openToken;
      },
      isVariantCurrent(oToken, vToken) {
        return oToken === openToken && vToken === variantToken;
      }
    };
  };

  const createCartMutationController = ({ addItemsFn, refreshCartFn } = {}) => {
    let submitting = false;
    let lastAddedResult = null;
    let pendingCartRefresh = false;

    return {
      get submitting() { return submitting; },
      get pendingCartRefresh() { return pendingCartRefresh; },
      reset() {
        submitting = false;
        lastAddedResult = null;
        pendingCartRefresh = false;
      },
      async submit(payload, { isStillOpen } = {}) {
        if (submitting) return { status: 'ignored_duplicate' };
        submitting = true;
        pendingCartRefresh = false;
        lastAddedResult = null;

        let addedResult;
        try {
          addedResult = await addItemsFn(payload);
          lastAddedResult = addedResult;
        } catch (error) {
          submitting = false;
          return { status: 'add_error', error };
        }

        if (typeof isStillOpen === 'function' && !isStillOpen()) {
          submitting = false;
          return { status: 'closed_before_refresh', addedResult };
        }

        try {
          await refreshCartFn(addedResult);
          submitting = false;
          return { status: 'success', addedResult };
        } catch (error) {
          pendingCartRefresh = true;
          submitting = false;
          return { status: 'refresh_error', error, addedResult };
        }
      },
      async retryRefresh() {
        if (!pendingCartRefresh || submitting) return { status: 'ignored' };
        submitting = true;
        try {
          await refreshCartFn(lastAddedResult);
          pendingCartRefresh = false;
          submitting = false;
          return { status: 'success', addedResult: lastAddedResult };
        } catch (error) {
          submitting = false;
          return { status: 'refresh_error', error, addedResult: lastAddedResult };
        }
      }
    };
  };

  const exported = {
    formatQuickViewMoney,
    buildQuickViewUrl,
    parseQuantityRules,
    clampAndSnapQuantity,
    stepQuantity,
    validateQuantity,
    createRequestGuard,
    createCartMutationController
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }

  if (typeof window !== 'undefined') {
    window.QuickViewUtils = exported;
  }

  if (typeof HTMLElement === 'undefined' || typeof customElements === 'undefined') {
    return;
  }

  if (!customElements.get('quick-add-modal')) {
    class QuickAddModal extends HTMLElement {
      connectedCallback() {
        this.events?.abort();
        this.events = new AbortController();
        const { signal } = this.events;

        this.dialog = this.querySelector('[data-qv-dialog]');
        this.container = this.querySelector('[data-qv-container]');
        this.requestGuard = createRequestGuard();
        this.sizeGuideAssetPromise = null;
        this.cartController = null;
        this.trigger = null;
        this.cartDrawerDialog = null;
        this.currentProductUrl = '';
        this.currentVariantId = null;
        this.activeMediaIndex = 0;
        this.variantPending = false;
        this.variantError = false;
        this.backdropPointerDown = false;
        this.touchStartX = 0;
        this.touchStartY = 0;

        if (this.dialog) {
          this.dialog.addEventListener('pointerdown', (event) => {
            this.backdropPointerDown = event.target === this.dialog;
          }, { signal });

          this.dialog.addEventListener('click', (event) => {
            if (event.target === this.dialog && this.backdropPointerDown) {
              this.close();
            }
            this.backdropPointerDown = false;
          }, { signal });

          this.dialog.addEventListener('cancel', (event) => {
            if (this.querySelector('size-guide-modal dialog[open]')) {
              event.preventDefault();
              return;
            }
            event.preventDefault();
            this.close();
          }, { signal });

          this.dialog.addEventListener('close', () => {
            this.cleanupAfterDialogClose();
          }, { signal });
        }

        this.addEventListener('click', (event) => this.handleClick(event), { signal });
        this.addEventListener('change', (event) => this.handleChange(event), { signal });
        this.addEventListener('input', (event) => this.handleInput(event), { signal });
        this.addEventListener('submit', (event) => this.handleSubmit(event), { signal });
        this.addEventListener('keydown', (event) => this.handleKeydown(event), { signal });
        this.addEventListener('touchstart', (event) => this.handleTouchStart(event), { passive: true, signal });
        this.addEventListener('touchend', (event) => this.handleTouchEnd(event), { passive: true, signal });

        document.addEventListener('keydown', (event) => {
          if (event.key === 'Escape' && this.preloading && !this.isOpen()) {
            this.requestGuard.close();
          }
        }, { signal });

        document.addEventListener('shopify:section:unload', (event) => {
          if (event.detail?.sectionId === this.sectionId && this.isOpen()) {
            this.close({ restoreFocus: false });
          }
        }, { signal });

        window.quickAddModal = this;
      }

      disconnectedCallback() {
        this.requestGuard?.close();
        this.pauseAllMedia();
        this.unlockScroll();
        this.releaseCartDrawerInert();
        this.events?.abort();
        if (window.quickAddModal === this) {
          window.quickAddModal = null;
        }
      }

      get sectionId() {
        return this.dataset.sectionId || 'quick-view';
      }

      isOpen() {
        return Boolean(this.dialog?.open && !this.hidden);
      }

      getRoot() {
        return this.container?.querySelector('[data-quick-view-root]') || null;
      }

      lockScroll() {
        if (!document.documentElement.classList.contains('qv-scroll-locked')) {
          this.prevHtmlOverflow = document.documentElement.style.overflow;
          this.prevBodyOverflow = document.body.style.overflow;
        }
        document.documentElement.classList.add('qv-scroll-locked');
        document.body.classList.add('qv-scroll-locked');
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
      }

      unlockScroll() {
        document.documentElement.classList.remove('qv-scroll-locked');
        document.body.classList.remove('qv-scroll-locked');
        if (this.prevHtmlOverflow !== undefined) {
          document.documentElement.style.overflow = this.prevHtmlOverflow;
          delete this.prevHtmlOverflow;
        }
        if (this.prevBodyOverflow !== undefined) {
          document.body.style.overflow = this.prevBodyOverflow;
          delete this.prevBodyOverflow;
        }
      }

      releaseCartDrawerInert() {
        if (this.cartDrawerDialog) {
          if (window.CartDrawer?.isOpen?.()) {
            this.cartDrawerDialog.inert = false;
            this.cartDrawerDialog.setAttribute('aria-hidden', 'false');
          } else {
            this.cartDrawerDialog.inert = false;
          }
          this.cartDrawerDialog = null;
        }
      }

      presentDialog() {
        this.releaseCartDrawerInert();
        this.cartDrawerDialog = this.trigger?.closest?.('#cartDrawer') || null;
        if (this.cartDrawerDialog) {
          this.cartDrawerDialog.inert = true;
          this.cartDrawerDialog.setAttribute('aria-hidden', 'true');
        }

        this.hidden = false;
        this.setAttribute('open', '');
        this.lockScroll();

        if (typeof this.dialog.showModal === 'function') {
          if (!this.dialog.open) this.dialog.showModal();
        } else {
          this.dialog.setAttribute('open', '');
        }
      }

      async open(options = {}) {
        const { productUrl, variantId = null, trigger = null } = options || {};
        if (!productUrl || !this.dialog || !this.container) return;

        this.trigger = trigger || document.activeElement;
        this.currentProductUrl = productUrl;
        this.currentVariantId = variantId;
        this.variantPending = false;
        this.variantError = false;
        this.cartController = null;

        await this.loadProduct({ productUrl, variantId });
      }

      async loadProduct({ productUrl, variantId = null }) {
        const { openToken, signal } = this.requestGuard.beginOpen();
        const alreadyOpen = this.isOpen();
        this.preloading = !alreadyOpen;

        if (alreadyOpen) {
          this.renderLoadingState({ productUrl, variantId });
          this.dialog.querySelector('[data-qv-close]')?.focus({ preventScroll: true });
        }

        const url = buildQuickViewUrl({
          productUrl,
          sectionId: this.sectionId,
          variantId,
          origin: window.location.origin
        });

        try {
          const response = await fetch(url, {
            signal,
            headers: { Accept: 'text/html' }
          });
          if (!response.ok) throw new Error('Quick view request failed');
          const htmlText = await response.text();
          if (!this.requestGuard.isOpenCurrent(openToken)) return;

          const doc = new DOMParser().parseFromString(htmlText, 'text/html');
          const freshRoot = doc.querySelector('[data-quick-view-root]');
          if (!freshRoot) throw new Error('Quick view markup missing');

          this.mountSectionRoot(freshRoot);
          if (!this.isOpen()) {
            this.presentDialog();
          }
          const closeBtn = this.getRoot()?.querySelector('[data-qv-close]');
          if (closeBtn && !this.container.contains(document.activeElement)) {
            closeBtn.focus({ preventScroll: true });
          }
        } catch (error) {
          if (error?.name === 'AbortError' || !this.requestGuard.isOpenCurrent(openToken)) {
            return;
          }
          this.renderLoadErrorState({ productUrl, variantId });
          if (!this.isOpen()) {
            this.presentDialog();
          }
          this.dialog.querySelector('[data-qv-retry-load]')?.focus({ preventScroll: true });
        } finally {
          if (this.requestGuard.isOpenCurrent(openToken)) {
            this.preloading = false;
          }
        }
      }

      renderLoadingState({ productUrl, variantId }) {
        const fallbackUrl = this.buildFallbackProductUrl(productUrl, variantId);
        const surface = document.createElement('div');
        surface.className = 'quick-view__surface quick-view__surface--state';

        const topbar = this.createTopbar();
        const body = document.createElement('div');
        body.className = 'quick-view__state-body';
        body.setAttribute('role', 'status');
        body.setAttribute('aria-live', 'polite');

        const spinner = document.createElement('span');
        spinner.className = 'quick-view__loading-spinner';
        spinner.setAttribute('aria-hidden', 'true');

        const text = document.createElement('p');
        text.className = 'quick-view__state-text';
        text.textContent = this.dataset.loadingLabel || 'Loading product details...';

        const link = document.createElement('a');
        link.className = 'quick-view__view';
        link.href = fallbackUrl;
        link.textContent = this.dataset.goProductLabel || 'Go to product page';

        body.append(spinner, text, link);
        surface.append(topbar, body);
        this.dialog.setAttribute('aria-label', this.dataset.dialogLabel || 'Quick view');
        this.dialog.removeAttribute('aria-labelledby');
        this.container.replaceChildren(surface);
      }

      renderLoadErrorState({ productUrl, variantId }) {
        const fallbackUrl = this.buildFallbackProductUrl(productUrl, variantId);
        const surface = document.createElement('div');
        surface.className = 'quick-view__surface quick-view__surface--state';

        const topbar = this.createTopbar();
        const body = document.createElement('div');
        body.className = 'quick-view__state-body';
        body.setAttribute('role', 'alert');

        const msg = document.createElement('p');
        msg.className = 'quick-view__state-text quick-view__state-text--error';
        msg.textContent = this.dataset.loadError || 'Could not load product details.';

        const actions = document.createElement('div');
        actions.className = 'quick-view__state-actions';

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'button button--primary';
        retryBtn.dataset.qvRetryLoad = '';
        retryBtn.textContent = this.dataset.retryLabel || 'Try again';

        const link = document.createElement('a');
        link.className = 'button button--secondary';
        link.href = fallbackUrl;
        link.textContent = this.dataset.goProductLabel || 'Go to product page';

        actions.append(retryBtn, link);
        body.append(msg, actions);
        surface.append(topbar, body);
        this.container.replaceChildren(surface);
        if (this.isOpen()) retryBtn.focus({ preventScroll: true });
      }

      createTopbar() {
        const topbar = document.createElement('header');
        topbar.className = 'quick-view__topbar';

        const handle = document.createElement('div');
        handle.className = 'quick-view__handle';
        handle.setAttribute('aria-hidden', 'true');

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'quick-view__close';
        closeBtn.dataset.qvClose = '';
        closeBtn.setAttribute('aria-label', this.dataset.closeLabel || 'Close');
        closeBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

        topbar.append(handle, closeBtn);
        return topbar;
      }

      buildFallbackProductUrl(productUrl, variantId) {
        if (!productUrl) return '#';
        if (!variantId) return productUrl;
        const sep = productUrl.includes('?') ? '&' : '?';
        return `${productUrl}${sep}variant=${encodeURIComponent(String(variantId))}`;
      }

      mountSectionRoot(freshRoot) {
        const imported = document.importNode(freshRoot, true);
        this.container.replaceChildren(imported);

        const root = this.getRoot();
        if (!root) return;

        const title = root.querySelector('#QuickAddTitle');
        if (title) {
          this.dialog.setAttribute('aria-labelledby', 'QuickAddTitle');
        }

        const gallery = root.querySelector('[data-qv-gallery]');
        this.activeMediaIndex = Number.parseInt(gallery?.dataset.activeIndex || '0', 10) || 0;
        this.syncMediaSlide(this.activeMediaIndex, { pausePrevious: false, animate: false });
        this.initShopifyModels(root);
        this.initPaymentButtons();
        this.syncQuantityStepperState();
        this.syncActionStates();

        if (root.dataset.hasSizeGuide === 'true' || root.querySelector('[data-size-guide-open], size-guide-modal')) {
          void this.ensureSizeGuideAssets();
        }

        const closeBtn = root.querySelector('[data-qv-close]');
        if (this.isOpen() && closeBtn && !this.container.contains(document.activeElement)) {
          closeBtn.focus({ preventScroll: true });
        }
      }

      initShopifyModels(root) {
        const modelsNode = root.querySelector('[data-qv-product-models]');
        if (!modelsNode || !window.Shopify?.loadFeatures) return;
        window.Shopify.loadFeatures([{
          name: 'shopify-xr',
          version: '1.0',
          onLoad: () => {
            const setup = () => {
              if (!window.ShopifyXR) {
                document.addEventListener('shopify_xr_initialized', setup, { once: true });
                return;
              }
              try {
                window.ShopifyXR.addModels(JSON.parse(modelsNode.textContent || '[]'));
                window.ShopifyXR.setupXRElements();
                root.querySelectorAll('[data-shopify-xr]').forEach((btn) => { btn.hidden = false; });
              } catch (_) {}
            };
            setup();
          }
        }]);
      }

      initPaymentButtons() {
        if (window.Shopify?.PaymentButton && typeof window.Shopify.PaymentButton.init === 'function') {
          try {
            window.Shopify.PaymentButton.init();
          } catch (_) {}
        }
      }

      async ensureSizeGuideAssets() {
        if (this.sizeGuideAssetPromise) return this.sizeGuideAssetPromise;
        const cssUrl = this.dataset.sizeGuideCss;
        const jsUrl = this.dataset.sizeGuideJs;

        if (cssUrl && !document.querySelector('link[data-sg-dynamic-css], link[href*="size-guide.css"]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = cssUrl;
          link.dataset.sgDynamicCss = 'true';
          document.head.appendChild(link);
        }

        if (jsUrl && !customElements.get('size-guide-modal')) {
          this.sizeGuideAssetPromise = new Promise((resolve) => {
            const existing = document.querySelector('script[data-sg-dynamic-js], script[src*="size-guide.js"]');
            if (existing) {
              if (customElements.get('size-guide-modal')) { resolve(); return; }
              existing.addEventListener('load', resolve, { once: true });
              existing.addEventListener('error', resolve, { once: true });
              return;
            }
            const script = document.createElement('script');
            script.src = jsUrl;
            script.defer = true;
            script.dataset.sgDynamicJs = 'true';
            script.addEventListener('load', resolve, { once: true });
            script.addEventListener('error', resolve, { once: true });
            document.head.appendChild(script);
          });
          return this.sizeGuideAssetPromise;
        }
        return Promise.resolve();
      }

      pauseSlideMedia(slide) {
        if (!slide) return;
        slide.querySelectorAll('video').forEach((video) => {
          try {
            if (!video.paused) video.pause();
          } catch (_) {}
        });
        slide.querySelectorAll('iframe').forEach((iframe) => {
          const src = iframe.getAttribute('src');
          if (src) {
            iframe.dataset.deferredSrc = src;
            iframe.removeAttribute('src');
          }
        });
      }

      restoreSlideMedia(slide) {
        if (!slide) return;
        slide.querySelectorAll('iframe[data-deferred-src]').forEach((iframe) => {
          iframe.setAttribute('src', iframe.dataset.deferredSrc);
          delete iframe.dataset.deferredSrc;
        });
      }

      pauseAllMedia() {
        const root = this.getRoot();
        if (!root) return;
        root.querySelectorAll('[data-qv-media-item]').forEach((slide) => this.pauseSlideMedia(slide));
      }

      syncMediaSlide(targetIndex, { pausePrevious = true, animate = true, direction = null } = {}) {
        const root = this.getRoot();
        const gallery = root?.querySelector('[data-qv-gallery]');
        if (!gallery) return;

        const slides = [...gallery.querySelectorAll('[data-qv-media-item]')];
        if (!slides.length) return;

        const total = slides.length;
        const prevIndex = this.activeMediaIndex;
        const resolved = ((targetIndex % total) + total) % total;
        const resolvedDir = direction || (resolved >= prevIndex ? 'next' : 'prev');
        const shouldAnimate = animate && resolved !== prevIndex;

        slides.forEach((slide, idx) => {
          const active = idx === resolved;
          if (!active && pausePrevious) {
            this.pauseSlideMedia(slide);
          }
          slide.classList.remove('is-entering-next', 'is-entering-prev');
          slide.classList.toggle('is-active', active);
          slide.inert = !active;
          slide.setAttribute('aria-hidden', active ? 'false' : 'true');
          if (active) {
            if (shouldAnimate) {
              void slide.offsetWidth;
              slide.classList.add(resolvedDir === 'prev' ? 'is-entering-prev' : 'is-entering-next');
            }
            this.restoreSlideMedia(slide);
          }
        });

        this.activeMediaIndex = resolved;
        gallery.dataset.activeIndex = String(resolved);

        const thumbs = [...gallery.querySelectorAll('[data-qv-thumb-index]')];
        thumbs.forEach((thumb, idx) => {
          const active = idx === resolved;
          thumb.classList.toggle('is-active', active);
          thumb.setAttribute('aria-pressed', String(active));
          if (active) {
            thumb.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          }
        });

        const counter = gallery.querySelector('[data-qv-media-counter]');
        if (counter) {
          const tmpl = gallery.dataset.counterTemplate || '__INDEX__ / __TOTAL__';
          counter.textContent = tmpl
            .replace('__INDEX__', String(resolved + 1))
            .replace('__TOTAL__', String(total));
        }
      }

      activateMediaById(mediaId) {
        if (!mediaId) return;
        const root = this.getRoot();
        const slides = [...(root?.querySelectorAll('[data-qv-media-item]') || [])];
        const idx = slides.findIndex((slide) => slide.dataset.mediaId === String(mediaId));
        if (idx >= 0 && idx !== this.activeMediaIndex) {
          this.syncMediaSlide(idx);
        }
      }

      getQuantityRules() {
        const rulesEl = this.getRoot()?.querySelector('[data-qv-qty-rules]');
        return parseQuantityRules(rulesEl);
      }

      syncQuantityStepperState() {
        const root = this.getRoot();
        const input = root?.querySelector('[data-qv-quantity]');
        if (!input) return;
        const rules = this.getQuantityRules();
        const parsed = Number.parseInt(input.value, 10);
        const val = Number.isFinite(parsed) ? parsed : rules.min;
        const disabledAll = this.isActionBlocked();

        const decBtn = root.querySelector('[data-qv-qty-decrease]');
        const incBtn = root.querySelector('[data-qv-qty-increase]');

        if (decBtn) {
          const decDisabled = disabledAll || val <= rules.min;
          decBtn.disabled = decDisabled;
          decBtn.setAttribute('aria-disabled', String(decDisabled));
        }
        if (incBtn) {
          const incDisabled = disabledAll || (rules.max !== null && val >= rules.max);
          incBtn.disabled = incDisabled;
          incBtn.setAttribute('aria-disabled', String(incDisabled));
        }
        this.syncAddButtonPrice();
      }

      syncAddButtonPrice() {
        const root = this.getRoot();
        const priceEl = root?.querySelector('[data-qv-add-price]');
        if (!priceEl) return;

        const isPurchasable = root.dataset.purchasable === 'true';
        const unitCents = Number(priceEl.dataset.unitPriceCents);
        const isSubmitting = Boolean(this.submittingUI || this.cartController?.submitting);
        if (!isPurchasable || !Number.isFinite(unitCents) || isSubmitting) {
          priceEl.hidden = true;
          return;
        }

        const qtyInput = root.querySelector('[data-qv-quantity]');
        const parsedQty = Number.parseInt(qtyInput?.value || '1', 10);
        const qty = Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1;
        const formattedUnit = priceEl.dataset.formattedUnitPrice || '';

        const formatted = qty === 1 && formattedUnit
          ? formattedUnit
          : formatQuickViewMoney(unitCents * qty, {
              currency: root.dataset.currency || '',
              moneyFormat: root.dataset.moneyFormat || document.body?.dataset?.moneyFormat || '',
              lang: document.documentElement?.lang || 'en'
            });

        priceEl.textContent = formatted ? `\u2013 ${formatted}` : '';
        priceEl.hidden = !formatted;
      }

      isActionBlocked() {
        const root = this.getRoot();
        const purchasable = root?.dataset.purchasable === 'true';
        return !purchasable || this.variantPending || this.variantError || Boolean(this.submittingUI || this.cartController?.submitting);
      }

      syncActionStates() {
        const root = this.getRoot();
        if (!root) return;
        const blocked = this.isActionBlocked();
        const addBtn = root.querySelector('[data-qv-add]');
        const dynamicCheckout = root.querySelector('[data-qv-dynamic-checkout]');
        if (addBtn) {
          addBtn.disabled = blocked;
          addBtn.setAttribute('aria-disabled', String(blocked));
        }
        if (dynamicCheckout) {
          dynamicCheckout.inert = blocked;
        }
        this.syncQuantityStepperState();
      }

      clearStatus() {
        const root = this.getRoot();
        const statusEl = root?.querySelector('[data-qv-status]');
        const qtyInput = root?.querySelector('[data-qv-quantity]');
        if (statusEl) {
          statusEl.hidden = true;
          statusEl.replaceChildren();
        }
        if (qtyInput) {
          qtyInput.removeAttribute('aria-invalid');
        }
      }

      showStatus(message, { type = 'error', retryAction = null, retryLabel = '', showCartLink = false } = {}) {
        const root = this.getRoot();
        const statusEl = root?.querySelector('[data-qv-status]');
        const liveEl = root?.querySelector('[data-qv-live-status]');
        if (liveEl) liveEl.textContent = message;
        if (!statusEl) return;

        statusEl.className = `quick-view__status quick-view__status--${type}`;
        const p = document.createElement('p');
        p.className = 'quick-view__status-text';
        p.textContent = message;
        statusEl.replaceChildren(p);

        if (retryAction || showCartLink) {
          const actions = document.createElement('div');
          actions.className = 'quick-view__status-actions';
          if (retryAction) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'quick-view__status-action';
            btn.dataset[retryAction] = '';
            btn.textContent = retryLabel || this.dataset.retryLabel || 'Try again';
            actions.appendChild(btn);
          }
          if (showCartLink) {
            const link = document.createElement('a');
            link.className = 'quick-view__status-action';
            link.href = this.dataset.cartUrl || '/cart';
            link.textContent = this.dataset.viewCartLabel || 'View bag';
            actions.appendChild(link);
          }
          statusEl.appendChild(actions);
        }

        statusEl.hidden = false;
      }

      async updateVariant(changedInput) {
        const root = this.getRoot();
        if (!root) return;

        const groups = [...root.querySelectorAll('[data-option-position]')];
        groups.forEach((group) => {
          const label = group.querySelector('[data-selected-option]');
          const checked = group.querySelector(':checked');
          if (label && checked) label.textContent = checked.value || '';
        });

        const selectedOptionIds = groups
          .map((group) => group.querySelector(':checked')?.dataset.optionValueId)
          .filter(Boolean);

        const targetProductUrl = changedInput?.dataset.productUrl || root.dataset.productUrl || this.currentProductUrl;
        if (targetProductUrl) {
          this.currentProductUrl = targetProductUrl;
        }

        const { openToken, variantToken, signal } = this.requestGuard.beginVariant();
        this.variantPending = true;
        this.variantError = false;
        this.clearStatus();
        this.syncActionStates();

        const useOptionValues = changedInput?.dataset.productUrl ? null : selectedOptionIds;
        const url = buildQuickViewUrl({
          productUrl: this.currentProductUrl,
          sectionId: this.sectionId,
          optionValueIds: useOptionValues,
          origin: window.location.origin
        });

        try {
          const response = await fetch(url, {
            signal,
            headers: { Accept: 'text/html' }
          });
          if (!response.ok) throw new Error('Variant request failed');
          const htmlText = await response.text();
          if (!this.requestGuard.isVariantCurrent(openToken, variantToken) || !this.isOpen()) return;

          const doc = new DOMParser().parseFromString(htmlText, 'text/html');
          const freshRoot = doc.querySelector('[data-quick-view-root]');
          if (!freshRoot) throw new Error('Quick view variant root missing');

          if (targetProductUrl && targetProductUrl !== root.dataset.productUrl) {
            this.mountSectionRoot(freshRoot);
            return;
          }

          this.applyVariantUpdate(root, freshRoot);
        } catch (error) {
          if (error?.name === 'AbortError' || !this.requestGuard.isVariantCurrent(openToken, variantToken) || !this.isOpen()) {
            return;
          }
          this.variantError = true;
          this.lastFailedOptionInput = changedInput || null;
          this.showStatus(this.dataset.variantError || 'Could not update the selected option.', {
            type: 'error',
            retryAction: 'qvRetryVariant',
            retryLabel: this.dataset.retryLabel || 'Try again'
          });
        } finally {
          if (this.requestGuard.isVariantCurrent(openToken, variantToken)) {
            this.variantPending = false;
            this.syncActionStates();
          }
        }
      }

      applyVariantUpdate(root, freshRoot) {
        const freshVariantId = freshRoot.dataset.variantId || '';
        root.dataset.variantId = freshVariantId;
        root.dataset.purchasable = freshRoot.dataset.purchasable || 'false';
        root.dataset.inventoryState = freshRoot.dataset.inventoryState || '';
        root.dataset.activeMediaId = freshRoot.dataset.activeMediaId || '';
        this.currentVariantId = freshVariantId ? Number(freshVariantId) : null;

        const variantInput = root.querySelector('[data-qv-variant-id]');
        if (variantInput && variantInput.value !== freshVariantId) {
          variantInput.value = freshVariantId;
          variantInput.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const priceBlock = root.querySelector('[data-qv-price-block]');
        const freshPriceBlock = freshRoot.querySelector('[data-qv-price-block]');
        if (priceBlock && freshPriceBlock) {
          priceBlock.innerHTML = freshPriceBlock.innerHTML;
        }

        freshRoot.querySelectorAll('[data-option-value-id]').forEach((freshInput) => {
          const currentInput = root.querySelector(`[data-option-value-id="${CSS.escape(freshInput.dataset.optionValueId)}"]`);
          if (!currentInput) return;
          currentInput.checked = freshInput.checked;
          currentInput.dataset.productUrl = freshInput.dataset.productUrl || '';
          if (freshInput.dataset.unavailable === 'true') {
            currentInput.dataset.unavailable = 'true';
          } else {
            currentInput.removeAttribute('data-unavailable');
          }
          const label = currentInput.nextElementSibling;
          const freshLabel = freshInput.nextElementSibling;
          if (label && freshLabel) {
            label.className = freshLabel.className;
            if (label.innerHTML !== freshLabel.innerHTML) {
              label.innerHTML = freshLabel.innerHTML;
            }
          }
        });

        root.querySelectorAll('[data-option-position]').forEach((group) => {
          const label = group.querySelector('[data-selected-option]');
          const checked = group.querySelector(':checked');
          if (label) label.textContent = checked ? checked.value : '';
        });

        const qtyRulesEl = root.querySelector('[data-qv-qty-rules]');
        const freshQtyRulesEl = freshRoot.querySelector('[data-qv-qty-rules]');
        const qtyInput = root.querySelector('[data-qv-quantity]');
        if (qtyRulesEl && freshQtyRulesEl) {
          qtyRulesEl.dataset.min = freshQtyRulesEl.dataset.min || '1';
          qtyRulesEl.dataset.max = freshQtyRulesEl.dataset.max || '';
          qtyRulesEl.dataset.step = freshQtyRulesEl.dataset.step || '1';
          qtyRulesEl.hidden = freshQtyRulesEl.hidden;
          qtyRulesEl.innerHTML = freshQtyRulesEl.innerHTML;
        }
        if (qtyInput) {
          const rules = this.getQuantityRules();
          qtyInput.min = String(rules.min);
          if (rules.max !== null) qtyInput.max = String(rules.max);
          else qtyInput.removeAttribute('max');
          qtyInput.step = String(rules.step);
          const adjusted = clampAndSnapQuantity(qtyInput.value, rules);
          if (String(adjusted) !== qtyInput.value) {
            qtyInput.value = String(adjusted);
            qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }

        const addLabel = root.querySelector('[data-qv-add-label]');
        const freshAddLabel = freshRoot.querySelector('[data-qv-add-label]');
        if (addLabel && freshAddLabel) {
          addLabel.textContent = freshAddLabel.textContent;
        }

        const addPrice = root.querySelector('[data-qv-add-price]');
        const freshAddPrice = freshRoot.querySelector('[data-qv-add-price]');
        if (addPrice && freshAddPrice) {
          addPrice.dataset.unitPriceCents = freshAddPrice.dataset.unitPriceCents || '0';
          addPrice.dataset.formattedUnitPrice = freshAddPrice.dataset.formattedUnitPrice || '';
          addPrice.hidden = freshAddPrice.hidden;
          addPrice.textContent = freshAddPrice.textContent;
        }

        const viewLink = root.querySelector('[data-qv-view-details]');
        const freshViewLink = freshRoot.querySelector('[data-qv-view-details]');
        if (viewLink && freshViewLink) {
          viewLink.href = freshViewLink.getAttribute('href') || '#';
        }

        const subLink = root.querySelector('.quick-view__subscription-note a');
        const freshSubLink = freshRoot.querySelector('.quick-view__subscription-note a');
        if (subLink && freshSubLink) {
          subLink.href = freshSubLink.getAttribute('href') || '#';
        }

        this.activateMediaById(freshRoot.dataset.activeMediaId);

        const liveStatus = root.querySelector('[data-qv-live-status]');
        if (liveStatus) {
          const titleText = root.querySelector('#QuickAddTitle')?.textContent?.trim() || '';
          const priceText = root.querySelector('.quick-view__current-price')?.textContent?.trim() || '';
          const stockText = root.querySelector('.quick-view__inventory-text')?.textContent?.trim() || root.querySelector('.quick-view__unavailable-text')?.textContent?.trim() || '';
          const selectedSummary = [...root.querySelectorAll('[data-option-position] :checked')].map((i) => i.value).join(', ');
          liveStatus.textContent = [titleText, selectedSummary, priceText, stockText].filter(Boolean).join(' - ');
        }

        root.dispatchEvent(new CustomEvent('product:variant-change', {
          bubbles: true,
          detail: { variantId: freshVariantId }
        }));

        this.syncActionStates();
      }

      handleClick(event) {
        const closeBtn = event.target.closest('[data-qv-close]');
        if (closeBtn) {
          event.preventDefault();
          this.close();
          return;
        }

        const retryLoad = event.target.closest('[data-qv-retry-load]');
        if (retryLoad) {
          event.preventDefault();
          this.loadProduct({ productUrl: this.currentProductUrl, variantId: this.currentVariantId });
          return;
        }

        const retryVariant = event.target.closest('[data-qv-retry-variant]');
        if (retryVariant) {
          event.preventDefault();
          this.updateVariant(this.lastFailedOptionInput);
          return;
        }

        const retryCart = event.target.closest('[data-qv-retry-cart]');
        if (retryCart) {
          event.preventDefault();
          this.retryCartRefresh();
          return;
        }

        const prevMedia = event.target.closest('[data-qv-media-prev]');
        if (prevMedia) {
          event.preventDefault();
          this.syncMediaSlide(this.activeMediaIndex - 1, { direction: 'prev' });
          return;
        }

        const nextMedia = event.target.closest('[data-qv-media-next]');
        if (nextMedia) {
          event.preventDefault();
          this.syncMediaSlide(this.activeMediaIndex + 1, { direction: 'next' });
          return;
        }

        const thumbBtn = event.target.closest('[data-qv-thumb-index]');
        if (thumbBtn) {
          event.preventDefault();
          const idx = Number.parseInt(thumbBtn.dataset.qvThumbIndex, 10);
          if (Number.isFinite(idx)) this.syncMediaSlide(idx);
          return;
        }

        const qtyDecrease = event.target.closest('[data-qv-qty-decrease]');
        if (qtyDecrease) {
          event.preventDefault();
          this.stepQuantityInput(-1);
          return;
        }

        const qtyIncrease = event.target.closest('[data-qv-qty-increase]');
        if (qtyIncrease) {
          event.preventDefault();
          this.stepQuantityInput(1);
        }
      }

      stepQuantityInput(direction) {
        const root = this.getRoot();
        const input = root?.querySelector('[data-qv-quantity]');
        if (!input) return;
        const rules = this.getQuantityRules();
        const next = stepQuantity(input.value, direction, rules);
        input.value = String(next);
        this.clearStatus();
        this.syncQuantityStepperState();
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }

      handleChange(event) {
        if (event.target.matches('[data-option-value-id]')) {
          this.updateVariant(event.target);
          return;
        }
        if (event.target.matches('[data-qv-quantity]')) {
          const validation = this.validateCurrentQuantity();
          this.syncQuantityStepperState();
          if (!validation.valid) {
            this.showStatus(validation.message, { type: 'error' });
            event.target.setAttribute('aria-invalid', 'true');
          } else {
            this.clearStatus();
          }
        }
      }

      handleInput(event) {
        if (!event.target.matches('[data-qv-quantity]')) return;
        const validation = this.validateCurrentQuantity();
        if (validation.valid) {
          this.clearStatus();
        }
        this.syncQuantityStepperState();
      }

      validateCurrentQuantity() {
        const input = this.getRoot()?.querySelector('[data-qv-quantity]');
        if (!input) return { valid: true, value: 1, message: '' };
        return validateQuantity(input.value, this.getQuantityRules(), {
          invalid: this.dataset.qtyInvalidError,
          min: this.dataset.qtyMinError,
          max: this.dataset.qtyMaxError,
          step: this.dataset.qtyStepError
        });
      }

      getOrCreateCartController() {
        if (this.cartController) return this.cartController;

        const addUrlRaw = this.dataset.cartAddUrl || document.body?.dataset?.cartAddUrl || '/cart/add';
        const addUrl = addUrlRaw.endsWith('.js') ? addUrlRaw : `${addUrlRaw}.js`;
        const openTokenAtStart = this.requestGuard.openToken;

        const addItemsFn = async ({ variantId, quantity }) => {
          if (window.CartPage?.addItems) {
            return window.CartPage.addItems(
              [{ id: variantId, quantity }],
              {
                trigger: this.trigger,
                beforeUpdate: () => {
                  if (this.isOpen() && this.requestGuard.isOpenCurrent(openTokenAtStart)) {
                    this.close({ restoreFocus: false });
                  }
                },
                shouldRestoreFocus: () => this.isOpen() && this.requestGuard.isOpenCurrent(openTokenAtStart),
                showError: false
              }
            );
          }

          const response = await fetch(addUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ items: [{ id: variantId, quantity }] })
          });
          let result = null;
          try { result = await response.json(); } catch (_) {}
          if (!response.ok) {
            throw new Error(result?.description || result?.message || this.dataset.addError || 'Could not add to bag.');
          }
          return result;
        };

        const refreshCartFn = async (result) => {
          if (window.CartPage?.addItems) {
            return;
          }
          if (window.CartDrawer?.openAfterAdd) {
            await window.CartDrawer.openAfterAdd(this.trigger, result, () => {
              this.close({ restoreFocus: false });
            });
            return;
          }
          this.close({ restoreFocus: false });
          document.dispatchEvent(new CustomEvent('cart:refresh'));
          document.dispatchEvent(new CustomEvent('cart:open', { detail: { trigger: this.trigger } }));
        };

        this.cartController = createCartMutationController({ addItemsFn, refreshCartFn });
        return this.cartController;
      }

      async handleSubmit(event) {
        const form = event.target.closest('[data-qv-form]');
        if (!form) return;
        event.preventDefault();

        const root = this.getRoot();
        if (!root || this.variantPending || this.variantError) return;

        const controller = this.getOrCreateCartController();
        if (controller.submitting) return;

        const validation = this.validateCurrentQuantity();
        if (!validation.valid) {
          const qtyInput = root.querySelector('[data-qv-quantity]');
          this.showStatus(validation.message, { type: 'error' });
          if (qtyInput) {
            qtyInput.setAttribute('aria-invalid', 'true');
            qtyInput.focus();
          }
          return;
        }

        const variantId = Number(root.querySelector('[data-qv-variant-id]')?.value || 0);
        if (!variantId || root.dataset.purchasable !== 'true') return;

        const submitToken = this.requestGuard.openToken;
        this.setSubmittingUI(true);
        this.clearStatus();

        const outcome = await controller.submit(
          { variantId, quantity: validation.value },
          { isStillOpen: () => this.isOpen() && this.requestGuard.isOpenCurrent(submitToken) }
        );

        this.setSubmittingUI(false);

        if (outcome.status === 'closed_before_refresh') {
          if (!window.CartPage?.addItems) {
            document.dispatchEvent(new CustomEvent('cart:refresh'));
          }
          return;
        }

        if (outcome.status === 'add_error') {
          if (this.isOpen() && this.requestGuard.isOpenCurrent(submitToken)) {
            this.showStatus(outcome.error?.message || this.dataset.addError || 'Could not add to bag.', {
              type: 'error'
            });
          }
          return;
        }

        if (outcome.status === 'refresh_error') {
          if (this.isOpen() && this.requestGuard.isOpenCurrent(submitToken)) {
            this.showStatus(this.dataset.cartRefreshError || 'Added to bag, but could not refresh your cart.', {
              type: 'warning',
              retryAction: 'qvRetryCart',
              retryLabel: this.dataset.retryCartLabel || 'Refresh cart',
              showCartLink: true
            });
          }
        }
      }

      async retryCartRefresh() {
        if (!this.cartController || this.cartController.submitting) return;
        const retryToken = this.requestGuard.openToken;
        this.setSubmittingUI(true);
        const outcome = await this.cartController.retryRefresh();
        this.setSubmittingUI(false);

        if (outcome.status === 'refresh_error' && this.isOpen() && this.requestGuard.isOpenCurrent(retryToken)) {
          this.showStatus(this.dataset.cartRefreshError || 'Added to bag, but could not refresh your cart.', {
            type: 'warning',
            retryAction: 'qvRetryCart',
            retryLabel: this.dataset.retryCartLabel || 'Refresh cart',
            showCartLink: true
          });
        }
      }

      setSubmittingUI(isSubmitting) {
        const root = this.getRoot();
        if (!root) return;
        this.submittingUI = Boolean(isSubmitting);
        const addBtn = root.querySelector('[data-qv-add]');
        const spinner = addBtn?.querySelector('.quick-view__btn-spinner');
        const label = addBtn?.querySelector('[data-qv-add-label]');
        const liveStatus = root.querySelector('[data-qv-live-status]');

        if (isSubmitting) {
          this.savedAddLabel = label ? label.textContent : '';
          if (addBtn) {
            addBtn.classList.add('is-loading');
            addBtn.setAttribute('aria-busy', 'true');
          }
          if (spinner) spinner.hidden = false;
          if (label && this.dataset.addingLabel) label.textContent = this.dataset.addingLabel;
          if (liveStatus && this.dataset.addingLabel) liveStatus.textContent = this.dataset.addingLabel;
        } else {
          if (addBtn) {
            addBtn.classList.remove('is-loading');
            addBtn.removeAttribute('aria-busy');
          }
          if (spinner) spinner.hidden = true;
          if (label && this.savedAddLabel) label.textContent = this.savedAddLabel;
        }

        root.querySelectorAll('[data-option-value-id]').forEach((input) => {
          input.disabled = isSubmitting;
        });
        this.syncActionStates();
      }

      handleKeydown(event) {
        if (!this.isOpen()) return;
        if (event.target.closest?.('[data-qv-media-track]')) {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            this.syncMediaSlide(this.activeMediaIndex - 1, { direction: 'prev' });
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            this.syncMediaSlide(this.activeMediaIndex + 1, { direction: 'next' });
          }
        }
      }

      handleTouchStart(event) {
        if (!event.target.closest?.('[data-qv-media-track]') || !event.touches?.length) return;
        if (event.target.closest('video, iframe, model-viewer')) return;
        this.touchStartX = event.touches[0].clientX;
        this.touchStartY = event.touches[0].clientY;
      }

      handleTouchEnd(event) {
        if (!this.touchStartX || !event.changedTouches?.length) return;
        if (event.target.closest('video, iframe, model-viewer')) {
          this.touchStartX = 0;
          return;
        }
        const dx = event.changedTouches[0].clientX - this.touchStartX;
        const dy = event.changedTouches[0].clientY - this.touchStartY;
        this.touchStartX = 0;
        this.touchStartY = 0;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          const isNext = dx < 0;
          this.syncMediaSlide(isNext ? this.activeMediaIndex + 1 : this.activeMediaIndex - 1, {
            direction: isNext ? 'next' : 'prev'
          });
        }
      }

      cleanupAfterDialogClose() {
        this.preloading = false;
        this.requestGuard.close();
        this.pauseAllMedia();
        this.hidden = true;
        this.removeAttribute('open');
        this.unlockScroll();
        this.releaseCartDrawerInert();

        if (!this.suppressFocusRestore && this.trigger?.isConnected) {
          this.trigger.focus({ preventScroll: true });
        }
        this.suppressFocusRestore = false;
        this.trigger = null;
      }

      close({ restoreFocus = true } = {}) {
        if (!this.dialog) return;
        const sgDialog = this.querySelector('size-guide-modal dialog[open]');
        if (sgDialog && typeof sgDialog.close === 'function') {
          try { sgDialog.close(); } catch (_) {}
        }

        this.requestGuard.close();
        this.pauseAllMedia();
        this.suppressFocusRestore = !restoreFocus;

        if (this.dialog.open && typeof this.dialog.close === 'function') {
          this.dialog.close();
        } else {
          this.dialog.removeAttribute('open');
          this.cleanupAfterDialogClose();
        }
      }
    }

    customElements.define('quick-add-modal', QuickAddModal);
  }
})();
