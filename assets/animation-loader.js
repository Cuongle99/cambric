(() => {
  'use strict';

  const script = document.currentScript;
  if (!script) return;

  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let loading = null;
  let loaded = false;

  const loadScript = (url) => new Promise((resolve, reject) => {
    const element = document.createElement('script');
    element.src = url;
    element.async = false;
    element.onload = resolve;
    element.onerror = () => reject(new Error(`Could not load animation asset: ${url}`));
    document.head.appendChild(element);
  });

  const shouldAnimate = () =>
    (desktopQuery.matches || !document.body?.classList.contains('template-index')) &&
    !reducedMotionQuery.matches &&
    document.documentElement.dataset.scrollAnimations !== 'false';

  const sync = () => {
    if (!shouldAnimate()) {
      window.ThemeAnimations?.disableAnimations();
      return;
    }

    if (loaded) {
      window.ThemeAnimations?.init();
      return;
    }

    if (loading) return;
    loading = (async () => {
      await loadScript(script.dataset.gsapUrl);
      await loadScript(script.dataset.scrollTriggerUrl);
      await loadScript(script.dataset.animationsUrl);
      loaded = true;
      sync();
    })().catch(() => {
      document.documentElement.classList.remove('animations-enabled');
      loading = null;
    });
  };

  desktopQuery.addEventListener('change', sync);
  reducedMotionQuery.addEventListener('change', sync);
  sync();
})();
