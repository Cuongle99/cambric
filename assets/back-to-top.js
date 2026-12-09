(() => {
  const button = document.querySelector('.back-to-top');
  if (!button) return;

  let pending = false;

  const update = () => {
    const pageHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const scrollY = Math.max(0, window.scrollY);
    const visible = scrollY > 450 && pageHeight > 450;

    const progress = pageHeight ? Math.min(1, scrollY / pageHeight) : 0;
    button.style.setProperty('--back-to-top-offset', (144.5 * (1 - progress)).toFixed(2));
    button.classList.toggle('back-to-top--visible', visible);
    button.toggleAttribute('inert', !visible);
    button.setAttribute('aria-hidden', String(!visible));
    pending = false;
  };

  const scheduleUpdate = () => {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(update);
  };

  button.addEventListener('click', () => {
    const main = document.getElementById('MainContent');
    if (main) {
      main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
      main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
    }

    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  });

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  document.addEventListener('shopify:section:load', scheduleUpdate);
  update();
})();
