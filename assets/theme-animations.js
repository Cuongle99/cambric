/**
 * Theme GSAP Animation Controller
 * Shopify Theme Store Compliant
 *
 * Implements:
 * - GSAP 3 & ScrollTrigger hardware-accelerated animations
 * - Full prefers-reduced-motion accessibility compliance
 * - Declarative data-attribute animation system
 * - Magnetic micro-interactions for fine pointer devices
 * - Cinematic scroll-tied parallax
 * - Smooth drawer and modal transitions
 * - Shopify Theme Editor lifecycle integration
 */

(() => {
  'use strict';

  // Check if GSAP and ScrollTrigger are available
  if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') {
    return;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  gsap.registerPlugin(ScrollTrigger);

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointerQuery = window.matchMedia('(pointer: fine)');

  class ThemeAnimationsController {
    constructor() {
      this.initialized = false;
      this.triggers = [];
      this.editorEventsBound = false;
      this.init();
    }

    isScrollAnimationsEnabled() {
      return document.documentElement.dataset.scrollAnimations !== 'false';
    }

    init() {
      if (this.initialized) return;
      this.initialized = true;

      // Check reduced motion preference or theme setting
      if (motionQuery.matches || !this.isScrollAnimationsEnabled()) {
        this.disableAnimations();
        return;
      }

      // Mark html element as ready for animations
      document.documentElement.classList.add('animations-enabled');

      // Initialize all animation subsystems
      this.initScrollAnimations();
      this.initStaggerGroups();
      this.initParallax();
      this.initScrubScale();
      this.initCounters();

      if (pointerQuery.matches) {
        this.initMagnetic();
      }

      if (!this.editorEventsBound) {
        this.initEditorEvents();
        this.editorEventsBound = true;
      }
    }

    disableAnimations() {
      document.documentElement.classList.remove('animations-enabled');
      document.querySelectorAll('[data-animate]').forEach((el) => {
        el.removeAttribute('data-animate-init');
      });
      ScrollTrigger.getAll().forEach((st) => st.kill());
      const targets = document.querySelectorAll('[data-animate], [data-animate] > *, [data-animate] picture > img');
      gsap.killTweensOf(targets);
      gsap.set(targets, { clearProps: 'opacity,transform,clipPath,willChange' });
      this.initialized = false;
    }

    /**
     * Shared reveal helper for single elements and stagger groups.
     */
    revealWithMotion(el, target, fromVars, toVars, start, isClip = false) {
      if (!el || el.closest('[hidden]') || el.dataset.animateInit === 'true') return;
      if (getComputedStyle(el).display === 'none') return;

      el.dataset.animateInit = 'true';
      const markAnimated = () => el.classList.add('is-animated');
      const cleanup = () => {
        markAnimated();
        gsap.set(target, { clearProps: isClip ? 'willChange' : 'transform,opacity,willChange' });
      };

      const rect = el.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

      if (rect.bottom <= 0) {
        if (isClip) gsap.set(target, { clipPath: 'inset(0% 0 0 0)', opacity: 1 });
        cleanup();
        return;
      }

      if (rect.top <= viewportHeight * 0.92) {
        gsap.fromTo(target, fromVars, {
          ...toVars,
          onStart: markAnimated,
          onComplete: cleanup,
        });
        return;
      }

      gsap.fromTo(target, fromVars, {
        ...toVars,
        onComplete: cleanup,
        scrollTrigger: {
          trigger: el,
          start,
          once: true,
          onEnter: markAnimated,
          onEnterBack: markAnimated,
          onLeave: cleanup,
        },
      });
    }

    /**
     * Scroll-triggered single element reveals
     */
    initScrollAnimations(container = document) {
      if (motionQuery.matches || !ScrollTrigger) return;

      const presets = [
        {
          selector: '[data-animate="fade-up"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, y: parseFloat(el.dataset.animateDistance || 36) },
            to: {
              opacity: 1,
              y: 0,
              duration: parseFloat(el.dataset.animateDuration || 0.85),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="fade-down"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, y: -parseFloat(el.dataset.animateDistance || 36) },
            to: {
              opacity: 1,
              y: 0,
              duration: parseFloat(el.dataset.animateDuration || 0.85),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="fade-in"]:not(.is-animated)',
          start: 'top 90%',
          build: (el) => ({
            from: { opacity: 0 },
            to: {
              opacity: 1,
              duration: parseFloat(el.dataset.animateDuration || 0.8),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power1.out',
            },
          }),
        },
        {
          selector: '[data-animate="slide-left"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, x: parseFloat(el.dataset.animateDistance || 28) },
            to: {
              opacity: 1,
              x: 0,
              duration: parseFloat(el.dataset.animateDuration || 0.85),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="slide-right"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, x: -parseFloat(el.dataset.animateDistance || 28) },
            to: {
              opacity: 1,
              x: 0,
              duration: parseFloat(el.dataset.animateDuration || 0.85),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="scale-up"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, scale: 0.94 },
            to: {
              opacity: 1,
              scale: 1,
              duration: parseFloat(el.dataset.animateDuration || 0.9),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="zoom-in"]:not(.is-animated)',
          start: 'top 88%',
          build: (el) => ({
            from: { opacity: 0, scale: 0.9 },
            to: {
              opacity: 1,
              scale: 1,
              duration: parseFloat(el.dataset.animateDuration || 0.8),
              delay: parseFloat(el.dataset.animateDelay || 0),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="clip-reveal"]:not(.is-animated)',
          start: 'top 85%',
          isClip: true,
          build: () => ({
            from: { clipPath: 'inset(100% 0 0 0)', opacity: 0.2 },
            to: { clipPath: 'inset(0% 0 0 0)', opacity: 1, duration: 1.1, ease: 'power3.inOut' },
          }),
        },
      ];

      presets.forEach(({ selector, start, isClip, build }) => {
        container.querySelectorAll(selector).forEach((el) => {
          const { from, to } = build(el);
          this.revealWithMotion(el, el, from, to, start, Boolean(isClip));
        });
      });
    }

    /**
     * Staggered group reveals for lists, grids, cards
     */
    initStaggerGroups(container = document) {
      if (motionQuery.matches || !ScrollTrigger) return;

      const groups = [
        {
          selector: '[data-animate="stagger-up"]:not(.is-animated)',
          start: 'top 88%',
          build: (group) => ({
            from: { opacity: 0, y: parseFloat(group.dataset.animateDistance || 30) },
            to: {
              opacity: 1,
              y: 0,
              duration: parseFloat(group.dataset.animateDuration || 0.8),
              stagger: parseFloat(group.dataset.staggerDelay || 0.08),
              ease: 'power2.out',
            },
          }),
        },
        {
          selector: '[data-animate="stagger-fade"]:not(.is-animated)',
          start: 'top 90%',
          build: (group) => ({
            from: { opacity: 0 },
            to: {
              opacity: 1,
              duration: parseFloat(group.dataset.animateDuration || 0.7),
              stagger: parseFloat(group.dataset.staggerDelay || 0.06),
              ease: 'power1.out',
            },
          }),
        },
        {
          selector: '[data-animate="stagger-scale"]:not(.is-animated)',
          start: 'top 88%',
          build: (group) => ({
            from: { opacity: 0, scale: 0.95, y: parseFloat(group.dataset.animateDistance || 16) },
            to: {
              opacity: 1,
              scale: 1,
              y: 0,
              duration: parseFloat(group.dataset.animateDuration || 0.75),
              stagger: parseFloat(group.dataset.staggerDelay || 0.07),
              ease: 'power2.out',
            },
          }),
        },
      ];

      groups.forEach(({ selector, start, build }) => {
        container.querySelectorAll(selector).forEach((group) => {
          const children = Array.from(group.children);
          if (!children.length) return;
          const { from, to } = build(group);
          this.revealWithMotion(group, children, from, to, start, false);
        });
      });
    }

    /**
     * Parallax media effects
     */
    initParallax(container = document) {
      if (motionQuery.matches || !ScrollTrigger) return;

      container.querySelectorAll('[data-animate="parallax"]').forEach((wrapper) => {
        if (wrapper.closest('[hidden]') || wrapper.dataset.animateInit === 'true') return;
        wrapper.dataset.animateInit = 'true';
        const media = wrapper.querySelector('img, picture, video, .campaign-media-img, .parallax-media') || wrapper;
        const speed = parseFloat(wrapper.dataset.parallaxSpeed || 0.12);

        gsap.fromTo(
          media,
          { yPercent: -speed * 40 },
          {
            yPercent: speed * 40,
            ease: 'none',
            scrollTrigger: {
              trigger: wrapper,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          }
        );
      });
    }

    /**
     * Scroll-scrubbed subtle scale settle for editorial/campaign media
     */
    initScrubScale(container = document) {
      if (motionQuery.matches || !ScrollTrigger) return;

      container.querySelectorAll('[data-animate="scrub-scale"]').forEach((wrapper) => {
        if (wrapper.closest('[hidden]') || wrapper.dataset.animateInit === 'true') return;
        wrapper.dataset.animateInit = 'true';
        const media = wrapper.querySelector('img, picture, video') || wrapper;
        const startScale = parseFloat(wrapper.dataset.scrubScale || 1.07);

        gsap.fromTo(
          media,
          { scale: startScale },
          {
            scale: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: wrapper,
              start: 'top bottom',
              end: 'center center',
              scrub: 0.5,
            },
          }
        );
      });
    }

    /**
     * Smooth animated counters
     */
    initCounters(container = document) {
      if (motionQuery.matches || !ScrollTrigger) return;

      container.querySelectorAll('[data-animate="counter"]').forEach((el) => {
        if (el.closest('[hidden]') || el.dataset.animateInit === 'true') return;
        el.dataset.animateInit = 'true';
        const rawText = el.textContent.trim();
        const endVal = parseFloat(el.dataset.counterEnd || rawText.replace(/[^0-9.]/g, '')) || 0;
        const decimals = parseInt(el.dataset.counterDecimals || (rawText.includes('.') ? 1 : 0), 10);
        const prefix = el.dataset.counterPrefix || '';
        const suffix = el.dataset.counterSuffix || '';
        const duration = parseFloat(el.dataset.counterDuration || 1.8);

        const counter = { val: 0 };
        gsap.to(counter, {
          val: endVal,
          duration,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
          onUpdate: () => {
            el.textContent = `${prefix}${counter.val.toFixed(decimals)}${suffix}`;
          },
        });
      });
    }

    /**
     * Magnetic micro-interaction for buttons & badges
     */
    initMagnetic(container = document) {
      if (motionQuery.matches || !pointerQuery.matches) return;

      container.querySelectorAll('[data-magnetic]').forEach((btn) => {
        if (btn.dataset.magneticBound === 'true') return;
        btn.dataset.magneticBound = 'true';
        const strength = parseFloat(btn.dataset.magneticStrength || 0.3);

        const xTo = gsap.quickTo(btn, 'x', { duration: 0.35, ease: 'power2.out' });
        const yTo = gsap.quickTo(btn, 'y', { duration: 0.35, ease: 'power2.out' });

        const onMouseMove = (e) => {
          const rect = btn.getBoundingClientRect();
          const relX = e.clientX - (rect.left + rect.width / 2);
          const relY = e.clientY - (rect.top + rect.height / 2);
          xTo(relX * strength);
          yTo(relY * strength);
        };

        const onMouseLeave = () => {
          gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
        };

        btn.addEventListener('mousemove', onMouseMove);
        btn.addEventListener('mouseleave', onMouseLeave);
      });
    }

    /**
     * Animated open for Drawer, Overlay, Search panel
     */
    animateOpen(element, overlay, mode) {
      if (motionQuery.matches) {
        if (overlay) overlay.hidden = false;
        if (element) {
          element.hidden = false;
          if (mode) element.dataset.mode = mode;
        }
        return;
      }

      if (overlay) {
        overlay.hidden = false;
        gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
      }

      if (element) {
        element.hidden = false;
        if (mode) element.dataset.mode = mode;

        if (element.id === 'drawer') {
          const startX = (mode || element.dataset.mode) === 'menu' ? -100 : 100;
          gsap.fromTo(
            element,
            { xPercent: startX },
            { xPercent: 0, duration: 0.4, ease: 'power3.out', overwrite: 'auto' }
          );
        } else if (element.id === 'searchPanel') {
          gsap.fromTo(
            element,
            { y: -20, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out', overwrite: 'auto' }
          );
        }
      }
    }

    /**
     * Animated close for Drawer, Overlay, Search panel
     */
    animateClose(element, overlay, callback) {
      if (motionQuery.matches) {
        if (callback) callback();
        return;
      }

      const tl = gsap.timeline({
        onComplete: () => {
          if (element) gsap.set(element, { clearProps: 'transform,opacity' });
          if (overlay) gsap.set(overlay, { clearProps: 'opacity' });
          if (callback) callback();
        },
      });

      if (overlay) {
        tl.to(overlay, { opacity: 0, duration: 0.25, ease: 'power2.in' }, 0);
      }

      if (element) {
        if (element.id === 'drawer') {
          const endX = element.dataset.mode === 'menu' ? -100 : 100;
          tl.to(element, { xPercent: endX, duration: 0.28, ease: 'power3.in' }, 0);
        } else if (element.id === 'searchPanel') {
          tl.to(element, { y: -15, opacity: 0, duration: 0.25, ease: 'power2.in' }, 0);
        }
      }
    }

    /**
     * Smooth scroll to top or specific target
     */
    smoothScrollTo(targetY = 0, duration = 0.85, callback) {
      if (motionQuery.matches) {
        window.scrollTo(0, targetY);
        if (callback) callback();
        return;
      }

      const scrollObj = { y: window.scrollY };
      gsap.to(scrollObj, {
        y: targetY,
        duration,
        ease: 'power3.inOut',
        onUpdate: () => {
          window.scrollTo(0, scrollObj.y);
        },
        onComplete: () => {
          if (callback) callback();
        },
      });
    }

    /**
     * Refresh all ScrollTriggers
     */
    refresh() {
      if (this.initialized) {
        ScrollTrigger.refresh();
      }
    }

    /**
     * Reinitialize a section for dynamic theme updates
     */
    initSection(sectionElement) {
      if (!sectionElement || !this.initialized || motionQuery.matches || !this.isScrollAnimationsEnabled()) return;
      this.initScrollAnimations(sectionElement);
      this.initStaggerGroups(sectionElement);
      this.initParallax(sectionElement);
      this.initScrubScale(sectionElement);
      this.initCounters(sectionElement);
      if (pointerQuery.matches) {
        this.initMagnetic(sectionElement);
      }
      this.refresh();
    }

    /**
     * Shopify Theme Editor lifecycle handlers
     */
    initEditorEvents() {
      document.addEventListener('shopify:section:load', (event) => {
        this.refresh();
        if (event.target) {
          this.initSection(event.target);
        }
      });

      document.addEventListener('shopify:section:unload', (event) => {
        const section = event.target;
        if (!section || !ScrollTrigger) return;
        ScrollTrigger.getAll().forEach((trigger) => {
          if (section.contains(trigger.trigger)) {
            trigger.kill();
          }
        });
      });

      document.addEventListener('shopify:section:reorder', () => {
        this.refresh();
      });

      document.addEventListener('shopify:section:select', () => {
        this.refresh();
      });
    }
  }

  // Instantiate and expose globally
  const themeAnimationsInstance = new ThemeAnimationsController();
  window.ThemeAnimations = themeAnimationsInstance;

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      themeAnimationsInstance.init();
      themeAnimationsInstance.refresh();
    });
  } else {
    themeAnimationsInstance.refresh();
  }
})();
