(() => {
  if (customElements.get('ap-testimonial-carousel')) return;

  class APTestimonialCarousel extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.swiperEl = this.querySelector('.block-testimonial-carousel__swiper');
      this.prevEl = this.querySelector('.block-testimonial-carousel__nav--prev');
      this.nextEl = this.querySelector('.block-testimonial-carousel__nav--next');
      this.paginationEl = this.querySelector('.block-testimonial-carousel__pagination');

      if (!this.swiperEl || typeof Swiper === 'undefined') return;

      const autoplay = this.dataset.autoplay === 'true'
        ? {
            delay: Number(this.dataset.autoplayDelay || 5000),
            disableOnInteraction: false,
            pauseOnMouseEnter: true,
          }
        : false;

      const slidesPerViewMobile = Number(this.dataset.slidesPerViewMobile || 1);
      const slidesPerViewTablet = Number(this.dataset.slidesPerViewTablet || slidesPerViewMobile);
      const slidesPerViewDesktop = Number(this.dataset.slidesPerViewDesktop || slidesPerViewTablet);
      const slidesPerGroup = Number(this.dataset.slidesPerGroup || 1);
      const spaceMobile = Number(this.dataset.spaceMobile || 12);
      const spaceTablet = Number(this.dataset.spaceTablet || 16);
      const spaceDesktop = Number(this.dataset.spaceDesktop || 24);

      this.swiper = new Swiper(this.swiperEl, {
        slidesPerView: slidesPerViewMobile,
        slidesPerGroup,
        spaceBetween: spaceMobile,
        loop: this.dataset.loop === 'true',
        centeredSlides: this.dataset.centeredSlides === 'true',
        grabCursor: this.dataset.grabCursor === 'true',
        watchOverflow: this.dataset.watchOverflow !== 'false',
        autoplay,
        navigation: this.prevEl && this.nextEl && this.dataset.navigation === 'true'
          ? {
              prevEl: this.prevEl,
              nextEl: this.nextEl,
            }
          : false,
        pagination: this.paginationEl && this.dataset.pagination === 'true'
          ? {
              el: this.paginationEl,
              clickable: true,
            }
          : false,
        breakpoints: {
          768: {
            slidesPerView: slidesPerViewTablet,
            spaceBetween: spaceTablet,
          },
          1024: {
            slidesPerView: slidesPerViewDesktop,
            spaceBetween: spaceDesktop,
          },
        },
      });
    }

    disconnectedCallback() {
      if (this.swiper) {
        this.swiper.destroy(true, true);
        this.swiper = null;
      }
    }
  }

  customElements.define('ap-testimonial-carousel', APTestimonialCarousel);
})();
