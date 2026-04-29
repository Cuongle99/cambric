(function () {
  'use strict';

  if (!window.ApSwiper) {
    window.ApSwiper = {
      waitForSwiper: function (onReady, onTimeout) {
        if (typeof Swiper !== 'undefined') {
          onReady();
          return function () {};
        }

        var tries = 0;
        var timer = setInterval(function () {
          if (typeof Swiper !== 'undefined') {
            clearInterval(timer);
            onReady();
          } else if (tries >= 100) {
            clearInterval(timer);
            if (typeof onTimeout === 'function') onTimeout();
          }
          tries += 1;
        }, 50);

        return function () {
          clearInterval(timer);
        };
      },
    };
  }

  if (customElements.get('ap-product-carousel')) return;

  class ApProductListCarousel extends HTMLElement {
    connectedCallback() {
      this.host = this.closest('ap-product-list');
      if (!this.host || this.host.dataset.displayMode !== 'carousel') return;

      this.host.classList.add('is-swiper-pending');
      this.host.classList.remove('is-swiper-ready');
      this.host.classList.remove('is-swiper-fallback');

      this._cancelWait = window.ApSwiper.waitForSwiper(
        this._initSwiper.bind(this),
        function () {
          this.host.classList.remove('is-swiper-pending');
          this.host.classList.add('is-swiper-fallback');
        }.bind(this)
      );
    }

    disconnectedCallback() {
      if (typeof this._cancelWait === 'function') this._cancelWait();
      this._destroySwiper();
    }

    _initSwiper() {
      var swiperEl = this.host.querySelector('.product-list-block__swiper');
      if (!swiperEl || swiperEl.dataset.productListSwiperInit === 'true') return;

      var mobileCols = parseInt(this.host.dataset.columnsMobile, 10) || 1;
      var tabletCols = parseInt(this.host.dataset.columnsTablet, 10) || 2;
      var desktopCols = parseInt(this.host.dataset.columnsDesktop, 10) || 4;
      var rows = Math.max(parseInt(this.host.dataset.rows, 10) || 1, 1);
      var gapMobile = parseInt(this.host.dataset.gapMobile, 10) || 14;
      var gapDesktop = parseInt(this.host.dataset.gap, 10) || 20;
      var autoplay = this.host.dataset.autoplay === 'true';
      var autoplayDelay = (parseInt(this.host.dataset.autoplaySpeed, 10) || 5) * 1000;
      var loopRequested = this.host.dataset.loop === 'true';
      var totalSlides = swiperEl.querySelectorAll('.swiper-slide').length;
      var canLoop = loopRequested && totalSlides > Math.max(mobileCols, tabletCols, desktopCols) * rows;

      var options = {
        slidesPerView: mobileCols,
        spaceBetween: gapMobile,
        speed: 550,
        loop: canLoop,
        autoplay: autoplay ? { delay: autoplayDelay, disableOnInteraction: false, pauseOnMouseEnter: true } : false,
        pagination: this.host.dataset.showPagination === 'true'
          ? { el: this.host.querySelector('.product-list-block__pagination'), clickable: true }
          : false,
        navigation: this.host.dataset.showNavigation === 'true'
          ? {
              prevEl: this.host.querySelector('.product-list-block__nav--prev'),
              nextEl: this.host.querySelector('.product-list-block__nav--next'),
            }
          : false,
        breakpoints: {
          768: { slidesPerView: tabletCols, spaceBetween: gapDesktop },
          1024: { slidesPerView: desktopCols, spaceBetween: gapDesktop },
        },
      };

      if (rows > 1) {
        options.grid = {
          rows: rows,
          fill: 'row',
        };
      }

      this._swiper = new Swiper(swiperEl, options);

      swiperEl.dataset.productListSwiperInit = 'true';
      this.host.classList.remove('is-swiper-pending');
      this.host.classList.remove('is-swiper-fallback');
      this.host.classList.add('is-swiper-ready');
    }

    _destroySwiper() {
      var swiperEl = this.host ? this.host.querySelector('.product-list-block__swiper') : null;
      if (this._swiper) {
        this._swiper.destroy(true, true);
        this._swiper = null;
      }
      if (swiperEl) delete swiperEl.dataset.productListSwiperInit;
    }
  }

  class ApSliderBlock extends HTMLElement {
    connectedCallback() {
      if (this._destroyed) return;
      this._initWhenReady();
    }

    disconnectedCallback() {
      if (typeof this._cancelWait === 'function') this._cancelWait();
      this._destroySwiper();
    }

    _initWhenReady() {
      this._cancelWait = window.ApSwiper.waitForSwiper(this._initSwiper.bind(this));
    }

    _initSwiper() {
      var swiperEl = this.querySelector('.slider-block__swiper');
      if (!swiperEl || swiperEl.dataset.sliderSwiperInit === 'true') return;

      var options = {
        direction: this.dataset.direction || 'horizontal',
        effect: this.dataset.effect || 'slide',
        slidesPerView: parseFloat(this.dataset.slidesPerViewMobile) || 1,
        slidesPerGroup: parseInt(this.dataset.slidesPerGroup, 10) || 1,
        spaceBetween: parseInt(this.dataset.spaceMobile, 10) || 12,
        speed: parseInt(this.dataset.speed, 10) || 500,
        loop: this.dataset.loop === 'true',
        centeredSlides: this.dataset.centeredSlides === 'true',
        grabCursor: this.dataset.grabCursor !== 'false',
        watchOverflow: this.dataset.watchOverflow !== 'false',
        keyboard: this.dataset.keyboard === 'true' ? { enabled: true, onlyInViewport: true } : false,
        autoplay: this.dataset.autoplay === 'true'
          ? {
              delay: parseInt(this.dataset.autoplayDelay, 10) || 5000,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }
          : false,
        pagination: this.dataset.pagination === 'true'
          ? {
              el: this.querySelector('.slider-block__pagination'),
              clickable: true,
            }
          : false,
        navigation: this.dataset.navigation === 'true'
          ? {
              prevEl: this.querySelector('.slider-block__nav--prev'),
              nextEl: this.querySelector('.slider-block__nav--next'),
            }
          : false,
        scrollbar: this.dataset.scrollbar === 'true'
          ? {
              el: this.querySelector('.slider-block__scrollbar'),
              draggable: true,
            }
          : false,
        breakpoints: {
          768: {
            slidesPerView: parseFloat(this.dataset.slidesPerViewTablet) || 2,
            spaceBetween: parseInt(this.dataset.spaceTablet, 10) || 16,
          },
          1024: {
            slidesPerView: parseFloat(this.dataset.slidesPerViewDesktop) || 3,
            spaceBetween: parseInt(this.dataset.spaceDesktop, 10) || 24,
          },
        },
      };

      if (options.effect === 'fade') {
        options.fadeEffect = { crossFade: true };
      }

      if (options.effect === 'coverflow') {
        options.coverflowEffect = {
          rotate: 20,
          stretch: 0,
          depth: 120,
          modifier: 1,
          slideShadows: false,
        };
      }

      if (options.effect === 'creative') {
        options.creativeEffect = {
          prev: { translate: ['-20%', 0, -1], opacity: 0.35 },
          next: { translate: ['20%', 0, -1], opacity: 0.35 },
        };
      }

      this._swiper = new Swiper(swiperEl, options);
      swiperEl.dataset.sliderSwiperInit = 'true';
    }

    _destroySwiper() {
      var swiperEl = this.querySelector('.slider-block__swiper');
      if (this._swiper) {
        this._swiper.destroy(true, true);
        this._swiper = null;
      }
      if (swiperEl) delete swiperEl.dataset.sliderSwiperInit;
    }
  }

  customElements.define('ap-product-carousel', ApProductListCarousel);
  customElements.define('ap-slider', ApSliderBlock);
})();
