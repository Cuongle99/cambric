(() => {
  'use strict';

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');

  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  const getTransitionDurationMs = (el) => {
    if (!el) return 0;
    const styles = window.getComputedStyle(el);
    const durations = (styles.transitionDuration || '0s').split(',');
    const delays = (styles.transitionDelay || '0s').split(',');
    let maxMs = 0;

    durations.forEach((dur, idx) => {
      const d = dur.trim();
      const delay = (delays[idx] || delays[0] || '0s').trim();
      const dMs = d.endsWith('ms') ? parseFloat(d) : parseFloat(d) * 1000;
      const delayMs = delay.endsWith('ms') ? parseFloat(delay) : parseFloat(delay) * 1000;
      const total = (Number.isFinite(dMs) ? dMs : 0) + (Number.isFinite(delayMs) ? delayMs : 0);
      if (total > maxMs) maxMs = total;
    });

    return maxMs;
  };

  let lastActiveTrigger = null;
  let closeTimer = null;
  let closeTransitionHandler = null;
  let focusRafId = null;
  let isClosing = false;
  let isSubmitting = false;

  const getModal = () => document.getElementById('localizationModal');

  const getFocusableElements = (container) => {
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0
    );
  };

  const announce = (modal, message) => {
    const status = modal?.querySelector('#localizationModalStatus');
    if (status && message) {
      status.textContent = message;
    }
  };

  const unlockBodyScroll = () => {
    document.documentElement.classList.remove('localization-modal-open');
    document.body.classList.remove('localization-modal-open');
    document.documentElement.style.removeProperty('--localization-scrollbar-width');
  };

  const lockBodyScroll = () => {
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.documentElement.style.setProperty(
      '--localization-scrollbar-width',
      scrollbarWidth > 0 ? `${scrollbarWidth}px` : '0px'
    );
    document.documentElement.classList.add('localization-modal-open');
    document.body.classList.add('localization-modal-open');
  };

  const resetFormToSelectedDefaults = (modal) => {
    if (!modal || isSubmitting) return;
    modal.querySelectorAll('[data-localization-select]').forEach((select) => {
      const defaultOption = Array.from(select.options).find((option) => option.defaultSelected);
      if (defaultOption) {
        select.value = defaultOption.value;
      } else if (select.options.length > 0) {
        select.selectedIndex = 0;
      }
    });
  };

  const closeCompetingLayers = () => {
    if (window.CartDrawer && typeof window.CartDrawer.close === 'function' && window.CartDrawer.isOpen?.()) {
      window.CartDrawer.close(false);
    }

    const accountEl = document.querySelector('shopify-account');
    if (accountEl && accountEl.shadowRoot) {
      const accountDialog = accountEl.shadowRoot.querySelector('dialog[open]');
      if (accountDialog && typeof accountDialog.close === 'function') {
        accountDialog.close();
      }
    }

    const headerDrawer = document.getElementById('drawer');
    const overlay = document.getElementById('overlay');
    const menuTrigger = document.getElementById('menuTrigger');
    const siteHeader = document.getElementById('siteHeader');
    if (headerDrawer && !headerDrawer.hidden) {
      headerDrawer.hidden = true;
      headerDrawer.dataset.mode = '';
      if (overlay) overlay.hidden = true;
      if (siteHeader) siteHeader.classList.remove('open');
      if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    }
  };

  const clearPendingClose = (modal) => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    const container = modal?.querySelector('.localization-modal__container');
    if (container && closeTransitionHandler) {
      container.removeEventListener('transitionend', closeTransitionHandler);
      closeTransitionHandler = null;
    }
  };

  const openModal = (triggerElement = null) => {
    const modal = getModal();
    if (!modal || (!modal.hidden && !isClosing)) return;

    clearPendingClose(modal);
    if (focusRafId) {
      cancelAnimationFrame(focusRafId);
      focusRafId = null;
    }

    isClosing = false;
    isSubmitting = false;
    modal.classList.remove('is-closing');

    closeCompetingLayers();
    resetFormToSelectedDefaults(modal);

    const submitBtn = modal.querySelector('[data-localization-submit]');
    if (submitBtn) {
      submitBtn.classList.remove('is-submitting');
      submitBtn.removeAttribute('aria-busy');
    }

    lastActiveTrigger =
      triggerElement || document.querySelector('[data-localization-trigger]') || document.activeElement;
    if (lastActiveTrigger && lastActiveTrigger.hasAttribute?.('aria-expanded')) {
      lastActiveTrigger.setAttribute('aria-expanded', 'true');
    }

    lockBodyScroll();
    modal.hidden = false;

    if (prefersReducedMotion()) {
      modal.classList.add('is-open');
    } else {
      void modal.offsetWidth;
      modal.classList.add('is-open');
    }

    focusRafId = requestAnimationFrame(() => {
      focusRafId = null;
      if (modal.hidden || isClosing) return;
      const panel = modal.querySelector('.localization-modal__panel');
      const firstSelect = modal.querySelector('[data-localization-select]');
      const focusables = getFocusableElements(panel);
      const target = firstSelect || focusables[0] || panel;
      target?.focus({ preventScroll: true });
    });

    announce(modal, modal.dataset.openedText);
  };

  const closeModal = ({ restoreFocus = true } = {}) => {
    const modal = getModal();
    if (!modal || modal.hidden || isClosing) return;

    isClosing = true;
    if (focusRafId) {
      cancelAnimationFrame(focusRafId);
      focusRafId = null;
    }

    resetFormToSelectedDefaults(modal);

    const triggerToRestore = lastActiveTrigger;
    lastActiveTrigger = null;

    document.querySelectorAll('[data-localization-trigger]').forEach((btn) => {
      btn.setAttribute('aria-expanded', 'false');
    });

    if (restoreFocus && triggerToRestore?.isConnected && typeof triggerToRestore.focus === 'function') {
      try {
        triggerToRestore.focus({ preventScroll: true });
      } catch (_) {}
    }

    announce(modal, modal.dataset.closedText);

    const container = modal.querySelector('.localization-modal__container');
    const finishClose = () => {
      clearPendingClose(modal);
      modal.classList.remove('is-open', 'is-closing');
      modal.hidden = true;
      unlockBodyScroll();
      isClosing = false;
    };

    modal.classList.remove('is-open');
    modal.classList.add('is-closing');

    const durationMs = prefersReducedMotion() ? 0 : getTransitionDurationMs(container);
    if (!container || durationMs <= 1) {
      finishClose();
      return;
    }

    closeTransitionHandler = (event) => {
      if (event.target !== container) return;
      if (event.propertyName !== 'opacity' && event.propertyName !== 'transform') return;
      finishClose();
    };

    container.addEventListener('transitionend', closeTransitionHandler);
    closeTimer = setTimeout(finishClose, durationMs + 60);
  };

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-localization-trigger]');
    if (trigger) {
      event.preventDefault();
      const modal = getModal();
      if (!modal) return;
      if (modal.hidden || isClosing) {
        openModal(trigger);
      } else {
        closeModal();
      }
      return;
    }

    const modal = getModal();
    if (!modal || modal.hidden || isClosing) return;

    if (event.target.closest('[data-localization-close]')) {
      event.preventDefault();
      closeModal();
      return;
    }

    if (modal.contains(event.target) && !event.target.closest('.localization-modal__panel')) {
      event.preventDefault();
      closeModal();
    }
  });

  document.addEventListener(
    'keydown',
    (event) => {
      const modal = getModal();
      if (!modal || modal.hidden || isClosing) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeModal();
        return;
      }

      if (event.key === 'Tab') {
        const panel = modal.querySelector('.localization-modal__panel');
        const focusable = getFocusableElements(panel);

        if (!focusable.length) {
          event.preventDefault();
          event.stopImmediatePropagation();
          panel?.focus();
          return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        const isInside = Boolean(panel && panel.contains(active));

        if (event.shiftKey) {
          if (!isInside || active === first || active === panel) {
            event.preventDefault();
            event.stopImmediatePropagation();
            last.focus();
          }
        } else if (!isInside || active === last) {
          event.preventDefault();
          event.stopImmediatePropagation();
          first.focus();
        }
      }
    },
    true
  );

  document.addEventListener('submit', (event) => {
    const form = event.target.closest('#HeaderLocalizationForm');
    if (!form) return;

    if (isSubmitting) {
      event.preventDefault();
      return;
    }

    isSubmitting = true;

    const returnToInput = form.querySelector('input[name="return_to"]');
    if (returnToInput && window.location.search && !returnToInput.value.includes('?')) {
      returnToInput.value = `${returnToInput.value}${window.location.search}`;
    }

    const modal = getModal();
    const submitBtn = form.querySelector('[data-localization-submit]');
    if (submitBtn) {
      submitBtn.classList.add('is-submitting');
      submitBtn.setAttribute('aria-busy', 'true');
      if (modal?.dataset.savingText) {
        submitBtn.textContent = modal.dataset.savingText;
      }
    }
  });

  document.addEventListener('shopify:section:load', (event) => {
    if (
      event.target.querySelector('#siteHeader') ||
      event.target.querySelector('#localizationModal')
    ) {
      clearPendingClose(getModal());
      unlockBodyScroll();
      lastActiveTrigger = null;
      isClosing = false;
      isSubmitting = false;
    }
  });
})();
