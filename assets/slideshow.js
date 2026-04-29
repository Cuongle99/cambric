/**
 * slideshow.js
 * Web Component: <ap-slideshow>
 *
 * Wraps Swiper.js + GSAP animation logic for the Slideshow section.
 * Handles init, destroy, and Shopify Theme Editor events internally.
 *
 * Dependencies (loaded globally via theme.liquid):
 *   - swiper-bundle.min.js
 *   - gsap.min.js
 */

(function () {
  'use strict';

  const CONTENT_SELECTORS = '.slide-caption, .slide-heading, .slide-text, .slide-rating, .slide-features, .slide-buttons, .slide-disclaimer';
  function waitForSwiper(cb) {
    if (typeof Swiper !== 'undefined') { cb(); return; }
    let tries = 0;
    const id = setInterval(() => {
      if (typeof Swiper !== 'undefined') {
        clearInterval(id);
        cb();
      } else if (++tries > 100) {
        clearInterval(id);
      }
    }, 50);
  }

  /* ─── Animation helpers ──────────────────────────────────── */
  function resetContent(slide) {
    if (typeof gsap === 'undefined') return;
    const els = slide.querySelectorAll(CONTENT_SELECTORS);
    gsap.set(els, { opacity: 0, y: 28 });
  }

  function animateSlideIn(slide) {
    if (typeof gsap === 'undefined') return;
    const els = slide.querySelectorAll(CONTENT_SELECTORS);
    gsap.fromTo(
      els,
      { opacity: 0, y: 28 },
      { opacity: 1, y: 0, duration: 0.6, delay: 0.15, stagger: 0.10, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
  }

  /* ─── Progress bar ───────────────────────────────────────── */
  function initProgress(el, speed) {
    const bar = el.querySelector('.slideshow__progress-bar');
    if (!bar) return null;

    return function startBar() {
      bar.style.transition = 'none';
      bar.style.width = '0%';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          bar.classList.add('is-running');
          bar.style.transition = `width ${(speed / 1000).toFixed(1)}s linear`;
          bar.style.width = '100%';
        });
      });
    };
  }

  /* ─── Web Component ─────────────────────────────────────── */
  class ApSlideshow extends HTMLElement {
    constructor() {
      super();
      this._swiper = null;
      this._onSlideClick = this._handleSlideClick.bind(this);
      this._onSlideKeydown = this._handleSlideKeydown.bind(this);
    }

    connectedCallback() {
      this.addEventListener('click', this._onSlideClick);
      this.addEventListener('keydown', this._onSlideKeydown);
      waitForSwiper(() => this._init());
    }

    disconnectedCallback() {
      this.removeEventListener('click', this._onSlideClick);
      this.removeEventListener('keydown', this._onSlideKeydown);
      this._destroy();
    }

    _init() {
      const swiperEl = this.querySelector('.slideshow__swiper');
      if (!swiperEl || swiperEl.dataset.swiperInit === 'true') return;

      /* Read config from data attributes set by Liquid */
      const autoplay = this.dataset.autoplay === 'true';
      const speed = parseInt(this.dataset.speed, 10) || 5000;
      const pagination = this.dataset.pagination === 'true';
      const showProgress = this.dataset.showProgress === 'true';

      const startBar = (showProgress && autoplay) ? initProgress(this, speed) : null;

      swiperEl.dataset.swiperInit = 'true';

      this._swiper = new Swiper(swiperEl, {
        loop: true,
        speed: 600,
        autoplay: autoplay ? { delay: speed, disableOnInteraction: false } : false,
        pagination: pagination
          ? { el: swiperEl.querySelector('.slideshow__pagination'), clickable: true }
          : false,
        navigation: {
          prevEl: swiperEl.querySelector('.slideshow__nav--prev'),
          nextEl: swiperEl.querySelector('.slideshow__nav--next'),
        },
        a11y: {
          prevSlideMessage: 'Previous slide',
          nextSlideMessage: 'Next slide',
        },
        on: {
          init: (swiper) => {
            const active = swiper.slides[swiper.activeIndex];
            if (active) {
              /* Upgrade lazy images on initial slide */
              active.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
              animateSlideIn(active);
            }
            if (startBar) startBar();
          },

          slideChangeTransitionStart: (swiper) => {
            if (startBar) startBar();
            /* Reset + animate incoming slide content in parallel with Swiper transition */
            const incoming = swiper.slides[swiper.activeIndex];
            if (incoming) {
              resetContent(incoming);
              animateSlideIn(incoming);
            }
          },
        },
      });

      /* Store reference on element for external access if needed */
      swiperEl._swiperInst = this._swiper;
    }

    _handleSlideClick(event) {
      if (!(event.target instanceof Element)) return;
      const slide = event.target.closest('.slideshow__slide[data-slide-link]');
      if (!slide || !this.contains(slide)) return;
      if (this._shouldIgnoreSlideNavigation(event.target)) return;
      if (this._swiper && this._swiper.allowClick === false) return;
      this._openSlideLink(slide.dataset.slideLink, event);
    }

    _handleSlideKeydown(event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!(event.target instanceof Element)) return;
      const slide = event.target.closest('.slideshow__slide[data-slide-link]');
      if (!slide || event.target !== slide) return;
      event.preventDefault();
      this._openSlideLink(slide.dataset.slideLink, event);
    }

    _shouldIgnoreSlideNavigation(target) {
      return Boolean(
        target.closest('a, button, input, select, textarea, label, summary, details, .slideshow__nav, .slideshow__pagination, .swiper-pagination-bullet')
      );
    }

    _openSlideLink(url, event) {
      if (!url || (window.Shopify && window.Shopify.designMode)) return;
      if (event && (event.metaKey || event.ctrlKey)) {
        window.open(url, '_blank', 'noopener');
        return;
      }
      window.location.href = url;
    }

    _destroy() {
      const swiperEl = this.querySelector('.slideshow__swiper');
      if (swiperEl) {
        if (swiperEl._swiperInst) {
          swiperEl._swiperInst.destroy(true, true);
          swiperEl._swiperInst = null;
        }
        delete swiperEl.dataset.swiperInit;
      }
      this._swiper = null;
    }
  }

  /* Register only once */
  if (!customElements.get('ap-slideshow')) {
    customElements.define('ap-slideshow', ApSlideshow);
  }
})();
