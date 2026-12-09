if (!customElements.get('lookbook-gallery')) {
  class LookbookGallery extends HTMLElement {
    connectedCallback() {
      this.controller?.abort();
      this.controller = new AbortController();
      const { signal } = this.controller;

      this.dialog = this.querySelector('[data-lookbook-dialog]');
      this.body = this.querySelector('[data-lookbook-body]');
      this.closeButton = this.querySelector('[data-lookbook-close]');
      this.navWrap = this.querySelector('[data-lookbook-nav]');
      this.prevButton = this.querySelector('[data-lookbook-prev]');
      this.nextButton = this.querySelector('[data-lookbook-next]');
      this.modalCounter = this.querySelector('[data-lookbook-modal-counter]');
      this.modalStatus = this.querySelector('[data-lookbook-status]');
      this.countLabel = this.querySelector('[data-lookbook-count]');
      this.emptyState = this.querySelector('[data-lookbook-empty]');

      if (!this.dialog || !this.body) return;

      if (this.dataset.lookbookSource === 'page_content') {
        this.buildFromPageContent();
      }

      this.activeFilter = 'all';
      this.activeCard = null;
      this.suppressFocusRestore = false;
      this.closeTimer = null;
      this.isStepping = false;
      this.stepToken = 0;

      this.addEventListener('click', (event) => {
        const filterBtn = event.target.closest('[data-lookbook-filter]');
        if (filterBtn && this.contains(filterBtn)) {
          this.applyFilter(filterBtn.dataset.lookbookFilter || 'all');
          return;
        }

        const resetBtn = event.target.closest('[data-lookbook-reset]');
        if (resetBtn && this.contains(resetBtn)) {
          this.applyFilter('all');
          return;
        }

        const trigger = event.target.closest('[data-lookbook-open]');
        if (trigger && this.contains(trigger)) {
          event.preventDefault();
          this.openLook(trigger);
          return;
        }

        const addBtn = event.target.closest('[data-lookbook-add]');
        if (addBtn && this.contains(addBtn)) {
          event.preventDefault();
          this.handleDirectAdd(addBtn);
          return;
        }

        const qvBtn = event.target.closest('[data-lookbook-quick-view]');
        if (qvBtn && this.contains(qvBtn)) {
          event.preventDefault();
          this.handleQuickView(qvBtn);
        }
      }, { signal });

      this.prevButton?.addEventListener('click', () => this.stepLook(-1), { signal });
      this.nextButton?.addEventListener('click', () => this.stepLook(1), { signal });
      this.closeButton?.addEventListener('click', () => this.requestDialogClose(), { signal });

      this.dialog.addEventListener('click', (event) => {
        if (event.target === this.dialog) this.requestDialogClose();
      }, { signal });

      this.dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        this.requestDialogClose();
      }, { signal });

      this.dialog.addEventListener('animationend', (event) => {
        if (event.target === this.dialog && event.animationName.startsWith('lookbook-dialog-out')) {
          this.finishDialogClose();
        }
      }, { signal });

      this.dialog.addEventListener('keydown', (event) => {
        if (!this.dialog.open) return;
        const quickViewOpen = document.querySelector('quick-add-modal dialog[open]');
        if (quickViewOpen) return;
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          this.stepLook(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          this.stepLook(1);
        }
      }, { signal });

      this.dialog.addEventListener('close', () => {
        this.cancelStepTransition();
        window.clearTimeout(this.closeTimer);
        this.closeTimer = null;
        this.dialog.classList.remove('is-closing');
        this.body.replaceChildren();
        if (this.modalStatus) this.modalStatus.textContent = '';
        const shouldRestore = !this.suppressFocusRestore;
        this.suppressFocusRestore = false;
        this.activeCard = null;
        if (shouldRestore && this.lastTrigger?.isConnected) {
          this.lastTrigger.focus({ preventScroll: true });
        }
      }, { signal });

      const closeForCart = () => {
        if (this.dialog?.open) {
          this.suppressFocusRestore = true;
          this.dialog.close();
        }
      };
      document.addEventListener('cart:opening', closeForCart, { signal });
      document.addEventListener('cart:open', closeForCart, { signal });
    }

    disconnectedCallback() {
      this.controller?.abort();
      this.cancelStepTransition();
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
      if (this.dialog?.open) this.dialog.close();
    }

    requestDialogClose() {
      if (!this.dialog?.open || this.dialog.classList.contains('is-closing')) return;
      this.cancelStepTransition();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.dialog.close();
        return;
      }

      this.dialog.classList.add('is-closing');
      this.closeTimer = window.setTimeout(() => this.finishDialogClose(), 280);
    }

    finishDialogClose() {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
      if (this.dialog?.open) this.dialog.close();
    }

    cancelStepTransition() {
      this.stepToken += 1;
      this.isStepping = false;
      this.body?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    }

    getCards() {
      return [...this.querySelectorAll('[data-lookbook-card]')];
    }

    getVisibleLookCards() {
      return this.getCards().filter((card) => !card.hidden && card.querySelector('[data-lookbook-content]'));
    }

    applyFilter(category) {
      this.activeFilter = category || 'all';
      const buttons = [...this.querySelectorAll('[data-lookbook-filter]')];
      buttons.forEach((btn) => {
        const isActive = (btn.dataset.lookbookFilter || 'all') === this.activeFilter;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      const cards = this.getCards();
      let shown = 0;
      cards.forEach((card) => {
        const cardCat = card.dataset.lookCategory || '';
        const matches = this.activeFilter === 'all' || cardCat === this.activeFilter;
        card.hidden = !matches;
        if (matches) {
          shown += 1;
          if (card.style.opacity === '0') {
            card.style.removeProperty('opacity');
            card.style.removeProperty('transform');
          }
        }
      });

      if (this.emptyState) {
        this.emptyState.hidden = shown > 0;
      }

      if (this.countLabel && this.dataset.shownTemplate) {
        this.countLabel.textContent = this.dataset.shownTemplate
          .replace('__COUNT__', String(shown))
          .replace('__TOTAL__', String(cards.length));
      }

      if (window.ScrollTrigger && typeof window.ScrollTrigger.refresh === 'function') {
        window.ScrollTrigger.refresh();
      }
    }

    buildFromPageContent() {
      const source = this.querySelector('[data-lookbook-page-content]');
      const grid = this.querySelector('[data-lookbook-grid]');
      if (!source || !grid) return;

      const images = [...source.querySelectorAll('img[src]')];
      const fragment = document.createDocumentFragment();

      images.forEach((image, index) => {
        const figure = image.closest('figure');
        const linkedImage = image.closest('a[href]');
        const caption = figure?.querySelector('figcaption')?.textContent?.trim() || '';
        const title = caption || image.getAttribute('alt')?.trim() || `${this.dataset.untitled} ${index + 1}`;
        const card = document.createElement('article');
        card.className = 'lookbook-gallery__card';
        card.setAttribute('data-lookbook-card', '');

        const trigger = document.createElement('a');
        trigger.className = 'lookbook-gallery__trigger';
        trigger.href = image.src;
        trigger.setAttribute('data-lookbook-open', '');
        trigger.setAttribute('aria-label', (this.dataset.viewLook || '').replace('__TITLE__', title));

        const preview = image.cloneNode(true);
        preview.className = 'lookbook-gallery__image';
        preview.alt = image.alt || title;
        preview.loading = 'lazy';
        preview.decoding = 'async';
        trigger.append(preview);

        const view = document.createElement('span');
        view.className = 'lookbook-gallery__view';
        view.textContent = this.dataset.view || '';
        trigger.append(view);
        card.append(trigger);

        const copy = document.createElement('div');
        copy.className = 'lookbook-gallery__caption';
        const heading = document.createElement('h3');
        heading.textContent = title;
        copy.append(heading);
        if (caption && caption !== title) {
          const excerpt = document.createElement('p');
          excerpt.textContent = caption;
          copy.append(excerpt);
        }
        if (linkedImage && linkedImage.href !== image.src && !linkedImage.textContent.trim()) {
          const originalLink = document.createElement('a');
          originalLink.href = linkedImage.href;
          originalLink.textContent = this.dataset.linkedLabel || '';
          copy.append(originalLink);
        }
        card.append(copy);

        const template = document.createElement('template');
        template.setAttribute('data-lookbook-content', '');
        const detail = document.createElement('div');
        detail.className = 'lookbook-gallery__detail';
        const media = document.createElement('div');
        media.className = 'lookbook-gallery__detail-media';
        const fullImage = image.cloneNode(true);
        fullImage.className = 'lookbook-gallery__detail-image';
        fullImage.alt = image.alt || title;
        fullImage.loading = 'lazy';
        media.append(fullImage);
        const detailCopy = document.createElement('div');
        detailCopy.className = 'lookbook-gallery__detail-copy';
        const detailTitle = document.createElement('h2');
        detailTitle.id = `LookbookDialogTitle-${this.dataset.sectionId}`;
        detailTitle.textContent = title;
        detailCopy.append(detailTitle);
        if (caption && caption !== title) {
          const detailCaption = document.createElement('p');
          detailCaption.className = 'lookbook-gallery__detail-caption';
          detailCaption.textContent = caption;
          detailCopy.append(detailCaption);
        }
        detail.append(media, detailCopy);
        template.content.append(detail);
        card.append(template);
        fragment.append(card);

        if (figure && figure.querySelectorAll('img').length === 1 &&
            !figure.querySelector('video, iframe') &&
            figure.textContent.trim() === (figure.querySelector('figcaption')?.textContent?.trim() || '')) {
          figure.remove();
        } else {
          const parent = image.parentElement;
          const outer = parent?.parentElement;
          image.remove();
          if (parent && parent !== source && !parent.textContent.trim() && !parent.children.length) parent.remove();
          if (outer && outer !== source && !outer.textContent.trim() && !outer.children.length) outer.remove();
        }
      });

      if (images.length) {
        grid.append(fragment);
        grid.hidden = false;
        if (!source.textContent.trim() && !source.children.length) source.hidden = true;
      }
    }

    renderCardIntoDialog(card) {
      const template = card?.querySelector('[data-lookbook-content]');
      if (!template) return false;

      this.activeCard = card;
      this.body.replaceChildren(template.content.cloneNode(true));
      this.updateModalNav();
      return true;
    }

    updateModalNav() {
      const visibleCards = this.getVisibleLookCards();
      const currentIdx = visibleCards.indexOf(this.activeCard);
      const total = visibleCards.length;

      if (this.navWrap) {
        this.navWrap.hidden = total <= 1 || currentIdx < 0;
      }

      if (this.modalCounter && currentIdx >= 0 && this.dataset.counterTemplate) {
        this.modalCounter.textContent = this.dataset.counterTemplate
          .replace('__CURRENT__', String(currentIdx + 1).padStart(2, '0'))
          .replace('__TOTAL__', String(total).padStart(2, '0'));
      }
    }

    openLook(trigger) {
      const card = trigger.closest('.lookbook-gallery__card');
      if (!card || this.dialog.open) return;
      if (!this.renderCardIntoDialog(card)) return;

      this.lastTrigger = trigger;
      this.dialog.showModal();
      this.closeButton?.focus({ preventScroll: true });
    }

    async animateLookStep(direction, entering) {
      const image = this.body.querySelector('.lookbook-gallery__detail-image');
      const copy = this.body.querySelector('.lookbook-gallery__detail-copy');
      if (!image?.animate || !copy?.animate) return;

      const offset = direction * (entering ? 28 : -20);
      const start = { opacity: 0, transform: `translateX(${offset}px)` };
      const end = { opacity: 1, transform: 'translateX(0)' };
      const frames = entering ? [start, end] : [end, start];
      const duration = entering ? 300 : 150;
      const easing = entering ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'ease-in';
      const animations = [image, copy].map((element, index) => element.animate(frames, {
        duration: duration + (entering ? index * 40 : 0),
        easing,
        fill: 'both'
      }));
      await Promise.allSettled(animations.map((animation) => animation.finished));
      animations.forEach((animation) => animation.cancel());
    }

    async stepLook(delta) {
      if (!this.dialog?.open || this.dialog.classList.contains('is-closing') || this.isStepping) return;
      const visibleCards = this.getVisibleLookCards();
      if (visibleCards.length <= 1) return;
      const currentIdx = visibleCards.indexOf(this.activeCard);
      const startIdx = currentIdx >= 0 ? currentIdx : 0;
      const nextIdx = (startIdx + delta + visibleCards.length) % visibleCards.length;
      const nextCard = visibleCards[nextIdx];
      if (!nextCard) return;

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const token = ++this.stepToken;
      this.isStepping = true;
      try {
        if (!reducedMotion) await this.animateLookStep(delta, false);
        if (token !== this.stepToken || !this.dialog.open || this.dialog.classList.contains('is-closing')) return;

        this.renderCardIntoDialog(nextCard);
        this.dialog.scrollTop = 0;
        const nextTrigger = nextCard.querySelector('[data-lookbook-open]');
        if (nextTrigger) this.lastTrigger = nextTrigger;
        const heading = this.body.querySelector('h2');
        if (this.modalStatus && heading) {
          this.modalStatus.textContent = heading.textContent;
        }
        if (!reducedMotion) await this.animateLookStep(delta, true);
      } finally {
        if (token === this.stepToken) this.isStepping = false;
      }
    }

    async handleDirectAdd(button) {
      if (button.dataset.busy === 'true') return;
      const variantId = Number(button.dataset.variantId);
      const quantity = Math.max(1, Number(button.dataset.minQty || 1));
      if (!variantId) return;

      const defaultLabel = button.dataset.defaultLabel || button.textContent.trim();
      const addingLabel = button.dataset.addingLabel || defaultLabel;
      const addedLabel = button.dataset.addedLabel || defaultLabel;
      const errorLabel = button.dataset.errorLabel || '';

      button.dataset.busy = 'true';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.textContent = addingLabel;

      let addedResult = null;
      let succeeded = false;

      try {
        if (window.CartPage?.addItems) {
          addedResult = await window.CartPage.addItems(
            [{ id: variantId, quantity }],
            {
              trigger: button,
              beforeUpdate: () => {
                if (this.dialog?.open) {
                  this.suppressFocusRestore = true;
                  this.dialog.close();
                }
              },
              showError: true
            }
          );
          succeeded = true;
        } else {
          const rawUrl = document.body?.dataset?.cartAddUrl || `${window.Shopify?.routes?.root || '/'}cart/add`;
          const response = await fetch(rawUrl.endsWith('.js') ? rawUrl : `${rawUrl}.js`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ items: [{ id: variantId, quantity }] })
          });
          addedResult = await response.json();
          if (!response.ok) {
            throw new Error(addedResult?.description || addedResult?.message || errorLabel);
          }
          succeeded = true;
        }

        if (this.modalStatus) {
          this.modalStatus.textContent = addedLabel;
        }

        if (succeeded && !window.CartPage?.addItems) {
          if (window.CartDrawer?.openAfterAdd) {
            await window.CartDrawer.openAfterAdd(button, addedResult, () => {
              if (this.dialog?.open) {
                this.suppressFocusRestore = true;
                this.dialog.close();
              }
            });
          } else {
            document.dispatchEvent(new CustomEvent('cart:refresh'));
            document.dispatchEvent(new CustomEvent('cart:open', { detail: { trigger: button } }));
          }
        }
      } catch (error) {
        if (this.modalStatus) {
          this.modalStatus.textContent = error?.message || errorLabel;
        }
        button.textContent = defaultLabel;
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        delete button.dataset.busy;
        if (succeeded && this.dialog?.open) {
          button.textContent = addedLabel;
          window.setTimeout(() => {
            if (button.isConnected) button.textContent = defaultLabel;
          }, 1800);
        }
      }
    }

    async handleQuickView(button) {
      const productUrl = button.dataset.productUrl;
      const modal = document.querySelector('quick-add-modal');
      if (!modal || typeof modal.open !== 'function' || !productUrl) {
        if (productUrl) window.location.href = productUrl;
        return;
      }
      if (button.dataset.busy === 'true') return;

      button.dataset.busy = 'true';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');

      try {
        await modal.open({
          productUrl,
          trigger: button
        });
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        delete button.dataset.busy;
      }
    }
  }
  customElements.define('lookbook-gallery', LookbookGallery);
}
