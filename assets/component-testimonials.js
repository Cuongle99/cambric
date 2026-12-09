/**
 * Testimonials Carousel Component
 * Provides smooth drag/swipe gesture, accessible navigation, and progress tracking.
 */
if (!customElements.get('testimonials-carousel')) {
  class TestimonialsCarousel extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;

      this.track = this.querySelector('[data-track]');
      this.items = Array.from(this.querySelectorAll('[data-item]'));
      this.previousButton = this.querySelector('[data-prev]');
      this.nextButton = this.querySelector('[data-next]');
      this.progress = this.querySelector('[data-progress]');
      this.fill = this.querySelector('[data-progress-fill]');
      this.counterCurrent = this.querySelector('[data-counter-current]');
      this.counterTotal = this.querySelector('[data-counter-total]');

      if (!this.track || !this.items.length) return;

      this.initialized = true;
      this.direction = getComputedStyle(this.track).direction;
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      this.finePointer = matchMedia('(min-width: 750px) and (pointer: fine)');
      this.events = new AbortController();
      const signal = this.events.signal;

      // Button controls
      if (this.previousButton) {
        this.previousButton.addEventListener('click', () => this.move(-1), { signal });
      }
      if (this.nextButton) {
        this.nextButton.addEventListener('click', () => this.move(1), { signal });
      }

      // Progress bar click to scrub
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

      // Track events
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

      // Click suppression when dragging
      this.track.addEventListener('click', (event) => {
        if (!this.suppressClick) return;
        event.preventDefault();
        event.stopPropagation();
        this.suppressClick = false;
      }, { capture: true, signal });

      // Autoplay pause triggers
      this.addEventListener('mouseenter', () => {
        this.hovered = true;
        this.stopAutoplay();
      }, { signal });

      this.addEventListener('mouseleave', () => {
        this.hovered = false;
        this.startAutoplay();
      }, { signal });

      this.addEventListener('focusin', () => {
        this.focused = true;
        this.stopAutoplay();
      }, { signal });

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

      // Resize observer
      this.observer = new ResizeObserver(() => this.scheduleUpdate());
      this.observer.observe(this.track);
      this.items.forEach((item) => this.observer.observe(item));

      // Theme editor block selection support
      document.addEventListener('shopify:block:select', (event) => {
        if (!this.contains(event.target)) return;
        const targetBlock = event.target.closest('[data-item]');
        if (targetBlock) {
          this.scrollToItem(targetBlock);
        }
      }, { signal });

      document.addEventListener('shopify:section:load', (event) => {
        if (this.contains(event.target) || event.target.contains(this)) {
          this.scheduleUpdate();
        }
      }, { signal });

      this.scheduleUpdate();
      this.startAutoplay();
    }

    disconnectedCallback() {
      this.initialized = false;
      this.stopAutoplay();
      if (this.events) this.events.abort();
      if (this.observer) this.observer.disconnect();
    }

    scheduleUpdate() {
      if (this.updateScheduled) return;
      this.updateScheduled = true;
      requestAnimationFrame(() => {
        this.updateScheduled = false;
        this.updateControls();
      });
    }

    metrics() {
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      let position = 0;
      if (this.direction === 'rtl') {
        position = Math.max(0, Math.abs(this.track.scrollLeft));
      } else {
        position = Math.max(0, this.track.scrollLeft);
      }
      return { max, position: Math.min(max, position) };
    }

    getPagination() {
      const { max, position } = this.metrics();
      if (!this.items.length) {
        return { totalPages: 1, currentPage: 1, max: 0, position: 0, atStart: true, atEnd: true };
      }

      if (max <= 0) {
        return { totalPages: 1, currentPage: 1, max, position, atStart: true, atEnd: true };
      }

      const gap = parseFloat(getComputedStyle(this.track).gap) || 0;
      const itemWidth = this.items[0].getBoundingClientRect().width;
      const step = itemWidth + gap;

      if (step <= 0) {
        return { totalPages: 1, currentPage: 1, max, position, atStart: true, atEnd: true };
      }

      const totalPages = Math.max(1, Math.round(max / step) + 1);
      const threshold = Math.max(8, step * 0.1);
      const atStart = position <= threshold;
      const atEnd = (max - position) <= threshold;

      let currentPage = 1;
      if (atEnd) {
        currentPage = totalPages;
      } else if (atStart) {
        currentPage = 1;
      } else {
        const stepIndex = Math.round(position / step);
        currentPage = Math.min(totalPages, Math.max(1, stepIndex + 1));
      }

      const isStart = atStart || currentPage <= 1;
      const isEnd = atEnd || currentPage >= totalPages;

      return { totalPages, currentPage, max, position, atStart: isStart, atEnd: isEnd, step };
    }

    updateControls() {
      if (!this.track) return;
      const { totalPages, currentPage, max, position, atStart, atEnd } = this.getPagination();

      const isFirst = atStart || currentPage <= 1;
      const isLast = atEnd || currentPage >= totalPages;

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

      if (this.progress) {
        this.progress.setAttribute('aria-valuenow', String(Math.round(fillPercentage)));
      }
      if (this.fill) {
        this.fill.style.width = `${fillPercentage}%`;
        this.fill.style.left = this.direction === 'rtl' ? 'auto' : '0';
        this.fill.style.right = this.direction === 'rtl' ? '0' : 'auto';
        this.fill.style.transform = 'none';
      }
    }

    move(direction) {
      if (!this.track || !this.items.length) return;
      const { max } = this.metrics();
      if (!max) return;
      const { totalPages, currentPage } = this.getPagination();
      if (direction < 0 && currentPage <= 1) return;
      if (direction > 0 && currentPage >= totalPages) return;
      const gap = parseFloat(getComputedStyle(this.track).gap) || 0;
      const step = this.items[0].getBoundingClientRect().width + gap;
      this.track.scrollBy({
        left: direction * step * (this.direction === 'rtl' ? -1 : 1),
        behavior: this.reducedMotion.matches ? 'instant' : 'smooth'
      });
    }

    scrollToItem(item) {
      if (!item || !this.track) return;
      const itemLeft = item.offsetLeft;
      this.track.scrollTo({
        left: itemLeft,
        behavior: this.reducedMotion.matches ? 'auto' : 'smooth'
      });
    }

    startDrag(event) {
      if (!this.finePointer.matches || event.pointerType !== 'mouse' || event.button !== 0) return;
      if (event.target.closest('button, a, input, select, textarea, video, iframe, [data-video-trigger]')) return;

      this.isDragging = true;
      this.startX = event.clientX;
      this.startScroll = this.track.scrollLeft;
      this.dragDistance = 0;
      this.stopAutoplay();
    }

    drag(event) {
      if (!this.isDragging) return;
      const deltaX = event.clientX - this.startX;
      this.dragDistance = Math.abs(deltaX);
      if (this.dragDistance < 6) return;

      if (!this.suppressClick) {
        this.suppressClick = true;
        this.track.classList.add('is-dragging');
        try {
          this.track.setPointerCapture(event.pointerId);
        } catch (_) {}
      }
      this.track.scrollLeft = this.startScroll - deltaX;
      event.preventDefault();
    }

    endDrag(event) {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.track.classList.remove('is-dragging');
      if (event && typeof this.track.hasPointerCapture === 'function' && this.track.hasPointerCapture(event.pointerId)) {
        try {
          this.track.releasePointerCapture(event.pointerId);
        } catch (_) {}
      }
      this.startAutoplay();
      if (this.suppressClick) {
        setTimeout(() => {
          this.suppressClick = false;
        }, 50);
      }
    }

    startAutoplay() {
      const isAutoplay = this.dataset.autoplay === 'true';
      if (!isAutoplay || this.hovered || this.focused || this.touching || this.reducedMotion.matches || this.querySelector('testimonial-video[playing]')) return;

      this.stopAutoplay();
      const intervalMs = parseInt(this.dataset.autoplayInterval, 10) || 5000;
      this.autoplayTimer = setInterval(() => {
        if (!this.track) return;
        const maxScroll = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
        if (this.track.scrollLeft >= maxScroll - 4) {
          this.track.scrollTo({ left: 0, behavior: this.reducedMotion.matches ? 'auto' : 'smooth' });
        } else {
          this.move(1);
        }
      }, intervalMs);
    }

    stopAutoplay() {
      if (this.autoplayTimer) {
        clearInterval(this.autoplayTimer);
        this.autoplayTimer = null;
      }
    }
  }

  customElements.define('testimonials-carousel', TestimonialsCarousel);
}

if (!customElements.get('testimonial-video')) {
  class TestimonialVideo extends HTMLElement {
    connectedCallback() {
      this.events?.abort();
      this.events = new AbortController();
      const signal = this.events.signal;
      this.player = this.querySelector('[data-video-player]');
      this.content = this.querySelector('[data-video-content]');
      this.template = this.querySelector('[data-video-template]');
      this.trigger = this.querySelector('[data-video-trigger]');
      if (!this.player || !this.content || !this.template || !this.trigger) return;

      this.trigger.addEventListener('click', () => this.open(), { signal });
      this.querySelector('[data-video-close]').addEventListener('click', () => this.close(true), { signal });
      this.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !this.hasAttribute('playing')) return;
        event.stopPropagation();
        this.close(true);
      }, { signal });
      this.observer = new IntersectionObserver((entries) => {
        if (!entries[0].isIntersecting) this.close();
      });
      this.observer.observe(this);
    }

    disconnectedCallback() {
      this.close();
      this.events?.abort();
      this.observer?.disconnect();
    }

    open() {
      if (this.hasAttribute('playing')) return;
      document.querySelectorAll('testimonial-video[playing]').forEach((player) => player.close());
      this.querySelector('[data-card-video]')?.pause();
      this.content.replaceChildren(this.template.content.cloneNode(true));
      this.player.hidden = false;
      this.trigger.hidden = true;
      this.setAttribute('playing', '');
      this.closest('testimonials-carousel')?.stopAutoplay();
      const media = this.content.querySelector('video, iframe');
      if (media?.tagName === 'VIDEO') {
        media.addEventListener('ended', () => this.close(true), { signal: this.events.signal });
        media.play().catch(() => {});
      }
      media?.focus({ preventScroll: true });
    }

    close(restoreFocus = false) {
      if (!this.hasAttribute('playing')) return;
      this.content.querySelector('video')?.pause();
      this.content.replaceChildren();
      this.player.hidden = true;
      this.trigger.hidden = false;
      this.removeAttribute('playing');
      if (restoreFocus) this.trigger.focus({ preventScroll: true });
      if (this.isConnected) this.closest('testimonials-carousel')?.startAutoplay();
    }
  }

  customElements.define('testimonial-video', TestimonialVideo);
}

(function () {
  if (window.testimonialThumbnailsInitialized) return;
  window.testimonialThumbnailsInitialized = true;
  function initYouTubeThumbnails() {
    document.querySelectorAll('[data-youtube-thumbnail]').forEach((wrap) => {
      const ytid = wrap.getAttribute('data-youtube-thumbnail');
      if (!ytid || wrap.dataset.thumbLoaded === 'true') return;

      const img = new Image();
      img.className = 'testimonial-card__media-img';
      img.alt = 'Video thumbnail';
      img.loading = 'lazy';

      img.onload = () => {
        if (img.naturalWidth === 120 && img.naturalHeight === 90) {
          img.src = `//i.ytimg.com/vi/${ytid}/hqdefault.jpg`;
          return;
        }
        wrap.dataset.thumbLoaded = 'true';
        wrap.innerHTML = '';
        wrap.appendChild(img);
      };

      img.onerror = () => {
        if (!img.dataset.failedOnce) {
          img.dataset.failedOnce = 'true';
          img.src = `//i.ytimg.com/vi/${ytid}/hqdefault.jpg`;
        }
      };

      img.src = `//i.ytimg.com/vi/${ytid}/maxresdefault.jpg`;
    });
  }

  function initVideoThumbnails() {
    initYouTubeThumbnails();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVideoThumbnails);
  } else {
    initVideoThumbnails();
  }

  document.addEventListener('shopify:section:load', initVideoThumbnails);
})();

