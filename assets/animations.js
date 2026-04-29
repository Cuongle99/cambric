class ScrollAnimations {
  constructor() {
    this.elements = document.querySelectorAll(
      '.animate--fade-in, .animate--slide-up, .animate--slide-left, .animate--slide-right, .animate--zoom-in, .animate-stagger'
    );

    if (this.elements.length === 0) return;

    this.initObserver();
  }

  initObserver() {
    const observerOptions = {
      root: null,
      rootMargin: '0px 0px -50px 0px', // Trigger slightly before it fully comes in view
      threshold: 0.1
    };

    const observer = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          
          let staggers = entry.target.querySelectorAll('[class*="animate--"]');
          if (staggers.length) {
             staggers.forEach(s => s.classList.add('is-visible'));
          }

          // Once added, unobserve to prevent re-triggering (run once)
          observer.unobserve(entry.target);
        }
      });
    }, observerOptions);

    this.elements.forEach(el => observer.observe(el));
  }
}

// Initialize on DOMContentLoaded and whenever new elements might be added (e.g. Shopify section load)
document.addEventListener('DOMContentLoaded', () => {
  new ScrollAnimations();
});

if (window.Shopify && window.Shopify.designMode) {
  document.addEventListener('shopify:section:load', () => {
    new ScrollAnimations();
  });
}
