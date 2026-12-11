/**
 * Cart Page Controller
 * Handles serialized Ajax quantity/remove/note updates, bundled section rendering,
 * error recovery without mutation replay, focus/scroll/note preservation, and window.CartPage API.
 */
(() => {
  'use strict';

  const DEBOUNCE_MS = 300;
  const NOTE_DEBOUNCE_MS = 450;

  const getActiveCartPage = () => document.querySelector('cart-page');

  const updateHeaderCartBadges = (count) => {
    if (typeof count !== 'number' || Number.isNaN(count)) return;
    document.querySelectorAll('#cartCountBadge, [data-cart-count]').forEach((badge) => {
      badge.textContent = String(count);
      if (badge.id === 'cartCountBadge') {
        badge.hidden = count <= 0;
      }
    });
  };

  const markAnimationsImmediate = (root) => {
    if (!root) return;
    root.querySelectorAll('[data-animate]').forEach((el) => {
      el.classList.add('is-animated');
      el.dataset.animateInit = 'true';
      el.style.removeProperty('opacity');
      el.style.removeProperty('transform');
      Array.from(el.children).forEach((child) => {
        child.style.removeProperty('opacity');
        child.style.removeProperty('transform');
      });
    });
  };

  if (!customElements.get('cart-page')) {
    class CartPage extends HTMLElement {
      connectedCallback() {
        this.events?.abort();
        this.events = new AbortController();
        const { signal } = this.events;

        this.classList.add('is-js');
        this.cartUrl = this.dataset.cartUrl || '/cart';
        this.cartAddUrl = this.dataset.cartAddUrl || '/cart/add';
        this.cartChangeUrl = this.dataset.cartChangeUrl || '/cart/change';
        this.cartUpdateUrl = this.dataset.cartUpdateUrl || '/cart/update';

        this.strings = this.readStrings();
        this.writeQueue = Promise.resolve();
        this.pendingWrites = 0;
        this.qtyTimers = new Map();
        this.pendingQtyTargets = new Map();
        this.noteTimer = null;
        this.discountPending = false;
        this.allowCheckoutSubmit = false;
        this.lastSavedNote = this.querySelector('[data-cart-note-input]')?.value || '';

        this.bindEvents(signal);
        this.updateStickyAvailability();
      }

      disconnectedCallback() {
        this.clearAllTimers();
        this.events?.abort();
        this.classList.remove('is-busy');
      }

      readStrings() {
        try {
          const script = this.querySelector('[data-cart-strings]');
          return script ? JSON.parse(script.textContent) : {};
        } catch (_) {
          return {};
        }
      }

      clearAllTimers() {
        this.qtyTimers.forEach((timerId) => clearTimeout(timerId));
        this.qtyTimers.clear();
        this.pendingQtyTargets.clear();
        if (this.noteTimer) {
          clearTimeout(this.noteTimer);
          this.noteTimer = null;
        }
      }

      bindEvents(signal) {
        this.addEventListener('click', (event) => this.handleClick(event), { signal });
        this.addEventListener('input', (event) => this.handleInput(event), { signal });
        this.addEventListener('change', (event) => this.handleChange(event), { signal });
        this.addEventListener('focusout', (event) => this.handleFocusOut(event), { signal });
        this.addEventListener('keydown', (event) => this.handleKeydown(event), { signal });
        this.addEventListener('submit', (event) => this.handleSubmit(event), { signal });

        document.addEventListener('cart:refresh', (event) => {
          if (event.detail?.source === 'cart-page' || event.detail?.skipCartPage) return;
          this.refresh();
        }, { signal });

        this.addEventListener('toggle', (event) => {
          if (event.target.matches('[data-cart-note-disclosure]')) {
            this.updateStickyAvailability();
          }
        }, { capture: true, signal });

        window.addEventListener('resize', () => this.updateStickyAvailability(), { passive: true, signal });
      }

      updateStickyAvailability() {
        const summary = this.querySelector('[data-cart-summary]');
        if (!summary) return;
        const headerEl = document.getElementById('siteHeader');
        const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 64;
        const fitsViewport = summary.offsetHeight + headerHeight + 32 <= window.innerHeight;
        summary.classList.toggle('is-sticky-disabled', !fitsViewport);
      }

      syncBusyState() {
        const busy = this.pendingWrites > 0;
        this.classList.toggle('is-busy', busy);
        this.setAttribute('aria-busy', String(busy));
      }

      showError(message) {
        const errorNode = this.querySelector('[data-cart-error]');
        const text = message || this.strings.updateError || 'Could not update your shopping bag.';
        if (errorNode) {
          errorNode.textContent = text;
          errorNode.hidden = false;
        }
        this.announce(text);
      }

      clearError() {
        const errorNode = this.querySelector('[data-cart-error]');
        if (errorNode) {
          errorNode.hidden = true;
          errorNode.textContent = '';
        }
      }

      announce(message) {
        if (!message) return;
        const statusNode = this.querySelector('[data-cart-live-status]');
        if (!statusNode) return;
        statusNode.textContent = '';
        requestAnimationFrame(() => {
          if (statusNode.isConnected) statusNode.textContent = message;
        });
      }

      endpoint(base) {
        return base.endsWith('.js') ? base : `${base}.js`;
      }

      getSectionIds() {
        const ids = [];
        if (this.dataset.sectionId) ids.push(this.dataset.sectionId);
        const upsellId = document.querySelector('cart-upsell')?.dataset.sectionId;
        if (upsellId && !ids.includes(upsellId)) ids.push(upsellId);
        return ids;
      }

      enqueueWrite(task) {
        this.pendingWrites += 1;
        this.syncBusyState();
        const run = this.writeQueue.then(() => task());
        this.writeQueue = run.then(
          () => {},
          () => {}
        ).finally(() => {
          this.pendingWrites = Math.max(0, this.pendingWrites - 1);
          this.syncBusyState();
        });
        return run;
      }

      async postJson(url, payload) {
        const response = await fetch(this.endpoint(url), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(payload)
        });
        let data = null;
        try {
          data = await response.json();
        } catch (_) {
          data = null;
        }
        if (!response.ok) {
          const error = new Error(data?.description || data?.message || this.strings.updateError);
          error.status = response.status;
          error.data = data;
          throw error;
        }
        if (!data || typeof data !== 'object') {
          throw new Error(this.strings.updateError);
        }
        return data;
      }

      captureFocusDescriptor() {
        const active = document.activeElement;
        if (!active || !this.contains(active)) return null;

        if (active.matches('[data-cart-qty-btn]')) {
          return {
            kind: 'qty-btn',
            lineKey: active.dataset.lineKey,
            delta: active.dataset.delta,
            lineIndex: Number(active.closest('[data-cart-item]')?.dataset.lineIndex || 0)
          };
        }
        if (active.matches('[data-cart-qty-input]')) {
          return {
            kind: 'qty-input',
            lineKey: active.dataset.lineKey,
            selectionStart: active.selectionStart,
            selectionEnd: active.selectionEnd,
            lineIndex: Number(active.closest('[data-cart-item]')?.dataset.lineIndex || 0)
          };
        }
        if (active.matches('[data-cart-remove]')) {
          return {
            kind: 'remove',
            lineKey: active.dataset.lineKey,
            lineIndex: Number(active.closest('[data-cart-item]')?.dataset.lineIndex || 0)
          };
        }
        if (active.matches('[data-cart-note-input]')) {
          return {
            kind: 'note-input',
            selectionStart: active.selectionStart,
            selectionEnd: active.selectionEnd
          };
        }
        if (active.matches('.cart-page__note-summary')) {
          return { kind: 'note-summary' };
        }
        if (active.matches('[data-cart-variant-option]')) {
          return {
            kind: 'variant-option',
            lineKey: active.dataset.lineKey,
            optionIndex: active.dataset.optionIndex,
            optionValue: active.dataset.optionValue,
            lineIndex: Number(active.closest('[data-cart-item]')?.dataset.lineIndex || 0)
          };
        }
        if (active.matches('[data-cart-checkout]')) {
          return { kind: 'checkout' };
        }
        if (active.matches('[data-cart-discount-input]')) {
          return { kind: 'discount-input' };
        }
        if (active.matches('[data-cart-discount-apply]')) {
          return { kind: 'discount-apply' };
        }
        if (active.matches('[data-cart-discount-remove]')) {
          return { kind: 'discount-remove', code: active.dataset.code };
        }
        if (active.matches('.cart-page__item-link')) {
          return {
            kind: 'item-link',
            lineKey: active.closest('[data-cart-item]')?.dataset.lineKey,
            lineIndex: Number(active.closest('[data-cart-item]')?.dataset.lineIndex || 0)
          };
        }
        return null;
      }

      findRemainingItemFocus(lineIndex) {
        const items = Array.from(this.querySelectorAll('[data-cart-item]'));
        if (!items.length) {
          return this.querySelector('.cart-page__empty-cta') || this.querySelector('.cart-page__title');
        }
        const targetIdx = Math.min(Math.max(0, lineIndex - 1), items.length - 1);
        return items[targetIdx]?.querySelector('.cart-page__item-link') || this.querySelector('.cart-page__title');
      }

      restoreFocus(focusDesc, options = {}) {
        if (typeof options.shouldRestoreFocus === 'function' && !options.shouldRestoreFocus()) {
          return;
        }
        const trigger = options.trigger;
        if (trigger && trigger.isConnected && !trigger.closest('[hidden]')) {
          const inRemovedUpsell = trigger.closest('cart-upsell')?.hidden;
          if (!inRemovedUpsell) {
            trigger.focus({ preventScroll: true });
            return;
          }
        }

        if (options.focusVariantId) {
          const selector = `[data-cart-item][data-variant-id="${CSS.escape(String(options.focusVariantId))}"]`;
          const swappedOpt = options.focusOptionIndex != null && options.focusOptionValue != null
            ? this.querySelector(
                `${selector} [data-cart-variant-option][data-option-index="${CSS.escape(String(options.focusOptionIndex))}"][data-option-value="${CSS.escape(String(options.focusOptionValue))}"]`
              )
            : null;
          const fallbackTarget = swappedOpt || this.querySelector(`${selector} .cart-page__item-link`) || this.querySelector('.cart-page__title');
          if (fallbackTarget) {
            if (fallbackTarget.matches('.cart-page__title') && !fallbackTarget.hasAttribute('tabindex')) {
              fallbackTarget.setAttribute('tabindex', '-1');
            }
            fallbackTarget.focus({ preventScroll: true });
          }
          return;
        }

        if (options.addedVariantIds?.length) {
          const addedItem = options.addedVariantIds
            .map((id) => this.querySelector(`[data-cart-item][data-variant-id="${CSS.escape(String(id))}"] .cart-page__item-link`))
            .find(Boolean);
          if (addedItem) {
            addedItem.focus({ preventScroll: true });
            return;
          }
          const title = this.querySelector('.cart-page__title');
          if (title) {
            if (!title.hasAttribute('tabindex')) title.setAttribute('tabindex', '-1');
            title.focus({ preventScroll: true });
          }
          return;
        }

        if (!focusDesc) return;

        let target = null;
        if (focusDesc.kind === 'qty-btn' && focusDesc.lineKey) {
          target = this.querySelector(
            `[data-cart-qty-btn][data-line-key="${CSS.escape(focusDesc.lineKey)}"][data-delta="${CSS.escape(focusDesc.delta)}"]`
          ) || this.findRemainingItemFocus(focusDesc.lineIndex);
        } else if (focusDesc.kind === 'qty-input' && focusDesc.lineKey) {
          target = this.querySelector(`[data-cart-qty-input][data-line-key="${CSS.escape(focusDesc.lineKey)}"]`)
            || this.findRemainingItemFocus(focusDesc.lineIndex);
        } else if (focusDesc.kind === 'remove' || focusDesc.kind === 'item-link') {
          if (focusDesc.kind === 'item-link' && focusDesc.lineKey) {
            target = this.querySelector(`[data-cart-item][data-line-key="${CSS.escape(focusDesc.lineKey)}"] .cart-page__item-link`);
          }
          if (!target) {
            target = this.findRemainingItemFocus(focusDesc.lineIndex);
          }
        } else if (focusDesc.kind === 'note-input') {
          target = this.querySelector('[data-cart-note-input]');
        } else if (focusDesc.kind === 'note-summary') {
          target = this.querySelector('.cart-page__note-summary');
        } else if (focusDesc.kind === 'checkout') {
          target = this.querySelector('[data-cart-checkout]');
        } else if (focusDesc.kind === 'discount-input') {
          target = this.querySelector('[data-cart-discount-input]');
        } else if (focusDesc.kind === 'discount-apply') {
          target = this.querySelector('[data-cart-discount-apply]');
        } else if (focusDesc.kind === 'discount-remove') {
          target = Array.from(this.querySelectorAll('[data-cart-discount-remove]'))
            .find((button) => button.dataset.code === focusDesc.code)
            || this.querySelector('[data-cart-discount-input]');
        }

        if (!target) return;
        if (target.matches('.cart-page__title') && !target.hasAttribute('tabindex')) {
          target.setAttribute('tabindex', '-1');
        }
        target.focus({ preventScroll: true });
        if (
          target.matches('[data-cart-note-input], [data-cart-qty-input]') &&
          typeof focusDesc.selectionStart === 'number' &&
          typeof target.setSelectionRange === 'function'
        ) {
          try {
            target.setSelectionRange(focusDesc.selectionStart, focusDesc.selectionEnd);
          } catch (_) {}
        }
      }

      applyBundledSections(data, options = {}) {
        const mainId = this.dataset.sectionId;
        const upsellEl = document.querySelector('cart-upsell');
        const upsellId = upsellEl?.dataset.sectionId;

        const mainHtml = mainId ? data?.sections?.[mainId] : null;
        if (typeof mainHtml !== 'string' || !mainHtml.trim()) {
          return false;
        }

        const parser = new DOMParser();
        const mainDoc = parser.parseFromString(mainHtml, 'text/html');
        const newContent = mainDoc.querySelector('[data-cart-page-content]');
        const currentContent = this.querySelector('[data-cart-page-content]');
        if (!newContent || !currentContent) {
          return false;
        }

        let newUpsell = null;
        if (upsellEl && upsellId) {
          const upsellHtml = data?.sections?.[upsellId];
          if (typeof upsellHtml !== 'string' || !upsellHtml.trim()) {
            return false;
          }
          const upsellDoc = parser.parseFromString(upsellHtml, 'text/html');
          newUpsell = upsellDoc.querySelector('cart-upsell');
          if (!newUpsell) {
            return false;
          }
        }

        const scrollX = window.scrollX;
        const scrollY = window.scrollY;
        const focusDesc = this.captureFocusDescriptor();

        const currentNoteInput = this.querySelector('[data-cart-note-input]');
        const currentNoteDisclosure = this.querySelector('[data-cart-note-disclosure]');
        const hadUnsavedNote = Boolean(
          currentNoteInput && (
            currentNoteInput.value !== this.lastSavedNote ||
            document.activeElement === currentNoteInput
          )
        );
        const preservedNoteValue = currentNoteInput ? currentNoteInput.value : '';
        const preservedNoteOpen = currentNoteDisclosure ? currentNoteDisclosure.open : false;

        const importedContent = document.importNode(newContent, true);
        currentContent.replaceWith(importedContent);

        const nextNoteInput = this.querySelector('[data-cart-note-input]');
        const nextNoteDisclosure = this.querySelector('[data-cart-note-disclosure]');
        if (nextNoteInput) {
          if (typeof data?.note === 'string') {
            this.lastSavedNote = data.note;
          } else {
            this.lastSavedNote = nextNoteInput.value;
          }
          if (hadUnsavedNote) {
            nextNoteInput.value = preservedNoteValue;
          }
          if (nextNoteDisclosure && preservedNoteOpen) {
            nextNoteDisclosure.open = true;
          }
        }

        if (upsellEl && newUpsell) {
          upsellEl.hidden = newUpsell.hidden;
          upsellEl.replaceChildren(
            ...Array.from(newUpsell.childNodes).map((node) => document.importNode(node, true))
          );
          markAnimationsImmediate(upsellEl);
          upsellEl.querySelector('product-carousel')?.refresh?.();
        }

        const parsedCount = Number(importedContent.dataset.cartItemCount);
        const itemCount = typeof data?.item_count === 'number'
          ? data.item_count
          : (Number.isFinite(parsedCount) ? parsedCount : null);

        if (typeof itemCount === 'number') {
          updateHeaderCartBadges(itemCount);
        }

        this.updateStickyAvailability();
        this.restoreFocus(focusDesc, options);
        window.scrollTo(scrollX, scrollY);

        return itemCount;
      }

      async recoverSectionsByGet(options = {}) {
        const ids = this.getSectionIds();
        if (!ids.length) {
          window.location.reload();
          return null;
        }
        try {
          const url = new URL(this.cartUrl, window.location.origin);
          url.searchParams.set('sections', ids.join(','));
          const response = await fetch(url.toString(), {
            headers: { Accept: 'application/json' },
            cache: 'no-store'
          });
          if (!response.ok) throw new Error('Section GET failed');
          const sections = await response.json();
          const itemCount = this.applyBundledSections({ sections }, options);
          if (itemCount === false) throw new Error('Section markup invalid');
          return itemCount;
        } catch (_) {
          window.location.reload();
          return null;
        }
      }

      dispatchCartRefresh(itemCount) {
        document.dispatchEvent(new CustomEvent('cart:refresh', {
          bubbles: true,
          detail: {
            source: 'cart-page',
            skipCartPage: true,
            skipDrawer: true,
            itemCount
          }
        }));
      }

      async applyMutationResponse(data, options = {}) {
        let itemCount = this.applyBundledSections(data, options);
        if (itemCount === false) {
          itemCount = await this.recoverSectionsByGet(options);
        }
        if (itemCount !== null && itemCount !== false) {
          this.dispatchCartRefresh(itemCount);
        }
        return itemCount;
      }

      revertLineInput(lineKey) {
        if (!lineKey) return;
        const input = this.querySelector(`[data-cart-qty-input][data-line-key="${CSS.escape(lineKey)}"]`);
        if (input && input.dataset.currentQty != null) {
          input.value = input.dataset.currentQty;
        }
      }

      setLineUpdating(lineKey, updating) {
        if (!lineKey) return;
        const item = this.querySelector(`[data-cart-item][data-line-key="${CSS.escape(lineKey)}"]`);
        if (item) item.classList.toggle('is-updating', updating);
      }

      async changeLineQuantity(lineKey, quantity, options = {}) {
        return this.enqueueWrite(async () => {
          const itemEl = this.querySelector(`[data-cart-item][data-line-key="${CSS.escape(lineKey)}"]`);
          const inputEl = itemEl?.querySelector('[data-cart-qty-input]');
          if (!itemEl || !inputEl) return null;

          const currentQty = Number(inputEl.dataset.currentQty);
          if (!options.force && quantity === currentQty) {
            return null;
          }

          this.clearError();
          this.setLineUpdating(lineKey, true);
          try {
            const data = await this.postJson(this.cartChangeUrl, {
              id: lineKey,
              quantity,
              sections: this.getSectionIds(),
              sections_url: this.cartUrl
            });
            await this.applyMutationResponse(data, options);
            this.announce(this.strings.updated);
            return data;
          } catch (error) {
            this.revertLineInput(lineKey);
            this.showError(error.message || this.strings.updateError);
            throw error;
          } finally {
            this.setLineUpdating(lineKey, false);
          }
        });
      }

      resolveVariantSelection(meta, optionIndex, optionValue) {
        const variants = Array.isArray(meta?.variants) ? meta.variants : [];
        const selected = Array.isArray(meta?.selectedOptions) ? [...meta.selectedOptions] : [];
        if (!variants.length || optionIndex < 0) return null;

        selected[optionIndex] = optionValue;
        const exact = variants.find(
          (v) => Array.isArray(v.options) && v.options.length === selected.length && v.options.every((opt, idx) => opt === selected[idx])
        );
        return exact?.available ? exact : null;
      }

      sameLineProperties(left, right) {
        const entries = (properties) => Object.entries(properties || {})
          .filter(([, value]) => value != null && value !== '')
          .sort(([a], [b]) => a.localeCompare(b));
        return JSON.stringify(entries(left)) === JSON.stringify(entries(right));
      }

      findMatchingVariantLine(sourceItem, variantId, meta) {
        return Array.from(this.querySelectorAll('[data-cart-item]')).find((item) => {
          if (item === sourceItem || Number(item.dataset.variantId) !== Number(variantId)) return false;
          const script = item.querySelector('[data-cart-line-variants]');
          if (!script) return false;
          try {
            const other = JSON.parse(script.textContent);
            return String(other.sellingPlanId || '') === String(meta.sellingPlanId || '')
              && this.sameLineProperties(other.properties, meta.properties);
          } catch (_) {
            return false;
          }
        });
      }

      async swapLineVariant(lineKey, optionIndex, optionValue) {
        return this.enqueueWrite(async () => {
          const itemEl = this.querySelector(`[data-cart-item][data-line-key="${CSS.escape(lineKey)}"]`);
          const metaEl = itemEl?.querySelector('[data-cart-line-variants]');
          const inputEl = itemEl?.querySelector('[data-cart-qty-input]');
          if (!itemEl || !metaEl || !inputEl) return null;

          let meta = null;
          try {
            meta = JSON.parse(metaEl.textContent);
          } catch (_) {
            return null;
          }

          const targetVariant = this.resolveVariantSelection(meta, Number(optionIndex), optionValue);
          if (!targetVariant) {
            this.showError(this.strings.updateError);
            return null;
          }
          if (targetVariant.id === Number(meta.currentVariantId)) {
            return null;
          }

          const timerId = this.qtyTimers.get(lineKey);
          let qty = Number(inputEl.dataset.currentQty || inputEl.value || 1);
          if (timerId) {
            clearTimeout(timerId);
            this.qtyTimers.delete(lineKey);
            if (this.pendingQtyTargets.has(lineKey)) {
              qty = Number(this.pendingQtyTargets.get(lineKey));
              this.pendingQtyTargets.delete(lineKey);
            }
          }

          this.clearError();
          this.setLineUpdating(lineKey, true);
          try {
            if (qty <= 0) {
              const removeData = await this.postJson(this.cartChangeUrl, {
                id: lineKey,
                quantity: 0,
                sections: this.getSectionIds(),
                sections_url: this.cartUrl
              });
              await this.applyMutationResponse(removeData);
              this.announce(this.strings.updated);
              return removeData;
            }

            const itemPayload = {
              id: Number(targetVariant.id),
              quantity: Math.max(1, qty)
            };
            if (meta.properties && typeof meta.properties === 'object' && Object.keys(meta.properties).length) {
              itemPayload.properties = meta.properties;
            }
            if (meta.sellingPlanId) {
              itemPayload.selling_plan = Number(meta.sellingPlanId);
            }

            // Reuse an existing matching line; adding the variant can otherwise leave two identical rows.
            const matchingLine = this.findMatchingVariantLine(itemEl, targetVariant.id, meta);
            let sourceKey = lineKey;
            if (matchingLine) {
              const matchingKey = matchingLine.dataset.lineKey;
              const matchingTimer = this.qtyTimers.get(matchingKey);
              const pendingMatchingQty = this.pendingQtyTargets.get(matchingKey);
              const matchingQty = pendingMatchingQty ?? Number(matchingLine.querySelector('[data-cart-qty-input]')?.dataset.currentQty || 0);
              const updated = await this.postJson(this.cartChangeUrl, {
                id: matchingKey,
                quantity: matchingQty + itemPayload.quantity
              });
              if (matchingTimer) clearTimeout(matchingTimer);
              this.qtyTimers.delete(matchingKey);
              this.pendingQtyTargets.delete(matchingKey);
              const sourceCandidates = updated.items?.filter((item) => Number(item.variant_id) === Number(meta.currentVariantId)
                && String(item.selling_plan_allocation?.selling_plan?.id || '') === String(meta.sellingPlanId || '')
                && this.sameLineProperties(item.properties, meta.properties)) || [];
              const source = sourceCandidates.find((item) => item.key === lineKey)
                || (sourceCandidates.length === 1 ? sourceCandidates[0] : null);
              if (!source) throw new Error(this.strings.updateError);
              sourceKey = source.key;
            } else {
              // Add replacement variant first so stock validation cannot remove the original item.
              await this.postJson(this.cartAddUrl, { items: [itemPayload] });
            }

            const data = await this.postJson(this.cartChangeUrl, {
              id: sourceKey,
              quantity: 0,
              sections: this.getSectionIds(),
              sections_url: this.cartUrl
            });

            await this.applyMutationResponse(data, {
              focusVariantId: targetVariant.id,
              focusOptionIndex: optionIndex,
              focusOptionValue: optionValue
            });
            this.announce(this.strings.updated);
            return data;
          } catch (error) {
            await this.recoverSectionsByGet().catch(() => {});
            this.showError(error.message || this.strings.updateError);
            throw error;
          } finally {
            this.setLineUpdating(lineKey, false);
          }
        });
      }

      async saveNote(noteValue, { silent = false } = {}) {
        return this.enqueueWrite(async () => {
          if (noteValue === this.lastSavedNote) return null;
          this.clearError();
          try {
            const data = await this.postJson(this.cartUpdateUrl, {
              note: noteValue,
              sections: this.getSectionIds(),
              sections_url: this.cartUrl
            });
            this.lastSavedNote = typeof data?.note === 'string' ? data.note : noteValue;
            await this.applyMutationResponse(data);
            if (!silent && this.strings.noteSaved) {
              this.announce(this.strings.noteSaved);
            }
            return data;
          } catch (error) {
            this.showError(error.message || this.strings.updateError);
            throw error;
          }
        });
      }

      appliedDiscountCodes() {
        return Array.from(this.querySelectorAll('[data-cart-discount-code]'))
          .map((item) => item.dataset.cartDiscountCode)
          .filter(Boolean);
      }

      showDiscountError(message) {
        const error = this.querySelector('[data-cart-discount-error]');
        if (error) {
          error.textContent = message;
          error.hidden = false;
        }
        this.announce(message);
      }

      async updateDiscountCodes({ addedCode, removedCode } = {}) {
        if (this.discountPending) return null;
        this.discountPending = true;
        try {
          await this.flushAllPendingWrites();
          return await this.enqueueWrite(async () => {
            this.clearError();
            const discountError = this.querySelector('[data-cart-discount-error]');
            if (discountError) discountError.hidden = true;
            const discountStatus = this.querySelector('[data-cart-discount-status]');
            if (discountStatus) discountStatus.hidden = true;
            const applyButton = this.querySelector('[data-cart-discount-apply]');
            if (applyButton) applyButton.setAttribute('aria-busy', 'true');
            try {
              const codes = this.appliedDiscountCodes();
              if (addedCode && !codes.some((code) => code.toLowerCase() === addedCode.toLowerCase())) codes.push(addedCode);
              if (removedCode) {
                for (let index = codes.length - 1; index >= 0; index -= 1) {
                  if (codes[index].toLowerCase() === removedCode.toLowerCase()) codes.splice(index, 1);
                }
              }
              const data = await this.postJson(this.cartUpdateUrl, {
                discount: codes.join(','),
                sections: this.getSectionIds(),
                sections_url: this.cartUrl
              });
              await this.applyMutationResponse(data);
              if (addedCode) {
                const applied = this.appliedDiscountCodes().some((code) => code.toLowerCase() === addedCode.toLowerCase());
                if (!applied) {
                  const input = this.querySelector('[data-cart-discount-input]');
                  if (input) input.value = addedCode;
                  const status = this.querySelector('[data-cart-discount-status]');
                  if (status) {
                    status.textContent = this.strings.discountUnconfirmed;
                    status.hidden = false;
                  }
                  this.announce(this.strings.discountUnconfirmed);
                  return data;
                }
                this.announce(this.strings.discountApplied?.replace('__CODE__', addedCode));
              } else if (removedCode) {
                this.announce(this.strings.discountRemoved?.replace('__CODE__', removedCode));
              }
              return data;
            } catch (error) {
              this.showDiscountError(error.message || this.strings.updateError);
              throw error;
            } finally {
              if (applyButton?.isConnected) applyButton.removeAttribute('aria-busy');
            }
          });
        } finally {
          this.discountPending = false;
        }
      }

      applyDiscountCode() {
        const input = this.querySelector('[data-cart-discount-input]');
        const code = input?.value.trim() || '';
        if (!code) {
          this.showDiscountError(this.strings.discountEmpty);
          input?.focus();
          return Promise.resolve(null);
        }
        if (code.includes(',')) {
          this.showDiscountError(this.strings.discountInvalid);
          input?.focus();
          return Promise.resolve(null);
        }
        return this.updateDiscountCodes({ addedCode: code });
      }

      async addItems(items, options = {}) {
        const normalizedItems = (Array.isArray(items) ? items : [items])
          .filter(Boolean)
          .map((item) => ({
            ...item,
            id: Number(item.id),
            quantity: Math.max(1, Number(item.quantity || 1))
          }));
        if (!normalizedItems.length) return null;

        return this.enqueueWrite(async () => {
          this.clearError();
          try {
            const data = await this.postJson(this.cartAddUrl, {
              items: normalizedItems,
              sections: this.getSectionIds(),
              sections_url: this.cartUrl
            });
            options.beforeUpdate?.();

            const addedVariantIds = normalizedItems.map((item) => item.id);
            await this.applyMutationResponse(data, {
              ...options,
              addedVariantIds
            });

            const firstTitle = data?.items?.[0]?.product_title || data?.product_title || data?.title || options.title || '';
            const message = firstTitle && this.strings.upsellAdded
              ? this.strings.upsellAdded.replace('__TITLE__', firstTitle)
              : (this.strings.updated || '');
            this.announce(message);
            return data;
          } catch (error) {
            if (options.showError) {
              this.showError(error.message || this.strings.updateError);
            }
            throw error;
          }
        });
      }

      async refresh(options = {}) {
        return this.recoverSectionsByGet(options);
      }

      scheduleLineQuantity(lineKey, quantity) {
        const existingTimer = this.qtyTimers.get(lineKey);
        if (existingTimer) clearTimeout(existingTimer);

        this.pendingQtyTargets.set(lineKey, quantity);
        const timerId = setTimeout(() => {
          this.qtyTimers.delete(lineKey);
          const targetQty = this.pendingQtyTargets.get(lineKey);
          this.pendingQtyTargets.delete(lineKey);
          if (typeof targetQty === 'number') {
            this.changeLineQuantity(lineKey, targetQty).catch(() => {});
          }
        }, DEBOUNCE_MS);
        this.qtyTimers.set(lineKey, timerId);
      }

      flushPendingQuantity(lineKey) {
        const timerId = this.qtyTimers.get(lineKey);
        if (!timerId) return null;
        clearTimeout(timerId);
        this.qtyTimers.delete(lineKey);
        const targetQty = this.pendingQtyTargets.get(lineKey);
        this.pendingQtyTargets.delete(lineKey);
        if (typeof targetQty === 'number') {
          return this.changeLineQuantity(lineKey, targetQty);
        }
        return null;
      }

      async flushAllPendingWrites() {
        const flushes = [];
        for (const key of Array.from(this.pendingQtyTargets.keys())) {
          const promise = this.flushPendingQuantity(key);
          if (promise) flushes.push(promise);
        }

        if (this.noteTimer) {
          clearTimeout(this.noteTimer);
          this.noteTimer = null;
        }
        const noteInput = this.querySelector('[data-cart-note-input]');
        if (noteInput && noteInput.value !== this.lastSavedNote) {
          flushes.push(this.saveNote(noteInput.value, { silent: true }));
        }

        await this.writeQueue;
        if (flushes.length) {
          await Promise.all(flushes);
        }
      }

      handleClick(event) {
        const removeDiscount = event.target.closest('[data-cart-discount-remove]');
        if (removeDiscount) {
          event.preventDefault();
          const code = removeDiscount.dataset.code;
          this.updateDiscountCodes({ removedCode: code }).catch(() => {});
          return;
        }

        const qtyBtn = event.target.closest('[data-cart-qty-btn]');
        if (qtyBtn) {
          event.preventDefault();
          const lineKey = qtyBtn.dataset.lineKey;
          const delta = Number(qtyBtn.dataset.delta || 0);
          const input = this.querySelector(`[data-cart-qty-input][data-line-key="${CSS.escape(lineKey)}"]`);
          if (!lineKey || !input) return;

          const parsed = parseInt(input.value, 10);
          const base = Number.isFinite(parsed) && parsed >= 0 ? parsed : Number(input.dataset.currentQty || 1);
          const next = Math.max(0, base + delta);
          input.value = String(next);
          this.scheduleLineQuantity(lineKey, next);
          return;
        }

        const removeLink = event.target.closest('[data-cart-remove]');
        if (removeLink) {
          event.preventDefault();
          const lineKey = removeLink.dataset.lineKey;
          if (!lineKey) return;
          const timerId = this.qtyTimers.get(lineKey);
          if (timerId) {
            clearTimeout(timerId);
            this.qtyTimers.delete(lineKey);
            this.pendingQtyTargets.delete(lineKey);
          }
          this.changeLineQuantity(lineKey, 0, { force: true }).catch(() => {});
          return;
        }

        const variantOptionBtn = event.target.closest('[data-cart-variant-option]');
        if (variantOptionBtn) {
          event.preventDefault();
          if (variantOptionBtn.disabled || variantOptionBtn.getAttribute('aria-disabled') === 'true') return;
          const lineKey = variantOptionBtn.dataset.lineKey;
          const optionIndex = variantOptionBtn.dataset.optionIndex;
          const optionValue = variantOptionBtn.dataset.optionValue;
          if (!lineKey || optionIndex == null || optionValue == null) return;
          this.swapLineVariant(lineKey, Number(optionIndex), optionValue).catch(() => {});
        }
      }

      parseQuantityInput(input) {
        const raw = input.value.trim();
        if (raw === '') return { valid: false, empty: true, value: null };
        if (!/^\d+$/.test(raw)) return { valid: false, empty: false, value: null };
        const value = Number(raw);
        if (!Number.isSafeInteger(value) || value < 0) return { valid: false, empty: false, value: null };
        return { valid: true, empty: false, value };
      }

      handleInput(event) {
        if (event.target.matches('[data-cart-discount-input]')) {
          const error = this.querySelector('[data-cart-discount-error]');
          if (error) error.hidden = true;
          const status = this.querySelector('[data-cart-discount-status]');
          if (status) status.hidden = true;
          return;
        }

        const qtyInput = event.target.closest('[data-cart-qty-input]');
        if (qtyInput) {
          const parsed = this.parseQuantityInput(qtyInput);
          if (parsed.empty) return;
          if (!parsed.valid) {
            const timerId = this.qtyTimers.get(qtyInput.dataset.lineKey);
            if (timerId) {
              clearTimeout(timerId);
              this.qtyTimers.delete(qtyInput.dataset.lineKey);
              this.pendingQtyTargets.delete(qtyInput.dataset.lineKey);
            }
            this.showError(this.strings.quantityError);
            return;
          }
          this.clearError();
          this.scheduleLineQuantity(qtyInput.dataset.lineKey, parsed.value);
          return;
        }

        const noteInput = event.target.closest('[data-cart-note-input]');
        if (noteInput) {
          if (this.noteTimer) clearTimeout(this.noteTimer);
            this.noteTimer = setTimeout(() => {
            this.noteTimer = null;
            const liveNoteInput = this.querySelector('[data-cart-note-input]');
            if (liveNoteInput) {
              this.saveNote(liveNoteInput.value).catch(() => {});
            }
          }, NOTE_DEBOUNCE_MS);
        }
      }

      handleChange(event) {
        const qtyInput = event.target.closest('[data-cart-qty-input]');
        if (qtyInput) {
          const lineKey = qtyInput.dataset.lineKey;
          const parsed = this.parseQuantityInput(qtyInput);
          if (!parsed.valid) {
            const timerId = this.qtyTimers.get(lineKey);
            if (timerId) {
              clearTimeout(timerId);
              this.qtyTimers.delete(lineKey);
              this.pendingQtyTargets.delete(lineKey);
            }
            qtyInput.value = qtyInput.dataset.currentQty || '1';
            this.showError(this.strings.quantityError);
            return;
          }
          this.scheduleLineQuantity(lineKey, parsed.value);
          return;
        }

        const noteInput = event.target.closest('[data-cart-note-input]');
        if (noteInput) {
          if (this.noteTimer) {
            clearTimeout(this.noteTimer);
            this.noteTimer = null;
          }
          this.saveNote(noteInput.value).catch(() => {});
        }
      }

      handleFocusOut(event) {
        const qtyInput = event.target.closest('[data-cart-qty-input]');
        if (qtyInput) {
          const parsed = this.parseQuantityInput(qtyInput);
          if (!parsed.valid) {
            qtyInput.value = qtyInput.dataset.currentQty || '1';
            if (!parsed.empty) {
              this.showError(this.strings.quantityError);
            }
          }
          return;
        }

        const noteInput = event.target.closest('[data-cart-note-input]');
        if (noteInput) {
          if (this.noteTimer) {
            clearTimeout(this.noteTimer);
            this.noteTimer = null;
          }
          if (noteInput.value !== this.lastSavedNote) {
            this.saveNote(noteInput.value).catch(() => {});
          }
        }
      }

      handleKeydown(event) {
        if (event.key !== 'Enter') return;
        const qtyInput = event.target.closest('[data-cart-qty-input]');
        if (!qtyInput) return;

        event.preventDefault();
        const lineKey = qtyInput.dataset.lineKey;
        const parsed = this.parseQuantityInput(qtyInput);
        if (!parsed.valid) {
          qtyInput.value = qtyInput.dataset.currentQty || '1';
          this.showError(this.strings.quantityError);
          return;
        }
        const timerId = this.qtyTimers.get(lineKey);
        if (timerId) {
          clearTimeout(timerId);
          this.qtyTimers.delete(lineKey);
          this.pendingQtyTargets.delete(lineKey);
        }
        this.changeLineQuantity(lineKey, parsed.value).catch(() => {});
      }

      async handleSubmit(event) {
        if (event.target.matches('[data-cart-discount-form]')) {
          event.preventDefault();
          this.applyDiscountCode().catch(() => {});
          return;
        }

        const form = event.target.closest('[data-cart-form]');
        if (!form) return;

        if (this.allowCheckoutSubmit) {
          this.allowCheckoutSubmit = false;
          return;
        }

        const submitter = event.submitter;
        const isCheckout = Boolean(submitter && submitter.name === 'checkout');
        if (!isCheckout) {
          event.preventDefault();
          await this.flushAllPendingWrites().catch(() => {});
          return;
        }

        const noteInput = this.querySelector('[data-cart-note-input]');
        const hasPendingNote = Boolean(noteInput && noteInput.value !== this.lastSavedNote);
        const hasPendingWork = this.pendingWrites > 0 || this.qtyTimers.size > 0 || Boolean(this.noteTimer) || hasPendingNote;

        if (!hasPendingWork) {
          return;
        }

        event.preventDefault();
        const checkoutBtn = this.querySelector('[data-cart-checkout]');
        if (checkoutBtn) {
          checkoutBtn.disabled = true;
          checkoutBtn.setAttribute('aria-busy', 'true');
        }
        if (this.strings.checkoutPending) {
          this.announce(this.strings.checkoutPending);
        }

        try {
          await this.flushAllPendingWrites();
          const errorNode = this.querySelector('[data-cart-error]');
          if (errorNode && !errorNode.hidden) {
            throw new Error(errorNode.textContent || this.strings.updateError);
          }
          const activeForm = this.querySelector('[data-cart-form]');
          const activeCheckoutBtn = this.querySelector('[data-cart-checkout]');
          if (!activeForm || !activeCheckoutBtn) {
            return;
          }
          this.allowCheckoutSubmit = true;
          if (typeof activeForm.requestSubmit === 'function') {
            activeForm.requestSubmit(activeCheckoutBtn);
          } else {
            const hiddenCheckout = document.createElement('input');
            hiddenCheckout.type = 'hidden';
            hiddenCheckout.name = 'checkout';
            hiddenCheckout.value = '1';
            activeForm.appendChild(hiddenCheckout);
            activeForm.submit();
          }
        } catch (_) {
          const currentBtn = this.querySelector('[data-cart-checkout]');
          if (currentBtn) {
            currentBtn.disabled = false;
            currentBtn.removeAttribute('aria-busy');
          }
        }
      }
    }

    customElements.define('cart-page', CartPage);
  }

  window.CartPage = {
    addItems: (items, options) => getActiveCartPage()?.addItems(items, options) ?? Promise.resolve(null),
    refresh: (options) => getActiveCartPage()?.refresh(options) ?? Promise.resolve(null)
  };
})();
