if (!customElements.get('product-carousel')) {
  class ProductCarousel extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.track = this.querySelector('[data-carousel-track]');
      this.items = Array.from(this.querySelectorAll('[data-carousel-item]'));
      this.previousButton = this.querySelector('[data-carousel-prev]');
      this.nextButton = this.querySelector('[data-carousel-next]');
      this.progress = this.querySelector('[data-carousel-progress]');
      this.fill = this.querySelector('[data-carousel-progress-fill]');
      this.counterCurrent = this.querySelector('[data-carousel-current], [data-carousel-counter-current]');
      this.counterTotal = this.querySelector('[data-carousel-counter-total]');
      this.footer = this.querySelector('[data-carousel-footer]');
      if (!this.track || !this.items.length) return;

      this.initialized = true;
      this.direction = getComputedStyle(this.track).direction;
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      this.finePointer = matchMedia('(pointer: fine)');
      this.events = new AbortController();
      const signal = this.events.signal;

      this.previousButton?.addEventListener('click', () => this.move(-1), { signal });
      this.nextButton?.addEventListener('click', () => this.move(1), { signal });
      if (this.progress) {
        this.progress.addEventListener('click', (event) => {
          const rect = this.progress.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
          const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
          this.track.scrollTo({
            left: (this.direction === 'rtl' ? 1 - ratio : ratio) * max,
            behavior: this.reducedMotion.matches ? 'instant' : 'smooth'
          });
        }, { signal });
      }
      this.track.addEventListener('scroll', () => this.scheduleUpdate(), { passive: true, signal });
      this.track.addEventListener('touchstart', () => {
        this.touching = true;
        this.stopAutoplay();
      }, { passive: true, signal });
      this.track.addEventListener('touchend', () => {
        this.touching = false;
        this.startAutoplay();
      }, { passive: true, signal });
      this.track.addEventListener('touchcancel', () => {
        this.touching = false;
        this.startAutoplay();
      }, { passive: true, signal });
      this.track.addEventListener('pointerdown', (event) => this.startDrag(event), { signal });
      this.track.addEventListener('pointermove', (event) => this.drag(event), { signal });
      this.track.addEventListener('pointerup', (event) => this.endDrag(event), { signal });
      this.track.addEventListener('pointercancel', (event) => this.endDrag(event), { signal });
      this.track.addEventListener('lostpointercapture', () => this.endDrag(), { signal });
      this.track.addEventListener('dragstart', (event) => {
        if (this.finePointer.matches) event.preventDefault();
      }, { signal });
      this.track.addEventListener('click', (event) => {
        if (!this.suppressClick) return;
        event.preventDefault();
        event.stopPropagation();
        this.suppressClick = false;
      }, { capture: true, signal });

      this.addEventListener('mouseenter', () => { this.hovered = true; this.stopAutoplay(); }, { signal });
      this.addEventListener('mouseleave', () => { this.hovered = false; this.startAutoplay(); }, { signal });
      this.addEventListener('focusin', () => { this.focused = true; this.stopAutoplay(); }, { signal });
      this.addEventListener('focusout', (event) => {
        if (this.contains(event.relatedTarget)) return;
        this.focused = false;
        this.startAutoplay();
      }, { signal });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stopAutoplay();
        else this.startAutoplay();
      }, { signal });
      this.reducedMotion.addEventListener('change', () => {
        this.stopAutoplay();
        this.startAutoplay();
      }, { signal });
      this.observer = new ResizeObserver(() => this.scheduleUpdate());
      this.observer.observe(this.track);
      this.items.forEach((item) => this.observer.observe(item));

      document.addEventListener('shopify:section:load', (event) => {
        if (this.isEditorEvent(event)) this.scheduleUpdate();
      }, { signal });
      document.addEventListener('shopify:section:select', (event) => {
        if (!this.isEditorEvent(event)) return;
        this.selected = true;
        this.stopAutoplay();
        this.scheduleUpdate();
      }, { signal });
      document.addEventListener('shopify:section:deselect', (event) => {
        if (!this.isEditorEvent(event)) return;
        this.selected = false;
        this.startAutoplay();
      }, { signal });

      this.scheduleUpdate();
      this.startAutoplay();
    }

    refresh() {
      if (!this.initialized) {
        this.connectedCallback();
        return;
      }
      this.items = Array.from(this.querySelectorAll('[data-carousel-item]'));
      this.items.forEach(item => this.observer.observe(item));
      this.scheduleUpdate();
    }

    disconnectedCallback() {
      this.stopAutoplay();
      this.events?.abort();
      this.observer?.disconnect();
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = null;
      this.initialized = false;
    }

    isEditorEvent(event) {
      return event.detail?.sectionId === this.dataset.sectionId || event.target?.contains(this);
    }

    metrics() {
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const position = this.direction === 'rtl'
        ? Math.abs(this.track.scrollLeft)
        : Math.max(0, this.track.scrollLeft);
      return { max, position: Math.min(max, position) };
    }

    getPagination() {
      const { max, position } = this.metrics();
      if (!this.items.length) {
        return { totalPages: 1, currentPage: 1, max: 0, position: 0, atStart: true, atEnd: true };
      }

      if (max <= 4) {
        return { totalPages: 1, currentPage: 1, max: 0, position: 0, atStart: true, atEnd: true };
      }

      const gap = parseFloat(getComputedStyle(this.track).gap) || 0;
      const itemWidth = this.items[0].getBoundingClientRect().width;
      const step = itemWidth + gap;

      if (step <= 0) {
        return { totalPages: 1, currentPage: 1, max, position, atStart: true, atEnd: true };
      }

      const threshold = Math.min(Math.max(4, step * 0.1), max * 0.45);
      const totalPages = Math.max(2, Math.ceil((max - threshold) / step) + 1);
      const atStart = position <= threshold;
      const atEnd = (max - position) <= threshold;

      let currentPage = 1;
      if (atEnd) {
        currentPage = totalPages;
      } else if (atStart) {
        currentPage = 1;
      } else {
        const stepIndex = Math.round(position / step);
        currentPage = Math.min(totalPages - 1, Math.max(1, stepIndex + 1));
      }

      return { totalPages, currentPage, max, position, atStart, atEnd, step };
    }

    scheduleUpdate() {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.update();
      });
    }

    update() {
      const { totalPages, currentPage, max, position, atStart, atEnd } = this.getPagination();

      if (this.footer && this.dataset.hideControlsWhenStatic === 'true') {
        this.footer.hidden = max <= 4 || totalPages <= 1;
      }

      const isFirst = atStart;
      const isLast = atEnd;

      if (this.previousButton) {
        this.previousButton.disabled = isFirst;
        this.previousButton.setAttribute('aria-disabled', String(isFirst));
        if (isFirst) {
          this.previousButton.setAttribute('disabled', '');
        } else {
          this.previousButton.removeAttribute('disabled');
        }
      }

      if (this.nextButton) {
        this.nextButton.disabled = isLast;
        this.nextButton.setAttribute('aria-disabled', String(isLast));
        if (isLast) {
          this.nextButton.setAttribute('disabled', '');
        } else {
          this.nextButton.removeAttribute('disabled');
        }
      }

      if (this.counterCurrent) {
        this.counterCurrent.textContent = String(currentPage).padStart(2, '0');
      }

      if (this.counterTotal) {
        this.counterTotal.textContent = String(totalPages).padStart(2, '0');
      }

      let fillPercentage = 100;
      if (totalPages > 1 && max > 0) {
        if (atEnd) {
          fillPercentage = 100;
        } else if (atStart) {
          fillPercentage = (1 / totalPages) * 100;
        } else {
          const minPercent = (1 / totalPages) * 100;
          const progress = Math.min(1, Math.max(0, position / max));
          fillPercentage = minPercent + progress * (100 - minPercent);
        }
      }

      this.progress?.setAttribute('aria-valuenow', String(Math.round(fillPercentage)));
      if (this.fill) {
        this.fill.style.width = `${fillPercentage}%`;
        this.fill.style.left = this.direction === 'rtl' ? 'auto' : '0';
        this.fill.style.right = this.direction === 'rtl' ? '0' : 'auto';
        this.fill.style.transform = 'none';
      }
    }

    move(direction) {
      if (!this.metrics().max) return;
      const { atStart, atEnd } = this.getPagination();
      if (direction < 0 && atStart) return;
      if (direction > 0 && atEnd) return;
      const gap = parseFloat(getComputedStyle(this.track).gap) || 0;
      const step = this.items[0].getBoundingClientRect().width + gap;
      this.track.scrollBy({
        left: direction * step * (this.direction === 'rtl' ? -1 : 1),
        behavior: this.reducedMotion.matches ? 'instant' : 'smooth'
      });
    }

    startDrag(event) {
      if (!this.finePointer.matches || event.pointerType !== 'mouse' || event.button !== 0) return;
      if (event.target.closest('button, input, select, textarea, product-card-quick-add, .product-carousel-card__quick-add')) return;
      this.dragging = true;
      this.dragStart = event.clientX;
      this.dragX = event.clientX;
      this.stopAutoplay();
    }

    drag(event) {
      if (!this.dragging) return;
      if (!this.suppressClick && Math.abs(event.clientX - this.dragStart) < 5) return;
      if (!this.suppressClick) {
        this.suppressClick = true;
        this.track.classList.add('is-dragging');
        this.track.setPointerCapture(event.pointerId);
      }
      this.track.scrollLeft -= event.clientX - this.dragX;
      this.dragX = event.clientX;
      event.preventDefault();
    }

    endDrag(event) {
      if (!this.dragging) return;
      this.dragging = false;
      this.track.classList.remove('is-dragging');
      if (event && this.track.hasPointerCapture(event.pointerId)) this.track.releasePointerCapture(event.pointerId);
      this.scheduleUpdate();
      this.startAutoplay();
      if (this.suppressClick) setTimeout(() => { this.suppressClick = false; }, 0);
    }

    startAutoplay() {
      if (this.timer || this.dataset.autoplay !== 'true' || this.reducedMotion.matches ||
          this.hovered || this.focused || this.touching || this.selected || this.dragging || document.hidden) return;
      const interval = Math.max(3000, Number(this.dataset.autoplayInterval) || 5000);
      this.timer = setInterval(() => {
        const { max, position } = this.metrics();
        if (!max) return;
        if (max - position <= 2) {
          this.track.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          this.move(1);
        }
      }, interval);
    }

    stopAutoplay() {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
  customElements.define('product-carousel', ProductCarousel);
}

if (!customElements.get('card-media-carousel')) {
  class CardMediaCarousel extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.track = this.querySelector('[data-gallery-track]');
      this.slides = Array.from(this.querySelectorAll('[data-gallery-slide]'));
      this.prevButton = this.querySelector('[data-gallery-prev]');
      this.nextButton = this.querySelector('[data-gallery-next]');
      this.card = this.closest('.product-carousel-card');

      if (!this.track || this.slides.length <= 1) return;

      this.initialized = true;
      this.currentIndex = 0;
      this.isRtl = getComputedStyle(this).direction === 'rtl';
      this.inProductCarousel = Boolean(this.closest('product-carousel'));
      this.disableTouchQuery = matchMedia('(max-width: 1099px), (hover: none) and (pointer: coarse)');
      this.events = new AbortController();
      const signal = this.events.signal;

      if (this.prevButton) {
        this.prevButton.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.step(-1);
        }, { signal });
      }

      if (this.nextButton) {
        this.nextButton.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.step(1);
        }, { signal });
      }

      this.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.step(this.isRtl ? 1 : -1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.step(this.isRtl ? -1 : 1);
        }
      }, { signal });

      this.syncTouchListeners();
      this.disableTouchQuery.addEventListener('change', () => this.syncTouchListeners(), { signal });

      this.addEventListener('click', (e) => {
        if (this.suppressClick) {
          e.preventDefault();
          e.stopPropagation();
          this.suppressClick = false;
        }
      }, { capture: true, signal });

      const initiallySelectedSwatch = this.card ? this.card.querySelector('.product-carousel-card__swatch-link.is-selected') : null;
      if (initiallySelectedSwatch && initiallySelectedSwatch.dataset.targetIndex !== undefined && initiallySelectedSwatch.dataset.targetIndex !== '') {
        const initIdx = parseInt(initiallySelectedSwatch.dataset.targetIndex, 10);
        if (!isNaN(initIdx) && initIdx >= 0 && initIdx < this.slides.length) {
          this.currentIndex = initIdx;
          const offset = (this.isRtl ? 1 : -1) * this.currentIndex * 100;
          this.track.style.transform = `translateX(${offset}%)`;
        }
      }

      this.updateState();
    }

    syncTouchListeners() {
      const shouldDisableTouch = this.inProductCarousel && this.disableTouchQuery.matches;
      if (shouldDisableTouch) {
        this.touchEvents?.abort();
        this.touchEvents = null;
        this.isSwiping = false;
        return;
      }

      if (this.touchEvents) return;
      this.touchEvents = new AbortController();
      const touchSignal = this.touchEvents.signal;

      this.addEventListener('touchstart', (e) => {
        if (!e.touches.length) return;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
        this.touchDeltaX = 0;
        this.touchDeltaY = 0;
        this.isSwiping = false;
      }, { passive: true, signal: touchSignal });

      this.addEventListener('touchmove', (e) => {
        if (!e.touches.length) return;
        this.touchDeltaX = e.touches[0].clientX - this.touchStartX;
        this.touchDeltaY = e.touches[0].clientY - this.touchStartY;
        if (Math.abs(this.touchDeltaX) > Math.abs(this.touchDeltaY) && Math.abs(this.touchDeltaX) > 6) {
          const stepDir = this.touchDeltaX < 0 ? (this.isRtl ? -1 : 1) : (this.isRtl ? 1 : -1);
          const nextIdx = this.currentIndex + stepDir;
          if (nextIdx >= 0 && nextIdx < this.slides.length) {
            this.isSwiping = true;
            e.stopPropagation();
            if (e.cancelable) e.preventDefault();
          } else {
            this.isSwiping = false;
          }
        }
      }, { passive: false, signal: touchSignal });

      this.addEventListener('touchend', () => {
        if (this.isSwiping && Math.abs(this.touchDeltaX) > 35) {
          if (this.touchDeltaX < 0) {
            this.step(this.isRtl ? -1 : 1);
          } else {
            this.step(this.isRtl ? 1 : -1);
          }
          this.suppressClick = true;
          setTimeout(() => { this.suppressClick = false; }, 300);
        }
        this.isSwiping = false;
      }, { passive: true, signal: touchSignal });

      this.addEventListener('touchcancel', () => {
        this.isSwiping = false;
      }, { passive: true, signal: touchSignal });
    }

    disconnectedCallback() {
      this.touchEvents?.abort();
      this.touchEvents = null;
      this.events?.abort();
      this.initialized = false;
    }

    step(direction) {
      const targetIndex = this.currentIndex + direction;
      if (targetIndex < 0 || targetIndex >= this.slides.length) return;
      this.goTo(targetIndex);
    }

    goTo(index) {
      if (index < 0 || index >= this.slides.length) return;
      this.currentIndex = index;
      const offset = (this.isRtl ? 1 : -1) * this.currentIndex * 100;
      this.track.style.transform = `translateX(${offset}%)`;
      this.updateState();
      this.dispatchEvent(new CustomEvent('card:slide-change', { detail: { index }, bubbles: true }));
    }

    updateState() {
      this.slides.forEach((slide, i) => {
        const active = i === this.currentIndex;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        slide.setAttribute('tabindex', active ? '0' : '-1');
      });

      if (this.prevButton) {
        const disabled = this.currentIndex === 0;
        this.prevButton.disabled = disabled;
        this.prevButton.classList.toggle('is-disabled', disabled);
      }

      if (this.nextButton) {
        const disabled = this.currentIndex === this.slides.length - 1;
        this.nextButton.disabled = disabled;
        this.nextButton.classList.toggle('is-disabled', disabled);
      }
    }
  }
  customElements.define('card-media-carousel', CardMediaCarousel);
}

if (!customElements.get('product-carousel-card')) {
  class ProductCarouselCard extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;
      this.swatches = Array.from(this.querySelectorAll('.product-carousel-card__swatch-link'));
      this.carousel = this.querySelector('card-media-carousel');
      this.events = new AbortController();
      const signal = this.events.signal;

      this.swatches.forEach((swatch) => {
        swatch.addEventListener('click', () => {
          const index = Number(swatch.dataset.targetIndex);
          if (swatch.dataset.targetIndex !== undefined && Number.isInteger(index)) {
            this.carousel?.goTo(index);
          }
          this.selectSwatch(swatch);
        }, { signal });
      });

      this.addEventListener('card:slide-change', (event) => {
        if (this.closest('.psb-card')) return;
        const swatch = this.swatches.find((item) => Number(item.dataset.targetIndex) === event.detail.index && item.dataset.targetIndex !== undefined);
        if (swatch) this.selectSwatch(swatch);
      }, { signal });

      const selected = this.swatches.find((swatch) => swatch.classList.contains('is-selected'));
      if (selected) this.selectSwatch(selected, { initial: true });
    }

    disconnectedCallback() {
      this.events?.abort();
      this.initialized = false;
    }

    selectSwatch(swatch, { initial = false } = {}) {
      this.swatches.forEach((item) => {
        const selected = item === swatch;
        item.classList.toggle('is-selected', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      if (swatch.dataset.variantUrl && !this.closest('.psb-card')) {
        const titleLink = this.querySelector('.product-carousel-card__title-link');
        if (titleLink) titleLink.href = swatch.dataset.variantUrl;
        this.querySelectorAll('.product-carousel-card__gallery-slide, .product-carousel-card__media-link, .product-carousel-card__add-btn[href]').forEach((link) => {
          link.href = swatch.dataset.variantUrl;
        });
      }
      const priceEl = this.querySelector('.product-carousel-card__current-price');
      const shouldUpdatePrice = !this.closest('.psb-card') && (!initial || priceEl?.dataset.priceVaries !== 'true');
      if (shouldUpdatePrice && swatch.dataset.variantPrice && priceEl) {
        priceEl.textContent = swatch.dataset.variantPrice;
      }
      if (shouldUpdatePrice) {
        const compareEl = this.querySelector('.product-carousel-card__compare-price');
        if (compareEl && swatch.dataset.variantComparePrice !== undefined) {
          if (swatch.dataset.variantComparePrice) {
            compareEl.textContent = swatch.dataset.variantComparePrice;
            compareEl.hidden = false;
          } else {
            compareEl.hidden = true;
          }
        }
        const unitPriceEl = this.querySelector('[data-unit-price]');
        if (unitPriceEl && swatch.dataset.variantUnitPrice !== undefined) {
          if (swatch.dataset.variantUnitPrice) {
            unitPriceEl.textContent = swatch.dataset.variantUnitPrice;
            unitPriceEl.hidden = false;
          } else {
            unitPriceEl.hidden = true;
          }
        }
      }
      if (!this.carousel && swatch.dataset.imageUrl) {
        const image = this.querySelector('.product-carousel-card__media-link .product-carousel-card__image');
        if (image) {
          image.removeAttribute('srcset');
          image.src = swatch.dataset.imageUrl;
          image.alt = swatch.dataset.imageAlt || '';
        }
      }
    }
  }
  customElements.define('product-carousel-card', ProductCarouselCard);
}

