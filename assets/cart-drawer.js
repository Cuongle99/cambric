(function () {
  'use strict';

  const OPEN_CLASS = 'is-open';
  const LOCK_CLASS = 'cart-drawer-scroll-lock';
  const CART_UPDATED_EVENT = 'cart:updated';
  const CART_DRAWER_OPEN_EVENT = 'cart-drawer:open';
  const CLOSE_ANIMATION_DURATION = 240;
  const LINE_MUTATION_ANIMATION_DURATION = 220;
  const ITEM_REFLOW_DURATION = 280;
  const QUANTITY_ROLL_DURATION = 260;
  const QUANTITY_FEEDBACK_DURATION = 420;

  function escapeHtml(value) {
    return String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function toPathname(url) {
    try {
      return new URL(url, window.location.origin).pathname;
    } catch (error) {
      return '';
    }
  }

  class CartDrawer extends HTMLElement {
    constructor() {
      super();

      this.cart = null;
      this.activeTool = '';
      this.discountCode = '';
      this.lastFocusedElement = null;
      this.cartRequestId = 0;
      this.submittingForm = false;
      this.lineChangeInProgress = false;
      this.supportsDialog = false;
      this.supportsToolDialog = false;
      this.closeTimer = 0;
      this.freeShippingThreshold = this._parseThreshold(this.dataset.freeShippingThreshold);

      this._boundHandleDocumentClick = this._handleDocumentClick.bind(this);
      this._boundHandleDocumentSubmit = this._handleDocumentSubmit.bind(this);
      this._boundHandleDrawerClick = this._handleDrawerClick.bind(this);
      this._boundHandleDocumentKeydown = this._handleDocumentKeydown.bind(this);
      this._boundHandleCartUpdated = this._handleCartUpdated.bind(this);
      this._boundHandleDrawerOpenEvent = this._handleDrawerOpenEvent.bind(this);
      this._boundHandleTermsChange = this._handleTermsChange.bind(this);
      this._boundHandleSectionLoad = this._handleSectionLoad.bind(this);
      this._boundHandlePanelCancel = this._handlePanelCancel.bind(this);
      this._boundHandlePanelClick = this._handlePanelClick.bind(this);
      this._boundHandleToolDialogCancel = this._handleToolDialogCancel.bind(this);
      this._boundHandleToolDialogClick = this._handleToolDialogClick.bind(this);
    }

    connectedCallback() {
      if (this.dataset.cartDrawerInitialized === 'true') return;
      this.dataset.cartDrawerInitialized = 'true';

      this.panel = this.querySelector('.cart-drawer__panel');
      this.itemsNode = this.querySelector('[data-cart-drawer-items]');
      this.subtotalNode = this.querySelector('[data-cart-drawer-subtotal]');
      this.statusNode = this.querySelector('[data-cart-drawer-status]');
      this.shippingNode = this.querySelector('[data-cart-drawer-shipping]');
      this.shippingMessageNode = this.querySelector('[data-cart-drawer-shipping-message]');
      this.shippingBarNode = this.querySelector('[data-cart-drawer-shipping-bar]');
      this.termsNode = this.querySelector('[data-cart-drawer-terms]');
      this.checkoutNode = this.querySelector('[data-cart-drawer-checkout]');
      this.checkoutBaseHref = this.checkoutNode ? (this.checkoutNode.getAttribute('href') || '/checkout').split('?')[0] : '/checkout';
      this.toolDialogNode = this.querySelector('[data-cart-drawer-tool-dialog]');
      this.toolViewNodes = Array.from(this.querySelectorAll('[data-cart-drawer-tool-view]'));
      this.toolTriggerNodes = Array.from(this.querySelectorAll('[data-cart-drawer-tool-trigger]'));
      this.noteInputNode = this.querySelector('[data-cart-drawer-note-input]');
      this.shippingResultNode = this.querySelector('[data-cart-drawer-shipping-results]');
      this.emptyStateNode = this.querySelector('[data-cart-drawer-empty-state]');
      this.supportsDialog = !!(this.panel && typeof this.panel.showModal === 'function');
      this.supportsToolDialog = !!(this.toolDialogNode && typeof this.toolDialogNode.showModal === 'function');

      this.addEventListener('click', this._boundHandleDrawerClick);
      document.addEventListener('click', this._boundHandleDocumentClick, true);
      document.addEventListener('submit', this._boundHandleDocumentSubmit);
      document.addEventListener('keydown', this._boundHandleDocumentKeydown);
      document.addEventListener(CART_UPDATED_EVENT, this._boundHandleCartUpdated);
      document.addEventListener(CART_DRAWER_OPEN_EVENT, this._boundHandleDrawerOpenEvent);
      document.addEventListener('shopify:section:load', this._boundHandleSectionLoad);
      if (this.panel) {
        this.panel.addEventListener('cancel', this._boundHandlePanelCancel);
        this.panel.addEventListener('click', this._boundHandlePanelClick);
      }
      if (this.toolDialogNode) {
        this.toolDialogNode.addEventListener('cancel', this._boundHandleToolDialogCancel);
        this.toolDialogNode.addEventListener('click', this._boundHandleToolDialogClick);
      }

      if (this.termsNode) {
        this.termsNode.addEventListener('change', this._boundHandleTermsChange);
      }

      this.loadCart({ silent: true });
      this._syncCheckoutState();
      this._syncOpenButtonsState(false);
    }

    disconnectedCallback() {
      this.removeEventListener('click', this._boundHandleDrawerClick);
      document.removeEventListener('click', this._boundHandleDocumentClick, true);
      document.removeEventListener('submit', this._boundHandleDocumentSubmit);
      document.removeEventListener('keydown', this._boundHandleDocumentKeydown);
      document.removeEventListener(CART_UPDATED_EVENT, this._boundHandleCartUpdated);
      document.removeEventListener(CART_DRAWER_OPEN_EVENT, this._boundHandleDrawerOpenEvent);
      document.removeEventListener('shopify:section:load', this._boundHandleSectionLoad);
      if (this.panel) {
        this.panel.removeEventListener('cancel', this._boundHandlePanelCancel);
        this.panel.removeEventListener('click', this._boundHandlePanelClick);
      }
      if (this.toolDialogNode) {
        this.toolDialogNode.removeEventListener('cancel', this._boundHandleToolDialogCancel);
        this.toolDialogNode.removeEventListener('click', this._boundHandleToolDialogClick);
      }

      if (this.closeTimer) {
        window.clearTimeout(this.closeTimer);
        this.closeTimer = 0;
      }

      if (this.termsNode) {
        this.termsNode.removeEventListener('change', this._boundHandleTermsChange);
      }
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
      this._syncOpenButtonsState(true);
      this._lockScroll();
      this.panel.setAttribute('aria-hidden', 'false');

      const focusTarget = this.querySelector('[data-cart-drawer-close]') || this.panel;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
    }

    close() {
      if (!this.isOpen()) return;

      this._closeTool();
      this.classList.remove(OPEN_CLASS);
      this._syncOpenButtonsState(false);
      this._unlockScroll();

      if (this.panel) {
        this.panel.setAttribute('aria-hidden', 'true');
        this._schedulePanelClose();
      }

      if (this.lastFocusedElement && typeof this.lastFocusedElement.focus === 'function') {
        this.lastFocusedElement.focus();
      }
    }

    async loadCart() {
      const requestId = ++this.cartRequestId;

      try {
        const response = await fetch('/cart.js', {
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
        });

        if (!response.ok) {
          throw new Error('Unable to load cart');
        }

        const cart = await response.json();
        if (requestId !== this.cartRequestId) return;

        this.cart = cart;
        this._renderCart();
        this._setStatus('');
      } catch (error) {
        if (requestId !== this.cartRequestId) return;
        this._setStatus('Unable to load cart. Please refresh.');
      }
    }

    async _changeLineQuantity(line, quantity, options) {
      if (!line || this.lineChangeInProgress) return;

      const normalizedLine = Number(line);
      if (!Number.isFinite(normalizedLine) || normalizedLine < 1) return;

      const normalizedQuantity = Math.max(Number(quantity) || 0, 0);
      const mutationOptions = options || {};
      const itemNode =
        mutationOptions.itemNode instanceof HTMLElement
          ? mutationOptions.itemNode
          : this._findItemNodeByLine(normalizedLine);
      const itemKey = String(mutationOptions.itemKey || (itemNode && itemNode.dataset.itemKey) || '').trim();
      const previousQuantity = Number(mutationOptions.previousQuantity);
      const isRemoving = normalizedQuantity === 0;
      const delta = Number(mutationOptions.delta) || 0;
      const previousPositions = this._captureItemPositions();
      const prefersReducedMotion = this._prefersReducedMotion();

      this.lineChangeInProgress = true;
      this.classList.add('is-line-updating');
      if (itemNode) {
        itemNode.classList.add('is-updating');
      }

      try {
        const response = await fetch('/cart/change.js', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            line: normalizedLine,
            quantity: normalizedQuantity,
          }),
        });

        if (!response.ok) {
          throw new Error('Unable to update line item');
        }

        this.cart = await response.json();
        if (isRemoving && itemNode && itemNode.isConnected) {
          itemNode.classList.remove('is-updating');
          itemNode.classList.add('is-removing');
          if (!prefersReducedMotion) {
            await this._wait(LINE_MUTATION_ANIMATION_DURATION);
          }
        }
        this._renderCart();
        this._animateListReflow(previousPositions, {
          changedKey: itemKey,
        });
        if (!isRemoving) {
          this._animateQuantityUpdate(itemKey, delta, previousQuantity);
        }
        this._setStatus('');
        this._emitCartUpdated({ source: 'cart-drawer', openDrawer: false });
      } catch (error) {
        if (itemNode) {
          itemNode.classList.remove('is-updating', 'is-removing');
        }
        this._setStatus('Could not update item. Please try again.');
      } finally {
        this.lineChangeInProgress = false;
        this.classList.remove('is-line-updating');
      }
    }

    _findItemNodeByLine(line) {
      if (!this.itemsNode) return null;
      return this.itemsNode.querySelector('[data-cart-drawer-item][data-line="' + line + '"]');
    }

    _findItemNodeByKey(itemKey) {
      if (!this.itemsNode || !itemKey) return null;
      return this.itemsNode.querySelector('[data-cart-drawer-item][data-item-key="' + itemKey + '"]');
    }

    _captureItemPositions() {
      if (!this.itemsNode) return {};
      const positions = Object.create(null);
      this.itemsNode.querySelectorAll('[data-cart-drawer-item]').forEach(function (itemNode) {
        if (!(itemNode instanceof HTMLElement)) return;
        const itemKey = itemNode.dataset.itemKey;
        if (!itemKey) return;
        positions[itemKey] = itemNode.getBoundingClientRect().top;
      });
      return positions;
    }

    _animateListReflow(previousPositions, options) {
      if (!this.itemsNode || this._prefersReducedMotion()) return;
      const knownPositions = previousPositions || {};
      const motionOptions = options || {};
      const changedKey = String(motionOptions.changedKey || '');

      this.itemsNode.querySelectorAll('[data-cart-drawer-item]').forEach(function (itemNode) {
        if (!(itemNode instanceof HTMLElement)) return;
        const itemKey = itemNode.dataset.itemKey;
        if (!itemKey) return;

        if (!Object.prototype.hasOwnProperty.call(knownPositions, itemKey)) {
          if (itemKey !== changedKey) {
            itemNode.classList.add('is-entering');
            window.setTimeout(function () {
              if (!itemNode.isConnected) return;
              itemNode.classList.remove('is-entering');
            }, ITEM_REFLOW_DURATION);
          }
          return;
        }

        const previousTop = Number(knownPositions[itemKey]);
        const currentTop = itemNode.getBoundingClientRect().top;
        const deltaY = previousTop - currentTop;
        if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.5) return;

        itemNode.style.transition = 'none';
        itemNode.style.transform = 'translateY(' + deltaY.toFixed(2) + 'px)';
        void itemNode.offsetHeight;
        itemNode.style.transition = 'transform ' + ITEM_REFLOW_DURATION + 'ms cubic-bezier(0.22, 1, 0.36, 1)';
        itemNode.style.transform = 'translateY(0)';

        window.setTimeout(function () {
          if (!itemNode.isConnected) return;
          itemNode.style.removeProperty('transform');
          itemNode.style.removeProperty('transition');
        }, ITEM_REFLOW_DURATION + 20);
      });
    }

    _animateQuantityUpdate(itemKey, delta, previousQuantity) {
      const itemNode = this._findItemNodeByKey(itemKey);
      if (!(itemNode instanceof HTMLElement)) return;
      const quantityValueNode = itemNode.querySelector('.cart-drawer__qty-value');
      const nextQuantity = Number(quantityValueNode ? quantityValueNode.textContent : '');

      itemNode.classList.add('is-qty-updated');
      if (delta > 0) {
        itemNode.classList.add('is-qty-increase');
      } else if (delta < 0) {
        itemNode.classList.add('is-qty-decrease');
      }
      this._animateQuantityRoll(quantityValueNode, previousQuantity, nextQuantity, delta);

      window.setTimeout(
        function () {
          if (!itemNode.isConnected) return;
          itemNode.classList.remove('is-qty-updated', 'is-qty-increase', 'is-qty-decrease');
        },
        QUANTITY_FEEDBACK_DURATION
      );
    }

    _animateQuantityRoll(node, previousQuantity, nextQuantity, delta) {
      if (!(node instanceof HTMLElement)) return;
      const from = Number(previousQuantity);
      const to = Number(nextQuantity);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from === to || this._prefersReducedMotion()) return;

      const directionClass = delta < 0 ? 'is-down' : 'is-up';
      node.innerHTML =
        '<span class="cart-drawer__qty-roll ' +
        directionClass +
        '">' +
        '<span class="cart-drawer__qty-roll-old">' +
        from +
        '</span>' +
        '<span class="cart-drawer__qty-roll-new">' +
        to +
        '</span>' +
        '</span>';

      const rollNode = node.querySelector('.cart-drawer__qty-roll');
      if (!(rollNode instanceof HTMLElement)) {
        node.textContent = String(to);
        return;
      }

      void rollNode.offsetHeight;
      rollNode.classList.add('is-active');

      window.setTimeout(function () {
        if (!node.isConnected) return;
        node.textContent = String(to);
      }, QUANTITY_ROLL_DURATION);
    }

    _prefersReducedMotion() {
      if (typeof window.matchMedia !== 'function') return false;
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    _wait(duration) {
      const ms = Math.max(Number(duration) || 0, 0);
      return new Promise(function (resolve) {
        window.setTimeout(resolve, ms);
      });
    }

    _parseThreshold(value) {
      const normalized = String(value || '0').replace(/[^\d]/g, '');
      return Number.parseInt(normalized, 10) || 0;
    }

    _renderCart() {
      if (!this.itemsNode || !this.subtotalNode) return;

      const cart = this.cart;
      if (!cart || !Array.isArray(cart.items)) return;
      const isEmpty = (cart.item_count || 0) === 0;
      this._syncEmptyState(isEmpty);

      if (isEmpty) {
        this.itemsNode.innerHTML = '';
      } else {
        const itemsMarkup = cart.items
          .map(
            function (item, index) {
              const line = index + 1;
              const title = escapeHtml(item.product_title || item.title || '');
              const variantTitle =
                item.variant_title && item.variant_title !== 'Default Title'
                  ? '<p class="cart-drawer__item-variant">' + escapeHtml(item.variant_title) + '</p>'
                  : '';
              const productUrl = escapeHtml(item.url || '#');
              const itemKey = escapeHtml(item.key || String(line));
              const imageUrl = item.image ? escapeHtml(item.image) : '';
              const imageMarkup = imageUrl
                ? '<a href="' +
                productUrl +
                '" class="cart-drawer__item-image-link"><img src="' +
                imageUrl +
                '" alt="' +
                title +
                '" class="cart-drawer__item-image" loading="lazy"></a>'
                : '<div class="cart-drawer__item-image-placeholder" aria-hidden="true"></div>';
              const price = this._formatMoney(typeof item.final_price === 'number' ? item.final_price : item.price || 0);
              const quantity = Number(item.quantity) || 0;
              const decrementDisabled = quantity <= 1 ? 'disabled' : '';

              return (
                '<article class="cart-drawer__item" data-cart-drawer-item data-line="' +
                line +
                '" data-item-key="' +
                itemKey +
                '">' +
                imageMarkup +
                '<div class="cart-drawer__item-content">' +
                '<p class="cart-drawer__item-title"><a href="' +
                productUrl +
                '">' +
                title +
                '</a></p>' +
                variantTitle +
                '<p class="cart-drawer__item-price">' +
                price +
                '</p>' +
                '<div class="cart-drawer__item-actions">' +
                '<div class="cart-drawer__qty" role="group" aria-label="Quantity">' +
                '<button type="button" class="cart-drawer__qty-btn" data-cart-drawer-quantity-btn data-line="' +
                line +
                '" data-item-key="' +
                itemKey +
                '" data-current-quantity="' +
                quantity +
                '" data-delta="-1" ' +
                decrementDisabled +
                '>&minus;</button>' +
                '<span class="cart-drawer__qty-value">' +
                quantity +
                '</span>' +
                '<button type="button" class="cart-drawer__qty-btn" data-cart-drawer-quantity-btn data-line="' +
                line +
                '" data-item-key="' +
                itemKey +
                '" data-current-quantity="' +
                quantity +
                '" data-delta="1">+</button>' +
                '</div>' +
                '<button type="button" class="cart-drawer__remove" data-cart-drawer-remove data-line="' +
                line +
                '" data-item-key="' +
                itemKey +
                '">Remove</button>' +
                '</div>' +
                '</div>' +
                '</article>'
              );
            }.bind(this)
          )
          .join('');

        this.itemsNode.innerHTML = itemsMarkup;
      }

      this.subtotalNode.textContent = this._formatMoney(cart.items_subtotal_price || 0);
      this._renderShippingProgress(cart.items_subtotal_price || 0);
      this._updateHeaderCount(cart.item_count || 0);
      this._syncToolFields();
      this._syncCheckoutState();
    }

    _syncEmptyState(isEmpty) {
      const state = !!isEmpty;
      this.classList.toggle('is-empty', state);
      if (this.emptyStateNode) {
        this.emptyStateNode.hidden = !state;
      }
      if (state && this.activeTool) {
        this._closeTool();
      }
    }

    _renderShippingProgress(subtotal) {
      if (!this.shippingNode || !this.shippingMessageNode || !this.shippingBarNode) return;

      if (this.freeShippingThreshold <= 0) {
        this.shippingNode.hidden = true;
        return;
      }

      this.shippingNode.hidden = false;

      const remaining = Math.max(this.freeShippingThreshold - subtotal, 0);
      const progress = Math.max(Math.min((subtotal / this.freeShippingThreshold) * 100, 100), 0);
      this.shippingBarNode.style.width = progress.toFixed(2) + '%';
      const isEmpty = !!(this.cart && this.cart.item_count === 0);

      const awayLabel = this.dataset.freeShippingAwayLabel || "You're [amount] away from FREE SHIPPING!";
      const hitLabel = this.dataset.freeShippingHitLabel || 'You have unlocked FREE SHIPPING!';
      const emptyLabel = this.dataset.freeShippingEmptyLabel || 'Free Shipping for all orders of [amount]';
      if (isEmpty) {
        const thresholdAmount = this._formatMoney(this.freeShippingThreshold);
        const emptyMessage = escapeHtml(emptyLabel.replace('[amount]', thresholdAmount));
        this.shippingMessageNode.innerHTML = emptyMessage.replace('Free Shipping', '<strong>Free Shipping</strong>');
        return;
      }

      if (remaining > 0) {
        const amount = this._formatMoney(remaining);
        const message = awayLabel.replace('[amount]', amount);
        this.shippingMessageNode.innerHTML = escapeHtml(message).replace('FREE SHIPPING!', '<strong>FREE SHIPPING!</strong>');
      } else {
        this.shippingMessageNode.innerHTML = '<strong>' + escapeHtml(hitLabel) + '</strong>';
      }
    }

    _setStatus(message) {
      if (!this.statusNode) return;
      this.statusNode.textContent = message || '';
    }

    _formatMoney(value) {
      const amount = Number(value) || 0;
      if (window.Shopify && typeof window.Shopify.formatMoney === 'function') {
        return window.Shopify.formatMoney(amount, window.Shopify.money_format);
      }

      try {
        const locale = document.documentElement.lang || 'en-US';
        const currency = this.cart && this.cart.currency ? this.cart.currency : 'USD';
        return new Intl.NumberFormat(locale, { style: 'currency', currency: currency }).format(amount / 100);
      } catch (error) {
        return '$' + (amount / 100).toFixed(2);
      }
    }

    _emitCartUpdated(detail) {
      document.dispatchEvent(
        new CustomEvent(CART_UPDATED_EVENT, {
          detail: detail || {},
        })
      );
    }

    _syncCheckoutState() {
      if (!this.checkoutNode) return;

      const hasItems = !!(this.cart && this.cart.item_count > 0);
      const hasAcceptedTerms = this.termsNode ? this.termsNode.checked : true;
      const canCheckout = hasItems && hasAcceptedTerms;

      this._syncCheckoutHref();
      this.checkoutNode.setAttribute('aria-disabled', canCheckout ? 'false' : 'true');
    }

    _syncToolFields() {
      if (!this.cart) return;

      if (this.noteInputNode && typeof this.cart.note === 'string' && this.activeTool !== 'note') {
        this.noteInputNode.value = this.cart.note;
      }
    }

    _syncCheckoutHref() {
      if (!this.checkoutNode) return;
      const code = (this.discountCode || '').trim();
      if (!code) {
        this.checkoutNode.setAttribute('href', this.checkoutBaseHref);
        return;
      }

      const query = '?discount=' + encodeURIComponent(code);
      this.checkoutNode.setAttribute('href', this.checkoutBaseHref + query);
    }

    _toggleTool(tool) {
      if (!tool) return;
      if (this.activeTool === tool) {
        this._closeTool();
        return;
      }
      this._openTool(tool);
    }

    _openTool(tool) {
      if (!this.toolDialogNode) return;
      this.activeTool = tool;
      this.classList.add('has-tool-open');
      this.toolDialogNode.setAttribute('aria-hidden', 'false');
      if (this.supportsToolDialog) {
        if (!this.toolDialogNode.open) {
          try {
            this.toolDialogNode.showModal();
          } catch (error) {
            this.toolDialogNode.setAttribute('open', 'open');
          }
        }
      } else {
        this.toolDialogNode.setAttribute('open', 'open');
      }

      this.toolViewNodes.forEach(function (view) {
        const isActive = view.dataset.cartDrawerToolView === tool;
        view.hidden = !isActive;
      });

      this.toolTriggerNodes.forEach(function (trigger) {
        const expanded = trigger.dataset.cartDrawerToolTrigger === tool ? 'true' : 'false';
        trigger.setAttribute('aria-expanded', expanded);
      });
    }

    _closeTool() {
      this.activeTool = '';
      this.classList.remove('has-tool-open');
      if (this.toolDialogNode) {
        this.toolDialogNode.setAttribute('aria-hidden', 'true');
        if (this.supportsToolDialog) {
          if (this.toolDialogNode.open) {
            this.toolDialogNode.close();
          }
        } else {
          this.toolDialogNode.removeAttribute('open');
        }
      }

      this.toolViewNodes.forEach(function (view) {
        view.hidden = true;
      });

      this.toolTriggerNodes.forEach(function (trigger) {
        trigger.setAttribute('aria-expanded', 'false');
      });
    }

    _setToolFeedback(key, message, isError) {
      const node = this.querySelector('[data-cart-drawer-tool-feedback="' + key + '"]');
      if (!node) return;
      node.textContent = message || '';
      node.style.color = isError ? '#b91c1c' : '#4f5663';
    }

    _renderShippingFeedback(message, isError) {
      if (!this.shippingResultNode) return;
      this.shippingResultNode.textContent = message || '';
      this.shippingResultNode.style.color = isError ? '#b91c1c' : '#4f5663';
    }

    _formatShippingRatePrice(rawValue) {
      const rawString = String(rawValue || '').trim();
      if (!rawString) return '';

      let cents = 0;
      if (rawString.indexOf('.') !== -1) {
        cents = Math.round((Number.parseFloat(rawString) || 0) * 100);
      } else {
        cents = Number.parseInt(rawString, 10) || 0;
      }
      return this._formatMoney(cents);
    }

    async _submitToolForm(form) {
      if (!(form instanceof HTMLFormElement)) return;
      const type = form.dataset.cartDrawerToolForm;
      if (!type) return;

      if (type === 'note') {
        const note = this.noteInputNode ? this.noteInputNode.value : '';
        this._setToolFeedback('note', 'Saving...');
        try {
          const response = await fetch('/cart/update.js', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ note: note }),
          });
          if (!response.ok) throw new Error('Unable to save note');
          this.cart = await response.json();
          this._renderCart();
          this._setToolFeedback('note', 'Order note saved.');
          this._emitCartUpdated({ source: 'cart-drawer', openDrawer: false });
        } catch (error) {
          this._setToolFeedback('note', 'Could not save note. Please try again.', true);
        }
        return;
      }

      if (type === 'shipping') {
        const formData = new FormData(form);
        const country = String(formData.get('country') || '').trim();
        const province = String(formData.get('province') || '').trim();
        const zip = String(formData.get('zip') || '').trim();
        if (!country || !zip) {
          this._renderShippingFeedback('Please enter country and postal code.', true);
          return;
        }

        this._renderShippingFeedback('Checking shipping rates...');
        try {
          const params = new URLSearchParams();
          params.set('shipping_address[country]', country);
          if (province) params.set('shipping_address[province]', province);
          params.set('shipping_address[zip]', zip);

          const response = await fetch('/cart/shipping_rates.json?' + params.toString(), {
            headers: {
              Accept: 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          if (!response.ok) throw new Error('Unable to estimate shipping');

          const payload = await response.json();
          const rates = payload && Array.isArray(payload.shipping_rates) ? payload.shipping_rates : [];
          if (!rates.length) {
            this._renderShippingFeedback('No shipping rates found for this address.', true);
            return;
          }

          const lines = rates
            .slice(0, 3)
            .map(
              function (rate) {
                const label = rate && rate.name ? rate.name : 'Rate';
                const price = this._formatShippingRatePrice(rate && (rate.price || rate.presentment_price));
                return label + ': ' + (price || '-');
              }.bind(this)
            )
            .join(' | ');
          this._renderShippingFeedback(lines);
        } catch (error) {
          this._renderShippingFeedback('Unable to estimate right now. Please try again.', true);
        }
        return;
      }

      if (type === 'discount') {
        const formData = new FormData(form);
        const code = String(formData.get('discount_code') || '').trim();
        if (!code) {
          this._setToolFeedback('discount', 'Please enter a discount code.', true);
          return;
        }
        this.discountCode = code;
        this._syncCheckoutHref();
        this._setToolFeedback('discount', 'Discount code is ready and will be used at checkout.');
      }
    }

    _syncOpenButtonsState(expanded) {
      const state = expanded ? 'true' : 'false';
      document.querySelectorAll('[data-cart-drawer-open]').forEach(function (button) {
        button.setAttribute('aria-expanded', state);
      });
    }

    _updateHeaderCount(count) {
      const nextCount = Number(count) || 0;
      document.querySelectorAll('[data-cart-count]').forEach(function (node) {
        node.textContent = String(nextCount);
        node.hidden = nextCount <= 0;
      });
    }

    _schedulePanelClose() {
      if (!this.panel) return;

      const closePanel = function () {
        if (this.isOpen()) return;
        if (this.supportsDialog) {
          if (this.panel.open) {
            this.panel.close();
          }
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

    _lockScroll() {
      const compensation = Math.max(window.innerWidth - document.documentElement.clientWidth, 0);
      document.documentElement.style.setProperty('--cart-drawer-scrollbar-compensation', compensation + 'px');
      document.documentElement.classList.add(LOCK_CLASS);
      document.body.classList.add(LOCK_CLASS);
    }

    _unlockScroll() {
      document.documentElement.classList.remove(LOCK_CLASS);
      document.body.classList.remove(LOCK_CLASS);
      document.documentElement.style.removeProperty('--cart-drawer-scrollbar-compensation');
    }

    _getFocusableElements() {
      if (!this.panel) return [];
      return Array.from(
        this.panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    }

    _isCheckoutSubmitter(submitter) {
      if (!submitter) return false;
      if (submitter.matches('.shopify-payment-button__button')) return true;
      if (submitter.getAttribute('name') === 'checkout') return true;
      const formAction = submitter.getAttribute('formaction');
      if (!formAction) return false;
      return /\/checkout$/.test(toPathname(formAction));
    }

    _isCartAddForm(form) {
      if (!(form instanceof HTMLFormElement)) return false;
      if (form.dataset.cartDrawerNoAjax === 'true') return false;
      return /\/cart\/add$/.test(toPathname(form.action));
    }

    async _submitAddForm(form, submitter) {
      if (this.submittingForm) return;
      this.submittingForm = true;

      if (submitter) {
        submitter.disabled = true;
      }

      try {
        const formData = new FormData(form);
        if (!formData.get('id')) {
          form.submit();
          return;
        }

        const response = await fetch('/cart/add.js', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: formData,
        });

        if (!response.ok) {
          throw new Error('Unable to add item');
        }

        await response.json();
        this._emitCartUpdated({ source: 'product-form' });
      } catch (error) {
        form.submit();
      } finally {
        if (submitter) {
          submitter.disabled = false;
        }
        this.submittingForm = false;
      }
    }

    _handlePanelCancel(event) {
      event.preventDefault();
      this.close();
    }

    _handlePanelClick(event) {
      if (!this.panel || event.target !== this.panel) return;
      this.close();
    }

    _handleToolDialogCancel(event) {
      event.preventDefault();
      this._closeTool();
    }

    _handleToolDialogClick(event) {
      if (!this.toolDialogNode || event.target !== this.toolDialogNode) return;
      this._closeTool();
    }

    _handleDocumentClick(event) {
      const opener = event.target.closest('[data-cart-drawer-open]');
      if (!opener) return;

      event.preventDefault();
      this.open(opener);
      this.loadCart();
    }

    _handleDocumentSubmit(event) {
      const form = event.target;
      if (form instanceof HTMLFormElement && this.contains(form) && form.matches('[data-cart-drawer-tool-form]')) {
        event.preventDefault();
        this._submitToolForm(form);
        return;
      }

      if (!this._isCartAddForm(form)) return;
      if (this._isCheckoutSubmitter(event.submitter)) return;

      event.preventDefault();
      this._submitAddForm(form, event.submitter);
    }

    _handleDrawerClick(event) {
      const toolTrigger = event.target.closest('[data-cart-drawer-tool-trigger]');
      if (toolTrigger && this.contains(toolTrigger)) {
        event.preventDefault();
        this._toggleTool(toolTrigger.dataset.cartDrawerToolTrigger);
        return;
      }

      const toolClose = event.target.closest('[data-cart-drawer-tool-close]');
      if (toolClose && this.contains(toolClose)) {
        event.preventDefault();
        this._closeTool();
        return;
      }

      const closeButton = event.target.closest('[data-cart-drawer-close]');
      if (closeButton && this.contains(closeButton)) {
        this.close();
        return;
      }

      const removeButton = event.target.closest('[data-cart-drawer-remove]');
      if (removeButton && this.contains(removeButton)) {
        event.preventDefault();
        const itemNode = removeButton.closest('[data-cart-drawer-item]');
        const quantityNode = itemNode ? itemNode.querySelector('.cart-drawer__qty-value') : null;
        const previousQuantity = Number(quantityNode ? quantityNode.textContent : '') || 0;
        this._changeLineQuantity(removeButton.dataset.line, 0, {
          itemNode: itemNode,
          itemKey: removeButton.dataset.itemKey || (itemNode && itemNode.dataset.itemKey),
          previousQuantity: previousQuantity,
        });
        return;
      }

      const quantityButton = event.target.closest('[data-cart-drawer-quantity-btn]');
      if (quantityButton && this.contains(quantityButton)) {
        event.preventDefault();
        const currentQuantity = Number(quantityButton.dataset.currentQuantity) || 0;
        const delta = Number(quantityButton.dataset.delta) || 0;
        const nextQuantity = Math.max(currentQuantity + delta, 0);
        if (nextQuantity === currentQuantity) return;
        const itemNode = quantityButton.closest('[data-cart-drawer-item]');
        this._changeLineQuantity(quantityButton.dataset.line, nextQuantity, {
          itemNode: itemNode,
          itemKey: quantityButton.dataset.itemKey || (itemNode && itemNode.dataset.itemKey),
          previousQuantity: currentQuantity,
          delta: delta,
        });
        return;
      }

      const checkoutButton = event.target.closest('[data-cart-drawer-checkout]');
      if (checkoutButton && this.contains(checkoutButton) && checkoutButton.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
      }
    }

    _handleDocumentKeydown(event) {
      if (event.key === 'Escape' && this.isOpen() && !this.supportsDialog) {
        event.preventDefault();
        this.close();
        return;
      }

      if (this.supportsDialog) return;

      if (event.key !== 'Tab' || !this.isOpen()) return;

      const focusable = this._getFocusableElements();
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
        return;
      }

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    _handleCartUpdated(event) {
      const detail = event && event.detail ? event.detail : {};
      if (detail.source === 'cart-drawer') return;

      const shouldOpen = detail.openDrawer !== false;
      if (shouldOpen) {
        this.open();
      }
      this.loadCart();
    }

    _handleDrawerOpenEvent(event) {
      const detail = event && event.detail ? event.detail : {};
      this.open(detail.trigger || null);
      this.loadCart();
    }

    _handleTermsChange() {
      this._syncCheckoutState();
    }

    _handleSectionLoad() {
      if (this.cart) {
        this._updateHeaderCount(this.cart.item_count || 0);
      }
    }
  }

  if (!customElements.get('ap-cart-drawer')) {
    customElements.define('ap-cart-drawer', CartDrawer);
  }
})();
