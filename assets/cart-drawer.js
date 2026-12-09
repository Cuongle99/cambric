/**
 * Cart Drawer Controller
 * Includes remove icon SVG from Lucide (ISC License) / Feather (MIT License, Copyright (c) 2013-2023 Cole Bemis).
 * See assets/THIRD-PARTY-LICENSES.txt for full license texts.
 */
(() => {
  const shell = document.getElementById('cartDrawerShell');
  const configNode = document.getElementById('cartDrawerConfig');
  if (!shell || !configNode) return;
  const config = JSON.parse(configNode.textContent);
  const strings = config.strings;
  const dialog = document.getElementById('cartDrawer');
  const itemsNode = document.getElementById('cartDrawerItems');
  const summaryNode = document.getElementById('cartDrawerSummary');
  const footer = document.getElementById('cartDrawerFooter');
  const errorNode = document.getElementById('cartDrawerError');
  const statusNode = document.getElementById('cartDrawerStatus');
  const noteNode = document.getElementById('cartDrawerNote');
  const hiddenNote = document.getElementById('cartDrawerHiddenNote');
  const upsellNode = document.getElementById('cartDrawerUpsell');
  const cartTrigger = () => document.getElementById('cartTrigger');
  const cartEndpoint = (suffix) => `${config.root.replace(/\/$/, '')}/cart/${suffix}.js`;
  let lastTrigger = cartTrigger();
  let lastSavedNote = '';
  let busy = false;
  let requestNumber = 0;
  let openRequestNumber = 0;
  let openingPromise = null;
  let preloadPromise = null;
  let cartReady = false;
  let closeTimer;
  let currentCurrency = config.shopCurrency;
  let placeholderSerial = 0;
  const uniquePlaceholderHtml = (html) => {
    if (!html) return '';
    const prefix = `apparel-cart-${++placeholderSerial}-`;
    return html.replaceAll('id="', `id="${prefix}`)
      .replaceAll('url(#', `url(#${prefix}`)
      .replaceAll('href="#', `href="#${prefix}`);
  };

  const escapeHtml = (value) => {
    const node = document.createElement('span');
    node.textContent = value == null ? '' : String(value);
    return node.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  const money = (cents) => {
    try {
      return new Intl.NumberFormat(document.documentElement.lang || 'en', {
        style: 'currency', currency: currentCurrency,
      }).format(Number(cents || 0) / 100);
    } catch (_) {
      return `${(Number(cents || 0) / 100).toFixed(2)} ${currentCurrency}`;
    }
  };
  const template = (value, vars) => Object.entries(vars).reduce(
    (text, [key, replacement]) => text.replaceAll(`__${key.toUpperCase()}__`, String(replacement)), value
  );
  const showError = (message) => {
    errorNode.textContent = message || strings.error;
    errorNode.hidden = false;
    statusNode.textContent = errorNode.textContent;
  };
  const clearError = () => { errorNode.hidden = true; errorNode.textContent = ''; };
  const post = async (endpoint, body) => {
    const response = await fetch(cartEndpoint(endpoint), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.description || data.message || strings.error);
    return data;
  };
  const discountPills = (discounts) => discounts.map((discount) =>
    `<span class="cart-drawer__pill">${escapeHtml(discount.title)}</span>`).join('');

  const clearLook = () => {
    upsellNode.hidden = true;
    upsellNode.replaceChildren();
  };

  const setupLookDrag = (track) => {
    if (!track || track._lookDragBound) return;
    track._lookDragBound = true;
    let isDragging = false;
    let suppressClick = false;
    let startX = 0;
    let dragX = 0;
    let startScrollLeft = 0;
    let activePointerId = null;

    const startDrag = (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      if (event.target.closest('button, input, select, textarea, product-card-quick-add, .product-carousel-card__quick-add, .cart-drawer__look-action')) return;
      const cards = track.querySelectorAll('.cart-drawer__look-card');
      if (cards.length <= 1) return;

      isDragging = true;
      suppressClick = false;
      startX = event.clientX;
      dragX = event.clientX;
      startScrollLeft = track.scrollLeft;
      activePointerId = event.pointerId;
    };

    const drag = (event) => {
      if (!isDragging || event.pointerId !== activePointerId) return;
      const diffFromStart = event.clientX - startX;
      if (!suppressClick && Math.abs(diffFromStart) < 5) return;

      if (!suppressClick) {
        suppressClick = true;
        track.classList.add('is-dragging');
        try {
          track.setPointerCapture(event.pointerId);
        } catch (_) {}
      }

      const isRtl = document.documentElement.dir === 'rtl' || getComputedStyle(track).direction === 'rtl';
      const deltaX = event.clientX - dragX;
      track.scrollLeft -= isRtl ? -deltaX : deltaX;
      dragX = event.clientX;
      event.preventDefault();
    };

    const endDrag = (event) => {
      if (!isDragging) return;
      if (event && activePointerId !== null && event.pointerId !== activePointerId) return;

      isDragging = false;
      track.classList.remove('is-dragging');

      if (event && activePointerId !== null) {
        try {
          if (track.hasPointerCapture(activePointerId)) {
            track.releasePointerCapture(activePointerId);
          }
        } catch (_) {}
      }
      activePointerId = null;

      if (suppressClick) {
        const cardWidth = track.firstElementChild?.offsetWidth || track.clientWidth || 1;
        const totalCards = track.querySelectorAll('.cart-drawer__look-card').length;
        const totalDelta = (event?.clientX ?? dragX) - startX;
        const isRtl = document.documentElement.dir === 'rtl' || getComputedStyle(track).direction === 'rtl';
        const effectiveDelta = isRtl ? -totalDelta : totalDelta;
        const startIndex = Math.max(0, Math.round(startScrollLeft / cardWidth));

        let targetIndex = startIndex;
        if (effectiveDelta < -40) {
          targetIndex = startIndex + 1;
        } else if (effectiveDelta > 40) {
          targetIndex = startIndex - 1;
        }

        targetIndex = Math.max(0, Math.min(totalCards - 1, targetIndex));
        const target = targetIndex * cardWidth;
        track.scrollTo({
          left: target,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        });

        setTimeout(() => { suppressClick = false; }, 50);
      }
      updateLookControls();
    };

    track.addEventListener('pointerdown', startDrag);
    track.addEventListener('pointermove', drag);
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', () => endDrag());
    track.addEventListener('dragstart', (event) => {
      if (window.matchMedia('(pointer: fine)').matches) event.preventDefault();
    });
    track.addEventListener('click', (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    }, { capture: true });
  };

  const bindLookTrack = (track) => {
    if (!track) return;
    track.addEventListener('scroll', updateLookControls, { passive: true });
    setupLookDrag(track);
  };

  const updateLookControls = () => {
    const track = upsellNode.querySelector('[data-look-track]');
    const controls = upsellNode.querySelector('[data-look-controls]');
    if (!track || !controls) return;
    controls.hidden = track.scrollWidth <= track.clientWidth + 2;
    controls.querySelector('[data-look-prev]').disabled = track.scrollLeft <= 2;
    controls.querySelector('[data-look-next]').disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  bindLookTrack(upsellNode.querySelector('[data-look-track]'));

  async function refreshLook(sequence, cart) {
    const productIds = (cart.items || []).map((item) => String(item.product_id)).join(',');
    if (!config.lookEnabled || !cart.item_count) {
      clearLook();
      upsellNode.dataset.cartProductIds = productIds;
      return;
    }
    if (upsellNode.dataset.cartProductIds === productIds) return;
    try {
      const response = await fetch(config.cartUrl, { headers: { Accept: 'text/html' }, cache: 'no-store' });
      if (!response.ok) throw new Error('Cart recommendations could not be loaded');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (sequence !== requestNumber) return;
      const updated = doc.getElementById('cartDrawerUpsell');
      if (!updated) throw new Error('Cart recommendations were not found');
      const look = updated.querySelector('.cart-drawer__look');
      upsellNode.replaceChildren(...(look ? [look.cloneNode(true)] : []));
      upsellNode.hidden = !look;
      upsellNode.dataset.cartProductIds = productIds;
      const track = upsellNode.querySelector('[data-look-track]');
      bindLookTrack(track);
      requestAnimationFrame(updateLookControls);
    } catch (_) {
      if (sequence === requestNumber) clearLook();
    }
  }

  function render(cart) {
    currentCurrency = cart.currency || config.shopCurrency;
    document.getElementById('cartDrawerCount').textContent = `(${cart.item_count || 0})`;
    document.querySelectorAll('#cartCountBadge, [data-cart-count]').forEach((badge) => {
      badge.textContent = String(cart.item_count || 0);
      if (badge.id === 'cartCountBadge') badge.hidden = !cart.item_count;
    });
    const shippingNode = document.getElementById('cartDrawerShipping');
    const threshold = Number(config.threshold) * 100;
    const canShowShipping = config.freeShipping && cart.item_count > 0 && cart.requires_shipping && threshold > 0 && currentCurrency === config.shopCurrency;
    shippingNode.hidden = !canShowShipping;
    if (canShowShipping) {
      const remaining = Math.max(0, threshold - cart.total_price);
      document.getElementById('cartDrawerShippingText').textContent = remaining
        ? template(strings.remaining, { amount: money(remaining) }) : strings.unlocked;
      const progress = Math.min(100, Math.round(cart.total_price / threshold * 100));
      document.getElementById('cartDrawerProgress').style.width = `${progress}%`;
      shippingNode.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', String(progress));
    }
    const announcement = document.getElementById('cartDrawerAnnouncement');
    const automatic = (cart.cart_level_discount_applications || []).find((entry) => entry.type === 'automatic');
    announcement.textContent = automatic?.title || config.announcement || '';
    announcement.hidden = !announcement.textContent;
    if (!cart.items?.length) {
      itemsNode.innerHTML = `<div class="cart-drawer__empty"><p>${escapeHtml(strings.empty)}</p><a href="${escapeHtml(config.root)}" data-cart-continue>${escapeHtml(strings.continue)}</a></div>`;
      summaryNode.hidden = true;
      footer.hidden = true;
    } else {
      itemsNode.innerHTML = cart.items.map((item) => {
        const options = (item.options_with_values || []).filter((option) => option.value !== 'Default Title')
          .map((option) => `${escapeHtml(option.name)}: ${escapeHtml(option.value)}`).join(' · ');
        const properties = Object.entries(item.properties || {}).filter(([name, value]) =>
          !name.startsWith('_') && value != null && String(value).trim() !== '')
          .map(([name, value]) => `<p>${escapeHtml(name)}: ${escapeHtml(value)}</p>`).join('');
        const plan = item.selling_plan_allocation?.selling_plan?.name;
        const lineDiscounts = item.line_level_discount_allocations || [];
        const discounts = lineDiscounts.map((entry) => entry.discount_application).filter(Boolean);
        if (!discounts.length) discounts.push(...(item.discounts || []));
        const original = Number(item.original_line_price || 0);
        const final = Number(item.final_line_price || 0);
        const unitPrice = item.unit_price_measurement && item.unit_price != null
          ? `<p>${escapeHtml(strings.unitPrice)}: ${escapeHtml(money(item.unit_price))} / ${escapeHtml(item.unit_price_measurement.reference_value)} ${escapeHtml(item.unit_price_measurement.reference_unit)}</p>` : '';
        const key = escapeHtml(item.key);
        const title = escapeHtml(item.product_title || item.title);
        return `<article class="cart-drawer__item">
          ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${title}" width="80" height="80" loading="lazy">` : `<span class="cart-drawer__item-placeholder" aria-hidden="true">${uniquePlaceholderHtml(config.placeholderHtml)}</span>`}
          <div class="cart-drawer__item-info">
            <h3><a href="${escapeHtml(item.url)}">${title}</a></h3>
            ${options ? `<p class="cart-drawer__item-options">${options}</p>` : ''}${plan ? `<p class="cart-drawer__item-plan">${escapeHtml(plan)}</p>` : ''}${properties}
            ${unitPrice}
            ${discountPills(discounts)}
            <div class="cart-drawer__item-bottom">
              <div class="cart-drawer__stepper">
                <button type="button" data-cart-change="${key}" data-quantity="${item.quantity - 1}" data-action="decrease" aria-label="${escapeHtml(template(strings.decrease, { title: item.product_title || item.title }))}">−</button>
                <output aria-label="${escapeHtml(strings.quantity)}">${item.quantity}</output>
                <button type="button" data-cart-change="${key}" data-quantity="${item.quantity + 1}" data-action="increase" aria-label="${escapeHtml(template(strings.increase, { title: item.product_title || item.title }))}">+</button>
              </div>
              <div class="cart-drawer__item-price">
                ${original > final ? `<s>${escapeHtml(money(original))}</s>` : ''}
                <strong>${escapeHtml(money(final))}</strong>
              </div>
            </div>
          </div>
          <button class="cart-drawer__remove" type="button" data-cart-change="${key}" data-quantity="0" data-action="remove" aria-label="${escapeHtml(strings.remove)} ${title}"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
        </article>`;
      }).join('');
      const totalDiscount = Number(cart.total_discount || 0);
      const cartDiscounts = cart.cart_level_discount_applications || [];
      summaryNode.hidden = false;
      summaryNode.innerHTML = `<h3>${escapeHtml(strings.summary)}</h3>
        <div class="cart-drawer__row cart-drawer__row--subtotal"><span>${escapeHtml(strings.subtotal)}</span><strong class="cart-drawer__subtotal-price">${escapeHtml(money(cart.original_total_price))}</strong></div>
        ${totalDiscount ? `<div class="cart-drawer__row cart-drawer__row--discount"><span>${escapeHtml(strings.discount)}</span><span class="cart-drawer__discount-price">−${escapeHtml(money(totalDiscount))}</span></div>` : ''}
        ${discountPills(cartDiscounts)}
        ${cart.requires_shipping ? `<div class="cart-drawer__row"><span>${escapeHtml(strings.shipping)}</span><span>${escapeHtml(strings.shippingCalculated)}</span></div>` : ''}
        <p>${escapeHtml(config.taxesIncluded ? strings.taxesIncluded : strings.calculated)}</p>`;
      footer.hidden = false;
      const percentage = cart.original_total_price > cart.total_price
        ? Math.round((cart.original_total_price - cart.total_price) / cart.original_total_price * 100) : 0;
      document.getElementById('cartDrawerFooterTotal').innerHTML = `<span>${escapeHtml(strings.subtotal)}</span><span>${percentage ? `<span class="cart-drawer__pill">${escapeHtml(template(strings.saving, { percent: percentage }))}</span> <s>${escapeHtml(money(cart.original_total_price))}</s> ` : ''}<strong>${escapeHtml(money(cart.total_price))}</strong></span>`;
    }
    if (noteNode && document.activeElement !== noteNode) {
      noteNode.value = cart.note || '';
      lastSavedNote = cart.note || '';
      if (hiddenNote) hiddenNote.value = cart.note || '';
    }
    if (noteNode) noteNode.closest('details').hidden = !cart.item_count;
  }

  async function refresh(waitForLook = false) {
    const sequence = ++requestNumber;
    try {
      const response = await fetch(`${config.root.replace(/\/$/, '')}/cart.js`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error(strings.error);
      const cart = await response.json();
      if (sequence !== requestNumber) return null;
      render(cart);
      cartReady = true;
      const lookUpdate = refreshLook(sequence, cart);
      if (waitForLook) await lookUpdate;
      return cart;
    } catch (error) {
      if (sequence === requestNumber) showError(error.message);
      return null;
    }
  }

  async function openAfterAdd(source, added, beforeOpen) {
    openRequestNumber++;
    openingPromise = null;
    const addedItems = Array.isArray(added?.items) ? added.items : [added];
    let cart = await refresh(true);
    const containsAddedItems = () => cart?.items?.length && addedItems.every((addedItem) =>
      cart.items.some((item) => String(item.variant_id) === String(addedItem?.variant_id || addedItem?.id)
        && Number(item.quantity) >= Number(addedItem?.quantity || 1)));
    if (!containsAddedItems()) {
      cart = await refresh(true);
      if (!containsAddedItems()) throw new Error(strings.error);
    }
    beforeOpen?.();
    open(source?.closest?.('#cartDrawer') ? cartTrigger() : source, false);
  }

  function reveal(source) {
    clearTimeout(closeTimer);
    clearError();
    if (source?.focus) lastTrigger = source;
    document.dispatchEvent(new CustomEvent('cart:opening'));
    shell.hidden = false;
    shell.inert = false;
    dialog.setAttribute('aria-hidden', 'false');
    cartTrigger()?.setAttribute('aria-expanded', 'true');
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.documentElement.classList.add('cart-drawer-open');
    document.body.classList.add('cart-drawer-open');
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    void dialog.offsetWidth;
    requestAnimationFrame(() => {
      shell.classList.add('is-open');
      bindLookTrack(upsellNode.querySelector('[data-look-track]'));
      updateLookControls();
    });
    dialog.querySelector('[data-cart-close]')?.focus({ preventScroll: true });
  }
  function open(source, refreshCart = true) {
    if (!refreshCart) {
      reveal(source);
      return Promise.resolve();
    }
    if (!shell.hidden && !shell.inert) {
      reveal(source);
      return refresh();
    }
    if (cartReady) {
      reveal(source);
      return refresh();
    }
    if (openingPromise) return openingPromise;
    const sequence = ++openRequestNumber;
    clearError();
    const pending = (async () => {
      let cart = await (preloadPromise || refresh());
      if (!cart && !cartReady && sequence === openRequestNumber) cart = await refresh();
      if (sequence !== openRequestNumber) return;
      reveal(source);
      if (!cart && !cartReady) showError(strings.error);
    })();
    openingPromise = pending;
    const finishOpening = () => {
      if (openingPromise !== pending) return;
      openingPromise = null;
    };
    void pending.then(finishOpening, finishOpening);
    return pending;
  }
  function close(restoreFocus = true) {
    openRequestNumber++;
    openingPromise = null;
    if (shell.hidden) return;
    shell.classList.remove('is-open');
    cartTrigger()?.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('cart-drawer-open');
    document.body.classList.remove('cart-drawer-open');
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
    if (restoreFocus) lastTrigger?.focus?.({ preventScroll: true });
    dialog.setAttribute('aria-hidden', 'true');
    shell.inert = true;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { shell.hidden = true; }, 420);
  }
  async function mutate(endpoint, body, focusSelector, sourceButton) {
    if (busy) return;
    busy = true;
    clearError();
    if (sourceButton) sourceButton.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    try {
      await post(endpoint, body);
      const updatedCart = await refresh();
      if (!updatedCart) return;
      statusNode.textContent = strings.updated;
      document.dispatchEvent(new CustomEvent('cart:refresh', { detail: { skipDrawer: true } }));
    } catch (error) { showError(error.message); }
    finally {
      busy = false;
      if (sourceButton?.isConnected) sourceButton.removeAttribute('aria-busy');
      dialog.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      if (focusSelector) (dialog.querySelector(focusSelector) || dialog.querySelector('[data-cart-close]'))?.focus();
    }
  }

  document.addEventListener('click', (event) => {
    if (!event.target.closest('#cartTrigger')) return;
    event.preventDefault();
    if (shell.hidden || shell.inert) open(cartTrigger()); else close();
  });
  shell.addEventListener('click', (event) => {
    if (event.target.closest('[data-cart-close]')) { close(); return; }
    const change = event.target.closest('[data-cart-change]');
    if (change) {
      const key = change.dataset.cartChange;
      const action = change.dataset.action;
      const focusSelector = action === 'remove' ? '[data-cart-close]' : `[data-action="${action}"][data-cart-change="${CSS.escape(key)}"]`;
      mutate('change', { id: key, quantity: Number(change.dataset.quantity) }, focusSelector);
      return;
    }
    const lookArrow = event.target.closest('[data-look-prev], [data-look-next]');
    if (lookArrow) {
      const track = upsellNode.querySelector('[data-look-track]');
      if (track) {
        const direction = lookArrow.hasAttribute('data-look-next') ? 1 : -1;
        const cardWidth = track.firstElementChild?.offsetWidth || track.clientWidth || 0;
        const target = Math.max(0, Math.round((track.scrollLeft + direction * cardWidth) / (cardWidth || 1)) * cardWidth);
        track.scrollTo({ left: target, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    }
  });
  const syncAndSaveNote = async () => {
    if (!noteNode) return;
    const currentVal = noteNode.value;
    if (hiddenNote) hiddenNote.value = currentVal;
    if (currentVal === lastSavedNote) return;
    try {
      await post('update', { note: currentVal });
      lastSavedNote = currentVal;
      statusNode.textContent = strings.saved;
    } catch (_) {}
  };

  noteNode?.addEventListener('input', () => {
    if (hiddenNote) hiddenNote.value = noteNode.value;
  });
  noteNode?.addEventListener('change', syncAndSaveNote);
  noteNode?.addEventListener('blur', syncAndSaveNote);

  document.getElementById('cartDrawerForm')?.addEventListener('submit', () => {
    if (noteNode && hiddenNote) hiddenNote.value = noteNode.value;
  });
  document.addEventListener('cart:open', (event) => open(event.detail?.trigger || cartTrigger()));
  document.addEventListener('cart:refresh', (event) => { if (!event.detail?.skipDrawer) refresh(); });
  document.addEventListener('keydown', (event) => {
    if (shell.hidden || shell.inert) return;
    if (document.querySelector('quick-add-modal[open], quick-add-modal:not([hidden])')) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), textarea, summary'))
      .filter((node) => node.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault(); event.stopImmediatePropagation(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault(); event.stopImmediatePropagation(); first.focus();
    }
  });
  window.addEventListener('resize', updateLookControls);
  shell.addEventListener('wheel', (event) => {
    if (shell.hidden || shell.inert) return;
    if (!event.target.closest('.cart-drawer__scroll')) {
      event.preventDefault();
    }
  }, { passive: false });
  shell.addEventListener('touchmove', (event) => {
    if (shell.hidden || shell.inert) return;
    if (!event.target.closest('.cart-drawer__scroll')) {
      event.preventDefault();
    }
  }, { passive: false });
  window.CartDrawer = { open, openAfterAdd, close, refresh, isOpen: () => !shell.hidden && !shell.inert };
  preloadPromise = refresh();
})();
