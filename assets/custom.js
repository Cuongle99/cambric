const SupofitCarousel = document.querySelector('.supofit-carousel .swiper');
const SupofitCarouselItems = SupofitCarousel ? [...SupofitCarousel.querySelectorAll('.swiper-slide')] : [];
const isMobile = window.matchMedia('(max-width: 767px)').matches;


const setHoverState = (activeItem) => {
    SupofitCarouselItems.forEach(item => item.classList.toggle('is-hover', item === activeItem));
};

const updateActiveSlideHover = () => {
    if (!isMobile || !SupofitCarousel) return;

    const activeItem = SupofitCarousel.querySelector('.swiper-slide-active');

    if (activeItem) {
        setHoverState(activeItem);
    }
};

SupofitCarouselItems.forEach(item => {
    item.addEventListener('mouseenter', () => {
        setHoverState(item);
    });
});




if (SupofitCarousel) {
    updateActiveSlideHover();

    const swiper = SupofitCarousel.swiper;

    if (swiper) {
        swiper.on('init', updateActiveSlideHover);
        swiper.on('slideChange', updateActiveSlideHover);
        swiper.on('transitionEnd', updateActiveSlideHover);
    }

    const observer = new MutationObserver(updateActiveSlideHover);

    SupofitCarouselItems.forEach(item => {
        observer.observe(item, {
            attributes: true,
            attributeFilter: ['class']
        });
    });
}

const supofitChoose = document.querySelectorAll('.supofit-choose');

supofitChoose.forEach(item => {
    item.addEventListener('mouseenter', () => {
        if (item.classList.contains('is-hover')) return;
        supofitChoose.forEach(el => el.classList.remove('is-hover'));
        item.classList.add('is-hover');
    });

    item.addEventListener('mouseleave', (e) => {
        const relatedTarget = e.relatedTarget;
        const enteringAnotherItem = [...supofitChoose].some(el => el.contains(relatedTarget) || el === relatedTarget);
    });
});